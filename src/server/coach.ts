import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CoachMessage,
  CoachMiniBar,
  CoachVerdict,
  MintlyWorkspaceState,
} from '../shared/types';
import {
  buildCoachFinancialSnapshot,
  computeAllowanceRunway,
  fmtINR,
  roundRupeePaise,
} from '../shared/finance';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface CoachStructuredReply {
  answer: string;
  confirmedFacts: string[];
  forecastNote: string;
  verdict: CoachVerdict;
  miniBars: CoachMiniBar[];
  suggestedAction: {
    label: string;
    kind: 'vault' | 'plans';
    vaultId?: string;
    amountCents?: number;
  };
}

function sanitizeInrText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\$\s?(\d)/g, '₹$1').trim();
}

function buildDefaultVerdictAndBars(
  question: string,
  workspace: MintlyWorkspaceState,
  nowUtcIso: string
): {
  verdict: CoachVerdict;
  miniBars: CoachMiniBar[];
  suggestedAction: CoachStructuredReply['suggestedAction'];
} {
  const runway = computeAllowanceRunway({
    profile: workspace.profile,
    accounts: workspace.accounts,
    transactions: workspace.transactions,
    recurring: workspace.recurring,
    nowUtcIso,
  });
  const isHinglish = workspace.profile.language === 'hinglish';
  const dailyRoundedPaise = roundRupeePaise(runway.dailySafeSpendCents);
  const dailySafeStr = fmtINR(dailyRoundedPaise);
  const q = question.toLowerCase();
  const topVault = workspace.vaults[0];
  const goaVault = workspace.vaults.find((v) => /goa|trip/i.test(v.title)) ?? topVault;

  const amountMatch = question.match(/₹\s*([\d,]+)/);
  const askRupees = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null;
  const askPaise = askRupees && Number.isFinite(askRupees) ? askRupees * 100 : null;

  let verdict: CoachVerdict;
  if (askPaise && askPaise > runway.spendableAfterBillsCents) {
    verdict = {
      status: 'red',
      title: isHinglish
        ? `Abhi ${fmtINR(askPaise)} heavy padega`
        : `Tight fit for ${fmtINR(askPaise)} right now`,
      math: `${fmtINR(roundRupeePaise(runway.spendableAfterBillsCents))} spendable < ${fmtINR(askPaise)}`,
    };
  } else if (askPaise && askPaise > dailyRoundedPaise) {
    verdict = {
      status: 'amber',
      title: isHinglish
        ? `Chalta hai, par 2 din chai-only raho`
        : `Fits if next 2 days stay light`,
      math: `${fmtINR(askPaise)} ask · ${dailySafeStr}/day safe (${runway.daysRemaining}d left)`,
    };
  } else if (runway.pace === 'over') {
    verdict = {
      status: 'red',
      title: isHinglish ? 'Bills ke liye pause mode' : 'Hold extras for bills',
      math: `${fmtINR(roundRupeePaise(runway.upcomingBillsCents))} fixed bills due first`,
    };
  } else if (runway.pace === 'caution') {
    verdict = {
      status: 'amber',
      title: isHinglish ? 'Steady chalo, pace tight hai' : 'Keep extras light this week',
      math: `${dailySafeStr}/day × ${runway.daysRemaining}d = ${fmtINR(roundRupeePaise(runway.spendableAfterBillsCents))}`,
    };
  } else {
    verdict = {
      status: 'green',
      title: isHinglish ? 'Ekdum comfortable zone mein ho' : 'Comfortable runway ahead',
      math: `${dailySafeStr}/day × ${runway.daysRemaining}d (${fmtINR(roundRupeePaise(runway.spendableAfterBillsCents))} free)`,
    };
  }

  const miniBars: CoachMiniBar[] = [
    {
      label: isHinglish ? 'Spendable' : 'Spendable',
      amountCents: roundRupeePaise(runway.spendableAfterBillsCents),
      tone: 'sage',
    },
    {
      label: isHinglish ? 'Bills Safe' : 'Bills Safe',
      amountCents: roundRupeePaise(runway.upcomingBillsCents),
      tone: 'teal',
    },
    {
      label: askPaise
        ? isHinglish
          ? 'Pucha kharch'
          : 'This ask'
        : isHinglish
          ? 'Daily safe'
          : 'Daily safe',
      amountCents: askPaise ?? dailyRoundedPaise,
      tone: askPaise && askPaise > dailyRoundedPaise ? 'amber' : 'teal',
    },
  ];

  let suggestedAction: CoachStructuredReply['suggestedAction'];
  if (/save|vault|boost|trim|bacha|laptop|goa|poora/i.test(q) && goaVault) {
    suggestedAction = {
      label: isHinglish
        ? `${goaVault.title} mein ₹200 daalo`
        : `Boost ${goaVault.title} ₹200`,
      kind: 'vault',
      vaultId: goaVault.id,
      amountCents: 20000,
    };
  } else {
    suggestedAction = {
      label: isHinglish ? 'Mera plan dekho' : 'View my plan',
      kind: 'plans',
    };
  }

  return { verdict, miniBars, suggestedAction };
}

export async function generateCoachReply(params: {
  question: string;
  workspace: MintlyWorkspaceState;
  history: CoachMessage[];
  nowUtcIso: string;
}): Promise<CoachStructuredReply> {
  const { question, workspace, history, nowUtcIso } = params;
  const snapshot = buildCoachFinancialSnapshot(workspace, nowUtcIso);
  const ai = getGeminiClient();

  if (!ai) {
    return buildDeterministicFallbackReply(question, snapshot, workspace, nowUtcIso);
  }

  const languageNames: Record<string, string> = {
    en: 'English (Indian student context, always use ₹ with Indian numbering and whole rupees for daily safe-to-spend)',
    hinglish:
      'Hinglish (warm, friendly Indian college English mixed naturally with Roman Hindi words like "bhai/yaar/mahine/kharch/bachat", always use ₹ and whole rupees)',
  };
  const targetLang = languageNames[workspace.profile.language] || languageNames.en;

  const systemInstruction = `You are Mochi, the Mintly Indian college student money coach.
Respond in ${targetLang}. Keep your tone warm, encouraging, concise, and practical for an engineering student living on monthly pocket money in India.
STRICT GROUNDING RULES:
1. Only cite financial numbers that appear in the provided USER_LEDGER_SNAPSHOT JSON. Never invent balances, transactions, or dollar ($) amounts—always use ₹ (INR) in whole rupees for safe-to-spend & forecasts.
2. Separate confirmed facts from forward-looking estimates/forecasts.
3. Keep the main answer under 85 words, clear and actionable.
4. Populate confirmedFacts with 2-3 short bullet strings quoting exact ₹ numbers from the snapshot.
5. Populate forecastNote with 1 short sentence explicitly framed as an estimate/projection.
6. Provide a clear traffic-light verdictStatus ('green' | 'amber' | 'red'), short verdictTitle (<= 7 words), and verdictMath (1 concise equation showing ₹ math).`;

  const recentTurns = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Mochi'}: ${m.content}`)
    .join('\n');

  const prompt = `USER_LEDGER_SNAPSHOT:
${JSON.stringify(snapshot, null, 2)}

RECENT_CONVERSATION:
${recentTurns || 'None'}

STUDENT_QUESTION:
${question}`;

  const GEMINI_TIMEOUT_MS = 7500;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const response = await Promise.race([
      ai.models.generateContent({
        model: 'gemini-3-flash-preview',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answer: { type: Type.STRING },
              confirmedFacts: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              forecastNote: { type: Type.STRING },
              verdictStatus: { type: Type.STRING },
              verdictTitle: { type: Type.STRING },
              verdictMath: { type: Type.STRING },
            },
            required: ['answer', 'confirmedFacts', 'forecastNote'],
          },
        },
      }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Coach Gemini timeout')), GEMINI_TIMEOUT_MS);
      }),
    ]);

    const rawText = (response.text ?? '').trim();
    const parsed = JSON.parse(rawText) as Partial<CoachStructuredReply> & {
      verdictStatus?: string;
      verdictTitle?: string;
      verdictMath?: string;
    };
    const cleanAnswer = sanitizeInrText(parsed.answer);
    if (!cleanAnswer) {
      return buildDeterministicFallbackReply(question, snapshot, workspace, nowUtcIso);
    }

    const cleanFacts = Array.isArray(parsed.confirmedFacts)
      ? parsed.confirmedFacts.map(sanitizeInrText).filter(Boolean).slice(0, 4)
      : [];

    const defaults = buildDefaultVerdictAndBars(question, workspace, nowUtcIso);
    const status =
      parsed.verdictStatus === 'green' ||
      parsed.verdictStatus === 'amber' ||
      parsed.verdictStatus === 'red'
        ? parsed.verdictStatus
        : defaults.verdict.status;

    const verdict: CoachVerdict = {
      status,
      title: sanitizeInrText(parsed.verdictTitle) || defaults.verdict.title,
      math: sanitizeInrText(parsed.verdictMath) || defaults.verdict.math,
    };

    return {
      answer: cleanAnswer,
      confirmedFacts:
        cleanFacts.length > 0
          ? cleanFacts
          : [
              `Liquid balance: ${snapshot.liquidBalanceFormatted} (${snapshot.upcomingBillsFormatted} reserved for bills)`,
              `Daily safe spend: ${snapshot.dailySafeSpendFormatted} across ${snapshot.daysUntilAllowance} days`,
            ],
      forecastNote:
        sanitizeInrText(parsed.forecastNote) ||
        'Estimate: Assumes current daily campus spending pace continues through your next allowance reset.',
      verdict,
      miniBars: defaults.miniBars,
      suggestedAction: defaults.suggestedAction,
    };
  } catch (err) {
    console.warn('Gemini coach fallback triggered:', err instanceof Error ? err.message : err);
    return buildDeterministicFallbackReply(question, snapshot, workspace, nowUtcIso);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildDeterministicFallbackReply(
  question: string,
  snapshot: ReturnType<typeof buildCoachFinancialSnapshot>,
  workspace: MintlyWorkspaceState,
  nowUtcIso: string
): CoachStructuredReply {
  const q = question.toLowerCase();
  const isHinglish = snapshot.language === 'hinglish';
  const topCat = snapshot.topCategories[0];
  const topVault = snapshot.vaults[0];
  const defaults = buildDefaultVerdictAndBars(question, workspace, nowUtcIso);

  let answer = isHinglish
    ? `Abhi aapke paas ${snapshot.liquidBalanceFormatted} liquid balance hai aur ${snapshot.upcomingBillsFormatted} upcoming bills (Hostel Mess & recharge) ke liye reserved hain. Next ${snapshot.daysUntilAllowance} din ke liye daily safe-to-spend ${snapshot.dailySafeSpendFormatted} hai.`
    : `Right now you have ${snapshot.liquidBalanceFormatted} across accounts with ${snapshot.upcomingBillsFormatted} reserved for upcoming hostel & recharge bills, giving you ${snapshot.dailySafeSpendFormatted}/day for the next ${snapshot.daysUntilAllowance} days.`;

  if (
    q.includes('afford') ||
    q.includes('fest') ||
    q.includes('pass') ||
    q.includes('swiggy') ||
    q.includes('buy') ||
    q.includes('800') ||
    q.includes('le sakti') ||
    q.includes('order kar')
  ) {
    answer = isHinglish
      ? `Next ${snapshot.daysUntilAllowance} din tak aapka safe daily spend ${snapshot.dailySafeSpendFormatted} hai. Ek ₹800 fest pass ya Swiggy treat tabhi smooth rahega agar agle 2 din canteen chai & mess meals pe stay karo.`
      : `With ${snapshot.daysUntilAllowance} days left until reset (${snapshot.nextAllowanceDate}), your safe daily spend is ${snapshot.dailySafeSpendFormatted}. A ₹800 fest pass or treat fits comfortably if you keep the next two campus days low-spend.`;
  } else if (
    q.includes('vault') ||
    q.includes('laptop') ||
    q.includes('goa') ||
    q.includes('round') ||
    q.includes('poora') ||
    q.includes('1,14,900')
  ) {
    if (topVault) {
      answer = isHinglish
        ? `Aapka ${topVault.title} abhi ${topVault.percent}% (${topVault.saved} of ${topVault.target}) pe hai${snapshot.roundUp.enabled ? `, aur ₹10 round-ups se ${topVault.title} mein ${snapshot.roundUp.monthlySaved} extra save ho chuke hain` : ''}.`
        : `Your ${topVault.title} is at ${topVault.percent}% (${topVault.saved} of ${topVault.target})${snapshot.roundUp.enabled ? `, boosted by ${snapshot.roundUp.monthlySaved} from ₹10 round-ups this month` : ''}.`;
    }
  } else if (
    q.includes('trim') ||
    q.includes('save') ||
    q.includes('cut') ||
    q.includes('bacha') ||
    q.includes('kahan')
  ) {
    if (topCat) {
      answer = isHinglish
        ? `Is cycle mein sabse zyada kharch ${topCat.category} (${topCat.total}) mein hua hai. Hafte mein 2 late-night deliveries skip karke aap turant ₹450–₹500 bacha sakti hain.`
        : `Your top category this cycle is ${topCat.category} (${topCat.total}). Swapping two late-night Swiggy orders for hostel canteen chai frees ₹450–₹500 immediately while keeping your ${snapshot.pace.replace('_', ' ')} pace.`;
    }
  }

  return {
    answer,
    confirmedFacts: [
      `Liquid balance: ${snapshot.liquidBalanceFormatted} (${snapshot.upcomingBillsFormatted} reserved for bills)`,
      `Daily safe spend: ${snapshot.dailySafeSpendFormatted} across ${snapshot.daysUntilAllowance} days`,
      topCat
        ? `Top category: ${topCat.category} (${topCat.total}) · ₹10 round-ups: ${snapshot.roundUp.monthlySaved}`
        : `Cycle spent: ${snapshot.spentThisCycleFormatted}`,
    ],
    forecastNote: isHinglish
      ? `Estimate: ${snapshot.dailySafeSpendFormatted}/day maintain karne se ${snapshot.nextAllowanceDate} tak bina tension smooth chalega.`
      : `Estimate: Holding around ${snapshot.dailySafeSpendFormatted}/day preserves your ${snapshot.pace.replace('_', ' ')} runway through ${snapshot.nextAllowanceDate}.`,
    verdict: defaults.verdict,
    miniBars: defaults.miniBars,
    suggestedAction: defaults.suggestedAction,
  };
}

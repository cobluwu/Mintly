import test from 'node:test';
import assert from 'node:assert/strict';
import { generateCoachReply } from './coach';
import { computeAllowanceRunway, fmtINR, roundRupeePaise } from '../shared/finance';
import { createInitialSeedState } from '../shared/seed';

const NOW_ISO = '2026-11-14T08:30:00.000Z';

test('generateCoachReply returns structured verdict, miniBars, and whole-rupee runway parity', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const ws = createInitialSeedState();
    const runway = computeAllowanceRunway({
      profile: ws.profile,
      accounts: ws.accounts,
      transactions: ws.transactions,
      recurring: ws.recurring,
      nowUtcIso: NOW_ISO,
    });
    const wholeDaily = fmtINR(roundRupeePaise(runway.dailySafeSpendCents));

    const reply = await generateCoachReply({
      question: 'Can I afford a ₹800 fest pass this weekend?',
      workspace: ws,
      history: [],
      nowUtcIso: NOW_ISO,
    });

    assert.equal(reply.verdict.status, 'amber');
    assert.ok(reply.verdict.title.length > 0);
    assert.ok(reply.verdict.math.includes(wholeDaily));
    assert.ok(reply.answer.includes(wholeDaily));
    assert.ok(!/\.\d{2}\/day/.test(reply.answer));
    assert.equal(reply.miniBars.length, 3);
    assert.equal(reply.suggestedAction.kind, 'plans');
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('generateCoachReply switches to Hinglish copy and vault action for savings queries', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const ws = createInitialSeedState();
    ws.profile.language = 'hinglish';

    const reply = await generateCoachReply({
      question: 'Bina compromise kiye ₹500 kahan bacha sakte hain?',
      workspace: ws,
      history: [],
      nowUtcIso: NOW_ISO,
    });

    assert.equal(reply.suggestedAction.kind, 'vault');
    assert.ok(reply.suggestedAction.label.includes('daalo'));
    assert.ok(reply.forecastNote.startsWith('Estimate:'));
    assert.ok(reply.answer.includes('kharch') || reply.answer.includes('bacha'));

    const redReply = await generateCoachReply({
      question: 'Can I buy ₹50,000 gadget today?',
      workspace: ws,
      history: [],
      nowUtcIso: NOW_ISO,
    });
    assert.equal(redReply.verdict.status, 'red');
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

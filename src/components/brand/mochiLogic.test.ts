import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOCHI_ASSETS,
  MOCHI_EYE_GEOMETRY,
  MOCHI_MOODS,
  clampGazeOffset,
  computeHighlightDotOffset,
  getMochiBodyAssetSrc,
  getMochiMasterAssetSrc,
  getMochiRenderDetail,
  resolveCoachReplyMood,
  resolveMochiMood,
} from './mochiLogic';
import {
  computeAllowanceRunway,
  computeBudgetStatuses,
} from '../../shared/finance';
import { createInitialSeedState } from '../../shared/seed';

test('Mochi selects 256 WebP up to 96px and 1024 PNG at 160px+', () => {
  assert.equal(getMochiBodyAssetSrc(28), MOCHI_ASSETS.body256);
  assert.equal(getMochiBodyAssetSrc(40), MOCHI_ASSETS.body256);
  assert.equal(getMochiBodyAssetSrc(96), MOCHI_ASSETS.body256);
  assert.equal(getMochiBodyAssetSrc(160), MOCHI_ASSETS.body1024);
  assert.equal(getMochiBodyAssetSrc(220), MOCHI_ASSETS.body1024);

  assert.equal(getMochiMasterAssetSrc(96), MOCHI_ASSETS.master256);
  assert.equal(getMochiMasterAssetSrc(160), MOCHI_ASSETS.master1024);
});

test('Mochi simplifies eyes and hides sparkles at 28px', () => {
  const micro = getMochiRenderDetail(28);
  assert.equal(micro.isMicro, true);
  assert.equal(micro.simplifiedEyes, true);
  assert.equal(micro.showSparkles, false);
  assert.equal(micro.showHighlightDot, false);

  const sm = getMochiRenderDetail(40);
  assert.equal(sm.isMicro, false);
  assert.equal(sm.simplifiedEyes, false);
  assert.equal(sm.showSparkles, true);
  assert.equal(sm.showHighlightDot, true);
});

test('Mochi SVG eye coordinates match percentage spec and all 7 moods are present', () => {
  assert.deepEqual(MOCHI_MOODS, [
    'chill',
    'happy',
    'worried',
    'thinking',
    'celebrating',
    'proud',
    'sleeping',
  ]);
  assert.equal(MOCHI_EYE_GEOMETRY.left.cxPct, 40.6);
  assert.equal(MOCHI_EYE_GEOMETRY.left.cyPct, 46.3);
  assert.equal(MOCHI_EYE_GEOMETRY.right.cxPct, 59.8);
  assert.equal(MOCHI_EYE_GEOMETRY.right.cyPct, 46.3);
  assert.equal(MOCHI_EYE_GEOMETRY.widthPct, 10.4);
  assert.equal(MOCHI_EYE_GEOMETRY.heightPct, 19.1);
  assert.equal(MOCHI_EYE_GEOMETRY.ink, '#0B3B3A');
});

test('resolveMochiMood maps automatic rules cleanly', () => {
  const daytimeUtc = '2026-11-14T08:30:00.000Z'; // 2:00 PM IST
  const lateNightUtc = '2026-11-14T18:30:00.000Z'; // 12:00 AM IST
  const seed = createInitialSeedState(daytimeUtc);
  const budgets = computeBudgetStatuses({
    budgets: seed.budgets,
    transactions: seed.transactions,
  });
  const runway = computeAllowanceRunway({
    profile: seed.profile,
    accounts: seed.accounts,
    transactions: seed.transactions,
    recurring: seed.recurring,
    nowUtcIso: daytimeUtc,
  });

  // Coach waiting for reply -> thinking
  assert.equal(
    resolveMochiMood({
      runway,
      budgets,
      vaults: seed.vaults,
      coachWaiting: true,
      nowUtcIso: daytimeUtc,
    }).mood,
    'thinking'
  );

  // Vault milestone -> celebrating
  assert.equal(
    resolveMochiMood({
      runway,
      budgets,
      vaults: seed.vaults,
      recentMilestoneTitle: 'Laptop Upgrade',
      nowUtcIso: daytimeUtc,
    }).mood,
    'celebrating'
  );

  // Over budget -> worried
  assert.equal(
    resolveMochiMood({
      runway: { ...runway, pace: 'over' },
      budgets,
      vaults: seed.vaults,
      nowUtcIso: daytimeUtc,
    }).mood,
    'worried'
  );

  // Late night -> sleeping
  assert.equal(
    resolveMochiMood({
      runway: { ...runway, pace: 'ahead' },
      budgets,
      vaults: seed.vaults,
      nowUtcIso: lateNightUtc,
    }).mood,
    'sleeping'
  );

  // Ahead of pace -> chill
  assert.equal(
    resolveMochiMood({
      runway: { ...runway, pace: 'ahead' },
      budgets,
      vaults: seed.vaults,
      nowUtcIso: daytimeUtc,
    }).mood,
    'chill'
  );
});

test('clampGazeOffset keeps pointer tracking strictly bounded', () => {
  const edge = clampGazeOffset(5, -5, 2.0);
  assert.equal(edge.x, 2);
  assert.equal(edge.y, -1.64);

  const center = clampGazeOffset(0, 0, 2.0);
  assert.equal(center.x, 0);
  assert.equal(center.y, 0);
});

test('resolveCoachReplyMood triggers brief happy or worried shifts for substantive Coach answers', () => {
  assert.equal(
    resolveCoachReplyMood({ verdict: { status: 'green' }, content: 'Yes, go for it!' }),
    'happy'
  );
  assert.equal(
    resolveCoachReplyMood({ verdict: { status: 'red' }, content: 'Skip this one.' }),
    'worried'
  );
  assert.equal(
    resolveCoachReplyMood({ verdict: { status: 'amber' }, content: 'Tight fit.' }),
    null
  );
  assert.equal(
    resolveCoachReplyMood({ content: 'Trimming two Swiggy orders saves ₹600 this week.' }),
    'happy'
  );
  assert.equal(resolveCoachReplyMood({ content: 'OK' }), null);
});

test('computeHighlightDotOffset tracks cursor in all directions while staying strictly inside the pill eye', () => {
  const pillHeight = 14.8; // chill (shortest pill)
  const pillY = -5.8;
  const pillCenterY = pillY + pillHeight / 2;

  // Idle / resting falls back to signature upper-left specular dot
  const rest = computeHighlightDotOffset(0, 0, pillHeight, pillY, false);
  assert.equal(rest.x, MOCHI_EYE_GEOMETRY.highlight.dxPct);
  assert.ok(rest.y < 0);

  // Moving cursor right & left moves highlight horizontally inside bounds
  const right = computeHighlightDotOffset(1, 0, pillHeight, pillY, true);
  const left = computeHighlightDotOffset(-1, 0, pillHeight, pillY, true);
  assert.ok(right.x > 1.5 && right.x < MOCHI_EYE_GEOMETRY.widthPct / 2 - MOCHI_EYE_GEOMETRY.highlight.rPct);
  assert.equal(left.x, -right.x);

  // Moving cursor diagonally stays strictly inside the rounded pill cap
  const diag = computeHighlightDotOffset(1, 1, pillHeight, pillY, true);
  assert.ok(diag.x > 0 && diag.y > 0);
  const dotTop = pillCenterY + diag.y - MOCHI_EYE_GEOMETRY.highlight.rPct;
  const dotBottom = pillCenterY + diag.y + MOCHI_EYE_GEOMETRY.highlight.rPct;
  assert.ok(dotTop > pillY);
  assert.ok(dotBottom < pillY + pillHeight);
});

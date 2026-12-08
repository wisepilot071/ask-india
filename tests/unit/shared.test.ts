import { describe, expect, it } from 'vitest';
import { ACCOUNT_LIMITS, ANON_LIMITS, diffData, emptyData, fmtR, fmtV, limitsForPlan, normKeyword } from '@/lib/shared';

describe('metrics: missing is not zero', () => {
  it('shows a dash for missing values and real zeros as 0', () => {
    expect(fmtV(null)).toBe('–');
    expect(fmtV(undefined)).toBe('–');
    expect(fmtV(0)).toBe('0');
    expect(fmtV(250000)).toBe('2.5 lakh');
    expect(fmtR(null)).toBe('–');
    expect(fmtR(0)).toBe('₹0.00');
  });
});

describe('fair-use limits', () => {
  it('gives every signed-in account the same limits, including legacy plan names', () => {
    for (const p of ['free', 'starter', 'growth', 'business'] as const) expect(limitsForPlan(p)).toBe(ACCOUNT_LIMITS);
    expect(limitsForPlan('anon')).toBe(ANON_LIMITS);
  });
});

describe('normKeyword', () => {
  it('keeps Devanagari and Hinglish text', () => {
    expect(normKeyword('  Khilone  KAHAN se lein? ')).toBe('khilone kahan se lein');
    expect(normKeyword('खिलौने')).toBe('खिलौने');
  });
});

describe('diffData', () => {
  it('lists new and dropped searches', () => {
    const a = emptyData(), b = emptyData();
    a.questions.what = [{ q: 'what toys', v: 10, cpc: null, intent: 'info' }];
    b.questions.what = [{ q: 'what toys to buy', v: null, cpc: null, intent: 'buy' }];
    const d = diffData(a, b, '2026-01-01');
    expect(d.added).toEqual(['what toys to buy']);
    expect(d.gone['questions:what']).toEqual(['what toys']);
  });
});

import { describe, expect, it } from 'vitest';
import { Penalty, Solve, effectiveMs, formatMs, formatSolve } from './solve';

const solve = (ms: number, penalty: Penalty = 'none'): Solve => ({
  id: 'a',
  startedAt: 0,
  ms,
  penalty,
  scramble: 'R U',
});

describe('formatMs', () => {
  it('shows seconds and hundredths under a minute', () => {
    expect(formatMs(8_420)).toBe('8.42');
  });

  it('pads the seconds once there are minutes', () => {
    expect(formatMs(68_420)).toBe('1:08.42');
  });

  it('shows one decimal while the clock runs', () => {
    expect(formatMs(8_420, 1)).toBe('8.4');
    expect(formatMs(68_420, 1)).toBe('1:08.4');
  });

  it('never shows a negative time', () => {
    expect(formatMs(-5)).toBe('0.00');
  });
});

describe('effectiveMs', () => {
  it('adds two seconds for a +2', () => {
    expect(effectiveMs(solve(8_420, 'plus2'))).toBe(10_420);
  });

  it('is null for a DNF', () => {
    expect(effectiveMs(solve(8_420, 'dnf'))).toBeNull();
  });
});

describe('formatSolve', () => {
  it('marks a +2 with the sign, on the penalised time', () => {
    expect(formatSolve(solve(8_420, 'plus2'))).toBe('10.42+');
  });

  it('reads DNF when it did not finish', () => {
    expect(formatSolve(solve(8_420, 'dnf'))).toBe('DNF');
  });

  it('is plain digits otherwise', () => {
    expect(formatSolve(solve(8_420))).toBe('8.42');
  });
});

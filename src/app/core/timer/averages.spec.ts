import { describe, expect, it } from 'vitest';
import { averageOf, bestOf } from './averages';
import { Penalty, Solve } from './solve';

/** Most recent first, as the session keeps them. */
function session(...entries: (number | [number, Penalty])[]): Solve[] {
  return entries.map((entry, i) => {
    const [ms, penalty] = typeof entry === 'number' ? [entry, 'none' as Penalty] : entry;
    return { id: String(i), startedAt: 1000 - i, ms, penalty, scramble: 'R U' };
  });
}

describe('averageOf', () => {
  it('is null until there are enough solves', () => {
    expect(averageOf(session(10_000, 11_000, 12_000, 13_000), 5)).toBeNull();
  });

  it('drops the best and the worst and means the rest', () => {
    // 10, 11, 12, 13, 20 -> drop 10 and 20 -> mean of 11, 12, 13
    expect(averageOf(session(10_000, 11_000, 12_000, 13_000, 20_000), 5)).toBe(12_000);
  });

  it('only looks at the most recent window', () => {
    const solves = session(10_000, 11_000, 12_000, 13_000, 20_000, 99_000, 98_000);
    expect(averageOf(solves, 5)).toBe(12_000);
  });

  it('counts a +2 as two seconds more', () => {
    // 12+2=14 becomes the worst and is dropped -> mean of 11, 12, 13
    expect(averageOf(session(10_000, 11_000, [12_000, 'plus2'], 13_000, 12_000), 5)).toBe(12_000);
  });

  it('drops a single DNF as the worst', () => {
    // DNF is the worst, 10 is the best; mean of 11, 12, 13
    expect(averageOf(session(10_000, 11_000, 12_000, 13_000, [9_000, 'dnf']), 5)).toBe(12_000);
  });

  it('is a DNF when two or more did not finish', () => {
    expect(averageOf(session(10_000, 11_000, 12_000, [9_000, 'dnf'], [8_000, 'dnf']), 5)).toBe(
      'dnf',
    );
  });

  it('rounds to the hundredth', () => {
    // middle three are 11.001, 12.002, 13.003 -> 12.002 -> 12.00
    expect(averageOf(session(10_000, 11_001, 12_002, 13_003, 20_000), 5)).toBe(12_000);
  });

  it('does an ao12 over twelve solves', () => {
    const solves = session(...Array.from({ length: 12 }, (_, i) => 10_000 + i * 1_000));
    // 10..21, drop 10 and 21, mean of 11..20 = 15.5
    expect(averageOf(solves, 12)).toBe(15_500);
  });
});

describe('bestOf', () => {
  it('ignores solves that did not finish', () => {
    expect(bestOf(session(12_000, [1_000, 'dnf'], 11_000))).toBe(11_000);
  });

  it('counts the +2 in the time', () => {
    expect(bestOf(session([10_000, 'plus2'], 11_500))).toBe(11_500);
  });

  it('is null when nothing finished', () => {
    expect(bestOf(session([10_000, 'dnf']))).toBeNull();
  });
});

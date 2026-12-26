/** Session numbers: best, ao5, ao12 (docs/timer.md §7). */
import { Solve, effectiveMs } from './solve';

/** A number of milliseconds, 'dnf' when the average itself is a DNF, null when there are too few solves. */
export type Average = number | 'dnf' | null;

/**
 * WCA average: over the most recent `count` solves, drop the best and the worst and take the
 * mean of the rest.
 *
 * A single DNF is the worst value, so it is the one dropped and the average still computes.
 * Two or more DNFs in the window make the average a DNF.
 *
 * @param solves most recent first.
 */
export function averageOf(solves: readonly Solve[], count: number): Average {
  if (solves.length < count || count < 3) return null;

  const times = solves.slice(0, count).map(effectiveMs);
  const dnfs = times.filter((ms) => ms === null).length;
  if (dnfs >= 2) return 'dnf';

  const finished = times.filter((ms): ms is number => ms !== null).sort((a, b) => a - b);
  // Drop the best; drop the worst too, unless the DNF already was it.
  const counted = dnfs === 1 ? finished.slice(1) : finished.slice(1, -1);
  const mean = counted.reduce((sum, ms) => sum + ms, 0) / counted.length;
  return Math.round(mean / 10) * 10;
}

/** The best single among the solves that finished, or null when none did. */
export function bestOf(solves: readonly Solve[]): number | null {
  let best: number | null = null;
  for (const solve of solves) {
    const ms = effectiveMs(solve);
    if (ms !== null && (best === null || ms < best)) best = ms;
  }
  return best;
}

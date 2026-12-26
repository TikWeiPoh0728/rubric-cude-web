/** One recorded attempt, and the readouts made from it (docs/timer.md §2, §7). */

export type Penalty = 'none' | 'plus2' | 'dnf';

export interface Solve {
  id: string;
  /** Wall-clock start (Date.now), for ordering and for storage. */
  startedAt: number;
  /** The measured time, before any penalty. */
  ms: number;
  penalty: Penalty;
  scramble: string;
}

/** The time a solve counts for; null when it did not finish. */
export function effectiveMs(solve: Solve): number | null {
  if (solve.penalty === 'dnf') return null;
  return solve.ms + (solve.penalty === 'plus2' ? 2000 : 0);
}

/**
 * A time as digits: `8.42`, `1:08.42`.
 * @param decimals 1 while the clock runs, so the last digit does not jitter; 2 once recorded.
 */
export function formatMs(ms: number, decimals: 1 | 2 = 2): string {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = ((total % 60000) / 1000).toFixed(decimals);
  if (minutes === 0) return seconds;
  return `${minutes}:${seconds.padStart(decimals + 3, '0')}`;
}

/** The readout for a recorded solve: `10.42+` for a +2, `DNF` when it did not finish. */
export function formatSolve(solve: Solve): string {
  const ms = effectiveMs(solve);
  if (ms === null) return 'DNF';
  return formatMs(ms) + (solve.penalty === 'plus2' ? '+' : '');
}

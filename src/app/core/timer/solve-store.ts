/**
 * The session in localStorage (docs/timer.md §4, guard 16). Every read and write is guarded:
 * a browser with storage switched off, a full quota or a corrupt value must leave the timer
 * working, just without memory.
 */
import { Penalty, Solve } from './solve';

const SOLVES_KEY = 'verycube.timer.solves.v1';
const INSPECTION_KEY = 'verycube.timer.inspection.v1';

/** Enough for any session; keeps the stored value small. */
const MAX_SOLVES = 500;

const PENALTIES: readonly Penalty[] = ['none', 'plus2', 'dnf'];

function isSolve(value: unknown): value is Solve {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['id'] === 'string' &&
    typeof v['startedAt'] === 'number' &&
    typeof v['ms'] === 'number' &&
    Number.isFinite(v['ms']) &&
    typeof v['scramble'] === 'string' &&
    PENALTIES.includes(v['penalty'] as Penalty)
  );
}

/** Most recent first. An unreadable value gives an empty session rather than a broken page. */
export function loadSolves(): Solve[] {
  try {
    const raw = localStorage.getItem(SOLVES_KEY);
    if (raw === null) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSolve).slice(0, MAX_SOLVES);
  } catch {
    return [];
  }
}

export function saveSolves(solves: readonly Solve[]): void {
  try {
    localStorage.setItem(SOLVES_KEY, JSON.stringify(solves.slice(0, MAX_SOLVES)));
  } catch {
    // Storage off, private mode or quota reached: the session simply is not remembered.
  }
}

export function loadInspection(): boolean {
  try {
    return localStorage.getItem(INSPECTION_KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveInspection(on: boolean): void {
  try {
    localStorage.setItem(INSPECTION_KEY, on ? 'on' : 'off');
  } catch {
    // As above.
  }
}

/** A stable id for a solve, without pulling in a dependency. */
export function solveId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/**
 * The timer's state machine (docs/timer.md §3, §4).
 *
 * Pure: no DOM, no clocks, no timers inside. Every time comes in on the event, so the same
 * machine serves the keyboard on a desktop and a finger on a phone, and the whole thing is
 * testable without a browser. The component owns the adapters; this owns the rules.
 *
 *   idle ──press──> holding ──(held >= holdMs)──> ready ──release──> running ──press──> stopped
 *     ^                │                                                                   │
 *     └── release, too soon ──┘                                  record, next scramble ────┘
 *
 * With inspection on, one state is inserted: the first press-release starts `inspecting`,
 * and only the next hold arms the clock.
 */
import { Penalty } from './solve';

export type TimerPhase = 'idle' | 'holding' | 'ready' | 'inspecting' | 'running' | 'stopped';

export interface TimerOptions {
  /** How long the press must be held before releasing starts the clock. */
  holdMs: number;
  /** After a stop, how long presses are ignored, so one long press cannot stop and restart. */
  cooldownMs: number;
  inspection: boolean;
  /** Past this, the solve takes a +2 (WCA: 15s). */
  inspectionMs: number;
  /** Past this, the solve is a DNF (WCA: 17s). */
  inspectionDnfMs: number;
}

export const DEFAULT_TIMER_OPTIONS: TimerOptions = {
  holdMs: 350,
  cooldownMs: 250,
  inspection: false,
  inspectionMs: 15_000,
  inspectionDnfMs: 17_000,
};

/** A finished attempt, waiting to be recorded. */
export interface TimerResult {
  ms: number;
  penalty: Penalty;
}

export interface TimerState {
  phase: TimerPhase;
  /** When the current phase began. */
  since: number;
  /** Where a hold that was released too soon goes back to. */
  returnTo: 'idle' | 'stopped';
  /** When the clock started; null unless running or stopped. */
  startedAt: number | null;
  inspectionStartedAt: number | null;
  /** Decided when the clock starts, from the inspection time used. */
  pendingPenalty: Penalty;
  /** The attempt the component has not recorded yet. */
  result: TimerResult | null;
  /**
   * The press that stopped the clock has not been released yet. Until it is, no press is
   * accepted - otherwise one long thumb press stops the timer and immediately re-arms it.
   */
  awaitingRelease: boolean;
}

export type TimerEvent =
  | { type: 'press'; at: number }
  | { type: 'release'; at: number }
  /** The pointer left or the gesture was taken over: unwind without starting. */
  | { type: 'cancel'; at: number }
  /** A repaint: the only thing that promotes `holding` to `ready`. */
  | { type: 'tick'; at: number }
  | { type: 'reset'; at: number };

export function initialTimerState(at = 0): TimerState {
  return {
    phase: 'idle',
    since: at,
    returnTo: 'idle',
    startedAt: null,
    inspectionStartedAt: null,
    pendingPenalty: 'none',
    result: null,
    awaitingRelease: false,
  };
}

/** How long the clock has been running, or the time it finished on. */
export function elapsedMs(state: TimerState, now: number): number {
  if (state.phase === 'running' && state.startedAt !== null) return now - state.startedAt;
  return state.result?.ms ?? 0;
}

/** Whole seconds left of inspection; can go negative, which is where the penalties live. */
export function inspectionLeftMs(state: TimerState, now: number, options: TimerOptions): number {
  if (state.inspectionStartedAt === null) return options.inspectionMs;
  return options.inspectionMs - (now - state.inspectionStartedAt);
}

function penaltyForInspection(state: TimerState, at: number, options: TimerOptions): Penalty {
  if (state.inspectionStartedAt === null) return 'none';
  const used = at - state.inspectionStartedAt;
  if (used > options.inspectionDnfMs) return 'dnf';
  if (used > options.inspectionMs) return 'plus2';
  return 'none';
}

/** The whole rulebook. Returns a new state; never mutates the one given. */
export function reduce(state: TimerState, event: TimerEvent, options: TimerOptions): TimerState {
  const at = event.at;

  switch (event.type) {
    case 'reset':
      return initialTimerState(at);

    case 'press':
      switch (state.phase) {
        case 'running':
          return {
            ...state,
            phase: 'stopped',
            since: at,
            returnTo: 'stopped',
            result: {
              ms: Math.max(0, at - (state.startedAt ?? at)),
              penalty: state.pendingPenalty,
            },
            inspectionStartedAt: null,
            pendingPenalty: 'none',
            awaitingRelease: true,
          };

        case 'idle':
        case 'stopped': {
          // Guard 3: the press that stopped the clock must be released, and the cooldown
          // must have passed, before a new one counts.
          if (state.awaitingRelease) return state;
          if (state.phase === 'stopped' && at - state.since < options.cooldownMs) return state;
          return { ...state, phase: 'holding', since: at, returnTo: state.phase };
        }

        case 'inspecting':
          return { ...state, phase: 'holding', since: at };

        default:
          // Already pressed: key repeat, or a second finger.
          return state;
      }

    case 'tick':
      // Only a hold that will arm the clock gets promoted. When inspection is on and has not
      // started yet, the hold is only there to begin inspection, so it never becomes `ready`.
      if (state.phase !== 'holding') return state;
      if (options.inspection && state.inspectionStartedAt === null) return state;
      if (at - state.since < options.holdMs) return state;
      return { ...state, phase: 'ready', since: at };

    case 'release':
    case 'cancel': {
      if (state.awaitingRelease) return { ...state, awaitingRelease: false };

      if (state.phase === 'ready') {
        if (event.type === 'cancel') return { ...state, phase: state.returnTo, since: at };
        return {
          ...state,
          phase: 'running',
          since: at,
          startedAt: at,
          pendingPenalty: penaltyForInspection(state, at, options),
          result: null,
        };
      }

      if (state.phase === 'holding') {
        // Inspection has not started: this press-release is what starts it.
        if (options.inspection && state.inspectionStartedAt === null && event.type === 'release') {
          return { ...state, phase: 'inspecting', since: at, inspectionStartedAt: at };
        }
        // Released before the hold was long enough.
        return { ...state, phase: state.returnTo, since: at };
      }

      return state;
    }
  }
}

/** Clears the attempt once the component has recorded it. */
export function takeResult(state: TimerState): TimerState {
  return state.result === null ? state : { ...state, result: null };
}

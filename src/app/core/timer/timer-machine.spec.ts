import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMER_OPTIONS,
  TimerEvent,
  TimerOptions,
  TimerState,
  initialTimerState,
  reduce,
} from './timer-machine';

const HOLD = DEFAULT_TIMER_OPTIONS.holdMs;
const COOLDOWN = DEFAULT_TIMER_OPTIONS.cooldownMs;

function run(events: TimerEvent[], options: TimerOptions = DEFAULT_TIMER_OPTIONS): TimerState {
  return events.reduce((state, event) => reduce(state, event, options), initialTimerState(0));
}

const press = (at: number): TimerEvent => ({ type: 'press', at });
const release = (at: number): TimerEvent => ({ type: 'release', at });
const tick = (at: number): TimerEvent => ({ type: 'tick', at });

/** Hold long enough, then let go: the clock starts. */
const start = (at: number): TimerEvent[] => [press(at), tick(at + HOLD), release(at + HOLD)];

describe('timer machine', () => {
  it('holds, arms and starts', () => {
    expect(run([press(0)]).phase).toBe('holding');
    expect(run([press(0), tick(HOLD)]).phase).toBe('ready');
    expect(run(start(0)).phase).toBe('running');
  });

  it('does not arm before the hold is long enough', () => {
    expect(run([press(0), tick(HOLD - 1)]).phase).toBe('holding');
  });

  it('goes back to idle when the press was too short', () => {
    expect(run([press(0), release(HOLD - 1)]).phase).toBe('idle');
  });

  it('ignores key repeat while holding', () => {
    const state = run([press(0), press(10), press(20), tick(HOLD)]);
    expect(state.phase).toBe('ready');
    expect(state.since).toBe(HOLD);
  });

  it('times the solve from the release, not the press', () => {
    const state = run([...start(0), press(HOLD + 5_000)]);
    expect(state.result).toEqual({ ms: 5_000, penalty: 'none' });
  });

  it('stops on a press and keeps the time', () => {
    expect(run([...start(0), press(HOLD + 8_420)]).phase).toBe('stopped');
  });

  // Guard 3 in docs/timer.md: the press that stops must be released first.
  it('refuses a press until the stopping press is released', () => {
    const stopped = run([...start(0), press(HOLD + 5_000)]);
    const t = HOLD + 5_000;
    expect(reduce(stopped, press(t + COOLDOWN + 1), DEFAULT_TIMER_OPTIONS).phase).toBe('stopped');

    const released = reduce(stopped, release(t + 10), DEFAULT_TIMER_OPTIONS);
    expect(reduce(released, press(t + COOLDOWN + 1), DEFAULT_TIMER_OPTIONS).phase).toBe('holding');
  });

  it('refuses a press inside the cooldown', () => {
    const t = HOLD + 5_000;
    const released = run([...start(0), press(t), release(t + 10)]);
    expect(reduce(released, press(t + COOLDOWN - 1), DEFAULT_TIMER_OPTIONS).phase).toBe('stopped');
  });

  it('unwinds without starting when the gesture is cancelled', () => {
    const state = run([press(0), tick(HOLD), { type: 'cancel', at: HOLD + 1 }]);
    expect(state.phase).toBe('idle');
    expect(state.startedAt).toBeNull();
  });

  describe('with inspection on', () => {
    const options: TimerOptions = { ...DEFAULT_TIMER_OPTIONS, inspection: true };
    /** The first press-release starts inspection, whatever its length. */
    const inspect = (at: number): TimerEvent[] => [press(at), release(at + 10)];

    it('starts inspection on the first press-release', () => {
      const state = run(inspect(0), options);
      expect(state.phase).toBe('inspecting');
      expect(state.inspectionStartedAt).toBe(10);
    });

    it('does not arm the clock on that first hold', () => {
      expect(run([press(0), tick(HOLD)], options).phase).toBe('holding');
    });

    it('arms and starts on the next hold', () => {
      const state = run(
        [...inspect(0), press(1_000), tick(1_000 + HOLD), release(1_000 + HOLD)],
        options,
      );
      expect(state.phase).toBe('running');
      expect(state.pendingPenalty).toBe('none');
    });

    it('gives a +2 past fifteen seconds', () => {
      const t = 16_000;
      const state = run([...inspect(0), press(t), tick(t + HOLD), release(t + HOLD)], options);
      expect(state.pendingPenalty).toBe('plus2');
    });

    it('gives a DNF past seventeen seconds', () => {
      const t = 18_000;
      const state = run([...inspect(0), press(t), tick(t + HOLD), release(t + HOLD)], options);
      expect(state.pendingPenalty).toBe('dnf');
    });

    it('carries the inspection penalty onto the recorded solve', () => {
      const t = 16_000;
      const events = [
        ...inspect(0),
        press(t),
        tick(t + HOLD),
        release(t + HOLD),
        press(t + HOLD + 9_000),
      ];
      expect(run(events, options).result).toEqual({ ms: 9_000, penalty: 'plus2' });
    });
  });
});

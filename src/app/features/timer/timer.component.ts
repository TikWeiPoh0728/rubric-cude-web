import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Average, averageOf, bestOf } from '../../core/timer/averages';
import { ScrambleService } from '../../core/timer/scramble.service';
import { Penalty, Solve, effectiveMs, formatMs, formatSolve } from '../../core/timer/solve';
import {
  loadInspection,
  loadSolves,
  saveInspection,
  saveSolves,
  solveId,
} from '../../core/timer/solve-store';
import {
  DEFAULT_TIMER_OPTIONS,
  TimerEvent,
  TimerPhase,
  TimerResult,
  elapsedMs,
  initialTimerState,
  inspectionLeftMs,
  reduce,
  takeResult,
} from '../../core/timer/timer-machine';
import { frameLoop } from '../../shared/frame-loop';
import { prefersReducedMotion } from '../../shared/motion';
import { UiElementComponent } from '../../shared/ui/ui-element.component';
import { WarpField } from './warp-field';

/** The phases that need a repaint every frame. */
const LIVE_PHASES: readonly TimerPhase[] = ['holding', 'ready', 'inspecting', 'running'];

/** Elements that own the space bar themselves; a key there is never the timer's (guard 2). */
const INTERACTIVE = 'input, textarea, select, a, [contenteditable=""], [contenteditable="true"]';

interface WakeLockLike {
  release(): Promise<void>;
}

/** On the body, so the page chrome outside this component can step back too. */
const TIMING_CLASS = 'is-timing';

/** "#f08ac8" -> "240 138 200", the form used inside rgb(... / alpha). */
function rgbOf(hex: string): string {
  const n = parseInt(hex.replace('#', '').trim(), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

/**
 * The timer page (docs/timer.md). The rules all live in `timer-machine.ts`; this component is
 * the two adapters that feed it - a key on a desktop, a finger on a phone - plus the
 * browser-level guards that keep a hold-to-start surface usable on a touch screen.
 */
@Component({
  selector: 'app-timer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiElementComponent],
  templateUrl: './timer.component.html',
  styleUrl: './timer.component.scss',
  host: {
    '[class.is-live]': 'isLive()',
    '(document:keydown)': 'onKeyDown($event)',
    '(document:keyup)': 'onKeyUp($event)',
    '(window:pointerup)': 'onPointerUp($event)',
    '(window:pointercancel)': 'onPointerCancel($event)',
  },
})
export class TimerComponent implements OnInit, OnDestroy {
  protected readonly scrambles = inject(ScrambleService);
  private readonly warpCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('warp');
  private warp: WarpField | null = null;
  private readonly reduced = prefersReducedMotion();

  private readonly machine = signal(initialTimerState(0));
  private readonly now = signal(0);
  private readonly solves = signal<readonly Solve[]>(loadSolves());

  protected readonly scramble = signal<string | null>(null);
  protected readonly inspection = signal(loadInspection());
  protected readonly listOpen = signal(false);

  private stopLoop: (() => void) | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | null = null;
  private pointerId: number | null = null;
  private wakeLock: WakeLockLike | null = null;

  private readonly options = computed(() => ({
    ...DEFAULT_TIMER_OPTIONS,
    inspection: this.inspection(),
  }));

  protected readonly phase = computed(() => this.machine().phase);
  /** Everything but the digits steps back while the clock is live (themes.md §6). */
  protected readonly isLive = computed(() => this.phase() === 'running');

  protected readonly digits = computed(() => {
    const state = this.machine();
    if (state.phase === 'inspecting') {
      const left = inspectionLeftMs(state, this.now(), this.options());
      return String(Math.max(0, Math.ceil(left / 1000)));
    }
    if (state.phase === 'running') return formatMs(elapsedMs(state, this.now()), 1);
    const last = this.solves()[0];
    if (last === undefined) return formatMs(0);
    return formatSolve(last);
  });

  protected readonly hint = computed(() => {
    if (!this.scrambles.ready() && this.scramble() === null) return 'Preparing scrambles';
    switch (this.phase()) {
      case 'ready':
        return 'Release to start';
      case 'holding':
        return 'Keep holding';
      case 'inspecting':
        return this.inspectionCallout();
      case 'running':
        return '';
      default:
        return 'Hold to start';
    }
  });

  /**
   * The spoken callouts of a real inspection, as text - themes.md §7 rules out sounds. Past
   * the limits it says which penalty the solve is about to take, so the choice to go is informed.
   */
  private inspectionCallout(): string {
    const options = this.options();
    const used = options.inspectionMs - inspectionLeftMs(this.machine(), this.now(), options);
    if (used > options.inspectionDnfMs) return 'DNF';
    if (used > options.inspectionMs) return '+2';
    if (used >= 12_000) return '12 seconds';
    if (used >= 8_000) return '8 seconds';
    return 'Inspection — hold to arm';
  }

  /** The accessible name of the pad, which has to say what a press does now. */
  protected readonly padLabel = computed(() =>
    this.phase() === 'running' ? 'Stop the timer' : 'Hold to start the timer',
  );

  protected readonly best = computed(() => bestOf(this.solves()));
  protected readonly ao5 = computed(() => averageOf(this.solves(), 5));
  protected readonly ao12 = computed(() => averageOf(this.solves(), 12));
  protected readonly count = computed(() => this.solves().length);
  protected readonly recent = computed(() => this.solves().slice(0, 50));

  /** A new best single: strictly faster than anything before it, so a tie is not a PB. */
  protected readonly isPb = computed(() => {
    const solves = this.solves();
    if (solves.length < 2 || this.phase() === 'running') return false;
    const last = effectiveMs(solves[0]);
    const previousBest = bestOf(solves.slice(1));
    return last !== null && previousBest !== null && last < previousBest;
  });

  /** What a screen reader hears once, when a solve is recorded (never the live digits). */
  protected readonly announcement = computed(() => {
    const last = this.solves()[0];
    if (last === undefined || this.phase() === 'running') return '';
    return this.isPb() ? `${formatSolve(last)}. Personal best.` : formatSolve(last);
  });

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      const css = getComputedStyle(document.documentElement);
      const token = (name: string): string => rgbOf(css.getPropertyValue(name));
      const warp = new WarpField(
        this.warpCanvas().nativeElement,
        [token('--c-accent'), token('--c-main-4'), token('--c-ink'), token('--c-main-3')],
        this.reduced,
      );
      const resize = (): void => warp.resize(window.innerWidth, window.innerHeight);
      window.addEventListener('resize', resize);
      resize();
      this.warp = warp;

      destroyRef.onDestroy(() => {
        window.removeEventListener('resize', resize);
        warp.dispose();
      });
    });

    effect(() => {
      if (this.scramble() === null && this.scrambles.ready()) {
        this.scramble.set(this.scrambles.next());
      }
    });
    effect(() => saveSolves(this.solves()));
    effect(() => saveInspection(this.inspection()));
  }

  ngOnInit(): void {
    this.scrambles.start();
  }

  ngOnDestroy(): void {
    this.stopLoop?.();
    this.stopLoop = null;
    if (this.holdTimer !== null) clearTimeout(this.holdTimer);
    document.body.classList.remove(TIMING_CLASS);
    this.releaseWakeLock();
  }

  // ---- adapters -------------------------------------------------------------------------

  protected onPadPointerDown(event: PointerEvent): void {
    // Guard 6: the first finger owns the gesture; later ones are ignored until it ends.
    if (this.pointerId !== null) return;
    this.pointerId = event.pointerId;
    try {
      // Guard 5: capture, so a finger that slides off the pad still starts the clock.
      (event.target as Element).setPointerCapture(event.pointerId);
    } catch {
      // The pointer is already gone; the window-level listeners still finish the gesture.
    }
    event.preventDefault();
    this.dispatch({ type: 'press', at: performance.now() });
  }

  protected onPointerUp(event: PointerEvent): void {
    if (this.pointerId !== event.pointerId) return;
    this.pointerId = null;
    this.dispatch({ type: 'release', at: performance.now() });
  }

  protected onPointerCancel(event: PointerEvent): void {
    if (this.pointerId !== event.pointerId) return;
    this.pointerId = null;
    this.dispatch({ type: 'cancel', at: performance.now() });
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (!this.ownsKey(event)) return;
    if (event.repeat) return; // Guard 4: held keys repeat.

    if (this.phase() === 'running') {
      if (event.code === 'Space') event.preventDefault();
      this.dispatch({ type: 'press', at: performance.now() });
      return;
    }

    if (event.code === 'Space') {
      event.preventDefault(); // Guard 1: space scrolls the page.
      this.dispatch({ type: 'press', at: performance.now() });
      return;
    }

    if (this.phase() !== 'idle' && this.phase() !== 'stopped') return;
    switch (event.key.toLowerCase()) {
      case 'n':
        this.newScramble();
        break;
      case '2':
        this.togglePenalty('plus2');
        break;
      case 'd':
        this.togglePenalty('dnf');
        break;
    }
  }

  protected onKeyUp(event: KeyboardEvent): void {
    if (!this.ownsKey(event)) return;
    this.dispatch({ type: 'release', at: performance.now() });
  }

  /** The pad is a button, so it owns its own keys; any other control owns its own. */
  private ownsKey(event: KeyboardEvent): boolean {
    const target = event.target as HTMLElement | null;
    if (target === null) return true;
    if (target.classList.contains('pad')) return true;
    return target.closest(INTERACTIVE) === null && target.closest('button') === null;
  }

  // ---- the machine ----------------------------------------------------------------------

  private dispatch(event: TimerEvent): void {
    const before = this.machine();
    const after = reduce(before, event, this.options());
    if (after === before) return;

    this.machine.set(after);
    // Move the display clock with the state, not only with the next frame: frames are
    // throttled when the page is not visible, and a phase drawn from a stale timestamp shows
    // nonsense (an inspection opening at 22 instead of 15).
    this.now.set(event.at);
    if (after.result !== null) this.record(after.result);
    this.syncTravel();
    this.syncHoldTimer();
    this.syncLoop();
    this.syncWakeLock();
  }

  private record(result: TimerResult): void {
    const solve: Solve = {
      id: solveId(),
      startedAt: Date.now(),
      ms: result.ms,
      penalty: result.penalty,
      scramble: this.scramble() ?? '',
    };
    this.solves.update((list) => [solve, ...list]);
    this.machine.update(takeResult);
    // The scramble changes only here, never as a side effect of stopping (docs/timer.md §6).
    this.scramble.set(this.scrambles.next());
  }

  /** Repaint only. The clock's correctness comes from timestamps, never from frame counting. */
  private readonly onFrame = (now: number): void => {
    this.now.set(now);
  };

  /**
   * Arming is a scheduled transition, not a painted one. requestAnimationFrame is throttled
   * when the page is not visible or the device is saving power, and a timer that refuses to
   * arm because frames stopped would be a real fault - so the hold is timed, and frames only
   * draw.
   */
  private syncHoldTimer(): void {
    if (this.holdTimer !== null) {
      clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    const state = this.machine();
    const options = this.options();
    // A hold that only starts inspection never arms the clock.
    if (state.phase !== 'holding') return;
    if (options.inspection && state.inspectionStartedAt === null) return;

    const left = Math.max(0, options.holdMs - (performance.now() - state.since));
    this.holdTimer = setTimeout(() => this.dispatch({ type: 'tick', at: performance.now() }), left);
  }

  /**
   * The solve is the whole screen: the page chrome fades out, and the background starts
   * travelling. Both are tied to the one phase, so they can never disagree.
   */
  private syncTravel(): void {
    const running = this.phase() === 'running';
    if (running) this.warp?.start();
    else this.warp?.stop();
    document.body.classList.toggle(TIMING_CLASS, running);
  }

  private syncLoop(): void {
    const live = LIVE_PHASES.includes(this.phase());
    if (live && this.stopLoop === null) {
      this.stopLoop = frameLoop.add(this.onFrame);
    } else if (!live && this.stopLoop !== null) {
      this.stopLoop();
      this.stopLoop = null;
    }
  }

  // ---- page actions ---------------------------------------------------------------------

  protected newScramble(): void {
    const next = this.scrambles.next();
    if (next !== null) this.scramble.set(next);
  }

  protected togglePenalty(penalty: Penalty): void {
    this.solves.update((list) => {
      const last = list[0];
      if (last === undefined) return list;
      const next: Solve = { ...last, penalty: last.penalty === penalty ? 'none' : penalty };
      return [next, ...list.slice(1)];
    });
  }

  protected deleteLast(): void {
    this.solves.update((list) => list.slice(1));
  }

  protected clearSession(): void {
    this.solves.set([]);
  }

  protected toggleInspection(): void {
    this.inspection.update((on) => !on);
    this.dispatch({ type: 'reset', at: performance.now() });
  }

  protected toggleList(): void {
    this.listOpen.update((open) => !open);
  }

  protected penaltyOf(penalty: Penalty): boolean {
    return this.solves()[0]?.penalty === penalty;
  }

  protected readonly formatSolve = formatSolve;

  protected formatAverage(average: Average): string {
    if (average === null) return '—';
    if (average === 'dnf') return 'DNF';
    return formatMs(average);
  }

  protected formatBest(ms: number | null): string {
    return ms === null ? '—' : formatMs(ms);
  }

  // ---- the screen ------------------------------------------------------------------------

  /** Guard 11: hold the screen awake from the moment the clock is armed until it stops. */
  private syncWakeLock(): void {
    const want = this.phase() === 'ready' || this.phase() === 'running';
    if (want && this.wakeLock === null) {
      const nav = navigator as Navigator & {
        wakeLock?: { request(type: 'screen'): Promise<WakeLockLike> };
      };
      nav.wakeLock
        ?.request('screen')
        .then((lock) => (this.wakeLock = lock))
        .catch(() => undefined); // Unsupported, or the tab is hidden: not worth telling anyone.
    } else if (!want) {
      this.releaseWakeLock();
    }
  }

  private releaseWakeLock(): void {
    this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = null;
  }
}

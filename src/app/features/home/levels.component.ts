import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SparkBurst } from './spark-burst';

interface Level {
  /** 1..3: drives the difficulty meter and how intense the card looks. */
  rank: 1 | 2 | 3;
  name: string;
  summary: string;
  features: string[];
  cta: string;
  route: string;
}

const LEVELS: Level[] = [
  {
    rank: 1,
    name: 'Beginner',
    summary: "Can't solve the cube yet",
    features: ['Scan your cube with the camera', 'Every move shown step by step', 'A tutorial that starts at layer one'],
    cta: 'Start learning',
    route: '/tutorial',
  },
  {
    rank: 2,
    name: 'Intermediate',
    summary: 'Can solve it, want to get faster',
    features: ['A competition-style timer', 'CFOP solutions to learn from', 'Scramble, solve, repeat'],
    cta: 'Start timing',
    route: '/timer',
  },
  {
    rank: 3,
    name: 'Pro',
    summary: 'Chasing the fewest moves and optimal solutions',
    features: ['Near-optimal solutions in moves', 'Compare methods side by side', 'Built for record attempts'],
    cta: 'Find the best solve',
    route: '/solution',
  },
];

// Intermediate: the glow flickers like the neon word (docs/themes.md §9), every INTER_PERIOD seconds.
const INTER_PERIOD = 4;
const INTER_REST = 0.5; // resting opacity of its glow layer
const INTER_DARK_MAX = 0.3;
/** [level, seconds] steps of one flicker; the last level is the resting one. */
const INTER_FLICKER: [number, number][] = [
  [1, 0.05], [0.05, 0.07], [1, 0.05], [0.2, 0.09], [1, 0.06], [0.35, 0.05], [INTER_REST, 0.12],
];

// Pro: a failing lamp. Random stutter now and then, with a burst of sparks.
const PRO_REST = 0.75;
const PRO_DARK_MAX = 0.55;
/** Brightness a stutter step can take: it often drops to dark, and surges back to full. */
const PRO_LEVELS = [0, 0, 0.08, 0.35, 1, 1];
const PRO_GAP_SECONDS: [number, number] = [1.2, 4.5];
/** The spark canvas extends this far beyond the card on every side (px); keep in sync with the stylesheet. */
const SPARK_PAD = 60;

/** One notch of a mouse wheel scrolls about this many pixels. */
const WHEEL_NOTCH_PX = 100;
/** How many wheel notches the user has to scroll after the cards come into view before they appear. */
const EXTRA_NOTCHES = 3;
/** Never ask for the last bit of the page: the trigger must stay reachable. */
const REACHABLE_MARGIN_PX = 40;

/**
 * Scroll position (px) at which the three cards start: the usual "grid top at 80% of the screen"
 * line, plus a few wheel notches. On a page with little room to scroll the extra distance shrinks,
 * so the cards can always be reached. Re-measured on every ScrollTrigger refresh.
 */
function playAfterExtraScroll(grid: Element): () => number {
  return () => {
    const natural = grid.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.8;
    const furthest = ScrollTrigger.maxScroll(window) - REACHABLE_MARGIN_PX;
    return Math.min(natural + EXTRA_NOTCHES * WHEEL_NOTCH_PX, Math.max(natural, furthest));
  };
}

/**
 * Keeps the `.is-emerging` filter (grey + dim, driven by --tone) on a card only while its color is
 * not yet back. Works in both directions, so scrolling back up drains the color again.
 */
function toggleEmerging(this: gsap.core.Tween): void {
  const done = this.progress() >= 1;
  for (const card of this.targets() as HTMLElement[]) card.classList.toggle('is-emerging', !done);
}

/**
 * "What's your level?" - the section under the Home hero (docs/themes.md §14b).
 *
 * Structure of the animation, so the transforms never fight:
 *  - GSAP animates the outer `.card-wrap` (opacity, x, y, scale) and, separately, `--tone` on the card;
 *  - the hover lift is CSS on the inner `.card` (transform).
 * The start states are also in the stylesheet (inside `prefers-reduced-motion: no-preference`), so
 * nothing shows in its final state before GSAP takes over.
 */
@Component({
  selector: 'app-levels',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './levels.component.html',
  styleUrl: './levels.component.scss',
})
export class LevelsComponent implements AfterViewInit, OnDestroy {
  protected readonly levels = LEVELS;
  protected readonly meter = [1, 2, 3];

  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private ctx?: gsap.Context;
  private mm?: gsap.MatchMedia;

  ngAfterViewInit(): void {
    this.zone.runOutsideAngular(() => {
      gsap.registerPlugin(ScrollTrigger);
      const root = this.host.nativeElement;

      this.ctx = gsap.context(() => {
        this.mm = gsap.matchMedia();
        // Reduced motion: nothing is added, the section is simply there. `wide` re-builds the
        // animation when the layout switches between three columns and one.
        this.mm.add(
          {
            motion: '(prefers-reduced-motion: no-preference)',
            wide: '(min-width: 861px)',
          },
          context => {
            if (!context.conditions?.['motion']) return;
            return this.build(root, !!context.conditions['wide']);
          },
        );
      }, root);
    });
  }

  ngOnDestroy(): void {
    this.mm?.revert();
    this.ctx?.revert();
  }

  /** Creates every tween and ScrollTrigger of the section. Returns the cleanup for the extra DOM state. */
  private build(root: HTMLElement, wide: boolean): () => void {
    const q = <T extends Element>(s: string) => root.querySelector<T>(s)!;
    const title = q('.title-inner');
    const sub = q('.sub');
    const rule = q('.rule');
    const head = q('.head');
    const grid = q('.grid');
    const wraps = Array.from(root.querySelectorAll<HTMLElement>('.card-wrap'));
    const cardOf = (wrap: Element) => wrap.querySelector<HTMLElement>('.card')!;
    const cards = wraps.map(cardOf);

    // Colors start drained and dim; the class is what turns the filter on.
    for (const card of cards) card.classList.add('is-emerging');
    gsap.set(cards, { '--tone': 0 });
    gsap.set(wraps, { opacity: 0 });

    // Seam between the sections: the line draws left to right with the scroll.
    gsap.fromTo(rule, { scaleX: 0, opacity: 1 }, {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: { trigger: rule, start: 'top 98%', end: 'top 62%', scrub: true },
    });

    // Title: a scrubbed reveal. It is exactly as far along as the scroll position says.
    // (opacity 1 is set together with the start position, which sits below the mask, so nothing flashes)
    gsap.fromTo(title, { yPercent: 110, opacity: 1 }, {
      yPercent: 0,
      ease: 'none',
      scrollTrigger: { trigger: head, start: 'top 92%', end: 'top 58%', scrub: true },
    });
    gsap.fromTo(sub, { opacity: 0, y: 12 }, {
      opacity: 1,
      y: 0,
      ease: 'none',
      scrollTrigger: { trigger: head, start: 'top 80%', end: 'top 50%', scrub: true },
    });

    // The color coming back: slow, so it reads as the card "switching on".
    const colorIn = { '--tone': 1, duration: 1.8, ease: 'power2.inOut', onUpdate: toggleEmerging };

    if (wide) {
      // Three columns: the cards come out of the middle one, left and right, as the colors come in.
      const [left, middle, right] = wraps;
      const centre = (el: HTMLElement) => el.offsetLeft + el.offsetWidth / 2;
      // Where a card has to start so that it sits exactly behind the middle one (re-measured on refresh).
      const behindMiddle = (_: number, el: HTMLElement) => centre(middle) - centre(el);
      gsap.set(middle, { zIndex: 2 });
      gsap.set([left, right], { zIndex: 1 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: grid,
          start: playAfterExtraScroll(grid),
          toggleActions: 'play none none reverse', // scrolling back up past the section plays it backwards
          invalidateOnRefresh: true,
        },
      });
      // The middle card first, then the left and right cards together (no stagger between the two).
      tl.fromTo(middle, { y: 36, scale: 0.94, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'expo.out' }, 0)
        .fromTo([left, right], { y: 36, scale: 0.94, opacity: 0 },
          { y: 0, scale: 1, opacity: 1, duration: 0.5, ease: 'expo.out' }, 0.12)
        .fromTo([left, right], { x: behindMiddle },
          { x: 0, duration: 0.8, ease: 'expo.out' }, 0.3)
        .fromTo(cards, { '--tone': 0 }, colorIn, 0.25);
    } else {
      // One column: no sideways split. Cards that arrive together stagger; scrolling back up reverses them.
      const play = (batch: Element[]) => {
        const group = batch as HTMLElement[];
        gsap.to(group, { opacity: 1, y: 0, duration: 0.5, ease: 'expo.out', stagger: 0.12, overwrite: 'auto' });
        gsap.to(group.map(cardOf), { ...colorIn, overwrite: 'auto' });
      };
      const reverse = (batch: Element[]) => {
        const group = batch as HTMLElement[];
        gsap.to(group, { opacity: 0, y: 48, duration: 0.4, ease: 'expo.in', stagger: 0.08, overwrite: 'auto' });
        gsap.to(group.map(cardOf), { '--tone': 0, duration: 0.4, ease: 'none', onUpdate: toggleEmerging, overwrite: 'auto' });
      };
      gsap.set(wraps, { y: 48 });
      ScrollTrigger.batch(wraps, {
        start: 'top 88%',
        onEnter: play,
        onLeaveBack: reverse,
      });
    }

    const stopFx = this.startFx(root);
    return () => {
      stopFx();
      cards.forEach(card => card.classList.remove('is-emerging'));
    };
  }

  /**
   * The two "alive" cards (docs/themes.md §14b), each only while it is on screen:
   *  - Intermediate: its glow flickers like the neon word, once every INTER_PERIOD seconds.
   *  - Pro: a lamp that is failing. At random moments its light stutters (and drops to dark) and
   *    sparks burst from its edge.
   * Both use two overlay layers inside the card (`.fx-glow`, `.fx-dark`); the sparks live on a canvas
   * around the Pro card. Returns a function that stops everything.
   */
  private startFx(root: HTMLElement): () => void {
    const wraps = Array.from(root.querySelectorAll<HTMLElement>('.card-wrap'));
    const layer = (wrap: HTMLElement, name: string) => wrap.querySelector<HTMLElement>(name)!;
    const cleanups: (() => void)[] = [];
    const whileOnScreen = (wrap: HTMLElement, on: () => void, off: () => void) => {
      const trigger = ScrollTrigger.create({
        trigger: wrap,
        start: 'top bottom',
        end: 'bottom top',
        onToggle: self => (self.isActive ? on() : off()),
      });
      cleanups.push(() => { trigger.kill(); off(); });
    };

    // --- Intermediate: a flicker every INTER_PERIOD seconds -----------------------------------
    const inter = wraps[1];
    const interGlow = layer(inter, '.fx-glow');
    const interDark = layer(inter, '.fx-dark');
    gsap.set(interGlow, { opacity: INTER_REST });
    gsap.set(interDark, { opacity: 0 });
    const interLoop = gsap.timeline({ paused: true, repeat: -1, defaults: { ease: 'none' } });
    const flickerSeconds = INTER_FLICKER.reduce((sum, [, seconds]) => sum + seconds, 0);
    interLoop.to({}, { duration: INTER_PERIOD - flickerSeconds }); // steady until the next flicker
    for (const [level, seconds] of INTER_FLICKER) {
      interLoop.to(interGlow, { opacity: level, duration: seconds });
      interLoop.to(interDark, { opacity: darkFor(level, INTER_REST, INTER_DARK_MAX), duration: seconds }, '<');
    }
    whileOnScreen(inter, () => interLoop.play(), () => interLoop.pause());
    cleanups.push(() => interLoop.kill());

    // --- Pro: a failing lamp with sparks -------------------------------------------------------
    const pro = wraps[2];
    const proGlow = layer(pro, '.fx-glow');
    const proDark = layer(pro, '.fx-dark');
    const canvas = layer(pro, '.sparks') as unknown as HTMLCanvasElement;
    const sparks = new SparkBurst(canvas, rgbOf(getComputedStyle(root).getPropertyValue('--c-accent')));
    const sizeCanvas = () => sparks.resize(canvas.clientWidth, canvas.clientHeight);
    const ro = new ResizeObserver(sizeCanvas);
    ro.observe(canvas);
    sizeCanvas();
    cleanups.push(() => { ro.disconnect(); sparks.dispose(); });

    const proRest = () => {
      gsap.set(proGlow, { opacity: PRO_REST });
      gsap.set(proDark, { opacity: 0 });
    };
    proRest();

    /** One spark burst at a random point on the card's edge, thrown outward. */
    const spark = () => {
      const w = canvas.clientWidth - 2 * SPARK_PAD;
      const h = canvas.clientHeight - 2 * SPARK_PAD;
      const edge = Math.random();
      const along = gsap.utils.random(0.12, 0.88);
      if (edge < 0.5) sparks.burst(SPARK_PAD + w * along, SPARK_PAD, -Math.PI / 2); // top
      else if (edge < 0.75) sparks.burst(SPARK_PAD, SPARK_PAD + h * along * 0.8, Math.PI); // left
      else if (edge < 0.95) sparks.burst(SPARK_PAD + w, SPARK_PAD + h * along * 0.8, 0); // right
      else sparks.burst(SPARK_PAD + w * along, SPARK_PAD + h, Math.PI / 2); // bottom
    };

    let pending: gsap.core.Tween | null = null;
    let running: gsap.core.Timeline | null = null;

    const fire = () => {
      pending = null;
      const tl = gsap.timeline({
        defaults: { ease: 'none' },
        onComplete: () => { running = null; schedule(); },
      });
      running = tl;
      const steps = Math.round(gsap.utils.random(6, 10));
      let sparked = false;
      let wasDark = false;
      for (let i = 0; i < steps; i++) {
        const level = PRO_LEVELS[Math.floor(Math.random() * PRO_LEVELS.length)];
        const seconds = gsap.utils.random(0.03, 0.11);
        tl.to(proGlow, { opacity: level, duration: seconds });
        tl.to(proDark, { opacity: darkFor(level, 1, PRO_DARK_MAX), duration: seconds }, '<');
        if (level >= 1 && wasDark && !sparked) {
          sparked = true;
          tl.call(spark, undefined, '<'); // the first time it catches again after going dark
        }
        wasDark = wasDark || level < 0.4;
      }
      // The last, brightest surge, with a burst, then it settles.
      tl.to(proGlow, { opacity: 1, duration: 0.05 })
        .to(proDark, { opacity: 0, duration: 0.05 }, '<')
        .call(spark, undefined, '<');
      if (Math.random() < 0.5) tl.call(spark, undefined, '+=0.09');
      tl.to(proGlow, { opacity: PRO_REST, duration: 0.4, ease: 'power2.out' })
        .to(proDark, { opacity: 0, duration: 0.4 }, '<');
    };
    const schedule = () => {
      pending = gsap.delayedCall(gsap.utils.random(PRO_GAP_SECONDS[0], PRO_GAP_SECONDS[1]), fire);
    };
    const halt = () => {
      pending?.kill();
      running?.kill();
      pending = running = null;
      proRest();
    };
    whileOnScreen(pro, () => { if (!pending && !running) schedule(); }, halt);

    return () => cleanups.forEach(fn => fn());
  }
}

/** How dark the card gets while its glow is at `level` (0 at the resting level, `max` when fully out). */
function darkFor(level: number, rest: number, max: number): number {
  return Math.min(1, Math.max(0, (rest - level) / rest)) * max;
}

/** "#f08ac8" -> "240 138 200", the form used inside rgb(... / alpha). */
function rgbOf(hex: string): string {
  const n = parseInt(hex.replace('#', '').trim(), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

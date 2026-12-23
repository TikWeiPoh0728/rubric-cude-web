import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostBinding, NgZone,
  afterNextRender, inject, viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion, registerEases } from '../../shared/motion';
import { BokehField } from './bokeh-field';
import { FallingMoves } from './falling-moves';
import { GlowState, HeroCubeScene, HeroPalette } from './hero-cube-scene';
import { HowItWorksComponent } from './how-it-works.component';
import { LevelsComponent } from './levels.component';

/** Brightness of the neon tube during ignition, as [level, seconds] steps. */
const IGNITION: [number, number][] = [
  [0.9, 0.05], [0.15, 0.07], [1, 0.05], [0.35, 0.09], [1, 0.06], [0.6, 0.05], [1, 0.12],
];

/** Seconds between two flickers of the neon word, once it is lit. */
const NEON_PERIOD = 7;

/** The glow behind the cube is updated at most this often (ms): about 30 times a second. */
const GLOW_MIN_INTERVAL_MS = 33;

/** "#f08ac8" -> "240 138 200", the form used inside rgb(... / alpha). */
function rgbOf(hex: string): string {
  const n = parseInt(hex.replace('#', '').trim(), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LevelsComponent, HowItWorksComponent],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent {
  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly bokeh = viewChild.required<ElementRef<HTMLCanvasElement>>('bokeh');
  private readonly fall = viewChild.required<ElementRef<HTMLCanvasElement>>('fall');

  private readonly reduced = prefersReducedMotion();
  /** The hero is scrolled out of view: its own looping animation is stopped. */
  private heroGone = false;
  /** The neon word has finished its first ignition, so the 7 s loop may run. */
  private neonReady = false;

  @HostBinding('class.is-static') protected get isStatic(): boolean {
    return this.reduced;
  }

  constructor() {
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      this.zone.runOutsideAngular(() => {
        registerEases();
        const root = this.host.nativeElement;
        const canvas = this.canvas().nativeElement;
        const stage = this.stage().nativeElement;

        const scene = this.createScene(canvas, stage, root);
        const bokeh = this.createBokeh();
        const falling = this.createFalling();
        const resizeAll = () => {
          scene?.resize(stage.clientWidth, stage.clientHeight);
          // The background layers are fixed to the viewport, not to the (tall) page.
          bokeh.resize(window.innerWidth, window.innerHeight);
          falling.resize(window.innerWidth, window.innerHeight);
        };
        const ro = new ResizeObserver(resizeAll);
        ro.observe(stage);
        window.addEventListener('resize', resizeAll);
        resizeAll();
        // The cube belongs to the hero: it stops rendering once it is off screen.
        const io = new IntersectionObserver(([e]) => scene?.setVisible(e.isIntersecting));
        io.observe(stage);
        // The background layers belong to the whole page: they run while any of it is on screen.
        const ioPage = new IntersectionObserver(([e]) => {
          bokeh.setVisible(e.isIntersecting);
          falling.setVisible(e.isIntersecting);
        });
        ioPage.observe(root);

        const ctx = gsap.context(() => {
          if (this.reduced) return;
          gsap.registerPlugin(ScrollTrigger);
          const neonLoop = this.intro(root, scene);
          this.leaveHero(root, neonLoop);
        }, root);

        destroyRef.onDestroy(() => {
          ctx.revert();
          ro.disconnect();
          window.removeEventListener('resize', resizeAll);
          io.disconnect();
          ioPage.disconnect();
          scene?.dispose();
          bokeh.dispose();
          falling.dispose();
        });
      });
    });
  }

  private tokens(): (name: string) => string {
    const css = getComputedStyle(document.documentElement);
    return name => css.getPropertyValue(name).trim();
  }

  private createBokeh(): BokehField {
    const token = this.tokens();
    const colors = [
      rgbOf(token('--c-accent')), rgbOf(token('--c-main-4')), rgbOf(token('--c-accent')),
      rgbOf(token('--c-main-4')), rgbOf(token('--c-ink')), rgbOf(token('--c-main-3')),
    ];
    return new BokehField(this.bokeh().nativeElement, colors, this.reduced);
  }

  private createFalling(): FallingMoves {
    const token = this.tokens();
    const family = token('--font-body') || 'sans-serif';
    return new FallingMoves(this.fall().nativeElement, rgbOf(token('--c-ink')), family, this.reduced);
  }

  private createScene(canvas: HTMLCanvasElement, stage: HTMLElement, root: HTMLElement): HeroCubeScene | null {
    const token = this.tokens();
    // Same face scheme as the editor (src/app/shared/colors.ts), in neon.
    const palette: HeroPalette = {
      body: token('--c-main-1'),
      tint: token('--c-main-2'),
      rim: token('--c-accent'),
      key: token('--c-main-4'),
      ink: token('--c-ink'),
      faces: {
        U: token('--cube-yellow'),
        D: token('--cube-white'),
        F: token('--cube-green'),
        B: token('--cube-blue'),
        R: token('--cube-orange'),
        L: token('--cube-red'),
      },
    };

    // Writing these four variables repaints a large blended layer, so it is done at most 30 times a
    // second, and not at all while the values have not changed (the glow is steady most of the time).
    let lastGlow = '';
    let lastGlowAt = 0;
    const hooks = {
      // The background glow near the cube follows the lit stickers.
      onGlow: (g: GlowState) => {
        const now = performance.now();
        if (now - lastGlowAt < GLOW_MIN_INTERVAL_MS) return;
        const tint = `${Math.round(g.r)} ${Math.round(g.g)} ${Math.round(g.b)}`;
        const alpha = g.a.toFixed(3);
        const x = `${g.x.toFixed(1)}%`;
        const y = `${g.y.toFixed(1)}%`;
        const key = `${tint}|${alpha}|${x}|${y}`;
        if (key === lastGlow) return;
        lastGlow = key;
        lastGlowAt = now;
        stage.style.setProperty('--tint', tint);
        stage.style.setProperty('--tint-a', alpha);
        stage.style.setProperty('--tint-x', x);
        stage.style.setProperty('--tint-y', y);
      },
    };

    try {
      return new HeroCubeScene(canvas, palette, this.reduced ? 0 : 0.07, !this.reduced, hooks);
    } catch {
      return null; // no WebGL: the copy still works
    }
  }

  /** Eyebrow fades in, slogan lines slide up, then the neon word ignites and keeps re-flickering. */
  private intro(root: HTMLElement, scene: HeroCubeScene | null): gsap.core.Timeline {
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    const lines = root.querySelectorAll('.line-inner');
    const neon = q('.neon');
    const slogan = q('.slogan');

    const tl = gsap.timeline({ defaults: { ease: 'enter' } });
    tl.to(q('.eyebrow'), { opacity: 1, duration: 1, ease: 'enter' }, 0.15)
      .to(lines, { y: 0, yPercent: 0, duration: 1.1, stagger: 0.12 }, 0.3)
      .add(() => slogan.classList.add('is-revealed'))
      .fromTo(q('.actions'), { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 1 }, 1.05);

    // After the first ignition the same flicker repeats every NEON_PERIOD seconds.
    const ignitionSeconds = IGNITION.reduce((sum, [, seconds]) => sum + seconds, 0);
    const repeat = gsap.timeline({ paused: true, repeat: -1, defaults: { ease: 'none' } });
    repeat.to(neon, { '--glow': 1, duration: NEON_PERIOD - ignitionSeconds });
    for (const [level, seconds] of IGNITION) repeat.to(neon, { '--glow': level, duration: seconds });

    const ignite = gsap.timeline({ defaults: { ease: 'none' } });
    for (const [level, seconds] of IGNITION) ignite.to(neon, { '--glow': level, duration: seconds });
    ignite.call(() => {
      this.neonReady = true;
      if (!this.heroGone) repeat.play();
    });
    tl.add(ignite, 1.25);

    tl.to(this.canvas().nativeElement, { opacity: 1, duration: 1.4 }, 0.2);
    tl.to([q('.bokeh'), q('.fall')], { opacity: 1, duration: 2, ease: 'enter' }, 0.4);
    if (scene) {
      tl.fromTo(scene.root.scale, { x: 0.88, y: 0.88, z: 0.88 }, { x: 1, y: 1, z: 1, duration: 1.6 }, 0.2);
    }
    return repeat;
  }

  /**
   * Hero -> next section (docs/themes.md §14c). While the hero scrolls away, its copy and cube lift,
   * shrink and fade with the scroll (scrubbed, no easing). Once it is fully gone its own loop is
   * stopped; it starts again when the user scrolls back. The page-wide background keeps running.
   */
  private leaveHero(root: HTMLElement, neonLoop: gsap.core.Timeline): void {
    const q = (s: string) => root.querySelector<HTMLElement>(s)!;
    const hero = q('.home');
    const scrub = { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.5 };

    gsap.to(q('.copy'), { y: -90, opacity: 0, ease: 'none', scrollTrigger: scrub });
    gsap.to(q('.stage'), { y: -60, scale: 0.93, opacity: 0, ease: 'none', scrollTrigger: scrub });
    gsap.to(q('.glow'), { opacity: 0, ease: 'none', scrollTrigger: scrub });

    ScrollTrigger.create({
      trigger: hero,
      start: 'bottom top',
      onEnter: () => {
        this.heroGone = true;
        neonLoop.pause();
      },
      onLeaveBack: () => {
        this.heroGone = false;
        if (this.neonReady) neonLoop.play();
      },
    });
  }
}

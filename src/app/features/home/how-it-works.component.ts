import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, NgZone, OnDestroy, PLATFORM_ID, inject,
} from '@angular/core';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { HeroPalette } from './hero-cube-scene';
import { HowCubeScene } from './how-cube-scene';

interface Step {
  n: 1 | 2 | 3;
  title: string;
  body: string;
  /** Step 2 offers a choice between two methods. */
  methods?: { name: string; note: string }[];
}

const STEPS: Step[] = [
  {
    n: 1,
    title: 'Input your scramble',
    body: 'Enter the colors on the 3D cube.',
  },
  {
    n: 2,
    title: 'Choose your method',
    body: 'Two ways to solve the same cube.',
    methods: [
      { name: 'Kociemba', note: 'Optimal' },
      { name: 'CFOP', note: 'Human-friendly' },
    ],
  },
  {
    n: 3,
    title: 'Follow along',
    body: 'Watch the cube solve step by step.',
  },
];

/** The pinned part lasts this many screen heights of scrolling. */
const PIN_SCREENS = 3;

/**
 * Where on the scroll the cube is, as 0..1 of the whole pinned scroll (docs/themes.md §14e):
 * the colors arrive during the first part, then the solve runs to the end.
 */
const PAINT_END = 0.3;
/** Steps 2 and 3 start here; each cross-fade takes STEP_FADE. */
const STEP_STARTS = [0, 0.3, 0.6];
const STEP_FADE = 0.06;

/** What the still pictures on small screens show: [paint, solve] for each step. */
const STILL_POSES: [number, number][] = [[0.6, 0], [1, 0], [1, 1]];
const STILL_SIZE = 640;

/** "How it works" under the level cards (docs/themes.md §14e). */
@Component({
  selector: 'app-how-it-works',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './how-it-works.component.html',
  styleUrl: './how-it-works.component.scss',
})
export class HowItWorksComponent implements AfterViewInit, OnDestroy {
  protected readonly steps = STEPS;

  private readonly zone = inject(NgZone);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly platformId = inject(PLATFORM_ID);
  private ctx?: gsap.Context;
  private mm?: gsap.MatchMedia;

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.zone.runOutsideAngular(() => {
      gsap.registerPlugin(ScrollTrigger);
      const root = this.host.nativeElement;

      this.ctx = gsap.context(() => {
        this.mm = gsap.matchMedia();
        // Wide screen with motion: pinned, scroll-driven. Anywhere else (phones, reduced motion):
        // no pin, the steps are stacked and each shows a still picture of the cube.
        this.mm.add('(min-width: 861px) and (prefers-reduced-motion: no-preference)', () => this.pinned(root));
        this.mm.add('(max-width: 860px), (prefers-reduced-motion: reduce)', () => this.stacked(root));
      }, root);
    });
  }

  ngOnDestroy(): void {
    this.mm?.revert();
    this.ctx?.revert();
  }

  /** The cube palette, read from the same CSS tokens as the hero cube. */
  private palette(): HeroPalette {
    const css = getComputedStyle(document.documentElement);
    const token = (name: string) => css.getPropertyValue(name).trim();
    return {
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
  }

  /** `--header-h` in pixels (it is written in rem). */
  private headerHeight(): number {
    const css = getComputedStyle(document.documentElement);
    const value = css.getPropertyValue('--header-h').trim();
    return value.endsWith('rem') ? parseFloat(value) * parseFloat(css.fontSize) : parseFloat(value) || 0;
  }

  /** The pinned, scroll-driven version. Returns the cleanup for everything made outside GSAP. */
  private pinned(root: HTMLElement): () => void {
    const q = <T extends Element>(s: string) => root.querySelector<T>(s)!;
    const qa = <T extends Element>(s: string) => Array.from(root.querySelectorAll<T>(s));
    const canvas = q<HTMLCanvasElement>('.stage canvas');
    const stage = q('.stage');
    const steps = qa<HTMLElement>('.step');
    const methods = qa<HTMLElement>('.method');
    const fill = q('.rail-fill');
    const readoutCount = q('.readout-count');
    const readoutMove = q('.readout-move');

    let scene: HowCubeScene | null = null;
    try {
      scene = new HowCubeScene(canvas, this.palette(), {
        onMove: (current, total, label) => {
          readoutCount.textContent = `${String(current).padStart(2, '0')}/${total}`;
          readoutMove.textContent = label || '-';
        },
      });
    } catch {
      return () => undefined; // no WebGL: the steps still read as text
    }
    const cube = scene;
    const ro = new ResizeObserver(() => cube.resize(stage.clientWidth, stage.clientHeight));
    ro.observe(stage);
    cube.resize(stage.clientWidth, stage.clientHeight);
    const io = new IntersectionObserver(([e]) => cube.setVisible(e.isIntersecting));
    io.observe(stage);

    const progress = { paint: 0, solve: 0 };
    const apply = () => cube.setProgress(progress.paint, progress.solve);

    // Start states, so nothing shows in its final state before the timeline takes over.
    gsap.set(steps.slice(1), { opacity: 0, y: 24 });

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: root,
        start: () => `top top+=${this.headerHeight()}`,
        end: () => `+=${window.innerHeight * PIN_SCREENS}`,
        pin: true,
        scrub: 1, // the cube and the text follow the scroll with a one-second catch-up
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // The cube: colors first, then the solve, both tied to the scroll position.
    tl.to(progress, { paint: 1, duration: PAINT_END, onUpdate: apply }, 0)
      .to(progress, { solve: 1, duration: 1 - PAINT_END, onUpdate: apply }, PAINT_END)
      .to(fill, { scaleY: 1, duration: 1 }, 0);

    // The text: each step fades out and the next fades in, at fixed points of the scroll.
    for (let i = 1; i < steps.length; i++) {
      const at = STEP_STARTS[i];
      tl.to(steps[i - 1], { opacity: 0, y: -24, duration: STEP_FADE }, at - STEP_FADE / 2)
        .fromTo(steps[i], { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: STEP_FADE }, at);
    }

    // Step 2: the two methods light up in turn, and the second is the one that stays chosen.
    const [kociemba, cfop] = methods;
    const choose = STEP_STARTS[1] + STEP_FADE;
    tl.to(kociemba, { '--on': 1, duration: 0.04 }, choose)
      .to(kociemba, { '--on': 0, duration: 0.04 }, choose + 0.1)
      .to(cfop, { '--on': 1, duration: 0.04 }, choose + 0.1);

    apply();

    return () => {
      ro.disconnect();
      io.disconnect();
      cube.dispose();
    };
  }

  /** Phones and reduced motion: draw three still pictures of the cube, once, and show them in the steps. */
  private stacked(root: HTMLElement): () => void {
    const images = Array.from(root.querySelectorAll<HTMLImageElement>('.step-img'));
    const canvas = document.createElement('canvas');
    let scene: HowCubeScene | null = null;
    try {
      scene = new HowCubeScene(canvas, this.palette(), {}, false);
      scene.resize(STILL_SIZE / (Math.min(window.devicePixelRatio || 1, 1.5)), STILL_SIZE / (Math.min(window.devicePixelRatio || 1, 1.5)));
      images.forEach((img, i) => {
        const [paint, solve] = STILL_POSES[i];
        scene!.setProgress(paint, solve);
        img.src = scene!.toDataURL();
      });
    } catch {
      // no WebGL: the steps still read as text
    } finally {
      scene?.dispose();
    }
    return () => {
      images.forEach(img => img.removeAttribute('src'));
    };
  }
}

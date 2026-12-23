/**
 * A few soft, out-of-focus lights drifting very slowly upward behind the page (docs/themes.md §14).
 * Few, blurred, in theme colors only, with a small parallax by depth when the pointer moves.
 * Drawn on a half-resolution canvas, since every dot is soft anyway.
 */
import { frameLoop } from '../../shared/frame-loop';

interface Dot {
  /** 0..1 across the field, wrapping. */
  x: number;
  y: number;
  /** Radius as a fraction of the field's short side. */
  radius: number;
  /** 0 (far) .. 1 (near): scales the parallax and the drift speed. */
  depth: number;
  rgb: string;
  alpha: number;
  phase: number;
  /** Seconds for one slow fade in and out. */
  period: number;
}

const COUNT = 26;
const DRIFT_PER_SECOND = 0.006; // of the field height, at depth 1
const PARALLAX_PIXELS = 26;
const SCALE = 0.5;
/** The dots drift and breathe over many seconds: 30 drawn frames per second looks the same as 60. */
const MIN_FRAME_MS = 30;

export class BokehField {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly dots: Dot[];
  private width = 1;
  private height = 1;
  private pointerX = 0;
  private pointerY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private stopLoop: (() => void) | null = null;
  private visible = true;
  private disposed = false;
  private lastNow = 0;

  /** `colors` are "r g b" strings (space separated), each with its own weight by repetition. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    colors: string[],
    private readonly still: boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.dots = Array.from({ length: COUNT }, (_, i) => {
      const depth = Math.random();
      return {
        x: Math.random(),
        y: Math.random(),
        radius: 0.025 + depth * 0.07,
        depth,
        rgb: colors[i % colors.length],
        alpha: 0.05 + Math.random() * 0.11,
        phase: Math.random() * Math.PI * 2,
        period: 9 + Math.random() * 9,
      };
    });
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    if (still) this.draw(0, 0);
    else this.stopLoop = frameLoop.add(this.tick);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.width = Math.max(1, Math.round(cssWidth * SCALE));
    this.height = Math.max(1, Math.round(cssHeight * SCALE));
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    if (this.still) this.draw(0, 0);
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop?.();
    window.removeEventListener('pointermove', this.onPointer);
  }

  private readonly onPointer = (e: PointerEvent): void => {
    this.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointerY = (e.clientY / window.innerHeight) * 2 - 1;
  };

  private readonly tick = (now: number): void => {
    if (this.disposed || !this.visible) return;
    if (this.lastNow && now - this.lastNow < MIN_FRAME_MS) return;
    const dt = this.lastNow ? Math.min((now - this.lastNow) / 1000, 0.1) : 0;
    this.lastNow = now;
    const k = 1 - Math.exp(-dt / 0.4);
    this.smoothX += (this.pointerX - this.smoothX) * k;
    this.smoothY += (this.pointerY - this.smoothY) * k;
    for (const d of this.dots) {
      d.y -= DRIFT_PER_SECOND * (0.4 + d.depth) * dt;
      d.x += Math.sin(now / 5000 + d.phase) * 0.00004;
      if (d.y < -0.15) d.y = 1.15;
    }
    this.draw(now / 1000, 1);
  };

  private draw(seconds: number, parallax: number): void {
    const { ctx, width, height } = this;
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    const short = Math.min(width, height);
    for (const d of this.dots) {
      const fade = this.still ? 1 : 0.55 + 0.45 * Math.sin((seconds / d.period) * Math.PI * 2 + d.phase);
      const x = d.x * width - this.smoothX * PARALLAX_PIXELS * SCALE * d.depth * parallax;
      const y = d.y * height - this.smoothY * PARALLAX_PIXELS * SCALE * d.depth * parallax;
      const r = d.radius * short;
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
      const a = d.alpha * fade;
      gradient.addColorStop(0, `rgb(${d.rgb} / ${a})`);
      gradient.addColorStop(0.6, `rgb(${d.rgb} / ${a * 0.55})`);
      gradient.addColorStop(1, `rgb(${d.rgb} / 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
}

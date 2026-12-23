/**
 * A handful of single cube moves ("R", "U'", "F2") drifting down the whole background, slowly and
 * unevenly like leaves (docs/themes.md §14). Few on purpose. Nearer ones are bigger and a little
 * brighter, and shift slightly with the pointer.
 */
import { frameLoop } from '../../shared/frame-loop';

interface Token {
  text: string;
  /** Position in CSS pixels; x is the center of the sway. */
  x: number;
  y: number;
  /** Font size in CSS pixels. */
  size: number;
  /** 0 (far) .. 1 (near). */
  depth: number;
  /** Fall speed in CSS pixels per second. */
  speed: number;
  swayWidth: number;
  swayPeriod: number;
  phase: number;
  alpha: number;
}

const COUNT = 16;
const MAX_COUNT = 36;
/** One "screen" of height in CSS pixels: the density the COUNT was tuned for. */
const REFERENCE_HEIGHT = 850;
const FACES = 'URFDLB';
const MODIFIERS = ['', '', "'", '2'];
const PARALLAX_PIXELS = 18;
/** Fraction of the height at the top and bottom over which a move fades in and out. */
const EDGE_FADE = 0.1;
/**
 * Drawn at one canvas pixel per CSS pixel on purpose: the moves are small and 5-15% opaque, and this
 * canvas covers the whole page, so on a 2x screen anything higher is about 4x the pixels to clear
 * and upload every frame for no visible gain.
 */
const MAX_DEVICE_RATIO = 1;
/** The moves drift a few pixels per second: 30 drawn frames per second looks the same as 60. */
const MIN_FRAME_MS = 30;

export class FallingMoves {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly tokens: Token[] = [];
  private width = 1;
  private height = 1;
  private ratio = 1;
  private pointerX = 0;
  private pointerY = 0;
  private smoothX = 0;
  private smoothY = 0;
  private stopLoop: (() => void) | null = null;
  private visible = true;
  private disposed = false;
  private lastNow = 0;

  /** `rgb` is "r g b" (space separated), used inside rgb(... / alpha). */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rgb: string,
    private readonly fontFamily: string,
    private readonly still: boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    if (!still) this.stopLoop = frameLoop.add(this.tick);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.width = Math.max(1, cssWidth);
    this.height = Math.max(1, cssHeight);
    this.ratio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_RATIO);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
    this.populate(this.targetCount());
    if (this.still) this.draw(0);
  }

  /** The field is as sparse on a tall page as on one screen: about COUNT moves per screen of height. */
  private targetCount(): number {
    return Math.min(MAX_COUNT, Math.max(COUNT, Math.round((COUNT * this.height) / REFERENCE_HEIGHT)));
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop?.();
    window.removeEventListener('pointermove', this.onPointer);
  }

  /** Adds moves (anywhere on the field) until there are `count`; never removes the ones already falling. */
  private populate(count: number): void {
    let last = this.tokens.length > 0 ? this.tokens[this.tokens.length - 1].text[0] : '';
    for (let i = this.tokens.length; i < count; i++) {
      let face = FACES[Math.floor(Math.random() * 6)];
      while (face === last) face = FACES[Math.floor(Math.random() * 6)];
      last = face;
      const depth = Math.random();
      this.tokens.push({
        text: face + MODIFIERS[Math.floor(Math.random() * MODIFIERS.length)],
        x: Math.random() * this.width,
        y: Math.random() * this.height,
        size: 14 + depth * 22,
        depth,
        speed: 8 + depth * 20 + Math.random() * 6,
        swayWidth: 10 + Math.random() * 26,
        swayPeriod: 7 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.05 + depth * 0.1,
      });
    }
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
    for (const t of this.tokens) {
      t.y += t.speed * dt;
      if (t.y > this.height + t.size) {
        t.y = -t.size;
        t.x = Math.random() * this.width;
      }
    }
    this.draw(now / 1000);
  };

  private draw(seconds: number): void {
    const { ctx, width, height } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const t of this.tokens) {
      const edge = Math.min(t.y / (height * EDGE_FADE), (height - t.y) / (height * EDGE_FADE), 1);
      if (edge <= 0) continue;
      const sway = Math.sin((seconds / t.swayPeriod) * Math.PI * 2 + t.phase) * t.swayWidth;
      const x = t.x + sway - this.smoothX * PARALLAX_PIXELS * t.depth;
      const y = t.y - this.smoothY * PARALLAX_PIXELS * t.depth;
      ctx.font = `${t.size}px ${this.fontFamily}`;
      ctx.fillStyle = `rgb(${this.rgb} / ${t.alpha * edge})`;
      ctx.fillText(t.text, x, y);
    }
  }
}

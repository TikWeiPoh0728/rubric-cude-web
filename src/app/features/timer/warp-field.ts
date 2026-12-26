/**
 * The solve background: streaks pulled out of the centre and thrown past the viewer, so the
 * screen reads as travelling while the clock runs. It fades itself in when the solve starts and
 * out when it stops, so the component only has to say which.
 *
 * Nothing is drawn inside a clear middle (`INNER_OF_SHORT`): the digits sit there, and streaks
 * converging on them made the screen look busy exactly where it has to stay readable.
 *
 * Drawn on a half-resolution canvas in theme colors only, with `lighter` compositing - the same
 * approach as the home page's bokeh layer. Under `prefers-reduced-motion` nothing moves: the
 * field never starts, and the canvas stays empty.
 */
import { frameLoop } from '../../shared/frame-loop';

interface Streak {
  /** Direction from the centre, radians. */
  angle: number;
  /** Distance as a fraction of the half-diagonal: the clear middle at one end, 1 at the corner. */
  radius: number;
  /** Personal speed factor, so they do not travel as one sheet. */
  speed: number;
  rgb: string;
  alpha: number;
}

const COUNT = 150;
const SCALE = 0.5;
/**
 * The radius of the clear middle, as a fraction of the viewport's SHORT side. Taken from the
 * short side rather than the diagonal so a tall phone does not end up with a hole wider than
 * its own screen.
 */
const INNER_OF_SHORT = 0.26;
/** How far past the clear edge a streak takes to reach full brightness. */
const FADE_IN = 0.22;
/** Radius gained per second at the centre; it accelerates outward from there. */
const BASE_SPEED = 0.16;
const ACCELERATION = 2.4;
/** Seconds to reach full speed and full brightness, and to fall back out of it. */
const RAMP_IN = 1.1;
const RAMP_OUT = 0.45;

export class WarpField {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly streaks: Streak[];
  private width = 1;
  private height = 1;
  /** The clear middle, as a fraction of the half-diagonal. Set by `resize`. */
  private inner = 0.26;
  /** 0 (gone) .. 1 (full travel); eased toward `target`. */
  private intensity = 0;
  private target = 0;
  private stopLoop: (() => void) | null = null;
  private lastNow = 0;
  private disposed = false;

  /** `colors` are "r g b" strings, as `rgb(... / a)` wants them. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly colors: readonly string[],
    private readonly still: boolean,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.streaks = Array.from({ length: COUNT }, () => this.born());
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.width = Math.max(1, Math.round(cssWidth * SCALE));
    this.height = Math.max(1, Math.round(cssHeight * SCALE));
    this.canvas.width = this.width;
    this.canvas.height = this.height;

    const reach = Math.hypot(this.width / 2, this.height / 2);
    this.inner = (INNER_OF_SHORT * Math.min(this.width, this.height)) / reach;
    // A narrower window moves the clear edge outward; anything now inside it starts again.
    for (const s of this.streaks) {
      if (s.radius < this.inner) s.radius = this.inner + Math.random() * 0.12;
    }
  }

  /** The solve has started: pull the field up to speed. */
  start(): void {
    if (this.still || this.disposed) return;
    this.target = 1;
    this.lastNow = 0;
    this.stopLoop ??= frameLoop.add(this.tick);
  }

  /** The solve has stopped: let it fall away, then stop drawing by itself. */
  stop(): void {
    this.target = 0;
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop?.();
    this.stopLoop = null;
  }

  /** A streak starting just outside the clear middle, headed anywhere. */
  private born(): Streak {
    return {
      angle: Math.random() * Math.PI * 2,
      radius: this.inner + Math.random() * 0.12,
      speed: 0.55 + Math.random() * 0.9,
      rgb: this.colors[Math.floor(Math.random() * this.colors.length)],
      alpha: 0.16 + Math.random() * 0.4,
    };
  }

  private readonly tick = (now: number): void => {
    if (this.disposed) return;
    const dt = this.lastNow === 0 ? 0 : Math.min((now - this.lastNow) / 1000, 0.1);
    this.lastNow = now;

    const ramp = this.target > this.intensity ? RAMP_IN : RAMP_OUT;
    this.intensity += (this.target - this.intensity) * (1 - Math.exp(-dt / (ramp / 3)));
    if (this.target === 0 && this.intensity < 0.004) {
      // Gone: clear once, then leave the frame loop until the next solve.
      this.intensity = 0;
      this.ctx.clearRect(0, 0, this.width, this.height);
      this.canvas.style.opacity = '0';
      this.stopLoop?.();
      this.stopLoop = null;
      return;
    }

    this.advance(dt);
    this.draw();
  };

  private advance(dt: number): void {
    for (const s of this.streaks) {
      s.radius += (BASE_SPEED + s.radius * ACCELERATION) * s.speed * this.intensity * dt;
      if (s.radius > 1.3) Object.assign(s, this.born());
    }
  }

  private draw(): void {
    const { ctx, width, height, intensity, inner } = this;
    const cx = width / 2;
    const cy = height / 2;
    // Half the diagonal: radius 1 is the corner, so nothing pops out before the edge.
    const reach = Math.hypot(cx, cy);

    ctx.clearRect(0, 0, width, height);
    this.canvas.style.opacity = String(intensity);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (const s of this.streaks) {
      if (s.radius <= inner) continue;

      const cos = Math.cos(s.angle);
      const sin = Math.sin(s.angle);
      // The trail grows with speed, which is what makes it read as travel and not as rain.
      // It is cut at the clear edge, so no streak ever points into the digits.
      const trail = Math.min(s.radius * 0.55 * intensity, s.radius * 0.9);
      const from = Math.max(inner, s.radius - trail);

      const x1 = cx + cos * from * reach;
      const y1 = cy + sin * from * reach;
      const x2 = cx + cos * s.radius * reach;
      const y2 = cy + sin * s.radius * reach;

      // Faint as it leaves the clear middle, gone again at the edge of the screen.
      const edge = 1 - Math.max(0, (s.radius - 0.95) / 0.35);
      const a = s.alpha * intensity * Math.min(1, (s.radius - inner) / FADE_IN) * edge;
      if (a <= 0.002) continue;

      const gradient = ctx.createLinearGradient(x1, y1, x2, y2);
      gradient.addColorStop(0, `rgb(${s.rgb} / 0)`);
      gradient.addColorStop(1, `rgb(${s.rgb} / ${a})`);
      ctx.strokeStyle = gradient;
      ctx.lineWidth = 0.6 + s.radius * 1.9;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }
}

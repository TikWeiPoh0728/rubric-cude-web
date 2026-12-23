/**
 * Electric sparks for the Pro card (docs/themes.md §14b): a burst is a white-hot flash at one point,
 * a few short jagged arcs, and a spray of streaks that fly out, slow down and fall. Drawn on a
 * canvas that sits around the card, so sparks can leave its edge. The loop only runs while there is
 * something to draw.
 */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

interface Arc {
  points: [number, number][];
  age: number;
  life: number;
}

interface Flash {
  x: number;
  y: number;
  age: number;
}

const GRAVITY = 620; // px/s^2
const DRAG = 2.2; // 1/s
const FLASH_SECONDS = 0.14;
const FLASH_RADIUS = 34;
const MAX_DEVICE_RATIO = 2;

const random = (min: number, max: number) => min + Math.random() * (max - min);

export class SparkBurst {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sparks: Spark[] = [];
  private readonly arcs: Arc[] = [];
  private readonly flashes: Flash[] = [];
  private width = 1;
  private height = 1;
  private ratio = 1;
  private raf = 0;
  private lastNow = 0;
  private disposed = false;

  /** `rgb` is "r g b" (space separated): the color of the glow around the white-hot core. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly rgb: string,
  ) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.width = Math.max(1, cssWidth);
    this.height = Math.max(1, cssHeight);
    this.ratio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_RATIO);
    this.canvas.width = Math.round(this.width * this.ratio);
    this.canvas.height = Math.round(this.height * this.ratio);
  }

  /** One burst at (x, y) in canvas pixels, thrown mostly toward `direction` (radians). */
  burst(x: number, y: number, direction: number): void {
    if (this.disposed) return;
    this.flashes.push({ x, y, age: 0 });

    const sparkCount = Math.round(random(16, 28));
    for (let i = 0; i < sparkCount; i++) {
      const angle = direction + random(-0.85, 0.85);
      const speed = random(120, 420);
      this.sparks.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: random(0.25, 0.7),
      });
    }

    const arcCount = Math.round(random(2, 4));
    for (let i = 0; i < arcCount; i++) {
      const angle = direction + random(-1, 1);
      const length = random(28, 84);
      const segments = Math.round(random(6, 10));
      const points: [number, number][] = [[x, y]];
      for (let s = 1; s <= segments; s++) {
        const along = (s / segments) * length;
        const jitter = s === segments ? 0 : random(-8, 8);
        points.push([
          x + Math.cos(angle) * along - Math.sin(angle) * jitter,
          y + Math.sin(angle) * along + Math.cos(angle) * jitter,
        ]);
      }
      this.arcs.push({ points, age: 0, life: random(0.09, 0.2) });
    }

    if (!this.raf) {
      this.lastNow = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.sparks.length = this.arcs.length = this.flashes.length = 0;
  }

  private readonly tick = (now: number): void => {
    this.raf = 0;
    if (this.disposed) return;
    const dt = this.lastNow ? Math.min((now - this.lastNow) / 1000, 0.05) : 0;
    this.lastNow = now;
    this.step(dt);
    this.draw();
    if (this.sparks.length + this.arcs.length + this.flashes.length > 0) {
      this.raf = requestAnimationFrame(this.tick);
    }
  };

  private step(dt: number): void {
    for (const s of this.sparks) {
      s.age += dt;
      s.vx *= Math.max(0, 1 - DRAG * dt);
      s.vy = s.vy * Math.max(0, 1 - DRAG * dt) + GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    for (const a of this.arcs) a.age += dt;
    for (const f of this.flashes) f.age += dt;
    removeWhere(this.sparks, s => s.age >= s.life);
    removeWhere(this.arcs, a => a.age >= a.life);
    removeWhere(this.flashes, f => f.age >= FLASH_SECONDS);
  }

  private draw(): void {
    const { ctx } = this;
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const f of this.flashes) {
      const k = 1 - f.age / FLASH_SECONDS;
      const gradient = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, FLASH_RADIUS);
      gradient.addColorStop(0, `rgb(255 246 252 / ${0.95 * k})`);
      gradient.addColorStop(0.35, `rgb(${this.rgb} / ${0.55 * k})`);
      gradient.addColorStop(1, `rgb(${this.rgb} / 0)`);
      ctx.fillStyle = gradient;
      ctx.fillRect(f.x - FLASH_RADIUS, f.y - FLASH_RADIUS, FLASH_RADIUS * 2, FLASH_RADIUS * 2);
    }

    ctx.shadowColor = `rgb(${this.rgb})`;
    ctx.shadowBlur = 12;
    for (const a of this.arcs) {
      const k = (1 - a.age / a.life) * random(0.55, 1); // the arc itself flickers
      ctx.strokeStyle = `rgb(255 246 252 / ${k})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      a.points.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.stroke();
    }

    ctx.shadowBlur = 8;
    for (const s of this.sparks) {
      const k = 1 - s.age / s.life;
      ctx.strokeStyle = `rgb(255 240 250 / ${k})`;
      ctx.lineWidth = 0.8 + 1.2 * k;
      ctx.beginPath();
      ctx.moveTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }
}

function removeWhere<T>(list: T[], test: (item: T) => boolean): void {
  let write = 0;
  for (const item of list) if (!test(item)) list[write++] = item;
  list.length = write;
}

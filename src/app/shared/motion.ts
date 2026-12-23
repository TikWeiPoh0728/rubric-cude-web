import gsap from 'gsap';
import { CustomEase } from 'gsap/CustomEase';

/**
 * The three easing curves of docs/themes.md §11, registered once under the same names as
 * the CSS variables (--ease-enter, --ease-exit, --ease-precise). Scrubbed (scroll-linked)
 * tweens do not use these: they use `ease: 'none'`.
 */
export const EASES = {
  enter: [0.22, 1, 0.36, 1],
  exit: [0.7, 0, 0.84, 0],
  precise: [0.2, 0, 0, 1],
} as const;

let registered = false;

export function registerEases(): void {
  if (registered) return;
  gsap.registerPlugin(CustomEase);
  for (const [name, bezier] of Object.entries(EASES)) {
    CustomEase.create(name, bezier.join(','));
  }
  registered = true;
}

/** The same curve as a plain function (progress 0..1 in, eased progress out), for code outside GSAP. */
export function cubicBezier([x1, y1, x2, y2]: readonly number[]): (t: number) => number {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sampleX = (s: number) => ((ax * s + bx) * s + cx) * s;
  const sampleY = (s: number) => ((ay * s + by) * s + cy) * s;
  const slopeX = (s: number) => (3 * ax * s + 2 * bx) * s + cx;
  return x => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let s = x;
    for (let i = 0; i < 8; i++) {
      const error = sampleX(s) - x;
      const slope = slopeX(s);
      if (Math.abs(error) < 1e-5 || Math.abs(slope) < 1e-6) break;
      s -= error / slope;
    }
    return sampleY(s);
  };
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Step 7: decide which face each sticker belongs to, calibrated from the centers.
 * Interface only: the implementation is still to be written.
 */
import type { Face } from '../cube/cube-validator';
import type { Lab, Nine } from './scan-types';

export interface StickerClass {
  face: Face;
  /** 0–1, higher is more certain. */
  confidence: number;
}

/**
 * @param samples Lab color of each sticker of one face, row-major (standard Lab ranges).
 * @param centerRefs Lab color of each face's center sticker, used as the calibration.
 * @returns one result per sample, same order.
 */

function deltaE(p: Lab, q: Lab): number {
  return Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
}

export function classify(samples: Nine<Lab>, centerRefs: Record<Face, Lab>): StickerClass[] {
  const faces = Object.keys(centerRefs) as Face[];

  return samples.map(sample => {
    const ranked = faces
      .map(face =>({ face, dist: deltaE(sample, centerRefs[face]) }))
      .sort((x,y) => x.dist - y.dist);

      const best = ranked[0];
      const second = ranked[1];

      const confidence = second.dist === 0 ? 0 : 1 - best.dist / second.dist;

      return { face: best.face, confidence };
  })
}

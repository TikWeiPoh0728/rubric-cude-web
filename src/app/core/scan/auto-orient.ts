/**
 * Put six scanned faces together into one cube, whatever order and rotation they
 * were photographed in.
 *
 *  - Identity: each scan's face is its center sticker (centers never move).
 *  - Rotation: a photo can show its face turned by 0, 90, 180 or 270°. Every one of
 *    the 4^6 = 4096 combinations is assembled and checked with validateFull; the
 *    ones that give a real, solvable cube are returned.
 *
 * The caller decides what to do with the count: 0 = a sticker was misread or the
 * cube was turned between scans, 1 = use it, more than 1 = ask the user (rare;
 * happens with symmetric patterns).
 *
 * Pure TS, no Angular, no OpenCV.
 */
import { Face, FACES, Facelets, ValidationError, validateFull } from '../cube/cube-validator';

/** Clockwise quarter turns. */
export type Quarter = 0 | 1 | 2 | 3;
export const QUARTERS: readonly Quarter[] = [0, 1, 2, 3];

/**
 * Turn a 3×3 face (row-major) clockwise by `quarters` quarter turns, as seen
 * when looking at it: the top-left sticker moves to the top-right.
 */
export function rotateFace<T>(stickers: readonly T[], quarters: number): T[] {
  const q = ((quarters % 4) + 4) % 4;
  let out = [...stickers];
  for (let k = 0; k < q; k++) {
    const prev = out;
    // new[r][c] = old[2 - c][r]
    out = prev.map((_, i) => prev[(2 - (i % 3)) * 3 + Math.floor(i / 3)]);
  }
  return out;
}

export interface OrientedCube {
  /** 54 face letters in kociemba order, ready for the solver. */
  facelets: Face[];
  /** Clockwise quarter turns applied to each face's scan to bring it to kociemba orientation. */
  rotations: Record<Face, Quarter>;
  /** Which input scan became each face. */
  scanIndex: Record<Face, number>;
}

export interface ClosestAttempt extends OrientedCube {
  /** What validateFull found wrong with this best (but still invalid) combination. */
  errors: ValidationError[];
}

export type AutoOrientResult =
  | {
      ok: true;
      /** Every distinct valid cube. Empty when no rotation works. */
      solutions: OrientedCube[];
      /** When there is no solution: the combination with the fewest problems, to point at the likely misread. */
      closest?: ClosestAttempt;
    }
  | { ok: false; reason: 'scan-count' | 'sticker-count' | 'duplicate-center' | 'missing-center'; message: string };

/**
 * @param scans six scans, in any order; each is 9 face letters, row-major as in the photo
 *              (the output of classify for that photo)
 */
export function autoOrient(scans: readonly (readonly Face[])[]): AutoOrientResult {
  if (scans.length !== 6) {
    return { ok: false, reason: 'scan-count', message: `Need 6 scans, got ${scans.length}` };
  }
  const bad = scans.findIndex(s => s.length !== 9);
  if (bad >= 0) {
    return { ok: false, reason: 'sticker-count', message: `Scan ${bad + 1} has ${scans[bad].length} stickers, not 9` };
  }

  // Identity from the centers.
  const scanIndex = {} as Record<Face, number>;
  for (const [i, scan] of scans.entries()) {
    const center = scan[4];
    if (center in scanIndex) {
      return {
        ok: false,
        reason: 'duplicate-center',
        message: `Scans ${scanIndex[center] + 1} and ${i + 1} both have the ${center} center`,
      };
    }
    scanIndex[center] = i;
  }
  const missing = FACES.filter(f => !(f in scanIndex));
  if (missing.length > 0) {
    return { ok: false, reason: 'missing-center', message: `No scan has the ${missing.join(', ')} center` };
  }

  // The 4 rotations of every face, computed once.
  const turned = FACES.map(face => QUARTERS.map(q => rotateFace(scans[scanIndex[face]], q)));

  const solutions: OrientedCube[] = [];
  const seen = new Set<string>();
  let closest: ClosestAttempt | undefined;
  const facelets: Facelets = new Array(54);
  const rot: Quarter[] = [0, 0, 0, 0, 0, 0];

  for (let combo = 0; combo < 4 ** 6; combo++) {
    for (let f = 0; f < 6; f++) {
      rot[f] = ((combo >> (2 * f)) & 3) as Quarter;
      const face = turned[f][rot[f]];
      for (let i = 0; i < 9; i++) facelets[f * 9 + i] = face[i];
    }
    const result = validateFull(facelets);
    const rotations = Object.fromEntries(FACES.map((face, f) => [face, rot[f]])) as Record<Face, Quarter>;
    if (result.valid) {
      // Faces with rotational symmetry (e.g. a solved face) give the same cube several times.
      const key = result.facelets!;
      if (!seen.has(key)) {
        seen.add(key);
        solutions.push({ facelets: [...facelets] as Face[], rotations, scanIndex: { ...scanIndex } });
      }
    } else if (solutions.length === 0 && (!closest || result.errors.length < closest.errors.length)) {
      closest = { facelets: [...facelets] as Face[], rotations, scanIndex: { ...scanIndex }, errors: result.errors };
    }
  }
  return solutions.length > 0 ? { ok: true, solutions } : { ok: true, solutions, closest };
}

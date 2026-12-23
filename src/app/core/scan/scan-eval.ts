/**
 * Scoring the pipeline on the labeled test set: grid detection rate, per-sticker
 * accuracy and a confusion matrix. Pure TS; the debug page feeds it results.
 *
 * Photos may show their face in any rotation (end users will not hold the cube in
 * kociemba orientation; autoOrient sorts that out later). So each photo is scored
 * against the best of the 4 rotations of its label, and the report says separately
 * how many photos were taken in exactly the label's orientation.
 */
import { Face, FACES } from '../cube/cube-validator';
import { Quarter, QUARTERS, rotateFace } from './auto-orient';
import type { Lab, ScanLabel } from './scan-types';

/**
 * The rotation of `expected` that agrees with `predicted` on the most stickers.
 * Ties go to the smallest rotation, so an exact match is reported as 0.
 */
export function bestRotation(
  predicted: readonly Face[],
  expected: readonly Face[],
): { rotation: Quarter; expected: Face[]; correct: number } {
  let best = { rotation: 0 as Quarter, expected: [...expected], correct: -1 };
  for (const q of QUARTERS) {
    const turned = rotateFace(expected, q);
    const correct = turned.filter((f, i) => f === predicted[i]).length;
    if (correct > best.correct) best = { rotation: q, expected: turned, correct };
  }
  return best;
}

export interface EvalItem {
  name: string;
  label: ScanLabel;
  /** Null when no grid was found. */
  samples: Lab[] | null;
  /** Null when no grid was found or classification failed. */
  predicted: Face[] | null;
  /** Why this photo failed, if it did. */
  error?: string;
}

export type ConfusionMatrix = Record<Face, Record<Face, number>>;

export interface EvalReport {
  photos: number;
  gridsFound: number;
  /** gridsFound / photos. */
  detectionRate: number;
  /** Stickers classified (photos with a grid and a classification). */
  stickersClassified: number;
  stickersCorrect: number;
  /** Correct / classified: how good the colors are once a grid is found. */
  accuracyWhenFound: number | null;
  /** Correct / (photos × 9): undetected photos count as all wrong. */
  accuracyOverall: number | null;
  /** confusion[expected][predicted], each photo compared in its best rotation. */
  confusion: ConfusionMatrix;
  /**
   * Photos per best rotation: rotations[k] photos matched their label best after
   * turning the label k quarter turns clockwise (i.e. the photo was taken turned that way).
   */
  rotations: [number, number, number, number];
  /** Share of classified photos whose best rotation is 0 (taken in kociemba orientation). */
  exactOrientationRate: number | null;
  /** Per classified photo: best rotation and stickers correct in it. */
  scored: { name: string; rotation: Quarter; correct: number }[];
  failures: { name: string; reason: string }[];
}

export function emptyConfusion(): ConfusionMatrix {
  const m = {} as ConfusionMatrix;
  for (const e of FACES) {
    m[e] = {} as Record<Face, number>;
    for (const p of FACES) m[e][p] = 0;
  }
  return m;
}

export function evaluate(items: readonly EvalItem[]): EvalReport {
  const confusion = emptyConfusion();
  const failures: { name: string; reason: string }[] = [];
  let gridsFound = 0;
  let classified = 0;
  let correct = 0;
  let anyClassified = false;
  const rotations: [number, number, number, number] = [0, 0, 0, 0];
  const scored: EvalReport['scored'] = [];

  for (const item of items) {
    if (item.samples) gridsFound++;
    if (!item.predicted) {
      failures.push({ name: item.name, reason: item.error ?? (item.samples ? 'not classified' : 'no grid') });
      continue;
    }
    anyClassified = true;
    const best = bestRotation(item.predicted, item.label.stickers);
    rotations[best.rotation]++;
    scored.push({ name: item.name, rotation: best.rotation, correct: best.correct });
    item.predicted.forEach((p, i) => {
      confusion[best.expected[i]][p]++;
      classified++;
    });
    correct += best.correct;
    const wrong = 9 - best.correct;
    if (wrong > 0) {
      const turn = best.rotation ? ` (photo turned ${best.rotation * 90}°)` : '';
      failures.push({ name: item.name, reason: `${wrong} sticker(s) wrong${turn}` });
    }
  }

  const photos = items.length;
  return {
    photos,
    gridsFound,
    detectionRate: photos ? gridsFound / photos : 0,
    stickersClassified: classified,
    stickersCorrect: correct,
    accuracyWhenFound: anyClassified ? correct / classified : null,
    accuracyOverall: anyClassified ? correct / (photos * 9) : null,
    confusion,
    rotations,
    exactOrientationRate: scored.length ? rotations[0] / scored.length : null,
    scored,
    failures,
  };
}

/**
 * Calibration references from the test set itself: the mean Lab of the center
 * sticker over every photo of each face. Null if some face has no photo with a grid.
 */
export function centerRefsFromItems(items: readonly EvalItem[]): Record<Face, Lab> | null {
  const sums = new Map<Face, { L: number; a: number; b: number; n: number }>();
  for (const item of items) {
    if (!item.samples) continue;
    const c = item.samples[4];
    const s = sums.get(item.label.face) ?? { L: 0, a: 0, b: 0, n: 0 };
    s.L += c.L;
    s.a += c.a;
    s.b += c.b;
    s.n++;
    sums.set(item.label.face, s);
  }
  if (FACES.some(f => !sums.has(f))) return null;
  const refs = {} as Record<Face, Lab>;
  for (const [face, s] of sums) refs[face] = { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n };
  return refs;
}

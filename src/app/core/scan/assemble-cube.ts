/**
 * Turn the six scanned sides into one cube. The colors are named from this scan itself (see
 * name-colors.ts), so it adapts to the light and to the cube.
 *
 * The user is told which color to keep on top for every side, so the photos are first taken
 * as they are. Only if that is not a real cube are the sides turned until it is.
 *
 * Pure TS, no Angular, no OpenCV.
 */
import { Face, FACES, validateFull } from '../cube/cube-validator';
import { autoOrient, OrientedCube } from './auto-orient';
import { nameColors } from './name-colors';
import type { Lab, Nine } from './scan-types';

export interface AssembledCube {
  /** 54 face letters in kociemba order. */
  facelets: Face[];
  /**
   * ok: a real cube. ambiguous: more than one real cube fits, so the user should compare it.
   * invalid: no real cube fits, so a sticker was misread or the wrong side was shown.
   */
  status: 'ok' | 'ambiguous' | 'invalid';
}

/** @param sides the Lab colors of each side's stickers, keyed by the face its center belongs to */
export function assembleCube(sides: Readonly<Record<Face, Nine<Lab>>>): AssembledCube {
  const asHeld = nameColors(sides);
  if (validateFull(asHeld).valid) return { facelets: asHeld, status: 'ok' };

  const turned = autoOrient(FACES.map((_, f) => asHeld.slice(f * 9, f * 9 + 9)));
  if (!turned.ok || turned.solutions.length === 0) return { facelets: asHeld, status: 'invalid' };

  // Of several real cubes, the one that turns the fewest sides is the likeliest.
  const asTaken = (cube: OrientedCube) => FACES.filter(face => cube.rotations[face] === 0).length;
  const best = turned.solutions.reduce((a, b) => (asTaken(b) > asTaken(a) ? b : a));
  return { facelets: best.facelets, status: turned.solutions.length === 1 ? 'ok' : 'ambiguous' };
}

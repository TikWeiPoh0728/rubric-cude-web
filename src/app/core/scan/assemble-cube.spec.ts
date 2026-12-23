import { describe, it, expect } from 'vitest';
import { applyMoves, parseAlgorithm } from '../cube/cube-moves';
import { Face, FACES, Facelets, solvedCube } from '../cube/cube-validator';
import { assembleCube } from './assemble-cube';
import { rotateFace } from './auto-orient';
import type { Lab, Nine } from './scan-types';

/** Six well separated colors, standing in for what a camera would see. */
const SEEN: Record<Face, Lab> = {
  U: { L: 85, a: -5, b: 80 },
  R: { L: 65, a: 45, b: 70 },
  F: { L: 55, a: -55, b: 35 },
  D: { L: 92, a: 0, b: 0 },
  L: { L: 45, a: 65, b: 45 },
  B: { L: 40, a: 10, b: -55 },
};

/** The six sides of `cube` as colors, each turned by the given quarter turns. */
function photograph(cube: Facelets, turns: Partial<Record<Face, number>> = {}): Record<Face, Nine<Lab>> {
  return Object.fromEntries(
    FACES.map((face, f) => {
      const side = cube.slice(f * 9, f * 9 + 9).map(letter => SEEN[letter as Face]);
      return [face, rotateFace(side, turns[face] ?? 0)];
    }),
  ) as Record<Face, Nine<Lab>>;
}

const scrambled = applyMoves(solvedCube(), parseAlgorithm("R U F' L2 D B U' R2"));

describe('assembleCube', () => {
  it('rebuilds a scrambled cube from six sides held as asked', () => {
    expect(assembleCube(photograph(scrambled))).toEqual({ facelets: scrambled, status: 'ok' });
  });

  it('turns a side back when it was photographed rotated', () => {
    expect(assembleCube(photograph(scrambled, { F: 1, U: 2 }))).toEqual({ facelets: scrambled, status: 'ok' });
  });

  it('reports a cube that cannot exist, keeping what was read so it can be corrected', () => {
    const impossible = [...scrambled];
    [impossible[8], impossible[9]] = [impossible[9], impossible[8]];
    const result = assembleCube(photograph(impossible));
    expect(result.status).toBe('invalid');
    expect(result.facelets).toEqual(impossible);
  });
});

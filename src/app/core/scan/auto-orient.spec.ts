import { describe, expect, it } from 'vitest';
import { Face, FACES, solvedCube } from '../cube/cube-validator';
import { randomCube, seeded } from '../../testing/random-cube';
import { autoOrient, Quarter, rotateFace } from './auto-orient';
import { expectedFaces } from './scramble-labels';

/** Split a cube into its 6 faces, as a scanner would see them in kociemba orientation. */
const facesOf = (cube: (Face | null)[]): Face[][] => FACES.map((_, f) => cube.slice(f * 9, f * 9 + 9) as Face[]);

/** Photograph the faces in a shuffled order, each turned by a random amount. */
function scanShuffled(cube: (Face | null)[], random: () => number) {
  const faces = facesOf(cube);
  const turns = faces.map(() => Math.floor(random() * 4) as Quarter);
  const order = FACES.map((_, i) => i).sort(() => random() - 0.5);
  const scans = order.map(f => rotateFace(faces[f], turns[f]));
  return { scans, turns, order };
}

describe('rotateFace', () => {
  const grid = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  it('turns clockwise: the top-left sticker goes to the top-right', () => {
    expect(rotateFace(grid, 1)).toEqual([6, 3, 0, 7, 4, 1, 8, 5, 2]);
    expect(rotateFace(grid, 2)).toEqual([8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it('comes back after 4 turns, and handles negative turns', () => {
    expect(rotateFace(grid, 4)).toEqual(grid);
    expect(rotateFace(grid, -1)).toEqual(rotateFace(grid, 3));
    expect(rotateFace(rotateFace(grid, 1), 3)).toEqual(grid);
  });
});

describe('autoOrient', () => {
  it('rebuilds scrambled cubes from faces scanned in any order and rotation', () => {
    const random = seeded(42);
    for (let n = 0; n < 15; n++) {
      const cube = randomCube(random);
      const { scans, turns, order } = scanShuffled(cube, random);
      const result = autoOrient(scans);
      if (!result.ok) throw new Error(result.message);
      expect(result.solutions).toHaveLength(1);
      const [s] = result.solutions;
      expect(s.facelets).toEqual(cube);
      FACES.forEach((face, f) => {
        // The rotation found undoes the one applied when "photographing".
        expect((s.rotations[face] + turns[f]) % 4).toBe(0);
        expect(order[s.scanIndex[face]]).toBe(f);
      });
    }
  });

  it('works with the labels of a known scramble', () => {
    const faces = expectedFaces("R U R' U' F2 D L' B");
    const scans = (['B', 'D', 'U', 'L', 'F', 'R'] as Face[]).map((f, i) => rotateFace(faces[f], i));
    const result = autoOrient(scans);
    expect(result.ok && result.solutions.length).toBe(1);
  });

  it('gives one solution for a solved cube, even though every rotation fits', () => {
    const result = autoOrient(facesOf(solvedCube()).map((f, i) => rotateFace(f, i)));
    if (!result.ok) throw new Error(result.message);
    expect(result.solutions).toHaveLength(1);
    expect(result.solutions[0].facelets).toEqual(solvedCube());
  });

  it('finds nothing when a sticker was misread, and reports the closest attempt', () => {
    const cube = randomCube(seeded(7));
    const scans = facesOf(cube);
    // Misread one corner sticker as its face's own color.
    scans[2] = [...scans[2]];
    scans[2][0] = scans[2][0] === 'F' ? 'R' : 'F';
    const result = autoOrient(scans);
    if (!result.ok) throw new Error(result.message);
    expect(result.solutions).toHaveLength(0);
    expect(result.closest).toBeDefined();
    expect(result.closest!.errors.length).toBeGreaterThan(0);
  });

  it('rejects scans that cannot be one cube', () => {
    const faces = facesOf(solvedCube());
    expect(autoOrient(faces.slice(0, 5))).toMatchObject({ ok: false, reason: 'scan-count' });
    expect(autoOrient([...faces.slice(0, 5), faces[0]])).toMatchObject({ ok: false, reason: 'duplicate-center' });
    expect(autoOrient([...faces.slice(0, 5), faces[5].slice(0, 8)])).toMatchObject({
      ok: false,
      reason: 'sticker-count',
    });
  });

  it('is fast enough to run on a phone after the last scan', () => {
    const { scans } = scanShuffled(randomCube(seeded(3)), seeded(4));
    const t = performance.now();
    autoOrient(scans);
    expect(performance.now() - t).toBeLessThan(1500);
  });
});

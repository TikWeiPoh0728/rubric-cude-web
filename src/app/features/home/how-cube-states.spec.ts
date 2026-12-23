import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { applyMoves, parseAlgorithm } from '../../core/cube/cube-moves';
import { Face, Facelets } from '../../core/cube/cube-validator';
import { CUBIE_POSITIONS, FACELETS, FACE_NORMALS, cubieKey } from '../../core/cube/facelet-map';
import { buildStates, CubeState, HOW_MOVES, HOW_SCRAMBLE, poseAt } from './how-cube-states';

const solved = FACELETS.map(f => f.face) as Facelets;
const scrambled = applyMoves(solved, parseAlgorithm(HOW_SCRAMBLE));
const indexOfCubie = new Map(CUBIE_POSITIONS.map((p, i) => [cubieKey(p), i]));

/** For every sticker: does its world-space direction match the face its color belongs to? */
function stickersOnTheirFace(state: CubeState): number {
  let correct = 0;
  for (const f of FACELETS) {
    const i = indexOfCubie.get(cubieKey(f.cubie))!;
    const world = new THREE.Vector3(f.normal.x, f.normal.y, f.normal.z).applyQuaternion(state.rotation[i]);
    const want = FACE_NORMALS[scrambled[f.index] as Face];
    if (world.distanceTo(new THREE.Vector3(want.x, want.y, want.z)) < 1e-6) correct++;
  }
  return correct;
}

const blank = (): CubeState => ({
  position: CUBIE_POSITIONS.map(() => new THREE.Vector3()),
  rotation: CUBIE_POSITIONS.map(() => new THREE.Quaternion()),
  grid: [],
});

describe('how-it-works cube states', () => {
  const states = buildStates(HOW_MOVES);

  it('has one pose before the first move and one after each move', () => {
    expect(states).toHaveLength(HOW_MOVES.length + 1);
  });

  it('starts scrambled: most stickers face the wrong way', () => {
    expect(stickersOnTheirFace(states[0])).toBeLessThan(54);
    expect(stickersOnTheirFace(states[0])).toBeLessThan(30);
  });

  it('ends solved: every sticker faces the side its color belongs to', () => {
    expect(stickersOnTheirFace(states[HOW_MOVES.length])).toBe(54);
  });

  it('keeps every cubie on an exact grid cell after every move', () => {
    for (const state of states) {
      for (const cell of state.grid) {
        expect(Number.isInteger(cell.x) && Number.isInteger(cell.y) && Number.isInteger(cell.z)).toBe(true);
      }
    }
  });

  it('draws a whole-move pose exactly as the stored state, at fraction 0', () => {
    const out = blank();
    for (let k = 0; k <= HOW_MOVES.length; k++) {
      poseAt(states, HOW_MOVES, k, 0, out);
      out.position.forEach((p, i) => expect(p.distanceTo(states[k].position[i])).toBeLessThan(1e-9));
    }
  });

  it('draws fraction 1 of a move exactly as the next stored state', () => {
    const out = blank();
    for (let k = 0; k < HOW_MOVES.length; k++) {
      poseAt(states, HOW_MOVES, k, 1, out);
      out.position.forEach((p, i) => expect(p.distanceTo(states[k + 1].position[i])).toBeLessThan(1e-6));
      out.rotation.forEach((q, i) => expect(Math.abs(q.dot(states[k + 1].rotation[i]))).toBeGreaterThan(1 - 1e-9));
    }
  });

  it('moves only the turning layer part-way through a move', () => {
    const out = blank();
    poseAt(states, HOW_MOVES, 0, 0.5, out);
    const moved = out.position.filter((p, i) => p.distanceTo(states[0].position[i]) > 1e-6).length;
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(CUBIE_POSITIONS.length);
  });
});

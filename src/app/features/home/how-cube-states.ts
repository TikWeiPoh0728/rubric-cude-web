import * as THREE from 'three';
import { invertAlgorithm, isInLayer, Move, parseAlgorithm } from '../../core/cube/cube-moves';
import { CUBIE_POSITIONS, FACE_NORMALS } from '../../core/cube/facelet-map';
import { Face } from '../../core/cube/cube-validator';

/** The cube starts as this scramble (stickers colored for it) and ends solved. Same one as the hero cube. */
export const HOW_SCRAMBLE = "R U R' U' F2 D L' B2 U2 R2 F' D' L U B R2 D2";

/** The moves that solve it, in order: the scramble run backwards. */
export const HOW_SOLUTION: readonly string[] = invertAlgorithm(HOW_SCRAMBLE.split(' '));

/** Where every cubie is after some number of whole moves. Index = cubie index in CUBIE_POSITIONS. */
export interface CubeState {
  position: THREE.Vector3[];
  rotation: THREE.Quaternion[];
  /** Integer grid cell, kept exact so layers can be picked by position. */
  grid: THREE.Vector3[];
}

/** A layer turn drawn from the pose before it. */
const rotation = new THREE.Quaternion();
const axisOf = (face: Face) => new THREE.Vector3(FACE_NORMALS[face].x, FACE_NORMALS[face].y, FACE_NORMALS[face].z);
const angleOf = (move: Move) => -(Math.PI / 2) * move.turns;

/**
 * states[k] is the cube after the first k solution moves (states[0] is the scrambled-position cube,
 * states[n] the solved one). Every pose is derived from the one before, so any point of the solve
 * can be drawn directly: this is what lets the cube be driven by scroll, forwards or backwards.
 */
export function buildStates(moves: readonly Move[]): CubeState[] {
  const first: CubeState = {
    position: CUBIE_POSITIONS.map(p => new THREE.Vector3(p.x, p.y, p.z)),
    rotation: CUBIE_POSITIONS.map(() => new THREE.Quaternion()),
    grid: CUBIE_POSITIONS.map(p => new THREE.Vector3(p.x, p.y, p.z)),
  };
  const states = [first];
  for (const move of moves) {
    const before = states[states.length - 1];
    const turn = new THREE.Quaternion().setFromAxisAngle(axisOf(move.face), angleOf(move));
    const after: CubeState = {
      position: before.position.map(v => v.clone()),
      rotation: before.rotation.map(q => q.clone()),
      grid: before.grid.map(v => v.clone()),
    };
    before.grid.forEach((cell, i) => {
      if (!isInLayer(move.face, cell)) return;
      after.position[i].applyQuaternion(turn);
      after.rotation[i].premultiply(turn);
      after.grid[i].set(Math.round(after.position[i].x), Math.round(after.position[i].y), Math.round(after.position[i].z));
    });
    states.push(after);
  }
  return states;
}

/**
 * Writes the pose "`done` whole moves plus `fraction` of the next one" into `out`.
 * `fraction` is 0..1 and should already be eased.
 */
export function poseAt(states: readonly CubeState[], moves: readonly Move[], done: number, fraction: number, out: CubeState): void {
  const base = states[done];
  for (let i = 0; i < base.position.length; i++) {
    out.position[i].copy(base.position[i]);
    out.rotation[i].copy(base.rotation[i]);
  }
  if (done >= moves.length || fraction <= 0) return;

  const move = moves[done];
  rotation.setFromAxisAngle(axisOf(move.face), angleOf(move) * fraction);
  base.grid.forEach((cell, i) => {
    if (!isInLayer(move.face, cell)) return;
    out.position[i].applyQuaternion(rotation);
    out.rotation[i].premultiply(rotation);
  });
}

/** Convenience for callers that do not care about the scramble text. */
export const HOW_MOVES: readonly Move[] = parseAlgorithm(HOW_SOLUTION.join(' '));

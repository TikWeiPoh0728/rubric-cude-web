/// <reference lib="webworker" />
/**
 * Random-state scrambles, the WCA standard: take a random cube, solve it, invert the solution.
 *
 * This lives in its own worker rather than on the Kociemba pool because the pool is
 * solve-shaped and terminates its workers when a solve finishes, while this one must stay
 * alive with its pruning tables for the whole session. Building those tables takes seconds,
 * which is also why it can never run on the main thread.
 */
import Cube from '../solver/vendor/cubejs/index';
import type { ScrambleRequest, ScrambleResponse } from './scramble-protocol';

const send = (response: ScrambleResponse): void => postMessage(response);

let tablesReady = false;

addEventListener('message', ({ data }: MessageEvent<ScrambleRequest>) => {
  try {
    if (!tablesReady) {
      Cube.initSolver();
      tablesReady = true;
    }
    for (let i = 0; i < data.count; i++) {
      send({ type: 'scramble', moves: Cube.inverse(Cube.random().solve()) });
    }
  } catch (e) {
    send({ type: 'error', message: e instanceof Error ? e.message : String(e) });
  }
});

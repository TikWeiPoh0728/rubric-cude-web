/**
 * Name the color of all 54 scanned stickers at once.
 *
 * Comparing each sticker with the six centers on its own is not enough: red and orange look
 * alike in dim light, and a logo on a center (usually the white one) spoils that color's
 * reference. Two facts about the cube fix both:
 *
 *  - there are exactly nine stickers of each color, so each color takes eight besides its
 *    center, choosing the split with the smallest total difference;
 *  - those nine show what the color really looks like, so it is relearned from them and the
 *    split is made again until nothing changes.
 *
 * Pure TS, no Angular, no OpenCV.
 */
import { Face, FACES } from '../cube/cube-validator';
import { deltaE76 } from './color-space';
import type { Lab, Nine } from './scan-types';

const MAX_ROUNDS = 8;

/**
 * @param sides the Lab colors of each side's stickers, keyed by the face its center belongs to
 * @returns 54 face letters, faces in kociemba order, each side as it was read
 */
export function nameColors(sides: Readonly<Record<Face, Nine<Lab>>>): Face[] {
  const samples = FACES.flatMap(face => sides[face]);
  const isCenter = (i: number) => i % 9 === 4;
  const others = samples.map((_, i) => i).filter(i => !isCenter(i));
  // The eight places each color has left once its center is taken.
  const places = FACES.flatMap(face => new Array<Face>(8).fill(face));

  // A center never moves, so its face is its color. It is also the first guess at that color.
  const names = samples.map((_, i) => FACES[Math.floor(i / 9)]);
  let looks = Object.fromEntries(FACES.map(face => [face, sides[face][4]])) as Record<Face, Lab>;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const cost = others.map(i => places.map(face => deltaE76(samples[i], looks[face]) ** 2));
    const chosen = cheapestMatching(cost);
    let changed = false;
    others.forEach((i, row) => {
      const face = places[chosen[row]];
      changed ||= names[i] !== face;
      names[i] = face;
    });
    if (!changed) break;
    looks = Object.fromEntries(
      FACES.map(face => [face, mean(samples.filter((_, i) => names[i] === face))]),
    ) as Record<Face, Lab>;
  }
  return names;
}

function mean(colors: readonly Lab[]): Lab {
  const sum = colors.reduce((a, c) => ({ L: a.L + c.L, a: a.a + c.a, b: a.b + c.b }), { L: 0, a: 0, b: 0 });
  return { L: sum.L / colors.length, a: sum.a / colors.length, b: sum.b / colors.length };
}

/**
 * The Hungarian method on a square cost table: give every row its own column so that the
 * total cost is as small as it can be. Returns the column of each row.
 */
function cheapestMatching(cost: readonly (readonly number[])[]): number[] {
  const n = cost.length;
  // Rows and columns are numbered from 1; 0 is the "not matched" marker.
  const rowPotential = new Array<number>(n + 1).fill(0);
  const columnPotential = new Array<number>(n + 1).fill(0);
  const rowOf = new Array<number>(n + 1).fill(0);
  const cameFrom = new Array<number>(n + 1).fill(0);

  for (let row = 1; row <= n; row++) {
    rowOf[0] = row;
    let column = 0;
    const slack = new Array<number>(n + 1).fill(Infinity);
    const used = new Array<boolean>(n + 1).fill(false);
    do {
      used[column] = true;
      const i = rowOf[column];
      let step = Infinity;
      let next = 0;
      for (let j = 1; j <= n; j++) {
        if (used[j]) continue;
        const reduced = cost[i - 1][j - 1] - rowPotential[i] - columnPotential[j];
        if (reduced < slack[j]) {
          slack[j] = reduced;
          cameFrom[j] = column;
        }
        if (slack[j] < step) {
          step = slack[j];
          next = j;
        }
      }
      for (let j = 0; j <= n; j++) {
        if (used[j]) {
          rowPotential[rowOf[j]] += step;
          columnPotential[j] -= step;
        } else {
          slack[j] -= step;
        }
      }
      column = next;
    } while (rowOf[column] !== 0);
    // Walk the path back, handing each column to the row before it.
    do {
      const previous = cameFrom[column];
      rowOf[column] = rowOf[previous];
      column = previous;
    } while (column !== 0);
  }

  const columnOf = new Array<number>(n).fill(0);
  for (let j = 1; j <= n; j++) columnOf[rowOf[j] - 1] = j - 1;
  return columnOf;
}

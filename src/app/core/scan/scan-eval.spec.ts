import { describe, expect, it } from 'vitest';
import type { Face } from '../cube/cube-validator';
import { classify } from './classify';
import { rotateFace } from './auto-orient';
import { bestRotation, centerRefsFromItems, EvalItem, evaluate } from './scan-eval';
import { expectedFaces, labelsForScramble } from './scramble-labels';
import type { Lab, Nine } from './scan-types';

const lab = (L: number): Lab => ({ L, a: 0, b: 0 });
const nine = (f: Face): Face[] => new Array(9).fill(f);

describe('evaluate', () => {
  it('counts detection, accuracy and the confusion matrix', () => {
    const items: EvalItem[] = [
      { name: 'a', label: { face: 'U', stickers: nine('U') }, samples: new Array(9).fill(lab(50)), predicted: nine('U') },
      {
        name: 'b',
        label: { face: 'F', stickers: nine('F') },
        samples: new Array(9).fill(lab(50)),
        predicted: ['F', 'F', 'F', 'F', 'F', 'F', 'F', 'R', 'R'],
      },
      { name: 'c', label: { face: 'D', stickers: nine('D') }, samples: null, predicted: null, error: 'no grid' },
    ];
    const r = evaluate(items);
    expect(r.photos).toBe(3);
    expect(r.gridsFound).toBe(2);
    expect(r.detectionRate).toBeCloseTo(2 / 3);
    expect(r.stickersClassified).toBe(18);
    expect(r.stickersCorrect).toBe(16);
    expect(r.accuracyWhenFound).toBeCloseTo(16 / 18);
    expect(r.accuracyOverall).toBeCloseTo(16 / 27);
    expect(r.confusion.F.R).toBe(2);
    expect(r.confusion.F.F).toBe(7);
    expect(r.confusion.U.U).toBe(9);
    expect(r.failures.map(f => f.name)).toEqual(['b', 'c']);
  });

  it('scores a rotated photo in its best rotation', () => {
    const label: Face[] = ['U', 'R', 'F', 'D', 'U', 'L', 'B', 'R', 'F'];
    const photo = rotateFace(label, 1); // taken turned 90° clockwise
    photo[0] = photo[0] === 'B' ? 'F' : 'B'; // and one sticker misread
    const r = evaluate([
      { name: 'turned', label: { face: 'U', stickers: label }, samples: [], predicted: photo },
      { name: 'straight', label: { face: 'U', stickers: label }, samples: [], predicted: [...label] },
    ]);
    expect(r.stickersCorrect).toBe(17);
    expect(r.rotations).toEqual([1, 1, 0, 0]);
    expect(r.exactOrientationRate).toBe(0.5);
    expect(r.scored).toEqual([
      { name: 'turned', rotation: 1, correct: 8 },
      { name: 'straight', rotation: 0, correct: 9 },
    ]);
    expect(r.failures).toEqual([{ name: 'turned', reason: '1 sticker(s) wrong (photo turned 90°)' }]);
  });

  it('prefers rotation 0 when several rotations fit equally', () => {
    expect(bestRotation(nine('U'), nine('U')).rotation).toBe(0);
  });

  it('reports no accuracy when nothing was classified', () => {
    const r = evaluate([{ name: 'a', label: { face: 'U', stickers: nine('U') }, samples: [lab(1)], predicted: null }]);
    expect(r.accuracyWhenFound).toBeNull();
    expect(r.failures[0].reason).toBe('not classified');
  });
});

describe('centerRefsFromItems', () => {
  const item = (face: Face, L: number): EvalItem => ({
    name: face + L,
    label: { face, stickers: nine(face) },
    samples: new Array(9).fill(lab(L)),
    predicted: null,
  });

  it('averages each face center over its photos', () => {
    const items = (['U', 'R', 'F', 'D', 'L', 'B'] as Face[]).map((f, i) => item(f, i * 10));
    items.push(item('U', 20));
    const refs = centerRefsFromItems(items)!;
    expect(refs.U.L).toBe(10);
    expect(refs.B.L).toBe(50);
  });

  it('needs every face', () => {
    expect(centerRefsFromItems([item('U', 1)])).toBeNull();
  });
});

describe('scramble labels', () => {
  it('gives a solved cube for an empty scramble', () => {
    const faces = expectedFaces('');
    expect(faces.U).toEqual(nine('U'));
    expect(faces.B).toEqual(nine('B'));
  });

  it("brings F's right column up to U on R", () => {
    const faces = expectedFaces('R');
    expect([2, 5, 8].map(i => faces.U[i])).toEqual(['F', 'F', 'F']);
    expect([2, 5, 8].map(i => faces.F[i])).toEqual(['D', 'D', 'D']);
    expect(faces.R).toEqual(nine('R'));
  });

  it('keeps centers and counts after a long scramble', () => {
    const labels = labelsForScramble("  R U R' U' F2  D L' B ");
    expect(labels.map(l => l.face)).toEqual(['U', 'R', 'F', 'D', 'L', 'B']);
    expect(labels[0].scramble).toBe("R U R' U' F2 D L' B");
    for (const l of labels) expect(l.stickers[4]).toBe(l.face);
    const all = labels.flatMap(l => l.stickers);
    for (const f of ['U', 'R', 'F', 'D', 'L', 'B']) expect(all.filter(x => x === f)).toHaveLength(9);
  });
});

describe('classify', () => {
  const refs = { U: lab(10), R: lab(20), F: lab(30), D: lab(40), L: lab(50), B: lab(60) };
  const read = (lightness: number[]) => classify(lightness.map(lab) as Nine<Lab>, refs);

  it('names each sticker after the nearest center, in the order given', () => {
    const faces = read([11, 19, 31, 42, 50, 60, 9, 26, 38]).map(sticker => sticker.face);
    expect(faces).toEqual(['U', 'R', 'F', 'D', 'L', 'B', 'U', 'F', 'D']);
  });

  it('is certain of an exact match and unsure halfway between two centers', () => {
    const [exact, near, halfway] = read([10, 12, 15, 10, 10, 10, 10, 10, 10]);
    expect(exact.confidence).toBe(1);
    expect(near.confidence).toBeCloseTo(1 - 2 / 8);
    expect(halfway.confidence).toBe(0);
  });
});

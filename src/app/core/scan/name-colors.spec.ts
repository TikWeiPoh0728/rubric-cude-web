import { describe, it, expect } from 'vitest';
import { Face, FACES } from '../cube/cube-validator';
import { assembleCube } from './assemble-cube';
import { nameColors } from './name-colors';
import type { Lab, Nine } from './scan-types';

/** sRGB (0–255) to CIE Lab, what the scan worker gets from OpenCV. */
function lab(rgb: string): Lab {
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(rgb.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047);
  const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b);
  const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
  return { L: 116 * y - 16, a: 500 * (x - y), b: 200 * (y - z) };
}

/**
 * What the scanner read from the six photos of a real cube in src/assets/test-scans: dim
 * shots where red and orange nearly meet, and a blue logo on the white center.
 */
const READ: Record<Face, string> = {
  F: 'ff7f42 0059b8 b7283a bad1e9 008931 bdd100 00a065 e85f08 aec300',
  R: 'a7b3c5 c6643c abb734 a02c36 be5020 bb4c1d 9c4a5f 75170f 05237b',
  B: 'fe8f55 f98756 f48a62 dbe0f6 1b63bb 0c4ba8 cd4a5c d3de35 138f3f',
  L: 'e2f651 d7e94d ff7b3e 00b277 bc0007 ad0001 56c3a8 b50001 c2c7db',
  U: 'c9da3e a8b3c5 14489b b3c0d5 a7b636 0f3d8d 239857 3d906a 082c7d',
  D: '0072d7 00ac66 cfdaee d7df5a 5ca3de 009639 ab0112 00339c c1c5d6',
};

/** What is really on those six sides, by face letter. */
const REAL: Record<Face, string> = {
  F: 'RBLDFUFRU', R: 'DRULRRLLB', B: 'RRRDBBLUF', L: 'UURFLLFLD', U: 'UDBDUBFFB', D: 'BFDUDFLBD',
};

const sides = Object.fromEntries(
  FACES.map(face => [face, READ[face].split(' ').map(lab)]),
) as Record<Face, Nine<Lab>>;

describe('nameColors', () => {
  it('names all 54 stickers of the real cube in the test photos', () => {
    expect(nameColors(sides).join('')).toBe(FACES.map(face => REAL[face]).join(''));
  });

  it('turns those photos into a cube that can exist', () => {
    expect(assembleCube(sides).status).not.toBe('invalid');
  });
});

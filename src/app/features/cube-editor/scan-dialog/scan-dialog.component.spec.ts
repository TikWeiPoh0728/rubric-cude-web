import { describe, it, expect, beforeEach } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { applyMoves, parseAlgorithm } from '../../../core/cube/cube-moves';
import { emptyCube, Face, FACES, solvedCube } from '../../../core/cube/cube-validator';
import type { PipelineResult } from '../../../core/scan/scan-pipeline';
import { ScanService } from '../../../core/scan/scan.service';
import { CubeState } from '../../../core/state/cube-state';
import { PHOTO_LOADER, SCAN_ORDER, ScanDialogComponent } from './scan-dialog.component';

/** A distinct color per face, as both the Lab and RGB the pipeline would report. */
const LAB: Record<Face, [number, number, number]> = {
  U: [85, -5, 80], R: [65, 45, 70], F: [55, -55, 35], D: [92, 0, 0], L: [45, 65, 45], B: [40, 10, -55],
};
const scrambled = applyMoves(solvedCube(), parseAlgorithm("R U F' L2 D B U' R2"));

/** What the pipeline would report for one side of the scrambled cube. */
function reading(face: Face): PipelineResult {
  const start = FACES.indexOf(face) * 9;
  const letters = scrambled.slice(start, start + 9) as Face[];
  return {
    lab: letters.map(letter => ({ L: LAB[letter][0], a: LAB[letter][1], b: LAB[letter][2] })),
    cells: letters.map(() => ({ rgb: [1, 2, 3] })),
  } as unknown as PipelineResult;
}

describe('ScanDialogComponent', () => {
  let fixture: ComponentFixture<ScanDialogComponent>;
  let cube: CubeState;
  let root: HTMLElement;
  let results: PipelineResult[];
  let closed: number;

  const button = (name: string) => root.querySelector<HTMLButtonElement>(`.${name} button`);
  const text = (selector: string) => root.querySelector(selector)!.textContent!.replace(/\s+/g, ' ').trim();
  const settle = async () => {
    await new Promise(resolve => setTimeout(resolve));
    await fixture.whenStable();
  };
  const upload = async () => {
    const input = root.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(input, 'files', { value: [new File([''], 'side.jpg')], configurable: true });
    input.dispatchEvent(new Event('change'));
    await settle();
  };
  const press = async (name: string) => {
    button(name)!.click();
    await settle();
  };

  beforeEach(async () => {
    results = [];
    closed = 0;
    const scanner = { ready: () => Promise.resolve(), scan: () => Promise.resolve(results.shift()!) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ScanService, useValue: scanner },
        { provide: PHOTO_LOADER, useValue: () => Promise.resolve({} as ImageData) },
      ],
    });
    cube = TestBed.inject(CubeState);
    fixture = TestBed.createComponent(ScanDialogComponent);
    fixture.componentInstance.closed.subscribe(() => closed++);
    root = fixture.nativeElement;
    await settle();
  });

  it('asks for the first side and offers upload when there is no camera', () => {
    expect(text('.instruction')).toContain('Side 1 of 6: show the Green center, with the Yellow side on top.');
    expect(text('.nocamera')).toContain('No camera available');
    expect(button('capture')).toBeNull();
    expect(button('upload')!.disabled).toBe(false);
  });

  it('shows what was read and moves on only when it is accepted', async () => {
    results.push(reading('F'), reading('F'));
    await upload();
    expect(root.querySelectorAll('.seen span')).toHaveLength(9);
    await press('retake');
    expect(text('.instruction')).toContain('Side 1 of 6');

    await upload();
    await press('accept');
    expect(text('.instruction')).toContain('Side 2 of 6: show the Orange center');
    expect(cube.facelets()).toEqual(emptyCube());
  });

  it('says so when no face is found in the picture', async () => {
    results.push({ lab: null, cells: null } as unknown as PipelineResult);
    await upload();
    expect(text('.status')).toContain("Couldn't find the nine stickers");
    expect(button('accept')).toBeNull();
  });

  it('fills the cube and closes after the sixth side', async () => {
    for (const step of SCAN_ORDER) {
      results.push(reading(step.face));
      await upload();
      await press('accept');
    }
    expect(cube.facelets()).toEqual(scrambled);
    expect(closed).toBe(1);
  });

  it('closes on Cancel without touching the cube', async () => {
    await press('cancel');
    expect(closed).toBe(1);
    expect(cube.facelets()).toEqual(emptyCube());
  });
});

import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, InjectionToken, afterNextRender, computed, inject,
  output, signal, viewChild,
} from '@angular/core';
import { Face } from '../../../core/cube/cube-validator';
import { AssembledCube, assembleCube } from '../../../core/scan/assemble-cube';
import { closeCamera, grabSquare, openCamera } from '../../../core/scan/camera';
import { loadImageData } from '../../../core/scan/image-input';
import type { Lab, Nine } from '../../../core/scan/scan-types';
import { ScanService } from '../../../core/scan/scan.service';
import { CubeState } from '../../../core/state/cube-state';
import { FACE_COLORS, FACE_NAMES } from '../../../shared/colors';
import { UiElementComponent } from '../../../shared/ui/ui-element.component';

/** The order the sides are asked for: once around the cube, then top and bottom. */
export const SCAN_ORDER: readonly { face: Face; top: Face }[] = [
  { face: 'F', top: 'U' },
  { face: 'R', top: 'U' },
  { face: 'B', top: 'U' },
  { face: 'L', top: 'U' },
  { face: 'U', top: 'B' },
  { face: 'D', top: 'F' },
];

/** How an uploaded photo becomes pixels. A token, because tests have no image decoder. */
export const PHOTO_LOADER = new InjectionToken<typeof loadImageData>('photo loader', {
  providedIn: 'root',
  factory: () => loadImageData,
});

interface SideRead {
  lab: Nine<Lab>;
  /** The nine colors as the camera saw them, as CSS colors. */
  seen: string[];
}

const NOT_FOUND = "Couldn't find the nine stickers. Fill the frame with one side, hold it flat and avoid glare.";

/**
 * Scan the six sides, one at a time, from the camera or from photos, and put the result in the
 * cube editor. Nothing in the editor changes until all six are done.
 */
@Component({
  selector: 'app-scan-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UiElementComponent],
  templateUrl: './scan-dialog.component.html',
  styleUrl: './scan-dialog.component.scss',
  host: { '(keydown.escape)': 'closed.emit()' },
})
export class ScanDialogComponent {
  private readonly scanner = inject(ScanService);
  private readonly loadPhoto = inject(PHOTO_LOADER);
  private readonly cube = inject(CubeState);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly dialog = viewChild.required<ElementRef<HTMLElement>>('dialog');

  /** The user is done with the window, whether or not a cube was scanned. */
  readonly closed = output<void>();

  protected readonly order = SCAN_ORDER;
  protected readonly colors = FACE_COLORS;
  protected readonly names = FACE_NAMES;

  protected readonly camera = signal<'starting' | 'on' | 'off'>('starting');
  protected readonly engine = signal<'loading' | 'ready' | 'failed'>('loading');
  protected readonly index = signal(0);
  protected readonly sides = signal<Partial<Record<Face, SideRead>>>({});
  /** What was just read for the current side, waiting to be accepted or retaken. */
  protected readonly preview = signal<SideRead | null>(null);
  protected readonly busy = signal(false);
  protected readonly problem = signal<string | null>(null);
  /** Set when all six are read but the result needs the user's eyes. */
  protected readonly doubt = signal<AssembledCube['status'] | null>(null);

  protected readonly current = computed(() => SCAN_ORDER[this.index()]);
  protected readonly canRead = computed(() => this.engine() === 'ready' && !this.busy());

  private stream: MediaStream | null = null;
  private gone = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.gone = true;
      closeCamera(this.stream);
    });
    afterNextRender(() => {
      this.dialog().nativeElement.focus();
      void this.startCamera();
      this.scanner.ready().then(
        () => this.engine.set('ready'),
        () => {
          this.engine.set('failed');
          this.problem.set("The scanner couldn't be loaded. Check your connection, then close and try again.");
        },
      );
    });
  }

  protected capture(): void {
    const frame = grabSquare(this.video().nativeElement);
    if (frame) void this.read(async () => frame);
  }

  protected upload(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = ''; // so the same photo can be picked again
    if (file) void this.read(() => this.loadPhoto(file));
  }

  protected retake(): void {
    this.preview.set(null);
  }

  /** Keep what was read and move to the next side still missing; after the sixth, build the cube. */
  protected accept(): void {
    const side = this.preview();
    if (!side) return;
    this.sides.update(sides => ({ ...sides, [this.current().face]: side }));
    this.preview.set(null);
    const next = SCAN_ORDER.findIndex(step => !this.sides()[step.face]);
    if (next >= 0) this.index.set(next);
    else this.finish();
  }

  /** Go to any side, for example to redo one. */
  protected goTo(index: number): void {
    this.index.set(index);
    this.preview.set(null);
    this.problem.set(null);
  }

  private async startCamera(): Promise<void> {
    const stream = await openCamera();
    if (this.gone) {
      closeCamera(stream);
      return;
    }
    this.stream = stream;
    if (stream) this.video().nativeElement.srcObject = stream;
    this.camera.set(stream ? 'on' : 'off');
  }

  private async read(picture: () => Promise<ImageData>): Promise<void> {
    if (!this.canRead()) return;
    this.busy.set(true);
    this.problem.set(null);
    this.preview.set(null);
    const index = this.index();
    try {
      const result = await this.scanner.scan(await picture());
      if (this.gone || index !== this.index()) return;
      if (!result.lab || !result.cells) {
        this.problem.set(NOT_FOUND);
        return;
      }
      this.preview.set({
        lab: result.lab as Nine<Lab>,
        seen: result.cells.map(cell => `rgb(${cell.rgb.join(' ')})`),
      });
    } catch {
      this.problem.set("That picture couldn't be read. Try another one.");
    } finally {
      this.busy.set(false);
    }
  }

  private finish(): void {
    const sides = this.sides();
    const lab = Object.fromEntries(
      SCAN_ORDER.map(step => [step.face, sides[step.face]!.lab]),
    ) as Record<Face, Nine<Lab>>;
    const cube = assembleCube(lab);
    this.cube.load(cube.facelets);
    if (cube.status === 'ok') this.closed.emit();
    else this.doubt.set(cube.status);
  }
}

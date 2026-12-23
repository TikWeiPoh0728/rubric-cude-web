import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyMoves, formatMove, parseAlgorithm } from '../../core/cube/cube-moves';
import { Face, Facelets } from '../../core/cube/cube-validator';
import { CUBIE_POSITIONS, FACELETS, cubieKey } from '../../core/cube/facelet-map';
import { frameLoop } from '../../shared/frame-loop';
import { EASES, cubicBezier } from '../../shared/motion';
import { HeroPalette } from './hero-cube-scene';
import { buildStates, CubeState, HOW_MOVES, HOW_SCRAMBLE, poseAt } from './how-cube-states';

/**
 * The cube of the "How it works" section (docs/themes.md §14e). Same look as the hero cube (neon
 * stickers, dark body, same lights), but it has no clock of its own: the page tells it how far
 * along it is, with two numbers, and it draws exactly that. That is what lets scroll drive it
 * forwards and backwards.
 *
 *   paint: 0..1  the stickers get their colors, one by one (step 1: "enter the colors")
 *   solve: 0..1  the cube solves itself, move by move
 */
export interface HowHooks {
  /** Called when the move in progress changes: `current` is 1-based, 0 before the first move. */
  onMove?: (current: number, total: number, label: string) => void;
}

const FORWARD = new THREE.Vector3(0, 0, 1);
const HALF = 0.485;
const DISTANCE = 10.5;
const HOME_AZIMUTH = Math.PI / 4;
/** The camera drifts this far (radians) around the cube while the section plays. */
const AZIMUTH_DRIFT = 0.5;
const HOME_POLAR = 1.1;
const MAX_PIXEL_RATIO = 1.5;

const DIM_COLOR = 0.4;
const EMISSIVE_IDLE = 0.04;
/** How bright a sticker flashes at the moment it receives its color. */
const EMISSIVE_FLASH = 0.9;
const HALO_FLASH = 0.45;
/** Unpainted stickers: the ink color at this brightness. */
const BLANK_COLOR = 0.16;
/** Each sticker takes this much of the paint range to fade in; the rest is spread by its turn. */
const PAINT_WINDOW = 0.22;
const solveEase = cubicBezier(EASES.precise);

/** The three sides the camera sees at home, in the order the stickers get painted. */
const PAINT_ORDER: Face[] = ['F', 'R', 'U', 'L', 'D', 'B'];

interface Lamp {
  index: number;
  stickerMat: THREE.MeshPhysicalMaterial;
  haloMat: THREE.MeshBasicMaterial;
  halo: THREE.Mesh;
  neon: THREE.Color;
  blank: THREE.Color;
  lit: THREE.Color;
  /** Painted when `paint` passes this (0..1 - PAINT_WINDOW). */
  paintAt: number;
  shown: number;
}

export class HowCubeScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private readonly disposables: { dispose(): void }[] = [];
  private readonly cubies: THREE.Group[] = [];
  private readonly lamps: Lamp[] = [];
  private readonly states = buildStates(HOW_MOVES);
  private readonly pose: CubeState;
  private readonly moveLabels = HOW_MOVES.map(formatMove);
  private stopLoop: (() => void) | null = null;

  private paint = -1;
  private solve = -1;
  private currentMove = -1;
  private dirty = true;
  private visible = true;
  private disposed = false;

  /** `live`: draw on every frame that needs it. Off for one-shot pictures (`toDataURL`). */
  constructor(
    canvas: HTMLCanvasElement,
    palette: HeroPalette,
    private readonly hooks: HowHooks = {},
    live = true,
  ) {
    this.pose = {
      position: CUBIE_POSITIONS.map(() => new THREE.Vector3()),
      rotation: CUBIE_POSITIONS.map(() => new THREE.Quaternion()),
      grid: [],
    };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !live });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    this.scene.environment = envTarget.texture;
    this.scene.environmentIntensity = 0.08;
    room.dispose();
    pmrem.dispose();
    this.disposables.push(envTarget);

    this.addLights(palette);
    this.buildCube(palette);
    this.setProgress(0, 0);

    if (live) this.stopLoop = frameLoop.add(this.tick);
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    this.dirty = true;
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  /** Both numbers are 0..1. Cheap: nothing is drawn until the next frame. */
  setProgress(paint: number, solve: number): void {
    const p = clamp01(paint);
    const s = clamp01(solve);
    if (p !== this.paint) {
      this.paint = p;
      this.paintStickers(p);
      this.dirty = true;
    }
    if (s !== this.solve) {
      this.solve = s;
      this.poseCube(s);
      this.dirty = true;
    }
  }

  /** Draws now and returns the picture as a PNG (for the still images on small screens). */
  toDataURL(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop?.();
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private readonly tick = (): void => {
    if (this.disposed || !this.visible || !this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
  };

  /** Draws the cube `s` of the way through its solve (0..1 over all moves). */
  private poseCube(s: number): void {
    const total = HOW_MOVES.length;
    const position = s * total;
    const done = Math.min(Math.floor(position), total);
    const fraction = done >= total ? 0 : solveEase(position - done);
    poseAt(this.states, HOW_MOVES, done, fraction, this.pose);
    this.cubies.forEach((group, i) => {
      group.position.copy(this.pose.position[i]);
      group.quaternion.copy(this.pose.rotation[i]);
    });

    // The camera drifts a little around the cube as it solves, so hidden sides come into view.
    this.camera.position.setFromSphericalCoords(DISTANCE, HOME_POLAR, HOME_AZIMUTH + (s - 0.5) * AZIMUTH_DRIFT);
    this.camera.lookAt(0, 0, 0);

    // 1-based number of the move in progress (the last finished one while between moves).
    const current = s <= 0 ? 0 : Math.min(total, Math.ceil(position - 1e-9));
    if (current !== this.currentMove) {
      this.currentMove = current;
      this.hooks.onMove?.(current, total, current === 0 ? '' : this.moveLabels[current - 1]);
    }
  }

  /** Gives each sticker its color in turn: a flash, then a steady, slightly dim color. */
  private paintStickers(paint: number): void {
    for (const lamp of this.lamps) {
      const level = clamp01((paint - lamp.paintAt) / PAINT_WINDOW);
      if (level === lamp.shown) continue;
      lamp.shown = level;
      lamp.stickerMat.color.copy(lamp.blank).lerp(lamp.lit, level);
      // A sticker lights up hardest half-way through receiving its color, then settles.
      const flash = Math.sin(Math.PI * level);
      lamp.stickerMat.emissiveIntensity = EMISSIVE_IDLE + (EMISSIVE_FLASH - EMISSIVE_IDLE) * flash * flash;
      lamp.haloMat.opacity = HALO_FLASH * flash * flash;
      lamp.halo.visible = lamp.haloMat.opacity > 0.01;
    }
  }

  private addLights(p: HeroPalette): void {
    this.scene.add(new THREE.AmbientLight(new THREE.Color(p.tint), 0.9));
    const rim = new THREE.DirectionalLight(new THREE.Color(p.rim), 2.4);
    rim.position.set(-7, 3, -6);
    const key = new THREE.DirectionalLight(new THREE.Color(p.key), 3);
    key.position.set(7, 2, 6);
    const top = new THREE.DirectionalLight(new THREE.Color(p.ink), 0.3);
    top.position.set(2, 9, 3);
    this.scene.add(rim, key, top);

    // A faint light that travels with the camera, so a face turned toward the viewer is never black.
    const head = new THREE.DirectionalLight(new THREE.Color(p.rim), 0.22);
    head.position.set(0, 0.4, 1);
    this.camera.add(head);
    this.scene.add(this.camera);
  }

  private buildCube(p: HeroPalette): void {
    const bodyGeo = new RoundedBoxGeometry(0.97, 0.97, 0.97, 4, 0.1);
    const stickerGeo = new THREE.ExtrudeGeometry(roundedSquare(0.8, 0.12), {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    const haloGeo = new THREE.PlaneGeometry(1.5, 1.5);
    const haloTexture = haloTextureOf();
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(p.body),
      roughness: 0.5,
      metalness: 0.1,
      clearcoat: 0.6,
      clearcoatRoughness: 0.35,
    });
    this.disposables.push(bodyGeo, stickerGeo, haloGeo, haloTexture, bodyMat);

    const byKey = new Map<string, THREE.Group>();
    for (const pos of CUBIE_POSITIONS) {
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y, pos.z);
      group.add(new THREE.Mesh(bodyGeo, bodyMat));
      this.scene.add(group);
      byKey.set(cubieKey(pos), group);
      this.cubies.push(group);
    }

    const solved = FACELETS.map(f => f.face) as Facelets;
    const state = applyMoves(solved, parseAlgorithm(HOW_SCRAMBLE));
    const blank = new THREE.Color(p.ink).multiplyScalar(BLANK_COLOR);

    // Painting order: the three visible sides first (front, right, top), reading order inside a side.
    const order = [...FACELETS].sort(
      (a, b) => PAINT_ORDER.indexOf(a.face) - PAINT_ORDER.indexOf(b.face) || a.index - b.index,
    );
    const turnOf = new Map(order.map((f, i) => [f.index, i]));

    for (const f of FACELETS) {
      const color = state[f.index] as Face;
      const group = byKey.get(cubieKey(f.cubie))!;
      const normal = new THREE.Vector3(f.normal.x, f.normal.y, f.normal.z);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(FORWARD, normal);

      const neon = new THREE.Color(p.faces[color]);
      const stickerMat = new THREE.MeshPhysicalMaterial({
        color: blank.clone(),
        emissive: neon,
        emissiveIntensity: EMISSIVE_IDLE,
        roughness: 0.32,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.18,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: neon,
        map: haloTexture,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.disposables.push(stickerMat, haloMat);

      const sticker = new THREE.Mesh(stickerGeo, stickerMat);
      sticker.position.copy(normal).multiplyScalar(HALF);
      sticker.quaternion.copy(quaternion);
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.copy(normal).multiplyScalar(HALF + 0.05);
      halo.quaternion.copy(quaternion);
      halo.visible = false;
      group.add(sticker, halo);

      this.lamps.push({
        index: f.index,
        stickerMat,
        haloMat,
        halo,
        neon,
        blank,
        lit: neon.clone().multiplyScalar(DIM_COLOR),
        paintAt: (turnOf.get(f.index)! / (FACELETS.length - 1)) * (1 - PAINT_WINDOW),
        shown: -1,
      });
    }
  }
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

function roundedSquare(size: number, radius: number): THREE.Shape {
  const h = size / 2;
  const s = new THREE.Shape();
  s.moveTo(-h + radius, -h);
  s.lineTo(h - radius, -h);
  s.quadraticCurveTo(h, -h, h, -h + radius);
  s.lineTo(h, h - radius);
  s.quadraticCurveTo(h, h, h - radius, h);
  s.lineTo(-h + radius, h);
  s.quadraticCurveTo(-h, h, -h, h - radius);
  s.lineTo(-h, -h + radius);
  s.quadraticCurveTo(-h, -h, -h + radius, -h);
  return s;
}

/** A soft white blob, tinted per color by the halo material. */
function haloTextureOf(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.5)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

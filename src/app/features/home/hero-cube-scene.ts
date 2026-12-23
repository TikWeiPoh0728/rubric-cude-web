import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { applyMoves, invertAlgorithm, isInLayer, Move, parseAlgorithm } from '../../core/cube/cube-moves';
import { Face, Facelets } from '../../core/cube/cube-validator';
import { CUBIE_POSITIONS, FACELETS, FACE_NORMALS, cubieKey } from '../../core/cube/facelet-map';
import { frameLoop } from '../../shared/frame-loop';
import { EASES, cubicBezier } from '../../shared/motion';
import { QualityGovernor } from '../../shared/quality-governor';

/** Theme colors the scene needs, as CSS color strings (read from the CSS tokens). */
export interface HeroPalette {
  body: string;
  /** Ambient tint. */
  tint: string;
  rim: string;
  key: string;
  ink: string;
  /** Neon sticker color for each face letter of the scheme. */
  faces: Record<Face, string>;
}

/** The cube starts in this state and solves itself by undoing it. All six colors show on the three visible sides. */
const SCRAMBLE = "R U R' U' F2 D L' B2 U2 R2 F' D' L U B R2 D2";

/** The moves the cube performs to solve itself, in order. */
const SOLUTION_TEXT: readonly string[] = invertAlgorithm(SCRAMBLE.split(' '));

/** What the lit stickers add to the background: a colored glow near the light. */
export interface GlowState {
  /** Color channels, 0..255. */
  r: number;
  g: number;
  b: number;
  /** Strength 0..1. */
  a: number;
  /** Position inside the canvas, in percent from the top-left. */
  x: number;
  y: number;
}

export interface HeroHooks {
  /** Called every frame while the sequence runs. */
  onGlow?: (glow: GlowState) => void;
}

// Quality levels (docs/themes.md §14d). Level 0 is the best; the governor only ever steps down, and
// only when the device cannot hold about 38 fps. Each level costs the eye less than a stutter does.
//   0: pixel ratio up to 1.5, halos on
//   1: pixel ratio up to 1.25
//   2: pixel ratio 1
//   3: pixel ratio 1, no halos
const PIXEL_RATIOS = [1.5, 1.25, 1, 1];
const LAST_QUALITY_LEVEL = PIXEL_RATIOS.length - 1;

const HOME_AZIMUTH = Math.PI / 4;
const HOME_POLAR = 1.1;
const DISTANCE = 10.5;
/** How far the point of view may move away from the home angle. The cube never spins. */
const AZIMUTH_RANGE = 0.85;
const POLAR_MIN = 0.8;
const POLAR_MAX = 1.7;

const HALF = 0.485;
const FORWARD = new THREE.Vector3(0, 0, 1);

// Sequence (docs/themes.md §5): every sticker is lit on arrival, 2 s later the cube solves
// itself, then the lights go out two or three at a time, and from then on stickers are dim
// lamps that light up now and then.
const SOLVE_DELAY_SECONDS = 2;
const QUARTER_TURN_SECONDS = 0.17;
const HALF_TURN_SECONDS = 0.24;
const OUT_GROUP_GAP_SECONDS = 0.17;
const IDLE_AFTER_SECONDS = 1;
const solveEase = cubicBezier(EASES.precise);

const DIM_COLOR = 0.4; // diffuse brightness of an unlit sticker
const EMISSIVE_IDLE = 0.04;
const EMISSIVE_LIT = 0.6;
const HALO_LIT = 0.38;
/** A lamp lighting up: [level, seconds] flicker steps, then hold, then fade. */
const FLICKER: [number, number][] = [[0.9, 0.05], [0.15, 0.07], [1, 0.05], [0.35, 0.09], [1, 0.06]];
const HOLD_SECONDS = 1.8;
const FADE_SECONDS = 1.0;
/** A lamp going out: flicker steps, then a short fade. */
const OUT_FLICKER: [number, number][] = [[0.7, 0.05], [1, 0.04], [0.4, 0.06], [0.7, 0.05]];
const OUT_FADE_SECONDS = 0.3;
const FIRST_LAMP_SECONDS = 0.6;
const LAMP_GAP_SECONDS: [number, number] = [0.7, 1.4];
const REDUCED_MOTION_LEVEL = 0.4;

// The background glow follows the lit stickers.
const GLOW_MAX = 0.6;
const GLOW_SATURATION = 1.7;
const GLOW_SMOOTHING_SECONDS = 0.18;

interface Cubie {
  group: THREE.Group;
  /** Integer grid position, kept in step with the group while it turns. */
  grid: THREE.Vector3;
}

interface Lamp {
  cubie: Cubie;
  sticker: THREE.Mesh;
  halo: THREE.Mesh;
  localNormal: THREE.Vector3;
  /** sRGB channels 0..1 of the neon color. */
  rgb: [number, number, number];
  stickerMat: THREE.MeshPhysicalMaterial;
  haloMat: THREE.MeshBasicMaterial;
  /** Steady brightness when no envelope is running. */
  base: number;
  /** Clock time (s) when a lighting-up envelope started, or -1. */
  litAt: number;
  /** Clock time (s) when a going-out envelope starts, or -1. */
  outAt: number;
  shown: number;
}

interface Turn {
  pivot: THREE.Group;
  cubies: Cubie[];
  axis: THREE.Vector3;
  angle: number;
  startedAt: number;
  duration: number;
}

type Phase = 'lit' | 'solving' | 'dimming' | 'idle';

/** Brightness 0..1 of a lamp lighting up, `t` seconds after it started, or -1 once finished. */
function lightingLevel(t: number): number {
  let at = 0;
  for (const [level, seconds] of FLICKER) {
    if (t < at + seconds) return level;
    at += seconds;
  }
  if (t < at + HOLD_SECONDS) return 1;
  at += HOLD_SECONDS;
  if (t < at + FADE_SECONDS) return 1 - (t - at) / FADE_SECONDS;
  return -1;
}

/** Brightness 0..1 of a lamp going out, `t` seconds after it started, or -1 once it is dark. */
function outLevel(t: number): number {
  let at = 0;
  for (const [level, seconds] of OUT_FLICKER) {
    if (t < at + seconds) return level;
    at += seconds;
  }
  const last = OUT_FLICKER[OUT_FLICKER.length - 1][0];
  if (t < at + OUT_FADE_SECONDS) return last * (1 - (t - at) / OUT_FADE_SECONDS);
  return -1;
}

/**
 * The Home hero: one 3x3x3 cube with neon stickers. Dragging moves the camera inside a small
 * range (no zoom, no pan, no auto-rotation). The only turning is the cube solving itself once
 * after the page opens.
 */
export class HeroCubeScene {
  /** Scale / position this from outside for the entrance animation. */
  readonly root = new THREE.Group();

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  private readonly controls: OrbitControls;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly cubies: Cubie[] = [];
  private readonly lamps: Lamp[] = [];
  private readonly cameraDirection = new THREE.Vector3();
  private readonly worldNormal = new THREE.Vector3();
  private readonly worldPoint = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();
  private readonly governor = new QualityGovernor(LAST_QUALITY_LEVEL);
  private haloesOn = true;
  private width = 1;
  private height = 1;
  /** Something changed that needs a new picture (matters when the scene is otherwise still). */
  private dirty = true;
  private lastFrameAt = 0;
  private readonly solution: Move[];
  private readonly glow: GlowState = { r: 240, g: 138, b: 200, a: 0, x: 50, y: 50 };
  private lastGlowAt = -1;

  private phase: Phase = 'lit';
  private startedAt = -1;
  private turn: Turn | null = null;
  private nextMove = 0;
  private turnClock = 0;
  private phaseEndsAt = 0;
  /** Clock time (s) of the next idle lamp; -1 until the idle phase begins. */
  private nextLampAt = -1;
  private stopLoop: (() => void) | null = null;
  private visible = true;
  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    palette: HeroPalette,
    /** Height of the idle float; 0 turns it off. */
    private readonly floatAmplitude: number,
    /** False: the cube is solved from the start, stickers steadily half-lit, nothing moves. */
    private readonly animate: boolean,
    private readonly hooks: HeroHooks = {},
  ) {
    this.solution = parseAlgorithm(SOLUTION_TEXT.join(' '));
    if (!animate) this.phase = 'idle';

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(this.pixelRatioFor(0));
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
    this.scene.add(this.root);

    this.camera.position.setFromSphericalCoords(DISTANCE, HOME_POLAR, HOME_AZIMUTH);
    this.camera.lookAt(0, 0, 0);

    const c = new OrbitControls(this.camera, canvas);
    c.enableZoom = false;
    c.enablePan = false;
    c.autoRotate = false;
    c.enableDamping = true;
    c.dampingFactor = 0.08;
    c.rotateSpeed = 0.55;
    c.minPolarAngle = POLAR_MIN;
    c.maxPolarAngle = POLAR_MAX;
    c.minAzimuthAngle = HOME_AZIMUTH - AZIMUTH_RANGE;
    c.maxAzimuthAngle = HOME_AZIMUTH + AZIMUTH_RANGE;
    this.controls = c;

    this.canvas = canvas;
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointerup', this.onPointerUp);

    this.stopLoop = frameLoop.add(this.tick);
  }

  private readonly canvas: HTMLCanvasElement;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  /** Everything a click can hit: cube bodies (they hide stickers behind them) and stickers. */
  private readonly pickable: THREE.Object3D[] = [];
  private readonly lampOf = new Map<THREE.Object3D, Lamp>();
  private downX = 0;
  private downY = 0;
  private downAt = 0;

  private readonly onPointerDown = (e: PointerEvent): void => {
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.downAt = performance.now();
  };

  /** A short press that barely moved is a click; anything else was a drag of the point of view. */
  private readonly onPointerUp = (e: PointerEvent): void => {
    if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 6) return;
    if (performance.now() - this.downAt > 500) return;
    this.lightClicked(e.clientX, e.clientY);
  };

  /** Lights the one sticker under the pointer, with the same envelope as the idle lamps. */
  private lightClicked(clientX: number, clientY: number): void {
    if (!this.animate || this.phase === 'lit' || this.phase === 'solving') return;
    const rect = this.canvas.getBoundingClientRect();
    this.ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickable, false)[0];
    const lamp = hit && this.lampOf.get(hit.object);
    if (!lamp || lamp.base !== 0 || lamp.outAt >= 0) return;
    lamp.litAt = performance.now() / 1000;
  }

  /** Pause rendering while the canvas is off screen. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.dirty = true;
  }

  resize(width: number, height: number): void {
    if (width < 1 || height < 1) return;
    this.width = width;
    this.height = height;
    this.dirty = true;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoop?.();
    this.controls.dispose();
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    for (const d of this.disposables) d.dispose();
    this.renderer.dispose();
  }

  private readonly tick = (now: number): void => {
    if (this.disposed || !this.visible) return;
    // A slow vertical float, the only idle motion. Nothing rotates.
    this.root.position.y = Math.sin(now / 1100) * this.floatAmplitude;
    if (this.animate) this.step(now / 1000);
    const cameraMoved = this.controls.update();

    // Without animation the picture only changes when the camera does (or on resize), so skip the rest.
    if (!this.animate && !cameraMoved && !this.dirty) return;
    this.dirty = false;
    this.renderer.render(this.scene, this.camera);
    this.watchFrameTime(now);
  };

  /** Steps quality down if frames keep taking too long (see PIXEL_RATIOS). */
  private watchFrameTime(now: number): void {
    if (this.lastFrameAt > 0 && this.governor.update(now - this.lastFrameAt)) {
      this.applyQuality(this.governor.level);
    }
    this.lastFrameAt = now;
  }

  private applyQuality(level: number): void {
    this.haloesOn = level < LAST_QUALITY_LEVEL;
    this.renderer.setPixelRatio(this.pixelRatioFor(level));
    this.renderer.setSize(this.width, this.height, false);
    for (const lamp of this.lamps) lamp.halo.visible = this.haloesOn && lamp.shown > HALO_MIN_LEVEL;
    this.dirty = true;
  }

  private pixelRatioFor(level: number): number {
    return Math.min(window.devicePixelRatio || 1, PIXEL_RATIOS[level]);
  }

  /** Advances the page sequence: lit -> solving -> dimming -> idle. */
  private step(seconds: number): void {
    if (this.startedAt < 0) this.startedAt = seconds;

    if (this.phase === 'lit' && seconds - this.startedAt >= SOLVE_DELAY_SECONDS) {
      this.phase = 'solving';
      this.turnClock = seconds;
    }
    if (this.phase === 'solving') this.advanceSolve(seconds);
    if (this.phase === 'dimming' && seconds >= this.phaseEndsAt) {
      this.phase = 'idle';
      this.nextLampAt = seconds + FIRST_LAMP_SECONDS;
    }
    if (this.phase === 'idle') this.lightRandomLamp(seconds);

    for (const lamp of this.lamps) this.updateLamp(lamp, seconds);
    if (this.hooks.onGlow) this.updateGlow(seconds, this.hooks.onGlow);
  }

  /** Blends the lit stickers into one glow color and position for the page background. */
  private updateGlow(seconds: number, emit: (glow: GlowState) => void): void {
    let sum = 0, weight = 0, r = 0, g = 0, b = 0;
    const centre = this.worldPoint.set(0, 0, 0);
    const point = this.scratch;
    for (const lamp of this.lamps) {
      const level = lamp.shown;
      if (level < 0.02) continue;
      const w = level * level;
      sum += level;
      weight += w;
      r += w * lamp.rgb[0];
      g += w * lamp.rgb[1];
      b += w * lamp.rgb[2];
      centre.add(lamp.sticker.getWorldPosition(point).multiplyScalar(w));
    }

    const dt = this.lastGlowAt < 0 ? 1 : seconds - this.lastGlowAt;
    this.lastGlowAt = seconds;
    const k = 1 - Math.exp(-dt / GLOW_SMOOTHING_SECONDS);
    const target = GLOW_MAX * (1 - Math.exp(-sum / 1.6));
    this.glow.a += (target - this.glow.a) * k;

    if (weight > 0) {
      r /= weight; g /= weight; b /= weight;
      const mean = (r + g + b) / 3; // push the blended color away from grey
      const channel = (v: number) => Math.min(1, Math.max(0, mean + (v - mean) * GLOW_SATURATION)) * 255;
      centre.divideScalar(weight).project(this.camera);
      this.glow.r += (channel(r) - this.glow.r) * k;
      this.glow.g += (channel(g) - this.glow.g) * k;
      this.glow.b += (channel(b) - this.glow.b) * k;
      this.glow.x += ((centre.x * 0.5 + 0.5) * 100 - this.glow.x) * k;
      this.glow.y += ((1 - (centre.y * 0.5 + 0.5)) * 100 - this.glow.y) * k;
    }
    emit(this.glow);
  }

  private advanceSolve(seconds: number): void {
    // Several short turns can finish inside one frame, so keep going until the clock catches up.
    for (let guard = 0; guard < 4; guard++) {
      if (!this.turn) {
        if (this.nextMove >= this.solution.length) {
          this.startDimming(seconds);
          return;
        }
        this.startTurn(this.solution[this.nextMove++], this.turnClock);
      }
      const t = this.turn!;
      const k = (seconds - t.startedAt) / t.duration;
      t.pivot.quaternion.setFromAxisAngle(t.axis, t.angle * solveEase(Math.min(k, 1)));
      if (k < 1) return;
      this.finishTurn(t);
      this.turnClock = t.startedAt + t.duration;
      this.turn = null;
    }
  }

  private startTurn(move: Move, startedAt: number): void {
    const n = FACE_NORMALS[move.face];
    const cubies = this.cubies.filter(c => isInLayer(move.face, c.grid));
    const pivot = new THREE.Group();
    this.root.add(pivot);
    for (const c of cubies) pivot.attach(c.group);
    this.turn = {
      pivot,
      cubies,
      axis: new THREE.Vector3(n.x, n.y, n.z),
      angle: -(Math.PI / 2) * move.turns,
      startedAt,
      duration: Math.abs(move.turns) === 2 ? HALF_TURN_SECONDS : QUARTER_TURN_SECONDS,
    };
  }

  /** Puts the turned cubies back under the root and snaps them to the grid. */
  private finishTurn(t: Turn): void {
    t.pivot.quaternion.setFromAxisAngle(t.axis, t.angle);
    t.pivot.updateMatrixWorld(true);
    for (const c of t.cubies) {
      this.root.attach(c.group);
      c.grid.set(Math.round(c.group.position.x), Math.round(c.group.position.y), Math.round(c.group.position.z));
      c.group.position.copy(c.grid);
    }
    this.root.remove(t.pivot);
  }

  /** The cube is solved: hidden stickers go dark at once, the visible ones go out in groups of 2 or 3, top to bottom. */
  private startDimming(seconds: number): void {
    this.phase = 'dimming';
    this.cameraDirection.copy(this.camera.position).normalize();
    const visible: { lamp: Lamp; x: number; y: number; z: number }[] = [];
    for (const lamp of this.lamps) {
      if (this.normalOf(lamp).dot(this.cameraDirection) <= 0.05) {
        lamp.base = 0;
        continue;
      }
      const p = lamp.sticker.getWorldPosition(new THREE.Vector3());
      visible.push({ lamp, x: p.x, y: p.y, z: p.z });
    }
    visible.sort((a, b) => b.y - a.y || a.x - b.x || b.z - a.z);

    let at = seconds + 0.25;
    for (let i = 0; i < visible.length; ) {
      const size = Math.min(2 + Math.floor(Math.random() * 2), visible.length - i);
      for (let j = 0; j < size; j++) visible[i + j].lamp.outAt = at;
      i += size;
      at += OUT_GROUP_GAP_SECONDS;
    }
    const outLength = OUT_FLICKER.reduce((sum, [, s]) => sum + s, 0) + OUT_FADE_SECONDS;
    this.phaseEndsAt = at + outLength + IDLE_AFTER_SECONDS;
  }

  /** Lights one idle, camera-facing sticker every second or so. */
  private lightRandomLamp(seconds: number): void {
    if (seconds < this.nextLampAt) return;
    this.cameraDirection.copy(this.camera.position).normalize();
    const candidates = this.lamps.filter(
      l => l.litAt < 0 && l.outAt < 0 && l.base === 0 && this.normalOf(l).dot(this.cameraDirection) > 0.25,
    );
    if (candidates.length > 0) {
      candidates[Math.floor(Math.random() * candidates.length)].litAt = seconds;
    }
    const [min, max] = LAMP_GAP_SECONDS;
    this.nextLampAt = seconds + min + Math.random() * (max - min);
  }

  private updateLamp(lamp: Lamp, seconds: number): void {
    let level = lamp.base;
    if (lamp.litAt >= 0) {
      const l = lightingLevel(seconds - lamp.litAt);
      if (l < 0) lamp.litAt = -1;
      else level = l;
    }
    if (lamp.outAt >= 0 && seconds >= lamp.outAt) {
      const l = outLevel(seconds - lamp.outAt);
      if (l < 0) {
        lamp.outAt = -1;
        lamp.base = 0;
        level = 0;
      } else {
        level = l;
      }
    }
    if (level !== lamp.shown) setLampLevel(lamp, level, this.haloesOn);
  }

  private normalOf(lamp: Lamp): THREE.Vector3 {
    return this.worldNormal.copy(lamp.localNormal).applyQuaternion(lamp.cubie.group.quaternion);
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

    // Each cubie is a group: its body plus the stickers (and halos) it carries, so they turn together.
    const byKey = new Map<string, Cubie>();
    for (const pos of CUBIE_POSITIONS) {
      const group = new THREE.Group();
      group.position.set(pos.x, pos.y, pos.z);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      group.add(body);
      this.pickable.push(body);
      this.root.add(group);
      const cubie: Cubie = { group, grid: new THREE.Vector3(pos.x, pos.y, pos.z) };
      byKey.set(cubieKey(pos), cubie);
      this.cubies.push(cubie);
    }

    const solved = FACELETS.map(f => f.face) as Facelets;
    const state = this.animate ? applyMoves(solved, parseAlgorithm(SCRAMBLE)) : solved;
    const startLevel = this.animate ? 1 : REDUCED_MOTION_LEVEL;

    for (const f of FACELETS) {
      const color = state[f.index] as Face;
      const cubie = byKey.get(cubieKey(f.cubie))!;
      const normal = new THREE.Vector3(f.normal.x, f.normal.y, f.normal.z);
      const quaternion = new THREE.Quaternion().setFromUnitVectors(FORWARD, normal);

      // Every sticker is its own lamp: its own lit material and its own additive halo.
      const neon = new THREE.Color(p.faces[color]);
      const stickerMat = new THREE.MeshPhysicalMaterial({
        color: neon.clone().multiplyScalar(DIM_COLOR),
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

      cubie.group.add(sticker, halo);
      const rgb = { r: 0, g: 0, b: 0 };
      neon.getRGB(rgb, THREE.SRGBColorSpace);
      const lamp: Lamp = {
        cubie, sticker, halo, localNormal: normal, rgb: [rgb.r, rgb.g, rgb.b], stickerMat, haloMat,
        base: startLevel, litAt: -1, outAt: -1, shown: -1,
      };
      setLampLevel(lamp, startLevel, true);
      this.lamps.push(lamp);
      this.pickable.push(sticker);
      this.lampOf.set(sticker, lamp);
    }
  }
}

/** Below this brightness a halo is invisible, so it is not drawn at all (most of them, most of the time). */
const HALO_MIN_LEVEL = 0.01;

function setLampLevel(lamp: Lamp, level: number, haloes: boolean): void {
  lamp.shown = level;
  lamp.stickerMat.emissiveIntensity = EMISSIVE_IDLE + (EMISSIVE_LIT - EMISSIVE_IDLE) * level;
  lamp.haloMat.opacity = HALO_LIT * level;
  lamp.halo.visible = haloes && level > HALO_MIN_LEVEL;
}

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

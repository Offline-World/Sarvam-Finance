import {
  DirectionalLight, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, WebGLRenderer, type Camera,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SUN_AT } from "./light";

/** The renderer, the loop, the size and the visibility that every station asset shares. */

interface Disposable {
  dispose(): void;
}

interface Scenery {
  /** The canvas changed shape: place the camera and anything that depends on it. */
  layout(aspect: number): void;
  /** Move on by this many seconds, which can be 0. Returns true while another frame is needed. */
  update(seconds: number): boolean;
}

interface Options {
  canvas: HTMLCanvasElement;
  /** The lens, in degrees. Not needed by a scene that brings its own `view`. */
  fov?: number;
  /** A camera of the scene's own, in place of the usual one. The scene then sets it up in `layout`. */
  view?: Camera;
  /** How strongly the room lights the materials. */
  room: number;
  /** Strength of the one direct light: warm, from the upper left, like the key light on the coins. */
  sun: number;
  shadows?: boolean;
}

export function createStage({ canvas, fov, view, room, sun: strength, shadows = false }: Options) {
  // Throws when the browser has no WebGL. The page catches it and shows its fallback.
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const generator = new PMREMGenerator(renderer);
  const interior = new RoomEnvironment();
  const surroundings = generator.fromScene(interior, 0.04);
  interior.dispose();
  generator.dispose();
  scene.environment = surroundings.texture;
  scene.environmentIntensity = room;
  const camera = new PerspectiveCamera(fov, 1, 0.5, 500);
  const sun = new DirectionalLight("#fff0d8", strength);
  sun.position.set(...SUN_AT);
  sun.castShadow = shadows;
  scene.add(sun, sun.target);

  const owned: Disposable[] = [surroundings];
  let scenery: Scenery | null = null;
  let frame = 0;
  let last = 0;
  let onScreen = true;
  let sized = false;

  const tick = (now: number) => {
    const seconds = Math.min(0.033, Math.max(0, now - last) / 1000);
    last = now;
    const more = scenery!.update(seconds);
    renderer.render(scene, view ?? camera);
    frame = onScreen && more ? requestAnimationFrame(tick) : 0;
  };
  /** Something changed. Draws again until the scenery says it has settled. */
  const wake = () => {
    if (!scenery || !sized || !onScreen || frame) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!scenery || !width || !height) return;
    sized = true;
    // Always 2: a small picture needs it on a plain screen, and a phone that has 3 is spared the work.
    renderer.setPixelRatio(2);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    scenery.layout(camera.aspect);
    camera.updateProjectionMatrix();
    scenery.update(0);
    renderer.render(scene, view ?? camera);
    wake();
  };
  const resized = new ResizeObserver(resize);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    if (onScreen) return wake();
    cancelAnimationFrame(frame);
    frame = 0;
  });

  // A phone can take the picture's memory away and give it back. Nothing else would draw it again.
  const restored = () => {
    if (scenery) renderer.render(scene, view ?? camera);
  };
  canvas.addEventListener("webglcontextrestored", restored);

  return {
    scene,
    camera,
    sun,
    renderer,
    /** Freed with the stage. */
    keep<T extends Disposable>(item: T): T {
      owned.push(item);
      return item;
    },
    start(with_: Scenery) {
      scenery = with_;
      resized.observe(canvas);
      seen.observe(canvas);
      resize();
    },
    wake,
    dispose() {
      scenery = null;
      cancelAnimationFrame(frame);
      resized.disconnect();
      seen.disconnect();
      canvas.removeEventListener("webglcontextrestored", restored);
      for (const item of owned) item.dispose();
      sun.dispose();
      renderer.dispose();
      // Each scene has a canvas of its own, thrown away with it. A browser allows only a few of these at once.
      renderer.forceContextLoss();
    },
  };
}

/** A scroll position that the picture follows with a little weight, less of it at a higher `pace`. With reduced motion it jumps. */
export function follower(still: boolean, from = 0, pace = 12) {
  let target = clamp(from);
  let shown = target;
  return {
    aim(value: number) {
      if (!Number.isFinite(value)) throw new Error(`Progress must be a number from 0 to 1, not ${value}`);
      target = clamp(value);
    },
    /** Be there at once. */
    jump() {
      shown = target;
    },
    step(seconds: number) {
      shown = still ? target : shown + (target - shown) * (1 - Math.exp(-pace * seconds));
      if (Math.abs(target - shown) < 0.0005) shown = target;
      return shown;
    },
    get settled() {
      return shown === target;
    },
  };
}

export const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** 0 before `from`, 1 after `to`, eased between. */
export const ramp = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

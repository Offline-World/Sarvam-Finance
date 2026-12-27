import {
  CanvasTexture, Color, CylinderGeometry, ConeGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  PlaneGeometry, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { joined } from "./shapes";
import { createStage } from "./stage";

/** Arm down and green: safe. Halfway and yellow: tight. Level and red: stop. The rest show what it is doing. */
export type Mood = "clear" | "caution" | "stop" | "listening" | "thinking" | "speaking";

export interface Signal {
  set(mood: Mood): void;
  /** Loudness from 0 to 1: the person's voice while it listens, its own while it speaks. */
  hear(level: number): void;
  dispose(): void;
}

/** How far the arm drops from level, and the lamp's colour. */
const POSES: Record<Mood, { drop: number; lamp: string }> = {
  clear: { drop: 0.95, lamp: "#12b85a" },
  caution: { drop: 0.48, lamp: "#ffb400" },
  stop: { drop: 0, lamp: "#f52a12" },
  listening: { drop: 0.2, lamp: "#fff3c4" },
  thinking: { drop: 0.35, lamp: "#ffc80a" },
  speaking: { drop: 0.35, lamp: "#fff3c4" },
};

const BLACK = "#232322";
const WHITE = "#f5f2e8";
const RED = "#d42a10";
const YELLOW = "#ffc80a";
const STEEL = "#b4b2aa";
/** The middle of the lens. The arm turns at the same height. */
const LAMP = { x: -0.74, y: 3.12 };

/** A round patch that fades to nothing at its rim: the post's shadow on the ground and the light round the lamp. */
function softDot(colour: string): CanvasTexture {
  const page = document.createElement("canvas");
  page.width = page.height = 128;
  const pen = page.getContext("2d");
  if (!pen) throw new Error("The signal's shadow could not be drawn");
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, `${colour}ff`);
  fade.addColorStop(0.45, `${colour}88`);
  fade.addColorStop(1, `${colour}00`);
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  return new CanvasTexture(page);
}

/** The app's character: a railway signal post that listens, thinks and points. Built from plain shapes, no model file. */
export function createSignal({ canvas, still }: { canvas: HTMLCanvasElement; still: boolean }): Signal {
  const stage = createStage({ canvas, fov: 24, room: 0.55, sun: 2.2, shadows: true });
  const { scene, camera, keep, sun } = stage;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.normalBias = 0.02;
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 6, bottom: -3 });
  sun.shadow.camera.updateProjectionMatrix();

  // It is shown about 100 pixels wide, so there are few parts and each is thick enough to be seen.
  const enamel = keep(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }));
  const add = (parent: Group | typeof scene, parts: [string, BufferGeometry][]) => {
    const mesh = new Mesh(keep(joined(parts)), enamel);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
  };
  const round = (top: number, bottom: number, from: number, to: number) =>
    new CylinderGeometry(top, bottom, to - from, 32).translate(0, (from + to) / 2, 0);

  // From the ground up: the base, the post in black and white with a band at each joint, and the cap.
  // The lamp's housing hangs on the other side of the post from the arm, with a lid and a hood over the lens.
  add(scene, [
    [BLACK, round(0.74, 0.82, 0, 0.18)],
    [BLACK, round(0.38, 0.5, 0.18, 0.42)],
    [BLACK, round(0.23, 0.26, 0.42, 1.5)],
    [WHITE, round(0.19, 0.22, 1.5, 4)],
    [BLACK, round(0.29, 0.29, 1.44, 1.6)],
    [BLACK, round(0.28, 0.28, 3.92, 4.08)],
    [YELLOW, new SphereGeometry(0.22, 24, 16).translate(0, 4.2, 0)],
    [RED, new ConeGeometry(0.2, 0.52, 24).translate(0, 4.6, 0)],
    [BLACK, new RoundedBoxGeometry(0.98, 1.1, 0.5, 3, 0.1).translate(LAMP.x, LAMP.y, 0)],
    [BLACK, new RoundedBoxGeometry(1.1, 0.13, 0.66, 2, 0.05).translate(LAMP.x, LAMP.y + 0.6, 0.04)],
    [BLACK, new CylinderGeometry(0.42, 0.42, 0.26, 32, 1, true, Math.PI / 2, Math.PI)
      .rotateX(Math.PI / 2).translate(LAMP.x, LAMP.y, 0.38)],
    [STEEL, new TorusGeometry(0.36, 0.045, 12, 40).translate(LAMP.x, LAMP.y, 0.26)],
  ]);

  const glass = keep(new MeshBasicMaterial({ toneMapped: false }));
  const lens = new Mesh(keep(new SphereGeometry(0.35, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)), glass);
  lens.rotation.x = Math.PI / 2;
  lens.scale.y = 0.4;
  lens.position.set(LAMP.x, LAMP.y, 0.25);
  scene.add(lens);

  const dot = keep(softDot("#ffffff"));
  const light = (width: number, z: number, opacity: number) => {
    const material = keep(new SpriteMaterial({ map: dot, transparent: true, opacity, depthWrite: false, toneMapped: false }));
    const sprite = new Sprite(material);
    sprite.position.set(LAMP.x, LAMP.y, z);
    sprite.scale.setScalar(width);
    scene.add(sprite);
    return material;
  };
  // On the wall behind the housing, on the housing round the lens, and the white-hot middle of the lens.
  const wall = light(1.9, -0.5, 1);
  const bloom = light(1.25, 0.5, 0.45);
  const core = light(0.56, 0.55, 1);

  const shade = keep(new MeshBasicMaterial({ map: keep(softDot("#111111")), transparent: true, opacity: 0.55, depthWrite: false }));
  const ground = new Mesh(keep(new PlaneGeometry(2.8, 1.8)), shade);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0.14, 0.005, 0);
  scene.add(ground);

  // The arm: a thick red blade with a white band, on a hub that turns in front of the post.
  const arm = new Group();
  arm.position.set(0, LAMP.y, 0.38);
  scene.add(arm);
  add(arm, [
    [RED, new RoundedBoxGeometry(2.05, 0.66, 0.16, 2, 0.05).translate(1.13, 0, 0)],
    [WHITE, new RoundedBoxGeometry(0.32, 0.67, 0.17, 2, 0.02).translate(1.62, 0, 0)],
    [BLACK, new CylinderGeometry(0.31, 0.31, 0.24, 32).rotateX(Math.PI / 2).translate(0, 0, 0.02)],
    [STEEL, new CylinderGeometry(0.12, 0.12, 0.1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.18)],
  ]);

  let mood: Mood = "clear";
  let level = 0;
  let drop = POSES.clear.drop;
  let speed = 0;
  let time = 0;
  const lamp = new Color(POSES.clear.lamp);
  const wanted = new Color();

  const layout = (aspect: number) => {
    // Everything from the glow at the left to the tip of the level arm, whatever the shape of the canvas.
    const tall = Math.max(5.3, 4.05 / aspect);
    const away = tall / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.position.set(0.32 + away * 0.09, 2.38 + away * 0.07, away);
    camera.lookAt(0.32, 2.38, 0);
  };
  const update = (seconds: number) => {
    const pose = POSES[mood];
    const live = !still && (mood === "listening" || mood === "thinking" || mood === "speaking");
    if (still) {
      drop = pose.drop;
      lamp.set(pose.lamp);
    } else {
      time += seconds;
      const wave = mood === "thinking" ? Math.sin(time / 0.32) * 0.18 : mood === "speaking" ? level * 0.34 : 0;
      // A heavy arm on a wire: it overshoots a little and settles.
      speed += ((pose.drop + wave - drop) * 90 - speed * 9) * seconds;
      drop += speed * seconds;
      lamp.lerp(wanted.set(pose.lamp), 1 - Math.exp(-8 * seconds));
    }
    wanted.set(pose.lamp);
    if (Math.abs(lamp.r - wanted.r) + Math.abs(lamp.g - wanted.g) + Math.abs(lamp.b - wanted.b) < 0.005) lamp.copy(wanted);
    arm.rotation.z = -drop;
    for (const material of [glass, wall, bloom]) material.color.copy(lamp);
    const bright = live ? 0.55 + level * 0.45 : 1;
    wall.opacity = bright;
    bloom.opacity = 0.45 * bright;
    core.opacity = bright;
    const settled = Math.abs(speed) < 0.002 && Math.abs(pose.drop - drop) < 0.002 && lamp.equals(wanted);
    return !still && (live || !settled);
  };

  stage.start({ layout, update });
  return {
    set(to) {
      mood = to;
      level = 0;
      stage.wake();
    },
    hear(loudness) {
      level = Math.min(1, Math.max(0, loudness));
    },
    dispose: stage.dispose,
  };
}

import {
  CanvasTexture, Color, CylinderGeometry, DirectionalLight, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, Plane, PlaneGeometry, PMREMGenerator, Raycaster,
  Scene, ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { ISODate } from "@/lib/money/dates";
import { COIN_RUPEES } from "./year";

/** How tall one coin is. A stack is as tall as the money above the minimum that day. */
const COIN = 0.085;
const ROW = 1.42;
/** How fast the change travels through the year. */
const DAY_MS = 5;
const DROP_MS = 620;
/** Time to see the year as it is, before the phone lands on it. */
const PAUSE_MS = 900;
const HOVER = 0.45;
/** The view is from the corner where today is, so paydays rise along the back. */
const TURN = 0.72;
const RISE = 0.52;
/** The width of the year seen from there. */
const SPAN = 37;
const SPAN_TALL = 24;
/** Keeps the date beside the phone from running off the side. */
const TAG_ROOM = 92;
/** Pixels a month name needs, so the last one isn't cut off on a phone. */
const MONTH_ROOM = 40;
const PHONE = { width: 3, height: 6, depth: 0.36 };

export interface YearScene {
  /** Move the purchase to a day, then let the change travel through the days after it. */
  show(gaps: number[], day: number, how: "drop" | "move" | "still"): void;
  /** The year before anything is bought. */
  begin(gaps: number[]): void;
  setPrice(text: string): void;
  dispose(): void;
}

interface Options {
  canvas: HTMLCanvasElement;
  /** One label per month row, and one that follows the phone. They are ordinary text over the picture. */
  months: { day: number; element: HTMLElement }[];
  tag: HTMLElement;
  dates: ISODate[];
  still: boolean;
  onPick(day: number): void;
}

/** Each row is a month and each step along it a day, so every payday makes a ridge. */
function places(dates: ISODate[]): Vector3[] {
  const [firstYear, firstMonth] = dates[0].split("-").map(Number);
  return dates.map((date) => {
    const [year, month, day] = date.split("-").map(Number);
    const row = (year - firstYear) * 12 + month - firstMonth;
    return new Vector3(day - 16, 0, -row * ROW);
  });
}

export function createYearScene({ canvas, months, tag, dates, still, onPick }: Options): YearScene {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const room = new PMREMGenerator(renderer);
  const surroundings = room.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = surroundings.texture;
  scene.environmentIntensity = 0.55;
  const camera = new PerspectiveCamera(20, 1, 1, 200);
  const sun = new DirectionalLight("#ffffff", 2.6);
  sun.position.set(-16, 26, 14);
  sun.target.position.set(0, 0, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // The stacks. A dark line at every coin's edge is drawn by the shader, so one shape can be any number of coins.
  const spots = places(dates);
  const coin = new CylinderGeometry(0.41, 0.41, 1, 28).translate(0, 0.5, 0);
  const metal = new MeshStandardMaterial({ metalness: 0.28, roughness: 0.38 });
  metal.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vRise;\nvarying float vSide;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRise = position.y * length(instanceMatrix[1].xyz);\nvSide = 1.0 - abs(normal.y);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vRise;\nvarying float vSide;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float at = vRise / ${COIN.toFixed(4)};
        float soft = clamp(fwidth(at), 0.0, 1.0);
        float edge = 1.0 - smoothstep(0.12, 0.12 + max(0.12, soft), min(fract(at), 1.0 - fract(at)));
        diffuseColor.rgb *= 1.0 - 0.42 * edge * vSide * (1.0 - 0.7 * soft);`,
      );
  };
  const stacks = new InstancedMesh(coin, metal, dates.length);
  stacks.instanceMatrix.setUsage(DynamicDrawUsage);
  stacks.castShadow = stacks.receiveShadow = true;
  stacks.frustumCulled = false;
  scene.add(stacks);

  // The floor is the person's minimum. Days below it hang underneath, seen through it.
  const floorShape = new PlaneGeometry(33, spots.at(-1)!.z * -1 + 3.4).rotateX(-Math.PI / 2);
  const floorMaterial = new MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false });
  const shade = new ShadowMaterial({ opacity: 0.2, depthWrite: false });
  const floor = new Mesh(floorShape, floorMaterial);
  const shadow = new Mesh(floorShape, shade);
  floor.position.set(0, 0.005, spots.at(-1)!.z / 2);
  shadow.position.copy(floor.position).setY(0.012);
  shadow.receiveShadow = true;
  scene.add(floor, shadow);

  // The phone, with the price on its screen.
  const phone = new Group();
  const caseShape = new RoundedBoxGeometry(PHONE.width, PHONE.height, PHONE.depth, 5, 0.17);
  const caseMaterial = new MeshStandardMaterial({ color: "#1b1d22", metalness: 0.75, roughness: 0.28 });
  const body = new Mesh(caseShape, caseMaterial);
  body.castShadow = true;
  const face = document.createElement("canvas");
  [face.width, face.height] = [560, 1160];
  const faceTexture = new CanvasTexture(face);
  faceTexture.colorSpace = SRGBColorSpace;
  faceTexture.anisotropy = 8;
  const screenShape = new PlaneGeometry(PHONE.width - 0.2, PHONE.height - 0.2);
  const screenMaterial = new MeshBasicMaterial({ map: faceTexture, transparent: true });
  const screen = new Mesh(screenShape, screenMaterial);
  screen.position.z = PHONE.depth / 2 + 0.004;
  phone.add(body, screen);
  scene.add(phone);

  const colours = { good: new Color(), bad: new Color() };
  let price = "";
  const readTheme = () => {
    const css = getComputedStyle(canvas);
    const token = (name: string) => css.getPropertyValue(name).trim();
    const dark = css.colorScheme.includes("dark");
    colours.good.set(token("--graph"));
    colours.bad.set(token("--unsafe-stack"));
    floorMaterial.color.set(token("--floor"));
    floorMaterial.opacity = dark ? 0.5 : 0.42;
    shade.opacity = dark ? 0.45 : 0.18;
    drawFace(face, price, { ground: token("--phone"), ink: token("--on-phone") });
    faceTexture.needsUpdate = true;
  };

  // Where every stack is, where it is going, and when it may start.
  const height = new Float32Array(dates.length);
  const speed = new Float32Array(dates.length);
  const goal = new Float32Array(dates.length);
  const startAt = new Float64Array(dates.length);
  const phoneAt = new Vector3();
  const phoneTo = new Vector3();
  let chosen = 0;
  let droppedAt: number | null = null;
  const matrix = new Matrix4();
  const colour = new Color();

  const standAt = (day: number) => spots[day].clone().setY(Math.max(0, goal[day]) + HOVER + PHONE.height / 2);
  const draw = (i: number) => {
    const tall = height[i];
    matrix.makeScale(1, Math.max(0.02, Math.abs(tall)), 1).setPosition(spots[i].x, Math.min(0, tall), spots[i].z);
    stacks.setMatrixAt(i, matrix);
    // Turns at the floor, over about two coins.
    colour.copy(colours.bad).lerp(colours.good, Math.min(1, Math.max(0, tall / (2 * COIN) + 0.5)));
    stacks.setColorAt(i, colour);
  };

  /** Pointer position over the picture, from -1 to 1. The view leans very slightly towards it. */
  const lean = new Vector2();
  const leaning = new Vector2();
  const view = { from: new Vector3(), at: new Vector3() };
  let size = { width: 0, height: 0 };
  const resize = () => {
    const { clientWidth: width, clientHeight: tall } = canvas;
    if (!width || !tall) return;
    size = { width, height: tall };
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, tall, false);
    camera.aspect = width / tall;
    // Beside the words when there is room, below them when there isn't.
    const wide = width >= 900;
    const share = wide ? 0.58 : 0.92;
    const lens = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const far = Math.max(SPAN / share / (lens * camera.aspect), SPAN_TALL / (wide ? 0.68 : 0.8) / lens);
    view.at.set(-0.5, 1.6, spots.at(-1)!.z / 2);
    view.from.set(Math.sin(TURN) * Math.cos(RISE), Math.sin(RISE), Math.cos(TURN) * Math.cos(RISE)).multiplyScalar(far).add(view.at);
    if (wide) camera.setViewOffset(width, tall, -0.185 * width, -0.105 * tall, width, tall);
    else camera.setViewOffset(width, tall, 0, -0.06 * tall, width, tall);
    camera.updateProjectionMatrix();
    wake();
  };

  const point = new Vector3();
  const label = (element: HTMLElement, x: number, y: number, z: number, room = 0) => {
    point.set(x, y, z).project(camera);
    const left = Math.min(size.width - room, Math.max(room, ((point.x + 1) / 2) * size.width));
    element.style.transform = `translate(${left}px, ${((1 - point.y) / 2) * size.height}px)`;
  };

  let frame = 0;
  let last = 0;
  let onScreen = true;
  const wake = () => {
    if (!frame && onScreen) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
  };
  const tick = (now: number) => {
    frame = 0;
    const seconds = Math.min(0.033, (now - last) / 1000);
    last = now;
    let moving = false;
    for (let i = 0; i < dates.length; i++) {
      const away = goal[i] - height[i];
      if (Math.abs(away) < 0.002 && Math.abs(speed[i]) < 0.01) {
        height[i] = goal[i];
        speed[i] = 0;
        continue;
      }
      moving = true;
      if (now < startAt[i]) continue;
      speed[i] += (away * 95 - speed[i] * 13) * seconds;
      height[i] += speed[i] * seconds;
      draw(i);
    }
    stacks.instanceMatrix.needsUpdate = true;
    if (stacks.instanceColor) stacks.instanceColor.needsUpdate = true;

    if (droppedAt !== null) {
      const fallen = Math.min(1, Math.max(0, (now - droppedAt) / DROP_MS));
      phoneAt.copy(phoneTo).setY(phoneTo.y + 22 * (1 - fallen * fallen));
      if (fallen === 1) droppedAt = null;
      moving = true;
    } else if (phoneAt.distanceTo(phoneTo) > 0.01) {
      phoneAt.lerp(phoneTo, 1 - Math.exp(-7 * seconds));
      moving = true;
    }
    phone.position.copy(phoneAt);
    // Leans into the way it is travelling, and always half faces the reader.
    phone.rotation.set(-0.08, TURN - 0.22, Math.max(-0.35, Math.min(0.35, (phoneAt.x - phoneTo.x) * 0.05)));

    if (leaning.distanceTo(lean) > 0.002) {
      leaning.lerp(lean, 1 - Math.exp(-4 * seconds));
      moving = true;
    }
    camera.position.set(view.from.x + leaning.x * 2.4, view.from.y - leaning.y * 1.6, view.from.z - leaning.x * 2.1);
    camera.lookAt(view.at);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);
    for (const { day, element } of months) label(element, 16.6, 0, spots[day].z, MONTH_ROOM);
    label(tag, phoneAt.x, phoneAt.y + PHONE.height / 2 + 0.5, phoneAt.z, TAG_ROOM);
    if (moving) wake();
  };

  // Dragging the phone, or pressing any day.
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const aim = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    const at = new Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    ray.setFromCamera(at, camera);
    return at;
  };
  const overPhone = () => ray.intersectObject(body).length > 0;
  let grabbed: Vector3 | null = null;
  const dayUnder = (): number | null => {
    const hit = ray.ray.intersectPlane(ground, new Vector3());
    if (!hit) return null;
    if (grabbed) hit.add(grabbed);
    // The nearest day in any month, so a month that has only just begun or is nearly over doesn't hold the phone.
    return spots.reduce((best, spot, i) => (spot.distanceToSquared(hit) < spots[best].distanceToSquared(hit) ? i : best), 0);
  };
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    aim(event);
    if (!overPhone()) return;
    const hit = ray.ray.intersectPlane(ground, new Vector3());
    grabbed = hit ? spots[chosen].clone().sub(hit) : new Vector3();
    canvas.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const move = (event: PointerEvent) => {
    const at = aim(event);
    if (!still && event.pointerType === "mouse") {
      lean.copy(at);
      wake();
    }
    if (grabbed) {
      const day = dayUnder();
      if (day !== null && day !== chosen) onPick(day);
    }
    canvas.style.cursor = grabbed ? "grabbing" : overPhone() ? "grab" : "";
  };
  const up = () => {
    grabbed = null;
  };
  const press = (event: MouseEvent) => {
    aim(event as PointerEvent);
    if (overPhone()) return;
    const hit = ray.ray.intersectPlane(ground, new Vector3());
    const day = hit && Math.abs(hit.x) < 17 && hit.z < 1 && hit.z > spots.at(-1)!.z - 1 ? dayUnder() : null;
    if (day !== null) onPick(day);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("click", press);

  const repaint = () => {
    readTheme();
    for (let i = 0; i < dates.length; i++) draw(i);
    wake();
  };
  const themes = new MutationObserver(repaint);
  themes.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    wake();
  });
  seen.observe(canvas);
  repaint();
  resize();

  return {
    begin(gaps) {
      gaps.forEach((gap, i) => {
        height[i] = goal[i] = (gap / COIN_RUPEES) * COIN;
        draw(i);
      });
      phoneTo.copy(phoneAt.set(0, 60, 0));
      wake();
    },
    show(gaps, day, how) {
      const from = Math.min(chosen, day);
      const now = performance.now();
      const wait = how === "drop" ? PAUSE_MS + DROP_MS : 0;
      gaps.forEach((gap, i) => {
        goal[i] = (gap / COIN_RUPEES) * COIN;
        if (how === "still") height[i] = goal[i];
        startAt[i] = now + wait + Math.max(0, i - from) * (how === "drop" ? DAY_MS : DAY_MS / 3);
      });
      chosen = day;
      phoneTo.copy(standAt(day));
      if (how === "drop") droppedAt = now + PAUSE_MS;
      if (how === "still") {
        phoneAt.copy(phoneTo);
        for (let i = 0; i < dates.length; i++) draw(i);
      }
      wake();
    },
    setPrice(text) {
      price = text;
      readTheme();
      wake();
    },
    dispose() {
      cancelAnimationFrame(frame);
      onScreen = false;
      themes.disconnect();
      sizes.disconnect();
      seen.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("click", press);
      for (const item of [coin, metal, floorShape, floorMaterial, shade, caseShape, caseMaterial, screenShape, screenMaterial, faceTexture, surroundings, room, stacks])
        item.dispose();
      renderer.dispose();
    },
  };
}

function drawFace(face: HTMLCanvasElement, price: string, { ground, ink }: { ground: string; ink: string }) {
  const pen = face.getContext("2d");
  if (!pen) return;
  const { width, height } = face;
  pen.clearRect(0, 0, width, height);
  pen.fillStyle = ground;
  pen.beginPath();
  pen.roundRect(0, 0, width, height, 62);
  pen.fill();
  pen.fillStyle = ink;
  pen.beginPath();
  pen.roundRect(width / 2 - 70, 34, 140, 34, 17);
  pen.fill();
  pen.textAlign = "center";
  pen.font = `600 132px ${getComputedStyle(document.body).fontFamily}`;
  pen.fillText(price, width / 2, height / 2 + 44, width - 50);
}

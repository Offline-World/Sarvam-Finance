import {
  AmbientLight, Color, CylinderGeometry, DirectionalLight, InstancedBufferAttribute, InstancedMesh, Matrix4,
  MeshLambertMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector2, Vector3, WebGLRenderer,
} from "three";
import { SUN_AT } from "./assets/light";
import { joined } from "./assets/shapes";
import { EDGE, layOut, TALL, type Flap } from "./flap-layout";
import { createSheet, flapPaint } from "./flap-sheet";

export type Tone = "plain" | "in" | "tight" | "held";

export interface BoardRow {
  date: string;
  name: string;
  amount: string;
  status: string;
  tone: Tone;
}

export interface FlapBoard {
  /** Turn to these rows. `spin` turns every flap, for the opening. Otherwise only what changed moves. */
  show(rows: BoardRow[], spin?: boolean): void;
  dispose(): void;
}

interface Options {
  canvas: HTMLCanvasElement;
  rowCount: number;
  /** The family name as the browser knows it, already loaded for the words that will be shown. */
  fontFamily: string;
  /** One plate for each word instead of one flap for each letter. Indian scripts can't be cut into letters. */
  plates: boolean;
  /** For people who asked for less motion: the rows change at once. */
  still: boolean;
  /** How many flaps landed in this frame, for the sound. */
  onFlaps?: (count: number) => void;
}

const TURN_MS = 58;
const LAST_TURN_MS = 130;
/** The order of the letters on the reel. A flap passes the ones just before its own, as a real board does. */
const REEL = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:+-,?";
/** The direct light's strength. The rest comes from all round, so a flap at rest shows its colours exactly. */
const SUN = 2.6;

/** Half a flap, hinged on its middle line, showing that half of its picture. */
function halfFlap(upper: boolean): PlaneGeometry {
  const half = new PlaneGeometry(1, TALL / 2);
  half.translate(0, upper ? TALL / 4 : -TALL / 4, 0);
  const uv = half.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) / 2 + (upper ? 0.5 : 0));
  return half;
}

export function createFlapBoard({ canvas, rowCount, fontFamily, plates, still, onFlaps }: Options): FlapBoard {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  // A long lens, so the flaps at the ends of the board stand as straight as those in the middle.
  const camera = new PerspectiveCamera(8, 1, 10, 1000);
  const towards = new Vector3(...SUN_AT).normalize();
  const sun = new DirectionalLight("#fff", SUN);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target, new AmbientLight("#fff", Math.PI - SUN * towards.z));

  const css = getComputedStyle(canvas);
  const colour = (name: string) => new Color(css.getPropertyValue(name).trim());
  const tones: Record<Tone, Color> = {
    plain: colour("--flap-plain"), in: colour("--flap-in"), tight: colour("--flap-tight"), held: colour("--flap-held"),
  };

  const sheet = createSheet(fontFamily, plates);
  const paint = flapPaint(sheet.texture);
  const iron = new MeshLambertMaterial({ vertexColors: true });

  let flaps: Flap[] = [];
  let upper: InstancedMesh | null = null;
  let lower: InstancedMesh | null = null;
  /** The panel behind the canvas is the casing, so the only other thing drawn is a screw in each corner. */
  let screws: InstancedMesh | null = null;
  let rows: BoardRow[] = [];
  let area = { width: 1, height: 1 };
  let narrow: boolean | null = null;

  const clear = () => {
    for (const mesh of [upper, lower, screws]) {
      if (!mesh) continue;
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
  };

  const fasten = () => {
    const screw = joined([
      ["#4b4a46", new CylinderGeometry(0.2, 0.25, 0.12, 24).rotateX(Math.PI / 2)],
      ["#0d0d0d", new PlaneGeometry(0.3, 0.07).translate(0, 0, 0.065)],
    ]);
    const made = new InstancedMesh(screw, iron, 4);
    const spot = new Matrix4();
    for (let i = 0; i < 4; i++)
      made.setMatrixAt(i, spot.makeRotationZ(0.5 + i * 1.1).setPosition(
        (i % 2 ? 1 : -1) * (area.width - EDGE) / 2, (i < 2 ? 1 : -1) * (area.height - EDGE) / 2, 0));
    made.frustumCulled = false;
    return made;
  };

  /** Lay the flaps out again. Only happens at the start and when the picture changes between wide and narrow. */
  const build = (toNarrow: boolean) => {
    clear();
    ({ flaps, area } = layOut(toNarrow, rowCount, plates));
    // Each half holds two sets: the ones fixed to the board, then the ones on the turning leaf.
    const make = (isUpper: boolean) => {
      const geometry = halfFlap(isUpper);
      geometry.setAttribute("slot", new InstancedBufferAttribute(new Float32Array(flaps.length * 2 * 4), 4));
      const mesh = new InstancedMesh(geometry, paint, flaps.length * 2);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      return mesh;
    };
    upper = make(true);
    lower = make(false);
    screws = fasten();
    scene.add(upper, lower, screws);
    sun.position.copy(towards).multiplyScalar(area.width);
    Object.assign(sun.shadow.camera, {
      left: -area.width / 2, right: area.width / 2, top: area.height, bottom: -area.height, near: 1, far: area.width * 2,
    });
    sun.shadow.camera.updateProjectionMatrix();
    flaps.forEach((_, i) => draw(i, 1));
  };

  const matrix = new Matrix4();
  const at = new Vector3();
  const size = new Vector3();
  const turned = new Quaternion();
  const axis = new Vector3(1, 0, 0);
  const place = (mesh: InstancedMesh, index: number, flap: Flap, text: string, angle: number, depth: number) => {
    turned.setFromAxisAngle(axis, angle);
    mesh.setMatrixAt(index, matrix.compose(at.set(flap.x, flap.y, depth), turned, size.set(flap.width, 1, 1)));
    mesh.setColorAt(index, tones[rows[flap.row]?.tone ?? "plain"]);
    (mesh.geometry.attributes.slot as InstancedBufferAttribute).setXYZW(index, ...sheet.find(text, flap.letters));
  };
  /** `turn` runs from 0, the old letter, to 1, the new one. The leaf falls forwards and picks up speed. */
  const draw = (i: number, turn: number) => {
    if (!upper || !lower) return;
    const flap = flaps[i];
    const angle = turn * turn * Math.PI;
    place(upper, i, flap, flap.next, 0, 0);
    place(lower, i, flap, flap.now, 0, 0);
    place(upper, flaps.length + i, flap, flap.now, angle, 0.012);
    place(lower, flaps.length + i, flap, flap.next, angle - Math.PI, 0.012);
  };

  const textFor = (flap: Flap) => {
    const text = rows[flap.row]?.[flap.field] ?? "";
    return flap.letter === null ? text : (text.toUpperCase()[flap.letter] ?? " ");
  };
  const reel = (to: string, turns: number) => {
    const end = REEL.indexOf(to);
    if (end < 0) return [to];
    return Array.from({ length: turns }, (_, k) => REEL[(end - turns + 1 + k + REEL.length * 2) % REEL.length]);
  };

  const lean = new Vector2();
  const leaning = new Vector2();
  let far = 60;
  const render = () => {
    camera.position.set(leaning.x * far * 0.03, leaning.y * far * 0.03, far);
    camera.lookAt(0, 0, 0);
    for (const mesh of [upper, lower]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.attributes.slot.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    renderer.render(scene, camera);
  };

  let frame = 0;
  let last = 0;
  let onScreen = true;
  const tick = (now: number) => {
    const seconds = Math.min(0.05, Math.max(0, now - last) / 1000);
    last = now;
    let landed = 0;
    let busy = false;
    flaps.forEach((flap, i) => {
      if (flap.queue.length === 0) return;
      busy = true;
      if (now < flap.began) return;
      // A slow frame can cover several turns, so the board keeps to time on any phone.
      for (let turn = flap.queue.length === 1 ? LAST_TURN_MS : TURN_MS; flap.queue.length > 0 && now - flap.began >= turn; ) {
        flap.now = flap.queue.shift()!;
        flap.next = flap.queue[0] ?? flap.now;
        flap.began += turn;
        landed++;
        turn = flap.queue.length === 1 ? LAST_TURN_MS : TURN_MS;
      }
      const turn = flap.queue.length === 1 ? LAST_TURN_MS : TURN_MS;
      draw(i, flap.queue.length === 0 ? 1 : (now - flap.began) / turn);
    });
    if (landed > 0) onFlaps?.(landed);
    leaning.lerp(lean, 1 - Math.exp(-5 * seconds));
    render();
    // Nothing is drawn while nothing moves, so an open page doesn't use the battery.
    const settling = leaning.distanceTo(lean) > 0.002;
    frame = onScreen && (busy || settling) ? requestAnimationFrame(tick) : 0;
  };
  const wake = () => {
    if (frame || !onScreen) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const show = (to: BoardRow[], spin = false) => {
    rows = to;
    const start = performance.now();
    flaps.forEach((flap, i) => {
      const wanted = textFor(flap);
      if (still) {
        flap.now = flap.next = wanted;
        flap.queue = [];
        return draw(i, 1);
      }
      const final = flap.queue.at(-1) ?? flap.now;
      if (!spin && wanted === final) return draw(i, 1);
      flap.queue = flap.letter === null ? [wanted] : reel(wanted, spin ? 9 : 4);
      flap.next = flap.queue[0];
      flap.began = start + flap.row * (spin ? 420 : 120) + (flap.x + area.width / 2) * (spin ? 16 : 9);
    });
    if (still) render();
    wake();
  };

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const wasNarrow = narrow;
    // The page's own styles choose the shape, so the board follows the shape and not a width of its own.
    narrow = width < height * 2.4;
    if (narrow !== wasNarrow) {
      build(narrow);
      if (rows.length > 0) {
        flaps.forEach((flap, i) => {
          flap.now = flap.next = textFor(flap);
          draw(i, 1);
        });
      }
    }
    // Always 2: sharper letters on a plain screen, and no more than that on a phone that has 3.
    renderer.setPixelRatio(2);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    const lens = 2 * Math.tan((camera.fov * Math.PI) / 360);
    far = Math.max(area.width / (lens * camera.aspect), area.height / lens) ;
    camera.updateProjectionMatrix();
    render();
  };

  const move = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const box = canvas.getBoundingClientRect();
    lean.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
    wake();
  };
  const leave = () => {
    lean.set(0, 0);
    wake();
  };
  if (!still) {
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerleave", leave);
  }
  const resized = new ResizeObserver(resize);
  resized.observe(canvas);
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    wake();
  });
  seen.observe(canvas);
  // A phone can take the picture's memory away and give it back. Nothing else would draw it again.
  canvas.addEventListener("webglcontextrestored", render);
  resize();

  return {
    show,
    dispose() {
      cancelAnimationFrame(frame);
      onScreen = false;
      resized.disconnect();
      seen.disconnect();
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerleave", leave);
      canvas.removeEventListener("webglcontextrestored", render);
      clear();
      for (const item of [paint, iron, sheet.texture, sun]) item.dispose();
      // The next board uses this canvas too, and must not inherit its settings.
      renderer.resetState();
      renderer.dispose();
    },
  };
}

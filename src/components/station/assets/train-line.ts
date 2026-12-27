import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, type Material, type Scene,
} from "three";
import { WIRE } from "./train-cars";
import { BLACK, block, box, YELLOW, type Finish, type Part } from "./train-shapes";
import { joined } from "./shapes";

/** The place the train runs through: ballast, sleepers and rails, a platform behind, masts, a wire, and a sign at one day. */

interface Disposable {
  dispose(): void;
}
type Keep = <T extends Disposable>(item: T) => T;

/** Long enough for the widest screen. */
const LONG = 100;
const DECK = 0.27;
const BRINK = -0.98;
const BACK = -2.7;
/** How far behind the rails the masts and the sign stand. */
const MAST_Z = -1.62;
const SIGN_Z = -1.5;
/** How far each post of the sign is from its middle. */
const POST = 0.28;

/** The same numbers every time, so the stones never change between two visits. */
function chance(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function page(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("A picture for the train's line could not be drawn");
  return { canvas, pen };
}

/** Broken stone, a tile that repeats in both directions. */
function stones() {
  const { canvas, pen } = page(256, 256);
  const roll = chance(7);
  pen.fillStyle = "#8d887e";
  pen.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    const [x, y, size, turn] = [roll() * 256, roll() * 256, 3 + roll() * 3.5, roll() * 6];
    const tone = 124 + Math.round(roll() * 40);
    pen.fillStyle = `rgb(${tone},${tone - 5},${tone - 14})`;
    // Drawn again past each edge, so the seams don't show.
    for (const dx of [-256, 0, 256])
      for (const dy of [-256, 0, 256]) {
        pen.beginPath();
        for (let k = 0; k < 5; k++)
          pen.lineTo(x + dx + Math.cos(turn + k * 1.26) * size, y + dy + Math.sin(turn + k * 1.26) * size * 0.8);
        pen.fill();
      }
  }
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** A bed that runs the whole length, from a side view of heights given as [z, y]. */
function bed(profile: [z: number, y: number][]) {
  const places: number[] = [];
  const uvs: number[] = [];
  let run = 0;
  for (let i = 1; i < profile.length; i++) {
    const [[z0, y0], [z1, y1]] = [profile[i - 1], profile[i]];
    const next = run + Math.hypot(z1 - z0, y1 - y0);
    const [a, b] = [-LONG / 2, LONG / 2];
    places.push(a, y0, z0, a, y1, z1, b, y1, z1, a, y0, z0, b, y1, z1, b, y0, z0);
    const [u, v0, v1] = [LONG / 3, run / 3, next / 3];
    uvs.push(0, v0, 0, v1, u, v1, 0, v0, u, v1, u, v0);
    run = next;
  }
  const shape = new BufferGeometry();
  shape.setAttribute("position", new Float32BufferAttribute(places, 3));
  shape.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  shape.computeVertexNormals();
  return shape;
}

/** Paving in slabs of slightly different grey, an edge stone, the yellow line to stand behind, and the wall down to the track. */
function platform(): Part[] {
  const parts: Part[] = [];
  const roll = chance(23);
  const tone = (from: number, spread: number) => `#${new Color().setHSL(0.125, 0.06, from + roll() * spread).getHexString()}`;
  const slab = 2;
  for (let x = -LONG / 2; x < LONG / 2; x += slab) {
    const middle = x + slab / 2;
    for (const [near, far] of [[BRINK - 0.42, -2.0], [-2.0, BACK]])
      parts.push([tone(0.6, 0.025), box([middle, DECK - 0.05, (near + far) / 2], slab - 0.02, 0.1, near - far - 0.02)]);
    parts.push([tone(0.66, 0.02), box([middle, DECK - 0.04, BRINK - 0.1], slab - 0.03, 0.1, 0.24)]);
    parts.push([tone(0.46, 0.02), box([middle, 0.02, BRINK - 0.08], slab - 0.02, 0.42, 0.1)]);
  }
  parts.push(["#75736c", box([0, DECK - 0.12, (BRINK + BACK) / 2 - 0.1], LONG, 0.1, BRINK - BACK - 0.2)]);
  parts.push(["#f2bd0c", box([0, DECK - 0.035, BRINK - 0.32], LONG, 0.09, 0.16)]);
  return parts;
}

/** The page's own colour, thicker towards the back of the platform, so that it has no far edge: the page goes on from it. */
function haze(colour: string) {
  const near = BRINK - 0.42;
  const far = BACK - 0.05;
  const shape = new PlaneGeometry(LONG, near - far).rotateX(-Math.PI / 2).translate(0, DECK + 0.02, (near + far) / 2);
  // The first two corners of a plane are its far ones.
  shape.setAttribute("color", new Float32BufferAttribute([1, 1, 0, 0].flatMap((alpha) => [1, 1, 1, alpha]), 4));
  return [shape, new MeshBasicMaterial({ color: colour, toneMapped: false, vertexColors: true, transparent: true, depthWrite: false })] as const;
}

/** A soft patch of shade, darkest in the middle. */
function shade() {
  const { canvas, pen } = page(64, 64);
  const picture = pen.createImageData(64, 64);
  const fade = (i: number) => {
    const t = Math.min(1, Math.min(i + 0.5, 63.5 - i) / 18);
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < 4096; i++) picture.data[i * 4 + 3] = 255 * fade(i % 64) * fade(i >> 6);
  pen.putImageData(picture, 0, 0);
  return new CanvasTexture(canvas);
}

/** The board of the sign, with the day of the month on it. */
function signFace(day: number, font: string) {
  const { canvas, pen } = page(128, 128);
  pen.fillStyle = YELLOW;
  pen.fillRect(0, 0, 128, 128);
  pen.fillStyle = "#161616";
  pen.font = `700 118px ${font}`;
  pen.textAlign = "center";
  const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = pen.measureText(String(day));
  pen.fillText(String(day), 64, 64 + (up - down) / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

interface Options {
  scene: Scene;
  keep: Keep;
  finish: Record<Finish, MeshStandardMaterial>;
  /** The colour of the page behind the picture. */
  page: string;
  /** The day of the month on the sign. */
  day: number;
  font: string;
}

export function layLine({ scene, keep, finish, page, day, font }: Options) {
  const add = <T extends Mesh>(mesh: T) => {
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const mesh = (shape: BufferGeometry, material: Material) => add(new Mesh(keep(shape), material));
  const spot = new Matrix4();

  const stone = keep(new MeshStandardMaterial({ toneMapped: false, map: keep(stones()), roughness: 1 }));
  mesh(bed([[BRINK, -0.08], [0.95, -0.08], [1.5, -0.3], [3.2, -0.34]]), stone);
  mesh(joined(platform()), finish.dull);

  // Sleepers of old timber, no two quite the same.
  const timber = keep(new InstancedMesh(keep(new BoxGeometry(0.24, 0.12, 1.64)), keep(new MeshStandardMaterial({ toneMapped: false, roughness: 0.9 })), 170));
  const roll = chance(41);
  for (let i = 0; i < timber.count; i++) {
    timber.setMatrixAt(i, spot.makeTranslation((i - timber.count / 2) * 0.59, -0.1, (roll() - 0.5) * 0.06));
    timber.setColorAt(i, new Color().setHSL(0.075, 0.2, 0.25 + roll() * 0.07));
  }
  add(timber);
  mesh(joined([-0.44, 0.44].flatMap((z): Part[] => [
    ["#dfe2e4", block([0, -0.02, z], LONG, 0.04, 0.09, 0.015)],
    ["#6b5d52", box([0, -0.05, z], LONG, 0.05, 0.05)],
  ])), finish.steel);

  // Masts of pale grey, so they stay behind the train, each with an arm that holds the wire.
  const grey = "#b3b3ab";
  const reach = joined([
    [grey, box([0, (WIRE + 0.12 + DECK) / 2, MAST_Z], 0.075, WIRE + 0.12 - DECK, 0.075)],
    [grey, block([0, DECK + 0.05, MAST_Z], 0.24, 0.1, 0.24, 0.02)],
    [grey, box([0, WIRE + 0.06, MAST_Z / 2 - 0.02], 0.04, 0.04, -MAST_Z)],
    ["#7c3a22", box([0, WIRE + 0.06, MAST_Z + 0.24], 0.09, 0.09, 0.2)],
  ]);
  const masts = add(keep(new InstancedMesh(keep(reach), finish.paint, 12)));
  mesh(joined([["#6b6c68", new CylinderGeometry(0.016, 0.016, LONG, 6).rotateZ(Math.PI / 2).translate(0, WIRE, 0)]]), finish.paint);

  const sign = mesh(joined([
    ...[-POST, POST].map((x): Part => [BLACK, box([x, 0.7, SIGN_Z - 0.04], 0.07, 0.95, 0.07)]),
    [BLACK, block([0, 1.42, SIGN_Z], 0.9, 0.86, 0.09, 0.03)],
  ]), finish.paint);
  const face = mesh(
    new PlaneGeometry(0.78, 0.74).translate(0, 1.42, SIGN_Z + 0.05),
    keep(new MeshStandardMaterial({ toneMapped: false, map: keep(signFace(day, font)), roughness: 0.5 })),
  );

  const soft = keep(shade());
  const patch = keep(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const shades = (opacity: number) =>
    add(keep(new InstancedMesh(patch, keep(new MeshBasicMaterial({ map: soft, color: "#1a1610", opacity, transparent: true, depthWrite: false })), 3)));
  const under = shades(0.8);
  const beside = shades(0.3);
  const [veil, air] = haze(page);
  // Over the shadow on the platform.
  mesh(veil, keep(air)).renderOrder = 1;

  return {
    /** Stand a mast at each of these places, and the sign at its own, if it has one. `place` says where along the line a point of the picture is. */
    stand(at: number[], signed: number | null, place: (across: number, z: number) => number) {
      masts.count = at.length;
      at.forEach((across, i) => masts.setMatrixAt(i, spot.makeTranslation(place(across, MAST_Z), 0, 0)));
      masts.instanceMatrix.needsUpdate = true;
      sign.visible = face.visible = signed !== null;
      // Its left post is on the day, so the board can still be read when the train's nose has stopped there.
      sign.position.x = face.position.x = place(signed ?? 0, SIGN_Z) + POST;
    },
    /** Lay the train's shade under each car, and its shadow on the platform, behind and to the right as the sun has it. */
    shadow(cars: { x: number; long: number }[]) {
      under.count = beside.count = cars.length;
      cars.forEach(({ x, long }, i) => {
        under.setMatrixAt(i, spot.makeScale(long + 0.5, 1, 2.3).setPosition(x + 0.05, -0.03, -0.05));
        beside.setMatrixAt(i, spot.makeScale(long + 0.5, 1, 1.5).setPosition(x + 0.75, DECK + 0.012, -1.6));
      });
      under.instanceMatrix.needsUpdate = beside.instanceMatrix.needsUpdate = true;
    },
  };
}

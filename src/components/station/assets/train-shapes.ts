import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, MeshStandardMaterial, Path, Shape, type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** The colours, the finishes and the plain shapes that the train and its line are made from. Lengths are in the train's own units. */

export const RED = "#d02a0e";
export const YELLOW = "#ffc80a";
export const BLACK = "#111110";
export const PIT = "#080808";
export const CREAM = "#f0eadb";
export const ROOF = "#5a5b59";
export const STEEL = "#c9cbcc";
export const GLASS = "#1c272d";
export const SHINE = "#a9bcc4";

/** A coloured shape, ready to be joined with others of the same finish. */
export type Part = [colour: string, shape: BufferGeometry];
export type Finish = "paint" | "steel" | "glass" | "dull";
/** Shapes sorted by finish. Each finish becomes one mesh. */
export type Parts = Record<Finish, Part[]>;

export const noParts = (): Parts => ({ paint: [], steel: [], glass: [], dull: [] });

/**
 * Satin paint, bare metal, glass, and stone or timber.
 * The light on the side that faces us adds up to one, so a painted colour is seen exactly as it is written. That is why the
 * camera's own correction, which turns a bright yellow pale, is left out.
 */
export const finishes = (): Record<Finish, MeshStandardMaterial> => ({
  paint: new MeshStandardMaterial({ toneMapped: false, vertexColors: true, roughness: 0.5 }),
  steel: new MeshStandardMaterial({ toneMapped: false, vertexColors: true, roughness: 0.3, metalness: 0.85 }),
  glass: new MeshStandardMaterial({ toneMapped: false, vertexColors: true, roughness: 0.12 }),
  dull: new MeshStandardMaterial({ toneMapped: false, vertexColors: true, roughness: 0.95 }),
});

type Spot = [x: number, y: number, z: number];

export const box = (at: Spot, w: number, h: number, d: number) => new BoxGeometry(w, h, d).translate(...at);

/** A box with softened edges, which catch the light. */
export const block = (at: Spot, w: number, h: number, d: number, edge = 0.03, segments = 1) =>
  new RoundedBoxGeometry(w, h, d, segments, edge).translate(...at);

/** A disc or a drum lying across the line, as a wheel does. */
export const disc = (at: Spot, radius: number, deep: number, sides = 20) =>
  new CylinderGeometry(radius, radius, deep, sides).rotateX(Math.PI / 2).translate(...at);

/** A disc or a drum lying along the line, as a buffer does. */
export const drum = (at: Spot, radius: number, long: number, sides = 14) =>
  new CylinderGeometry(radius, radius, long, sides).rotateZ(Math.PI / 2).translate(...at);

/** A straight rod between two points of the same depth. */
export const rod = ([ax, ay, z]: Spot, [bx, by]: [number, number], thick: number) =>
  new CylinderGeometry(thick, thick, Math.hypot(bx - ax, by - ay), 6)
    .rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2)
    .translate((ax + bx) / 2, (ay + by) / 2, z);

type Corner = [across: number, up: number];

function outline(corners: Corner[]) {
  const shape = new Shape();
  corners.forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  return shape;
}

const EDGE = { bevelEnabled: true, bevelSegments: 2, curveSegments: 6 };

/** A side view, given depth: the shape of a cab, with a softened edge all round. `wide` is its whole width. */
export const sideCut = (corners: Corner[], wide: number, edge: number) =>
  new ExtrudeGeometry(outline(corners), { ...EDGE, depth: wide - edge * 2, bevelSize: edge, bevelOffset: -edge, bevelThickness: edge })
    .translate(0, 0, edge - wide / 2);

/** An end view, given length: the shape of a coach. The outline is read across the line, so it must be the same both ways. */
export const endCut = (shape: Shape, long: number, edge: number) =>
  new ExtrudeGeometry(shape, { ...EDGE, depth: long - edge * 2, bevelSize: edge, bevelOffset: -edge, bevelThickness: edge })
    .translate(0, 0, edge - long / 2).rotateY(Math.PI / 2);

/** The end view of an arched roof, `half` wide on each side, rising from `from` to `to`. */
export function arch(half: number, from: number, to: number) {
  const shape = new Shape();
  shape.moveTo(-half, from);
  shape.lineTo(half, from);
  shape.bezierCurveTo(half, from + (to - from) * 0.7, half * 0.72, to, 0, to);
  shape.bezierCurveTo(-half * 0.72, to, -half, from + (to - from) * 0.7, -half, from);
  return shape;
}

/** A dark pane on the side that faces us, with one slanting reflection. */
export function pane(x: number, y: number, z: number, w: number, h: number): Part[] {
  const [left, base, lean, wide] = [-w * 0.34, h / 2 - 0.015, h * 0.42, w * 0.26];
  const streak = new ExtrudeGeometry(
    outline([[left, -base], [left + wide, -base], [left + wide + lean, base], [left + lean, base]]),
    { depth: 0.004, bevelEnabled: false },
  ).translate(x, y, z + 0.012);
  return [[GLASS, box([x, y, z], w, h, 0.02)], [SHINE, streak]];
}

/** A ring standing in the line of travel: the tyre of a wheel. */
export function ring(z: number, outer: number, inner: number, deep: number) {
  const shape = new Shape().absarc(0, 0, outer, 0, Math.PI * 2);
  shape.holes.push(new Path().absarc(0, 0, inner, 0, Math.PI * 2));
  return new ExtrudeGeometry(shape, { depth: deep, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, z - deep / 2);
}

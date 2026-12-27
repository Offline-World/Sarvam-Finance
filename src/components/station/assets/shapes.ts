import { Color, Float32BufferAttribute, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Joins plain shapes, each with its own colour, into one that is drawn in a single call. Frees the originals. */
export function joined(parts: [colour: string, shape: BufferGeometry][]): BufferGeometry {
  const loose = parts.map(([colour, shape]) => {
    const part = shape.index ? shape.toNonIndexed() : shape;
    if (part !== shape) shape.dispose();
    part.deleteAttribute("uv");
    const { r, g, b } = new Color(colour);
    const colours = Array.from({ length: part.attributes.position.count }, () => [r, g, b]).flat();
    return part.setAttribute("color", new Float32BufferAttribute(colours, 3));
  });
  const whole = mergeGeometries(loose);
  for (const part of loose) part.dispose();
  return whole;
}

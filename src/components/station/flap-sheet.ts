import { CanvasTexture, MeshLambertMaterial, SRGBColorSpace } from "three";
import { spanOf, TALL } from "./flap-layout";

/** Pixels across one flap. */
const PIXELS = 64;
const WIDTH = 2048;

/** Draws each letter or word once on a shared sheet, and says where it is. */
export function createSheet(fontFamily: string, plates: boolean) {
  const page = document.createElement("canvas");
  page.width = WIDTH;
  // Words need far more room than letters, and a phone has little memory to spare.
  page.height = plates ? 4096 : 1024;
  const pen = page.getContext("2d");
  if (!pen) throw new Error("The board's letters could not be drawn");
  const texture = new CanvasTexture(page);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const places = new Map<string, [number, number, number, number]>();
  const height = PIXELS * TALL;
  let x = 0;
  let y = 0;
  const find = (text: string, letters: number) => {
    const key = `${letters}|${text}`;
    const known = places.get(key);
    if (known) return known;
    const width = Math.round(spanOf(letters) * PIXELS);
    if (x + width > WIDTH) {
      x = 0;
      y += height;
    }
    if (y + height > page.height) throw new Error("The board has run out of room for new words");
    // Close to the panel's own black, so an empty flap is seen only when you look for it.
    const middle = y + height / 2;
    const paint = pen.createLinearGradient(0, y, 0, y + height);
    for (const [at, colour] of [[0, "#2b2b2a"], [0.5, "#252524"], [0.5, "#212120"], [1, "#1e1e1d"]] as const)
      paint.addColorStop(at, colour);
    pen.fillStyle = paint;
    pen.fillRect(x, y, width, height);
    pen.fillStyle = "#fff";
    pen.textBaseline = "middle";
    pen.textAlign = letters === 1 ? "center" : "left";
    const size = letters === 1 ? 116 : 88;
    pen.font = `600 ${size}px ${fontFamily}`;
    // A wide letter or a long word is squeezed sideways, so every line of the board keeps one height.
    pen.fillText(text, letters === 1 ? x + width / 2 : x + 14, middle + size * 0.07, width - (letters === 1 ? 8 : 28));
    // The two halves meet in a hairline. Any stronger and it reads as a word crossed out.
    pen.fillStyle = "#0a0a0ab0";
    pen.fillRect(x, middle - 1.5, width, 3);
    texture.needsUpdate = true;
    const place: [number, number, number, number] = [
      x / WIDTH, 1 - (y + height) / page.height, width / WIDTH, height / page.height,
    ];
    places.set(key, place);
    x += width;
    return place;
  };
  return { texture, find };
}

/**
 * Every flap shares this one material and one sheet. `slot` says which part of the sheet a flap shows.
 * The row's colour goes on the letters only, so every flap stays the same black. The bias keeps letters sharp.
 */
export function flapPaint(map: CanvasTexture) {
  const paint = new MeshLambertMaterial({ map });
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec4 slot;")
      .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv = slot.xy + uv * slot.zw;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <map_fragment>", "vec4 ink = texture2D(map, vMapUv, -0.6);\ndiffuseColor *= ink;")
      .replace("#include <color_fragment>", "diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, smoothstep(0.03, 0.3, ink.g));");
  };
  return paint;
}

import {
  BoxGeometry, CylinderGeometry, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Scene, ShadowMaterial,
  Shape, type BufferGeometry, type Material,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createStage } from "./stage";

/** A signal-box lever. It leans left until it is pulled, then stands over to the right. */

interface Options {
  canvas: HTMLCanvasElement;
  still: boolean;
  pulled: boolean;
}

/** How far it leans from upright, either way. */
const LEAN = 0.38;
const PIVOT = 0.55;

export function createLever({ canvas, still, pulled }: Options): { pull(pulled: boolean): void; dispose(): void } {
  const stage = createStage({ canvas, fov: 22, room: 0.65, sun: 1.8, shadows: true });
  const { scene, camera, sun, keep } = stage;

  const paint = (color: string, roughness = 0.4, metalness = 0.2) =>
    keep(new MeshStandardMaterial({ color, roughness, metalness }));
  const red = paint("#b3260e", 0.35);
  const black = paint("#181818", 0.5);
  const iron = paint("#3a3a37", 0.55, 0.6);
  const steel = paint("#c6c8ca", 0.22, 0.95);
  const brass = paint("#dda736", 0.3, 0.9);
  const yellow = paint("#ffc80a", 0.45);

  const add = (parent: Group | Scene, shape: BufferGeometry, material: Material, x: number, y: number, z = 0) => {
    const mesh = new Mesh(keep(shape), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const ground = add(scene, new PlaneGeometry(14, 8), keep(new ShadowMaterial({ opacity: 0.18 })), 0, 0.001);
  ground.rotation.x = -Math.PI / 2;
  ground.castShadow = false;
  add(scene, new RoundedBoxGeometry(3.6, 0.34, 1.5, 3, 0.07), black, 0, 0.17);
  add(scene, new BoxGeometry(3.3, 0.07, 0.02), yellow, 0, 0.17, 0.76);

  // The toothed quadrant: an open arc on two struts, behind the lever so the whole lever shows.
  const outer = 1.62;
  const inner = 1.36;
  const spread = LEAN + 0.22;
  const point = (angle: number, radius: number) => [Math.sin(angle) * radius, Math.cos(angle) * radius] as const;
  const arc = new Shape();
  arc.moveTo(...point(-spread, inner));
  const teeth = 30;
  for (let i = 0; i <= teeth; i++)
    arc.lineTo(...point(-spread + (i / teeth) * spread * 2, i % 2 === 0 ? outer : outer - 0.08));
  for (let i = teeth; i >= 0; i--) arc.lineTo(...point(-spread + (i / teeth) * spread * 2, inner));
  const bevel = { bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 };
  add(scene, new ExtrudeGeometry(arc, { depth: 0.14, ...bevel }), iron, 0, PIVOT, -0.3);
  const [reach, rise] = point(spread - 0.04, inner + 0.08);
  for (const side of [-1, 1]) {
    const from = { x: side * 1.15, y: 0.3 };
    const to = { x: side * reach, y: PIVOT + rise };
    const strut = new RoundedBoxGeometry(0.16, Math.hypot(to.x - from.x, to.y - from.y), 0.12, 2, 0.04);
    add(scene, strut, iron, (from.x + to.x) / 2, (from.y + to.y) / 2, -0.23).rotation.z =
      Math.atan2(from.x - to.x, to.y - from.y);
  }

  const bolt = new CylinderGeometry(0.075, 0.075, 0.05, 6).rotateX(Math.PI / 2);
  for (const x of [-1.5, -1.15, 1.15, 1.5]) add(scene, bolt, steel, x, 0.17, 0.77);

  const lever = new Group();
  lever.position.set(0, PIVOT, 0);
  scene.add(lever);
  add(lever, new RoundedBoxGeometry(0.28, 2.55, 0.22, 3, 0.07), red, 0, 1.2);
  add(lever, new CylinderGeometry(0.085, 0.085, 0.7, 24), steel, 0, 2.78);
  add(lever, new CylinderGeometry(0.11, 0.11, 0.09, 24), black, 0, 2.44);
  add(lever, new CylinderGeometry(0.1, 0.085, 0.09, 24), steel, 0, 3.16);
  // The catch handle beside the grip, on its rod.
  add(lever, new RoundedBoxGeometry(0.07, 0.62, 0.1, 2, 0.03), steel, -0.25, 2.66).rotation.z = 0.08;
  add(lever, new BoxGeometry(0.3, 0.07, 0.08), steel, -0.14, 2.38);
  add(lever, new CylinderGeometry(0.022, 0.022, 1.15, 10), steel, -0.17, 1.82, 0.02);
  // A brass number plate with a black face.
  add(lever, new RoundedBoxGeometry(0.4, 0.3, 0.06, 2, 0.025), brass, 0, 1.9, 0.13);
  add(lever, new BoxGeometry(0.28, 0.18, 0.02), black, 0, 1.9, 0.165);
  add(lever, new BoxGeometry(0.16, 0.035, 0.02), brass, 0, 1.9, 0.178);
  add(scene, new CylinderGeometry(0.2, 0.2, 0.68, 28).rotateX(Math.PI / 2), black, 0, PIVOT);
  add(scene, new CylinderGeometry(0.09, 0.09, 0.74, 6).rotateX(Math.PI / 2), steel, 0, PIVOT);

  sun.position.set(-3, 7, 5);
  Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 0.5, far: 20 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;

  let wanted = pulled ? -LEAN : LEAN;
  let angle = wanted;
  let speed = 0;

  const layout = (aspect: number) => {
    // Room for the whole swing: about 4.4 wide and 4.3 tall.
    const lens = 2 * Math.tan((camera.fov * Math.PI) / 360);
    const far = Math.max(4.4 / (lens * aspect), 4.3 / lens);
    camera.position.set(far * 0.16, 1.85 + far * 0.2, far * 0.97);
    camera.lookAt(0, 1.82, 0);
  };
  const update = (seconds: number) => {
    if (still) angle = wanted;
    else {
      // Heavy iron: it starts slowly, swings and stops in its notch without bouncing.
      speed += ((wanted - angle) * 55 - speed * 15.5) * seconds;
      angle += speed * seconds;
    }
    const settled = Math.abs(wanted - angle) < 0.001 && Math.abs(speed) < 0.001;
    lever.rotation.z = angle;
    return !still && !settled;
  };

  stage.start({ layout, update });
  return {
    pull(to) {
      wanted = to ? -LEAN : LEAN;
      stage.wake();
    },
    dispose: stage.dispose,
  };
}

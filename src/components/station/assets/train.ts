import {
  BoxGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, type BufferGeometry,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { createStage, follower } from "./stage";
import type { ScrollAsset } from "./types";

/**
 * A small train that runs left to right along a straight track, to mark a place on a chart.
 * The middle of the train goes from half a train in from the left edge to half a train in from the right, like the
 * handle of a slider. `year-train.css` has the same widths, for the slider's handle.
 */

const LOCO = 3;
const COACH = 2.8;
const LINK = 0.18;
const WHEEL = 0.24;

export function createTrain({ canvas, still }: { canvas: HTMLCanvasElement; still: boolean }): ScrollAsset {
  const stage = createStage({ canvas, fov: 12, room: 0.6, sun: 1.7 });
  const { scene, camera, keep } = stage;

  const paint = (color: string, roughness = 0.4, metalness = 0.15) =>
    keep(new MeshStandardMaterial({ color, roughness, metalness }));
  const red = paint("#b3260e");
  const black = paint("#161616", 0.5);
  const yellow = paint("#ffc80a");
  const cream = paint("#f5f2e8");
  const glass = paint("#1d2226", 0.12, 0.6);
  const steel = paint("#8d8f92", 0.3, 0.85);
  const timber = paint("#55534c", 0.9, 0);

  const add = (parent: Group, shape: BufferGeometry, material: MeshStandardMaterial, x: number, y: number, z = 0) => {
    const mesh = new Mesh(shape, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = keep(new BoxGeometry(1, 1, 1));
  const slab = (parent: Group, material: MeshStandardMaterial, x: number, y: number, z: number, w: number, h: number, d: number) =>
    add(parent, box, material, x, y, z).scale.set(w, h, d);
  const tyre = keep(new CylinderGeometry(WHEEL, WHEEL, 0.12, 28).rotateX(Math.PI / 2));
  const hub = keep(new CylinderGeometry(WHEEL * 0.62, WHEEL * 0.62, 0.14, 24).rotateX(Math.PI / 2));
  const wheels: Group[] = [];
  const bogie = (car: Group, x: number) => {
    slab(car, black, x, WHEEL + 0.13, 0.4, 0.95, 0.13, 0.12);
    for (const dx of [-0.29, 0.29]) {
      const wheel = new Group();
      wheel.position.set(x + dx, WHEEL, 0.44);
      add(wheel, tyre, black, 0, 0);
      add(wheel, hub, steel, 0, 0);
      // A bar across the hub, so the turning can be seen.
      slab(wheel, black, 0, 0, 0.08, WHEEL * 1.2, 0.07, 0.02);
      car.add(wheel);
      wheels.push(wheel);
    }
  };

  const loco = new Group();
  add(loco, keep(new RoundedBoxGeometry(LOCO, 1.18, 0.96, 4, 0.14)), red, 0, 1.22);
  slab(loco, black, 0, 0.58, 0, LOCO - 0.1, 0.14, 0.9);
  slab(loco, cream, 0, 0.92, 0, LOCO + 0.012, 0.13, 0.972);
  slab(loco, steel, -0.05, 1.86, 0, LOCO - 0.55, 0.13, 0.7);
  // A yellow nose at the front, which is the right-hand end.
  add(loco, keep(new RoundedBoxGeometry(0.34, 1.19, 0.98, 4, 0.14)), yellow, LOCO / 2 - 0.16, 1.22);
  for (const x of [LOCO / 2 - 0.6, -LOCO / 2 + 0.42]) slab(loco, glass, x, 1.44, 0.48, 0.42, 0.36, 0.03);
  slab(loco, glass, LOCO / 2 + 0.008, 1.44, 0, 0.02, 0.36, 0.7);
  for (let i = -2; i <= 2; i++) slab(loco, black, i * 0.19 - 0.1, 1.4, 0.48, 0.07, 0.38, 0.02);
  add(loco, keep(new CylinderGeometry(0.09, 0.09, 0.08, 20).rotateZ(Math.PI / 2)), cream, LOCO / 2 + 0.03, 1);
  // The pantograph, two arms and a bar.
  const reach = keep(new CylinderGeometry(0.025, 0.025, 0.55, 8));
  add(loco, reach, black, -0.45, 2.09).rotation.z = -0.75;
  add(loco, reach, black, -0.45, 2.42).rotation.z = 0.75;
  slab(loco, black, -0.66, 2.64, 0, 0.55, 0.05, 0.6);
  bogie(loco, -0.82);
  bogie(loco, 0.82);
  scene.add(loco);

  const shell = keep(new RoundedBoxGeometry(COACH, 1.05, 0.92, 4, 0.14));
  const coaches = [0, 1].map(() => {
    const car = new Group();
    add(car, shell, black, 0, 1.17);
    slab(car, yellow, 0, 0.92, 0, COACH + 0.012, 0.1, 0.932);
    slab(car, steel, 0, 1.72, 0, COACH - 0.35, 0.08, 0.66);
    for (let i = 0; i < 6; i++) slab(car, cream, (i - 2.5) * 0.39, 1.36, 0.458, 0.26, 0.28, 0.02);
    slab(car, black, COACH / 2 + LINK / 2, 0.66, 0, LINK + 0.05, 0.09, 0.2);
    bogie(car, -0.82);
    bogie(car, 0.82);
    scene.add(car);
    return car;
  });

  const track = new Group();
  scene.add(track);
  for (const z of [-0.44, 0.44]) slab(track, steel, 0, -0.03, z, 120, 0.06, 0.09);
  const sleepers = keep(new InstancedMesh(box, timber, 180));
  const matrix = new Matrix4();
  for (let i = 0; i < sleepers.count; i++)
    sleepers.setMatrixAt(i, matrix.makeScale(0.24, 0.11, 1.35).setPosition((i - sleepers.count / 2) * 0.62, -0.115, 0));
  sleepers.frustumCulled = false;
  track.add(sleepers);

  let travel = { from: 0, to: 0, length: LOCO };
  const layout = (aspect: number) => {
    const pulled = aspect < 6 ? 1 : 2;
    coaches.forEach((car, i) => (car.visible = i < pulled));
    const length = LOCO + pulled * (COACH + LINK);
    // Always the whole height of the train, so it is as large as the strip allows.
    const width = 3.4 * aspect;
    travel = { from: -width / 2 + length / 2 + 0.2, to: width / 2 - length / 2 - 0.2, length };
    const far = width / (2 * Math.tan((camera.fov * Math.PI) / 360) * aspect);
    camera.position.set(0, 1.05 + far * 0.16, far);
    camera.lookAt(0, 1.05, 0);
  };

  const scroll = follower(still);
  const update = (seconds: number) => {
    const middle = travel.from + (travel.to - travel.from) * scroll.step(seconds);
    const front = middle + travel.length / 2;
    loco.position.x = front - LOCO / 2;
    coaches.forEach((car, i) => (car.position.x = front - LOCO - LINK - COACH / 2 - i * (COACH + LINK)));
    for (const wheel of wheels) wheel.rotation.z = -middle / WHEEL;
    return !scroll.settled;
  };

  stage.start({ layout, update });
  return {
    progress(value) {
      scroll.aim(value);
      stage.wake();
    },
    dispose: stage.dispose,
  };
}

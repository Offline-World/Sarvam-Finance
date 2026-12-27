import { Box3, DirectionalLight, InstancedMesh, Matrix4, Mesh, type BufferGeometry, type Material } from "three";
import { LevelCamera } from "./level-camera";
import { joined } from "./shapes";
import { createStage, follower } from "./stage";
import { coach, COACH, COACH_AXLES, engine, LINK, LOCO, LOCO_AXLES, WHEEL, wheelset } from "./train-cars";
import { layLine } from "./train-line";
import { finishes, type Finish, type Parts } from "./train-shapes";
import type { ScrollAsset } from "./types";

/**
 * A train that runs left to right along a line through the year. Its nose is at the day that is chosen.
 * The whole train goes from one end of a slider to the other, like the handle. `year-train.css` has the same widths.
 */

/** What the picture shows from top to bottom, in the train's units, and the strip of line kept clear for the last sign. */
const BOTTOM = -0.42;
const TOP = 2.93;
const TALL = TOP - BOTTOM;
/** Turned enough to see the engine's face, and high enough to see the roofs. More than this makes the coaches look short. */
const ROUND = Math.PI / 6;
const DOWN = Math.PI / 15;
const END = 0.95;
/** With a strip at least this many times as wide as it is high, there is room for two coaches, and for a mast every month. */
const TWO_COACHES = 6;
const EVERY_MONTH = 9.6;

interface Options {
  canvas: HTMLCanvasElement;
  still: boolean;
  /** How far along the line, from 0 to 1, each month begins. */
  months: number[];
  /** The day of the month at the last stop. */
  day: number;
}

export function createTrain({ canvas, still, months, day }: Options): ScrollAsset {
  const view = new LevelCamera(ROUND, DOWN);
  const stage = createStage({ canvas, view, room: 0.31, sun: 2.4 });
  const { scene, keep } = stage;
  // Cool light from the front of the train, so its nose is not left in the dark, and a thin edge along the roofs from behind.
  const fill = keep(new DirectionalLight("#e9eeff", 2.65));
  fill.position.set(10, 2, 1.5);
  const rim = keep(new DirectionalLight("#ffffff", 1));
  rim.position.set(-2, 5, -9);
  scene.add(fill, rim);

  const finish = finishes();
  Object.values(finish).forEach(keep);
  const font = getComputedStyle(canvas).getPropertyValue("--display") || "sans-serif";
  const line = layLine({ scene, keep, finish, day, font });

  /** One mesh for each finish, each able to stand in several places. */
  const fleet = (parts: Parts, count: number) =>
    (Object.keys(parts) as Finish[]).filter((name) => parts[name].length > 0).map((name) => {
      const mesh = keep(new InstancedMesh(keep(joined(parts[name])), finish[name] as Material, count));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
  const loco = fleet(engine(), 1);
  const coaches = fleet(coach(), 2);
  const wheels = fleet(wheelset(), LOCO_AXLES.length + COACH_AXLES.length * 2);

  /** The furthest that any part of a car is seen to the left and to the right of the car's middle. */
  const reach = (meshes: Mesh<BufferGeometry>[]) => {
    const seen = new Box3();
    const lean = new Matrix4().set(view.along, 0, -view.aside, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    for (const { geometry } of meshes) {
      const shape = geometry.clone().applyMatrix4(lean);
      shape.computeBoundingBox();
      seen.union(shape.boundingBox!);
      shape.dispose();
    }
    return seen;
  };
  const ahead = reach(loco).max.x;
  const behind = -reach(coaches).min.x;

  let pulled = 1;
  let travel = { from: 0, to: 0 };
  const layout = (aspect: number) => {
    const width = TALL * aspect;
    view.frame(width, BOTTOM, TOP);
    pulled = aspect < TWO_COACHES ? 1 : 2;
    for (const mesh of coaches) mesh.count = pulled;
    for (const mesh of wheels) mesh.count = LOCO_AXLES.length + pulled * COACH_AXLES.length;
    const tail = (LOCO / 2 + LINK + COACH / 2 + (pulled - 1) * (COACH + LINK)) * view.along + behind;
    travel = { from: -width / 2 + tail, to: width / 2 - END - ahead };
    const shown = aspect < EVERY_MONTH ? months.filter((_, i) => i % 3 === 0) : months;
    line.stand(shown.map((at) => travel.from + ahead + at * (travel.to - travel.from)), width / 2 - END / 2, (x, z) => view.seenAt(x, z));
  };

  const spot = new Matrix4();
  const place = (meshes: InstancedMesh[], index: number, x: number, y: number, turn: number) => {
    spot.makeRotationZ(turn).setPosition(x, y, 0);
    for (const mesh of meshes) {
      mesh.setMatrixAt(index, spot);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const scroll = follower(still);
  let where: number | null = null;
  let speed = 0;
  /** How far the cars lean on their springs, and how fast that is changing. */
  let dip = 0;
  let dipping = 0;
  const update = (seconds: number) => {
    const middle = (travel.from + (travel.to - travel.from) * scroll.step(seconds)) / view.along;
    if (!still && seconds > 0) {
      const now = where === null ? 0 : Math.max(-9, Math.min(9, (middle - where) / seconds));
      // Slowing down pushes the nose down a little, and the springs bring it back.
      dipping += (now - speed) * 0.012 - (dip * 190 + dipping * 13) * seconds;
      dip = Math.max(-0.014, Math.min(0.014, dip + dipping * seconds));
      speed = now;
    }
    where = middle;
    const settled = scroll.settled && Math.abs(speed) < 0.001 && Math.abs(dip) < 0.0002 && Math.abs(dipping) < 0.004;
    if (settled) dip = dipping = 0;

    const cars = [{ x: middle, long: LOCO }];
    place(loco, 0, middle, 0, dip);
    for (let i = 0; i < pulled; i++) {
      const x = middle - LOCO / 2 - LINK - COACH / 2 - i * (COACH + LINK);
      cars.push({ x, long: COACH });
      place(coaches, i, x, 0, dip * 0.8);
    }
    let axle = 0;
    cars.forEach(({ x }, i) => {
      for (const dx of i ? COACH_AXLES : LOCO_AXLES) place(wheels, axle++, x + dx, WHEEL, -(x + dx) / WHEEL);
    });
    line.shadow(cars);
    return !settled;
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

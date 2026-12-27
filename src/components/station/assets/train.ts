import { Box3, DirectionalLight, InstancedMesh, Matrix4, type Material } from "three";
import { LevelCamera } from "./level-camera";
import { joined } from "./shapes";
import { clamp, createStage, follower } from "./stage";
import { coach, COACH, COACH_AXLES, engine, LINK, LOCO, LOCO_AXLES, WHEEL, wheelset } from "./train-cars";
import { layLine } from "./train-line";
import { finishes, type Finish, type Parts } from "./train-shapes";
import type { ScrollAsset } from "./types";

/**
 * A train that runs left to right along a line through the year. Its nose is at the day that is chosen, and its tail
 * may still be out of the picture. `--train` in `year-train.css` is its length, for the slider's handle.
 */

/** What the picture shows from top to bottom, in the train's units: from the ballast to the tops of the masts. */
const BOTTOM = -0.42;
const TOP = 3.06;
const TALL = TOP - BOTTOM;
/** Turned enough to see the engine's face, and high enough to see the roofs. More than this makes the coaches look short. */
const ROUND = Math.PI / 6;
const DOWN = Math.PI / 15;
const PULLED = 2;
/** How far outside the picture the nose waits before it comes in, so that its shadow is out of sight too. */
const OUTSIDE = 1.3;

interface Options {
  canvas: HTMLCanvasElement;
  still: boolean;
  /** Its left and right edges are the first and the last day. Its first child holds the name of each month. */
  track: HTMLElement;
  /** How far along the line, from 0 to 1, each month begins. One whose name is not shown gets no mast. */
  months: number[];
  /** The day of the month on the sign. */
  day: number;
  /** Where it starts: how far along the line, and how far it has come in. */
  at: number;
  arrived: number;
}

export interface Train extends ScrollAsset {
  /** 0 while it is still out of the picture, 1 once it stands at its day. `now` puts it there without the journey. */
  arrive(value: number, now?: boolean): void;
  /** Stand a mast over the name of each month, and the sign at this part of the line, or no sign. */
  stand(sign: number | null): void;
}

export function createTrain({ canvas, still, track, months, day, at, arrived }: Options): Train {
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
  const style = getComputedStyle(canvas);
  const font = style.getPropertyValue("--display") || "sans-serif";
  const line = layLine({ scene, keep, finish, page: style.getPropertyValue("--page"), day, font });

  /** One mesh for each finish, each able to stand in several places. */
  const fleet = (parts: Parts, count: number) =>
    (Object.keys(parts) as Finish[]).filter((name) => parts[name].length > 0).map((name) => {
      const mesh = keep(new InstancedMesh(keep(joined(parts[name])), finish[name] as Material, count));
      mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
  const loco = fleet(engine(), 1);
  const coaches = fleet(coach(), PULLED);
  const wheels = fleet(wheelset(), LOCO_AXLES.length + COACH_AXLES.length * PULLED);

  /** How far in front of the engine's middle its nose is seen. */
  const lean = new Matrix4().set(view.along, 0, -view.aside, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  const seen = new Box3();
  for (const { geometry } of loco) {
    const shape = geometry.clone().applyMatrix4(lean);
    shape.computeBoundingBox();
    seen.union(shape.boundingBox!);
    shape.dispose();
  }
  const ahead = seen.max.x;

  /** Where the nose is seen on the first day, how far it goes in the year, and how far back it waits before it comes in. */
  let first = 0;
  let year = 0;
  let back = 0;
  let signAt: number | null = null;
  const stand = () => {
    const names = track.children[0].children;
    const named = months.filter((_, i) => (names[i] as HTMLElement).offsetWidth > 0);
    line.stand(named.map((part) => first + part * year), signAt === null ? null : first + signAt * year, (x, z) => view.seenAt(x, z));
  };
  const layout = (aspect: number) => {
    const width = TALL * aspect;
    view.frame(width, BOTTOM, TOP);
    const unit = width / canvas.clientWidth;
    first = track.offsetLeft * unit - width / 2;
    year = track.offsetWidth * unit;
    back = track.offsetLeft * unit + OUTSIDE;
    stand();
  };

  const spot = new Matrix4();
  const place = (meshes: InstancedMesh[], index: number, x: number, y: number, turn: number) => {
    spot.makeRotationZ(turn).setPosition(x, y, 0);
    for (const mesh of meshes) {
      mesh.setMatrixAt(index, spot);
      mesh.instanceMatrix.needsUpdate = true;
    }
  };

  const scroll = follower(still, at);
  /** Braking evenly: at an even scroll it loses the same speed every moment, and has none left where it stops. */
  const braked = (part: number) => 1 - (1 - clamp(part)) ** 2;
  // Heavier than under a finger, so the steps of a mouse wheel are not seen in it.
  const coming = follower(still, still ? 1 : braked(arrived), 6);
  let where: number | null = null;
  let speed = 0;
  /** How far the cars lean on their springs, and how fast that is changing. */
  let dip = 0;
  let dipping = 0;
  const update = (seconds: number) => {
    const middle = (first + year * scroll.step(seconds) - back * (1 - coming.step(seconds)) - ahead) / view.along;
    if (!still && seconds > 0) {
      const now = where === null ? 0 : Math.max(-9, Math.min(9, (middle - where) / seconds));
      // Slowing down pushes the nose down a little, and the springs bring it back.
      dipping += (now - speed) * 0.012 - (dip * 190 + dipping * 13) * seconds;
      dip = Math.max(-0.014, Math.min(0.014, dip + dipping * seconds));
      speed = now;
    }
    where = middle;
    const settled = scroll.settled && coming.settled && Math.abs(speed) < 0.001 && Math.abs(dip) < 0.0002 && Math.abs(dipping) < 0.004;
    if (settled) dip = dipping = 0;

    const cars = [{ x: middle, long: LOCO }];
    place(loco, 0, middle, 0, dip);
    for (let i = 0; i < PULLED; i++) {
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
    arrive(value, now = false) {
      if (still) return;
      coming.aim(braked(value));
      if (now) coming.jump();
      stage.wake();
    },
    stand(at) {
      signAt = at;
      stand();
      stage.wake();
    },
    dispose: stage.dispose,
  };
}

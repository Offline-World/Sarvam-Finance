import {
  arch, BLACK, block, box, CREAM, disc, drum, endCut, GLASS, noParts, pane, PIT, RED, ring, rod, ROOF, SHINE, sideCut, STEEL, YELLOW,
  type Parts,
} from "./train-shapes";

/** The engine, the coach and the wheels. Each stands on the rails at y = 0, with its middle at x = 0 and its front to the right. */

export const LOCO = 3.5;
export const COACH = 2.75;
/** The gap between two cars. */
export const LINK = 0.17;
export const WHEEL = 0.21;
/** The height of the overhead wire, and so of the engine's collector. */
export const WIRE = 2.52;
/** Half the width of the body. */
const SIDE = 0.5;

/** Where the axles are, from the middle of the car. */
export const LOCO_AXLES = [-1.4, -0.95, -0.5, 0.5, 0.95, 1.4];
export const COACH_AXLES = [-1.06, -0.58, 0.58, 1.06];

/** The frame that holds a set of wheels: a heavy bar over them, a box on each axle and a spring between. */
function bogie(parts: Parts, axles: number[]) {
  const [first, last] = [axles[0], axles[axles.length - 1]];
  const middle = (first + last) / 2;
  parts.paint.push(
    [BLACK, block([middle, 0.4, 0.5], last - first + 0.4, 0.11, 0.1, 0.025)],
    [PIT, box([middle, 0.36, 0], last - first + 0.3, 0.2, 0.86)],
  );
  for (const x of axles) parts.steel.push(["#6f7173", block([x, WHEEL, 0.52], 0.1, 0.1, 0.08, 0.02)]);
  for (let i = 1; i < axles.length; i++) {
    const x = (axles[i - 1] + axles[i]) / 2;
    parts.paint.push([BLACK, box([x, 0.3, 0.5], 0.07, 0.14, 0.08)]);
  }
}

/** A single-arm collector: a knee pointing backwards, and a wide bow that slides along the wire. */
function pantograph(parts: Parts, x: number) {
  const [foot, knee, head] = [2.0, [x - 0.62, 2.24] as [number, number], [x + 0.02, WIRE - 0.06] as [number, number]];
  parts.paint.push(
    [BLACK, box([x - 0.12, foot, 0], 0.62, 0.05, 0.42)],
    [BLACK, rod([x + 0.12, foot, 0], knee, 0.035)],
    [BLACK, rod([knee[0], knee[1], 0], head, 0.028)],
  );
  for (const dx of [-0.38, 0.14])
    for (const z of [-0.18, 0.18]) parts.paint.push(["#7c3a22", block([x + dx, foot - 0.05, z], 0.08, 0.1, 0.08, 0.02)]);
  parts.paint.push([BLACK, block([x + 0.02, WIRE - 0.045, 0], 0.13, 0.06, 0.56, 0.02)]);
}

export function engine(): Parts {
  const parts = noParts();
  const { paint, steel, glass } = parts;
  const front = LOCO / 2;
  // The body leans back above the lamps at both ends, as an electric engine's cab does.
  const knee = 1.13;
  const lean = 0.36;
  const at = (y: number) => front - Math.max(0, y - knee) * lean;
  paint.push([RED, sideCut([[-front, 0.52], [front, 0.52], [front, knee], [at(1.86), 1.86], [-at(1.86), 1.86], [-front, knee]], SIDE * 2, 0.07)]);
  // The front: yellow below, a black mask round the glass above.
  paint.push([YELLOW, sideCut([[front - 0.4, 0.51], [front + 0.012, 0.51], [front + 0.012, knee + 0.02], [front - 0.4, knee + 0.02]], SIDE * 2 + 0.024, 0.07)]);
  paint.push([BLACK, sideCut([[front - 0.86, knee + 0.02], [front + 0.012, knee + 0.02], [at(1.72) + 0.014, 1.72], [front - 0.86, 1.72]], SIDE * 2 + 0.02, 0.05)]);
  paint.push([BLACK, sideCut([[-front - 0.01, knee + 0.02], [-front + 0.5, knee + 0.02], [-front + 0.5, 1.72], [-at(1.72) - 0.01, 1.72]], SIDE * 2 + 0.02, 0.05)]);

  // The windscreen lies on the lean of the cab, in two panes with a light streak across each.
  const tilt = Math.atan(lean);
  for (const z of [-0.215, 0.215]) {
    glass.push([GLASS, box([0, 0, z], 0.02, 0.37, 0.36).rotateZ(tilt).translate(at(1.44) + 0.022, 1.44, 0)]);
    glass.push([SHINE, box([0, 0, 0], 0.012, 0.4, 0.075).rotateX(-0.45).translate(0, 0, z + 0.03).scale(1, 0.86, 1)
      .rotateZ(tilt).translate(at(1.44) + 0.032, 1.44, 0)]);
  }
  // Two lamps low on the nose and one above the glass.
  for (const [y, z, size] of [[0.93, -0.3, 0.085], [0.93, 0.3, 0.085], [1.77, 0, 0.09]]) {
    paint.push([BLACK, drum([at(y) + 0.01, y, z], size + 0.03, 0.07)]);
    glass.push(["#fff6d8", drum([at(y) + 0.03, y, z], size, 0.05)]);
  }
  paint.push([BLACK, block([front + 0.02, 0.56, 0], 0.09, 0.17, 0.96, 0.03)]);
  // Buffers at both ends, a hook between them, and the plough that keeps the rails clear.
  for (const end of [-1, 1])
    for (const z of [-0.33, 0.33]) {
      paint.push([BLACK, drum([end * (front + 0.06), 0.56, z], 0.06, 0.12)]);
      if (end > 0) steel.push([STEEL, drum([front + 0.13, 0.56, z], 0.11, 0.035, 18)]);
    }
  steel.push(["#77797b", block([front + 0.09, 0.53, 0], 0.13, 0.1, 0.12, 0.03)]);
  paint.push([BLACK, sideCut([[front - 0.2, 0.12], [front + 0.03, 0.12], [front + 0.03, 0.34], [front - 0.2, 0.48]], 0.92, 0.03)]);

  // The side that faces us: cab windows, doors with their handrails, and the vents of the machine room.
  const near = SIDE + 0.004;
  glass.push(...pane(front - 0.6, 1.45, near + 0.012, 0.36, 0.34), ...pane(-front + 0.36, 1.45, near + 0.012, 0.22, 0.34));
  paint.push([CREAM, box([-0.1, 0.99, 0], LOCO - 0.62, 0.13, SIDE * 2 + 0.014)]);
  for (const x of [0.74, -1.12]) {
    paint.push([PIT, box([x, 1.1, near], 0.27, 1.02, 0.006)], [RED, block([x, 1.1, near + 0.004], 0.23, 0.97, 0.03, 0.012)]);
    paint.push([CREAM, box([x, 0.99, near + 0.018], 0.23, 0.13, 0.008)]);
    for (const dx of [-0.17, 0.17]) steel.push([STEEL, box([x + dx, 0.98, near + 0.035], 0.028, 0.7, 0.028)]);
  }
  for (const x of [-0.7, -0.19, 0.32]) {
    paint.push([PIT, box([x, 1.44, near], 0.44, 0.4, 0.01)]);
    for (let i = 0; i < 4; i++)
      paint.push(["#8f1a06", block([0, 0, 0], 0.42, 0.06, 0.03, 0.01).rotateX(0.5).translate(x, 1.3 + i * 0.096, near + 0.014)]);
  }

  // Under the floor: the sole bar, the transformer between the wheels, and the frames.
  paint.push(
    [BLACK, box([0, 0.5, 0], LOCO - 0.12, 0.1, SIDE * 2 - 0.04)],
    ["#2b2b2a", block([0, 0.33, 0], 0.58, 0.32, 0.94, 0.05)],
    // A darker foot to the red side, where the dirt of the line would be.
    ["#7d1505", box([-0.2, 0.6, 0], LOCO - 0.42, 0.07, SIDE * 2 + 0.01)],
  );
  bogie(parts, LOCO_AXLES.slice(0, 3));
  bogie(parts, LOCO_AXLES.slice(3));

  // The roof: a grey deck, a cooler, a box of resistors, and the collector over the rear wheels.
  paint.push(
    [ROOF, block([0, 1.88, 0], 2.7, 0.09, 0.8, 0.035)],
    ["#8a8b88", block([0.93, 1.98, 0], 0.5, 0.17, 0.6, 0.05, 2)],
    ["#4c4d4b", block([0.24, 1.97, 0], 0.62, 0.14, 0.54, 0.04)],
  );
  for (const x of [0.06, 0.24, 0.42]) paint.push([ROOF, box([x, 2.045, 0], 0.09, 0.02, 0.44)]);
  pantograph(parts, -0.62);
  return parts;
}

export function coach(): Parts {
  const parts = noParts();
  const { paint, steel, glass } = parts;
  const near = SIDE - 0.02;
  paint.push(
    [BLACK, block([0, 1.0, 0], COACH, 1.0, near * 2, 0.05, 2)],
    [ROOF, endCut(arch(near + 0.02, 1.47, 1.82), COACH - 0.02, 0.04)],
    // A yellow line along the foot of the body, and the cream band that the windows sit in.
    [YELLOW, box([0, 0.74, 0], COACH - 0.08, 0.09, near * 2 + 0.014)],
    [CREAM, box([0, 1.22, 0], 1.98, 0.38, near * 2 + 0.014)],
    ["#8b8c89", box([0, 1.485, 0], COACH - 0.06, 0.03, near * 2 + 0.06)],
    [PIT, block([0, 0.47, 0], COACH - 0.1, 0.1, near * 2 - 0.06, 0.02)],
    ["#2b2b2a", block([-0.12, 0.34, 0.2], 0.36, 0.2, 0.5, 0.03)],
    ["#3a3a38", block([0.2, 0.36, 0.2], 0.2, 0.16, 0.5, 0.03)],
  );
  for (let i = -2; i <= 2; i++) glass.push(...pane(i * 0.385, 1.22, near + 0.01, 0.28, 0.27));
  for (const end of [-1, 1]) {
    // A door at each end, set in a dark frame between two handrails.
    const x = end * 1.16;
    paint.push([PIT, box([x, 1.02, near], 0.26, 0.86, 0.008)], ["#34342f", block([x, 1.02, near + 0.004], 0.2, 0.8, 0.03, 0.012)]);
    glass.push([SHINE, box([x, 1.24, near + 0.022], 0.1, 0.2, 0.006)]);
    for (const dx of [-0.145, 0.145]) steel.push([STEEL, box([x + dx, 1.0, near + 0.03], 0.024, 0.52, 0.024)]);
    // Half of the passage to the next car.
    paint.push([PIT, block([end * (COACH / 2 + LINK / 4), 1.02, 0], LINK / 2 + 0.02, 0.84, 0.6, 0.01)]);
  }
  for (const x of [-0.86, 0, 0.86]) paint.push(["#50514f", block([x, 1.84, 0], 0.26, 0.09, 0.26, 0.03)]);
  steel.push(["#77797b", box([COACH / 2 + LINK / 2, 0.5, 0], LINK + 0.1, 0.08, 0.12)]);
  bogie(parts, COACH_AXLES.slice(0, 2));
  bogie(parts, COACH_AXLES.slice(2));
  return parts;
}

/** Two wheels on an axle, turning about x = 0, y = 0. The bar across each shows that it turns. */
export function wheelset(): Parts {
  const parts = noParts();
  parts.steel.push([STEEL, ring(0.44, WHEEL, WHEEL * 0.78, 0.1)], ["#77797b", disc([0, 0, -0.44], WHEEL, 0.1, 14)]);
  parts.paint.push([BLACK, disc([0, 0, 0.43], WHEEL * 0.8, 0.07, 16)], [BLACK, disc([0, 0, 0], 0.05, 0.86, 8)]);
  parts.steel.push(["#5d5f61", box([0, 0, 0.45], WHEEL * 1.6, 0.05, 0.04)], ["#5d5f61", box([0, 0, 0.45], 0.05, WHEEL * 1.6, 0.04)]);
  return parts;
}

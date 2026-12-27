import { OrthographicCamera, Vector3 } from "three";

/**
 * A camera with no perspective, looking down and round at a line that runs from left to right.
 * Seen that way the line would slope across the picture, so the picture is slid straight again: every part of a train
 * keeps its shape and its height wherever it stands, uprights stay upright, and the side, the roof and the nose are all seen.
 */
export class LevelCamera extends OrthographicCamera {
  /** How much of a length along the line is seen, and how far sideways a step towards the viewer moves a point. */
  readonly along: number;
  readonly aside: number;

  /** `round` is how far it stands towards the right-hand end, `down` how far above. Both in radians. */
  constructor(round: number, down: number) {
    super(-1, 1, 1, -1, 1, 200);
    this.along = Math.cos(round);
    this.aside = Math.sin(round);
    this.position.set(Math.sin(round) * Math.cos(down), Math.sin(down), Math.cos(round) * Math.cos(down)).multiplyScalar(100);
    this.lookAt(0, 0, 0);
    this.updateMatrixWorld();
  }

  /** Show this much of the line, from `bottom` to `top`, measured at the middle of the rails. */
  frame(width: number, bottom: number, top: number) {
    Object.assign(this, { left: -width / 2, right: width / 2, top, bottom });
    this.updateProjectionMatrix();
    const line = new Vector3(1, 0, 0).transformDirection(this.matrixWorldInverse);
    const slope = line.y / line.x;
    // Each column takes away the height that the slope gave it.
    const { elements } = this.projectionMatrix;
    elements[1] -= slope * elements[5];
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }

  /** The place along the line, `z` in front of the rails, that is seen this far from the middle of the picture. */
  seenAt(across: number, z: number) {
    return (across + z * this.aside) / this.along;
  }
}

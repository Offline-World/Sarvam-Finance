import { createContext, use, type CSSProperties } from "react";
import { PRIYA, PriyaPicture } from "../priya/picture";

/**
 * Where her head is across each picture, and how tall it is beside a standing picture at the same
 * scale. Listening and thinking stop at the chest, so they always stand on the bottom edge of their box.
 */
const poses = {
  hello: { head: 0.62, scale: 1 },
  invite: { head: 0.3, scale: 1 },
  safe: { head: 0.55, scale: 1 },
  "not-safe": { head: 0.56, scale: 1 },
  listen: { head: 0.51, scale: 0.48 },
  think: { head: 0.36, scale: 0.42 },
} as const;
export type Pose = keyof typeof poses;

/** Set around the newest answer while the person is speaking, so she listens there and nowhere else. */
export const PoseNow = createContext<Pose | undefined>(undefined);

/** The pose for an answer that is safe, not safe, or neither. */
export const poseFor = (safe?: boolean): Pose => (safe === undefined ? "invite" : safe ? "safe" : "not-safe");

/** About as wide as she gets on Ask. The welcome loads her early with the same value, so it must match. */
export const POSE_SIZES = "(min-width: 1000px) min(52vh, 30vw), 190px";

/** Priya. The words beside her say everything, so screen readers skip her. The box around her sets `--figure`, her full height. */
export function PriyaPose({ pose, first }: { pose: Pose; first?: boolean }) {
  const shown = use(PoseNow) ?? pose;
  const { head, scale } = poses[shown];
  const { width, height } = PRIYA[shown];
  return (
    <span
      className="pose"
      data-half={scale < 1 || undefined}
      style={{ "--head": head, "--scale": scale, "--shape": width / height } as CSSProperties}
    >
      <PriyaPicture key={shown} name={shown} sizes={POSE_SIZES} first={first} lazy={!first} />
    </span>
  );
}

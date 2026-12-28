import Image from "next/image";
import { createContext, use, type CSSProperties } from "react";

/**
 * Each picture's own size, where her head is across it, and how tall it is beside a standing picture at the same
 * scale. Listening and thinking stop at the chest, so they always stand on the bottom edge of their box.
 */
const poses = {
  hello: { width: 311, height: 720, head: 0.62, scale: 1 },
  invite: { width: 341, height: 720, head: 0.3, scale: 1 },
  safe: { width: 271, height: 720, head: 0.55, scale: 1 },
  "not-safe": { width: 255, height: 720, head: 0.56, scale: 1 },
  listen: { width: 278, height: 400, head: 0.51, scale: 0.48 },
  think: { width: 357, height: 330, head: 0.36, scale: 0.42 },
} as const;
export type Pose = keyof typeof poses;

/** Set around the newest answer while the person is speaking, so she listens there and nowhere else. */
export const PoseNow = createContext<Pose | undefined>(undefined);

/** The pose for an answer that is safe, not safe, or neither. */
export const poseFor = (safe?: boolean): Pose => (safe === undefined ? "invite" : safe ? "safe" : "not-safe");

/** Priya. The words beside her say everything, so screen readers skip her. The box around her sets `--figure`, her full height. */
export function PriyaPose({ pose, first }: { pose: Pose; first?: boolean }) {
  const shown = use(PoseNow) ?? pose;
  const { width, height, head, scale } = poses[shown];
  return (
    <span
      className="pose"
      data-half={scale < 1 || undefined}
      style={{ "--head": head, "--scale": scale, "--shape": width / height } as CSSProperties}
    >
      {/* Already small and in the best format, so the image service has nothing to add. */}
      <Image
        key={shown}
        src={`/priya/${shown}.webp`}
        width={width}
        height={height}
        alt=""
        unoptimized
        loading={first ? "eager" : "lazy"}
        fetchPriority={first ? "high" : undefined}
      />
    </span>
  );
}

import Image from "next/image";
import type { AppView } from "../app/use-app";
import "./priya.css";

/** Priya's face, with a ring around her while she speaks. */
export function Face({ speaking, small }: { t?: AppView["t"]; speaking: boolean; small?: boolean }) {
  return (
    <div className="priya-face" data-small={small || undefined} data-speaking={speaking || undefined} aria-hidden="true">
      <Image src="/priya/face.webp" width={192} height={192} alt="" unoptimized />
    </div>
  );
}

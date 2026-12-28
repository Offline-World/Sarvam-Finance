import type { AppView } from "../app/use-app";
import { PriyaPicture } from "./picture";
import "./priya.css";

/** Priya's face, with a ring around her while she speaks. */
export function Face({ speaking, small }: { t?: AppView["t"]; speaking: boolean; small?: boolean }) {
  return (
    <div className="priya-face" data-small={small || undefined} data-speaking={speaking || undefined} aria-hidden="true">
      <PriyaPicture name="face" sizes="160px" />
    </div>
  );
}

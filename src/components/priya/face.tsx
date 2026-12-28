import type { AppView } from "../app/use-app";
import "./priya.css";

/** Priya, with a ring around her while she speaks. */
export function Face({ t, speaking, small }: { t: AppView["t"]; speaking: boolean; small?: boolean }) {
  return (
    <div className="priya-face" data-small={small || undefined} data-speaking={speaking || undefined} aria-hidden="true">
      {t("priyaName")}
    </div>
  );
}

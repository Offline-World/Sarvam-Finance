import { useMemo } from "react";
import { forecast } from "@/lib/money/forecast";
import { monthlyLows } from "./plan";
import type { AppView } from "./use-app";

/** The person's own year of balances, standing behind the glass panels. Decoration only: Today has the readable one. */
export function Horizon({ view: { state } }: { view: Pick<AppView, "state"> }) {
  const line = useMemo(() => {
    const lows = monthlyLows(state, forecast(state)).map((day) => Math.max(0, day.low));
    const top = Math.max(1, ...lows);
    const points = lows.map((low, i) => [(100 * i) / (lows.length - 1), 100 - (92 * low) / top]);
    // Each step eases level into the next point, so the line never dips below a real low.
    return points.reduce((path, [x, y], i) => {
      if (i === 0) return `M0 ${y}`;
      const [fromX, fromY] = points[i - 1];
      const middle = (fromX + x) / 2;
      return `${path}C${middle} ${fromY} ${middle} ${y} ${x} ${y}`;
    }, "");
  }, [state]);
  return (
    <svg className="horizon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path d={`${line}V100H0Z`} />
    </svg>
  );
}

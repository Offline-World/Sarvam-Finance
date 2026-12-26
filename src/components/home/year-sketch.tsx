import { YEAR_DAYS } from "./year";

const WEEK = 7;

/** The same year, flat: each week's lowest day above or below the minimum. Shown until the 3D picture is ready, or instead of it. */
export function YearSketch({ gaps }: { gaps: number[] }) {
  const weeks = Array.from({ length: Math.ceil(YEAR_DAYS / WEEK) }, (_, i) => Math.min(...gaps.slice(i * WEEK, (i + 1) * WEEK)));
  const top = Math.max(0, ...weeks);
  const bottom = Math.min(0, ...weeks);
  const percent = (money: number) => (100 * money) / (top - bottom || 1);
  const line = percent(top);
  return (
    <svg className="year-sketch" viewBox={`0 0 ${weeks.length} 100`} preserveAspectRatio="none" aria-hidden="true">
      {weeks.map((gap, i) => (
        <rect
          key={i}
          x={i + 0.14}
          y={gap < 0 ? line : line - percent(gap)}
          width={0.72}
          height={Math.abs(percent(gap))}
          data-under={gap < 0 || undefined}
        />
      ))}
      <line x1="0" x2={weeks.length} y1={line} y2={line} />
    </svg>
  );
}

import { useId } from "react";
import Link from "next/link";

/**
 * The logo: a rupee coin with a gold ring and a steel centre. `src/app/icon.svg` is the same drawing.
 * The full coin, with falling grain and the name, is `public/brand/mark.svg`; its details are too fine for small sizes.
 */
export function Mark({ size = 32 }: { size?: number }) {
  const id = useId();
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}ring`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f7d774" />
          <stop offset=".5" stopColor="#d9a62e" />
          <stop offset="1" stopColor="#9a6a10" />
        </linearGradient>
        <linearGradient id={`${id}face`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".5" stopColor="#eef0f1" />
          <stop offset="1" stopColor="#c3c8cb" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48.500" fill={`url(#${id}ring)`} stroke="#5d3d06" strokeWidth="3" />
      <circle cx="50" cy="50" r="36" fill={`url(#${id}face)`} stroke="#5d3d06" strokeWidth="2" />
      <path
        transform="matrix(.0772 0 0 -.0772 27.700 76)"
        d="M518 565H363Q388 537 400 504H518V395H410Q399 324 353.5 280Q308 236 230 223L421 0H237L60 219V334H147Q240 334 260 395H60V504H254Q224 565 144 565H60V674H518Z"
        fill="#2c3136"
        stroke="none"
      />
    </svg>
  );
}

export function Brand() {
  return (
    <Link className="brand" href="/">
      <Mark /> PennyFlow
    </Link>
  );
}

export type MoneyKind = "in" | "out" | "saved" | "left";

/** Every one stands on a dotted line for the minimum: money landing on it, leaving it, flagged for a goal, or staying above it. */
const shapes: Record<MoneyKind, string> = {
  in: "M12 3v11M7.500 9.500 12 14l4.500-4.500",
  out: "M12 14.500V3.500M7.500 8 12 3.500 16.500 8",
  saved: "M7 14.500V3.500h10L14.500 7l2.500 3.500H7",
  left: "M3.500 5c3.500 0 3.500 8.500 7.500 8.500S15.500 4 20.500 3.500",
};

export function MoneyIcon({ kind, size = 22 }: { kind: MoneyKind; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={shapes[kind]} strokeWidth="2" />
      <path d="M4 20h16.100" strokeWidth="2.250" strokeDasharray="0.1 3.900" />
    </svg>
  );
}

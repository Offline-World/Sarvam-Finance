import Image from "next/image";
import Link from "next/link";

/** The logo: a rupee coin with falling grain and the name. `src/app/icon.svg` is a plainer coin, because a browser tab is too small for the grain. */
export function Mark() {
  return <Image className="mark" src="/brand/mark.svg" alt="" width={56} height={56} loading="eager" />;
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

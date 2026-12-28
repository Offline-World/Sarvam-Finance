import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { daysBetween, type ISODate } from "@/lib/money/dates";
import type { AppView } from "../app/use-app";
import { spreadLabels } from "./spread";
import "./date-line.css";

export interface Stop {
  id: string;
  name: string;
  /** The date, and a word about it: "11 January, held". */
  when: string;
  /** Null when the day never comes. It stands at the end of the line, and its words say so. */
  date: ISODate | null;
  /** Late, held or too early. Its words say it too. */
  trouble?: boolean;
  /** What the chosen way changes. */
  chosen?: boolean;
  /** Where it is in today's plan, if this way moves it. */
  was?: ISODate | null;
  /** Money in goes above the line and money out below. Without it, names take turns. */
  side?: "above" | "below";
}

export interface LineScale {
  from: ISODate;
  to: ISODate;
  /** New years along the line. */
  ticks?: { date: ISODate; label: string }[];
}

/** More names than this would get too narrow to read beside the line, so they become a list. */
const MOST_BESIDE = 7;
/** Space between two names. */
const GAP = 16;

/** The dates of the chosen way on one railway line. On phones, and with many dates, it is a list with the line at its left. */
export function DateLine({ stops: unsorted, scale, t, dateName }: {
  stops: Stop[];
  scale: LineScale;
  t: AppView["t"];
  dateName: (date: ISODate) => string;
}) {
  const stops = unsorted.toSorted((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"));
  if (stops.length === 0) return null;
  const moved = stops.filter(({ was, date }) => was && was !== date);
  const asList = stops.length > MOST_BESIDE;
  return (
    <div className="panel date-line" data-list={asList || undefined}>
      <ol className="date-list" aria-label={t("planDates")}>
        {stops.map((stop) => (
          <li key={stop.id} data-look={lookOf(stop)}>
            <b>{stop.name}</b>
            <span>
              {stop.when}
              {moved.includes(stop) && <small>{t("planNowIs", { a: dateName(stop.was!) })}</small>}
            </span>
          </li>
        ))}
      </ol>
      {!asList && <Rail stops={stops} moved={moved} scale={scale} />}
      {!asList && moved.length > 0 && (
        <p className="date-key" aria-hidden="true">
          <i /> {t("planWasHere")}
        </p>
      )}
    </div>
  );
}

const lookOf = ({ trouble, chosen }: Stop) => (trouble ? "trouble" : chosen ? "chosen" : undefined);

/** The line across a wide screen. The list above says the same in words, so screen readers skip this. */
function Rail({ stops, moved, scale }: { stops: Stop[]; moved: Stop[]; scale: LineScale }) {
  const rail = useRef<HTMLDivElement>(null);
  const placeOf = (date: ISODate | null) =>
    date === null ? 1 : Math.min(1, Math.max(0, daysBetween(scale.from, date) / Math.max(1, daysBetween(scale.from, scale.to))));
  const at = (date: ISODate | null) => ({ "--at": placeOf(date) }) as CSSProperties;

  const sides = { above: [] as Stop[], below: [] as Stop[] };
  stops.forEach((stop, i) => sides[stop.side ?? (i % 2 ? "below" : "above")].push(stop));

  // Names are as wide as their words, which only the browser knows. This runs before anything is painted.
  const words = JSON.stringify([stops, scale]);
  useLayoutEffect(() => {
    const element = rail.current!;
    const place = () => {
      const room = element.clientWidth;
      if (room === 0) return;
      for (const row of element.querySelectorAll<HTMLElement>(".date-names")) {
        const names = [...row.querySelectorAll<HTMLElement>("p")];
        const labels = names.map((name) => ({ at: Number(name.dataset.at) * room, width: name.offsetWidth }));
        const leaders = row.querySelectorAll("line");
        spreadLabels(labels, room, GAP).forEach((left, i) => {
          names[i].style.transform = `translateX(${left}px)`;
          // A name that had to move aside is joined to its dot.
          const { at: dot, width } = labels[i];
          const nearest = Math.min(left + width - GAP, Math.max(left + GAP, dot));
          leaders[i].setAttribute("x1", String(dot));
          leaders[i].setAttribute("x2", String(nearest));
          leaders[i].toggleAttribute("data-moved", dot < left - 1 || dot > left + width + 1);
        });
      }
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(element);
    // A name also changes width when its font arrives.
    element.querySelectorAll(".date-names p").forEach((name) => watch.observe(name));
    return () => watch.disconnect();
  }, [words]);

  const names = (side: "above" | "below") => (
    <div className="date-names" data-side={side} style={{ "--count": Math.max(1, sides[side].length) } as CSSProperties}>
      {sides[side].map((stop) => (
        <p key={stop.id} data-at={placeOf(stop.date)} data-look={lookOf(stop)}>
          <b>{stop.name}</b>
          <span>{stop.when}</span>
        </p>
      ))}
      <svg>
        {sides[side].map((stop) => (
          <line key={stop.id} y1={side === "above" ? "100%" : 0} y2={side === "above" ? 0 : "100%"} />
        ))}
      </svg>
    </div>
  );
  return (
    <div className="date-rail" ref={rail} aria-hidden="true">
      {names("above")}
      <div className="date-track">
        {scale.ticks?.map((tick) => (
          <span key={tick.date} style={at(tick.date)} data-end={placeOf(tick.date) > 0.95 || undefined}>
            {tick.label}
          </span>
        ))}
        {moved.map((stop) => (
          <i key={`was-${stop.id}`} data-look="was" style={at(stop.was!)} />
        ))}
        {stops.map((stop) => (
          <i key={stop.id} data-look={lookOf(stop)} style={at(stop.date)} />
        ))}
      </div>
      {names("below")}
    </div>
  );
}

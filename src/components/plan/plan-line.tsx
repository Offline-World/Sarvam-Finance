import type { CSSProperties } from "react";
import { daysBetween, type ISODate } from "@/lib/money/dates";
import "./plan-line.css";

export interface LineMark {
  id: string;
  date: ISODate;
  letter: string;
  /** Late, or held up. The words beside the line say it too. */
  trouble?: boolean;
}

export interface LineScale {
  from: ISODate;
  to: ISODate;
  /** Upright lines across every plan: new years, or paydays. */
  ticks: { date: ISODate; label: string }[];
}

/** Marks closer than this share of the line would cover each other. */
const TOUCHING = 0.07;

const placeOf = ({ from, to }: LineScale, date: ISODate) => daysBetween(from, date) / daysBetween(from, to);
const at = (place: number) => ({ "--at": place }) as CSSProperties;

/** The first letter of each name. When it is taken, the next one that isn't. */
export function lettersFor(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name, i) => {
    const letters = [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(name)]
      .map(({ segment }) => segment.toUpperCase())
      .filter((letter) => /[\p{L}\p{N}]/u.test(letter));
    const letter = letters.find((one) => !used.has(one)) ?? String(i + 1);
    used.add(letter);
    return letter;
  });
}

/** The dates above the lines. */
export function PlanScale({ scale }: { scale: LineScale }) {
  return (
    <div className="plan-scale" aria-hidden="true">
      <div>
        {scale.ticks.map((tick) => (
          <span key={tick.date} style={at(placeOf(scale, tick.date))}>
            {tick.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Where each mark goes. One that would cover the mark before it hangs under the line. */
function placeMarks(scale: LineScale, marks: LineMark[]) {
  let last = -1;
  return marks
    .toSorted((a, b) => a.date.localeCompare(b.date))
    .map((mark) => {
      const place = placeOf(scale, mark.date);
      const below = place - last < TOUCHING;
      if (!below) last = place;
      return { ...mark, place, below };
    });
}

/** One plan as a railway line. It only repeats what the row says in words, so screen readers skip it. */
export function PlanLine({ scale, marks }: { scale: LineScale; marks: LineMark[] }) {
  const placed = placeMarks(scale, marks);
  return (
    <span className="plan-line" aria-hidden="true">
      <span>
        {scale.ticks.map((tick) => (
          <i key={tick.date} style={at(placeOf(scale, tick.date))} />
        ))}
        {placed.map((mark) => (
          <b key={mark.id} style={at(mark.place)} data-trouble={mark.trouble || undefined} data-below={mark.below || undefined}>
            {mark.letter}
          </b>
        ))}
      </span>
    </span>
  );
}

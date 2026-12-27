/** Where every flap of the board goes. A flap is 1 wide and 2 tall, and everything else is measured against that. */
export const TALL = 2;
export const GAP = 0.09;
const COLUMN_GAP = 1.5;
/** Room for the screws, clear of the flaps. */
export const EDGE = 1;

export type Field = "date" | "name" | "amount" | "status";
interface Part {
  field: Field;
  letters: number;
  /** How many flaps and how many column gaps are to its left. */
  from: number;
  column: number;
  line: number;
}
interface Plan {
  parts: Part[];
  lines: number;
  /** Between the lines of one entry, and between one entry and the next. */
  lineGap: number;
  rowGap: number;
}

const WIDE: Plan = {
  lines: 1, lineGap: 0, rowGap: 0.4,
  parts: [
    { field: "date", letters: 6, from: 0, column: 0, line: 0 },
    { field: "name", letters: 18, from: 6, column: 1, line: 0 },
    { field: "amount", letters: 9, from: 24, column: 2, line: 0 },
    { field: "status", letters: 9, from: 33, column: 3, line: 0 },
  ],
};
/** On a phone each entry is two lines: the name and its amount, then the date and the status in words. */
const NARROW: Plan = {
  lines: 2, lineGap: 0.14, rowGap: 1.1,
  parts: [
    { field: "name", letters: 17, from: 0, column: 0, line: 0 },
    { field: "amount", letters: 9, from: 17, column: 0.5, line: 0 },
    { field: "date", letters: 6, from: 0, column: 0, line: 1 },
    { field: "status", letters: 9, from: 17, column: 0.5, line: 1 },
  ],
};

export interface Flap {
  row: number;
  field: Field;
  /** Which letter of the field, or null for a plate that holds all of it. */
  letter: number | null;
  letters: number;
  width: number;
  x: number;
  y: number;
  now: string;
  next: string;
  /** Still to come, in order. */
  queue: string[];
  /** When the turn under way began. In the future while the flap waits for its place in the wave. */
  began: number;
}

/** `letters` flaps side by side, with the gaps between them. */
export const spanOf = (letters: number) => letters * (1 + GAP) - GAP;

/** Every flap, blank, with the middle of the board at 0, and the size of the whole board. */
export function layOut(narrow: boolean, rowCount: number, plates: boolean) {
  const { parts, lines, lineGap, rowGap } = narrow ? NARROW : WIDE;
  const flaps: Flap[] = [];
  for (let row = 0; row < rowCount; row++)
    for (const { field, letters, from, column, line } of parts) {
      const left = from * (1 + GAP) + column * COLUMN_GAP;
      const y = -row * (lines * TALL + (lines - 1) * lineGap + rowGap) - line * (TALL + lineGap);
      const whole = plates && field !== "amount";
      for (let i = 0; i < (whole ? 1 : letters); i++) {
        const span = whole ? letters : 1;
        const width = spanOf(span);
        const blank = whole ? "" : " ";
        flaps.push({
          row, field, letter: whole ? null : i, letters: span, width,
          x: left + i * (1 + GAP) + width / 2, y, now: blank, next: blank, queue: [], began: 0,
        });
      }
    }
  const right = Math.max(...flaps.map((flap) => flap.x + flap.width / 2));
  const bottom = Math.min(...flaps.map((flap) => flap.y)) - TALL / 2;
  for (const flap of flaps) {
    flap.x -= right / 2;
    flap.y -= (TALL / 2 + bottom) / 2;
  }
  return { flaps, area: { width: right + EDGE * 2, height: TALL / 2 - bottom + EDGE * 2 } };
}

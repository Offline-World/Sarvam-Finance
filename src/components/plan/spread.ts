export interface Label {
  /** Where its dot is, from the left. */
  at: number;
  width: number;
}

/**
 * The left edge of each label on one side of the line, so that none covers another and none leaves the line.
 * Each stays as near its own dot as the others allow. Labels are in order from left to right,
 * and together they must fit in `room`, which the style sheet makes sure of.
 */
export function spreadLabels(labels: Label[], room: number, gap: number): number[] {
  const lefts: number[] = [];
  labels.forEach(({ at, width }, i) => {
    const free = i === 0 ? 0 : lefts[i - 1] + labels[i - 1].width + gap;
    lefts.push(Math.max(free, at - width / 2));
  });
  // Some may have been pushed past the end, so go back and move those, and any in their way, to the left.
  let end = room;
  for (let i = labels.length - 1; i >= 0; i--) {
    lefts[i] = Math.max(0, Math.min(lefts[i], end - labels[i].width));
    end = lefts[i] - gap;
  }
  return lefts;
}

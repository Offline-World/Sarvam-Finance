const sentences = new Intl.Segmenter(undefined, { granularity: "sentence" });
const characters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The zero-based sentence at this playback time, or null when no sentence is playing. */
export function spokenRow(answer: string, duration: number, time: number): number | null {
  if (!Number.isFinite(duration) || !Number.isFinite(time) || time < 0 || time >= duration) return null;

  const lengths = Array.from(sentences.segment(answer), ({ segment }) => segment.trim())
    .filter(Boolean)
    .map((sentence) => Array.from(characters.segment(sentence)).length);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let through = 0;

  for (const [row, length] of lengths.entries()) {
    through += length;
    if (time < (through / total) * duration) return row;
  }
  return null;
}

const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** In letters: how long a breath after punctuation lasts, and the gap between two words. */
const PAUSE = 5;
const GAP = 1;
/** "₹45,000" is said as words, so each digit that isn't zero takes about this many letters, and its unit as many again. */
const PER_DIGIT = 5;
/** Her recordings end with this much silence. */
const TAIL_SECONDS = 0.2;

export const wordsOf = (text: string): string[] => text.split(/\s+/).filter(Boolean);

function length(word: string): number {
  const digits = word.match(/[1-9]/g)?.length ?? 0;
  const said = Array.from(letters.segment(word.replace(/[^\p{L}\p{M}]/gu, ""))).length + (digits > 0 ? (digits + 1) * PER_DIGIT : 0);
  return said + GAP + (/[.,!?।:]["”’]?$/u.test(word) ? PAUSE : 0);
}

/** How many words of a sentence have been started at this playback time. */
export function wordsSaid(text: string, duration: number, time: number): number {
  const lengths = wordsOf(text).map(length);
  // The last breath isn't in the recording.
  const total = lengths.reduce((sum, each) => sum + each, 0) - PAUSE;
  const speech = duration - TAIL_SECONDS;
  if (!(speech > 0) || !(time >= 0)) return 0;
  let before = 0;
  return lengths.filter((each) => {
    const started = (before / total) * speech <= time;
    before += each;
    return started;
  }).length;
}

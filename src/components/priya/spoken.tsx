import { wordsOf } from "@/voice/spoken-words";
import type { Saying } from "./use-voice";

/** How many words to show: all of them, unless she is still to say some. */
export function wordsShown(text: string, saying: Saying | null): number {
  const index = saying?.texts.indexOf(text) ?? -1;
  if (!saying || index < 0 || index < saying.index) return Infinity;
  return index === saying.index ? saying.words : 0;
}

/** Words that appear as she says them. The rest keep their place, so nothing moves, and screen readers get the whole text. */
export function Spoken({ text, saying }: { text: string; saying: Saying | null }) {
  const shown = wordsShown(text, saying);
  if (shown === Infinity) return text;
  return wordsOf(text).map((word, i) => <span key={i} className="priya-word" data-said={i < shown || undefined}>{word} </span>);
}

/** The one sentence she is on, for a read-back that is too long to show whole. */
export function sentenceNow(text: string, words: number): { text: string; words: number } {
  let before = 0;
  const all = text.split(/(?<=[.?!।])\s+/);
  for (const each of all) {
    const count = wordsOf(each).length;
    if (words <= before + count) return { text: each, words: words - before };
    before += count;
  }
  return { text: all.at(-1) ?? "", words: Infinity };
}

/** The read-back as she says it, one sentence at a time. */
export function Caption({ saying: { texts, index, words } }: { saying: Saying }) {
  const now = sentenceNow(texts[index], words);
  return <Spoken text={now.text} saying={{ texts: [now.text], index: 0, words: now.words }} />;
}

import { useEffect, useMemo, useState } from "react";
import { hasText, inOwnScript, loadText, ownWordsIn, sampleQuestionIn, type Language } from "@/i18n";
import { LANGUAGES } from "@/i18n/languages";
import type { ShownRole } from "@/lib/money/roles";
import { withShownNames } from "../app/sample-names";
import { updateIn, type AppState, type TranslatedTurn, type Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import { answerInWords } from "./plan-question";

/** The first letter of each language's own block. Marathi shares Hindi's. */
const LETTERS: [Language, RegExp][] = [
  ["hi", /[\u0900-\u097F]/], ["bn", /[\u0980-\u09FF]/], ["pa", /[\u0A00-\u0A7F]/], ["gu", /[\u0A80-\u0AFF]/], ["or", /[\u0B00-\u0B7F]/],
  ["ta", /[\u0B80-\u0BFF]/], ["te", /[\u0C00-\u0C7F]/], ["kn", /[\u0C80-\u0CFF]/], ["ml", /[\u0D00-\u0D7F]/],
];

/** What a message is written in. Someone can type another language than the page is in. */
export function writtenIn(text: string, page?: Language): Language {
  const found = LETTERS.find(([, letters]) => letters.test(text))?.[0] ?? "en";
  return found === "hi" && page === "mr" ? "mr" : found;
}

interface Shown {
  turn: Turn;
  /** What only the server can translate. */
  question?: boolean;
  reply?: boolean;
}

/** One question and its answer in the page's language, as far as that can be done without asking the server. */
export function shownTurn(turn: Turn, { role, mode }: Pick<AppState, "role" | "mode">, language: Language): Shown {
  const saved = turn.translated?.[language];
  const askedIn = turn.language ?? turn.reply?.language ?? writtenIn(turn.question);
  const question = askedIn === language || !/\p{L}/u.test(turn.question) ? turn.question
    : sampleQuestionIn(role, turn.question, language) ?? ownWordsIn(turn.question, askedIn, language) ?? saved?.question;
  const shown = { ...turn, question: inOwnScript(question ?? turn.question, language) };
  const needs = question === undefined && { question: true };

  const { reply } = turn;
  if (!reply || reply.language === language || reply.askedOn === language)
    return { turn: reply ? { ...shown, reply: { ...reply, text: inOwnScript(reply.text, reply.language) } } : shown, ...needs };
  // Our own sentences are written again from the same numbers.
  if (turn.readBy === "words") {
    const again = answerInWords(turn.question, { state: withShownNames(turn.state, mode, language), language, turns: [], mentioned: [] }).reply;
    if (again) return { turn: { ...shown, reply: again }, ...needs };
  }
  if (saved?.reply?.from === reply.text)
    return { turn: { ...shown, reply: { ...reply, language, text: inOwnScript(saved.reply.text, language), speech: saved.reply.speech } }, ...needs };
  // A card has a reason of its own to show until then. An answer in words has nothing else.
  return { turn: turn.result.tool === "message" ? shown : { ...shown, reply: undefined }, ...needs, reply: true };
}

/** Null when it can't be translated now. */
async function askFor(text: string, from: Language, to: Language, signal: AbortSignal, speech?: string): Promise<{ text: string; speech?: string } | null> {
  const response = await fetch("/api/agent/translate", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal, body: JSON.stringify({ text, from, to, speech }),
  }).catch((error) => {
    if (!signal.aborted) console.warn("A message couldn't be sent to be translated", error);
    return null;
  });
  const answer = response?.ok ? await response.json().catch(() => null) : null;
  return typeof answer?.text === "string" ? answer : null;
}

/** The chat in the page's language. Messages are translated newest first, and each translation is kept. */
export function useShownTurns({ app, language }: AppView, workingId?: string, only?: string | null): { turns: Turn[]; someLeft: boolean } {
  const { role } = app;
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  const [loaded, setLoaded] = useState(0);
  const languages = app.turns.flatMap((turn) => (turn.language && !hasText(turn.language) ? [turn.language] : [])).join(" ");
  useEffect(() => {
    if (languages) void Promise.all(LANGUAGES.filter((one) => languages.split(" ").includes(one)).map(loadText)).then(() => setLoaded((n) => n + 1));
  }, [languages]);
  const shown = useMemo(
    () => app.turns.map((turn) => shownTurn(turn, app, language)),
    // The words a button wrote can only be found once its language is here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [app, language, loaded],
  );
  const waiting = shown.filter((one) => (one.question || one.reply) && one.turn.id !== workingId && (only === undefined || one.turn.id === only));
  const name = (id: string) => `${id} ${language}`;
  const next = languages && loaded === 0 ? undefined : waiting.findLast(({ turn }) => !failed.has(name(turn.id)));
  const nextId = next?.turn.id;
  const needs = `${next?.question ?? ""} ${next?.reply ?? ""}`;
  const original = app.turns.find(({ id }) => id === nextId);
  const source = original && JSON.stringify([original.question, original.reply?.text]);
  useEffect(() => {
    if (!original) return;
    const work = new AbortController();
    void translateTurn(original, role, language, needs, work.signal).then((all) => {
      if (!all && !work.signal.aborted) setFailed((ids) => new Set(ids).add(`${original.id} ${language}`));
    });
    return () => work.abort();
    // Only when the message itself changes, not each time something else in the app is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nextId, source, needs, language, role]);
  return { turns: shown.map(({ turn }) => turn), someLeft: waiting.length > 0 && waiting.every(({ turn }) => failed.has(name(turn.id))) };
}

/** False when some of it couldn't be translated. */
async function translateTurn(turn: Turn, role: ShownRole, to: Language, needs: string, signal: AbortSignal): Promise<boolean> {
  const { id, question, reply } = turn;
  const [needsQuestion, needsReply] = needs.split(" ").map(Boolean);
  const [asked, answered] = await Promise.all([
    needsQuestion ? askFor(question, writtenIn(question, turn.language), to, signal) : null,
    needsReply && reply ? askFor(reply.text, reply.language, to, signal, reply.speech) : null,
  ]);
  if (signal.aborted) return false;
  if (asked || answered)
    updateIn(role, (draft) => {
      const saved = draft.turns.find((one) => one.id === id);
      if (!saved) return;
      const now: TranslatedTurn = { ...saved.translated?.[to] };
      if (asked) now.question = asked.text;
      if (answered && saved.reply?.text === reply!.text) now.reply = { from: reply!.text, text: answered.text, speech: answered.speech };
      saved.translated = { ...saved.translated, [to]: now };
    });
  return (!needsQuestion || asked !== null) && (!needsReply || answered !== null);
}

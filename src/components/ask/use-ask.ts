import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "@/i18n/languages";
import type { MessageKey } from "@/i18n/messages";
import { newId, getApp, update, updateIn, type Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import type { Mention } from "./mentions";
import { askServer, type CardEvent, type Stage } from "./live";
import { answerInWords } from "./plan-question";
import type { Understood } from "./understand";
import { voiceCheckLines } from "./voice-check-lines";

const stages: Stage[] = ["understanding", "calculating"];

export interface VoiceCheck {
  id: string;
  question: string;
  lines: string[];
  accept: () => void;
  change: () => void;
}

/** Sends questions to the AI and keeps the answers. One question at a time. */
export function useAsk(view: AppView, items: Mention[]) {
  const { state, savedState } = view;
  const [check, setCheck] = useState<VoiceCheck | null>(null);
  const [working, setWorking] = useState<{ id: string; stage?: Stage } | null>(null);
  /** Questions that arrived after the demo's AI credit ran out. After a reload, the page only says AI wasn't available. */
  const [overLimit, setOverLimit] = useState<ReadonlySet<string>>(new Set());
  const request = useRef<AbortController | null>(null);
  const stop = useCallback(() => request.current?.abort(), []);
  useEffect(() => stop, [stop, view.app.role]);

  const answer = async (id: string, question: string, mentions: string[], transcript?: string, language = view.language) => {
    const work = (request.current = new AbortController());
    const app = getApp();
    const at = app.turns.findIndex((turn) => turn.id === id);
    const before = app.turns.slice(0, at);
    setWorking({ id });
    const confirmCard = (card: CardEvent) => {
      work.signal.throwIfAborted();
      const lines = voiceCheckLines(card, { state, orders: app.orders }, view);
      if (!lines.length || transcript === undefined) return;
      return new Promise<void>((resolve) => {
        const resume = () => {
          work.signal.removeEventListener("abort", resume);
          setCheck(null);
          resolve();
        };
        work.signal.addEventListener("abort", resume, { once: true });
        setCheck({
          id, question: transcript, lines, accept: resume,
          change: () => {
            work.abort();
            updateIn(app.role, (draft) => { draft.turns = draft.turns.filter((turn) => turn.id !== id); });
          },
        });
      });
    };
    try {
      const answered = await askServer(
        { turnId: id, text: question, app, language, state: savedState, mentions, before },
        work.signal,
        (stage) => setWorking({ id, stage }),
        transcript === undefined ? undefined : confirmCard,
      );
      if (work.signal.aborted) return;
      if (answered === "limitReached") setOverLimit((ids) => new Set(ids).add(id));
      const change: Partial<Turn> = typeof answered === "object"
        ? { ...answered, ...(answered.reply && language !== view.language && { reply: { ...answered.reply, askedOn: view.language } }), readBy: "ai" }
        : { ...readWords(question, mentions, before), readBy: "words" };
      if (change.result?.tool === "failed" && transcript !== undefined) change.result.transcript = transcript;
      updateIn(app.role, (draft) => {
        const turn = draft.turns.find((item) => item.id === id);
        if (turn) Object.assign(turn, change);
      });
      return id;
    } catch (error) {
      // Stopped by the person, or they left the page. The question stays with a button to try again.
      if (!work.signal.aborted) throw error;
    } finally {
      request.current = null;
      setWorking(null);
    }
  };

  const readWords = (question: string, mentions: string[], turns: Turn[]) =>
    answerInWords(question, { state, language: view.language, turns, mentioned: items.filter((item) => mentions.includes(item.id)) });

  /**
   * `given` is the answer to a button, which needs no reading. `language` is for an answer in another language
   * than the page. Gives the question's ID once it has an answer.
   */
  const ask = async (question: string, mentions: string[], given?: Understood, transcript?: string, language?: Language): Promise<string | undefined> => {
    if (request.current) return;
    const id = newId();
    const read = given ?? readWords(question, mentions, []).result;
    // The agent has no tool for one bill, so a tagged bill is always shown from here.
    const local = given || read.tool === "bill" ? read : undefined;
    update((draft) => {
      // Until an answer arrives this counts as interrupted, so a reload in between can offer to try again.
      const result = local ?? { tool: "failed", code: "interrupted", canRetry: true, transcript };
      draft.turns.push({ id, question, mentions, state: savedState, result, language: view.language });
    });
    return local ? id : answer(id, question, mentions, transcript, language);
  };

  const retry = async ({ id, question, mentions, result }: Turn): Promise<string | undefined> => {
    if (request.current) return;
    update((draft) => {
      Object.assign(draft.turns.find((turn) => turn.id === id)!, { state: savedState, reply: undefined, readBy: undefined });
    });
    return answer(id, question, mentions, result.tool === "failed" ? result.transcript : undefined);
  };

  const reached = working ? stages.slice(0, stages.indexOf(working.stage ?? "understanding") + 1) : [];
  return {
    ask,
    retry,
    stop,
    check,
    workingId: working?.id,
    workingStage: working?.stage,
    overLimit,
    /** What the server has started on so far. */
    reached: reached.map((stage): MessageKey => `status.${stage}`),
  };
}

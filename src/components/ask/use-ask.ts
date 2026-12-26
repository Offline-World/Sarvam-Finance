import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageKey } from "@/i18n/messages";
import { newId, getApp, update, type Turn } from "../app/store";
import type { AppView } from "../app/use-app";
import type { Mention } from "../reactbits/MentionDeck";
import { askServer, type Stage } from "./live";
import { understand, type Understood } from "./understand";

const stages: Stage[] = ["understanding", "calculating"];

/** Sends questions to the AI and keeps the answers. One question at a time. */
export function useAsk({ state }: AppView, items: Mention[]) {
  const [working, setWorking] = useState<{ id: string; stage: Stage } | null>(null);
  const request = useRef<AbortController | null>(null);
  const stop = useCallback(() => request.current?.abort(), []);
  useEffect(() => stop, [stop]);

  const answer = async (id: string, question: string, mentions: string[]) => {
    const work = (request.current = new AbortController());
    const app = getApp();
    const at = app.turns.findIndex((turn) => turn.id === id);
    const before = app.turns.slice(0, at);
    const about = items.filter((item) => mentions.includes(item.id) && !question.includes(item.name));
    const text = about.length > 0 ? `${question}\n(About: ${about.map((item) => item.name).join(", ")})` : question;
    setWorking({ id, stage: "understanding" });
    try {
      const answered = await askServer({ turnId: id, text, app, state, previous: before.at(-1) }, work.signal, (stage) =>
        setWorking({ id, stage }),
      );
      if (work.signal.aborted) return;
      const change: Partial<Turn> = answered
        ? { ...answered, readBy: "ai" }
        : { result: readWords(question, mentions, before), readBy: "words" };
      update((draft) => {
        const turn = draft.turns.find((item) => item.id === id);
        if (turn) Object.assign(turn, change);
      });
    } catch (error) {
      // Stopped by the person, or they left the page. The question stays with a button to try again.
      if (!work.signal.aborted) throw error;
    } finally {
      request.current = null;
      setWorking(null);
    }
  };

  const readWords = (question: string, mentions: string[], turns: Turn[]) =>
    understand(question, { today: state.today, turns, mentioned: items.filter((item) => mentions.includes(item.id)) });

  /** `given` is the answer to a button, which needs no reading. */
  const ask = (question: string, mentions: string[], given?: Understood) => {
    if (request.current) return;
    const id = newId();
    const read = given ?? readWords(question, mentions, []);
    // The agent has no tool for one bill, so a tagged bill is always shown from here.
    const local = given || read.tool === "bill" ? read : undefined;
    update((draft) => {
      // Until an answer arrives this counts as interrupted, so a reload in between can offer to try again.
      const result = local ?? { tool: "failed", code: "interrupted", canRetry: true };
      draft.turns.push({ id, question, mentions, state, result });
    });
    if (!local) void answer(id, question, mentions);
  };

  const retry = ({ id, question, mentions }: Turn) => {
    if (request.current) return;
    update((draft) => {
      Object.assign(draft.turns.find((turn) => turn.id === id)!, { state, reply: undefined, readBy: undefined });
    });
    void answer(id, question, mentions);
  };

  const reached = working ? stages.slice(0, stages.indexOf(working.stage) + 1) : [];
  return {
    ask,
    retry,
    stop,
    workingId: working?.id,
    /** What the server has started on so far. */
    reached: reached.map((stage): MessageKey => `status.${stage}`),
  };
}

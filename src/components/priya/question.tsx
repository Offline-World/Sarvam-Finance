import { Mic01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { translate } from "@/i18n/translate";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { Spoken, wordsShown } from "./spoken";
import type { Reply } from "./use-reply";
import type { Saying } from "./use-voice";

interface QuestionProps {
  view: AppView;
  title: string;
  intro?: string;
  hint?: string;
  reply: Reply;
  /** What she is saying, so that words don't appear before she says them. */
  saying: Saying | null;
  /** Waiting for something other than the microphone, such as an answer landing on the board. */
  waiting?: boolean;
  onAnswer: (text: string) => void;
  onSkip?: () => void;
  /** Buttons to answer with, in place of typing. */
  children?: ReactNode;
}

/** One question. Speaking and typing are both always there, so no microphone or AI never ends the conversation. */
export function Question({ view: { t, language }, title, intro, hint, reply, saying, waiting, onAnswer, onSkip, children }: QuestionProps) {
  const { recording, heard, typed } = reply;
  const top = useRef<HTMLDivElement>(null);
  // On a phone the board is below, and a line tapped there asks its question up here.
  useEffect(() => {
    top.current?.closest("dialog")?.scrollTo({ top: 0 });
  }, [title]);
  const busy = waiting || reply.understanding;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim() && !busy && !recording) onAnswer(typed);
  };
  const speak = async () => {
    const text = await reply.listen();
    if (text !== undefined) onAnswer(text);
  };
  return (
    <>
      <div ref={top} aria-live="polite">
        {intro && <p><Spoken text={intro} saying={saying} /></p>}
        <h2><Spoken text={title} saying={saying} /></h2>
      </div>
      <button type="button" className="priya-mic" aria-pressed={recording} disabled={busy} onClick={() => void speak()}>
        <HugeiconsIcon icon={recording ? StopIcon : Mic01Icon} size={26} strokeWidth={2} aria-hidden="true" />
        {recording ? translate(language, "action.stop") : t("priyaAnswer")}
      </button>
      <p className="priya-heard" role="status">
        {reply.problem ? <Spoken text={reply.problem} saying={saying} />
          : heard ? `“${heard}”`
          : reply.note || <span className="priya-word" data-said={wordsShown(title, saying) === Infinity || undefined}>{hint && <Spoken text={hint} saying={saying} />}</span>}
      </p>
      {children || (
        <form onSubmit={submit}>
          <input value={typed} aria-label={t("priyaOr")} placeholder={t("priyaOr")} autoComplete="off" onChange={(event) => reply.setTyped(event.target.value)} />
          <Button type="submit" disabled={!typed.trim() || busy || recording}>{t("priyaNext")}</Button>
        </form>
      )}
      {onSkip && <Button look="link" disabled={busy || recording} onClick={onSkip}>{t("priyaSkip")}</Button>}
    </>
  );
}

/** One line on the board. */
export function Row({ label, value, onChange }: { label: string; value: string; onChange?: () => void }) {
  const words = <><span>{label}</span> <b>{value || "···"}</b></>;
  return onChange ? <button type="button" onClick={onChange}>{words}</button> : <div>{words}</div>;
}

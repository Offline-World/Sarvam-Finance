import { useEffect, useRef, useState } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { getApp, update } from "../app/store";
import { Button, Dialog } from "../app/ui";
import type { AppView } from "../app/use-app";
import { apply, linesOf, readChange, readNew, readYes, saferSaving, type Change, type Target } from "./change";
import { Face } from "./face";
import { readAmount, saysMinus, withoutMinus } from "./heard";
import type { Given } from "./plan";
import { Question, Row } from "./question";
import { sentence, type SpokenRequest } from "./readback";
import { useReply } from "./use-reply";
import { useVoice } from "./use-voice";

/** An example that fits the person: the recorded opening line speaks of a salary. */
const HINTS: Record<AppView["app"]["role"], TextKey> = { me: "priyaWhatHint", delivery: "hintRider", business: "hintShop" };

type Stage =
  | { at: "what"; done: boolean }
  | { at: "much"; target: Target }
  | { at: "right"; change: Change }
  | { at: "safer"; now: number; to: number };

const idOf = (target: Target) => (target.kind === "new" ? undefined : target.id);

/** For a plan that is already there: say or tap what changed, see it, and only that one thing is changed. */
export function Edit({ view, onClose, onManual, onDone = onClose }: {
  view: AppView;
  onClose: () => void;
  onManual: (given: Given) => void;
  /** After "That's all", when it should do more than close. */
  onDone?: () => void;
}) {
  const { app, t, language } = view;
  const [stage, setStage] = useState<Stage>({ at: "what", done: false });
  const [changed, setChanged] = useState<string>();
  /** They chose to keep a saving that isn't safe, so it isn't asked again. */
  const [declined, setDeclined] = useState(false);
  const { say, sayNumbers, speaking, saying, stop } = useVoice(language, [t("priyaWhat")]);
  const reply = useReply(language, stop);
  const lines = linesOf(app, language);
  /** A change said with a minus, until they say whether they meant it without. */
  const meant = useRef<Change>(undefined);

  useEffect(() => {
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => void (app.role === "me" ? say("edit", t("priyaWhat"), t("priyaAloudWhat")) : say("change", t("priyaWhat"))));
    return () => clearTimeout(hello);
    // Said once, when she opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const titleOf = (stage: Stage): string => {
    if (stage.at === "what") return t(stage.done ? "priyaMore" : "priyaWhat");
    if (stage.at === "much") return t("priyaMuch", { n: stage.target.name });
    if (stage.at === "safer") return t("priyaSafeSaving", { a: formatMoney(stage.now), b: formatMoney(stage.to) });
    const { change } = stage;
    const n = change.target.name;
    if ("remove" in change) return t(change.target.kind === "goal" ? "priyaRemoveGoal" : "priyaRemove", { n, a: formatMoney(change.target.amount) });
    if (change.target.kind === "new") return t("priyaAdd", { n, a: formatMoney(change.to) });
    return t("priyaChangeTo", { n, a: formatMoney(change.target.amount), b: formatMoney(change.to) });
  };
  const go = (next: Stage) => {
    meant.current = undefined;
    reply.clear();
    setStage(next);
  };
  const more = () => {
    go({ at: "what", done: true });
    void say("more", t("priyaMore"));
  };
  const howMuch = (target: Target) => {
    go({ at: "much", target });
    void say("much", t("priyaMuch", { n: target.name }));
  };
  const confirm = (change: Change) => {
    // It already is that amount.
    if ("to" in change && change.target.kind !== "new" && change.to === change.target.amount) return more();
    const next: Stage = { at: "right", change };
    go(next);
    if ("to" in change && change.target.kind !== "new" && change.target.amount >= 0) {
      const request: SpokenRequest = { kind: "change", language, from: Math.round(change.target.amount), to: Math.round(change.to) };
      void sayNumbers(request, titleOf(next), sentence(request));
    } else void say("right", t("priyaIsRight"));
  };
  const unclear = () => {
    reply.setProblem(t(stage.at === "what" ? "priyaWhich" : "priyaUnsure"));
    if (stage.at === "what") void say("which", t("priyaWhich"));
    else void say("unsure", t("priyaUnsure"));
  };

  const save = (change: Change) => {
    update((draft) => apply(draft, change), t("saved"));
    const now = getApp();
    setChanged(change.target.kind === "new" ? now.core.recurring.at(-1)?.id : change.target.id);
    const safer = declined ? null : saferSaving(now);
    if (!safer) return more();
    go({ at: "safer", ...safer });
    void sayNumbers({ kind: "safer", language, from: Math.round(safer.now), to: Math.round(safer.to) }, t("priyaSafeSaving", { a: formatMoney(safer.now), b: formatMoney(safer.to) }));
  };
  const lower = (to: number) => {
    update((draft) => {
      draft.core.monthlySaving = to;
    }, t("saved"));
    setChanged("saving");
    more();
  };
  const keep = () => {
    setDeclined(true);
    more();
  };

  /** "-10,000" isn't an amount they can have here, so she asks whether they meant 10,000. False when there is nothing to ask. */
  const askMinus = (text: string): boolean => {
    if (stage.at === "safer" || !saysMinus(text)) return false;
    const said = withoutMinus(text);
    const amount = readAmount(said);
    const read = stage.at === "what" ? readChange(said, lines, language) : null;
    const change = stage.at === "what"
      ? (read && "change" in read ? read.change : null)
      : readNew(said, stage.at === "much" ? stage.target : stage.change.target, lines, language);
    if (typeof amount !== "number" || !change || !("to" in change)) return false;
    meant.current = change;
    const request: SpokenRequest = { kind: "minus", language, amount };
    reply.setTyped("");
    reply.setProblem(sentence(request));
    void sayNumbers(request, sentence(request));
    return true;
  };

  const answer = (text: string) => {
    reply.show(text);
    const wanted = meant.current;
    meant.current = undefined;
    // They still see the old and the new amount before anything is saved.
    if (wanted && readYes(text)) return confirm(wanted);
    if (askMinus(text)) return;
    if (stage.at === "safer") {
      const yes = readYes(text);
      return yes === null ? unclear() : yes ? lower(stage.to) : keep();
    }
    if (stage.at === "what") {
      const meant = readChange(text, lines, language);
      if (meant) return "change" in meant ? confirm(meant.change) : howMuch(meant.needsAmount);
      // "No, that's all" to "Anything else?"
      return (stage.done || changed !== undefined) && readYes(text) === false ? onDone() : unclear();
    }
    const target = stage.at === "much" ? stage.target : stage.change.target;
    // A correction, such as "no, 12,500", or a different line altogether.
    const next = readNew(text, target, lines, language);
    if (next) return confirm(next);
    const yes = stage.at === "right" ? readYes(text) : null;
    if (yes === null || stage.at !== "right") return unclear();
    return yes ? save(stage.change) : howMuch(target);
  };

  const now = stage.at === "much" ? idOf(stage.target) : stage.at === "right" ? idOf(stage.change.target) : stage.at === "safer" ? "saving" : undefined;
  const waiting = reply.recording || reply.understanding;

  return (
    <Dialog onClose={onClose} label={t("priyaEdit")} wide>
      <div className="priya">
        <div className="priya-talk">
          <Face t={t} speaking={speaking} />
          <Question
            view={view}
            title={titleOf(stage)}
            hint={stage.at === "what" ? t(HINTS[app.role]) : stage.at === "right" ? t("priyaIsRight") : ""}
            reply={reply}
            saying={saying}
            onAnswer={answer}
          >
            {stage.at === "right" ? (
              <div className="row">
                <Button look="main" disabled={waiting} onClick={() => save(stage.change)}>{t("priyaDo")}</Button>
                <Button disabled={waiting} onClick={() => go({ at: "what", done: false })}>{t("priyaNo")}</Button>
              </div>
            ) : stage.at === "safer" && (
              <div className="row">
                <Button look="main" disabled={waiting} onClick={() => lower(stage.to)}>{t("priyaDo")}</Button>
                <Button disabled={waiting} onClick={keep}>{t("priyaKeepSaving")}</Button>
              </div>
            )}
          </Question>
        </div>
        <div className="priya-plan">
          <ul>
            {lines.map((line) => (
              <li key={`${line.kind} ${line.id}`} data-now={now === line.id || undefined} data-new={(stage.at === "what" && changed === line.id) || undefined}>
                <Row label={line.name} value={formatMoney(line.amount)} onChange={waiting ? undefined : () => howMuch(line)} />
              </li>
            ))}
          </ul>
          <Button look="main" onClick={onDone}>{t("priyaFinish")}</Button>
        </div>
        <Button className="priya-manual" onClick={() => onManual({})}>{t("priyaManual")}</Button>
      </div>
    </Dialog>
  );
}

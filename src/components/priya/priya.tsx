"use client";

import { Mic01Icon, StopIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatDate, formatMoney, type TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import { unlockPlayer } from "@/voice/player";
import { ownApp } from "../app/own-numbers";
import { replaceApp } from "../app/store";
import { Button, Dialog } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { useDictation } from "../ask/use-dictation";
import { Face } from "./face";
import { readAmount, readDay, readGoal, readSpending } from "./heard";
import { arrival, goalDate, MINIMUM, offerFor, planFrom, SKIPPED, STEPS, type Answers, type Offer, type Step } from "./plan";
import { SPENDING, spendingName } from "./readback";
import { useVoice, type Line } from "./use-voice";
import "./priya.css";

const QUESTIONS: Record<Step, TextKey> = {
  pay: "priyaQ1", payday: "priyaQ2", balance: "priyaQ3", rent: "priyaQ4", emi: "priyaQ5", groceries: "priyaQ6", transport: "priyaQ7",
  eatingOut: "priyaQ8", otherSpending: "priyaQ9", goal: "priyaQ10",
};
const LABELS: Record<Exclude<Step, Spending>, TextKey> = {
  pay: "ownSalary", payday: "priyaDate", balance: "priyaBank", rent: "billRent", emi: "priyaEmis", goal: "priyaFor",
};
type Spending = (typeof SPENDING)[number];
const isSpending = (step: Step): step is Spending => (SPENDING as readonly Step[]).includes(step);
/** Long enough to see the answer land on the board before the next question. */
const LAND_MS = 1_100;

type Given = Partial<Answers>;
type Stage = { at: "ask"; step: Step } | { at: "offer"; offer: Offer } | { at: "check" };

/** The answer to one question, or undefined when it isn't clear. */
function understood(step: Step, text: string): Given | undefined {
  if (step === "goal") {
    const goal = readGoal(text);
    return goal === null ? undefined : { goal: goal === "none" ? null : goal };
  }
  if (step === "payday") {
    const payday = readDay(text);
    return payday === null ? undefined : { payday };
  }
  const amount = isSpending(step) ? readSpending(text) : readAmount(text);
  if (amount === null || (amount === "none" && step === "pay")) return undefined;
  return { [step]: amount === "none" ? 0 : amount };
}

export function Priya({ onClose }: { onClose: () => void }) {
  const view = useApp();
  return view && <Talk view={view} onClose={onClose} />;
}

/** A few questions, a monthly amount for the goal, then everything read back. Nothing is saved before the last button. */
function Talk({ view, onClose }: { view: AppView; onClose: () => void }) {
  const { app, t, language } = view;
  const router = useRouter();
  const [given, setGiven] = useState<Given>({});
  const [stage, setStage] = useState<Stage>({ at: "ask", step: "pay" });
  /** Changing one answer from the read-back, so the rest aren't asked again. */
  const [changing, setChanging] = useState(false);
  const [heard, setHeard] = useState("");
  const [problem, setProblem] = useState("");
  const [typed, setTyped] = useState("");
  const [recording, setRecording] = useState(false);
  const [landing, setLanding] = useState(false);
  const dictation = useDictation(language, { short: true });
  const { say, sayNumbers, speaking, stop } = useVoice(language);
  const here = useRef(true);
  const next = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    here.current = true;
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => void say("hello"));
    return () => {
      here.current = false;
      clearTimeout(hello);
      clearTimeout(next.current);
    };
    // Said once, when she opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ask = (step: Step) => {
    setStage({ at: "ask", step });
    void say(`q${STEPS.indexOf(step) + 1}` as Line);
  };
  const check = (all: Answers) => {
    setChanging(false);
    setStage({ at: "check" });
    void sayNumbers({
      kind: "check", language, pay: all.pay, payday: all.payday, balance: all.balance, rent: all.rent, emi: all.emi,
      groceries: all.groceries, transport: all.transport, eatingOut: all.eatingOut, otherSpending: all.otherSpending,
      goal: all.goal && { cost: all.goal.cost, by: goalDate() }, saving: all.saving, minimum: MINIMUM,
    });
  };
  /** Every answer changes how much is safe to save, so the offer is worked out again. */
  const propose = (all: Answers) => {
    const offer = offerFor(all, language);
    if (!offer) {
      // Nothing to save for, so nothing is set aside each month.
      const done = { ...all, saving: 0 };
      setGiven(done);
      return check(done);
    }
    setStage({ at: "offer", offer });
    const by = offer.amount > 0 ? arrival({ ...all, saving: offer.amount }, language) : null;
    if (by) void sayNumbers({ kind: "offer", language, amount: offer.amount, less: offer.less, by });
  };

  const accept = (step: Step, answer: Given) => {
    const all = { ...given, ...answer };
    setGiven(all);
    dictation.clear();
    setProblem("");
    setTyped("");
    setLanding(true);
    next.current = setTimeout(() => {
      setLanding(false);
      setHeard("");
      const following = STEPS[STEPS.indexOf(step) + 1];
      if (following && !changing) ask(following);
      else propose({ saving: 0, ...all } as Answers);
    }, LAND_MS);
  };
  const answer = (step: Step, text: string) => {
    dictation.clear();
    setHeard(text);
    const read = understood(step, text);
    if (read) return accept(step, read);
    setProblem(t("priyaUnsure"));
    void say("unsure");
  };

  const speak = async (step: Step) => {
    if (recording) return dictation.stop();
    stop();
    // The next question comes after the answer is written down, long after this tap.
    unlockPlayer();
    setProblem("");
    setHeard("");
    setRecording(true);
    const reply = await dictation.start();
    if (!here.current) return;
    setRecording(false);
    // Without a reply, the reason stays on screen: nothing was heard, or there is no microphone.
    if (!reply) return;
    dictation.clear();
    answer(step, reply.text);
  };

  const save = (all: Answers) => {
    const plan = planFrom(all, language);
    if ("error" in plan) return setProblem(t(plan.error));
    stop();
    replaceApp(ownApp(app, plan.core), t("ownDone"));
    onClose();
    router.push("/today");
  };

  const value = (step: Step): string => {
    const answer = given[step];
    if (answer === undefined) return "";
    if (step === "goal") return given.goal ? `${given.goal.name || t("priyaGoal")}, ${formatMoney(given.goal.cost)}` : t("priyaNone");
    if (step === "payday") return String(answer);
    return answer === 0 && step !== "balance" ? t("priyaNone") : formatMoney(answer as number);
  };

  const checking = stage.at === "check";
  const busy = landing || (!recording && dictation.stage === "status.understanding");
  const title =
    stage.at === "ask" ? t(QUESTIONS[stage.step])
    : stage.at === "check" ? t("priyaCheck")
    : null;

  return (
    <Dialog onClose={onClose} label={t("priyaTalk")} wide>
      <div className="priya">
        <div className="priya-talk">
          <Face t={t} speaking={speaking} />
          {stage.at === "ask" && (
            <Question
              key={stage.step}
              view={view}
              title={title!}
              intro={stage.step === "pay" && given.pay === undefined ? t("priyaHello") : ""}
              heard={heard}
              hint={isSpending(stage.step) ? t("priyaPerDay") : ""}
              problem={problem || (dictation.stage?.startsWith("error.") ? (dictation.note ?? "") : "")}
              note={dictation.stage?.startsWith("error.") ? "" : (dictation.note ?? "")}
              recording={recording}
              busy={busy}
              typed={typed}
              onType={setTyped}
              onSpeak={() => void speak(stage.step)}
              onSubmit={() => answer(stage.step, typed)}
              onSkip={stage.step in SKIPPED ? () => accept(stage.step, { [stage.step]: SKIPPED[stage.step as keyof typeof SKIPPED] }) : undefined}
            />
          )}
          {stage.at === "offer" && (
            <Saving view={view} answers={{ saving: 0, ...given } as Answers} offer={stage.offer} onSave={(saving) => {
              const all = { ...given, saving } as Answers;
              setGiven(all);
              check(all);
            }} />
          )}
          {checking && (
            <>
              <h2>{title}</h2>
              <Button look="main" onClick={() => save(given as Answers)}>{t("priyaRight")}</Button>
              {problem && <p role="alert">{problem}</p>}
            </>
          )}
        </div>
        <div className="priya-plan">
          <ul>
            {STEPS.map((step) => (
              <li key={step} data-now={(stage.at === "ask" && stage.step === step) || undefined} data-new={(landing && stage.at === "ask" && stage.step === step) || undefined}>
                <Row label={isSpending(step) ? spendingName(step, language) : t(LABELS[step])} value={value(step)} onChange={checking ? () => {
                  setChanging(true);
                  ask(step);
                } : undefined} />
              </li>
            ))}
            {given.goal && given.saving !== undefined && (
              <li>
                <Row label={t("ownSaving")} value={formatMoney(given.saving)} onChange={checking ? () => propose(given as Answers) : undefined} />
              </li>
            )}
            {checking && <li><Row label={t("minKeep")} value={formatMoney(MINIMUM)} /></li>}
          </ul>
          <p className="muted small">{t("priyaPrivate")}</p>
          <Button look="link" onClick={onClose}>{t("cancel")}</Button>
        </div>
      </div>
    </Dialog>
  );
}

function Row({ label, value, onChange }: { label: string; value: string; onChange?: () => void }) {
  const words = <><span>{label}</span> <b>{value || "···"}</b></>;
  return onChange ? <button type="button" onClick={onChange}>{words}</button> : <div>{words}</div>;
}

interface QuestionProps {
  view: AppView;
  title: string;
  intro: string;
  heard: string;
  hint: string;
  problem: string;
  note: string;
  recording: boolean;
  busy: boolean;
  typed: string;
  onType: (text: string) => void;
  onSpeak: () => void;
  onSubmit: () => void;
  onSkip?: () => void;
}

/** One question. Speaking and typing are both always there, so no microphone or AI never ends the conversation. */
function Question({ view: { t, language }, title, intro, heard, hint, problem, note, recording, busy, typed, onType, onSpeak, onSubmit, onSkip }: QuestionProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim() && !busy && !recording) onSubmit();
  };
  return (
    <>
      <div aria-live="polite">
        {intro && <p>{intro}</p>}
        <h2>{title}</h2>
      </div>
      <button type="button" className="priya-mic" aria-pressed={recording} disabled={busy} onClick={onSpeak}>
        <HugeiconsIcon icon={recording ? StopIcon : Mic01Icon} size={26} strokeWidth={2} aria-hidden="true" />
        {recording ? translate(language, "action.stop") : t("priyaAnswer")}
      </button>
      <p className="priya-heard" role="status">{problem || (heard ? `“${heard}”` : note || hint)}</p>
      <form onSubmit={submit}>
        <input value={typed} aria-label={t("priyaOr")} placeholder={t("priyaOr")} autoComplete="off" onChange={(event) => onType(event.target.value)} />
        <Button type="submit" disabled={!typed.trim() || busy || recording}>{t("priyaNext")}</Button>
      </form>
      {onSkip && <Button look="link" disabled={busy || recording} onClick={onSkip}>{t("priyaSkip")}</Button>}
    </>
  );
}

/** What to save each month for the goal. Their own amount is allowed, but not one that would leave them short. */
function Saving({ view: { t, language }, answers, offer, onSave }: { view: AppView; answers: Answers; offer: Offer; onSave: (amount: number) => void }) {
  const [amount, setAmount] = useState(String(offer.amount));
  const [warning, setWarning] = useState("");
  const wanted = readAmount(amount);
  const saving = wanted === "none" ? 0 : wanted;
  const by = saving ? arrival({ ...answers, saving }, language) : null;
  if (offer.most === 0)
    return (
      <>
        <h2>{t("priyaNoRoom")}</h2>
        <Button look="main" onClick={() => onSave(0)}>{t("priyaNext")}</Button>
      </>
    );
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (saving === null) return setWarning(t("priyaUnsure"));
    if (saving > offer.most) return setWarning(t("priyaTooMuch", { a: formatMoney(offer.most) }));
    onSave(saving);
  };
  return (
    <>
      <h2 aria-live="polite">
        {by && saving ? t(offer.less && saving === offer.most ? "priyaOfferLess" : "priyaOffer", { a: formatMoney(saving), d: formatDate(by, language) }) : t("priyaMonthly")}
      </h2>
      <form onSubmit={submit}>
        <input inputMode="numeric" value={amount} aria-label={t("priyaMonthly")} onChange={(event) => {
          setAmount(event.target.value);
          setWarning("");
        }} />
        <Button look="main" type="submit">{t("priyaYes")}</Button>
      </form>
      <p className="priya-heard" role="alert">{warning}</p>
    </>
  );
}

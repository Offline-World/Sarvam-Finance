"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatDate, formatMoney, type TextKey } from "@/i18n";
import { recordingToAnswers } from "@/voice/recorder";
import type { ShownRole } from "@/lib/money/roles";
import { ownApp, OwnNumbers } from "../app/own-numbers";
import { replaceApp, switchRole } from "../app/store";
import { Button, Dialog } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";
import { startsNew } from "./can-talk";
import { Edit } from "./edit";
import { Face } from "./face";
import { EVERY_DAY, plain, readAmount, readDay, readGoal, readTotal, saysMinus, withoutMinus } from "./heard";
import { readYes } from "./change";
import {
  amountOf, arrival, DAY_OF, goalDate, isDated, minimumFor, nextOn, offerFor, PAGE_FOR, planOf, skipped, stepsFor,
  type Answers, type Dated, type Given, type Offer, type Step,
} from "./plan";
import { byTopic, correctedTo, namesAnother } from "./one-answer";
import { Question, Row } from "./question";
import { sentence, SPENDING, spendingName, type SpokenRequest } from "./readback";
import { Caption, Spoken } from "./spoken";
import { useReply } from "./use-reply";
import { useVoice, type Line, type Saying } from "./use-voice";
import { Who } from "./who";
import "./priya.css";

const QUESTIONS: Record<Step, TextKey> = {
  pay: "priyaQ1", payday: "priyaQ2", balance: "priyaQ3", minimum: "priyaQMin", rent: "priyaQ4", power: "priyaQPower", emi: "priyaQ5", groceries: "priyaQ6", transport: "priyaQ7",
  eatingOut: "priyaQ8", otherSpending: "priyaQ9", goal: "priyaQ10",
  week: "priyaQWeek", staff: "priyaQStaff", staffDay: "priyaQStaffDay", supplier: "priyaQSupplier", supplierDay: "priyaQSupplierDay",
  customer: "priyaQCustomer", customerDay: "priyaQCustomerDay",
};
/** A date is shown on the line of its amount. */
const LABELS: Record<Exclude<Step, Spending | (typeof DAY_OF)[Dated]>, TextKey> = {
  pay: "ownSalary", payday: "priyaDate", balance: "priyaBank", minimum: "minKeep", rent: "billRent", power: "billPower", emi: "priyaEmis", goal: "priyaFor",
  week: "filePayout", staff: "namePayroll", supplier: "nameSupplier", customer: "priyaCustomer",
};
/** Her recordings are numbered as the questions first were. The one without a recording is voiced when it is asked. */
const RECORDED: Record<Exclude<Step, "power">, Line> = {
  pay: "q1", payday: "q2", balance: "q3", minimum: "minimum", rent: "q4", emi: "q5", groceries: "q6", transport: "q7", eatingOut: "q8", otherSpending: "q9", goal: "q10",
  week: "week", staff: "staff", staffDay: "staff-day", supplier: "supplier", supplierDay: "supplier-day", customer: "customer", customerDay: "customer-day",
};
/** Several bills or expenses can be said in one answer. */
const ADDED_UP: readonly Step[] = ["power", "emi", "otherSpending"];
type Spending = (typeof SPENDING)[number];
const isSpending = (step: Step): step is Spending => (SPENDING as readonly Step[]).includes(step);
/** Long enough to see the answer land on the board before the next question. */
const LAND_MS = 1_100;
/** The same, when many answers land at once. */
const LAND_ALL_MS = 2_400;

type Stage = { at: "tell" } | { at: "ask"; step: Step } | { at: "offer"; offer: Offer } | { at: "check" };

/** The answer to one question, or undefined when it isn't clear. */
function understood(step: Step, text: string): Given | undefined {
  if (step === "goal") {
    const goal = readGoal(text);
    return goal === null ? undefined : { goal: goal === "none" ? null : goal };
  }
  if (step === "payday" || amountOf(step)) {
    const day = readDay(text);
    return day === null ? undefined : { [step]: day };
  }
  // "800 a day" isn't what a week pays, because nobody knows how many days they ride.
  if (step === "week" && EVERY_DAY.test(plain(text))) return undefined;
  const amount = isSpending(step) || ADDED_UP.includes(step) ? readTotal(text, { everyday: isSpending(step) }) : readAmount(text);
  if (amount === null || (amount === "none" && (step === "pay" || step === "week"))) return undefined;
  return { [step]: amount === "none" ? 0 : amount };
}

export function Priya({ onClose, askRole = false }: {
  onClose: () => void;
  /** On the home page, or from someone made up, nobody has said yet who they are, so she asks that first. */
  askRole?: boolean;
}) {
  const view = useApp();
  const [asking, setAsking] = useState(askRole);
  /** They chose the form. What they had told her goes into it. */
  const [typing, setTyping] = useState<Given>();
  if (typing) return <OwnNumbers onClose={onClose} start={typing} pickRole={askRole} />;
  if (asking)
    return (
      <Who
        view={view}
        onClose={onClose}
        onManual={() => setTyping({})}
        onPick={(role) => {
          switchRole(role);
          setAsking(false);
        }}
      />
    );
  return <Conversation view={view} onClose={onClose} fromHome={askRole} onManual={setTyping} />;
}

/** New numbers from the start, or changes to the ones already there. Saving a new plan doesn't switch from one to the other. */
function Conversation({ fromHome, ...props }: { view: AppView; onClose: () => void; fromHome: boolean; onManual: (given: Given) => void }) {
  const { app } = props.view;
  const router = useRouter();
  // From home, nobody has seen the sample as their own, so everyone without numbers starts from the first question.
  const [start] = useState(fromHome ? app.mode === "sample" : startsNew(app));
  if (start) return <Talk {...props} greeted={fromHome} />;
  return (
    <Edit
      {...props}
      onDone={() => {
        props.onClose();
        if (fromHome) router.push(PAGE_FOR[app.role]);
      }}
    />
  );
}

/** A few questions, a monthly amount for the goal, then everything read back. Nothing is saved before the last button. */
function Talk({ view, onClose, onManual, greeted }: { view: AppView; onClose: () => void; onManual: (given: Given) => void; /** She has already said who she is. */ greeted: boolean }) {
  const { app, t, language } = view;
  // Saying everything in one go only works for a salary.
  const [role] = useState<ShownRole>(app.role);
  const [opening] = useState<Stage>(() => (role === "me" ? { at: "tell" } : { at: "ask", step: stepsFor(role, {})[0] }));
  const router = useRouter();
  const [given, setGiven] = useState<Given>({});
  const [stage, setStage] = useState<Stage>(opening);
  const [problem, setProblem] = useState("");
  const [landing, setLanding] = useState(false);
  /** What the last answer filled in, which can be more than what was asked. */
  const [landed, setLanded] = useState<Given>({});
  const { say, sayNumbers, greet, speaking, saying, stop } = useVoice(
    language,
    opening.at === "ask" ? [t(QUESTIONS[opening.step])] : greeted ? [t("priyaTell")] : [t("priyaHello"), t("priyaTell")],
  );
  const reply = useReply(language, stop);
  /** What was understood when they said everything at once. */
  const told = useRef<Given>({});
  const everything = useReply(language, stop, {
    write: async (audio, spokenIn, signal) => {
      const { text, answers } = await recordingToAnswers(audio, spokenIn, signal);
      told.current = answers;
      return { text };
    },
    // Silence can be tried again. After anything else, the questions still work, by voice or typed.
    onFail: (code) => {
      if (code !== "notHeard") proceed({});
    },
  });
  /** An amount she wasn't sure of, until they say whether it is what they meant. */
  const meant = useRef<Given>(undefined);
  const asked = stage.at === "ask" ? stage.step : undefined;
  const next = useRef<ReturnType<typeof setTimeout>>(undefined);

  const ask = (step: Step) => {
    setStage({ at: "ask", step });
    if (step === "power") void sayNumbers({ kind: "power", language }, t(QUESTIONS.power));
    else void say(RECORDED[step], t(QUESTIONS[step]));
  };
  useEffect(() => {
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => {
      if (opening.at === "ask") ask(opening.step);
      else if (greeted) void sayNumbers({ kind: "tell", language }, t("priyaTell"));
      else void greet(t("priyaHello"), t("priyaTell"));
    });
    return () => {
      clearTimeout(hello);
      clearTimeout(next.current);
    };
    // Said once, when she opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Everything they said, for her to read back. */
  const summary = (given: Given): SpokenRequest => {
    const all = { ...skipped(role), saving: 0, ...given } as Required<Given>;
    const payment = (step: Dated) => (all[step] > 0 ? { amount: all[step], on: nextOn(all[DAY_OF[step]]) } : null);
    if (role === "business")
      return { kind: "checkShop", language, balance: all.balance, minimum: all.minimum, staff: payment("staff"), supplier: payment("supplier"), customer: payment("customer") };
    if (role === "delivery")
      return {
        kind: "checkRider", language, week: all.week, balance: all.balance, rent: all.rent, emi: all.emi, minimum: all.minimum,
        groceries: all.groceries, transport: all.transport, eatingOut: all.eatingOut, otherSpending: all.otherSpending,
      };
    return {
      kind: "check", language, pay: all.pay, payday: all.payday, balance: all.balance, rent: all.rent, power: all.power, emi: all.emi,
      groceries: all.groceries, transport: all.transport, eatingOut: all.eatingOut, otherSpending: all.otherSpending,
      goal: all.goal && { cost: all.goal.cost, by: goalDate() }, saving: all.saving, minimum: all.minimum,
    };
  };
  const check = (all: Given) => {
    setStage({ at: "check" });
    const request = summary(all);
    void sayNumbers(request, sentence(request));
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
    if (!by) return;
    const request: SpokenRequest = { kind: "offer", language, amount: offer.amount, less: offer.less, by };
    void sayNumbers(request, sentence(request));
  };

  /** Ask the first question without an answer. Once there is none, offer a saving. */
  const proceed = (all: Given) => {
    const missing = stepsFor(role, all).find((step) => all[step] === undefined);
    if (missing) ask(missing);
    else if (role !== "me") check(all);
    else propose({ saving: 0, ...all } as Answers);
  };
  const hearAll = (text: string) => {
    everything.show(text);
    setGiven(told.current);
    setLanding(true);
    next.current = setTimeout(() => {
      setLanding(false);
      proceed(told.current);
    }, LAND_ALL_MS);
  };
  const accept = (answer: Given) => {
    const all = { ...given, ...answer };
    setGiven(all);
    setLanded(answer);
    reply.setTyped("");
    setLanding(true);
    next.current = setTimeout(() => {
      setLanding(false);
      reply.clear();
      proceed(all);
    }, LAND_MS);
  };
  /** Ask whether an amount is what they meant. Nothing is filled in before a yes. */
  const confirm = (request: SpokenRequest) => {
    reply.setTyped("");
    reply.setProblem(sentence(request));
    void sayNumbers(request, sentence(request));
  };
  /** Each amount for its own question. Undefined when one can't be read, isn't asked of them, or was already answered. */
  const readTopics = (topics: Partial<Record<Step, string>>): Given | undefined => {
    const all: Given = {};
    for (const [name, words] of Object.entries(topics) as [Step, string][]) {
      const read = stepsFor(role, {}).includes(name) && (name === asked || given[name] === undefined) ? understood(name, words) : undefined;
      if (!read) return undefined;
      Object.assign(all, read);
    }
    return all;
  };
  const answer = (step: Step, text: string) => {
    reply.show(text);
    const wanted = meant.current;
    meant.current = undefined;
    if (wanted && readYes(text)) return accept(wanted);
    // "No, 2,500" is a new answer. A plain "no" gets the question again.
    if (wanted && readYes(text) === false) {
      const rest = text.replace(/^\s*(no|nope|కాదు|వద్దు|లేదు|नहीं|नही)[\s,.।]*/i, "");
      if (rest.trim() && rest !== text) return answer(step, rest);
      return ask(step);
    }
    const money = step !== "payday" && step !== "goal" && !amountOf(step);
    const corrected = money ? correctedTo(text) : undefined;
    // The last amount could belong to something else that was said with it.
    const last = corrected && namesAnother(step, text) ? null : corrected;
    if (last) {
      const change = understood(step, last);
      const amount = change?.[step];
      if (change && typeof amount === "number" && amount > 0) {
        meant.current = change;
        return confirm({ kind: "mean", language, amount });
      }
    }
    const topics = money && last === undefined ? byTopic(step, text) : undefined;
    if (topics) {
      const filled = readTopics(topics);
      if (filled) return accept(filled);
    }
    const read = last === null || topics !== undefined ? undefined : understood(step, text);
    if (read) return accept(read);
    const plus = saysMinus(text) ? understood(step, withoutMinus(text)) : undefined;
    const amount = plus?.[step];
    if (plus && typeof amount === "number" && amount > 0 && step !== "payday" && !amountOf(step)) {
      meant.current = plus;
      return confirm({ kind: "minus", language, amount });
    }
    reply.setProblem(t("priyaUnsure"));
    void say("unsure", t("priyaUnsure"));
  };

  /** A line tapped at the end. A payment is asked for again with its date. */
  const askAgain = (step: Step) => {
    if (isDated(step)) setGiven({ ...given, [DAY_OF[step]]: undefined });
    ask(step);
  };
  const save = (all: Given) => {
    const plan = planOf(role, all, language);
    if ("error" in plan) return setProblem(t(plan.error));
    stop();
    replaceApp(ownApp(app, plan.core), t("ownDone"));
    onClose();
    router.push(PAGE_FOR[role]);
  };

  const value = (step: Step): string => {
    const answer = given[step];
    if (answer === undefined) return "";
    if (step === "goal") return given.goal ? `${given.goal.name || t("priyaGoal")}, ${formatMoney(given.goal.cost)}` : t("priyaNone");
    if (step === "payday") return String(answer);
    const on = isDated(step) ? given[DAY_OF[step]] : undefined;
    if (on !== undefined && answer !== 0) return `${formatMoney(answer as number)}, ${formatDate(nextOn(on), language, { day: "numeric", month: "short" })}`;
    return answer === 0 && step !== "balance" ? t("priyaNone") : formatMoney(answer as number);
  };

  /** The line of what is being asked. A date is on its amount's line. */
  const line = stage.at === "ask" ? (amountOf(stage.step) ?? stage.step) : undefined;
  const isNew = (step: Step) => landing && (stage.at === "tell" ? given[step] !== undefined : line === step || landed[step] !== undefined);
  const skips = skipped(role);
  const checking = stage.at === "check";
  const title =
    stage.at === "ask" ? t(QUESTIONS[stage.step])
    : stage.at === "check" ? t("priyaCheck")
    : null;

  return (
    <Dialog onClose={onClose} label={t("priyaTalk")} wide>
      <div className="priya">
        <div className="priya-talk">
          <Face t={t} speaking={speaking} />
          {stage.at === "tell" && (
            <Question view={view} title={t("priyaTell")} intro={t("priyaHello")} hint={t("priyaTellHint")} reply={everything} saying={saying} waiting={landing} onAnswer={hearAll}>
              <Button look="link" disabled={landing || everything.recording || everything.understanding} onClick={() => proceed({})}>{t("priyaOneByOne")}</Button>
            </Question>
          )}
          {stage.at === "ask" && (
            <Question
              key={stage.step}
              view={view}
              title={title!}
              hint={stage.step === "minimum" ? t("priyaMinHint", { a: formatMoney(minimumFor(role)) }) : stage.step === "week" ? t("priyaWeekHint") : ADDED_UP.includes(stage.step) ? t("priyaAddUp") : isSpending(stage.step) ? t("priyaPerDay") : ""}
              reply={reply}
              saying={saying}
              waiting={landing}
              onAnswer={(text) => answer(stage.step, text)}
              onSkip={stage.step in skips ? () => accept({ [stage.step]: skips[stage.step] }) : undefined}
            />
          )}
          {stage.at === "offer" && (
            <Saving view={view} answers={{ saving: 0, ...given } as Answers} offer={stage.offer} saying={saying} onSave={(saving) => {
              const all = { ...given, saving } as Answers;
              setGiven(all);
              check(all);
            }} />
          )}
          {checking && (
            <>
              <h2 className="priya-caption"><span>{saying ? <Caption saying={saying} /> : title}</span></h2>
              <Button look="main" onClick={() => save(given)}>{t("priyaRight")}</Button>
              {problem && <p role="alert">{problem}</p>}
            </>
          )}
        </div>
        <div className="priya-plan">
          <ul>
            {stepsFor(role, {}).filter((step): step is keyof typeof LABELS | Spending => !amountOf(step)).map((step) => (
              <li key={step} data-now={line === step || undefined} data-new={isNew(step) || undefined}>
                <Row label={isSpending(step) ? spendingName(step, language) : t(LABELS[step])} value={value(step)} onChange={checking ? () => askAgain(step) : undefined} />
              </li>
            ))}
            {given.goal && given.saving !== undefined && (
              <li>
                <Row label={t("ownSaving")} value={formatMoney(given.saving)} onChange={checking ? () => propose(given as Answers) : undefined} />
              </li>
            )}
          </ul>
          <p className="muted small">{t("priyaPrivate")}</p>
          <Button look="link" onClick={onClose}>{t("cancel")}</Button>
        </div>
        <Button className="priya-manual" onClick={() => onManual(given)}>{t("priyaManual")}</Button>
      </div>
    </Dialog>
  );
}

/** What to save each month for the goal. Their own amount is allowed, but not one that would leave them short. */
function Saving({ view: { t, language }, answers, offer, saying, onSave }: { view: AppView; answers: Answers; offer: Offer; saying: Saying | null; onSave: (amount: number) => void }) {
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
        <Spoken saying={saying} text={by && saving ? t(offer.less && saving === offer.most ? "priyaOfferLess" : "priyaOffer", { a: formatMoney(saving), d: formatDate(by, language) }) : t("priyaMonthly")} />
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

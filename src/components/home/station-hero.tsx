"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { formatDate, formatMoney, type Language, type TextKey } from "@/i18n";
import { formatDate as writtenDate } from "@/i18n/format";
import type { ISODate } from "@/lib/money/dates";
import { addDays } from "@/lib/money/dates";
import { forecast, lowestPoint } from "@/lib/money/forecast";
import { mostSaving } from "@/lib/money/most-saving";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { compareSlowWeek } from "@/lib/money/slow-week";
import { deliverySampleState, sampleStateForRole, SLOW_WEEK_PAYOUT } from "@/lib/money/samples";
import { Brand } from "../app/brand";
import { LanguagePicker } from "../app/shell";
import { HomeVoice, type VoiceMoment } from "../ask/home-voice";
import { withSampleNames } from "../app/sample-names";
import { hasOwnNumbers, switchRole } from "../app/store";
import type { AppView } from "../app/use-app";
import { StationBoard, type BoardRow } from "../station/station-board";
import "../station/station.css";
import { EXAMPLE_REQUEST } from "./example";
import { HearExample } from "./hear-example";
import { useAsset } from "./use-asset";
import { boardMoves, fitRows, payrollAnswer, phoneAnswer, PHONE_ON, PHONE_PRICE, purchaseMoves, type BoardMove, type MoveStatus } from "./board-rows";
import "./station-hero.css";
import "./station-answer.css";

/** A tab names the made-up person, or only the type once that type has the reader's own numbers. */
const PLATFORMS: Record<ShownRole, { person: TextKey; type: TextKey; question: TextKey }> = {
  me: { person: "homeMe", type: "homeTypeMe", question: "homeAskMe" },
  delivery: { person: "homeDelivery", type: "homeTypeDelivery", question: "homeAskDelivery" },
  business: { person: "homeBusiness", type: "homeTypeBusiness", question: "homeAskBusiness" },
};

/** A station sign says the same thing in several languages, whichever one you read. */
const ALSO: Record<ShownRole, { hi: string; te: string }> = {
  me: { hi: "मेरा पैसा कहाँ जा रहा है?", te: "నా డబ్బు ఎక్కడికి వెళ్తోంది?" },
  delivery: { hi: "इस हफ़्ते कम काम मिला तो?", te: "ఈ వారం పని తగ్గితే?" },
  business: { hi: "क्या शुक्रवार को सबको पैसे दे पाऊँगा?", te: "శుక్రవారం అందరికీ జీతం ఇవ్వగలనా?" },
};

const STATUS: Record<MoveStatus, TextKey> = {
  today: "boardToday",
  onTime: "boardOnTime",
  tight: "boardTight",
  tooLow: "boardTooLow",
  held: "boardHeld",
  best: "boardBest",
};

const PHONE_SCREEN = "(max-width: 659px)";

function usePhoneScreen() {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(PHONE_SCREEN);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => matchMedia(PHONE_SCREEN).matches,
    () => false,
  );
}

/** "03 Jan" fits the six flaps kept for a date. Other scripts are one plate, so they stay whole. */
function boardDate(date: ISODate, language: Language) {
  if (language !== "en") return writtenDate(date, language);
  return `${date.slice(8)} ${formatDate(date, "en").split(" ")[1].slice(0, 3)}`;
}

function boardRow(move: BoardMove, language: Language, t: AppView["t"]): BoardRow {
  const { status, amount } = move;
  const rupees = formatMoney(Math.abs(amount)).replace("₹", "");
  return {
    date: boardDate(move.date, language),
    name: move.name ?? t(status === "today" ? "boardInBank" : "boardPay"),
    // The first row is what is there. After it, money coming in carries a plus.
    amount: status !== "today" && amount > 0 ? `+${rupees}` : rupees,
    status: t(STATUS[status]),
    tone: status === "tooLow" || status === "held" ? "held" : status === "tight" ? "tight" : status === "best" || amount > 0 ? "in" : "plain",
  };
}

const EMPTY_ROW: BoardRow = { date: "", name: "", amount: "", status: "", tone: "plain" };

interface Props {
  view: AppView | null;
  t: AppView["t"];
  onOwn: () => void;
}

export function StationHero({ view, t, onOwn }: Props) {
  const phone = usePhoneScreen();
  const [moment, setMoment] = useState<VoiceMoment | null>(null);
  /** The voice moment during which the example was opened. Anything new from the microphone closes it. */
  const [example, setExample] = useState<{ during: VoiceMoment | null } | null>(null);
  // The sample until the browser's saved numbers are known, so the page is readable straight away.
  const language = view?.language ?? "en";
  const role = view?.app.role ?? "me";
  const own = view?.app.mode === "own";
  const saved = view?.state ?? sampleStateForRole("me", SAMPLE_TODAY);
  const money = formatMoney;
  const day = (date: ISODate) => formatDate(date, language);

  // The sign asks about a slow week, so the rider sample shows one.
  const state = role === "delivery" && !own ? withSampleNames(deliverySampleState(SAMPLE_TODAY, SLOW_WEEK_PAYOUT), language) : saved;
  const size = phone ? 4 : 5;
  // A spoken question about buying something turns the board to its answer, until the next question.
  const asked = moment?.turn;
  // The recording is about the made-up salaried person. It also works right after a question that failed,
  // which is when it is needed most.
  const canHear = role === "me" && !own;
  const hearing = canHear && example !== null && example.during === moment;
  const moves = hearing ? purchaseMoves(state, EXAMPLE_REQUEST)
    : asked?.result.tool === "purchase" ? purchaseMoves(own ? asked.state : withSampleNames(asked.state, language), asked.result.inputs) : boardMoves(state, 5);
  const rows = fitRows(moves, size).map((move) => boardRow(move, language, t));
  while (rows.length < size) rows.push(EMPTY_ROW);

  let answer: { label: TextKey; amount: number; low: boolean; note: string | null };
  if (role === "me") {
    const bought = own ? null : phoneAnswer(state);
    answer = {
      label: "homeSaveLabel",
      amount: mostSaving(state),
      low: false,
      note: bought?.safe ? t("homeSaveNote", { price: money(PHONE_PRICE), date: day(PHONE_ON), days: bought.days }) : null,
    };
  } else if (own) {
    // A slow week or a payday can only be told apart in the made-up numbers.
    const tightest = lowestPoint(forecast(state, { through: addDays(state.today, 60) }));
    answer = {
      label: "homeSlowLabel",
      amount: tightest.low,
      low: tightest.low < state.minimumBalance,
      note: t("homeTightNote", { date: day(tightest.date) }),
    };
  } else if (role === "delivery") {
    const week = compareSlowWeek(deliverySampleState(SAMPLE_TODAY));
    if (!week) throw new Error("The rider sample has no payout to compare");
    const { usual: { tightest: usual }, slow: { tightest: slow } } = week;
    answer = {
      label: "homeSlowLabel",
      amount: slow.left,
      low: slow.short > 0,
      note: t("homeSlowNote", { date: day(slow.date), usual: money(usual.left) }),
    };
  } else {
    const friday = payrollAnswer(state);
    answer = {
      label: "homeFridayLabel",
      amount: friday.left,
      low: friday.short > 0,
      note: t("homeFridayNote", { short: money(friday.short), held: money(friday.held) }),
    };
  }

  const main = useRef<HTMLDivElement>(null);
  const turnedFor = hearing ? "example" : asked?.result.tool === "purchase" ? asked.id : null;
  useEffect(() => {
    // On a phone the board is above the microphone, so it would turn where nobody can see it.
    if (!turnedFor || !main.current || main.current.getBoundingClientRect().top >= 0) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    main.current.scrollIntoView({ block: "start", behavior: still ? "instant" : "smooth" });
  }, [turnedFor]);

  const also = ALSO[role];
  const mood = answer.low ? "stop" : answer.amount < state.minimumBalance * 1.25 ? "caution" : "clear";
  const { box: signalBox, asset: signalAsset, failed: signalFailed } = useAsset(
    async (canvas, still) => (await import("../station/assets/signal")).createSignal({ canvas, still }),
    (made) => made.set(mood),
  );
  useEffect(() => signalAsset.current?.set(mood), [signalAsset, mood]);

  return (
    <>
      <header className="station-sign" id="station">
        <div className="station-bar">
          <Brand />
          <div className="station-tabs" role="group" aria-label={t("homeWho")}>
            {SHOWN_ROLES.map((name, index) => (
              <button key={name} type="button" aria-pressed={name === role} onClick={() => switchRole(name)}>
                <span aria-hidden="true">{index + 1}</span> {t(PLATFORMS[name][view && hasOwnNumbers(name) ? "type" : "person"])}
              </button>
            ))}
          </div>
          <LanguagePicker align="right" />
        </div>
        <div className="station-question">
          <h2>{t(PLATFORMS[role].question)}</h2>
          <div className="station-also">
            {(["hi", "te"] as const).filter((code) => code !== language).map((code) => (
              <p key={code} lang={code}>{also[code]}</p>
            ))}
          </div>
        </div>
      </header>

      <div className="station-body">
        <div ref={main} className="station-main">
          <StationBoard
            rows={rows}
            headings={[t("boardDate"), t("boardMoney"), t("boardRupees"), t("boardStatus")]}
            label={t("boardLabel")}
            sound={{ on: t("boardSoundOn"), off: t("boardSoundOff") }}
          />
          {!own && <p className="station-sample">{t("sampleData")}</p>}
        </div>
        <section className="station-answer">
          <div className="station-figure" aria-live="polite" style={{ "--digits": money(answer.amount).length } as CSSProperties}>
            <div>
              <h3>{t(answer.label)}</h3>
              <p className="station-amount" data-low={answer.low || undefined}>{money(answer.amount)}</p>
            </div>
            {!signalFailed && <div ref={signalBox} className="station-signal" aria-hidden="true" />}
          </div>
          <p aria-live="polite">{answer.note}</p>
          <div className="station-actions">
            {/* It needs the saved numbers and the language, so it comes as soon as they are known. */}
            {view && <HomeVoice view={view} onMoment={setMoment} />}
            <Link className="station-button station-button-second" href="/ask">{t("homeAskAloud")}</Link>
            {role === "me" && (
              <button type="button" className="station-button station-button-second" onClick={onOwn}>{t("own")}</button>
            )}
          </div>
          <Link className="station-more" href={role === "business" ? "/dispatch" : "/today"}>
            {t(role === "business" ? "homeOpenDispatch" : "homeSeeYear")}
          </Link>
          {canHear && <HearExample language={language} t={t} open={hearing} onOpen={() => setExample({ during: moment })} />}
        </section>
      </div>
    </>
  );
}

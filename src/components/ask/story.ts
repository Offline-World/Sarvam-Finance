import { formatMoney } from "@/i18n";
import type { BreakPlan } from "@/lib/money/breaks";
import { isSafe, lowestPoint, type Day } from "@/lib/money/forecast";
import type { BalancePoint } from "@/lib/money/safety";
import type { MoneyState } from "@/lib/money/types";
import { nextYear } from "../app/plan";
import type { AppView } from "../app/use-app";
import type { PurchaseCard } from "./options";

/** One moment in the explanation: when it is, what happens, and what is in the account after it. */
export interface Scene {
  when: string;
  text: string;
  balance: number;
}

export interface Story {
  scenes: Scene[];
  minimum: number;
  safe: boolean;
}

type Words = Pick<AppView, "t" | "date">;

/** Today, waiting, paying, the tightest day after it, and how that compares with the minimum. */
export function purchaseStory(state: MoneyState, card: PurchaseCard, view: Words): Story {
  const { t } = view;
  const scenes = [startScene(state, view)];
  const [first] = card.payments;
  const paid = card.days.find((day) => day.date === first.date);
  if (paid) {
    const left = Math.floor(paid.low);
    const had = left + card.cashPayments[0].amount;
    const change = [
      card.pausedMonths > 0 && t("storyPause", { n: card.pausedMonths }),
      card.cuts.length > 0 && t("storyCut", { x: card.cuts.map((cut) => cut.name.toLowerCase()).join(", ") }),
    ]
      .filter(Boolean)
      .join(" ");
    const pay = [
      t(card.payments.length > 1 ? "storyPayFirst" : "storyPay", {
        p: formatMoney(first.amount),
        n: card.payments.length,
      }),
      card.goalMoneyUsed > 0 && t("goalMoneyUsed", { p: formatMoney(card.goalMoneyUsed) }),
      remains(left, view),
    ]
      .filter(Boolean)
      .join(" ");
    const when = shortDate(first.date, view);
    if (first.date > state.today)
      scenes.push({
        when: t("storyBy", { d: when }),
        text: `${change} ${t("storyWait", { a: formatMoney(had) })}`,
        balance: had,
      });
    scenes.push({ when, text: first.date > state.today ? pay : `${change} ${pay}`, balance: left });
  }
  return finish(state, scenes, card.lowest, card.safe, view, "storyLowest", card.laterWarning);
}

/** Which money covers an urgent payment, and what that leaves. */
export function breakStory(state: MoneyState, plan: BreakPlan, view: Words): Story {
  const { t } = view;
  const scenes = [startScene(state, view)];
  let balance = scenes[0].balance;
  for (const item of plan.taken) {
    if (item.from === "spare") balance -= item.amount;
    const text = [
      t("storyPot", {
        p: formatMoney(item.amount),
        x: item.from === "goal" ? item.name : t(item.from === "spare" ? "spare" : "reserve").toLowerCase(),
      }),
      item.from === "spare" ? remains(balance, view) : t("storySame"),
    ].join(" ");
    scenes.push({ when: t("today"), text, balance });
  }
  if (plan.uncovered > 0)
    scenes.push({ when: t("today"), text: t("storyMissing", { p: formatMoney(plan.uncovered) }), balance });
  return finish(state, scenes, plan.lowest, plan.after.safe, view, "storyLowest", plan.laterWarning);
}

/** The next 12 months with nothing new in them. */
export function yearStory(state: MoneyState, days: Day[], view: Words): Story {
  const { date, low } = lowestPoint(nextYear(state, days));
  const lowest = { date, amount: low };
  return finish(state, [startScene(state, view)], lowest, isSafe(state, days), view, "storyLowestYear", null);
}

function startScene(state: MoneyState, { t }: Words): Scene {
  return {
    when: t("today"),
    text: t("storyHave", { a: formatMoney(state.balance) }),
    balance: Math.floor(state.balance),
  };
}

function finish(
  state: MoneyState,
  scenes: Scene[],
  lowest: BalancePoint,
  safe: boolean,
  view: Words,
  words: "storyLowest" | "storyLowestYear",
  later: BalancePoint | null,
): Story {
  const { t } = view;
  const balance = Math.floor(lowest.amount);
  const gap = balance - state.minimumBalance;
  const values = { g: formatMoney(Math.abs(gap)), m: formatMoney(state.minimumBalance) };
  const compared = safe && gap <= 0 ? t("storyExact", values) : t(safe ? "storyAbove" : "storyBelow", values);
  const warning = later && t("laterDip", { l: formatMoney(later.amount), d: view.date(later.date) });
  scenes.push(
    { when: shortDate(lowest.date, view), text: `${t(words)} ${remains(balance, view)}`, balance },
    { when: t(safe ? "safe" : "notSafe"), text: [compared, warning].filter(Boolean).join(" "), balance },
  );
  return { scenes, minimum: state.minimumBalance, safe };
}

const shortDate = (day: string, { date }: Words) => date(day, { day: "numeric", month: "short" });

/** What is left, or how much is missing once the account is empty. */
const remains = (balance: number, { t }: Words) =>
  t(balance < 0 ? "storyShort" : "storyLeft", { a: formatMoney(Math.abs(balance)) });

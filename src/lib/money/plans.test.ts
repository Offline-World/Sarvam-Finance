import { describe, expect, it } from "vitest";
import { addMonths } from "./dates";
import { forecast, isSafe, lowestPoint } from "./forecast";
import { applyPlan, goalFirst, goalPlans } from "./plans";
import { SAMPLE_TODAY, sampleState } from "./sample";
import { businessSampleState, deliverySampleState } from "./samples";
import { compareSlowWeek } from "./slow-week";
import { validateMoneyState } from "./validate";
import { paymentPlans, plansFor, slowWeekPlans } from "./week-plans";

const me = sampleState(SAMPLE_TODAY);
const rider = deliverySampleState();
const shop = businessSampleState();

describe("Me: plans for the year", () => {
  const { plans, suggested, focus, year, savedSoFar } = goalPlans(me)!;
  const [now, first, more] = plans;

  it("gives three plans with these dates and amounts", () => {
    const facts = plans.map(({ id, firstGoal, state, reserveFullOn, goals, bankAtYearEnd, freeToday }) => {
      const lowest = lowestPoint(forecast(state));
      return [
        id, firstGoal, state.monthlySaving, reserveFullOn, ...goals.map((goal) => goal.reachedOn),
        freeToday, Math.round(lowest.low), lowest.date, Math.round(bankAtYearEnd),
      ];
    });
    expect(facts).toEqual([
      ["now", null, 15_000, "2027-07-02", "2028-06-02", "2028-11-02", 10_240, 15_240, "2027-01-01", 54_200],
      ["first", "New laptop", 15_000, "2027-07-02", "2027-11-02", "2028-11-02", 10_240, 15_240, "2027-01-01", 54_200],
      ["more", "New laptop", 18_200, "2027-06-02", "2027-09-02", "2028-07-02", 9_980, 14_980, "2027-02-01", 15_800],
    ]);
    expect({ suggested, focus, year, savedSoFar }).toEqual({ suggested: "first", focus: "laptop", year: 2027, savedSoFar: 87_000 });
  });

  it("says how many months sooner each goal comes, and which is late", () => {
    expect(plans.map((plan) => plan.goals.map((goal) => goal.sooner))).toEqual([[0, 0], [7, 0], [9, 4]]);
    expect(plans.map((plan) => plan.goals.map((goal) => goal.inTime))).toEqual([[false, true], [true, true], [true, true]]);
  });

  it("changes only the order when the laptop goes first", () => {
    expect(first.state).toEqual({ ...me, goals: me.goals.map((goal, i) => ({ ...goal, share: [99, 1][i] })) });
    expect(forecast(first.state)).toEqual(forecast(now.state));
    expect(first.goals[1]).toEqual(now.goals[1]);
  });

  it("stays safe for 24 months when saving more", () => {
    expect(isSafe(more.state, forecast(more.state, { through: addMonths(SAMPLE_TODAY, 24) }))).toBe(true);
  });

  it("doesn't offer a plan again once it is followed", () => {
    expect(goalPlans(first.state)).toMatchObject({ plans: [{ id: "now" }, { id: "more", firstGoal: null }], suggested: "now" });
    expect(goalPlans(more.state)).toMatchObject({ plans: [{ id: "now" }], suggested: "now" });
  });

  it("offers nothing unsafe when the plan already falls below the minimum", () => {
    expect(goalPlans({ ...me, balance: 1_000 })!.plans).toMatchObject([{ id: "now", safe: false }]);
  });

  it("puts nothing first when there is one goal", () => {
    expect(goalPlans({ ...me, goals: me.goals.slice(1) })!.plans.map(({ id, firstGoal }) => [id, firstGoal])).toEqual([
      ["now", null],
      ["more", null],
    ]);
  });

  it("starts from no saving at all", () => {
    const plans = goalPlans({ ...me, monthlySaving: 0 })!.plans;
    expect(plans.map(({ id, firstGoal }) => [id, firstGoal])).toEqual([["now", null], ["more", "New laptop"]]);
    expect(plans[0].goals.map(({ reachedOn, inTime }) => [reachedOn, inTime])).toEqual([[null, false], [null, false]]);
  });

  it("splits what is left between the other goals as before", () => {
    const [laptop, car] = me.goals;
    expect(goalFirst([laptop, car, { ...car, id: "trip", share: 20 }], "laptop")).toEqual({ laptop: 99, car: 0.75, trip: 0.25 });
  });
});

describe("nothing to save for", () => {
  it("gives no plan, and no made-up amount to save", () => {
    const empty = { ...me, goals: [], reserve: { target: 0, saved: 0 } };
    expect(goalPlans(empty)).toBeNull();
    expect(plansFor(empty)).toBeNull();
    expect(goalPlans(rider)).toBeNull();
  });

  it("offers no bigger saving once every goal and the reserve are full", () => {
    const full = {
      ...me,
      goals: me.goals.map((goal) => ({ ...goal, saved: goal.target })),
      reserve: { ...me.reserve, saved: me.reserve.target },
    };
    expect(goalPlans(full)!.plans.map(({ id }) => id)).toEqual(["now"]);
  });
});

describe("Delivery: plans for a slow week", () => {
  const week = slowWeekPlans(rider)!;

  it("moves the bike EMI to the 12th, and puts aside 800 at most", () => {
    expect(week).toMatchObject({ suggested: "move", usualPay: 5_200, slowPay: 3_700 });
    expect(week.plans.map(({ id, tightest, safe, freeToday }) => [id, tightest, safe, freeToday])).toEqual([
      ["now", { date: "2027-01-11", left: -420, short: 1_420 }, false, 80],
      ["move", { date: "2027-01-18", left: 1_840, short: 0 }, true, 2_340],
      ["cushion", { date: "2027-01-18", left: 1_040, short: 0 }, true, 1_540],
    ]);
    expect(week.plans[1].moved).toMatchObject({ name: "Bike EMI", from: 10, to: 12 });
    expect(week.plans[2].cushion).toEqual({ monthly: 800, day: 12, target: 5_200, fullOn: "2027-07-12" });
  });

  it("couldn't move it less, or put aside more", () => {
    const slow = (change: Parameters<typeof applyPlan>[1]) => compareSlowWeek(applyPlan(rider, change))!.slow.tightest;
    expect(slow({ billDay: { id: "bike", day: 11 } }).short).toBeGreaterThan(0);
    expect(slow({ ...week.plans[2].change, monthlySaving: 900 })).toMatchObject({ left: 940, short: 60 });
  });

  it("doesn't offer a plan again once it is followed", () => {
    expect(slowWeekPlans(week.plans[1].state)!.plans).toMatchObject([
      { id: "now", safe: true },
      { id: "cushion", moved: null, cushion: { monthly: 800, day: 12 } },
    ]);
    expect(slowWeekPlans(week.plans[2].state)!.plans).toMatchObject([{ id: "now", safe: true }]);
  });

  it("is only for people paid by the week", () => {
    expect(slowWeekPlans(me)).toBeNull();
    expect(slowWeekPlans({ ...shop, dated: shop.dated!.map((item) => ({ ...item, held: false })) })).toBeNull();
  });
});

describe("Business: plans for payday", () => {
  const { plans, suggested, laterOn } = paymentPlans(shop)!;

  it("compares what is left after payroll, and on the day after the buyer should pay", () => {
    expect(plans.map(({ id, pays, payday, safe }) => [id, pays, payday.left, payday.short, safe])).toEqual([
      ["now", [{ date: "2027-01-07", amount: 40_000 }], 10_000, 15_000, false],
      ["parts", [{ date: "2027-01-07", amount: 25_000 }, { date: "2027-01-12", amount: 15_000 }], 25_000, 0, true],
      ["after", [{ date: "2027-01-12", amount: 40_000 }], 50_000, 0, true],
    ]);
    expect({ suggested, laterOn }).toEqual({ suggested: "parts", laterOn: "2027-01-12" });
    for (const plan of plans) expect(plan.later).toEqual({ paid: 1_30_000, unpaid: 10_000 });
  });

  it("has nothing to plan when every payment fits", () => {
    expect(paymentPlans({ ...shop, balance: 5_00_000 })).toBeNull();
    expect(paymentPlans(rider)).toBeNull();
  });

  it("shows only how things are when no other payment can wait for a buyer", () => {
    const alone = { ...shop, balance: 90_000, dated: shop.dated!.filter((item) => item.id === "payroll") };
    expect(paymentPlans(alone)).toMatchObject({ plans: [{ id: "now", pays: [], safe: false, later: null }], movable: null });
  });
});

it("gives each sample its own kind of plan, in numbers that can be saved", () => {
  const kinds = [me, rider, shop].map((state) => {
    const found = plansFor(state)!;
    for (const plan of found.plans) expect(() => validateMoneyState(plan.state)).not.toThrow();
    return found.kind;
  });
  expect(kinds).toEqual(["goals", "slowWeek", "payments"]);
});

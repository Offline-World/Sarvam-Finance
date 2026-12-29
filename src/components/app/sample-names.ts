import { translate, type Language, type TextKey } from "@/i18n";
import ownNames from "@/i18n/own-names.json";
import type { MoneyState } from "@/lib/money/types";
import { paperNames } from "../dispatch/paper-names";
import type { AppState } from "./store";

/** What the made-up people's items are called. Saved numbers keep the English name, so this only changes what is shown. */
const NAMES: Record<string, TextKey> = {
  Salary: "ownSalary",
  Rent: "billRent",
  "Money to parents": "trainParents",
  "Bike EMI": "trainBike",
  "Electricity and internet": "billPower",
  Gym: "trainGym",
  "Streaming apps": "trainStreaming",
  "Phone plan": "billPhone",
  Groceries: "nameGroceries",
  "Eating out": "nameEatingOut",
  Transport: "nameTransport",
  Shopping: "nameShopping",
  "New laptop": "nameLaptop",
  "Car down payment": "nameCar",
  "Room rent": "nameRoomRent",
  "Fuel and food": "nameFuelFood",
  "Supplier advance": "nameSupplier",
  Payroll: "namePayroll",
  "The shop": "nameShop",
  "Delivery partner": "namePartner",
};
/** Names with a number in them. */
const NUMBERED: [RegExp, TextKey][] = [[/^Week (\d+) payout$/, "nameWeek"], [/^Order (\d+)$/, "nameOrder"]];

export function sampleName(name: string, language: Language): string {
  if (language === "en") return name;
  if (Object.hasOwn(NAMES, name)) return translate(language, NAMES[name]);
  for (const [pattern, key] of NUMBERED) {
    const number = pattern.exec(name)?.[1];
    if (number) return translate(language, key, { n: number });
  }
  return name;
}

/** The same plan with the sample's names in the person's language. */
export function withSampleNames(state: MoneyState, language: Language): MoneyState {
  if (language === "en") return state;
  const named = <T extends { name: string }>(item: T): T => ({ ...item, name: sampleName(item.name, language) });
  return {
    ...state,
    recurring: state.recurring.map(named),
    habits: state.habits.map(named),
    goals: state.goals.map(named),
    ...(state.dated && { dated: state.dated.map(named) }),
  };
}

type OwnName = keyof typeof ownNames;
/** The names we fill in for someone's own numbers, by where they are used. Two of them are the same word in Tamil. */
const OWN_BILLS: OwnName[] = ["ownSalary", "billRent", "billPower", "billPhone"];
const OWN_DATED: OwnName[] = ["filePayout", "nameSupplier", "namePayroll", "priyaCustomer"];

/** A name we filled in is saved in the language of that day. This finds it in any of them, and leaves every other name alone. */
function ownName(name: string, keys: OwnName[], language: Language): string {
  const key = keys.find((one) => ownNames[one].includes(name));
  return key ? translate(language, key) : name;
}

/** Someone's own plan, with the names we filled in for them in the language they use now. */
export function withOwnNames(state: MoneyState, language: Language): MoneyState {
  const named = <T extends { name: string }>(keys: OwnName[]) => (item: T): T => ({ ...item, name: ownName(item.name, keys, language) });
  return {
    ...state,
    recurring: state.recurring.map(named(OWN_BILLS)),
    habits: state.habits.map((habit) => ({ ...habit, name: ownName(sampleName(habit.name, language), ["other"], language) })),
    goals: state.goals.map(named(["priyaGoal"])),
    ...(state.dated && { dated: state.dated.map(named(OWN_DATED)) }),
  };
}

export const withShownNames = (state: MoneyState, mode: AppState["mode"], language: Language): MoneyState =>
  mode === "sample" ? withSampleNames(state, language) : withOwnNames(state, language);

/** A made-up paper is named when it is added, so its name is written again for the language used now. A real one keeps its file's name. */
const withPaperNames = (app: AppState): AppState => ({
  ...app,
  businessPapers: app.businessPapers.map((paper) =>
    paper.sample ? { ...paper, title: translate(app.language, "bizSampleTitle", { p: translate(app.language, paperNames[paper.kind]) }) } : paper,
  ),
});

/** The made-up plan, and the names we filled in ourselves. What someone typed in is never changed. */
export function shownApp(saved: AppState): AppState {
  const app = withPaperNames(saved);
  const { language, mode } = app;
  if (mode === "own")
    return {
      ...app,
      core: withOwnNames(app.core, language),
      billsBefore: app.billsBefore?.map((then) => ({ ...then, recurring: then.recurring.map((bill) => ({ ...bill, name: ownName(bill.name, OWN_BILLS, language) })) })),
    };
  if (language === "en") return app;
  return {
    ...app,
    core: withSampleNames(app.core, language),
    billsBefore: app.billsBefore?.map((then) => ({ ...then, recurring: then.recurring.map((bill) => ({ ...bill, name: sampleName(bill.name, language) })) })),
    kept: app.kept.map((cut) => ({ ...cut, name: sampleName(cut.name, language) })),
    orders: app.orders.map((order) => ({ ...order, papers: order.papers.map((paper) => ({ ...paper, owner: sampleName(paper.owner, language) })) })),
  };
}

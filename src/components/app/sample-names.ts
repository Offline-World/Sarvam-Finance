import { translate, type Language, type TextKey } from "@/i18n";
import type { MoneyState } from "@/lib/money/types";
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

/** Only the made-up plan. What someone typed in themselves is never changed. */
export function shownApp(app: AppState): AppState {
  const { language, mode } = app;
  if (mode !== "sample" || language === "en") return app;
  return {
    ...app,
    core: withSampleNames(app.core, language),
    billsBefore: app.billsBefore?.map((then) => ({ ...then, recurring: then.recurring.map((bill) => ({ ...bill, name: sampleName(bill.name, language) })) })),
    kept: app.kept.map((cut) => ({ ...cut, name: sampleName(cut.name, language) })),
    orders: app.orders.map((order) => ({ ...order, papers: order.papers.map((paper) => ({ ...paper, owner: sampleName(paper.owner, language) })) })),
  };
}

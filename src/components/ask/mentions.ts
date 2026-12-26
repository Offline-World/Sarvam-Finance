import type { AppView } from "../app/use-app";

export interface Mention {
  id: string;
  name: string;
  type: "goal" | "bill" | "paper";
}

/** What a question can point at: goals, bills, and papers the person has confirmed. */
export function mentionable({ app, state }: Pick<AppView, "app" | "state">): Mention[] {
  const items: Mention[] = [
    ...state.goals.map(({ id, name }) => ({ id, name, type: "goal" as const })),
    ...state.recurring
      .filter((item) => item.direction === "out")
      .map(({ id, name }) => ({ id, name, type: "bill" as const })),
    ...app.papers
      .filter((paper) => paper.status === "ready")
      .map(({ id, title }) => ({ id, name: title, type: "paper" as const })),
  ];
  // Two papers can share a file name, and a question has only the name to go by.
  const times = new Map<string, number>();
  return items.map((item) => {
    const seen = (times.get(item.name) ?? 0) + 1;
    times.set(item.name, seen);
    return seen === 1 ? item : { ...item, name: `${item.name} (${seen})` };
  });
}

/** What "@" points at in a question, and the question without the "@". "@Rent May" is never also "@Rent". */
export function readMentions(text: string, items: Mention[]): { question: string; named: Mention[] } {
  const longestFirst = [...items].sort((a, b) => b.name.length - a.name.length);
  const named = new Set<Mention>();
  const question = text.split("@").map((part, i) => {
    if (i === 0) return part;
    const item = longestFirst.find(({ name }) => part.startsWith(name));
    if (!item) return `@${part}`;
    named.add(item);
    return part;
  }).join("");
  return { question, named: [...named] };
}

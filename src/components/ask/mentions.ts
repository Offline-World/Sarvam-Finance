import type { AppView } from "../app/use-app";

export interface Mention {
  id: string;
  name: string;
  type: "goal" | "bill" | "paper";
}

/** What a question can point at: goals, bills, and papers the person has confirmed. */
export function mentionable({ app, state }: Pick<AppView, "app" | "state">): Mention[] {
  return [
    ...state.goals.map(({ id, name }) => ({ id, name, type: "goal" as const })),
    ...state.recurring
      .filter((item) => item.direction === "out")
      .map(({ id, name }) => ({ id, name, type: "bill" as const })),
    ...app.papers
      .filter((paper) => paper.status === "ready")
      .map(({ id, title }) => ({ id, name: title, type: "paper" as const })),
  ];
}

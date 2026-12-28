import type { AppState } from "../app/store";

/**
 * Whether she asks for everything from the start. Those questions are about a salary, so for a rider, a shop, or numbers
 * that are already there, she asks what changed instead. Apart from start.tsx, so a page can ask without loading her.
 */
export const startsNew = ({ role, mode }: AppState) => role === "me" && mode === "sample";

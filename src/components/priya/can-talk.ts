import type { AppState } from "../app/store";

/**
 * Her questions are about a salary. With their own numbers already there, she asks what changed instead.
 * Apart from start.tsx, so a page can ask without loading her.
 */
export const canTalk = ({ role }: AppState) => role === "me";

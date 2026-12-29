import "server-only";
import { isDeepStrictEqual } from "node:util";
import { LANGUAGES } from "../i18n/languages";
import { sampleQuestions } from "../i18n/questions";
import type { Role } from "../lib/money/roles";
import { sampleStateOn } from "../lib/money/samples";
import type { Outcome, Turn } from "./graph";
import { PROMPT_VERSION } from "./prompt";
import { redis } from "./redis";

const asSent = (value: unknown): unknown => JSON.parse(JSON.stringify(value));
const KEEP_SECONDS = 24 * 60 * 60;
const suggested = new Set(LANGUAGES.flatMap((language) => sampleQuestions("me", language)));

/**
 * Where the answer to this question is kept, if it may be.
 * Only our own suggested questions about the unchanged "me" sample plan, so nothing a person typed or entered is ever stored.
 */
function placeFor({ text, language, state, payslips, history }: Turn, role: Role = "me"): string | undefined {
  if (role !== "me") return undefined;
  if (!process.env.VERCEL || !suggested.has(text) || history.length || payslips.length) return undefined;
  // The state came as JSON, which leaves out anything undefined.
  if (!isDeepStrictEqual(asSent(state), asSent(sampleStateOn("me", state.today)))) return undefined;
  // A new deployment may answer differently, so it starts again.
  return ["answer", PROMPT_VERSION, process.env.VERCEL_DEPLOYMENT_ID, role, language, state.today, text].join(":");
}

/** Many people press the same suggestions. The first one pays for the answer and the rest get it at once. */
export async function answerOnce(turn: Turn, answer: (turn: Turn) => Promise<Outcome>, role: Role = "me"): Promise<Outcome> {
  const place = placeFor(turn, role);
  if (!place) return answer(turn);
  try {
    const saved = await redis("GET", place);
    if (typeof saved === "string") {
      console.info("Saved answer used", { turnId: turn.turnId });
      return JSON.parse(saved) as Outcome;
    }
  } catch (error) {
    console.warn("Saved answers can't be read, so the model answers", { turnId: turn.turnId, error });
  }
  const outcome = await answer(turn);
  if (outcome.kind === "answer") {
    await redis("SET", place, JSON.stringify(outcome), "EX", KEEP_SECONDS).catch((error) => {
      console.warn("An answer couldn't be saved", { turnId: turn.turnId, error });
    });
  }
  return outcome;
}

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isLanguage, type Language } from "../i18n/languages";

export interface SavedAnswer {
  answer: string;
  language: Language;
}

const LIFETIME_MS = 24 * 60 * 60 * 1_000;
const MAX_LENGTH = 20_000;

/**
 * The browser keeps the answer and sends it back to be read aloud, so any server can do it.
 * The signature proves we wrote it. Nobody can use the voice for their own text.
 */
export function signAnswer(saved: SavedAnswer): string {
  const body = Buffer.from(JSON.stringify({ ...saved, expires: Date.now() + LIFETIME_MS })).toString("base64url");
  return `${body}.${signature(body).toString("base64url")}`;
}

/** Null if it isn't ours, was changed, or is more than a day old. */
export function readAnswer(speech: string): SavedAnswer | null {
  const [body, sent, ...rest] = speech.split(".");
  if (speech.length > MAX_LENGTH || !body || !sent || rest.length > 0) return null;
  const expected = signature(body);
  const given = Buffer.from(sent, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { answer, language, expires } = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (typeof answer !== "string" || !isLanguage(language) || !(expires > Date.now())) return null;
  return { answer, language };
}

/** Uses a key made from the Sarvam key, so there isn't another secret to set up. */
function signature(body: string): Buffer {
  const secret = process.env.SARVAM_API_KEY?.trim();
  if (!secret) throw new Error("SARVAM_API_KEY is missing. Set it in .env.local.");
  const key = createHmac("sha256", secret).update("sarvam-finance spoken answers").digest();
  return createHmac("sha256", key).update(body).digest();
}

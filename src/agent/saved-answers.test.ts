import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANGUAGES } from "../i18n/languages";
import { sampleQuestions } from "../i18n/questions";
import { sampleStateForRole } from "../lib/money/samples";
import { SAMPLE_TODAY, sampleState } from "../lib/money/sample";
import type { Outcome, Turn } from "./graph";
import { redis } from "./redis";
import { answerOnce } from "./saved-answers";

vi.mock("server-only", () => ({}));
vi.mock("./redis", () => ({ redis: vi.fn() }));

const outcome: Outcome = { kind: "answer", text: "Start with eating out.", runs: [] };
/** The state is what the server gets: JSON leaves out anything undefined. */
const suggestion: Turn = { turnId: "t", text: "Where can I save?", language: "en", state: JSON.parse(JSON.stringify(sampleState(SAMPLE_TODAY))), payslips: [], history: [] };
const model = vi.fn(async (): Promise<Outcome> => outcome);

beforeEach(() => {
  vi.stubEnv("VERCEL", "1");
  const saved = new Map<unknown, unknown>();
  vi.mocked(redis).mockImplementation(async (name, key, value) => (name === "GET" ? saved.get(key) ?? null : saved.set(key, value) && "OK"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.mocked(redis).mockReset();
  model.mockClear();
});

describe("saved answers", () => {
  it("asks the model once for a suggested question", async () => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    expect(await answerOnce(suggestion, model)).toEqual(outcome);
    expect(await answerOnce(suggestion, model)).toEqual(outcome);
    expect(model).toHaveBeenCalledOnce();
    await answerOnce({ ...suggestion, language: "hi" }, model);
    expect(model).toHaveBeenCalledTimes(2);
  });

  it.each<[string, Partial<Turn>]>([
    ["a question the person typed", { text: "Where can I save? My name is Asha" }],
    ["their own numbers", { state: { ...sampleState(SAMPLE_TODAY), balance: 18_001 } }],
    ["a question inside a chat", { history: [{ text: "Hi" }] }],
  ])("never stores %s", async (_, change) => {
    await answerOnce({ ...suggestion, ...change }, model);
    expect(redis).not.toHaveBeenCalled();
    expect(model).toHaveBeenCalledOnce();
  });

  it("doesn't save an answer that failed the number check", async () => {
    model.mockResolvedValueOnce({ kind: "unchecked", runs: [] });
    await answerOnce(suggestion, model);
    expect(vi.mocked(redis).mock.calls.map(([name]) => name)).toEqual(["GET"]);
  });

  it("still answers when the database is down", async () => {
    vi.mocked(redis).mockRejectedValue(new Error("down"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await answerOnce(suggestion, model)).toEqual(outcome);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("never reuses or stores saved answers for a non-me role", async () => {
    await answerOnce(suggestion, model, "business");
    expect(redis).not.toHaveBeenCalled();
    expect(model).toHaveBeenCalledOnce();
  });

  it.each(LANGUAGES)("stores every suggestion shown to me in %s", async (language) => {
    for (const text of sampleQuestions("me", language)) await answerOnce({ ...suggestion, language, text }, model);
    const stored = vi.mocked(redis).mock.calls.filter(([name]) => name === "SET");
    expect(stored).toHaveLength(sampleQuestions("me", language).length);
  });

  it.each(["delivery", "business"] as const)("never stores the %s suggestions, whoever asks them", async (role) => {
    for (const language of LANGUAGES)
      for (const text of sampleQuestions(role, language)) {
        const turn = { ...suggestion, language, text };
        await answerOnce(turn, model);
        await answerOnce({ ...turn, state: sampleStateForRole(role, SAMPLE_TODAY) }, model, role);
      }
    expect(redis).not.toHaveBeenCalled();
  });
});

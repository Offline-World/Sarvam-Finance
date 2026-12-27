import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { AppView } from "../app/use-app";
import { HomeVoice } from "./home-voice";
import type { VoiceCheck } from "./use-ask";

const asking = vi.hoisted(() => ({ check: null as VoiceCheck | null }));
vi.mock("./use-ask", () => ({
  useAsk: () => ({ check: asking.check, workingId: "q1", workingStage: "calculating", reached: ["status.calculating"] }),
}));
vi.mock("./use-dictation", () => ({ useDictation: () => ({ stage: null, note: "", level: () => 0 }) }));
vi.mock("./use-reply-playback", () => ({ useReplyPlayback: () => ({ speaking: false, trouble: "" }) }));

const view = { app: { turns: [] }, t: (key: string) => key, language: "en" } as unknown as AppView;
const render = () => renderToStaticMarkup(<HomeVoice view={view} />);

describe("the home microphone", () => {
  it("says what is being worked on", () => {
    asking.check = null;
    expect(render()).toContain("Calculating…");
  });

  it("shows no working message while it waits for Yes", () => {
    asking.check = { id: "q1", question: "I spent 200", lines: ["You spent ₹200"], accept: () => {}, change: () => {} };
    const html = render();
    expect(html).toContain("You spent ₹200");
    expect(html).not.toContain("Calculating");
    expect(html).not.toContain("aria-current");
  });
});

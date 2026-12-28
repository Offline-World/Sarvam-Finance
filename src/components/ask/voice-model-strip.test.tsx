import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { VoicePhase } from "./home-voice";
import { VoiceModelStrip } from "./voice-model-strip";

const render = (phase: VoicePhase) => renderToStaticMarkup(<VoiceModelStrip phase={phase} label="Voice steps" engine="our engine" />);

describe("voice model strip", () => {
  it.each([
    ["writing", "Sarvam Saaras"],
    ["understanding", "DeepSeek on Sarvam"],
    ["calculating", "our engine"],
    ["speaking", "Sarvam Bulbul"],
  ] as const)("highlights only the step for %s", (phase, name) => {
    const html = render(phase);
    const active = html.split('<li aria-current="step">');
    expect(active).toHaveLength(2);
    expect(active[1].split("</li>")[0]).toMatch(new RegExp("<span>" + name + "</span>$"));
  });

  it.each(["ready", "listening", "checking", "answered"] as const)("shows the sequence without an active step during %s", (phase) => {
    const html = render(phase);
    expect(html).not.toContain("aria-current");
    expect(html).toMatch(/Saaras.*DeepSeek.*our engine.*Bulbul/);
  });
});

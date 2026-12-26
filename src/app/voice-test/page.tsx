"use client";

import { useRef, useState } from "react";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";
import { playAnswer, type Playback } from "@/voice/player";
import { recordingToText, startRecording, type Recording } from "@/voice/recorder";
import { VoiceError } from "@/voice/shared";

/** Temporary page for trying listening before the real screens exist. */
export default function VoiceTest() {
  const [language, setLanguage] = useState<Language>("te");
  const [state, setState] = useState<"idle" | "recording" | "sending">("idle");
  const [lines, setLines] = useState<string[]>([]);
  const [playing, setPlaying] = useState<string | null>(null);
  const playback = useRef<Playback | null>(null);
  const recording = useRef<Recording | null>(null);

  async function start() {
    try {
      recording.current = await startRecording();
      setState("recording");
      const audio = await recording.current.done;
      if (!audio) return;
      setState("sending");
      const startedAt = performance.now();
      const { text, detectedLanguage } = await recordingToText(audio, language);
      const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
      setLines((old) => [`${text}  [${detectedLanguage ?? "?"}, ${seconds}s]`, ...old]);
    } catch (error) {
      const code = error instanceof VoiceError ? error.code : "general";
      setLines((old) => [`⚠ ${translate(language, `error.${code}`)}`, ...old]);
    } finally {
      setState("idle");
    }
  }

  async function toggleAnswer(turnId: string) {
    if (playing === turnId) return playback.current?.stop();
    const mine = (playback.current = playAnswer(turnId));
    setPlaying(turnId);
    try {
      await mine.done;
      setLines((old) => [`▶ ${turnId} finished`, ...old]);
    } catch (error) {
      const code = error instanceof VoiceError ? error.code : "general";
      setLines((old) => [`⚠ ${translate(language, `error.${code}`)}`, ...old]);
    }
    if (playback.current === mine) setPlaying(null);
  }

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4">
      <h1 className="text-2xl font-semibold">Voice test</h1>
      <select className="border p-3" value={language} onChange={(event) => setLanguage(event.target.value as Language)}>
        {LANGUAGES.map((code) => <option key={code} value={code}>{LANGUAGE_NAMES[code]}</option>)}
      </select>
      <button
        className="rounded bg-black p-4 text-white disabled:opacity-50"
        disabled={state === "sending"}
        onClick={() => (state === "recording" ? recording.current?.stop() : start())}
      >
        {state === "recording" ? translate(language, "action.stop") : translate(language, "action.speak")}
      </button>
      <p>{state === "recording" ? translate(language, "status.listening") : state === "sending" ? "…" : ""}</p>
      <div className="flex gap-2">
        {(["te", "hi", "en"] as const).map((code) => (
          <button key={code} className="flex-1 rounded border p-3" onClick={() => toggleAnswer(`sample-${code}`)}>
            {translate(code, playing === `sample-${code}` ? "action.stop" : "action.listen")}
          </button>
        ))}
      </div>
      <ol className="flex flex-col gap-2">{lines.map((line, i) => <li key={lines.length - i} className="border p-3">{line}</li>)}</ol>
    </main>
  );
}

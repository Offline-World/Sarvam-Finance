import { VoiceError } from "./shared";

/** A moment of silence. Playing it during the tap lets iPhones play the real audio once it arrives. */
const SILENCE = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";
const MAX_KEPT = 20;

export interface Playback {
  /** Settles when the answer finishes or is stopped. Rejects with a VoiceError if it can't be played. */
  done: Promise<void>;
  /** The current playback loudness, from 0 to 1. */
  level(): number;
  /** Where in the answer it is, in seconds. Null before the sound starts. */
  at(): { time: number; duration: number } | null;
  stop(): void;
}

let player: HTMLAudioElement | null = null;
let current: Playback | null = null;
let audioContext: AudioContext | null = null;
let meter: { analyser: AnalyserNode; samples: Float32Array<ArrayBuffer> } | undefined;
/** Audio already fetched, so listening again costs nothing. */
const kept = new Map<string, Blob>();

/** Call this from a tap when the answer to play will only arrive later. */
export function unlockPlayer(): void {
  current?.stop();
  const audio = (player ??= new Audio());
  prepareMeter(audio);
  audio.src = SILENCE;
  audio.play().catch(() => {});
}

/** Whether the browser plays sound now. Most wait for a tap on the page first, unless the person has allowed sound for this site. */
export async function canPlaySound(): Promise<boolean> {
  if (navigator.userActivation?.hasBeenActive) return true;
  return new Audio(SILENCE).play().then(() => true, () => false);
}

/** An answer has a sound of its own in each language it is shown in. */
const keptAs = (turnId: string, speech: string) => `${turnId}:${speech.slice(-43)}`;

/** Read an answer aloud from its signed copy. Call it directly from the tap. Stops anything already playing. */
export const playAnswer = (turnId: string, speech: string) => play(keptAs(turnId, speech), (signal) => fetchAnswer(speech, signal));

/** Get an answer ready while something else plays. */
export async function fetchAhead(turnId: string, speech: string): Promise<void> {
  const id = keptAs(turnId, speech);
  if (!kept.has(id)) keep(id, await fetchAnswer(speech, new AbortController().signal));
}

/** Play one of our own recordings from public/. */
export const playRecording = (src: string) =>
  play(src, async (signal) => {
    const response = await fetch(src, { signal }).catch((cause) => { throw new VoiceError("offline", true, { cause }); });
    if (!response.ok) throw new VoiceError("general", false);
    return response.blob();
  });

function play(id: string, load: (signal: AbortSignal) => Promise<Blob>): Playback {
  current?.stop();
  const audio = (player ??= new Audio());
  const abort = new AbortController();
  let answerLoaded = false;
  prepareMeter(audio);
  audio.src = SILENCE;
  audio.play().catch(() => {});

  const run = async () => {
    const blob = kept.get(id) ?? keep(id, await load(abort.signal));
    if (abort.signal.aborted) return;
    const url = URL.createObjectURL(blob);
    try {
      await new Promise<void>((resolve, reject) => {
        const fail = (cause: unknown) => reject(new VoiceError("general", true, { cause }));
        abort.signal.addEventListener("abort", () => { audio.pause(); resolve(); }, { once: true });
        audio.onended = () => resolve();
        audio.onerror = () => fail(audio.error);
        audio.src = url;
        answerLoaded = true;
        audio.play().catch((error) => { if (!abort.signal.aborted) fail(error); });
      });
    } finally {
      answerLoaded = false;
      URL.revokeObjectURL(url);
    }
  };
  const playback: Playback = {
    done: run().catch((error) => { if (!abort.signal.aborted) throw error; }),
    level: () => current === playback && answerLoaded && !abort.signal.aborted && !audio.paused && !audio.ended
      ? readLevel() : 0,
    at: () => current === playback && answerLoaded && audio.duration > 0 ? { time: audio.currentTime, duration: audio.duration } : null,
    stop: () => abort.abort(),
  };
  current = playback;
  return playback;
}

/** Attach to the shared element only once, after the context can pass sound through. */
function prepareMeter(audio: HTMLAudioElement): void {
  if (typeof AudioContext === "undefined") return;
  const warn = (error: unknown) => console.warn("Playback loudness couldn't be measured", error);
  try {
    const context = (audioContext ??= new AudioContext());
    const connect = () => {
      if (meter || context.state !== "running") return;
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      const samples = new Float32Array(analyser.fftSize);
      analyser.connect(context.destination);
      context.createMediaElementSource(audio).connect(analyser);
      meter = { analyser, samples };
    };
    if (context.state === "running") connect();
    else void context.resume().then(connect).catch(warn);
  } catch (error) {
    warn(error);
  }
}

function readLevel(): number {
  if (!meter || audioContext?.state !== "running") return 0;
  const { analyser, samples } = meter;
  analyser.getFloatTimeDomainData(samples);
  return Math.min(1, Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length));
}

async function fetchAnswer(speech: string, signal: AbortSignal): Promise<Blob> {
  const response = await fetch("/api/agent/speak", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ speech }), signal,
  }).catch((cause) => { throw new VoiceError("offline", true, { cause }); });
  if (!response.ok) {
    const reply = await response.json().catch(() => null);
    throw new VoiceError(reply?.code ?? "general", reply?.canRetry ?? true);
  }
  return response.blob();
}

function keep(id: string, blob: Blob): Blob {
  const oldest = kept.keys().next();
  if (kept.size >= MAX_KEPT && !oldest.done) kept.delete(oldest.value);
  kept.set(id, blob);
  return blob;
}

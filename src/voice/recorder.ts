import type { Language } from "../i18n/languages";
import { MAX_RECORDING_MS, MIN_AUDIO_BYTES, VoiceError, type ListenResult, type ToldResult } from "./shared";
import { isSilent } from "./silence";

export interface Recording {
  /** The audio once recording stops, or null if it was cancelled. */
  done: Promise<Blob | null>;
  /** How loud the person is right now, from 0 to 1. */
  level(): number;
  stop(): void;
  cancel(): void;
}

/**
 * What to record in. Safari, and every browser on an iPhone, says it can record WebM, but an iPhone's WebM recordings
 * arrived empty, so those record MP4. Chrome, Edge, Firefox and Android record WebM.
 */
export function recordingType(userAgent: string, supports: (type: string) => boolean): string | undefined {
  const safari = userAgent.includes("AppleWebKit") && !/Chrome|Chromium|Android/.test(userAgent);
  return (safari ? ["audio/mp4", "audio/webm"] : ["audio/webm", "audio/mp4"]).find(supports);
}

/** Ask for the microphone and start recording. Stops by itself just before Sarvam's 30-second limit. */
export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined")
    throw new VoiceError("microphoneBlocked", false);
  const stream = await navigator.mediaDevices
    .getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    .catch((cause) => { throw new VoiceError("microphoneBlocked", true, { cause }); });

  const { level, close } = listenToLevel(stream);
  const release = () => {
    close();
    stream.getTracks().forEach((track) => track.stop());
  };
  try {
    const mimeType = recordingType(navigator.userAgent, (type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    let cancelled = false;
    const stop = () => { if (recorder.state !== "inactive") recorder.stop(); };
    const timer = setTimeout(stop, MAX_RECORDING_MS);

    const done = new Promise<Blob | null>((resolve) => {
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = () => {
        clearTimeout(timer);
        release();
        resolve(cancelled ? null : new Blob(chunks, { type: recorder.mimeType }));
      };
    });
    recorder.start();
    return { done, level, stop, cancel: () => { cancelled = true; stop(); } };
  } catch (cause) {
    release();
    throw new VoiceError("general", true, { cause });
  }
}

/** Only for showing that the microphone hears something. Recording works without it. */
function listenToLevel(stream: MediaStream): { level: () => number; close: () => void } {
  try {
    const audio = new AudioContext();
    const analyser = new AnalyserNode(audio, { fftSize: 512 });
    audio.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    return {
      level() {
        analyser.getFloatTimeDomainData(wave);
        return Math.min(1, Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length) * 6);
      },
      close: () => void audio.close(),
    };
  } catch (error) {
    console.warn("The microphone's loudness can't be shown", error);
    return { level: () => 0, close: () => {} };
  }
}

/** Send a recording to be written down. A `short` answer is taken to be in the chosen language. Show the text to the user before asking the agent. */
export async function recordingToText(audio: Blob, language: Language, signal?: AbortSignal, short = false): Promise<ListenResult> {
  return send("/api/agent/listen", audio, language, signal, short ? { short: "1" } : {});
}

/** Send a recording of all the answers at once. */
export const recordingToAnswers = (audio: Blob, language: Language, signal?: AbortSignal): Promise<ToldResult> =>
  send("/api/agent/tell", audio, language, signal);

async function send(path: string, audio: Blob, language: Language, signal?: AbortSignal, more: Record<string, string> = {}) {
  if (await soundsSilent(audio)) throw new VoiceError("notHeard", true);
  const body = new FormData();
  body.set("audio", audio, "recording");
  body.set("language", language);
  for (const [name, value] of Object.entries(more)) body.set(name, value);
  const response = await fetch(path, { method: "POST", body, signal }).catch((cause) => {
    if (signal?.aborted) throw cause;
    throw new VoiceError("offline", true, { cause });
  });
  const reply = await response.json().catch(() => null);
  if (!response.ok || !reply) throw new VoiceError(reply?.code ?? "general", reply?.canRetry ?? true);
  return reply;
}

async function soundsSilent(audio: Blob): Promise<boolean> {
  if (audio.size < MIN_AUDIO_BYTES) return true;
  try {
    const decoded = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(await audio.arrayBuffer());
    return isSilent(decoded.getChannelData(0), decoded.sampleRate);
  } catch {
    return false; // Some browsers can't decode their own recordings. Let Sarvam try.
  }
}

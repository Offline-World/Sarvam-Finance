import { useEffect, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import type { Language } from "@/i18n";
import { playAnswer, type Playback } from "@/voice/player";
import { wordsSaid } from "@/voice/spoken-words";
import { VoiceError, type VoiceErrorCode } from "@/voice/shared";
import type { Turn } from "../app/store";

/** How far she is through an answer, so the screen shows only what she has said. */
export interface Telling {
  id: string;
  words: number;
  /** How much of the rest of the answer is on screen, from 0 (none) to 3 (all). */
  stage: number;
}
/** If no sound has started by now, the answer is shown without it. */
const LATE_MS = 6_000;
/** How far into her voice each further part of the answer comes in. */
const STAGES = [0.3, 0.55, 0.75];

/** Plays the signed reply only while its voice surface is mounted. */
export function useReplyPlayback(language: Language) {
  const playback = useRef<Playback | null>(null);
  const active = useRef(true);
  const [speaking, setSpeaking] = useState(false);
  const [trouble, setTrouble] = useState<VoiceErrorCode | null>(null);
  const [telling, setTelling] = useState<Telling | null>(null);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      playback.current?.stop();
      setTelling(null);
    };
  }, []);

  /** With `tell`, the answer comes onto the screen as she says it. */
  const play = async ({ id, reply }: Turn, tell = false) => {
    if (!active.current || !reply?.speech) return;
    setTrouble(null);
    setSpeaking(true);
    const current = (playback.current = playAnswer(id, reply.speech));
    let frame = 0;
    let late: ReturnType<typeof setTimeout> | undefined;
    setTelling(tell ? { id, words: 0, stage: 0 } : null);
    if (tell) {
      /** Words already shown aren't hidden again if the sound arrives after all. */
      let gaveUp = false;
      late = setTimeout(() => {
        gaveUp = true;
        setTelling(null);
      }, LATE_MS);
      let shown = "";
      const follow = () => {
        frame = requestAnimationFrame(follow);
        const at = current.at();
        if (!at || gaveUp || playback.current !== current) return;
        clearTimeout(late);
        const words = wordsSaid(reply.text, at.duration, at.time);
        const stage = STAGES.filter((from) => at.time >= from * at.duration).length;
        if (shown === `${words} ${stage}`) return;
        shown = `${words} ${stage}`;
        setTelling({ id, words, stage });
      };
      follow();
    }
    try {
      await current.done;
    } catch (error) {
      if (!(error instanceof VoiceError)) throw error;
      if (active.current && playback.current === current) setTrouble(error.code);
    } finally {
      clearTimeout(late);
      cancelAnimationFrame(frame);
      if (active.current && playback.current === current) {
        setSpeaking(false);
        setTelling(null);
      }
    }
  };
  return { play, speaking, telling, trouble: trouble && translate(language, `error.${trouble}`), clearTrouble: () => setTrouble(null), stopPlaying: () => playback.current?.stop() };
}

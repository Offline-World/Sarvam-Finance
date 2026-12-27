import { useEffect, useRef, useState } from "react";
import { translate } from "@/i18n/translate";
import type { Language } from "@/i18n";
import { playAnswer, type Playback } from "@/voice/player";
import { VoiceError } from "@/voice/shared";
import type { Turn } from "../app/store";

/** Plays the signed reply only while its voice surface is mounted. */
export function useReplyPlayback(language: Language) {
  const playback = useRef<Playback | null>(null);
  const active = useRef(true);
  const [speaking, setSpeaking] = useState(false);
  const [trouble, setTrouble] = useState("");
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      playback.current?.stop();
    };
  }, []);

  const play = async ({ id, reply }: Turn) => {
    if (!active.current || !reply?.speech) return;
    setTrouble("");
    setSpeaking(true);
    const current = (playback.current = playAnswer(id, reply.speech));
    try {
      await current.done;
    } catch (error) {
      if (!(error instanceof VoiceError)) throw error;
      if (active.current && playback.current === current) setTrouble(translate(language, `error.${error.code}`));
    } finally {
      if (active.current && playback.current === current) setSpeaking(false);
    }
  };
  return { play, speaking, trouble, clearTrouble: () => setTrouble(""), stopPlaying: () => playback.current?.stop() };
}

import { useEffect, useId, useRef } from "react";
import { unlockPlayer } from "@/voice/player";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import type { VoiceCheck } from "./use-ask";
import "./voice-check.css";

export function VoiceCheckLine({ check, t, onYes, onChange }: {
  check: VoiceCheck;
  t: AppView["t"];
  onYes: () => void;
  onChange: (question: string) => void;
}) {
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => { group.current?.focus(); }, []);
  return (
    <div className="voice-check" ref={group} tabIndex={-1} role="group" aria-label={t("voiceCheckLabel")} aria-describedby={id}>
      <div id={id} className="voice-check-lines">
        {check.lines.map((line, index) => <p key={index}>{line}</p>)}
      </div>
      <div className="voice-check-actions">
        <Button look="main" onClick={() => {
          unlockPlayer();
          onYes();
          check.accept();
        }}>{t("voiceCheckYes")}</Button>
        <Button onClick={() => {
          check.change();
          onChange(check.question);
        }}>{t("voiceCheckChange")}</Button>
      </div>
    </div>
  );
}

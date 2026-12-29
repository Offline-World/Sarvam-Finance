import { useEffect, useRef, useState } from "react";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";
import type { Order } from "@/lib/money/orders";
import { VoiceError, type VoiceErrorCode } from "@/voice/shared";
import { Button, Field } from "../app/ui";
import type { AppView } from "../app/use-app";
import { reminderFor } from "./rows";

/** A payment reminder for one order's buyer, in their language. Nothing is sent, or made before the button is pressed. */
export function BuyerReminderPreview({ view, order }: { view: AppView; order: Order }) {
  const reminder = reminderFor(order, view.state);
  /** Starts as the language saved for the buyer, which can differ from the page's. */
  const [chosen, setChosen] = useState<Language>();
  if (!reminder) return null;

  return (
    <details className="buyer-reminder">
      <summary>{view.t("reminderPreview")}</summary>
      <div className="buyer-reminder-body">
        <Field label={view.t("reminderIn")}>
          <select value={chosen ?? reminder.language} onChange={(event) => setChosen(event.target.value as Language)}>
            {LANGUAGES.map((code) => <option key={code} value={code} lang={code}>{LANGUAGE_NAMES[code]}</option>)}
          </select>
        </Field>
        <Preview key={JSON.stringify([order.id, reminder, chosen])} view={view} {...reminder} language={chosen ?? reminder.language} />
      </div>
    </details>
  );
}

function Preview({ view, amount, dueDate, language }: { view: AppView; amount: number; dueDate: string; language: Language }) {
  const [preview, setPreview] = useState<{ text: string; audio: string }>();
  const [error, setError] = useState<VoiceErrorCode>();
  const [busy, setBusy] = useState(false);
  const work = useRef<AbortController | null>(null);
  useEffect(() => () => work.current?.abort(), []);

  const generate = async () => {
    if (work.current) return;
    const controller = (work.current = new AbortController());
    const { signal } = controller;
    setBusy(true);
    setError(undefined);
    setPreview(undefined);
    try {
      const response = await fetch("/api/agent/reminder", {
        method: "POST", headers: { "Content-Type": "application/json" }, signal,
        body: JSON.stringify({ amount, dueDate, language }),
      }).catch((cause) => { throw new VoiceError("offline", true, { cause }); });
      if (!response.ok) {
        if (response.status === 503) throw new VoiceError("unavailable", false);
        if (response.status === 429) throw new VoiceError("tooManyRequests", true);
        throw new VoiceError("general", response.status >= 500);
      }
      const result = await response.json();
      if (result?.preview !== true || result.language !== language || typeof result.text !== "string" ||
        !result.text.trim() || typeof result.audio !== "string" || !result.audio) throw new VoiceError("general", true);
      if (!signal.aborted) setPreview({ text: result.text, audio: result.audio });
    } catch (cause) {
      if (!signal.aborted) setError(cause instanceof VoiceError ? cause.code : "general");
    } finally {
      work.current = null;
      if (!signal.aborted) setBusy(false);
    }
  };

  return (
    <>
      <div className="row">
        <Button type="button" disabled={busy} onClick={() => void generate()}>{view.t("reminderCreate")}</Button>
        <span className="muted small" role="status">{busy && view.t("working")}</span>
      </div>
      {error && <p role="alert">{translate(view.language, `error.${error}`)}</p>}
      <div aria-live="polite">
        {preview && (
          <>
            <p lang={language}>{preview.text}</p>
            <audio
              controls preload="none" aria-label={view.t("reminderPreview")}
              src={"data:audio/mpeg;base64," + preview.audio} onError={() => setError("general")}
            />
          </>
        )}
      </div>
    </>
  );
}

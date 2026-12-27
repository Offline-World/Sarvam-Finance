import { useEffect, useRef, useState } from "react";
import { isLanguage, type Language } from "@/i18n/languages";
import { translate } from "@/i18n/translate";
import type { Dated } from "@/lib/money/types";
import { VoiceError, type VoiceErrorCode } from "@/voice/shared";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";

export function BuyerReminderPreview({ view }: { view: AppView }) {
  const [selected, setSelected] = useState("");
  const { app, state, t } = view;
  const orders = app.orders.flatMap((order) => {
    const payment = state.dated?.find(({ id, direction, amount }) => id === order.paymentId && direction === "in" && amount > 0);
    return payment && isLanguage(order.buyerLanguage) ? [{ order, payment }] : [];
  });
  const chosen = orders.find(({ order }) => order.id === selected) ?? orders[0];
  if (!chosen) return null;
  const { order, payment } = chosen;

  return (
    <details className="buyer-reminder">
      <summary>{t("reminderPreview")}</summary>
      <div className="buyer-reminder-body">
        {orders.length > 1 && (
          <label>
            {t("reminderOrder")}{" "}
            <select value={order.id} onChange={(event) => setSelected(event.target.value)}>
              {orders.map(({ order: item }) => <option key={item.id} value={item.id}>{item.buyer} · {item.id}</option>)}
            </select>
          </label>
        )}
        {orders.length === 1 && <p className="small">{order.buyer}</p>}
        <Preview
          key={JSON.stringify([order.id, payment.amount, payment.date, order.buyerLanguage])}
          view={view} payment={payment} language={order.buyerLanguage}
        />
      </div>
    </details>
  );
}

function Preview({ view, payment, language }: { view: AppView; payment: Dated; language: Language }) {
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
        body: JSON.stringify({ amount: payment.amount, dueDate: payment.date, language }),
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

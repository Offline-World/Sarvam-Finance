import { useEffect, useRef, useState } from "react";
import type { SampleAnswer } from "@/agent/mcp-sample";
import type { TextKey } from "@/i18n";
import type { ShownRole } from "@/lib/money/roles";
import { BigAmount, Button, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import "./connector.css";

const QUESTIONS: Record<ShownRole, TextKey> = { me: "connectAsk", delivery: "homeAskDelivery", business: "homeAskBusiness" };

type Call = { status: "idle" | "calling" | "failed" } | { status: "answered"; answer: SampleAnswer };

/**
 * How Sarvam's MCP connector brings these calculations to an agent, with a real call to our server.
 * Sarvam still has to approve the server, so the call skips the agent and the page says so.
 */
export function Connector({ view: { t, app, date } }: { view: AppView }) {
  const [call, setCall] = useState<Call>({ status: "idle" });
  const open = useRef<AbortController>(null);
  useEffect(() => () => open.current?.abort(), []);

  const ask = async () => {
    const controller = new AbortController();
    open.current = controller;
    setCall({ status: "calling" });
    try {
      const response = await fetch(`/api/mcp/sample?plan=${app.role}`, { signal: controller.signal });
      if (!response.ok) throw new Error(`The sample answer failed with ${response.status}`);
      const answer = (await response.json()) as SampleAnswer;
      setCall({ status: "answered", answer });
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      setCall({ status: "failed" });
    }
  };

  const calling = call.status === "calling";
  return (
    <section className="connector" aria-labelledby="connector">
      <div className="connector-intro">
        <h2 id="connector">{t("connectTitle")}</h2>
        <p>{t("connectHelp")}</p>
      </div>
      <ol className="connector-line">
        <li>
          <b>{t("connectYou")}</b>
          <span>“{t(QUESTIONS[app.role])}”</span>
        </li>
        <li data-waiting>
          <b>{t("connectAgent")}</b>
          <span>{t("connectAgentHelp")}</span>
          <small>{t("connectReview")}</small>
        </li>
        <li>
          <b>PennyFlow</b>
          <span>{t("connectEngine")}</span>
        </li>
      </ol>
      <div className="connector-call">
        <div className="connector-answer" aria-live="polite">
          {call.status === "answered" && <Answer answer={call.answer} t={t} date={date} />}
          {call.status === "failed" && (
            <p className="connector-failed">
              <Icon name="unsafe" size={18} />
              {t("connectFailed")}
            </p>
          )}
        </div>
        <Button look="main" onClick={ask} aria-disabled={calling || undefined} disabled={calling}>
          {t(calling ? "connectCalling" : call.status === "idle" ? "connectTry" : "connectAgain")}
        </Button>
        <p className="connector-note">{t("connectNote")}</p>
      </div>
    </section>
  );
}

function Answer({ answer: { tool, ms, date: on, goal, left }, t, date }: { answer: SampleAnswer } & Pick<AppView, "t" | "date">) {
  return (
    <>
      <p>{goal ?? t("leftOn", { d: date(on, { day: "numeric", month: "long" }) })}</p>
      {left === undefined ? <p className="connector-date">{date(on)}</p> : <BigAmount amount={left} />}
      <p className="connector-from">{t("connectFrom", { n: tool, s: (ms / 1000).toFixed(1) })}</p>
    </>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { newId, paperFields, update, type Paper, type PaperField } from "../app/store";
import { Button, Field, Icon, readNumber } from "../app/ui";
import { useApp, type AppView } from "../app/use-app";

const names: Record<PaperField, TextKey> = {
  net: "fieldNet",
  paidOn: "fieldPaidOn",
  basic: "fieldBasic",
  hra: "fieldHra",
};
/** Made-up payslip for the sample person. */
const samplePayslip: Paper["fields"] = { net: "65000", paidOn: "2026-12-01", basic: "32500", hra: "13000" };
const noFields: Paper["fields"] = { net: "", paidOn: "", basic: "", hra: "" };

export function PapersPage() {
  const view = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  if (!view) return null;
  const { app, t } = view;
  const open = app.papers.find((paper) => paper.id === openId);
  if (open) return <PaperReview key={open.id} view={view} paper={open} onClose={() => setOpenId(null)} />;

  const add = (title: string, sample: boolean) => {
    const id = newId();
    update((draft) => {
      draft.papers.unshift({
        id,
        title,
        sample,
        status: "needs_review",
        fields: sample ? samplePayslip : noFields,
        checked: false,
      });
    });
    setOpenId(id);
  };
  return (
    <div className="page stack">
      <div className="page-head">
        <h1>{t("papers")}</h1>
        <p className="lead">{t("papersHelp")}</p>
      </div>
      <div className="row">
        <Button look="main" onClick={() => add(t("samplePayslip"), true)}>
          {t("addSample")}
        </Button>
        <label className="button button-plain">
          {t("ownFile")}
          <input
            type="file"
            className="visually-hidden"
            accept=".pdf,image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) add(file.name, false);
            }}
          />
        </label>
      </div>
      {app.papers.length === 0 ? (
        <div className="columns">
          <p className="note">{t("noPapers")}</p>
          <Payslip view={view} />
        </div>
      ) : (
        <ul className="lines">
          {app.papers.map((paper) => (
            <li key={paper.id}>
              <span>
                <b>{paper.title}</b>
                <small>{t(paper.status === "ready" ? "paperReady" : "paperWaiting")}</small>
              </span>
              <Button look={paper.status === "ready" ? "plain" : "main"} onClick={() => setOpenId(paper.id)}>
                {t(paper.status === "ready" ? "open" : "checkIt")}
              </Button>
              <Button
                aria-label={`${t("delete")}: ${paper.title}`}
                onClick={() =>
                  update((draft) => {
                    draft.papers = draft.papers.filter(({ id }) => id !== paper.id);
                  }, t("paperDeleted"))
                }
              >
                {t("delete")}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PaperReview({ view, paper, onClose }: { view: AppView; paper: Paper; onClose: () => void }) {
  const { t, state } = view;
  const [error, setError] = useState<TextKey | null>(null);
  const [checked, setChecked] = useState(paper.checked || !paper.sample);
  const ready = paper.status === "ready";
  const salary = state.recurring.find((item) => item.direction === "in");
  const net = Number(paper.fields.net);

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked) return setError("checkHraFirst");
    const form = new FormData(event.currentTarget);
    const fields = Object.fromEntries(
      paperFields.map((name) => {
        const value = String(form.get(name));
        return [name, name === "paidOn" ? value : String(readNumber(value))];
      }),
    ) as Paper["fields"];
    if (!fields.paidOn || !(["net", "basic", "hra"] as const).every((name) => Number(fields[name]) >= 0))
      return setError("errFillAll");
    update((draft) => {
      Object.assign(
        draft.papers.find(({ id }) => id === paper.id)!,
        { fields, checked: true, status: "ready" },
      );
    });
  };

  return (
    <div className="page">
      <Button look="link" className="back" onClick={onClose}>
        <Icon name="previous" /> {t("allPapers")}
      </Button>
      <div className="columns two">
        <div className="stack">
          <div>
            <h1>{t(ready ? "youConfirmed" : paper.sample ? "isThisRight" : "typeItIn")}</h1>
            <p className="lead">{t(ready ? "youConfirmedWhy" : paper.sample ? "isThisRightWhy" : "typeItInWhy")}</p>
          </div>
          <form onSubmit={confirm} className="stack" noValidate>
            {paperFields.map((name) => (
              <Field key={name} label={t(names[name])}>
                <input
                  name={name}
                  readOnly={ready}
                  type={name === "paidOn" ? "date" : "text"}
                  inputMode={name === "paidOn" ? undefined : "numeric"}
                  defaultValue={
                    name === "paidOn" || !paper.fields[name]
                      ? paper.fields[name]
                      : Number(paper.fields[name]).toLocaleString("en-IN")
                  }
                />
              </Field>
            ))}
            {!ready && !checked && (
              <div className="note row between">
                <span>{t("hraHard")}</span>
                <Button
                  onClick={() => {
                    setChecked(true);
                    setError(null);
                  }}
                >
                  {t("itMatches")}
                </Button>
              </div>
            )}
            <p className="error" role="alert">
              {error && t(error)}
            </p>
            {!ready && (
              <div>
                <Button look="main" type="submit">
                  {t("confirm4")}
                </Button>
              </div>
            )}
            {ready && salary && net > 0 && net !== salary.amount && (
              <div>
                <Button
                  onClick={() =>
                    update((draft) => {
                      draft.core.recurring.find((item) => item.id === salary.id)!.amount = net;
                    }, t("salaryUpdated"))
                  }
                >
                  {t("updateSalary", { a: formatMoney(net) })}
                </Button>
              </div>
            )}
          </form>
        </div>
        {paper.sample && <Payslip view={view} />}
      </div>
    </div>
  );
}

function Payslip({ view: { t, date } }: { view: AppView }) {
  return (
    <figure className="payslip">
      <div>
        <p className="row between">
          <b>{t("payslip")}</b>
          <span>{t("samplePage")}</span>
        </p>
        {paperFields.map((name) => (
          <p key={name} className="payslip-line" data-hard={name === "hra" || undefined}>
            <span>{t(names[name])}</span>
            <b>{name === "paidOn" ? date(samplePayslip.paidOn) : formatMoney(Number(samplePayslip[name]))}</b>
          </p>
        ))}
      </div>
      <figcaption>{t("payslipNote")}</figcaption>
    </figure>
  );
}

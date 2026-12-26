import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import { mentionNext } from "../ask/composer";
import { mentionable } from "../ask/mentions";
import { paperNames, samplePaper, sumsDiffer } from "./payslip";
import { TAX_FIGURES, yearNamed } from "@/documents/payslip-figures";
import { payslipFields, update, type Paper } from "./store";
import { Button, Field, FileButton, Icon, readNumber } from "./ui";
import type { AppView } from "./use-app";

export interface OwnFile {
  url: string;
  name: string;
  isPdf: boolean;
}

/** What is in the boxes now. Null when something can't be used. */
function readForm(form: FormData, kind: Paper["kind"]): Pick<Paper, "fields" | "month" | "year"> | null {
  const fields: Paper["fields"] = {};
  for (const name of kind === "tax" ? TAX_FIGURES : payslipFields) {
    const text = String(form.get(name) ?? "").trim();
    if (!text) continue;
    if (name === "paidOn") fields.paidOn = text;
    else if (readNumber(text) >= 0) fields[name] = String(readNumber(text));
    else return null;
  }
  const month = String(form.get("month") ?? "").trim();
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return null;
  const typedYear = String(form.get("year") ?? "").trim();
  const year = yearNamed(typedYear);
  if (typedYear && !year) return null;
  return { fields, month: month || undefined, year };
}

/** Every number on a payslip or tax return, next to the paper itself, until the person says they match. */
export function PaperReview({
  view,
  paper,
  file,
  onFile,
  onClose,
}: {
  view: AppView;
  paper: Paper;
  file?: OwnFile;
  onFile: (file: File) => void;
  onClose: () => void;
}) {
  const { t, app } = view;
  const [error, setError] = useState<TextKey | null>(null);
  const [checked, setChecked] = useState(paper.checked);
  const [differs, setDiffers] = useState(() => sumsDiffer(paper.fields, paper.kind));
  // Beside the boxes the payslip starts open. Above them, on a phone, it would push them out of sight.
  const [wide] = useState(() => matchMedia("(min-width: 900px)").matches);
  const ready = paper.status === "ready";
  const isTax = paper.kind === "tax";
  const net = Number(paper.fields.net);
  const pays = app.core.recurring.filter((item) => item.direction === "in");
  // A made-up payslip must never replace someone's real pay. With more than one income, the person picks which it is.
  const canSetPay =
    ready && net > 0 && !(paper.sample && app.mode === "own") && pays.every((pay) => pay.amount !== net);
  const heading = useRef<HTMLHeadingElement>(null);
  // The heading says what to do now, both on opening and after confirming.
  useEffect(() => heading.current?.focus(), [ready]);
  const [title, help]: [TextKey, TextKey] = ready
    ? ["youConfirmed", "youConfirmedWhy"]
    : paper.sample
      ? ["isThisRight", "isThisRightWhy"]
      : paper.read
        ? ["isThisRight", "readWhy"]
        : ["typeItIn", "typeItInWhy"];

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!checked) return setError("checkHraFirst");
    const read = readForm(new FormData(event.currentTarget), paper.kind);
    if (!read) return setError(isTax ? "errTax" : "errPaper");
    if (isTax ? !read.fields.taxableIncome : !(Number(read.fields.net) > 0) || !read.fields.paidOn)
      return setError(isTax ? "errTaxNeeds" : "errPaperNeeds");
    setError(null);
    update((draft) => {
      const own = draft.papers.find(({ id }) => id === paper.id);
      if (own) Object.assign(own, { ...read, checked: true, status: "ready", unsure: undefined });
    });
  };
  const changeKind = () => {
    setError(null);
    setDiffers(false);
    update((draft) => {
      const own = draft.papers.find(({ id }) => id === paper.id);
      if (own) own.kind = isTax ? undefined : "tax";
    });
  };
  const change = (event: FormEvent<HTMLFormElement>) => {
    const read = readForm(new FormData(event.currentTarget), paper.kind);
    setDiffers(read !== null && sumsDiffer(read.fields, paper.kind));
  };

  return (
    <div className="page">
      <Button look="link" className="back" onClick={onClose}>
        <Icon name="previous" /> {t("allPapers")}
      </Button>
      <div className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          {t(title)}
        </h1>
        <p className="lead">{t(help)}</p>
      </div>
      <div className="columns">
        {!paper.sample && !file && (
          <div className="note stack tight paper-original">
            <p>{t("fileGone")}</p>
            <div>
              <FileButton look="plain" onFile={onFile}>
                {t("fileAgain")}
              </FileButton>
            </div>
          </div>
        )}
        {(paper.sample || file) && (
          <details className="paper-original" open={wide}>
            <summary>{t("yourFile")}</summary>
            {paper.sample ? <SamplePayslip view={view} /> : file && <FilePreview file={file} label={t("yourFile")} />}
          </details>
        )}
        <div className="panel is-padded stack">
          <h2 className="long-name">{paper.title}</h2>
          <form onSubmit={confirm} onChange={change} className="stack" noValidate>
            <div className="fields">
              {(isTax ? TAX_FIGURES : payslipFields).map((name) => (
                <Field
                  key={name}
                  label={t(paperNames[name])}
                  hint={!ready && paper.unsure?.includes(name) ? t("checkThis") : undefined}
                >
                  <input
                    name={name}
                    readOnly={ready}
                    type={name === "paidOn" ? "date" : "text"}
                    inputMode={name === "paidOn" ? undefined : "decimal"}
                    placeholder={ready ? t("notOnPaperShort") : undefined}
                    defaultValue={
                      name === "paidOn" || !paper.fields[name]
                        ? paper.fields[name]
                        : Number(paper.fields[name]).toLocaleString("en-IN")
                    }
                  />
                </Field>
              ))}
              {isTax ? (
                <Field label={t("fieldYear")}>
                  <input name="year" placeholder="2025-26" readOnly={ready} defaultValue={paper.year} />
                </Field>
              ) : (
                <Field label={t("fieldMonth")}>
                  <input name="month" type="month" readOnly={ready} defaultValue={paper.month} />
                </Field>
              )}
            </div>
            {!ready && differs && <p className="note">{t(isTax ? "taxDiffers" : "sumsDiffer")}</p>}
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
              <div className="row">
                <Button look="main" type="submit">
                  {t("confirmAll")}
                </Button>
                {!paper.sample && (
                  <Button look="link" onClick={changeKind}>
                    {t(isTax ? "isPayslip" : "isTaxReturn")}
                  </Button>
                )}
              </div>
            )}
          </form>
          {ready && (
            <>
              {canSetPay &&
                pays.map((pay) => (
                  <div key={pay.id} className="note row between">
                    <span>{t("salaryChange", { n: pay.name, a: formatMoney(pay.amount), b: formatMoney(net) })}</span>
                    <Button
                      aria-label={`${t("updateSalary", { a: formatMoney(net) })}: ${pay.name}`}
                      onClick={() =>
                        update((draft) => {
                          const own = draft.core.recurring.find((item) => item.id === pay.id);
                          if (own) own.amount = net;
                        }, t("salaryUpdated"))
                      }
                    >
                      {t("updateSalary", { a: formatMoney(net) })}
                    </Button>
                  </div>
                ))}
              <div className="row">
                <Link
                className="button button-main"
                href="/ask"
                onClick={() => mentionNext(mentionable(view).find(({ id }) => id === paper.id)!)}
              >
                  {t("askAboutIt")}
                </Link>
                <Button
                  onClick={() =>
                    update((draft) => {
                      const own = draft.papers.find(({ id }) => id === paper.id);
                      if (own) own.status = "needs_review";
                    })
                  }
                >
                  {t("changeNumbers")}
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Shown from this browser's memory, so it's gone after a reload. */
function FilePreview({ file, label }: { file: OwnFile; label: string }) {
  return (
    <figure className="paper-file">
      {file.isPdf ? (
        <iframe src={file.url} title={`${label}: ${file.name}`} />
      ) : (
        // A file from this device, so there is nothing for next/image to optimise.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={file.url} alt={`${label}: ${file.name}`} />
      )}
      <figcaption className="muted small">{label}</figcaption>
    </figure>
  );
}

export function SamplePayslip({ view: { t, date } }: { view: AppView }) {
  const [{ fields }] = useState(samplePaper);
  return (
    <figure className="payslip">
      <div>
        <p className="row between">
          <b>{t("payslip")}</b>
          <span>{t("samplePage")}</span>
        </p>
        {payslipFields.map((name) => (
          <p key={name} className="payslip-line" data-hard={name === "hra" || undefined}>
            <span>{t(paperNames[name])}</span>
            <b>{name === "paidOn" ? date(fields.paidOn!) : formatMoney(Number(fields[name]))}</b>
          </p>
        ))}
      </div>
      <figcaption>{t("payslipNote")}</figcaption>
    </figure>
  );
}

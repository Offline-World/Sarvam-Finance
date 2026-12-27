import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import { partsDiffer } from "@/lib/money/payout";
import type { OwnFile } from "../app/paper-review";
import { Button, Field, FileButton, Icon } from "../app/ui";
import type { AppView } from "../app/use-app";
import { FilePreview } from "./business-review";
import {
  changePayout,
  confirmPayout,
  isPayoutAmount,
  isPayoutDate,
  payoutFieldNames,
  payoutFields,
  payoutOutcome,
  payoutResult,
  payoutTitle,
  readPayoutForm,
  samplePayoutPaper,
  typedPayout,
  type PayoutPaper,
} from "./payout-papers";

/** One weekly payout statement next to its file. Nothing in it counts until the person confirms it. */
export function PayoutReview({
  view,
  paper,
  file,
  onFile,
  onClose,
}: {
  view: AppView;
  paper: PayoutPaper;
  file?: OwnFile;
  onFile: (file: File) => void;
  onClose: () => void;
}) {
  const { t } = view;
  // Beside the boxes the file starts open. Above them, on a phone, it would push them out of sight.
  const [wide] = useState(() => matchMedia("(min-width: 900px)").matches);
  const ready = paper.status === "ready";
  const heading = useRef<HTMLHeadingElement>(null);
  // The heading says what to do now, both on opening and after confirming.
  useEffect(() => heading.current?.focus(), [ready]);
  const help = paper.sample ? "bizSampleWhy" : paper.read ? "bizReadWhy" : "bizTypeInWhy";

  return (
    <div className="page">
      <Button look="link" className="back" onClick={onClose}>
        <Icon name="previous" /> {t("allPapers")}
      </Button>
      <div className="page-head">
        <h1 ref={heading} tabIndex={-1}>
          {t(ready ? "bizConfirmed" : paper.sample || paper.read ? "isThisRight" : "bizTypeIn")}
        </h1>
        <p className="lead">{ready ? payoutResult(view.app, paper, view) : t(help)}</p>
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
            {paper.sample ? <SamplePage view={view} /> : file && <FilePreview file={file} label={t("yourFile")} />}
          </details>
        )}
        <div className="panel is-padded stack">
          <h2 className="long-name">{payoutTitle(paper, view)}</h2>
          {/* A new form after confirming or undoing, so the boxes always show what is saved. */}
          <PayoutForm key={paper.status} view={view} paper={paper} />
          {ready && (
            <div className="row">
              <Link className="button button-main" href="/today">
                {t("payoutSeeToday")}
              </Link>
              <Button onClick={() => changePayout(paper.id, view)}>{t("bizChange")}</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function PayoutForm({ view, paper }: { view: AppView; paper: PayoutPaper }) {
  const { t, app, longDate } = view;
  const [error, setError] = useState<TextKey | null>(null);
  /** The boxes as they are now, for the checks shown while typing. */
  const [typed, setTyped] = useState(paper.fields);
  const ready = paper.status === "ready";
  const amount = (value: string | undefined) => (value && Number.isFinite(Number(value)) ? Number(value) : null);
  const differs = partsDiffer({
    gross: amount(typed.grossEarnings),
    incentives: amount(typed.incentives),
    deductions: amount(typed.deductions),
    net: amount(typed.netPayout),
  });
  const outcome = payoutOutcome(app, paper.id, typed);
  /** Shown before Confirm, so nobody is surprised by what it does. */
  const change = () => {
    if (outcome.kind === "incomplete") return null;
    if (outcome.kind === "taken") return t("payoutTaken");
    if (outcome.kind === "over") return t("payoutWeekOver");
    if (outcome.kind === "none") return t("payoutNoMatch");
    const day = { d: longDate(outcome.date), a: formatMoney(outcome.from) };
    return outcome.from === outcome.to ? t("payoutSame", day) : t("payoutWillChange", { ...day, b: formatMoney(outcome.to) });
  };
  const preview = ready ? null : change();

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const checked = readPayoutForm(new FormData(event.currentTarget));
    if (typeof checked === "string") return setError(checked);
    if (payoutOutcome(app, paper.id, checked.fields).kind === "taken") return setError("payoutTaken");
    setError(null);
    confirmPayout(paper.id, checked.fields, view);
  };

  return (
    <form onSubmit={confirm} onChange={(event) => setTyped(typedPayout(new FormData(event.currentTarget)))} className="stack" noValidate>
      <div className="fields">
        {payoutFields.map((name) => (
          <Field key={name} label={t(payoutFieldNames[name])} hint={!ready && paper.unsure?.includes(name) ? t("checkThis") : undefined}>
            <input
              name={name}
              readOnly={ready}
              type={isPayoutDate(name) && !(ready && !paper.fields[name]) ? "date" : "text"}
              inputMode={isPayoutAmount(name) ? "decimal" : undefined}
              maxLength={isPayoutDate(name) ? undefined : 80}
              placeholder={ready ? t("notOnPaperShort") : undefined}
              defaultValue={
                isPayoutAmount(name) && paper.fields[name]
                  ? Number(paper.fields[name]).toLocaleString("en-IN")
                  : paper.fields[name]
              }
            />
          </Field>
        ))}
      </div>
      {!ready && differs && <p className="note">{t("payoutSumsDiffer")}</p>}
      <div role="status">{preview && <p className="note">{preview}</p>}</div>
      <p className="error" role="alert">
        {error && t(error)}
      </p>
      {!ready && (
        <div className="row">
          <Button look="main" type="submit">
            {t("confirmAll")}
          </Button>
        </div>
      )}
    </form>
  );
}

function SamplePage({ view: { t, longDate } }: { view: AppView }) {
  const [{ fields }] = useState(samplePayoutPaper);
  const shown = (name: (typeof payoutFields)[number]) => {
    if (isPayoutDate(name)) return longDate(fields[name] as ISODate);
    return isPayoutAmount(name) ? formatMoney(Number(fields[name])) : fields[name];
  };
  return (
    <figure className="payslip">
      <div>
        <p className="row between">
          <b>{t("filePayout")}</b>
          <span>{t("samplePage")}</span>
        </p>
        {payoutFields.map((name) => (
          <p key={name} className="payslip-line">
            <span>{t(payoutFieldNames[name])}</span>
            <b>{shown(name)}</b>
          </p>
        ))}
      </div>
      <figcaption>{t("bizSampleNote")}</figcaption>
    </figure>
  );
}

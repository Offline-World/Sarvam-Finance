import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatMoney, type TextKey } from "@/i18n";
import type { ISODate } from "@/lib/money/dates";
import type { OrderPaperKind } from "@/lib/money/orders";
import type { BusinessField, BusinessPaper } from "../app/store";
import { Button, Field, readNumber } from "../app/ui";
import type { AppView } from "../app/use-app";
import { paperNames } from "../dispatch/order";
import {
  businessFields,
  changeBusinessPaper,
  confirmBusinessPaper,
  fieldNames,
  resultOf,
  sampleBusinessPaper,
  type Checked,
} from "./business-papers";
import { PaperFrame, SamplePaper, type OwnFile } from "./paper-frame";

const isDate = (name: BusinessField) => name === "date" || name === "dueDate" || name === "receivedOn";
const isAmount = (name: BusinessField) => name === "total" || name === "daysToPay";

/** What is in the boxes now, or what is wrong with it. */
export function readBusinessForm(form: FormData, kind: OrderPaperKind): Checked | TextKey {
  const fields: Checked["fields"] = {};
  for (const name of businessFields[kind]) {
    const text = String(form.get(name) ?? "").trim();
    if (!text) continue;
    if (!isAmount(name)) {
      fields[name] = text;
      continue;
    }
    const amount = readNumber(text);
    if (!Number.isFinite(amount) || amount < 0 || (name === "daysToPay" && !Number.isInteger(amount))) return "bizErrNumbers";
    fields[name] = String(amount);
  }
  if (!fields.orderNumber && !fields.invoiceNumber) return kind === "purchase_order" ? "bizErrOrder" : "bizErrEither";
  if (kind !== "delivery_proof") return { fields };
  const signed = form.get("signed");
  return signed === "yes" || signed === "no" ? { fields, signed: signed === "yes" } : "bizErrSigned";
}

/** One business paper next to its file. Nothing in it counts until the person confirms it. */
export function BusinessReview({
  view,
  paper,
  file,
  onFile,
  onClose,
}: {
  view: AppView;
  paper: BusinessPaper;
  file?: OwnFile;
  onFile: (file: File) => void;
  onClose: () => void;
}) {
  const { t, app } = view;
  const [error, setError] = useState<TextKey | null>(null);
  const ready = paper.status === "ready";
  const help = paper.sample ? "bizSampleWhy" : paper.read ? "bizReadWhy" : "bizTypeInWhy";

  const confirm = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const checked = readBusinessForm(new FormData(event.currentTarget), paper.kind);
    if (typeof checked === "string") return setError(checked);
    setError(null);
    confirmBusinessPaper(paper.id, checked, t);
  };

  return (
    <PaperFrame
      t={t}
      ready={ready}
      title={t(ready ? "bizConfirmed" : paper.sample || paper.read ? "isThisRight" : "bizTypeIn")}
      lead={ready ? resultOf(app, paper, t) : t(help)}
      name={paper.title}
      sample={paper.sample && <SamplePage view={view} kind={paper.kind} />}
      file={file}
      onFile={onFile}
      onClose={onClose}
    >
      {/* A new form after confirming or undoing, so the boxes always show what is saved. */}
      <form key={paper.status} onSubmit={confirm} className="stack" noValidate>
        <div className="fields">
          {businessFields[paper.kind].map((name) => (
            <Field
              key={name}
              label={t(fieldNames[name])}
              hint={!ready && paper.unsure?.includes(name) ? t("checkThis") : undefined}
            >
              <input
                name={name}
                readOnly={ready}
                type={isDate(name) && !(ready && !paper.fields[name]) ? "date" : "text"}
                inputMode={isAmount(name) ? "decimal" : undefined}
                maxLength={isDate(name) ? undefined : 80}
                placeholder={ready ? t("notOnPaperShort") : undefined}
                defaultValue={
                  name === "total" && paper.fields.total
                    ? Number(paper.fields.total).toLocaleString("en-IN")
                    : paper.fields[name]
                }
              />
            </Field>
          ))}
          {ready && paper.kind === "delivery_proof" && (
            <Field label={t("bizSigned")}>
              <input readOnly value={t(paper.signed ? "bizSignedYes" : "bizSignedNo")} />
            </Field>
          )}
        </div>
        {!ready && paper.kind === "delivery_proof" && <SignedQuestion t={t} paper={paper} />}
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
      {ready && (
        <div className="row">
          <Link className="button button-main" href="/dispatch">
            {t("bizSeeOrder")}
          </Link>
          <Button onClick={() => changeBusinessPaper(paper.id, t)}>{t("bizChange")}</Button>
        </div>
      )}
    </PaperFrame>
  );
}

/** A signature can release a payment, so the AI's answer is shown but never chosen for the person. */
function SignedQuestion({ t, paper: { read, signed, signedRead, unsure } }: { t: AppView["t"]; paper: BusinessPaper }) {
  const saw = signedRead == null ? "bizSawUnclear" : signedRead ? "bizSawSigned" : "bizSawUnsigned";
  return (
    <fieldset className="signed-question" aria-describedby={read ? "signed-hint" : undefined}>
      <legend>{t("bizSigned")}</legend>
      {(["yes", "no"] as const).map((answer) => (
        <label key={answer} className="tick">
          <input type="radio" name="signed" value={answer} defaultChecked={signed === (answer === "yes")} />
          <span>{t(answer === "yes" ? "bizSignedYes" : "bizSignedNo")}</span>
        </label>
      ))}
      {read && (
        <small id="signed-hint" className={signedRead == null || unsure?.includes("signed") ? "field-hint" : "muted"}>
          {t(saw)} {unsure?.includes("signed") && t("checkThis")}
        </small>
      )}
    </fieldset>
  );
}

function SamplePage({ view: { t, longDate }, kind }: { view: AppView; kind: OrderPaperKind }) {
  const [{ fields, signedRead }] = useState(() => sampleBusinessPaper(kind, ""));
  const shown = (name: BusinessField) =>
    isDate(name) ? longDate(fields[name] as ISODate) : name === "total" ? formatMoney(Number(fields.total)) : fields[name];
  const lines = businessFields[kind].map((name) => ({ id: name as string, name: t(fieldNames[name]), value: shown(name) }));
  if (kind === "delivery_proof")
    lines.push({ id: "signed", name: t("bizSigned"), value: t(signedRead ? "bizSignedYes" : "bizSignedNo") });
  return <SamplePaper t={t} title={t(paperNames[kind])} note={t("bizSampleNote")} lines={lines} />;
}

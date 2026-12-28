import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppView } from "../app/use-app";
import { Button, FileButton, Icon } from "../app/ui";
import "./paper-frame.css";

export interface OwnFile {
  url: string;
  name: string;
  isPdf: boolean;
}

/** One paper being checked: what to do now, the boxes, and the paper itself beside them. */
export function PaperFrame({
  t,
  ready,
  title,
  lead,
  name,
  sample,
  file,
  onFile,
  onClose,
  children,
}: {
  t: AppView["t"];
  /** The person has confirmed it. */
  ready: boolean;
  title: string;
  /** What to do now, or what the confirmed paper does. */
  lead: string;
  /** What the paper itself is called. */
  name: string;
  /** A made-up paper to show instead of a file. */
  sample?: ReactNode;
  file?: OwnFile;
  onFile: (file: File) => void;
  onClose: () => void;
  /** The boxes and the buttons under them. */
  children: ReactNode;
}) {
  // Beside the boxes the file starts open. Above them, on a phone, it would push them out of sight.
  const [wide] = useState(() => matchMedia("(min-width: 900px)").matches);
  const heading = useRef<HTMLHeadingElement>(null);
  // The heading says what to do now, both on opening and after confirming.
  useEffect(() => heading.current?.focus(), [ready]);
  return (
    <div className="page paper-page">
      <Button look="link" className="back" onClick={onClose}>
        <Icon name="previous" /> {t("allPapers")}
      </Button>
      <div className="page-head" data-ready={ready || undefined}>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        <p className="lead">
          {ready && <Icon name="safe" size={24} />}
          <span>{lead}</span>
        </p>
      </div>
      <div className="paper-columns">
        {sample || file ? (
          <details className="paper-original" open={wide}>
            <summary>{t("yourFile")}</summary>
            {sample || <FilePreview file={file!} label={t("yourFile")} />}
          </details>
        ) : (
          <div className="note stack tight paper-original">
            <p>{t("fileGone")}</p>
            <div>
              <FileButton look="plain" onFile={onFile}>
                {t("fileAgain")}
              </FileButton>
            </div>
          </div>
        )}
        <div className="panel is-padded stack">
          <h2 className="long-name">{name}</h2>
          {children}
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

/** A made-up paper, line by line. */
export function SamplePaper({ t, title, note, lines }: {
  t: AppView["t"];
  title: string;
  note: string;
  /** The hard ones are blurred, as on a poor photo. */
  lines: { id: string; name: string; value: ReactNode; hard?: boolean }[];
}) {
  return (
    <figure className="payslip">
      <div>
        <p className="row between">
          <b>{title}</b>
          <span>{t("samplePage")}</span>
        </p>
        {lines.map(({ id, name, value, hard }) => (
          <p key={id} className="payslip-line" data-hard={hard || undefined}>
            <span>{name}</span>
            <b>{value}</b>
          </p>
        ))}
      </div>
      <figcaption>{note}</figcaption>
    </figure>
  );
}

"use client";

import { SquareLock02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useRef, useState } from "react";
import type { TextKey } from "@/i18n";
import { ownPaper, readPayslipFile, samplePaper } from "../app/payslip";
import { PaperReview } from "../app/paper-review";
import { hideToast, update, updateIn, type BusinessPaper, type Paper } from "../app/store";
import { Button, FileButton } from "../app/ui";
import { useApp } from "../app/use-app";
import { paperNames } from "../dispatch/order";
import { businessPaper, deleteBusinessPaper, readBusinessFile, sampleBusinessPaper } from "./business-papers";
import { BusinessReview } from "./business-review";
import { Cupboard, fileOf, filesFor, hasSample, isBusinessFile, PaperSteps, papersIn, tickedOnly, type FileKind } from "./cupboard";
import type { OwnFile } from "./paper-frame";
import { deletePayout, payoutPaper, payoutTitle, samplePayoutPaper, type PayoutPaper } from "./payout-papers";
import { PayoutReview } from "./payout-review";

type Trouble = Exclude<Awaited<ReturnType<typeof readPayslipFile>>, object>;

const helpFor = { me: "paperLead", delivery: "payoutHelp", business: "bizHelp" } as const;

const troubles: Record<Trouble, TextKey> = {
  unsupported_type: "readWrongType",
  too_large: "readTooLarge",
  password_protected: "readLocked",
  too_many_pages: "readTooMany",
  unreadable: "readFailed",
  not_payslip: "readNotPayslip",
  failed: "readFailed",
  unavailable: "readOff",
  offline: "failOffline",
};

export function PapersPage() {
  const view = useApp();
  const [openId, setOpenId] = useState<string | null>(null);
  /** The paper just looked at, so closing it returns to its button. */
  const [seenId, setSeenId] = useState<string | null>(null);
  const [chosenFile, setOpenFile] = useState<FileKind | null>(null);
  const [reading, setReading] = useState<{ file: File; kind: FileKind } | null>(null);
  const [trouble, setTrouble] = useState<{ file: File; kind: FileKind; why: Trouble } | null>(null);
  const work = useRef<AbortController | null>(null);
  const files = useFiles();
  const { app, t } = view;
  const paperOpen = app.papers.find((paper) => paper.id === openId);
  const businessOpen = app.businessPapers.find((paper) => paper.id === openId);
  const payoutOpen = app.payouts.find((paper) => paper.id === openId);
  const open = paperOpen ?? businessOpen ?? payoutOpen;
  if (open) {
    const shared = {
      view,
      file: files.of(open.id),
      onFile: (file: File) => files.keep(open.id, file),
      onClose: () => {
        setSeenId(open.id);
        // Its kind can change while it is checked, so it goes back into the right file.
        setOpenFile(fileOf(open));
        setOpenId(null);
      },
    };
    if (payoutOpen) return <PayoutReview key={open.id} paper={payoutOpen} {...shared} />;
    return businessOpen ? (
      <BusinessReview key={open.id} paper={businessOpen} {...shared} />
    ) : (
      <PaperReview key={open.id} paper={paperOpen!} {...shared} />
    );
  }
  // Another role has other files, so the one that was open there is put back.
  const openFile = filesFor(app).some(({ kind }) => kind === chosenFile) ? chosenFile : null;

  /** Into the numbers that were open when it began, even if the person has switched since. */
  const add = (paper: Paper | BusinessPaper | PayoutPaper, file?: File) => {
    if (file) files.keep(paper.id, file);
    updateIn(app.role, (draft) => {
      if (paper.kind === "payout") draft.payouts.unshift(paper);
      else if (isBusinessPaper(paper)) draft.businessPapers.unshift(paper);
      else draft.papers.unshift(paper);
    });
    setTrouble(null);
    setOpenId(paper.id);
    // An Undo from before would take this paper away too.
    hideToast();
  };
  const read = async (file: File, kind: FileKind) => {
    const current = (work.current = new AbortController());
    setTrouble(null);
    setSeenId(null);
    // Its file opens, so what is happening and the way to stop it are in one place.
    setOpenFile(kind);
    setReading({ file, kind });
    try {
      const result =
        kind === "payout"
          ? await readBusinessFile(file, "payout_statement", current.signal)
          : isBusinessFile(kind)
            ? await readBusinessFile(file, kind, current.signal)
            : await readPayslipFile(file, current.signal);
      if (current.signal.aborted) return;
      if (typeof result === "string") {
        setTrouble({ file, kind, why: result });
      } else if (result.kind === "payout_statement") add(payoutPaper(result), file);
      else add("orderNumber" in result ? businessPaper(result.kind, file.name, result) : ownPaper(file.name, result), file);
    } catch (error) {
      // Stopped by the person. Nothing was added.
      if (!current.signal.aborted) throw error;
    } finally {
      setReading(null);
    }
  };

  /** The person types it in from the file that couldn't be read. */
  const blank = ({ file, kind }: { file: File; kind: FileKind }) => {
    if (kind === "payout") return payoutPaper();
    return isBusinessFile(kind) ? businessPaper(kind, file.name) : { ...ownPaper(file.name), kind: kind === "tax" ? kind : undefined };
  };
  const titleOf = (paper: Paper | BusinessPaper | PayoutPaper) =>
    paper.kind === "payout" ? payoutTitle(paper, view) : paper.title;
  const remove = (paper: Paper | BusinessPaper | PayoutPaper) => {
    if (paper.kind === "payout") return deletePayout(paper.id, view);
    if (isBusinessPaper(paper)) return deleteBusinessPaper(paper.id, t);
    update((draft) => {
      draft.papers = draft.papers.filter(({ id }) => id !== paper.id);
    }, t("paperDeleted"));
  };
  const addSample = (kind: FileKind) => {
    if (kind === "payout") add(samplePayoutPaper());
    else if (isBusinessFile(kind)) add(sampleBusinessPaper(kind, t("bizSampleTitle", { p: t(paperNames[kind]) })));
    else add(samplePaper());
  };
  const inside = papersIn(app, openFile);
  const ticked = tickedOnly(app, openFile);
  const business = openFile !== null && isBusinessFile(openFile);
  /** Every paper but a payslip or tax return is worded as a paper, not as numbers. */
  const asPaper = business || openFile === "payout";
  return (
    <div className="page papers">
      <div className="papers-head">
        <div>
          <h1>{t("paperTitle")}</h1>
          <p className="lead">{t(helpFor[app.role])}</p>
        </div>
        <p className="papers-kept">
          <HugeiconsIcon icon={SquareLock02Icon} size={32} strokeWidth={2} aria-hidden="true" className="icon" />
          <span>
            {t("paperKept")} <span>{t("paperSayYes")}</span>
          </span>
        </p>
      </div>
      <Cupboard
        view={view}
        open={openFile}
        reading={reading?.kind}
        keepFocus={inside.some(({ id }) => id === seenId)}
        onOpen={(kind) => {
          setSeenId(null);
          setOpenFile(kind);
        }}
        onFile={(file, kind) => void read(file, kind)}
        onSample={addSample}
      >
        {inside.length === 0 ? (
          <p>{ticked.length > 0 ? t("fileTickedHelp", { n: ticked.join(", ") }) : t("noPapers")}</p>
        ) : (
          <ul className="lines">
            {inside.map((paper) => (
              <li key={paper.id}>
                <span className="long-name">
                  <b>{titleOf(paper)}</b>
                  <small>{t(paper.status === "ready" ? "paperReady" : "paperWaiting")}</small>
                </span>
                <Button
                  look={paper.status === "ready" ? "plain" : "main"}
                  autoFocus={paper.id === seenId}
                  onClick={() => setOpenId(paper.id)}
                >
                  {t(paper.status === "ready" ? "open" : "checkIt")}
                </Button>
                <Button aria-label={`${t("delete")}: ${titleOf(paper)}`} onClick={() => remove(paper)}>
                  {t("delete")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div role="status" className="paper-status">
          {reading && (
            <div className="note row between">
              <span className="long-name">{t("readingFile", { t: reading.file.name })}</span>
              <Button onClick={() => work.current?.abort()}>{t("cancel")}</Button>
            </div>
          )}
          {trouble?.kind === openFile && trouble && (
            <div className="note row between">
              <span>
                <b>{t(asPaper && trouble.why === "not_payslip" ? "bizNothingRead" : troubles[trouble.why])}</b>{" "}
                {t(asPaper ? "bizReadInstead" : "readInstead")}
              </span>
              <Button
                look="main"
                onClick={() => add(blank(trouble), trouble.file)}
              >
                {t(asPaper ? "bizTypeIn" : "typeItIn")}
              </Button>
            </div>
          )}
        </div>
        <div className="row">
          <FileButton disabled={reading !== null} onFile={(file) => void read(file, openFile ?? "payslip")}>
            {t("addPaper")}
          </FileButton>
          {openFile && hasSample(app, openFile) && (
            <Button disabled={reading !== null} onClick={() => addSample(openFile)}>
              {t(openFile === "payslip" ? "addSample" : "bizAddSample")}
            </Button>
          )}
        </div>
        <p className="muted small">{t("fileNote")}</p>
      </Cupboard>
      {/* With one file there is room for them on the wall beside it. */}
      {filesFor(app).length > 1 && <PaperSteps view={view} />}
    </div>
  );
}

const isBusinessPaper = (paper: Paper | BusinessPaper): paper is BusinessPaper => isBusinessFile(fileOf(paper));

/** The files chosen on this visit, so a person can compare each one with what was read. They are never stored. */
function useFiles() {
  const [files, setFiles] = useState<Record<string, OwnFile>>({});
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);
  return {
    of: (id: string): OwnFile | undefined => files[id],
    keep(id: string, file: File) {
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      setFiles((all) => ({ ...all, [id]: { url, name: file.name, isPdf: file.type === "application/pdf" } }));
    },
  };
}

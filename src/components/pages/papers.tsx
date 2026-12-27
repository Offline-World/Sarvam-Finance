"use client";

import { useEffect, useRef, useState } from "react";
import type { TextKey } from "@/i18n";
import { ownPaper, readPayslipFile, samplePaper } from "../app/payslip";
import { PaperReview, type OwnFile } from "../app/paper-review";
import { update, updateIn, type Paper } from "../app/store";
import { Button, FileButton } from "../app/ui";
import { useApp } from "../app/use-app";
import { Cupboard, fileOf, type FileKind } from "./cupboard";

type Trouble = Exclude<Awaited<ReturnType<typeof readPayslipFile>>, object>;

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
  const [openFile, setOpenFile] = useState<FileKind | null>(null);
  const [reading, setReading] = useState<{ file: File; kind: FileKind } | null>(null);
  const [trouble, setTrouble] = useState<{ file: File; kind: FileKind; why: Trouble } | null>(null);
  const work = useRef<AbortController | null>(null);
  const files = useFiles();
  if (!view) return null;
  const { app, t } = view;
  const open = app.papers.find((paper) => paper.id === openId);
  if (open)
    return (
      <PaperReview
        key={open.id}
        view={view}
        paper={open}
        file={files.of(open.id)}
        onFile={(file) => files.keep(open.id, file)}
        onClose={() => {
          setSeenId(open.id);
          // Its kind can change while it is checked, so it goes back into the right file.
          setOpenFile(fileOf(open));
          setOpenId(null);
        }}
      />
    );

  /** Into the numbers that were open when it began, even if the person has switched since. */
  const add = (paper: Paper, file?: File) => {
    if (file) files.keep(paper.id, file);
    updateIn(app.role, (draft) => {
      draft.papers.unshift(paper);
    });
    setTrouble(null);
    setOpenId(paper.id);
  };
  const read = async (file: File, kind: FileKind) => {
    const current = (work.current = new AbortController());
    setTrouble(null);
    setReading({ file, kind });
    try {
      const result = await readPayslipFile(file, current.signal);
      if (current.signal.aborted) return;
      if (typeof result === "string") {
        setTrouble({ file, kind, why: result });
        setOpenFile(kind);
      } else add(ownPaper(file.name, result), file);
    } catch (error) {
      // Stopped by the person. Nothing was added.
      if (!current.signal.aborted) throw error;
    } finally {
      setReading(null);
    }
  };

  const inside = app.papers.filter((paper) => fileOf(paper) === openFile);
  return (
    <div className="page stack">
      <div className="page-head">
        <h1>{t("papers")}</h1>
        <p className="lead">{t("papersHelp")}</p>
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
      >
        {inside.length === 0 ? (
          <p>{t("noPapers")}</p>
        ) : (
          <ul className="lines">
            {inside.map((paper) => (
              <li key={paper.id}>
                <span className="long-name">
                  <b>{paper.title}</b>
                  <small>{t(paper.status === "ready" ? "paperReady" : "paperWaiting")}</small>
                </span>
                <Button
                  look={paper.status === "ready" ? "plain" : "main"}
                  autoFocus={paper.id === seenId}
                  onClick={() => setOpenId(paper.id)}
                >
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
                <b>{t(troubles[trouble.why])}</b> {t("readInstead")}
              </span>
              <Button
                look="main"
                onClick={() =>
                  add({ ...ownPaper(trouble.file.name), kind: trouble.kind === "tax" ? "tax" : undefined }, trouble.file)
                }
              >
                {t("typeItIn")}
              </Button>
            </div>
          )}
        </div>
        <div className="row">
          <FileButton disabled={reading !== null} onFile={(file) => void read(file, openFile ?? "payslip")}>
            {t("addPaper")}
          </FileButton>
          {app.mode === "sample" && openFile === "payslip" && (
            <Button disabled={reading !== null} onClick={() => add(samplePaper())}>
              {t("addSample")}
            </Button>
          )}
        </div>
        <p className="muted small">{t("fileNote")}</p>
      </Cupboard>
    </div>
  );
}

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

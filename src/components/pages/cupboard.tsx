"use client";

import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import type { TextKey } from "@/i18n";
import type { OrderPaperKind } from "@/lib/money/orders";
import type { AppState, BusinessPaper, Paper } from "../app/store";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { paperNames } from "../dispatch/order";
import type { PayoutPaper } from "./payout-papers";
import "./cupboard.css";

export type FileKind = "payslip" | NonNullable<Paper["kind"]> | OrderPaperKind | PayoutPaper["kind"];

/** Left to right. A new kind of paper needs one line here. */
const ownFiles: { kind: FileKind; name: TextKey }[] = [
  { kind: "payslip", name: "payslip" },
  { kind: "tax", name: "fileTax" },
];
const businessFiles: { kind: OrderPaperKind; name: TextKey }[] = [
  { kind: "purchase_order", name: paperNames.purchase_order },
  { kind: "invoice", name: paperNames.invoice },
  { kind: "delivery_proof", name: paperNames.delivery_proof },
];
export const isBusinessFile = (kind: FileKind): kind is OrderPaperKind => businessFiles.some((file) => file.kind === kind);

/** A paper without a kind is a payslip. */
export const fileOf = (paper: Paper | BusinessPaper | PayoutPaper): FileKind => paper.kind ?? "payslip";

export const papersIn = (app: AppState, kind: FileKind | null) =>
  [...app.papers, ...app.businessPapers, ...app.payouts].filter((paper) => fileOf(paper) === kind);

/**
 * The files for the open role. A payslip or tax return saved in Business or Delivery,
 * before the role had its own files, keeps its file until it's deleted.
 */
export function filesFor(app: AppState): { kind: FileKind; name: TextKey }[] {
  if (app.role === "me") return ownFiles;
  const roleFiles: { kind: FileKind; name: TextKey }[] =
    app.role === "business" ? businessFiles : [{ kind: "payout", name: "filePayout" }];
  return [...roleFiles, ...ownFiles.filter(({ kind }) => papersIn(app, kind).length > 0)];
}

/** The orders whose paper of this kind was ticked in Dispatch, with no file added here. */
export function tickedOnly(app: AppState, kind: FileKind | null): string[] {
  if (!kind || !isBusinessFile(kind)) return [];
  return app.orders
    .filter(({ papers }) => papers.some((paper) => paper.kind === kind && paper.status === "have" && !paper.paperId))
    .flatMap(({ paymentId }) => app.core.dated?.find(({ id }) => id === paymentId)?.name ?? []);
}

/** One tied file for each kind of paper. Pressing one takes it off the shelf and opens it. */
export function Cupboard({
  view: { app, t },
  open,
  reading,
  keepFocus,
  onOpen,
  children,
}: {
  view: AppView;
  open: FileKind | null;
  /** The file whose paper is being read now. */
  reading?: FileKind;
  /** Something inside the open file takes the focus itself. */
  keepFocus: boolean;
  onOpen: (kind: FileKind | null) => void;
  /** What is on the sheet of the open file. */
  children: ReactNode;
}) {
  const shelf = useRef<HTMLUListElement>(null);
  const putBack = useRef<FileKind | null>(null);
  useEffect(() => {
    if (open || !putBack.current) return;
    shelf.current?.querySelector<HTMLElement>(`[data-kind="${putBack.current}"]`)?.focus();
    putBack.current = null;
  }, [open]);
  const close = () => {
    putBack.current = open;
    onOpen(null);
  };
  const files = filesFor(app);
  const place = files.findIndex(({ kind }) => kind === open);

  return (
    <MotionConfig reducedMotion="user" transition={{ duration: 0.32, ease: [0.2, 0.8, 0.2, 1] }}>
      <div className="cupboard-room">
        <ul ref={shelf} className="cupboard" data-many={files.length > 2 || app.role === "delivery" || undefined} inert={open !== null}>
          {files.map(({ kind, name }) => {
            const inside = papersIn(app, kind);
            const waiting = inside.filter(({ status }) => status === "needs_review").length;
            const slip = reading === kind ? t("fileReading") : waiting > 0 && t("fileToCheck", { n: String(waiting) });
            return (
              <motion.li
                key={kind}
                initial={false}
                animate={open === kind ? { opacity: 0, scale: 1.12, y: 14 } : { opacity: 1, scale: 1, y: 0 }}
              >
                <button type="button" className="file" data-kind={kind} onClick={() => onOpen(kind)}>
                  <span className="file-label">
                    <b>{t(name)}</b>{" "}
                    <span>{inside.length > 0 ? t("fileInside", { n: String(inside.length) }) : t(tickedOnly(app, kind).length > 0 ? "fileTicked" : "fileEmpty")}</span>
                  </span>{" "}
                  {slip && (
                    // A new one when the file goes back on the shelf too, so the turn is seen.
                    <span key={open === kind ? "open" : slip} className="file-slip">
                      {slip}
                    </span>
                  )}
                </button>
              </motion.li>
            );
          })}
        </ul>
        <AnimatePresence initial={false}>
          {open && (
            <motion.section
              key={open}
              className="open-file"
              aria-labelledby="open-file-name"
              // It unfolds from about where its file stood.
              initial={{ opacity: 0, scaleX: 0.4, scaleY: 0.6, x: `${place * 22 - 30}%` }}
              animate={{ opacity: 1, scaleX: 1, scaleY: 1, x: 0 }}
              exit={{ opacity: 0, scaleX: 0.4, scaleY: 0.6, x: `${place * 22 - 30}%` }}
              onKeyDown={(event) => {
                if (event.key === "Escape") close();
              }}
            >
              <div className="sheet stack">
                <div className="row between">
                  <SheetName focus={!keepFocus}>{t(files[place].name)}</SheetName>
                  <Button look="link" onClick={close}>
                    {t("filePutBack")}
                  </Button>
                </div>
                {children}
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

/** Takes the focus when its file opens, so a keyboard or screen reader carries on from there. */
function SheetName({ focus, children }: { focus: boolean; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const atFirst = useRef(focus);
  useEffect(() => {
    if (atFirst.current) heading.current?.focus();
  }, []);
  return (
    <h2 ref={heading} id="open-file-name" tabIndex={-1}>
      {children}
    </h2>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { languages, type Language } from "@/i18n";
import { BalanceNote, useToday } from "./balance-question";
import { Horizon } from "./horizon";
import { unlockPlayer } from "@/voice/player";
import { OwnNumbers, Priya } from "./dialogs";
import { balanceIsOld, hideToast, replaceApp, sampleApp, switchRole, undo, update, useReturning, useStorageTrouble, useToast } from "./store";
import { Button, Select } from "./ui";
import { Brand } from "./brand";
import { ModeSwitch } from "./mode-switch";
import { Nav, type NavPage } from "./nav";
import { useApp } from "./use-app";
import { useTitle } from "./use-title";

const menu: NavPage[] = (["today", "ask", "savings", "papers", "plan"] as const).map((page) => ({ page, icon: page }));
/** A shop also has people to pay, which comes before saving. */
const shopMenu = menu.flatMap((item): NavPage[] => (item.page === "savings" ? [{ page: "dispatch", icon: "calendar" }, item] : [item]));
const TOAST_MS = 7_000;

/** These pages work everything out from today's balance, so they say when it is from an earlier day. */
const needsBalance = (path: string, role: string) =>
  ["/today", "/ask", "/savings"].some((page) => path.startsWith(page)) || (role === "business" && path.startsWith("/dispatch"));

export function LanguagePicker({ align }: { align?: "left" | "right" }) {
  const view = useApp();
  const options = languages.map(({ code, name }) => ({ value: code, label: <span lang={code}>{name}</span> }));
  return (
    <Select
      ariaLabel={view.t("language")}
      options={options}
      value={view.language}
      align={align}
      menuWidth={200}
      onChange={(value) =>
        update((draft) => {
          draft.language = value as Language;
        })
      }
    />
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const view = useApp();
  const path = usePathname();
  const today = useToday();
  const returning = useReturning();
  const [open, setOpen] = useState<"priya" | "own" | null>(null);
  const language = view.language;
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  // Their own numbers are on the page now, so it can be seen. See the script in the root layout.
  useEffect(() => {
    delete document.documentElement.dataset.returning;
  }, []);

  const old = today && balanceIsOld(view.app, today) && needsBalance(path, view.app.role);
  const pages = view.app.role === "business" ? shopMenu : menu;
  useTitle(view.t(shopMenu.find(({ page }) => path.startsWith(`/${page}`))?.page ?? "today"), view.language);

  /** Priya asks who someone is and builds their plan. With their own numbers already there, they can change them or go back to the sample. */
  const openOwn = () => {
    if (view.app.mode === "own") return setOpen("own");
    // Phones only play sound that a tap started, and she speaks first.
    unlockPlayer();
    setOpen("priya");
  };

  return (
    <div className="shell">
      {/* Today has the readable one, and Plan has its own line of dates. */}
      {path !== "/today" && path !== "/plan" && <Horizon view={view} />}
      <a className="skip" href="#content">
        {view.t("skip")}
      </a>
      <header className="top">
        <Brand />
        <Nav view={view} pages={pages} path={path} at="top" />
        <div className="top-tools">
          <LanguagePicker align="left" />
          <ModeSwitch view={view} onOwn={openOwn} />
        </div>
      </header>
      <main id="content">
        <StorageNotice />
        {old && <BalanceNote key={view.app.role} view={view} today={today} />}
        <Fragment key={String(returning)}>{children}</Fragment>
        {path !== "/ask" && (
          <footer className="page-links">
            <Link href="/privacy">{view.t("privacy")}</Link>
            <Link href="/terms">{view.t("terms")}</Link>
          </footer>
        )}
      </main>
      <Nav view={view} pages={pages} path={path} at="bottom" />
      {open === "priya" && <Priya askRole onClose={() => setOpen(null)} />}
      {open === "own" && <OwnNumbers onClose={() => setOpen(null)} />}
      <Toasts />
    </div>
  );
}

/** Says when something saved in this browser couldn't be used. Nothing is replaced until the person presses the button. */
export function StorageNotice() {
  const view = useApp();
  const trouble = useStorageTrouble();
  if (!trouble) return null;
  const { t, app, language } = view;
  const lost = trouble === "numbers";
  return (
    <div className="note row between" role="alert">
      <span>{t(lost ? "savedUnreadable" : "roleUnknown")}</span>
      <Button
        onClick={() => (lost ? replaceApp(sampleApp(app.role, language), t("sampleBack")) : switchRole(app.role))}
      >
        {t(lost ? "keepCopyRestart" : "roleKeep")}
      </Button>
    </div>
  );
}

function Toasts() {
  const toast = useToast();
  const view = useApp();
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hideToast, TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  return (
    <div className="toasts" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          <span>{toast.message}</span>
          {toast.canUndo && (
            <Button look="link" onClick={undo}>
              {view.t("undo")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

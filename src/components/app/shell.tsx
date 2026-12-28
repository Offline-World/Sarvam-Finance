"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { languages, type Language, type TextKey } from "@/i18n";
import { BalanceQuestion, useToday } from "./balance-question";
import { Horizon } from "./horizon";
import { OwnNumbers } from "./dialogs";
import { balanceIsOld, hideToast, replaceApp, sampleApp, switchRole, undo, update, useStorageTrouble, useToast } from "./store";
import { Button, Icon, Select, type IconName } from "./ui";
import { Brand } from "./brand";
import { ModeStrip, ModeSwitch } from "./mode-switch";
import { useApp } from "./use-app";

type MenuItem = { page: TextKey; icon: IconName };
const menu: MenuItem[] = (["today", "ask", "savings", "papers", "plan"] as const).map((page) => ({ page, icon: page }));
/** A shop has people to pay before it has goals to save for. */
const shopMenu = menu.map((item): MenuItem => (item.page === "savings" ? { page: "dispatch", icon: "calendar" } : item));
const TOAST_MS = 7_000;

/** These pages work everything out from today's balance. Plan and Papers stay open, to change numbers or look things up. */
const needsBalance = (path: string, role: string) =>
  ["/today", "/ask", "/savings"].some((page) => path.startsWith(page)) || (role === "business" && path.startsWith("/dispatch"));

export function LanguagePicker({ align }: { align?: "left" | "right" }) {
  const view = useApp();
  if (!view) return null;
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
  const [editing, setEditing] = useState(false);
  const language = view?.language ?? "en";
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const asks = view && today && balanceIsOld(view.app, today) && needsBalance(path, view.app.role);
  const pages = view?.app.role === "business" ? shopMenu : menu;
  const active = pages.findIndex(({ page }) => path.startsWith(`/${page}`));
  const label = (page: TextKey) => view?.t(page) ?? "";

  const openOwn = () => setEditing(true);

  return (
    <div className="shell">
      {/* Today has the readable one, and Plan has its own line of dates. */}
      {view && path !== "/today" && path !== "/plan" && <Horizon view={view} />}
      <a className="skip" href="#content">
        {view?.t("skip") ?? "Skip to content"}
      </a>
      <header className="top">
        <Brand />
        <nav className="main-menu" aria-label={view?.t("menu") ?? "Menu"}>
          {pages.map(({ page }, i) => (
            <Link key={page} href={`/${page}`} aria-current={i === active ? "page" : undefined}>
              {label(page)}
            </Link>
          ))}
        </nav>
        <div className="top-tools">
          {view && <ModeSwitch view={view} onOwn={openOwn} />}
          <LanguagePicker align="right" />
        </div>
      </header>
      <ModeStrip view={view} onOwn={openOwn} />
      <main id="content">
        {!view && <Loading />}
        <StorageNotice />
        {asks ? <BalanceQuestion key={view.app.role} view={view} today={today} /> : children}
        {/* Not while the numbers are being read: it would be pushed down as the page appears. */}
        {view && path !== "/ask" && (
          <footer className="page-links">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </footer>
        )}
      </main>
      <nav className="bottom" aria-label={view?.t("menu") ?? "Menu"}>
        {pages.map(({ page, icon }, i) => (
          <Link key={page} href={`/${page}`} aria-current={i === active ? "page" : undefined}>
            <Icon name={icon} size={22} />
            <span>{label(page)}</span>
          </Link>
        ))}
      </nav>
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
      <Toasts />
    </div>
  );
}

/** Says when something saved in this browser couldn't be used. Nothing is replaced until the person presses the button. */
export function StorageNotice() {
  const view = useApp();
  const trouble = useStorageTrouble();
  if (!view || !trouble) return null;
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

function Loading() {
  return (
    <div className="page" aria-busy="true">
      <p className="visually-hidden">Loading your numbers</p>
      <div className="placeholder">
        <div className="flap-wait">
          <i />
          <i />
          <i />
        </div>
      </div>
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
      {toast && view && (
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

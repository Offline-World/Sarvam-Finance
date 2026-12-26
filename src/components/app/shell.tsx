"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { languages, type Language, type TextKey } from "@/i18n";
import GradualBlur from "../reactbits/GradualBlur";
import { OwnNumbers } from "./own-numbers";
import { hideToast, undo, update, useToast } from "./store";
import { ThemePicker } from "./theme";
import { Button, Icon, Select, type IconName } from "./ui";
import { useApp } from "./use-app";

const pages: (TextKey & IconName)[] = ["today", "ask", "savings", "papers", "plan"];
const TOAST_MS = 7_000;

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
  const [editing, setEditing] = useState(false);
  const language = view?.language ?? "en";
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const active = pages.findIndex((page) => path.startsWith(`/${page}`));
  const label = (page: TextKey) => view?.t(page) ?? "";

  const numbers = view && (
    <Button look="link" onClick={() => setEditing(true)}>
      {view.t(view.app.mode === "sample" ? "sampleData" : "myNumbers")}
    </Button>
  );

  return (
    <div className="shell">
      <a className="skip" href="#content">
        {view?.t("skip") ?? "Skip to content"}
      </a>
      <header className="top">
        <Link className="brand" href="/">
          Sarvam Finance
        </Link>
        <nav className="main-menu" aria-label={view?.t("menu") ?? "Menu"}>
          {pages.map((page, i) => (
            <Link key={page} href={`/${page}`} aria-current={i === active ? "page" : undefined}>
              {label(page)}
            </Link>
          ))}
        </nav>
        <div className="top-tools">
          {numbers}
          <LanguagePicker align="right" />
          <ThemePicker />
        </div>
      </header>
      <main id="content">
        {view ? children : <Loading />}
        {path !== "/ask" && (
          <footer className="page-links">
            {numbers}
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </footer>
        )}
      </main>
      <nav className="bottom" aria-label={view?.t("menu") ?? "Menu"}>
        {pages.map((page, i) => (
          <Link key={page} href={`/${page}`} aria-current={i === active ? "page" : undefined}>
            <Icon name={page} size={22} />
            <span>{label(page)}</span>
          </Link>
        ))}
      </nav>
      {path !== "/ask" && (
        <GradualBlur
          target="page"
          className="page-blur"
          height="4.5rem"
          strength={0.6}
          layers={5}
          curve="bezier"
          zIndex={3}
          autoHide
        />
      )}
      {editing && <OwnNumbers onClose={() => setEditing(false)} />}
      <Toasts />
    </div>
  );
}

function Loading() {
  return (
    <div className="page" aria-busy="true">
      <p className="visually-hidden">Loading your numbers</p>
      <div className="placeholder" />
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

import Link from "next/link";
import type { TextKey } from "@/i18n";
import { PriyaPicture } from "../priya/picture";
import { Icon, type IconName } from "./ui";
import type { AppView } from "./use-app";
import "./nav.css";

export type NavPage = { page: TextKey; icon: IconName };

/**
 * The pages with Priya in the middle: she is the way to Ask. Along the top of a wide screen, and along the bottom of a small
 * one. Both are always there, and the styles show the one that fits.
 */
export function Nav({ view: { t }, pages, path, at }: { view: AppView; pages: NavPage[]; path: string; at: "top" | "bottom" }) {
  const others = pages.filter(({ page }) => page !== "ask");
  const half = Math.floor(others.length / 2);
  const current = (page: string) => (path.startsWith(`/${page}`) ? "page" : undefined);
  const side = (some: NavPage[]) => (
    <div>
      {some.map(({ page, icon }) => (
        <Link key={page} href={`/${page}`} aria-current={current(page)}>
          {at === "bottom" && <Icon name={icon} size={22} />}
          <span>{t(page)}</span>
        </Link>
      ))}
    </div>
  );
  return (
    <nav className={`nav nav-${at}`} data-pages={pages.length} aria-label={t("menu")}>
      {side(others.slice(0, half))}
      <Link className="nav-priya" href="/ask" aria-current={current("ask")} aria-label={t("askPriya")}>
        <PriyaPicture name="face" sizes="76px" />
        <span>{t(at === "top" ? "askPriya" : "priyaName")}</span>
      </Link>
      {side(others.slice(half))}
    </nav>
  );
}

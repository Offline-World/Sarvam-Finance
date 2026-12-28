"use client";

import { Briefcase01Icon, Cancel01Icon, Motorbike01Icon, Store01Icon, ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { TextKey } from "@/i18n";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { hasOwnNumbers, switchRole } from "./store";
import { Button, Dialog } from "./ui";
import type { AppView } from "./use-app";
import "./mode-switch.css";

/** The three people whose money the site can show. */
export const PEOPLE: Record<ShownRole, { person: TextKey; type: TextKey; pay: TextKey; icon: IconSvgElement }> = {
  me: { person: "homeMe", type: "homeTypeMe", pay: "modeMe", icon: Briefcase01Icon },
  delivery: { person: "homeDelivery", type: "homeTypeDelivery", pay: "modeDelivery", icon: Motorbike01Icon },
  business: { person: "homeBusiness", type: "homeTypeBusiness", pay: "modeBusiness", icon: Store01Icon },
};

export function PersonIcon({ role, size = 24 }: { role: ShownRole; size?: number }) {
  return <HugeiconsIcon icon={PEOPLE[role].icon} size={size} strokeWidth={2} aria-hidden="true" className="icon" />;
}

/** The made-up person's name, or "My numbers" once that type holds the reader's own. */
const nameOf = (role: ShownRole, t: AppView["t"]) => t(hasOwnNumbers(role) ? "myNumbers" : PEOPLE[role].person);

function useOpenRole() {
  const router = useRouter();
  const path = usePathname();
  return (role: ShownRole) => {
    switchRole(role);
    // A shop has Pay everyone where the others have Savings, so the reader stays at the same place in the menu.
    if (role === "business" && path === "/savings") router.push("/dispatch");
    if (role !== "business" && path === "/dispatch") router.push("/savings");
  };
}

/** Says whose money is on the page, and changes it. Three names in a row on wide screens, a button and a list on the rest. */
export function ModeSwitch({ view: { app, t }, onOwn }: { view: AppView; onOwn: () => void }) {
  const [choosing, setChoosing] = useState(false);
  const open = useOpenRole();
  const { role } = app;
  const now = PEOPLE[role];
  return (
    <>
      <div className="mode-row" role="group" aria-label={t("modeTitle")}>
        {SHOWN_ROLES.map((one) => (
          <button key={one} type="button" aria-pressed={one === role} onClick={() => open(one)}>
            <PersonIcon role={one} />
            <span>
              {nameOf(one, t)}
              <small>{t(PEOPLE[one].type)}</small>
            </span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className="mode-now"
        aria-haspopup="dialog"
        aria-label={t("modeChange", { n: nameOf(role, t), k: t(now.type) })}
        onClick={() => setChoosing(true)}
      >
        <PersonIcon role={role} size={22} />
        <span>
          {nameOf(role, t)}
          <small>{t(now.type)}</small>
        </span>
        <HugeiconsIcon icon={ArrowDown01Icon} size={18} strokeWidth={2.5} aria-hidden="true" className="icon" />
      </button>
      {choosing && (
        <Dialog onClose={() => setChoosing(false)} label={t("modeTitle")}>
          <div className="mode-sheet">
            <div className="row between">
              <h2>{t("modeTitle")}</h2>
              <Button look="icon" aria-label={t("close")} onClick={() => setChoosing(false)}>
                <HugeiconsIcon icon={Cancel01Icon} size={24} strokeWidth={2} aria-hidden="true" />
              </Button>
            </div>
            {SHOWN_ROLES.map((one) => (
              <button
                key={one}
                type="button"
                className="mode-card"
                aria-pressed={one === role}
                onClick={() => {
                  open(one);
                  setChoosing(false);
                }}
              >
                <Image src={`/people/${one}.webp`} width={104} height={104} alt="" unoptimized />
                <span>
                  <b>{nameOf(one, t)}</b>
                  <strong>{t(PEOPLE[one].type)}</strong>
                  {!hasOwnNumbers(one) && <small>{t(PEOPLE[one].pay)}</small>}
                </span>
                {one === role && <HugeiconsIcon icon={Tick02Icon} size={26} strokeWidth={3} aria-hidden="true" className="icon" />}
              </button>
            ))}
            {canUseOwn(app) && (
              <Button look="main" onClick={() => {
                setChoosing(false);
                onOwn();
              }}>
                {t(app.mode === "own" ? "myNumbers" : "own")}
              </Button>
            )}
            <p className="muted small">{t("modeNote")}</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** The form asks about a salary and bills, so a shop only sees it once it holds its own numbers. */
const canUseOwn = ({ role, mode }: AppView["app"]) => role !== "business" || mode === "own";

/** The black strip under the sign: whose money this is, and that it is made up. It is there from the start, so nothing moves. */
export function ModeStrip({ view, onOwn }: { view: AppView | null; onOwn: () => void }) {
  if (!view) return <div className="mode-strip" />;
  const { app, state, t, date } = view;
  const own = app.mode === "own";
  const now = PEOPLE[app.role];
  return (
    <div className="mode-strip">
      <p>
        <b>{own ? t("modeOwn") : t("modeOf", { n: t(now.person) })}</b>{" "}
        {own ? t("modeOwnSaved") : (
          <>
            <span className="mode-more">
              {t(now.pay)} {t("modeMadeUp", { d: date(state.today) })}
            </span>
            <span className="mode-less">{t("modeMadeUpShort")}</span>
          </>
        )}
      </p>
      {canUseOwn(app) && (
        <Button look="link" onClick={onOwn}>
          {t(own ? "myNumbers" : "own")}
        </Button>
      )}
    </div>
  );
}

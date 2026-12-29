"use client";

import { Briefcase01Icon, Cancel01Icon, Motorbike01Icon, Store01Icon, ArrowDown01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { TextKey } from "@/i18n";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { switchRole, useOwnNumbers } from "./store";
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
function useNames(t: AppView["t"]) {
  const isOwn = useOwnNumbers();
  return { isOwn, nameOf: (role: ShownRole) => t(isOwn(role) ? "myNumbers" : PEOPLE[role].person) };
}

function useOpenRole() {
  const router = useRouter();
  const path = usePathname();
  return (role: ShownRole) => {
    switchRole(role);
    // Only a shop has Pay everyone. Every other page is there for all three.
    if (role !== "business" && path === "/dispatch") router.push("/savings");
  };
}

/** Says whose money is on the page and that it is made up, and changes it. */
export function ModeSwitch({ view: { app, state, t, date }, onOwn }: { view: AppView; onOwn: () => void }) {
  const [choosing, setChoosing] = useState(false);
  const open = useOpenRole();
  const { isOwn, nameOf } = useNames(t);
  const { role } = app;
  const now = PEOPLE[role];
  const sample = app.mode === "sample";
  return (
    <>
      <button
        type="button"
        className="mode-now"
        data-sample={sample || undefined}
        aria-haspopup="dialog"
        aria-label={`${t("modeChange", { n: nameOf(role), k: t(now.type) })}. ${t(sample ? "modeMadeUpShort" : "modeOwn")}`}
        onClick={() => setChoosing(true)}
      >
        <Image src={`/people/${role}.webp`} width={40} height={40} alt="" unoptimized />
        <span>
          {nameOf(role)}
          <small>{t(sample ? "modeMadeUpShort" : now.type)}</small>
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
                  <b>{nameOf(one)}</b>
                  <strong>{t(PEOPLE[one].type)}</strong>
                  {!isOwn(one) && <small>{t(PEOPLE[one].pay)}</small>}
                </span>
                {one === role && <HugeiconsIcon icon={Tick02Icon} size={26} strokeWidth={3} aria-hidden="true" className="icon" />}
              </button>
            ))}
            <Button look="main" onClick={() => {
              setChoosing(false);
              onOwn();
            }}>
              {t(app.mode === "own" ? "myNumbers" : "own")}
            </Button>
            <p className="muted small">{sample && t("modeMadeUp", { d: date(state.today) })} {t("modeNote")}</p>
          </div>
        </Dialog>
      )}
    </>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import type { TextKey } from "@/i18n";
import { unlockPlayer } from "@/voice/player";
import { OwnNumbers, Priya } from "../app/dialogs";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { startsNew } from "./can-talk";
import { PriyaPicture } from "./picture";
import "./priya.css";

const SAYS: Record<AppView["app"]["role"], TextKey> = { me: "askPriyaChange", delivery: "askPriyaRider", business: "askPriyaShop" };

/** The first thing on Plan, for everyone: tell Priya your numbers, or what changed in the ones already there. */
export function AskPriya({ view: { app, t } }: { view: AppView }) {
  const [open, setOpen] = useState<"talk" | "type" | null>(null);
  const close = () => setOpen(null);
  return (
    <section className="ask-priya" aria-label={t("askPriya")}>
      <PriyaPicture name="face" sizes="88px" />
      <p>{t(startsNew(app) ? "askPriyaNew" : SAYS[app.role])}</p>
      <div className="ask-priya-act">
        <Button look="main" onClick={() => {
          // Phones only play sound that a tap started, and she speaks first.
          unlockPlayer();
          setOpen("talk");
        }}>
          {t("askPriya")}
        </Button>
        {/* The form asks about a salary, so a shop isn't offered it. */}
        {app.role !== "business" && (
          <Button look="link" onClick={() => setOpen("type")}>{t(app.mode === "own" ? "myNumbers" : "priyaType")}</Button>
        )}
        <Link href="/ask">{t("askQuestion")}</Link>
      </div>
      {open === "talk" && <Priya onClose={close} />}
      {open === "type" && <OwnNumbers onClose={close} />}
    </section>
  );
}

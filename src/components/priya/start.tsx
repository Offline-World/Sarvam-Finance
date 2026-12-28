"use client";

import { useState } from "react";
import { unlockPlayer } from "@/voice/player";
import { OwnNumbers } from "../app/own-numbers";
import type { AppState } from "../app/store";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { Priya } from "./priya";

/** Her questions are about a salary, and she starts a new plan, so numbers someone already has stay out of it. */
export const canTalk = ({ role, mode }: AppState) => role === "me" && mode === "sample";

/** On Plan: two ways to put your own numbers in place of the sample. */
export function StartOwn({ view: { app, t } }: { view: AppView }) {
  const [open, setOpen] = useState<"talk" | "type" | null>(null);
  if (!canTalk(app)) return null;
  const close = () => setOpen(null);
  return (
    <section className="panel is-padded priya-start" aria-label={t("own")}>
      <h2>{t("heroTry")}</h2>
      <div className="row">
        <Button look="main" onClick={() => {
          // Phones only play sound that a tap started, and she speaks first.
          unlockPlayer();
          setOpen("talk");
        }}>{t("priyaTalk")}</Button>
        <Button onClick={() => setOpen("type")}>{t("priyaType")}</Button>
      </div>
      {open === "talk" && <Priya onClose={close} />}
      {open === "type" && <OwnNumbers onClose={close} />}
    </section>
  );
}

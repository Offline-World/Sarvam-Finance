"use client";

import { useState } from "react";
import { unlockPlayer } from "@/voice/player";
import { OwnNumbers } from "../app/own-numbers";
import type { AppState } from "../app/store";
import { Button } from "../app/ui";
import type { AppView } from "../app/use-app";
import { Priya } from "./priya";

/** Her questions are about a salary. With their own numbers already there, she asks what changed instead. */
export const canTalk = ({ role }: AppState) => role === "me";

/** On Plan: two ways to put your own numbers in place of the sample, or to change the ones already there. */
export function StartOwn({ view: { app, t } }: { view: AppView }) {
  const [open, setOpen] = useState<"talk" | "type" | null>(null);
  if (!canTalk(app)) return null;
  const own = app.mode === "own";
  const close = () => setOpen(null);
  return (
    <section className="panel is-padded priya-start" aria-label={t("own")}>
      <h2>{t(own ? "priyaEditTitle" : "heroTry")}</h2>
      <div className="row">
        <Button look="main" onClick={() => {
          // Phones only play sound that a tap started, and she speaks first.
          unlockPlayer();
          setOpen("talk");
        }}>{t(own ? "priyaEdit" : "priyaTalk")}</Button>
        <Button onClick={() => setOpen("type")}>{t(own ? "myNumbers" : "priyaType")}</Button>
      </div>
      {open === "talk" && <Priya onClose={close} />}
      {open === "type" && <OwnNumbers onClose={close} />}
    </section>
  );
}

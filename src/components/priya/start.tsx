"use client";

import Image from "next/image";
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
    <section className="priya-start row" aria-label={t(own ? "priyaEditTitle" : "own")}>
      <Button onClick={() => {
        // Phones only play sound that a tap started, and she speaks first.
        unlockPlayer();
        setOpen("talk");
      }}>
        <Image src="/priya/face.webp" width={32} height={32} alt="" unoptimized />
        {t(own ? "priyaEdit" : "priyaTalk")}
      </Button>
      <Button look="link" onClick={() => setOpen("type")}>{t(own ? "myNumbers" : "priyaType")}</Button>
      {open === "talk" && <Priya onClose={close} />}
      {open === "type" && <OwnNumbers onClose={close} />}
    </section>
  );
}

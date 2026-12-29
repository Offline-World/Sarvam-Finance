import { useEffect } from "react";
import type { TextKey } from "@/i18n";
import { SHOWN_ROLES, type ShownRole } from "@/lib/money/roles";
import { PEOPLE, PersonIcon } from "../app/mode-switch";
import { Button, Dialog } from "../app/ui";
import type { AppView } from "../app/use-app";
import { Face } from "./face";
import { readRole } from "./plan";
import { Question } from "./question";
import { useReply } from "./use-reply";
import { useVoice } from "./use-voice";

/** Her first question on the home page. What she asks next, and which page opens at the end, depend on it. */
export function Who({ view, onPick, onManual, onClose }: { view: AppView; onPick: (role: ShownRole) => void; onManual: () => void; onClose: () => void }) {
  const { t, language } = view;
  const { say, speaking, saying, stop } = useVoice(language, [t("priyaQRole")]);
  const reply = useReply(language, stop);
  useEffect(() => {
    // After this start has settled: in development React starts everything twice, and the first one is stopped.
    const hello = setTimeout(() => void say("role", t("priyaQRole")));
    return () => clearTimeout(hello);
    // Said once, when she opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const answer = (text: string) => {
    reply.show(text);
    const names = Object.fromEntries(SHOWN_ROLES.map((role) => [role, t(PEOPLE[role].type)])) as Record<ShownRole, string>;
    const role = readRole(text, names);
    if (role) return onPick(role);
    reply.setProblem(t("priyaUnsure"));
    void say("unsure", t("priyaUnsure"));
  };
  return (
    <Dialog onClose={onClose} label={t("priyaTalk")} wide>
      <div className="priya priya-who">
        <div className="priya-talk">
          <Face t={t} speaking={speaking} />
          <Question view={view} title={t("priyaQRole")} reply={reply} saying={saying} onAnswer={answer}>
            <div className="priya-roles">
              {SHOWN_ROLES.map((role) => (
                <button key={role} type="button" disabled={reply.recording || reply.understanding} onClick={() => onPick(role)}>
                  <PersonIcon role={role} size={34} />
                  {t(PEOPLE[role].type satisfies TextKey)}
                </button>
              ))}
            </div>
          </Question>
          <Button look="link" onClick={onClose}>{t("cancel")}</Button>
        </div>
        <Button className="priya-manual" onClick={onManual}>{t("priyaManual")}</Button>
      </div>
    </Dialog>
  );
}

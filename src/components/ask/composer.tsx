"use client";

import { Calendar03Icon, File02Icon, Mic01Icon, PlusSignIcon, SentIcon, StopIcon, Target02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import type { AppView } from "../app/use-app";
import type { Mention } from "./mentions";
import { BuyerReminderPreview } from "./buyer-reminder-preview";
import { useDictation } from "./use-dictation";

const icons = { goal: Target02Icon, bill: Calendar03Icon, paper: File02Icon };
const groups: [Mention["type"], TextKey][] = [
  ["goal", "goalsTitle"],
  ["bill", "ownBillsTitle"],
  ["paper", "papers"],
];
const ADD_PAPER = "add-paper";
const MOST_LINES = 5;

/** The unsent question. It outlives the page, so going to Papers and back doesn't lose it. */
const unsent = { text: "" };

/** Point the next question at something before the page opens. Anything already typed stays. */
export function mentionNext({ name }: Mention) {
  if (!unsent.text.includes(`@${name}`)) unsent.text = `${unsent.text.trimEnd()} @${name} `.trimStart();
}

interface Props {
  view: AppView;
  /** Goals, bills and papers a question can name with "@". */
  items: Mention[];
  placeholder: string;
  busy: boolean;
  onSend: (question: string) => void;
  onStop: () => void;
  onAddPaper: () => void;
}

/** Where a question is typed, spoken, or pointed at something. "+" and "@" open the same list. */
export function Composer({ view, items, placeholder, busy, onSend, onStop, onAddPaper }: Props) {
  const { t, language, app } = view;
  const [draft, setDraft] = useState(unsent.text);
  const [menu, setMenu] = useState<"plus" | "typed" | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [listening, setListening] = useState(false);
  const dictation = useDictation(language);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const caret = useRef<number | null>(null);
  const here = useRef(true);
  const id = useId();

  const found = items.filter(({ name }) => name.toLowerCase().includes(query));
  const rows = [
    ...(menu === "plus" ? [ADD_PAPER] : []),
    ...groups.flatMap(([type]) => found.filter((item) => item.type === type).map((item) => item.id)),
  ];
  const open = menu !== null && rows.length > 0;
  const at = Math.min(active, rows.length - 1);

  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  useEffect(() => {
    unsent.text = draft;
  }, [draft]);
  useLayoutEffect(() => {
    const box = input.current!;
    box.style.height = "0";
    const line = parseFloat(getComputedStyle(box).lineHeight);
    box.style.height = `${Math.min(box.scrollHeight, line * MOST_LINES + 20)}px`;
    if (caret.current !== null) box.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [draft]);
  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  /** The "@word" being typed just before the cursor. */
  const typing = (text: string, end: number) => /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, end));
  const show = (kind: typeof menu, words = "") => {
    setMenu(kind);
    setQuery(words.toLowerCase());
    setActive(0);
  };

  const pick = (row: string) => {
    const end = input.current!.selectionStart;
    const word = menu === "typed" ? typing(draft, end) : null;
    const start = word ? end - word[1].length - 1 : end;
    const item = items.find((one) => one.id === row);
    const before = draft.slice(0, start);
    const name = item ? `${before && !/\s$/.test(before) ? " " : ""}@${item.name} ` : "";
    caret.current = before.length + name.length;
    setDraft(before + name + draft.slice(end).trimStart());
    show(null);
    input.current!.focus();
    if (!item) onAddPaper();
  };

  const send = () => {
    if (busy || !draft.trim()) return;
    onSend(draft.trim());
    setDraft("");
    show(null);
    dictation.clear();
    input.current!.focus();
  };

  const speak = async () => {
    show(null);
    if (listening) return dictation.stop();
    setListening(true);
    const heard = await dictation.start();
    if (!here.current) return;
    setListening(false);
    if (heard) setDraft((typed) => (typed.trim() ? `${typed.trimEnd()} ${heard.text}` : heard.text));
    input.current?.focus();
  };

  const press = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Tab" || event.key === "Escape") return show(null);
    if (open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      return setActive((at + (event.key === "ArrowDown" ? 1 : rows.length - 1)) % rows.length);
    }
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (open) pick(rows[at]);
    else send();
  };

  const row = (key: string, name: string, icon: typeof File02Icon) => (
    <div
      key={key}
      id={`${id}-${key}`}
      role="option"
      aria-selected={rows[at] === key}
      onPointerMove={() => setActive(rows.indexOf(key))}
      onClick={() => pick(key)}
    >
      <HugeiconsIcon icon={icon} size={20} strokeWidth={2} aria-hidden="true" className="icon" />
      <span>{name}</span>
    </div>
  );
  // Pressing a button or a row must not take the cursor out of the question.
  const keepCursor = { onMouseDown: (event: { preventDefault(): void }) => event.preventDefault() };

  return (
    <div
      className="composer"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) show(null);
      }}
    >
      {open && (
        <div className="composer-menu" ref={list} id={id} role="listbox" aria-label={t("addMention")} {...keepCursor}>
          {menu === "plus" && row(ADD_PAPER, t("addPaper"), PlusSignIcon)}
          {groups.map(([type, title]) => {
            const own = found.filter((item) => item.type === type);
            return (
              own.length > 0 && (
                <div key={type} role="group" aria-labelledby={`${id}-${type}`}>
                  <p id={`${id}-${type}`}>{t(title)}</p>
                  {own.map((item) => row(item.id, item.name, icons[type]))}
                </div>
              )
            );
          })}
        </div>
      )}
      <div className="composer-box">
        <button
          type="button"
          className="composer-add"
          aria-label={t("addMention")}
          aria-haspopup="listbox"
          aria-expanded={open && menu === "plus"}
          {...keepCursor}
          onClick={() => {
            show(menu === "plus" ? null : "plus");
            input.current!.focus();
          }}
        >
          <HugeiconsIcon icon={PlusSignIcon} size={22} strokeWidth={2} aria-hidden="true" />
        </button>
        <textarea
          ref={input}
          rows={1}
          value={draft}
          placeholder={placeholder}
          aria-label={t("hello")}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-activedescendant={open ? `${id}-${rows[at]}` : undefined}
          onChange={(event) => {
            setDraft(event.target.value);
            const word = typing(event.target.value, event.target.selectionStart);
            show(word ? "typed" : null, word?.[1]);
          }}
          onKeyDown={press}
        />
        <button
          type="button"
          className="composer-speak"
          aria-label={translate(language, listening ? "action.stop" : "action.speak")}
          aria-pressed={listening}
          {...keepCursor}
          onClick={speak}
        >
          <HugeiconsIcon icon={listening ? StopIcon : Mic01Icon} size={22} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="composer-send"
          aria-label={translate(language, busy ? "action.stop" : "action.send")}
          disabled={!busy && !draft.trim()}
          {...keepCursor}
          onClick={busy ? onStop : send}
        >
          <HugeiconsIcon icon={busy ? StopIcon : SentIcon} size={22} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <p className="muted small" role="status">
        {dictation.note}
      </p>
      {app.role === "business" && <BuyerReminderPreview view={view} />}
    </div>
  );
}

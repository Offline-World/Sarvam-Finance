"use client";

import { Calendar03Icon, File02Icon, Mic01Icon, PlusSignIcon, SentIcon, StopIcon, Target02Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { flushSync } from "react-dom";
import { LANGUAGES, LANGUAGE_NAMES, type Language } from "@/i18n/languages";
import type { TextKey } from "@/i18n";
import { translate } from "@/i18n/translate";
import type { AppView } from "../app/use-app";
import type { Mention } from "./mentions";
import { useDictation } from "./use-dictation";

const icons = { goal: Target02Icon, bill: Calendar03Icon, paper: File02Icon };
const groups: [Mention["type"], TextKey][] = [
  ["goal", "goalsTitle"],
  ["bill", "ownBillsTitle"],
  ["paper", "papers"],
];
const ADD_PAPER = "add-paper";
const MOST_LINES = 5;
/** Named under the box. The rest are counted. */
const NAMED: Language[] = ["en", "hi", "te", "ta"];

/** The unsent question. It outlives the page, so going to Papers and back doesn't lose it. */
const unsent = { text: "", spoken: false };

/** Point the next question at something before the page opens. Anything already typed stays. */
export function mentionNext({ name }: Mention) {
  if (!unsent.text.includes(`@${name}`)) unsent.text = `${unsent.text.trimEnd()} @${name} `.trimStart();
}

export interface ComposerHandle {
  editTranscript: (question: string) => void;
}

interface Props {
  ref?: Ref<ComposerHandle>;
  view: AppView;
  /** Goals, bills and papers a question can name with "@". */
  items: Mention[];
  placeholder: string;
  busy: boolean;
  /** Before the first question, the big button and the languages come first, and a phone keeps the text box away. */
  first: boolean;
  onSend: (question: string, spoken: boolean) => void;
  onStop: () => void;
  /** The person is about to speak, so nothing else should. */
  onSpeak: () => void;
  onListening: (listening: boolean) => void;
  onAddPaper: () => void;
}

/** Where a question is typed, spoken, or pointed at something. "+" and "@" open the same list. */
export function Composer({ ref, view, items, placeholder, busy, first, onSend, onStop, onSpeak, onListening, onAddPaper }: Props) {
  const { t, language } = view;
  const [draft, setDraft] = useState(unsent.text);
  const spoken = useRef(unsent.spoken);
  const [menu, setMenu] = useState<"plus" | "typed" | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [listening, setListening] = useState(false);
  /** On a phone, whether the text box has been asked for or has something in it. */
  const [typing, setTyping] = useState(draft !== "");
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
    unsent.spoken = spoken.current;
  }, [draft]);
  useLayoutEffect(() => {
    const box = input.current!;
    box.style.height = "0";
    const line = parseFloat(getComputedStyle(box).lineHeight);
    box.style.height = `${Math.min(box.scrollHeight, line * MOST_LINES + 20)}px`;
    if (caret.current !== null) box.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [draft, typing]);
  useEffect(() => {
    if (open) list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, at]);

  /** The "@word" being typed just before the cursor. */
  const wordAt = (text: string, end: number) => /(?:^|\s)@([^\s@]*)$/.exec(text.slice(0, end));
  const show = (kind: typeof menu, words = "") => {
    setMenu(kind);
    setQuery(words.toLowerCase());
    setActive(0);
  };

  const pick = (row: string) => {
    const end = input.current!.selectionStart;
    const word = menu === "typed" ? wordAt(draft, end) : null;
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
    onSend(draft.trim(), spoken.current);
    spoken.current = false;
    setDraft("");
    show(null);
    dictation.clear();
    input.current!.focus();
  };

  const speak = async () => {
    show(null);
    if (listening) return dictation.stop();
    onSpeak();
    setListening(true);
    onListening(true);
    const heard = await dictation.start();
    if (!here.current) return;
    setListening(false);
    onListening(false);
    if (heard) {
      setTyping(true);
      spoken.current = true;
      setDraft((typed) => (typed.trim() ? `${typed.trimEnd()} ${heard.text}` : heard.text));
    }
    input.current?.focus();
  };

  useImperativeHandle(ref, () => ({
    editTranscript(question) {
      spoken.current = true;
      setTyping(true);
      setDraft(question);
      setMenu(null);
      input.current?.focus();
    },
  }));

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
      data-first={first || undefined}
      data-typing={typing || undefined}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) show(null);
      }}
    >
      <button
        type="button"
        className="composer-speak"
        aria-label={listening ? translate(language, "action.stop") : t("askSpeak")}
        aria-pressed={listening}
        {...keepCursor}
        onClick={speak}
      >
        <HugeiconsIcon icon={listening ? StopIcon : Mic01Icon} size={28} strokeWidth={2} aria-hidden="true" />
        <span>{listening ? translate(language, "action.stop") : t("askSpeak")}</span>
      </button>
      <div className="composer-box">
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
            const text = event.target.value;
            if (!text.trim()) spoken.current = false;
            setDraft(text);
            const word = wordAt(text, event.target.selectionStart);
            show(word ? "typed" : null, word?.[1]);
          }}
          onKeyDown={press}
        />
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
      <div className="composer-foot">
        {first && !typing && (
          <button
            type="button"
            className="composer-type"
            onClick={() => {
              // A phone opens its keyboard only for a box that is there before the tap ends.
              flushSync(() => setTyping(true));
              input.current!.focus();
            }}
          >
            {t("askType")}
          </button>
        )}
        {/* What the microphone is doing takes the place of the languages, so nothing moves. */}
        <p role="status">{dictation.note}</p>
        {first && !dictation.note && <Languages t={t} />}
      </div>
    </div>
  );
}

/** Her languages, each in its own letters. A phone has room for the count and two names. */
function Languages({ t }: Pick<AppView, "t">) {
  const names = (some: Language[]) =>
    some.map((code, i) => (
      <span key={code}>
        {i > 0 && ", "}
        <span lang={code}>{LANGUAGE_NAMES[code]}</span>
      </span>
    ));
  return (
    <>
      <p className="composer-languages">
        {t("askIn", { n: LANGUAGES.length })} {names(NAMED)} {t("askMore", { n: LANGUAGES.length - NAMED.length })} {t("askVoice")}
      </p>
      <p className="composer-few">
        {t("askCount", { n: LANGUAGES.length })}, {names(["hi", "te"])}…
      </p>
    </>
  );
}

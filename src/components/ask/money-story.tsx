"use client";

import { animate, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { formatMoney } from "@/i18n";
import { Button, Icon, Section } from "../app/ui";
import type { AppView } from "../app/use-app";
import type { Story } from "./story";

const SCENE_MS = 2_600;
const COUNT_S = 0.8;
const MOST_BLOCKS = 60;

/** The account as a row of money blocks. Each scene adds or drops blocks, ending beside the minimum. */
export function MoneyStory({ story, view: { t } }: { story: Story; view: Pick<AppView, "t"> }) {
  const { scenes, minimum, safe } = story;
  const last = scenes.length - 1;
  const still = useReducedMotion();
  const box = useRef<HTMLElement>(null);
  const seen = useInView(box, { once: true, amount: 0.4 });
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);
  const at = still && playing ? last : step;

  useEffect(() => {
    if (!seen || !playing || at >= last) return;
    const timer = setTimeout(() => setStep(at + 1), SCENE_MS);
    return () => clearTimeout(timer);
  }, [seen, playing, at, last]);

  const amounts = scenes.map((scene) => scene.balance);
  const low = Math.min(0, ...amounts);
  const high = Math.max(minimum, ...amounts);
  const block = blockSize(high - low);
  const place = (amount: number) => (100 * (amount - low)) / (high - low);
  const span = (from: number, to: number) => {
    const left = place(Math.min(from, to));
    return {
      left: `${left}%`,
      width: `${Math.abs(place(to) - place(from))}%`,
      "--left": `${left}cqw`,
    } as CSSProperties;
  };
  // Moves from its own left edge to its right edge across the row, so it never leaves the page.
  const beside = (amount: number): CSSProperties => ({ left: `${place(amount)}%`, translate: `-${place(amount)}% 0` });

  const now = scenes[at].balance;
  const before = scenes[Math.max(0, at - 1)].balance;
  const ended = at === last;
  // What leaves or arrives in this scene. Money below zero is drawn separately, as money owed.
  const [held, had] = [Math.max(0, now), Math.max(0, before)];
  const count = useCount(now, Boolean(still));

  return (
    <Section
      ref={box}
      className="story"
      style={{ "--block": `${(100 * block) / (high - low)}cqw`, "--zero": `${place(0)}cqw` } as CSSProperties}
    >
      <h3 className="visually-hidden">{t("storyTitle")}</h3>
      <div className="story-stage" aria-hidden="true">
        <p className="story-now" style={beside(now)}>
          {formatMoney(count)}
        </p>
        <div className="story-track">
          <i className="blocks" style={span(0, Math.min(held, had))} />
          {held !== had && (
            <i key={at} className={`blocks ${held > had ? "is-arriving" : "is-leaving"}`} style={span(held, had)} />
          )}
          {now < 0 && <i key={`owed-${at}`} className="blocks is-owed" style={span(now, 0)} />}
          <i className="story-minimum" style={{ left: `${place(minimum)}%` }} />
        </div>
        <p className="story-label" style={beside(minimum)}>
          {t("minimumShort", { a: formatMoney(minimum) })}
        </p>
        <div className="story-verdict">
          {ended && now !== minimum && (
            <i className={`story-gap ${safe ? "is-safe" : "is-unsafe"}`} style={span(minimum, now)} />
          )}
        </div>
      </div>
      <ol className="story-scenes">
        {scenes.map((scene, i) => (
          <li key={i} data-reached={i <= at || undefined}>
            <button
              type="button"
              aria-current={i === at ? "step" : undefined}
              onClick={() => {
                setPlaying(false);
                setStep(i);
              }}
            >
              <b className={i === last ? (safe ? "is-safe" : "is-unsafe") : ""}>
                {i === last && <Icon name={safe ? "safe" : "unsafe"} size={18} />}
                {scene.when}
              </b>
              <span>{scene.text.trim()}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="row between">
        <p className="muted small">{t("storyBlock", { a: formatMoney(block) })}</p>
        <Button
          look="link"
          onClick={() => {
            setStep(0);
            setPlaying(true);
          }}
        >
          <Icon name="replay" /> {t("storyReplay")}
        </Button>
      </div>
    </Section>
  );
}

/** 1, 2 or 5 times a power of ten, large enough that the blocks can still be told apart. */
function blockSize(range: number): number {
  for (let size = 100; ; size *= 10)
    for (const times of [1, 2, 5]) if (range / (size * times) <= MOST_BLOCKS) return size * times;
}

/** Counts from the last amount to this one. */
function useCount(target: number, still: boolean): number {
  const [shown, setShown] = useState(target);
  const latest = useRef(target);
  useEffect(() => {
    const controls = animate(latest.current, target, {
      duration: still ? 0 : COUNT_S,
      onUpdate: (value) => {
        latest.current = value;
        setShown(value);
      },
    });
    return () => controls.stop();
  }, [target, still]);
  return shown;
}

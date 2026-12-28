"use client";

import { useEffect, useRef, useState } from "react";
import type { BoardRow, FlapBoard } from "./flap-board";
import { createStationSound, type StationSound } from "./sound";
import "./station-sound.css";
import { whenNearAndIdle } from "./when-near";

export type { BoardRow } from "./flap-board";

interface Props {
  /** Always the same number of rows, or the board is built again instead of turning. */
  rows: BoardRow[];
  /** Date, money, rupees and status. */
  headings: [string, string, string, string];
  label: string;
  /** The sound button's words: `on` while it is silent, `off` while it sounds. */
  sound: { on: string; off: string };
}

/** Latin letters turn one at a time. Anything else, such as Telugu, is one plate for each word. */
const NOT_LATIN = /[^\u0000-\u024F\u20B9]/;

/** 0 for Latin, or a number for each other script: the Indian ones have a block of 128 characters each. */
function scriptOf(rows: BoardRow[]) {
  const found = NOT_LATIN.exec(rows.map((row) => row.date + row.name + row.status).join(""));
  return found ? found[0].charCodeAt(0) >> 7 : 0;
}

/** The opening spin plays once a visit. Coming back to the page shows the rows without it. */
let spun = false;

/**
 * The split-flap board. The rows are always a real table in the page. It is what shows until the 3D board
 * has drawn, or when it can't be drawn, and after that it is there for screen readers.
 */
export function StationBoard({ rows, headings, label, sound }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const board = useRef<FlapBoard | null>(null);
  const latest = useRef(rows);
  /** Once it has been near the screen, a new board is drawn without waiting. */
  const wanted = useRef(false);
  /** There only while the visitor has sound turned on. It is never on before they ask. */
  const noise = useRef<StationSound | null>(null);
  const [audible, setAudible] = useState(false);
  const [mode, setMode] = useState<"table" | "drawn" | "failed">("table");
  // A new script or language gets a new board: its font has to load first, and a board has room for only so many words.
  const script = scriptOf(rows);
  const language = headings.join();
  const count = rows.length;

  useEffect(() => {
    latest.current = rows;
    // A board still waiting to be looked at stays blank, and turns to the newest rows when it is.
    if (spun) board.current?.show(rows);
  }, [rows]);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    let gone = false;
    let seen: IntersectionObserver | null = null;
    const draw = async () => {
      const { createFlapBoard } = await import("./flap-board");
      const fontFamily = getComputedStyle(element).fontFamily;
      const words = latest.current.map((row) => row.date + row.name + row.status).join(" ");
      // `load` fetches every font in the list that covers a letter given, needed or not. So the whole list is asked
      // only for the Indian letters, or each family's Latin file would come down too.
      const indian = words.match(/[\u0900-\u0D7F]/g)?.join("");
      await Promise.all([
        document.fonts.load(`600 78px ${fontFamily.split(",")[0]}`, words),
        indian && document.fonts.load(`600 78px ${fontFamily}`, indian),
      ]);
      if (gone) return;
      const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const onFlaps = (flaps: number) => noise.current?.clack(flaps);
      const made = createFlapBoard({ canvas: element, rowCount: count, fontFamily, plates: script > 0, still, onFlaps });
      board.current = made;
      setMode("drawn");
      // With less motion nothing turns, and after the first time there is nothing to wait for.
      if (still || spun) {
        spun = true;
        made.show(latest.current);
        return;
      }
      // Every flap turns once, when a third of the board has come up, or as much of it as half a small screen holds.
      const share = Math.min(0.35, innerHeight / 2 / element.clientHeight);
      seen = new IntersectionObserver((entries) => {
        if (entries[entries.length - 1].intersectionRatio < share) return;
        if (!spun) made.show(latest.current, true);
        spun = true;
        seen?.disconnect();
        seen = null;
      }, { threshold: share });
      seen.observe(element);
    };
    const start = () => {
      wanted.current = true;
      draw().catch((error) => {
        console.warn("The 3D board could not be drawn, so the table is shown", error);
        setMode("failed");
      });
    };
    let cancel = () => {};
    if (wanted.current) start();
    else cancel = whenNearAndIdle(element, start);
    return () => {
      gone = true;
      cancel();
      seen?.disconnect();
      board.current?.dispose();
      board.current = null;
    };
  }, [count, script, language]);

  // Next keeps a page that was left, state and all, so the button has to go back to "off" with the sound.
  useEffect(() => () => {
    noise.current?.stop();
    noise.current = null;
    setAudible(false);
  }, []);

  const toggleSound = () => {
    setAudible(!noise.current);
    if (noise.current) {
      noise.current.stop();
      noise.current = null;
      return;
    }
    const made = createStationSound();
    noise.current = made;
    // The board turns once more, so that the press is answered with something to hear.
    made.start().then(() => {
      if (noise.current !== made) return;
      made.chime();
      board.current?.show(latest.current, true);
      spun = true;
    }).catch((error) => {
      // Turned off again before it had started.
      if (noise.current !== made) return;
      console.warn("The board's sound could not start", error);
      noise.current = null;
      setAudible(false);
    });
  };

  return (
    <div className="station-board" data-mode={mode}>
      {mode === "drawn" && (
        <div className="board-heads" aria-hidden="true">
          {headings.map((heading) => <span key={heading}>{heading}</span>)}
        </div>
      )}
      <div className="board-stack">
        {mode !== "failed" && <canvas ref={canvas} className="board-canvas" aria-hidden="true" />}
        <table className={mode === "drawn" ? "visually-hidden" : "board-table"}>
          <caption className="visually-hidden">{label}</caption>
          <thead>
            <tr>{headings.map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} data-tone={row.tone} aria-hidden={row.name ? undefined : true}>
                <td>{row.date}</td>
                <th scope="row">{row.name}</th>
                <td>{row.amount}</td>
                <td>{row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {mode === "drawn" && (
        <button type="button" className="board-sound" onClick={toggleSound}>{audible ? sound.off : sound.on}</button>
      )}
    </div>
  );
}

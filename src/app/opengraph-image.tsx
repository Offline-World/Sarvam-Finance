import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { boardMoves, type BoardMove } from "@/components/home/board-rows";
import { formatDate, formatMoney, translate } from "@/i18n";
import { mostSaving } from "@/lib/money/most-saving";
import { SAMPLE_TODAY } from "@/lib/money/sample";
import { sampleStateForRole } from "@/lib/money/samples";

const INK = "#111111";
const YELLOW = "#ffc80a";
const CONCRETE = "#eeece6";
const LETTERS = "#f5f2e8";
const MONEY_IN = "#6fe08f";
const TROUBLE = "#ff8064";

/** Flaps kept for the date, the name, the amount and the status: together they fill the board's width. */
const COLUMNS = [6, 11, 7, 7];
const FLAP = { width: 33, height: 62 };

// Everything shown is the sample person's, worked out by the same code as the home page.
const state = sampleStateForRole("me", SAMPLE_TODAY);
const question = translate("en", "homeAskMe");
const saveLabel = translate("en", "homeSaveLabel");
const saving = formatMoney(mostSaving(state));
const moves = boardMoves(state, 3);

const STATUS = {
  today: "boardToday",
  onTime: "boardOnTime",
  tight: "boardTight",
  tooLow: "boardTooLow",
  held: "boardHeld",
  best: "boardBest",
} as const;

function boardWords({ date, name, amount, status }: BoardMove): string[] {
  const rupees = formatMoney(Math.abs(amount)).replace("₹", "");
  return [
    formatDate(date, "en", { day: "2-digit", month: "short" }),
    name ?? translate("en", "boardInBank"),
    status !== "today" && amount > 0 ? `+${rupees}` : rupees,
    translate("en", STATUS[status]),
  ];
}

export const alt = `A yellow Indian railway station sign that says PennyFlow: ${question} The departures board below it lists ${
  moves.map((move) => boardWords(move).join(" ")).join(", ")
}, then ${saveLabel.toLowerCase()}: ${saving}.`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Khand Bold (SIL Open Font License), with only the letters English needs. next/font can't be used in a picture.
const khand = await readFile(join(process.cwd(), "src/app/khand-bold.ttf"));

/** The logo, as in `Mark`. That one makes its ids with a hook, which a picture can't run. */
function Coin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <defs>
        <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f7d774" />
          <stop offset=".5" stopColor="#d9a62e" />
          <stop offset="1" stopColor="#9a6a10" />
        </linearGradient>
        <linearGradient id="face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".5" stopColor="#eef0f1" />
          <stop offset="1" stopColor="#c3c8cb" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="48.500" fill="url(#ring)" stroke="#5d3d06" strokeWidth="3" />
      <circle cx="50" cy="50" r="36" fill="url(#face)" stroke="#5d3d06" strokeWidth="2" />
      <path
        transform="matrix(.0772 0 0 -.0772 27.700 76)"
        d="M518 565H363Q388 537 400 504H518V395H410Q399 324 353.5 280Q308 236 230 223L421 0H237L60 219V334H147Q240 334 260 395H60V504H254Q224 565 144 565H60V674H518Z"
        fill="#2c3136"
      />
    </svg>
  );
}

/** One word on its flaps, one letter each. Amounts end at the right edge of their column, as on the home page. */
function Flaps({ word, count, right, color }: { word: string; count: number; right: boolean; color: string }) {
  const letters = right ? word.padStart(count) : word.padEnd(count);
  return (
    <div style={{ display: "flex" }}>
      {[...letters.toUpperCase()].map((letter, index) => (
        <div
          key={index}
          style={{
            position: "relative",
            display: "flex",
            justifyContent: "center",
            width: FLAP.width - 2,
            height: FLAP.height,
            marginRight: 2,
            borderRadius: 2,
            background: "linear-gradient(#343432, #2a2a28 50%, #20201f 50%, #1c1c1b)",
            color,
            fontSize: 58,
            lineHeight: `${FLAP.height + 8}px`,
          }}
        >
          {letter.trim()}
          <div style={{ position: "absolute", top: FLAP.height / 2 - 1, left: 0, width: "100%", height: 2, background: "#0a0a0a80" }} />
        </div>
      ))}
    </div>
  );
}

/** The preview shown when a link is shared: the station's name board over its departures. */
export default function OpenGraphImage() {
  const color = ({ status, amount }: BoardMove) => (
    status === "tooLow" || status === "held" ? TROUBLE : status === "tight" ? YELLOW : status !== "today" && amount > 0 ? MONEY_IN : LETTERS
  );
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#161616", fontFamily: "Khand" }}>
      <div style={{ display: "flex", flexDirection: "column", height: 234, padding: "20px 48px 0", background: YELLOW, color: INK }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 76, lineHeight: "84px" }}>
          <Coin size={80} />
          <div style={{ marginLeft: 20, paddingTop: 8 }}>PennyFlow</div>
        </div>
        <div style={{ marginTop: 4, fontSize: 116, lineHeight: "126px", letterSpacing: -1, whiteSpace: "nowrap" }}>{question}</div>
      </div>
      <div style={{ height: 18, borderTop: `5px solid ${INK}`, borderBottom: `5px solid ${INK}`, background: YELLOW }} />
      <div style={{ height: 14, background: CONCRETE }} />
      <div style={{ display: "flex", flexDirection: "column", padding: "20px 48px 0" }}>
        {moves.map((move) => (
          <div key={move.id} style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
            {boardWords(move).map((word, column) => (
              <Flaps key={column} word={word} count={COLUMNS[column]} right={column === 2} color={color(move)} />
            ))}
          </div>
        ))}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 4, height: 118, color: LETTERS }}>
          <div style={{ fontSize: 68 }}>{saveLabel}</div>
          <div style={{ fontSize: 124, lineHeight: "118px", color: MONEY_IN }}>{saving}</div>
        </div>
      </div>
    </div>,
    { ...size, fonts: [{ name: "Khand", data: khand, weight: 700, style: "normal" }] },
  );
}

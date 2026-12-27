"use client";

import { motion, useTransform, type MotionValue } from "motion/react";
import Image from "next/image";
// Imported, not named by address, so that a changed picture is never served from an old cache.
import coinBack from "../../../public/home/coin-back.webp";
import coinEdge from "../../../public/home/coin-edge.webp";
import coinFace from "../../../public/home/coin-face.webp";
import coinFlat from "../../../public/home/coin-flat.webp";
import coinTilt from "../../../public/home/coin-tilt.webp";
import manRelieved from "../../../public/home/man-relieved.webp";
import manWorried from "../../../public/home/man-worried.webp";
import stacks from "../../../public/home/stacks.webp";
import type { AppView } from "../app/use-app";

/**
 * The four stacks in stacks.webp, short to tall. All percentages of the picture: the centre of the top coin,
 * how wide it is beside the others, and the slice of the picture that holds it. The slice is open at the
 * bottom, so a rising stack is never cut off. Measure them again if the picture changes.
 */
const STACKS = [
  { top: [10.8, 69], wide: 0.95, slice: "inset(0 77.3% -40% 0)" },
  { top: [35.1, 55.3], wide: 0.99, slice: "inset(0 52.3% -40% 22.7%)" },
  { top: [60.6, 38.5], wide: 1.02, slice: "inset(0 26% -40% 47.7%)" },
  { top: [87.4, 19], wide: 1.04, slice: "inset(0 0 -40% 74%)" },
];

/** The open mouth of the wallet, in percentages of the pile. It follows from where hero-story.css puts the man. */
const WALLET = [35.7, 6];

/**
 * `from` is where a loose coin hangs (its centre, in percentages of the pile) and `size` how near it looks
 * (1 is a coin on a stack). From the first to the last they are a stream out of the wallet, towards the reader.
 * Each flies from `fly` to `land`, in scroll progress, and `over` is how far it goes up on the way, so that it
 * clears his hands. A `spare` coin is left out on a phone.
 */
const COINS = [
  { src: coinEdge, from: [34.5, -2], size: 0.33, stack: 3, fly: 0.25, land: 0.7, over: 34, turn: -45, flips: 3 },
  { src: coinFlat, from: [42, -18], size: 0.4, stack: 2, fly: 0.22, land: 0.63, over: 24, turn: -70, flips: 3 },
  { src: coinBack, from: [50, -31], size: 0.48, stack: 2, fly: 0.25, land: 0.67, over: 14, turn: 65, flips: 2 },
  { src: coinTilt, from: [58, -12], size: 0.5, stack: 2, fly: 0.24, land: 0.67, over: 10, turn: 40, flips: 2, spare: true },
  { src: coinFace, from: [64, -52], size: 0.66, stack: 2, fly: 0.28, land: 0.72, over: 12, turn: -30, flips: 2 },
  { src: coinBack, from: [72, -20], size: 0.72, stack: 3, fly: 0.28, land: 0.74, over: 14, turn: -55, flips: 2 },
  { src: coinFace, from: [67, 16], size: 0.6, stack: 1, fly: 0.26, land: 0.66, over: 0, turn: 50, flips: 2, spare: true },
  { src: coinTilt, from: [84, 9], size: 0.85, stack: 0, fly: 0.3, land: 0.76, over: 0, turn: 30, flips: 2 },
  { src: coinFace, from: [91, -48], size: 1.2, stack: 3, fly: 0.32, land: 0.8, over: 12, turn: 24, flips: 1 },
];

/** A coin shows no more than this much of a turn, so it never thins to a line or shows a mirrored rupee. */
const EDGE = 78;

/** 0 before `a`, 1 after `b`, and even in between. */
export const ramp = (value: number, a: number, b: number) => Math.min(1, Math.max(0, (value - a) / (b - a)));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

interface Moves {
  /** How far the reader has scrolled through the opening, 0 to 1. */
  progress: MotionValue<number>;
  /** How far the money has flown out of the wallet, 0 to 1. It happens once, on its own. */
  spill: MotionValue<number>;
}

function Coin({ progress, spill, index }: Moves & { index: number }) {
  const coin = COINS[index];
  const { top: [toX, toY], wide } = STACKS[coin.stack];
  const flight = (p: number) => ramp(p, coin.fly, coin.land);
  // The nearest coin left first. Thrown hard, then slowing: nothing pulls it back.
  const wait = (COINS.length - 1 - index) * 0.055;
  const thrown = (out: number) => ramp(out, wait, wait + 0.55);
  const away = (out: number) => 1 - (1 - thrown(out)) ** 3;
  // Both moves are one sum, so scrolling while the coins are still coming out never makes one jump.
  const x = useTransform([progress, spill], ([p, out]: number[]) => {
    return `${mix(WALLET[0], mix(coin.from[0], toX, smooth(flight(p))), away(out))}%`;
  });
  const y = useTransform([progress, spill], ([p, out]: number[]) => {
    const t = flight(p);
    // Before it sets off, a nearer coin drifts faster than a far one.
    const loose = coin.from[1] - coin.size * 12 * Math.min(p, coin.fly);
    // One that goes over his hands drops in at the end. A low one stays under them, and slides across.
    const now = mix(loose, toY, coin.over ? t * t : t) - coin.over * Math.sin(Math.PI * t);
    const toss = Math.max(0, coin.from[1] + 20) * 0.8 * Math.sin(Math.PI * away(out));
    return `${mix(WALLET[1], now, away(out)) - toss}%`;
  });
  const scale = useTransform([progress, spill], ([p, out]: number[]) => (
    mix(0.12, mix(coin.size, wide, smooth(flight(p))), away(out))
  ));
  const rotate = useTransform([progress, spill], ([p, out]: number[]) => (
    coin.turn * (1 + Math.min(p, coin.fly)) * (1 - smooth(flight(p))) - 140 * (1 - away(out))
  ));
  // It tips back to lie as the top of a stack does only near the end.
  const rotateX = useTransform(progress, (p) => 40 * smooth(ramp(flight(p), 0.4, 1)));
  const turned = (p: number) => coin.flips * EDGE * 2 * (1 - flight(p)) ** 1.6;
  const rotateY = useTransform(progress, (p) => ((turned(p) + EDGE) % (EDGE * 2)) - EDGE);
  // The last time it is edge on, the loose coin's picture gives way to the face that lies on top of a stack.
  const loose = useTransform(progress, (p) => (turned(p) >= EDGE ? 1 : 0));
  const landed = useTransform(loose, (shown) => 1 - shown);
  // Unseen in the wallet. Landed, it gives way to the coin already in the picture, in the same place.
  const opacity = useTransform([progress, spill], ([p, out]: number[]) => (
    Math.min(ramp(thrown(out), 0, 0.05), 1 - ramp(p, coin.land + 0.02, coin.land + 0.09))
  ));
  return (
    <motion.div className="hero-coin" data-spare={coin.spare} style={{ x, y, opacity }}>
      <motion.div className="hero-coin-body" style={{ transformPerspective: 700, scale, rotate, rotateX, rotateY }}>
        {/* Only the loose picture drifts (hero-story.css), so the coin still meets its stack exactly. */}
        <motion.div className="hero-coin-loose" style={{ opacity: loose }}>
          <Image src={coin.src} alt="" width={256} height={256} loading="eager" />
        </motion.div>
        <motion.div style={{ opacity: landed }}>
          <Image src={coinFace} alt="" width={256} height={256} loading="eager" />
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

const MAN_SIZES = "(max-width: 499px) 56vw, (max-width: 899px) 330px, 380px";

/** Whose money it is. The worried picture never fades, so he can't be seen through while his face changes. */
function Man({ progress }: { progress: MotionValue<number> }) {
  const relief = useTransform(progress, (p) => ramp(p, 0.42, 0.56));
  return (
    <div className="hero-man">
      <Image src={manWorried} alt="" sizes={MAN_SIZES} preload fetchPriority="high" />
      <motion.div style={{ opacity: relief }}>
        <Image src={manRelieved} alt="" sizes={MAN_SIZES} loading="eager" />
      </motion.div>
    </div>
  );
}

/** Half a top coin, and the space between the pile and the platform in front of it, in percentages of the pile. */
const SUNK = 28;

/**
 * One stack, pushed up from behind the platform, with a small dip each time a coin lands on it. It starts just
 * out of sight: the platform on a wide screen, or the panel of words on a phone, lies in front of it.
 */
function Stack({ progress, index }: { progress: MotionValue<number>; index: number }) {
  const { top, slice } = STACKS[index];
  const start = 0.26 + index * 0.03;
  const y = useTransform(progress, (p) => {
    const down = (100 - top[1] + SUNK) * (1 - ramp(p, start, start + 0.3)) ** 2;
    const thud = COINS.filter((coin) => coin.stack === index)
      .reduce((sum, coin) => sum + Math.sin(Math.PI * ramp(p, coin.land, coin.land + 0.05)), 0);
    return `${down + thud * 1.2}%`;
  });
  return (
    <div className="hero-stack" style={{ clipPath: slice }}>
      <motion.div style={{ y }}>
        <Image src={stacks} alt="" sizes="(max-width: 499px) 100vw, (max-width: 899px) 620px, 720px" loading="eager" />
      </motion.div>
    </div>
  );
}

/**
 * What the loose money went on. Each rides below the stream, `at` across the pile by as much of its own width,
 * so it never runs off the side.
 */
const TAGS = [
  { key: "storyTea", at: [66, 46] },
  { key: "storyAuto", at: [100, 42] },
  { key: "storyRecharge", at: [77, 67] },
  { key: "storySnack", at: [97, 87] },
] as const;

/** On a layer as big as the pile, like a coin. It comes in behind the coins. */
function Tag({ progress, spill, index, children }: Moves & { index: number; children: string }) {
  const { at } = TAGS[index];
  const arrived = (out: number) => 1 - (1 - ramp(out, 0.5 + index * 0.08, 0.76 + index * 0.08)) ** 3;
  const x = useTransform(spill, (out) => `${-14 * (1 - arrived(out))}%`);
  const y = useTransform(progress, (p) => `${-30 * p}%`);
  const opacity = useTransform([progress, spill], ([p, out]: number[]) => arrived(out) * (1 - ramp(p, 0.16, 0.3)));
  return (
    <motion.div className="hero-coin" style={{ x, y, opacity }}>
      <span className="hero-tag" style={{ left: `${at[0]}%`, top: `${at[1]}%`, transform: `translate(-${at[0]}%, -50%)` }}>{children}</span>
    </motion.div>
  );
}

/** The man, the stacks, the coins that leave his wallet and end up in them, and what the coins were spent on. */
export function HeroPile({ progress, spill, t }: Moves & { t: AppView["t"] }) {
  return (
    <div className="hero-pile">
      <Man progress={progress} />
      {STACKS.map((_, index) => <Stack key={index} progress={progress} index={index} />)}
      {COINS.map((_, index) => <Coin key={index} progress={progress} spill={spill} index={index} />)}
      {TAGS.map((tag, index) => <Tag key={tag.key} progress={progress} spill={spill} index={index}>{t(tag.key)}</Tag>)}
    </div>
  );
}

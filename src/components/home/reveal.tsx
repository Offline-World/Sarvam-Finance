"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import "./reveal.css";

/** Once for each time the site is loaded: coming back from another page shows the home page at once. */
let shown = false;
let lift = () => {};
/** Settles when the sign starts to leave the page, or at once if there is none. */
export const signLifts = new Promise<void>((resolve) => {
  lift = resolve;
});
/** A tap ends it on `click`, not on the first touch, so the tap can't also press what is underneath. */
const SKIP = ["click", "keydown", "wheel", "touchmove"] as const;

/** What each flap shows in turn: the three letters before its own on the reel, then its own. */
const REELS = [..."PENNYFLOW"].map((letter) => {
  const at = letter.charCodeAt(0) - 65;
  return [3, 2, 1, 0].map((back) => String.fromCharCode(65 + ((at - back + 26) % 26)));
});

/** One half of a letter. `flip` is which turn of its flap moves it. */
function Half({ side, letter, flip }: { side: "top" | "low"; letter: string; flip?: number }) {
  return (
    <span className={`reveal-${side}`} data-turns={flip === undefined ? undefined : true} style={{ "--flip": flip } as CSSProperties}>
      <b>{letter}</b>
    </span>
  );
}

/**
 * The opening: the name turns up on a split-flap sign, then the sign lifts off the page. CSS alone ends it,
 * so it can never stay over the page, and any tap, key or scroll ends it early.
 */
export function Reveal() {
  const [done, setDone] = useState(shown);
  const [skipped, setSkipped] = useState(false);
  const sign = useRef<HTMLDivElement>(null);

  useEffect(() => {
    shown = true;
    // It may be absent, or already on its way before this code arrived.
    const style = sign.current && getComputedStyle(sign.current);
    if (!style || style.display === "none" || style.visibility === "hidden" || style.transform !== "none") lift();
    const skip = () => {
      if (!sign.current) return;
      const { visibility, transform } = getComputedStyle(sign.current);
      // On a slow phone the sign can have gone before this code arrived. A new way out would bring it back.
      if (visibility === "hidden") setDone(true);
      // Once it is lifting it is already on its way.
      else if (transform === "none") setSkipped(true);
    };
    for (const name of SKIP) addEventListener(name, skip, { once: true, passive: true });
    return () => {
      for (const name of SKIP) removeEventListener(name, skip);
    };
  }, []);

  if (done) return null;
  return (
    <div
      ref={sign}
      className="reveal"
      aria-hidden="true"
      data-skipped={skipped || undefined}
      // A way out starts after its delay, so this is the moment the sign begins to leave.
      onAnimationStart={(event) => event.target === event.currentTarget && lift()}
      // The sign's own two ways out. The flaps inside it end their animations too.
      onAnimationEnd={(event) => event.target === event.currentTarget && setDone(true)}
    >
      <p>
        {REELS.map((reel, index) => (
          <span key={index} className="reveal-flap" style={{ "--place": index } as CSSProperties}>
            {/* The upper halves lie with the first on top, and fall away one at a time. */}
            {[...reel].reverse().map((letter, turn) => (
              <Half key={`top-${turn}`} side="top" letter={letter} flip={turn === 0 ? undefined : reel.length - 1 - turn} />
            ))}
            {/* The lower halves come down over one another, so the last lies on top. */}
            {reel.map((letter, turn) => (
              <Half key={`low-${turn}`} side="low" letter={letter} flip={turn === 0 ? undefined : turn - 1} />
            ))}
          </span>
        ))}
      </p>
    </div>
  );
}

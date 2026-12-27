"use client";

import { animate, motion, useMotionValue, useScroll, useSpring, useTransform } from "motion/react";
import { useEffect, useRef } from "react";
import type { AppView } from "../app/use-app";
import { HeroPile, ramp } from "./hero-pile";
import { signLifts } from "./reveal";
import "./hero-story.css";

/**
 * The opening, in two beats: a man's money leaves his wallet, then the same money is stacked beside him.
 * Scrolling moves between them. With less motion, CSS shows both beats, him relieved and the stacks, still.
 *
 * Everything follows the spring, not the scroll value itself. Given the scroll value and plain ranges, Motion
 * hands opacity to the browser's scroll timeline, which runs it back to where it began after the last step.
 */
export function HeroStory({ t }: { t: AppView["t"] }) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  // A little weight, and no overshoot, so the jumps of a mouse wheel don't show.
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, restDelta: 0.0005, skipInitialAnimation: true });
  const spill = useMotionValue(0);
  useEffect(() => {
    let left = false;
    let run: ReturnType<typeof animate> | undefined;
    void signLifts.then(() => {
      // The wait lets the sign clear the wallet, so the first coin is seen to leave it.
      if (!left) run = animate(spill, 1, { delay: 0.25, duration: 1.2, ease: "linear" });
    });
    return () => {
      left = true;
      run?.stop();
    };
  }, [spill]);
  // The first beat has gone before the second starts to show, so the two are never printed over each other.
  const firstOpacity = useTransform(progress, (p) => 1 - ramp(p, 0.26, 0.4));
  const firstY = useTransform(progress, (p) => -16 * ramp(p, 0.26, 0.4));
  const secondOpacity = useTransform(progress, (p) => ramp(p, 0.43, 0.57));
  const secondY = useTransform(progress, (p) => 16 * (1 - ramp(p, 0.43, 0.57)));

  return (
    <section ref={ref} className="hero">
      <div className="hero-view">
        <div className="hero-words">
          <div className="hero-beats">
            <motion.div className="hero-beat" style={{ opacity: firstOpacity, y: firstY }}>
              <h1>{t("storyOneTitle")}</h1>
              <p>{t("storyOneText")}</p>
            </motion.div>
            <motion.div className="hero-beat" style={{ opacity: secondOpacity, y: secondY }}>
              <h2>{t("storyThreeTitle")}</h2>
              <p>{t("storyThreeText")}</p>
            </motion.div>
          </div>
          <a className="station-button" href="#station">{t("storySkip")}</a>
        </div>
        <div className="hero-scene" aria-hidden="true">
          <HeroPile progress={progress} spill={spill} t={t} />
        </div>
      </div>
    </section>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { whenNearAndIdle } from "../station/when-near";

/**
 * A 3D scene that exists only while its box is within a screen of being seen, so the page never holds many WebGL canvases.
 * The first one also waits until the box is close and the browser is idle, so it doesn't slow the page's arrival.
 * Without WebGL it reports `failed`, and the words around it carry the meaning alone.
 */
export function useAsset<T extends { dispose(): void }>(
  create: (canvas: HTMLCanvasElement, still: boolean) => Promise<T>,
  ready: (asset: T) => void,
) {
  const box = useRef<HTMLDivElement>(null);
  const asset = useRef<T | null>(null);
  const latest = useRef({ create, ready });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    latest.current = { create, ready };
  });

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    // Raised whenever a scene is thrown away, so one still loading knows it is no longer wanted.
    let turn = 0;
    let canvas: HTMLCanvasElement | null = null;
    const drop = () => {
      turn++;
      asset.current?.dispose();
      asset.current = null;
      canvas?.remove();
      canvas = null;
    };
    const make = async () => {
      const mine = ++turn;
      canvas = element.appendChild(document.createElement("canvas"));
      try {
        const made = await latest.current.create(canvas, matchMedia("(prefers-reduced-motion: reduce)").matches);
        if (mine !== turn) return made.dispose();
        asset.current = made;
        latest.current.ready(made);
      } catch (error) {
        console.warn("A 3D scene could not be drawn", error);
        // One already thrown away says nothing about the one that took its place.
        if (mine !== turn) return;
        drop();
        setFailed(true);
      }
    };
    const near = new IntersectionObserver(
      (entries) => {
        // A busy browser hands over "left" and "came back" together. Only the last says where the box is now.
        if (!entries[entries.length - 1].isIntersecting) drop();
        else if (!canvas) make();
      },
      { rootMargin: "100% 0px" },
    );
    const cancel = whenNearAndIdle(element, () => near.observe(element));
    return () => {
      cancel();
      near.disconnect();
      drop();
    };
  }, []);

  return { box, asset, failed };
}

/**
 * Runs `start` once, when the element is close to the screen and the page has loaded and has a moment to spare.
 * For heavy drawings, so they don't hold up the first screen. Returns a way to call it off.
 */
export function whenNearAndIdle(element: Element, start: () => void): () => void {
  let off = false;
  const run = () => {
    if (!off) start();
  };
  // Safari has no requestIdleCallback.
  const idle = () => {
    if (typeof window.requestIdleCallback === "function") requestIdleCallback(run, { timeout: 2_000 });
    else setTimeout(run, 200);
  };
  const near = new IntersectionObserver(
    (entries) => {
      if (!entries[entries.length - 1].isIntersecting) return;
      near.disconnect();
      if (document.readyState === "complete") idle();
      else addEventListener("load", idle, { once: true });
    },
    { rootMargin: "25% 0px" },
  );
  near.observe(element);
  return () => {
    off = true;
    near.disconnect();
    removeEventListener("load", idle);
  };
}

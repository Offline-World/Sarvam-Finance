/**
 * The coin waves a green flag when something is safe and holds up a red one when it isn't.
 * The words beside it always say the same, so screen readers skip it. It stays still for people who ask for less motion.
 */
export function CoinFlag({ safe, size = 140, className = "" }: { safe: boolean; size?: number; className?: string }) {
  const file = `/coins/${safe ? "green" : "red"}-flag`;
  // Phones and narrow windows show it at about 100 pixels wherever it is, so they get the small file.
  const sizes = `(min-width: 1000px) ${size}px, 100px`;
  return (
    <picture className={`coin-flag ${className}`}>
      <source
        media="(prefers-reduced-motion: reduce)"
        srcSet={`${file}-still.webp 320w, ${file}-still-2x.webp 640w`}
        sizes={sizes}
      />
      {/* A small moving picture, which the image optimiser would turn into a still one. */}
      <img
        src={`${file}.webp`}
        srcSet={`${file}.webp 320w, ${file}-2x.webp 640w`}
        sizes={sizes}
        width={size}
        height={size}
        alt=""
        loading="lazy"
        decoding="async"
      />
    </picture>
  );
}

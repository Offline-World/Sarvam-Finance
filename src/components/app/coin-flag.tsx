/**
 * The coin waves a green flag when something is safe and holds up a red one when it isn't.
 * The words beside it always say the same, so screen readers skip it. It stays still for people who ask for less motion.
 */
export function CoinFlag({ safe, size = 140, className = "" }: { safe: boolean; size?: number; className?: string }) {
  const file = `/coins/${safe ? "green" : "red"}-flag`;
  return (
    <picture className={`coin-flag ${className}`}>
      <source media="(prefers-reduced-motion: reduce)" srcSet={`${file}-still.webp`} />
      {/* A small moving picture, which the image optimiser would turn into a still one. */}
      <img src={`${file}.webp`} width={size} height={size} alt="" loading="lazy" decoding="async" />
    </picture>
  );
}

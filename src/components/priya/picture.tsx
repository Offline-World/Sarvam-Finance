/**
 * Each picture's shape at its small size. Every one also comes at twice that size, for large and sharp screens.
 * None has anything behind her, so she can stand on any page.
 */
export const PRIYA = {
  hello: { width: 346, height: 800 },
  invite: { width: 379, height: 800 },
  safe: { width: 301, height: 800 },
  "not-safe": { width: 283, height: 800 },
  listen: { width: 278, height: 400 },
  think: { width: 357, height: 330 },
  face: { width: 160, height: 160 },
} as const;
export type PriyaName = keyof typeof PRIYA;

export const priyaSrcSet = (name: PriyaName) =>
  `/priya/${name}.webp ${PRIYA[name].width}w, /priya/${name}-2x.webp ${PRIYA[name].width * 2}w`;

/** Priya. `sizes` is how wide she is drawn, so the browser never stretches a small picture. The words beside her say everything. */
export function PriyaPicture({ name, sizes, first, lazy }: { name: PriyaName; sizes: string; first?: boolean; lazy?: boolean }) {
  return (
    <picture className="priya-picture">
      <img
        src={`/priya/${name}.webp`}
        srcSet={priyaSrcSet(name)}
        sizes={sizes}
        {...PRIYA[name]}
        alt=""
        loading={lazy ? "lazy" : "eager"}
        fetchPriority={first ? "high" : undefined}
      />
    </picture>
  );
}

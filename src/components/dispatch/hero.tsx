import Image from "next/image";
import type { ReactNode } from "react";

/** The words, and Lakshmi in front of her shop where there is room for her. */
export function PayHero({ children }: { children: ReactNode }) {
  return (
    <section className="pay-hero">
      <div className="pay-hero-words">{children}</div>
      {/* Lazy, because phones hide it and should not download it. */}
      <div className="pay-hero-picture">
        <Image src="/dispatch/street.webp" width={1000} height={582} alt="" loading="lazy" unoptimized />
        <Image src="/dispatch/lakshmi.webp" width={334} height={600} alt="" loading="lazy" unoptimized />
      </div>
    </section>
  );
}

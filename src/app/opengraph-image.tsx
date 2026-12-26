import { ImageResponse } from "next/og";

export const alt = "Sarvam Finance: can I buy this?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#0E1014";
const LIME = "#C6FF1A";

/** The preview shown when a link is shared: the logo's balance line, drawn as the page's graph. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#FAF8EF", color: INK }}>
      <svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" style={{ position: "absolute", top: 0, left: 0 }}>
        <path d="M0 470C170 470 190 548 360 548S640 410 1200 250V630H0Z" fill={LIME} />
        <path d="M0 585H1200" stroke={INK} strokeWidth="4" strokeDasharray="4 12" />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", padding: "64px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 40 }}>
          <svg width="64" height="64" viewBox="0 0 32 32" fill="none" stroke={INK} strokeLinecap="round" style={{ marginRight: 20 }}>
            <rect width="32" height="32" rx="9" fill={LIME} stroke="none" />
            <path d="M6 23.500h20.100" strokeWidth="2.250" strokeDasharray="0.1 4.900" />
            <path d="M6 8.500c4.500 0 4.500 9.500 9 9.500s5-10 11-10.500" strokeWidth="3.500" />
          </svg>
          Sarvam Finance
        </div>
        <div style={{ marginTop: 44, fontSize: 132, lineHeight: 1, letterSpacing: -5 }}>Can I buy this?</div>
        <div style={{ marginTop: 28, maxWidth: 620, fontSize: 36, lineHeight: 1.3 }}>See what it does to your savings and goals, before you pay.</div>
      </div>
    </div>,
    size,
  );
}

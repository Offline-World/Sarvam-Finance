import { ImageResponse } from "next/og";

export const alt = "PennyFlow: can I buy this?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const INK = "#111111";
const YELLOW = "#FFC80A";

/** The preview shown when a link is shared: a balance line, drawn as the page's graph. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", background: "#EEECE6", color: INK }}>
      <svg width="1200" height="630" viewBox="0 0 1200 630" fill="none" style={{ position: "absolute", top: 0, left: 0 }}>
        <path d="M0 470C170 470 190 548 360 548S640 410 1200 250V630H0Z" fill={YELLOW} />
        <path d="M0 585H1200" stroke={INK} strokeWidth="4" strokeDasharray="4 12" />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", padding: "64px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", fontSize: 40 }}>
          <svg width="64" height="64" viewBox="0 0 100 100" style={{ marginRight: 20 }}>
            <defs>
              <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#f7d774" />
                <stop offset=".5" stopColor="#d9a62e" />
                <stop offset="1" stopColor="#9a6a10" />
              </linearGradient>
              <linearGradient id="face" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#fff" />
                <stop offset=".5" stopColor="#eef0f1" />
                <stop offset="1" stopColor="#c3c8cb" />
              </linearGradient>
            </defs>
            <circle cx="50" cy="50" r="48.500" fill="url(#ring)" stroke="#5d3d06" strokeWidth="3" />
            <circle cx="50" cy="50" r="36" fill="url(#face)" stroke="#5d3d06" strokeWidth="2" />
            <path
              transform="matrix(.0772 0 0 -.0772 27.700 76)"
              d="M518 565H363Q388 537 400 504H518V395H410Q399 324 353.5 280Q308 236 230 223L421 0H237L60 219V334H147Q240 334 260 395H60V504H254Q224 565 144 565H60V674H518Z"
              fill="#2c3136"
            />
          </svg>
          PennyFlow
        </div>
        <div style={{ marginTop: 44, fontSize: 132, lineHeight: 1, letterSpacing: -5 }}>Can I buy this?</div>
        <div style={{ marginTop: 28, maxWidth: 620, fontSize: 36, lineHeight: 1.3 }}>See what it does to your savings and goals, before you pay.</div>
      </div>
    </div>,
    size,
  );
}

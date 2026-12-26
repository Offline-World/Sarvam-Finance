import { ImageResponse } from "next/og";

export const alt = "Sarvam Finance: can I buy this?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The preview shown when a link is shared. */
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        padding: 80,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#0B0D12",
        color: "#FFFFFF",
      }}
    >
      <div style={{ fontSize: 40 }}>Sarvam Finance</div>
      <div style={{ fontSize: 150, lineHeight: 1, color: "#FFCC00" }}>Can I buy this?</div>
      <div style={{ fontSize: 40 }}>See what it does to your savings and goals, before you pay.</div>
    </div>,
    size,
  );
}

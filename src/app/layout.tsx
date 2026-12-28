import type { Metadata, Viewport } from "next";
import { fontVariables } from "./fonts";
import "./globals.css";

const description = "See what comes in, what goes out, and how much you can safely save every month. Just ask aloud, in your own language.";

export const metadata: Metadata = {
  metadataBase: new URL("https://sarvam-finance.vercel.app"),
  title: { default: "PennyFlow: see where your money goes and save more", template: "%s | PennyFlow" },
  description,
  openGraph: { title: "See where your money goes, and save more of it", description, siteName: "PennyFlow", locale: "en_IN", type: "website" },
  twitter: { card: "summary_large_image" },
};

// The on-screen keyboard shrinks the page, so the question box stays above it.
export const viewport: Viewport = { interactiveWidget: "resizes-content" };

/** The server draws the sample. Someone with saved numbers waits for theirs, and never sees the sample as if it were theirs. */
const hideSample = `try{if(Object.keys(localStorage).some(k=>k.startsWith("sarvam-finance")))document.documentElement.dataset.returning=""}catch{}`;

/** Before the first paint of Ask, so Priya isn't shown and then taken away to make her entrance. See use-intro.ts. */
const meetPriya = `try{if(location.pathname==="/ask"&&!sessionStorage.getItem("pennyflow-greeted"))document.documentElement.dataset.meetPriya=""}catch{}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: hideSample + ";" + meetPriya }} />
        {children}
      </body>
    </html>
  );
}

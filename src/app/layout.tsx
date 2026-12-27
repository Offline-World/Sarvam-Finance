import type { Metadata, Viewport } from "next";
import { DEFAULT_THEME, THEME_MENU, themeScript } from "@/components/app/theme-names";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The script below may change the theme before React starts, so the two can differ here.
    <html lang="en" data-theme={DEFAULT_THEME} className={fontVariables} suppressHydrationWarning>
      <body>
        {THEME_MENU && <script dangerouslySetInnerHTML={{ __html: themeScript }} />}
        {children}
      </body>
    </html>
  );
}

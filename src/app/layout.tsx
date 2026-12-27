import type { Metadata, Viewport } from "next";
import { DEFAULT_THEME, THEME_MENU, themeScript } from "@/components/app/theme-names";
import { fontVariables } from "./fonts";
import "./globals.css";

const description = "See what a purchase or an emergency does to your savings and goals, before you pay.";

export const metadata: Metadata = {
  metadataBase: new URL("https://sarvam-finance.vercel.app"),
  title: { default: "PennyFlow: can I buy this?", template: "%s | PennyFlow" },
  description,
  openGraph: { title: "Can I buy this?", description, siteName: "PennyFlow", locale: "en_IN", type: "website" },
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

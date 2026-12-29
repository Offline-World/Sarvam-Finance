import type { Metadata } from "next";
import { Brand } from "@/components/app/brand";
import Link from "next/link";

export const metadata: Metadata = { title: "Terms", description: "What PennyFlow is, and what it isn’t." };

export default function TermsPage() {
  return (
    <>
      <header className="top">
        <Brand />
        <Link href="/today">Back to the app</Link>
      </header>
      <main className="article">
        <h1>Terms</h1>
        <h2>What this is</h2>
        <p>
          PennyFlow works out what your own numbers add up to. It is a hackathon project, not a bank, a lender or a
          financial adviser, and nothing here is financial advice.
        </p>
        <h2>Answers are estimates</h2>
        <p>
          “Safe” means your balance stays at or above the minimum you chose, if your pay, bills and spending go as entered. Real
          life can differ. Check important decisions yourself before you pay or borrow.
        </p>
        <h2>Your part</h2>
        <p>Answers are only as good as the numbers you enter. Keep them up to date.</p>
        <h2>No payments</h2>
        <p>PennyFlow never moves money. “I paid this” only updates the numbers in this browser.</p>
      </main>
    </>
  );
}

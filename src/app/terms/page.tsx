import type { Metadata } from "next";
import { LegalPage } from "@/components/pages/legal";

export const metadata: Metadata = { title: "Terms", description: "What PennyFlow is, and what it isn’t." };

export default function TermsPage() {
  return <LegalPage page="terms" />;
}

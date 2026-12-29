import type { Metadata } from "next";
import { LegalPage } from "@/components/pages/legal";

export const metadata: Metadata = { title: "Privacy", description: "What PennyFlow keeps, and where." };

export default function PrivacyPage() {
  return <LegalPage page="privacy" />;
}

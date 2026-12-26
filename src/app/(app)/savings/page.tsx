import type { Metadata } from "next";
import { SavingsPage } from "@/components/pages/savings";

export const metadata: Metadata = {
  title: "Savings",
  description: "See what you could give up, and how much sooner your goals would arrive.",
};

export default function Page() {
  return <SavingsPage />;
}

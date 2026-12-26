import type { Metadata } from "next";
import { AskPage } from "@/components/pages/ask";

export const metadata: Metadata = {
  title: "Ask",
  description: "Ask what a purchase or an emergency does to your money and your goals.",
};

export default function Page() {
  return <AskPage />;
}

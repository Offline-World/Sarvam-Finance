import type { Metadata } from "next";
import { PapersPage } from "@/components/pages/papers";

export const metadata: Metadata = {
  title: "Papers",
  description: "Add a payslip or tax return, check its numbers and ask about it.",
};

export default function Page() {
  return <PapersPage />;
}

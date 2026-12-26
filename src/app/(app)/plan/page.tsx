import type { Metadata } from "next";
import { PlanPage } from "@/components/pages/plan";

export const metadata: Metadata = {
  title: "Plan",
  description: "Your balance, minimum, goals, pay and bills in one place.",
};

export default function Page() {
  return <PlanPage />;
}

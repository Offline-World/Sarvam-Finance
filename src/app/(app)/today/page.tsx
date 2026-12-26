import type { Metadata } from "next";
import { TodayPage } from "@/components/pages/today";

export const metadata: Metadata = {
  title: "Today",
  description: "See what you can spend today, this month’s earnings and expenses, and when your goals arrive.",
};

export default function Page() {
  return <TodayPage />;
}

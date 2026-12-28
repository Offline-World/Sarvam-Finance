import type { Metadata } from "next";
import { DispatchPage } from "@/components/pages/dispatch";

export const metadata: Metadata = {
  title: "Pay everyone",
  description: "See whether the shop can pay everyone, and which paper is holding up an order.",
};

export default function Page() {
  return <DispatchPage />;
}

import type { Metadata } from "next";
import { StatusPage } from "@/components/status/status-page";

/** Private, and not linked from anywhere. src/proxy.ts answers 404 instead unless STATUS_KEY is set. */
export const metadata: Metadata = { title: "Status", description: "For the owner of this site.", robots: { index: false, follow: false } };

export default function Page() {
  return <StatusPage />;
}

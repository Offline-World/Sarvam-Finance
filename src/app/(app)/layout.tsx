import type { ReactNode } from "react";
import { Shell } from "@/components/app/shell";

/** The server draws the sample. Someone with saved numbers waits for theirs, and never sees the sample as if it were theirs. */
const hideSample = `try{if(Object.keys(localStorage).some(k=>k.startsWith("sarvam-finance")))document.documentElement.dataset.returning=""}catch{}`;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: hideSample }} />
      <Shell>{children}</Shell>
    </>
  );
}

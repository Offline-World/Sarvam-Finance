import { useEffect } from "react";
import { inOwnScript, type Language } from "@/i18n";

const NAME = "PennyFlow";

/** The browser tab in the person's language. The server writes it in English, and Next.js writes it again on every page change, so it is put back. */
export function useTitle(title: string, language: Language, first: "page" | "name" = "page") {
  useEffect(() => {
    const name = inOwnScript(NAME, language);
    const full = first === "page" ? `${title} | ${name}` : `${name}: ${title}`;
    const put = () => {
      if (document.title !== full) document.title = full;
    };
    put();
    const watcher = new MutationObserver(put);
    watcher.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watcher.disconnect();
  }, [title, language, first]);
}

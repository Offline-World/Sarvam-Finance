import type { Language } from "../i18n/languages";
import type { ISODate } from "../lib/money/dates";
import type { ToolName } from "./tools";

/** What POST /api/agent/turn streams back. The browser and the route share this list. */
export type TurnEvent =
  | { type: "status"; stage: "understanding" | "calculating" }
  | {
      type: "card" | "confirm";
      tool: ToolName;
      inputs: Record<string, unknown>;
      facts: object;
      /** The inputs of every option, when the same tool ran for more than one. */
      compared?: Record<string, unknown>[];
      sample: boolean;
      referenceDate: ISODate;
    }
  | {
      type: "text";
      text: string;
      language: Language;
      sample: boolean;
      beta: boolean;
      /** Signed copy of the text. POST /api/agent/speak reads only these aloud. */
      speech?: string;
      /** A payslip figure that wasn't found. */
      notFound?: { field?: string };
    }
  | { type: "clarify"; text: string }
  | { type: "error"; code: "model_unavailable" | "calculation_failed" | "budget_reached"; canRetry: boolean }
  | { type: "done" };

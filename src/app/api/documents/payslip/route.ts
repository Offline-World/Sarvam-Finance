import { BudgetError, liveEnabled } from "@/agent/live";
import { ReadError, readPayslip, type ReadFailure } from "@/documents/read-payslip";
import { MAX_FILE_BYTES } from "@/documents/upload";

/** Sarvam reads a page in the background, so this waits for it. */
export const maxDuration = 120;

const STATUS: Partial<Record<ReadFailure, number>> = { too_large: 413, failed: 502, unavailable: 503 };
const refuse = (code: ReadFailure) => Response.json({ code }, { status: STATUS[code] ?? 422 });

/** Form data in: `file`, one payslip. Out: PayslipReading, or `{ code }` with an error status. The file isn't kept. */
export async function POST(request: Request) {
  if (!liveEnabled()) return refuse("unavailable");
  if (Number(request.headers.get("content-length")) > MAX_FILE_BYTES + 10_000) return refuse("too_large");
  const file = (await request.formData().catch(() => null))?.get("file");
  if (!(file instanceof File)) return refuse("unreadable");
  if (file.size > MAX_FILE_BYTES) return refuse("too_large");
  try {
    return Response.json(await readPayslip(new Uint8Array(await file.arrayBuffer()), file.type, request.signal));
  } catch (error) {
    if (error instanceof ReadError) return refuse(error.code);
    if (error instanceof BudgetError) {
      console.warn("Reading stopped by the spending limit", { reason: error.message });
      return refuse("unavailable");
    }
    console.error("A payslip couldn't be read", error);
    return refuse("failed");
  }
}

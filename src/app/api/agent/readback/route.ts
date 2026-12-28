import { liveEnabled } from "@/agent/live";
import { sentence } from "@/components/priya/readback";
import { spokenRequest } from "@/components/priya/spoken-request";
import { loadText } from "@/i18n";
import { signAnswer } from "@/voice/answers";

const MAX_BODY = 2_000;

/** Numbers in, `{ speech }` out: Priya's sentence, signed so that /api/agent/speak will read it. */
export async function POST(request: Request) {
  if (!liveEnabled()) return Response.json({ code: "unavailable" }, { status: 503 });
  const text = await request.text();
  const read = text.length > MAX_BODY ? null : spokenRequest.safeParse(parse(text));
  if (!read?.success) return Response.json({ code: "general" }, { status: 400 });
  await loadText(read.data.language);
  return Response.json({ speech: signAnswer({ answer: sentence(read.data), language: read.data.language }) });
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

import { after } from "next/server";
import { z } from "zod";
import { SHOWN_ROLES } from "@/lib/money/roles";
import { PAGES, type Pulse } from "@/status/shared";
import { savePulse } from "@/status/store";

/** "Someone has this page open." Anonymous: it reads no address, browser name or referrer, and saves none. */

const MAX_BODY_BYTES = 200;
const pulse = z.strictObject({
  id: z.string().regex(/^[0-9a-f]{32}$/),
  page: z.enum(PAGES),
  role: z.enum(SHOWN_ROLES),
  view: z.boolean(),
}) satisfies z.ZodType<Pulse>;

const refuse = (status: number) => new Response(null, { status });

/** Browsers send Origin with every POST, and a page can't change it. */
function sameOrigin({ headers }: Request): boolean {
  const origin = headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === headers.get("host");
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return refuse(403);
  // The page already sends nothing when a browser asks not to be tracked. This is for a page that is out of date.
  if (request.headers.get("dnt") === "1" || request.headers.get("sec-gpc") === "1") return refuse(204);
  const length = request.headers.get("content-length");
  // A body without a stated length could be any size.
  if (length === null) return refuse(411);
  if (!(Number(length) <= MAX_BODY_BYTES)) return refuse(413);
  const parsed = pulse.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400);
  after(() => savePulse(parsed.data).catch((error) => console.warn("A visit couldn't be counted", error)));
  return refuse(204);
}

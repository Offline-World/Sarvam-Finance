import { NextResponse, type NextRequest } from "next/server";
import { statusKey } from "./status/access";

export const config = { matcher: "/status" };

/**
 * Without a key, the private status page doesn't exist. This has to happen before the page: by the time
 * a page can call notFound(), Next.js has already begun a 200 response.
 */
export function proxy(request: NextRequest) {
  if (!statusKey()) return NextResponse.rewrite(new URL("/no-such-page", request.url));
  return NextResponse.next({ headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}

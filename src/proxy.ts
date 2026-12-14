import { NextResponse, type NextRequest } from "next/server";
import { LAST_CREW_COOKIE, PATH_HEADER } from "@/lib/utils";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Remembers the last crew opened, for the "/" redirect. Pages can't set cookies while
 * rendering, so this runs here. The value is only a hint: "/" re-checks membership
 * before using it. Authorization happens in every page and server action, not here.
 */
export function proxy(request: NextRequest) {
  const crewId = request.nextUrl.pathname.split("/")[2];
  // Lets requireUser() send signed-out visitors back here after sign-in.
  const headers = new Headers(request.headers);
  headers.set(PATH_HEADER, request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  if (crewId && UUID_RE.test(crewId) && request.cookies.get(LAST_CREW_COOKIE)?.value !== crewId) {
    response.cookies.set(LAST_CREW_COOKIE, crewId, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return response;
}

export const config = {
  matcher: ["/c/:crewId", "/c/:crewId/:path*"],
};

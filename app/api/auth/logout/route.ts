import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { logAuthError, SESSION_COOKIE } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let logoutFailed = false;
  if (token) {
    try {
      const tokenHash = createHash("sha256").update(token).digest("hex");
      await getMySqlPool().execute(
        "DELETE FROM auth_sessions WHERE token_hash = ?",
        [tokenHash]
      );
    } catch (error) {
      logoutFailed = true;
      logAuthError("logout", error);
    }
  }

  const response = NextResponse.json(
    logoutFailed
      ? { error: "We couldn’t fully sign you out. Please try again." }
      : { loggedOut: true },
    { status: logoutFailed ? 500 : 200 }
  );
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

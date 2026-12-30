import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  createSession,
  findAccountByEmail,
  findAccountCredentials,
  logAuthError,
  verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please submit valid form data." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!emailPattern.test(email) || email.length > 255 || !password || password.length > 128) {
    return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });
  }

  try {
    const account = await findAccountByEmail(email);
    if (!account) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }
    const credentials = await findAccountCredentials(account.accountType, account.accountId);
    if (!credentials || !(await verifyPassword(password, credentials.passwordHash))) {
      return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    }

    const token = await createSession(account.accountType, credentials.id);
    const response = NextResponse.json({
      account: {
        id: credentials.id,
        type: account.accountType,
        email: credentials.email,
      },
    });
    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    logAuthError("login", error);
    return NextResponse.json(
      { error: "We couldn’t log you in right now. Please try again." },
      { status: 500 }
    );
  }
}

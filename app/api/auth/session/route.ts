import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { attachSessionCookie, logAuthError, SESSION_COOKIE } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";
import type { RowDataPacket } from "mysql2";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return NextResponse.json({ authenticated: false });

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    await getMySqlPool().execute(
      `UPDATE auth_sessions
          SET expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 90 DAY)
        WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()`,
      [tokenHash]
    );
    const [rows] = await getMySqlPool().execute<RowDataPacket[]>(
      `SELECT s.account_type AS type, s.account_id AS id, r.email,
              COALESCE(u.name, c.name) AS name,
              u.company_id AS companyId,
              joined_company.name AS companyName,
              company.code AS companyCode
         FROM auth_sessions s
         JOIN auth_email_registry r
           ON r.account_type = s.account_type AND r.account_id = s.account_id
         LEFT JOIN users u
           ON s.account_type = 'user' AND u.id = s.account_id
         LEFT JOIN companies c
           ON s.account_type = 'company' AND c.id = s.account_id
         LEFT JOIN companies joined_company
           ON s.account_type = 'user' AND joined_company.id = u.company_id
         LEFT JOIN companies company
           ON s.account_type = 'company' AND company.id = s.account_id
        WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
        LIMIT 1`,
      [tokenHash]
    );
    if (!rows[0]) return NextResponse.json({ authenticated: false });
    const response = NextResponse.json({ authenticated: true, account: rows[0] });
    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    logAuthError("session", error);
    return NextResponse.json(
      { error: "We couldn’t verify your sign-in right now." },
      { status: 500 }
    );
  }
}

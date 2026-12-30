import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { logAuthError, SESSION_COOKIE } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter a valid company code." }, { status: 400 });
  }
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!/^[A-Z]{6}$/.test(code)) {
    return NextResponse.json({ error: "Company code must be six letters." }, { status: 400 });
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) {
    return NextResponse.json({ error: "Log in to join a company." }, { status: 401 });
  }

  let connection;
  try {
    connection = await getMySqlPool().getConnection();
    await connection.beginTransaction();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [sessions] = await connection.execute<RowDataPacket[]>(
      `SELECT s.account_type AS accountType, s.account_id AS accountId, u.company_id AS companyId
         FROM auth_sessions s
         LEFT JOIN users u
           ON s.account_type = 'user' AND u.id = s.account_id
        WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()
        LIMIT 1`,
      [tokenHash]
    );
    const session = sessions[0];
    if (!session || session.accountType !== "user") {
      await connection.rollback();
      return NextResponse.json({ error: "Only user accounts can join a company." }, { status: 403 });
    }
    if (session.companyId) {
      await connection.rollback();
      return NextResponse.json({ error: "Your account already belongs to a company." }, { status: 409 });
    }

    const [companies] = await connection.execute<RowDataPacket[]>(
      "SELECT id, name FROM companies WHERE code = ? LIMIT 1",
      [code]
    );
    const company = companies[0];
    if (!company) {
      await connection.rollback();
      return NextResponse.json({ error: "No company was found for that code." }, { status: 404 });
    }

    const [result] = await connection.execute(
      "UPDATE users SET company_id = ? WHERE id = ? AND company_id IS NULL",
      [company.id, session.accountId]
    );
    if ((result as { affectedRows: number }).affectedRows !== 1) {
      await connection.rollback();
      return NextResponse.json({ error: "Your account could not be added to that company." }, { status: 409 });
    }
    await connection.commit();
    return NextResponse.json({ companyId: company.id, companyName: company.name });
  } catch (error) {
    try {
      await connection?.rollback();
    } catch (rollbackError) {
      logAuthError("company-join-rollback", rollbackError);
    }
    logAuthError("company-join", error);
    return NextResponse.json(
      { error: "We couldn’t join the company right now. Please try again." },
      { status: 500 }
    );
  } finally {
    connection?.release();
  }
}

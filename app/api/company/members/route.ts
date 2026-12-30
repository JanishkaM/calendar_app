import { NextRequest, NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2/promise";
import { getSessionPrincipal, logAuthError, SESSION_COOKIE } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  try {
    const principal = await getSessionPrincipal(request.cookies.get(SESSION_COOKIE)?.value);
    if (!principal) {
      return NextResponse.json({ error: "Log in to view company members." }, { status: 401 });
    }
    if (principal.type !== "company") {
      return NextResponse.json({ error: "Only company accounts can assign tasks." }, { status: 403 });
    }
    const [rows] = await getMySqlPool().execute<RowDataPacket[]>(
      "SELECT id, name FROM users WHERE company_id = ? ORDER BY name, id",
      [principal.id]
    );
    return NextResponse.json({
      users: rows.map((row) => ({ id: String(row.id), name: row.name })),
    });
  } catch (error) {
    logAuthError("company-members", error);
    return NextResponse.json({ error: "Could not load company members." }, { status: 500 });
  }
}

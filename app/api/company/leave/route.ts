import { NextRequest, NextResponse } from "next/server";
import { logAuthError, SESSION_COOKIE, getSessionPrincipal } from "@/lib/auth";
import { getMySqlPool } from "@/lib/mysql";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const principal = await getSessionPrincipal(request.cookies.get(SESSION_COOKIE)?.value);
  if (!principal) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }
  if (principal.type !== "user") {
    return NextResponse.json({ error: "Only user accounts can leave a company." }, { status: 403 });
  }

  let connection;
  try {
    connection = await getMySqlPool().getConnection();
    await connection.beginTransaction();
    await connection.execute("DELETE FROM task_assignments WHERE user_id = ?", [principal.id]);
    await connection.execute("UPDATE users SET company_id = NULL WHERE id = ?", [principal.id]);
    await connection.commit();
    return NextResponse.json({ leftCompany: true });
  } catch (error) {
    await connection?.rollback().catch(() => {});
    logAuthError("company-leave", error);
    return NextResponse.json({ error: "Could not remove your company. Please try again." }, { status: 500 });
  } finally {
    connection?.release();
  }
}

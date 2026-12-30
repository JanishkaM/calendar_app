import { NextRequest, NextResponse } from "next/server";
import {
  AccountType,
  attachSessionCookie,
  createSession,
  hashPassword,
  logAuthError,
} from "@/lib/auth";
import { generateUniqueCompanyCode } from "@/lib/company-code";
import { getMySqlPool } from "@/lib/mysql";

export const runtime = "nodejs";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please submit valid form data." }, { status: 400 });
  }

  const accountType = body.accountType;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const description = typeof body.description === "string" ? body.description.trim() : "";

  if (accountType !== "user" && accountType !== "company") {
    return NextResponse.json({ error: "Choose a valid account type." }, { status: 400 });
  }
  if (!name || name.length > 255) {
    return NextResponse.json({ error: "Enter a name of 1–255 characters." }, { status: 400 });
  }
  if (!emailPattern.test(email) || email.length > 255) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ error: "Password must be 8–128 characters." }, { status: 400 });
  }
  if (accountType === "company" && !description) {
    return NextResponse.json({ error: "Enter a company description." }, { status: 400 });
  }
  if (description.length > 10000) {
    return NextResponse.json({ error: "Company description is too long." }, { status: 400 });
  }

  let connection;
  let transactionStarted = false;
  try {
    const passwordHash = await hashPassword(password);
    connection = await getMySqlPool().getConnection();
    await connection.beginTransaction();
    transactionStarted = true;
    let accountId: string | number;
    let companyCode: string | undefined;

    if (accountType === "user") {
      const [result] = await connection.execute(
        "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
        [name, email, passwordHash]
      );
      accountId = (result as { insertId: number }).insertId;
    } else {
      let createdId: number | undefined;
      for (let attempt = 0; attempt < 8 && !createdId; attempt += 1) {
        try {
          companyCode = await generateUniqueCompanyCode(connection);
          const [result] = await connection.execute(
            "INSERT INTO companies (name, description, email, code, password_hash) VALUES (?, ?, ?, ?, ?)",
            [name, description, email, companyCode, passwordHash]
          );
          createdId = (result as { insertId: number }).insertId;
        } catch (error) {
          const dbError = error as { code?: string; message?: string };
          if (
            dbError.code === "ER_DUP_ENTRY" &&
            dbError.message?.includes("companies_code_uq")
          ) {
            continue;
          }
          throw error;
        }
      }
      if (!createdId) throw new Error("Could not generate a unique company code.");
      accountId = createdId;
    }

    await connection.execute(
      "INSERT INTO auth_email_registry (email, account_type, account_id) VALUES (?, ?, ?)",
      [email, accountType, accountId]
    );
    const sessionToken = await createSession(accountType as AccountType, accountId, connection);
    await connection.commit();
    transactionStarted = false;

    const response = NextResponse.json(
      {
        account: { id: accountId, type: accountType, name, email },
        ...(accountType === "company"
          ? { companyCode }
          : {}),
      },
      { status: 201 }
    );
    attachSessionCookie(response, sessionToken);
    return response;
  } catch (error) {
    if (transactionStarted && connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        logAuthError("register-rollback", rollbackError);
      }
    }
    const dbError = error as { code?: string; message?: string };
    if (dbError.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }
    logAuthError("register", error);
    return NextResponse.json(
      { error: "We couldn’t create your account right now. Please try again." },
      { status: 500 }
    );
  } finally {
    connection?.release();
  }
}

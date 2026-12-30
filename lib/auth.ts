import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { RowDataPacket } from "mysql2";
import type { Pool, PoolConnection } from "mysql2/promise";
import { NextResponse } from "next/server";
import { getMySqlPool } from "@/lib/mysql";

export const SESSION_COOKIE = "calendar_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 90;

export type AccountType = "user" | "company";

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const derived = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) =>
      error ? reject(error) : resolve(key as Buffer)
    );
  });
  return `scrypt$${salt.toString("hex")}$${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algorithm, saltHex, hashHex] = stored.split("$");
  if (algorithm !== "scrypt" || !saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  if (salt.length !== 16 || expected.length !== 64) return false;
  const actual = await new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, expected.length, (error, key) =>
      error ? reject(error) : resolve(key as Buffer)
    );
  });
  return timingSafeEqual(actual, expected);
}

export async function createSession(
  accountType: AccountType,
  accountId: string | number,
  executor: Pool | PoolConnection = getMySqlPool()
) {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await executor.execute(
    "DELETE FROM auth_sessions WHERE expires_at < UTC_TIMESTAMP()"
  );
  await executor.execute(
    `INSERT INTO auth_sessions (token_hash, account_type, account_id, expires_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 90 DAY))`,
    [tokenHash, accountType, accountId]
  );
  return token;
}

export function attachSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function findAccountByEmail(email: string) {
  const [rows] = await getMySqlPool().execute<RowDataPacket[]>(
    `SELECT account_type AS accountType, account_id AS accountId
       FROM auth_email_registry WHERE email = ?`,
    [email]
  );
  return rows[0] as
    | { accountType: AccountType; accountId: string | number }
    | undefined;
}

export async function getSessionPrincipal(
  token: string | undefined,
  executor: Pool | PoolConnection = getMySqlPool()
) {
  if (!token) return undefined;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const [rows] = await executor.execute<RowDataPacket[]>(
    `SELECT account_type AS type, account_id AS id
       FROM auth_sessions
      WHERE token_hash = ? AND expires_at > UTC_TIMESTAMP()
      LIMIT 1`,
    [tokenHash]
  );
  return rows[0] as { type: AccountType; id: string | number } | undefined;
}

export async function findAccountCredentials(
  accountType: AccountType,
  accountId: string | number
) {
  const table = accountType === "user" ? "users" : "companies";
  const [rows] = await getMySqlPool().execute<RowDataPacket[]>(
    `SELECT id, email, password_hash AS passwordHash FROM ${table} WHERE id = ? LIMIT 1`,
    [accountId]
  );
  return rows[0] as
    | { id: string | number; email: string; passwordHash: string }
    | undefined;
}

export function logAuthError(context: string, error: unknown) {
  if (process.env.NODE_ENV !== "production") {
    console.error(`[auth:${context}]`, error);
  }
}

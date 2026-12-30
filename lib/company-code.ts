import { randomInt } from "node:crypto";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { getMySqlPool } from "@/lib/mysql";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function generateCompanyCode() {
  return Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export async function generateUniqueCompanyCode(
  executor: Pool | PoolConnection = getMySqlPool()
) {
  for (let attempt = 0; attempt < 32; attempt += 1) {
    const code = generateCompanyCode();
    const [rows] = await executor.execute<RowDataPacket[]>(
      "SELECT id FROM companies WHERE code = ? LIMIT 1",
      [code]
    );
    if (rows.length === 0) return code;
  }
  throw new Error("Unable to generate a unique company code.");
}

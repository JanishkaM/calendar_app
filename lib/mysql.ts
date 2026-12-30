import { createPool } from "mysql2/promise";

let pool: ReturnType<typeof createPool> | undefined;

export function getMySqlPool() {
  if (pool) return pool;

  const { DB_MYSQL_HOST, DB_MYSQL_PORT, DB_MYSQL_DATABASE, DB_MYSQL_USER, DB_MYSQL_PASSWORD } =
    process.env;
  const port = Number(DB_MYSQL_PORT);

  if (
    !DB_MYSQL_HOST ||
    !DB_MYSQL_DATABASE ||
    !DB_MYSQL_USER ||
    !DB_MYSQL_PASSWORD ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("MySQL environment configuration is incomplete or invalid.");
  }

  pool = createPool({
    host: DB_MYSQL_HOST,
    port,
    database: DB_MYSQL_DATABASE,
    user: DB_MYSQL_USER,
    password: DB_MYSQL_PASSWORD,
    timezone: "Z",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    charset: "utf8mb4",
  });
  return pool;
}

import "server-only";
import { drizzle } from "drizzle-orm/mysql2";
import { createPool } from "mysql2/promise";
import { connectionOptions, logDatabaseError } from "../database-connection";
import * as schema from "./schema";

function connect() {
  const pool = createPool({ ...connectionOptions(), connectionLimit: 2 });
  pool.on("connection", (connection) =>
    connection.on("error", logDatabaseError),
  );
  return drizzle(pool, { schema, mode: "default", logger: false });
}
const shared = globalThis as typeof globalThis & {
  recoverDb?: ReturnType<typeof connect>;
};
export const db = shared.recoverDb ?? connect();
if (process.env.NODE_ENV !== "production") shared.recoverDb = db;
export type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

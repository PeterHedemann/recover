import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { connectionOptions } from "./lib/database-connection";
export default defineConfig({
  dialect: "mysql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  ...(process.env.DATABASE_URL
    ? { dbCredentials: connectionOptions(process.env.DATABASE_URL) }
    : {}),
});

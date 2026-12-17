import { drizzle } from "drizzle-orm/mysql2";
import { eq } from "drizzle-orm";
import { createConnection } from "mysql2/promise";
import { uploads, images } from "../lib/db/schema.ts";
import { connectionOptions } from "../lib/database-connection.ts";
const url = new URL(
  process.env.TEST_DATABASE_URL ||
    "mysql://myuser:mypass@127.0.0.1:3306/app_test",
);
if (
  !["localhost", "127.0.0.1"].includes(url.hostname) ||
  !url.pathname.endsWith("_test")
)
  throw new Error("Only local test databases are allowed.");
const connection = await createConnection(connectionOptions(url.href));
const db = drizzle(connection);
try {
  const [operation, id] = process.argv.slice(2);
  if (operation === "expire") {
    await db
      .update(uploads)
      .set({
        status: "processing",
        processingToken: crypto.randomUUID(),
        leaseExpiresAt: new Date(Date.now() - 1000),
      })
      .where(eq(uploads.id, id));
  } else if (operation === "count") {
    process.stdout.write(
      String(await db.$count(images, eq(images.uploadId, id))),
    );
  } else throw new Error("Unknown test operation");
} finally {
  await connection.end();
}

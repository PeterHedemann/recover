import "dotenv/config";
import {
  createConnection,
  type Connection,
  type RowDataPacket,
} from "mysql2/promise";
import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { connectionOptions } from "../lib/database-connection";
import snapshot from "../drizzle/meta/0000_snapshot.json";

const config = { migrationsFolder: "./drizzle" };
const legacy = [
  "20260924065523_init",
  "20260924120000_add_covers",
  "20260925100000_add_output_resolutions",
  "20260925100000_add_passkeys",
];

function check(actual: string[], expected: string[], label: string) {
  if (JSON.stringify(actual.sort()) !== JSON.stringify(expected.sort()))
    throw new Error("Cannot baseline. Unexpected " + label);
}

// Compare to the immutable first snapshot, even after later migrations are added.
async function validateSchema(connection: Connection) {
  for (const table of Object.values(snapshot.tables)) {
    const query = async (statement: string) =>
      (await connection.query<RowDataPacket[]>(statement, [table.name]))[0];
    const [info] = await query(
      "SELECT ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",
    );
    if (
      info?.ENGINE !== "InnoDB" ||
      info.TABLE_COLLATION !== "utf8mb4_unicode_ci"
    )
      throw new Error("Missing or incompatible table " + table.name);
    const columns = await query(
      "SELECT * FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",
    );
    check(
      columns.map((c) =>
        [
          c.COLUMN_NAME,
          c.COLUMN_TYPE,
          c.IS_NULLABLE,
          c.COLUMN_DEFAULT,
          c.COLLATION_NAME,
          c.EXTRA.replace("DEFAULT_GENERATED", ""),
        ].join(":"),
      ),
      Object.values(table.columns).map((c) => {
        const type = c.type === "boolean" ? "tinyint(1)" : c.type;
        const value =
          "default" in c
            ? String(c.default)
                .replace(/^'|'$/g, "")
                .replace(/^false$/, "0")
            : "";
        return [
          c.name,
          type,
          c.notNull ? "NO" : "YES",
          value,
          /^(varchar|text|enum)/.test(type) ? "utf8mb4_unicode_ci" : "",
          "",
        ].join(":");
      }),
      table.name + " columns",
    );

    const indexes = await query(
      "SELECT * FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",
    );
    const keys = [
      ...Object.values(table.indexes),
      ...Object.values(table.compositePrimaryKeys).map((k) => ({
        ...k,
        name: "PRIMARY",
        isUnique: true,
      })),
    ];
    check(
      indexes.map((i) =>
        [
          i.INDEX_NAME,
          i.NON_UNIQUE,
          i.SEQ_IN_INDEX,
          i.COLUMN_NAME + (i.SUB_PART ? "(" + i.SUB_PART + ")" : ""),
          i.INDEX_TYPE,
          i.COLLATION,
        ].join(":"),
      ),
      keys.flatMap((k) =>
        k.columns.map((col: string, i: number) =>
          [
            k.name,
            k.isUnique ? 0 : 1,
            i + 1,
            col.replaceAll("\u0060", ""),
            "BTREE",
            "A",
          ].join(":"),
        ),
      ),
      table.name + " indexes",
    );

    const refs =
      await query(`SELECT k.*,r.UPDATE_RULE,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r USING(CONSTRAINT_SCHEMA,CONSTRAINT_NAME,TABLE_NAME)
 WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME=?`);
    check(
      refs.map((r) =>
        [
          r.CONSTRAINT_NAME,
          r.COLUMN_NAME,
          r.REFERENCED_TABLE_SCHEMA === r.TABLE_SCHEMA,
          r.REFERENCED_TABLE_NAME.toLowerCase(),
          r.REFERENCED_COLUMN_NAME,
          r.UPDATE_RULE,
          r.DELETE_RULE,
        ].join(":"),
      ),
      Object.values(table.foreignKeys).map((k) =>
        [
          k.name,
          k.columnsFrom[0],
          true,
          k.tableTo.toLowerCase(),
          k.columnsTo[0],
          k.onUpdate.toUpperCase(),
          k.onDelete.toUpperCase(),
        ].join(":"),
      ),
      table.name + " foreign keys",
    );
  }
}

async function baseline(connection: Connection) {
  const [history] = await connection.query<RowDataPacket[]>(
    "SELECT migration_name,finished_at FROM _prisma_migrations WHERE rolled_back_at IS NULL",
  );
  check(
    history.map((row) => (row.finished_at ? row.migration_name : "unfinished")),
    legacy,
    "Prisma migration history",
  );
  await validateSchema(connection);
  const [first] = readMigrationFiles(config);
  // Match the MySQL migrator's journal. CREATE without IF NOT EXISTS rejects conflicting history.
  await connection.query(
    "CREATE TABLE __drizzle_migrations (id serial primary key, hash text not null, created_at bigint)",
  );
  await connection.execute(
    "INSERT INTO __drizzle_migrations (hash,created_at) VALUES (?,?)",
    [first.hash, first.folderMillis],
  );
}

async function main() {
  const connection = await createConnection(connectionOptions());
  try {
    if (process.argv.includes("--baseline")) await baseline(connection);
    else {
      // Avoid creating an empty Drizzle journal on a database awaiting adoption.
      const [tables] = await connection.query<RowDataPacket[]>(
        "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('_prisma_migrations','__drizzle_migrations')",
      );
      if (tables.some((t) => t.TABLE_NAME === "_prisma_migrations")) {
        if (!tables.some((t) => t.TABLE_NAME === "__drizzle_migrations"))
          throw new Error(
            "Existing Prisma database. Run npm run db:baseline first.",
          );
        const [journal] = await connection.query<RowDataPacket[]>(
          "SELECT created_at FROM __drizzle_migrations ORDER BY created_at LIMIT 1",
        );
        if (
          Number(journal[0]?.created_at) !==
          readMigrationFiles(config)[0].folderMillis
        )
          throw new Error("Missing or conflicting Drizzle baseline.");
      }
      await migrate(drizzle(connection), config);
    }
  } finally {
    await connection.end();
  }
}
main().catch((error) => {
  console.error(
    "Migration failed",
    error.cause?.code ?? error.code ?? error.message,
  );
  process.exitCode = 1;
});

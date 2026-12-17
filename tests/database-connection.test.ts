import assert from "node:assert/strict";
import { test } from "node:test";
import {
  connectionOptions,
  databaseTls,
  logDatabaseError,
} from "../lib/database-connection";

test("Vercel defaults to verified TLS while local MySQL stays unchanged", () => {
  assert.deepEqual(databaseTls({ VERCEL: "1" }), { rejectUnauthorized: true });
  assert.equal(databaseTls({}), undefined);
  assert.equal(databaseTls({ VERCEL: "1", DATABASE_SSL: "false" }), undefined);
  assert.throws(() => databaseTls({ DATABASE_SSL: "typo" }), /DATABASE_SSL/);
});

test("explicit TLS supports a multiline private CA", () => {
  assert.deepEqual(
    databaseTls({ DATABASE_SSL: "true", DATABASE_SSL_CA: "a\\nb" }),
    {
      rejectUnauthorized: true,
      ca: "a\nb",
    },
  );
});

test("driver diagnostics exclude messages and nonfatal SQL errors", (t) => {
  const log = t.mock.method(console, "error", () => {});
  logDatabaseError(new Error("sensitive query"));
  logDatabaseError(
    Object.assign(new Error("sensitive connection details"), {
      fatal: true,
      code: "ER_CANNOT_RETRIEVE_RSA_KEY",
    }),
  );
  assert.deepEqual(
    log.mock.calls.map((call) => call.arguments),
    [["Database connection failed", "ER_CANNOT_RETRIEVE_RSA_KEY"]],
  );
});

test("MySQL options preserve encoded credentials and use UTC", () => {
  const options = connectionOptions(
    "mysql://first%40last:p%2Fass@localhost:3307/app_test",
  );
  assert.equal(options.user, "first@last");
  assert.equal(options.password, "p/ass");
  assert.equal(options.port, 3307);
  assert.equal(options.database, "app_test");
  assert.equal(options.timezone, "Z");
  assert.equal(connectionOptions("mysql://localhost/app_test").port, 3306);
  assert.throws(
    () => connectionOptions("postgres://localhost/app_test"),
    /mysql protocol/,
  );
});

export function databaseTls(env: Record<string, string | undefined>) {
  const enabled = env.DATABASE_SSL ?? (env.VERCEL === "1" ? "true" : "false");
  if (enabled === "false") return undefined;
  if (enabled !== "true") throw new Error("DATABASE_SSL must be true or false");

  return {
    rejectUnauthorized: true,
    ...(env.DATABASE_SSL_CA
      ? { ca: env.DATABASE_SSL_CA.replace(/\\n/g, "\n") }
      : {}),
  };
}

// Driver messages may include SQL or connection details, so only report the error code.
export function logDatabaseError(
  error: NodeJS.ErrnoException & { fatal?: boolean },
) {
  if (!error.fatal && !error.syscall) return;
  console.error("Database connection failed", error.code ?? "UNKNOWN");
}

export function connectionOptions(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  const url = new URL(databaseUrl);
  if (url.protocol !== "mysql:")
    throw new Error("DATABASE_URL must use the mysql protocol");
  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    ssl: databaseTls(process.env),
    connectTimeout: 10000,
    timezone: "Z",
  };
}

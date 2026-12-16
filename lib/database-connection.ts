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

// Prisma can hide the handshake failure behind a pool timeout. Driver messages
// may include SQL or connection details, so only report the error code.
export function logDatabaseError(error: NodeJS.ErrnoException & { fatal?: boolean }) {
  if (!error.fatal && !error.syscall) return;
  console.error("Database connection failed", error.code ?? "UNKNOWN");
}

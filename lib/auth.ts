import { cookies, headers } from "next/headers";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import { db } from "./db";
import * as schema from "./db/schema";

const authBaseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const authURL = new URL(authBaseURL);
const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(
  authURL.hostname,
);
const localOrigin = new URL(authBaseURL);
if (isLoopback) localOrigin.hostname = "localhost";
export const passkeyRPID = isLoopback ? "localhost" : authURL.hostname;
export const trustedOrigins = isLoopback
  ? [authURL.origin, localOrigin.origin]
  : [authURL.origin];

export const auth = betterAuth({
  baseURL: authBaseURL,
  trustedOrigins,
  database: drizzleAdapter(db, {
    schema,
    transaction: true,
    provider: "mysql",
  }),
  emailAndPassword: {
    enabled: true,
  },
  plugins: [passkey({ rpID: passkeyRPID }), nextCookies()],
});

// A password change rotates the session during a server action. The subsequent
// render must use the updated cookies instead of the original request header.
export async function authHeaders() {
  const current = new Headers(await headers());
  current.set("cookie", (await cookies()).toString());
  return current;
}

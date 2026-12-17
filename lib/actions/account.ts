"use server";

import { auth, passkeyRPID, trustedOrigins } from "@/lib/auth";
import { db } from "@/lib/db";
import { passkey, account, session as sessions } from "@/lib/db/schema";
import { and, eq, ne } from "drizzle-orm";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import { getCurrentUser } from "@/lib/users";
import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { z } from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter your name.")
  .max(100, "Name must be 100 characters or fewer.");
const passwordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(128, "New password must be 128 characters or fewer."),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

export type AccountActionResult = { success: boolean; message: string };

export async function updateAccountName(
  formData: FormData,
): Promise<AccountActionResult> {
  const user = await getCurrentUser();
  if (!user) return { success: false, message: "Please sign in again." };

  const parsed = nameSchema.safeParse(formData.get("name"));
  if (!parsed.success)
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Enter a valid name.",
    };

  try {
    await auth.api.updateUser({
      headers: await headers(),
      body: { name: parsed.data },
    });
    return { success: true, message: "Name updated." };
  } catch (error) {
    console.error(
      "Could not update account name",
      error instanceof Error ? error.name : "UnknownError",
    );
    return {
      success: false,
      message:
        error instanceof APIError
          ? error.message
          : "Could not update your name. Try again.",
    };
  }
}

const passwordUpdated = {
  success: true,
  message: "Password updated. Other sessions have been signed out.",
};
const verificationFailed = {
  success: false,
  message: "Could not verify your passkey. Please try again.",
};

function challengeKey(sessionId: string) {
  return `password-change:${sessionId}`;
}

export async function beginPasswordChange() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const keys = await db
    .select({ credentialID: passkey.credentialID })
    .from(passkey)
    .where(eq(passkey.userId, session.user.id));
  if (!keys.length) return null;

  const options = await generateAuthenticationOptions({
    rpID: passkeyRPID,
    allowCredentials: keys.map(({ credentialID }) => ({ id: credentialID })),
    userVerification: "required",
    timeout: 120_000,
  });
  const { internalAdapter } = await auth.$context;
  await internalAdapter.createVerificationValue({
    identifier: challengeKey(session.session.id),
    value: options.challenge,
    expiresAt: new Date(Date.now() + 120_000),
  });
  return options;
}

async function changeWithPasskey(
  session: typeof auth.$Infer.Session,
  response: AuthenticationResponseJSON,
  newPassword: string,
) {
  const { internalAdapter, password } = await auth.$context;
  const challenge = await internalAdapter.consumeVerificationValue(
    challengeKey(session.session.id),
  );
  if (!challenge || typeof response.id !== "string") return verificationFailed;
  const userId = session.user.id;
  const [key] = await db
    .select()
    .from(passkey)
    .where(
      and(eq(passkey.credentialID, response.id), eq(passkey.userId, userId)),
    );
  if (!key || key.credentialID !== response.id) return verificationFailed;

  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge.value,
    expectedOrigin: trustedOrigins,
    expectedRPID: passkeyRPID,
    requireUserVerification: true,
    credential: {
      id: key.credentialID,
      publicKey: Buffer.from(key.publicKey, "base64"),
      counter: key.counter,
    },
  }).catch(() => null);
  if (!result?.verified) return verificationFailed;

  const hash = await password.hash(newPassword);
  await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(passkey)
      .set({ counter: result.authenticationInfo.newCounter })
      .where(
        and(
          eq(passkey.id, key.id),
          eq(passkey.userId, userId),
          eq(passkey.counter, key.counter),
        ),
      );
    if (!updated.affectedRows)
      throw new Error("Passkey changed during verification.");
    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(
        and(eq(account.userId, userId), eq(account.providerId, "credential")),
      )
      .limit(1);
    if (credential) {
      await tx
        .update(account)
        .set({ password: hash })
        .where(eq(account.id, credential.id));
    } else {
      await tx.insert(account).values({
        id: crypto.randomUUID(),
        userId,
        accountId: userId,
        providerId: "credential",
        password: hash,
      });
    }
    await tx
      .delete(sessions)
      .where(
        and(eq(sessions.userId, userId), ne(sessions.id, session.session.id)),
      );
  });
  return passwordUpdated;
}

export async function updateAccountPassword(
  formData: FormData,
  assertion?: AuthenticationResponseJSON,
): Promise<AccountActionResult> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { success: false, message: "Please sign in again." };

  const parsed = passwordSchema.safeParse({
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success)
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Check the password fields.",
    };

  try {
    if (assertion)
      return await changeWithPasskey(
        session,
        assertion,
        parsed.data.newPassword,
      );
    const currentPassword = formData.get("currentPassword");
    if (typeof currentPassword !== "string" || !currentPassword)
      return { success: false, message: "Enter your current password." };
    await auth.api.changePassword({
      headers: await headers(),
      body: {
        currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
    });
    return passwordUpdated;
  } catch (error) {
    console.error(
      "Could not update account password",
      error instanceof Error ? error.name : "UnknownError",
    );
    if (assertion)
      return {
        success: false,
        message: "Could not update your password. Try again.",
      };
    return {
      success: false,
      message:
        error instanceof APIError
          ? error.message
          : "Could not update your password. Check your current password and try again.",
    };
  }
}

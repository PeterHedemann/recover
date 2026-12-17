"use server";

import { auth, authHeaders } from "@/lib/auth";
import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export type User = typeof auth.$Infer.Session.user;

export type Error = {
  message: string;
};

export type Result<T> =
  { success: true; data: T } | { success: false; message: string };

export const signIn = async (
  email: string,
  password: string,
): Promise<Result<User>> => {
  try {
    const { user } = await auth.api.signInEmail({
      body: { email, password },
    });

    return { success: true, data: user };
  } catch (error) {
    console.error(
      "Sign-in failed",
      error instanceof Error ? error.name : "UnknownError",
    );

    return {
      success: false,
      message: "Invalid email or password.",
    };
  }
};

export const signOut = async () => {
  await auth.api.signOut({
    headers: await headers(),
  });
};

export const signUp = async (
  name: string,
  email: string,
  password: string,
): Promise<Result<User>> => {
  try {
    const { user } = await auth.api.signUpEmail({
      body: { name, email, password },
    });

    return { success: true, data: user };
  } catch (error) {
    if (error instanceof APIError) {
      console.log("API Error:", error.message);

      return {
        success: false,
        message: error.message,
      };
    }

    return {
      success: false,
      message: "Error signing up",
    };
  }
};

export const getCurrentUser = async (): Promise<User | null> => {
  const session = await auth.api.getSession({
    headers: await authHeaders(),
  });

  if (!session) {
    return null;
  }

  return session.user;
};

export const requireUser = async (): Promise<User> => {
  const user = await getCurrentUser();

  if (!user) {
    redirect("/");
  }

  return user;
};

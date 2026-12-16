import { expect, test } from "@playwright/test";

test("change a password with a registered passkey, then with the new password", async ({ page, request }) => {
  const headers = { origin: "http://localhost:3011" };
  const email = `passkey-${crypto.randomUUID()}@example.com`;
  const password = "Original-password-123";
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers, data: { email, password, name: "Reader" },
  });
  expect(signup.ok()).toBeTruthy();
  const otherSession = await request.post("/api/auth/sign-in/email", {
    headers, data: { email, password },
  });
  expect(otherSession.ok()).toBeTruthy();

  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto("/settings/account");
  const method = page.getByRole("radio", { name: "Passkey" });
  await expect(method).toHaveCount(0);
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await method.check();
  await expect(page.locator("#current-password")).toHaveCount(0);
  const replacement = "Replacement-password-123";
  await page.locator("#new-password").fill(replacement);
  await page.locator("#confirm-password").fill(replacement);
  await page.getByRole("button", { name: /Verify with passkey/ }).click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
  expect(await (await request.get("/api/auth/get-session")).json()).toBeNull();
  const oldLogin = await request.post("/api/auth/sign-in/email", {
    headers, data: { email, password },
  });
  expect(oldLogin.status()).toBe(401);

  await page.getByRole("radio", { name: "Current password" }).check();
  await expect(page.getByText(/Password updated/)).toHaveCount(0);
  await page.locator("#current-password").fill(replacement);
  await page.locator("#new-password").fill("Another-password-123");
  await page.locator("#confirm-password").fill("Another-password-123");
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText(/Password updated/)).toBeVisible();
});

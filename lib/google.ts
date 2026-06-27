import { google } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { prisma } from "@/lib/prisma";

/**
 * Build an authenticated OAuth2 client for a user's Google account.
 * Loads tokens from the stored Account row and persists refreshed tokens back.
 * Throws if the user has no connected Google account / refresh token.
 */
export async function getGoogleClientForUser(
  userId: string
): Promise<OAuth2Client> {
  const account = await prisma.account.findFirst({
    where: { userId, provider: "google" },
  });

  if (!account || !account.refresh_token) {
    throw new Error(
      "No connected Google account with offline access. Re-authenticate to grant Gmail access."
    );
  }

  const client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );

  client.setCredentials({
    refresh_token: account.refresh_token,
    access_token: account.access_token ?? undefined,
    expiry_date: account.expires_at ? account.expires_at * 1000 : undefined,
  });

  // Persist any refreshed tokens so we don't re-mint on every request.
  client.on("tokens", async (tokens) => {
    await prisma.account.update({
      where: { id: account.id },
      data: {
        access_token: tokens.access_token ?? account.access_token,
        expires_at: tokens.expiry_date
          ? Math.floor(tokens.expiry_date / 1000)
          : account.expires_at,
        // Google only resends refresh_token occasionally; keep the old one.
        refresh_token: tokens.refresh_token ?? account.refresh_token,
      },
    });
  });

  return client;
}

/** A Gmail API client bound to a user. */
export async function getGmailForUser(userId: string) {
  const auth = await getGoogleClientForUser(userId);
  return google.gmail({ version: "v1", auth });
}

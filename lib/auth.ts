import type { NextAuthOptions } from "next-auth";
import type { Adapter, AdapterAccount } from "next-auth/adapters";
import type { GetServerSidePropsContext } from "next";
import { getServerSession } from "next-auth";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import GoogleProvider from "next-auth/providers/google";
import { prisma } from "@/lib/prisma";

/**
 * Google's token response includes `refresh_token_expires_in`, which the stock
 * PrismaAdapter tries to persist verbatim — but there's no such column on the
 * Account model, so linkAccount throws "Unknown argument" and sign-in fails on
 * the final step. Strip the unsupported field before it reaches Prisma.
 */
function PulsePrismaAdapter(): Adapter {
  const base = PrismaAdapter(prisma);
  return {
    ...base,
    linkAccount: (account: AdapterAccount & { refresh_token_expires_in?: number }) => {
      const { refresh_token_expires_in: _drop, ...rest } = account;
      return base.linkAccount!(rest as AdapterAccount);
    },
  };
}

/** Read-only Gmail access plus identity. No send/modify scopes by design. */
export const GMAIL_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/gmail.readonly",
];

export const authOptions: NextAuthOptions = {
  adapter: PulsePrismaAdapter(),
  // JWT sessions avoid a database round-trip on every request to validate the
  // session — important given Neon's latency. The adapter still persists the
  // User/Account (incl. the Gmail refresh_token) on sign-in; only the session
  // itself lives in the cookie instead of the Session table.
  session: { strategy: "jwt" },
  debug: process.env.NODE_ENV === "development",
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      // openid-client defaults to a 3500ms timeout on the token/userinfo
      // exchange, which is too tight on slower networks and aborts the
      // callback with OAuthCallbackError. Give Google's endpoints room.
      httpOptions: { timeout: 15000 },
      // Google is the only provider, so linking by verified email is safe and
      // avoids an OAuthAccountNotLinked dead-end if a user row ever exists
      // without its linked account (e.g. an interrupted first sign-in).
      allowDangerousEmailAccountLinking: true,
      authorization: {
        params: {
          // offline + consent guarantees we receive a refresh_token we can
          // persist for background Gmail sync.
          access_type: "offline",
          prompt: "consent",
          response_type: "code",
          scope: GMAIL_SCOPES.join(" "),
        },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // On initial sign-in, stamp the DB user id into the token so subsequent
      // requests resolve the user without touching the database.
      if (user) token.sub = user.id;
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) session.user.id = token.sub;
      return session;
    },
  },
  pages: {
    signIn: "/",
  },
};

/** Convenience for getServerSideProps / API routes. */
export function getAuthSession(ctx: {
  req: GetServerSidePropsContext["req"];
  res: GetServerSidePropsContext["res"];
}) {
  return getServerSession(ctx.req, ctx.res, authOptions);
}

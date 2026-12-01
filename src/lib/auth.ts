import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import {
  extractOAuthErrorDetails,
  oauthErrorStorage,
} from "@/lib/oauthErrorStore";

function cleanEnvValue(raw?: string): string {
  return (raw ?? "")
    .trim()
    .replace(/^["']+|["']+$/g, "")
    .replace(/(\\r|\\n|\r|\n)/g, "")
    .trim();
}

const rawGoogleClientId = (process.env.GOOGLE_CLIENT_ID ?? "").trim();
const rawGoogleClientSecret = (process.env.GOOGLE_CLIENT_SECRET ?? "").trim();
const rawNextAuthSecret = (process.env.NEXTAUTH_SECRET ?? "").trim();
const rawAuthSecret = (process.env.AUTH_SECRET ?? "").trim();

const googleClientId = cleanEnvValue(rawGoogleClientId);
const googleClientSecret = cleanEnvValue(rawGoogleClientSecret);
const nextAuthSecret = cleanEnvValue(rawNextAuthSecret || rawAuthSecret);
const isProd = process.env.NODE_ENV === "production" || Boolean(process.env.VERCEL);

export function isGoogleAuthConfigured(): boolean {
  return (
    googleClientId.length > 10 &&
    googleClientSecret.length > 6 &&
    !googleClientId.includes("your_google") &&
    !googleClientSecret.includes("your_google")
  );
}

export const authOptions: NextAuthOptions = {
  // Ensure NextAuth trusts Vercel's HTTPS reverse-proxy headers
  ...({ trustHost: true } as Record<string, unknown>),
  providers: [
    GoogleProvider({
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      authorization: {
        params: {
          prompt: "select_account",
        },
      },
    }),
  ],
  secret:
    nextAuthSecret ||
    "sovereign_fallback_ephemeral_secret_please_set_nextauth_secret",
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  useSecureCookies: isProd,
  cookies: {
    sessionToken: {
      name: isProd ? "__Secure-next-auth.session-token" : "next-auth.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
    callbackUrl: {
      name: isProd ? "__Secure-next-auth.callback-url" : "next-auth.callback-url",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
    csrfToken: {
      name: isProd ? "__Host-next-auth.csrf-token" : "next-auth.csrf-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: isProd,
      },
    },
    pkceCodeVerifier: {
      name: isProd
        ? "__Secure-next-auth.pkce.code_verifier"
        : "next-auth.pkce.code_verifier",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 15,
        secure: isProd,
      },
    },
    state: {
      name: isProd ? "__Secure-next-auth.state" : "next-auth.state",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 15,
        secure: isProd,
      },
    },
  },
  callbacks: {
    async jwt({ token, account, profile, user }) {
      if (user) {
        token.id = user.id || token.sub;
        token.email = user.email || token.email;
        token.name = user.name || token.name;
        token.picture = user.image || token.picture;
      }
      if (account && profile) {
        token.id = token.sub || profile.sub || token.id;
        token.email = profile.email || token.email;
        token.name = profile.name || token.name;
        token.picture =
          (profile as { picture?: string; image?: string }).picture ||
          profile.image ||
          token.picture;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as { id?: string }).id =
          (token.id as string) || token.sub || session.user.email || "";
        if (token.email) session.user.email = token.email;
        if (token.name) session.user.name = token.name;
        if (token.picture) session.user.image = token.picture as string;
      }
      return session;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) return `${baseUrl}${url}`;
      try {
        if (new URL(url).origin === baseUrl) return url;
      } catch {
        // fallback to root
      }
      return `${baseUrl}/`;
    },
  },
  logger: {
    error(code, metadata) {
      const details = extractOAuthErrorDetails(code, metadata);
      console.error("[NextAuth][error]", {
        code,
        error: details.error,
        error_description: details.errorDescription,
        clientIdPrefix: googleClientId ? `${googleClientId.slice(0, 16)}...` : "missing",
        hasClientSecret: googleClientSecret.length > 0,
        metadata,
      });
      const store = oauthErrorStorage.getStore();
      if (store) {
        if (!store.code) store.code = code;
        if (!store.error && details.error) store.error = details.error;
        if (!store.errorDescription && details.errorDescription) {
          store.errorDescription = details.errorDescription;
        }
      }
    },
    warn(code) {
      console.warn("[NextAuth][warn]", code);
    },
  },
  events: {
    async signIn({ account, user }) {
      console.info("[NextAuth][event][signIn]", {
        provider: account?.provider,
        userEmail: user?.email,
      });
    },
  },
  pages: {
    signIn: "/",
    error: "/",
  },
};

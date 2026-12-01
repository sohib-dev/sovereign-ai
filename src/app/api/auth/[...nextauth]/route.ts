import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  type OAuthCapturedError,
  oauthErrorStorage,
} from "@/lib/oauthErrorStore";

export const dynamic = "force-dynamic";

// Ensure Vercel reverse proxy host is always trusted by Auth.js / NextAuth
if (!process.env.AUTH_TRUST_HOST) {
  process.env.AUTH_TRUST_HOST = "true";
}

// Trim OAuth and Auth secrets in process.env so NextAuth internals also receive clean values
if (process.env.GOOGLE_CLIENT_ID) {
  process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID.trim();
}
if (process.env.GOOGLE_CLIENT_SECRET) {
  process.env.GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET.trim();
}
if (process.env.NEXTAUTH_SECRET) {
  process.env.NEXTAUTH_SECRET = process.env.NEXTAUTH_SECRET.trim();
}
if (process.env.AUTH_SECRET) {
  process.env.AUTH_SECRET = process.env.AUTH_SECRET.trim();
}

const handler = NextAuth(authOptions);

async function handleAuthRequest(
  req: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> }
) {
  const errorStore: OAuthCapturedError = {};
  const incomingUrl = new URL(req.url);
  const queryError = (
    incomingUrl.searchParams.get("oauth_error") ||
    incomingUrl.searchParams.get("error")
  )?.trim();
  const queryErrorDescription = (
    incomingUrl.searchParams.get("oauth_error_description") ||
    incomingUrl.searchParams.get("error_description")
  )?.trim();

  if (queryError) {
    errorStore.error = queryError;
  }
  if (queryErrorDescription) {
    errorStore.errorDescription = queryErrorDescription;
  }
  if (
    incomingUrl.pathname.includes("/callback/") &&
    (queryError || queryErrorDescription)
  ) {
    console.error("[NextAuth][callback-query-error]", {
      path: incomingUrl.pathname,
      error: queryError,
      error_description: queryErrorDescription,
    });
  }

  return oauthErrorStorage.run(errorStore, async () => {
    const response: Response = await handler(req, context);
    const location = response.headers.get("location");

    if (location) {
      try {
        const parsedLoc = new URL(location, req.url);
        if (parsedLoc.searchParams.has("error")) {
          if (errorStore.error) {
            parsedLoc.searchParams.set("oauth_error", errorStore.error);
          }
          if (errorStore.errorDescription) {
            parsedLoc.searchParams.set(
              "oauth_error_description",
              errorStore.errorDescription
            );
          }

          const headers = new Headers(response.headers);
          headers.set(
            "location",
            location.startsWith("/")
              ? `${parsedLoc.pathname}${parsedLoc.search}${parsedLoc.hash}`
              : parsedLoc.toString()
          );

          return new Response(response.body, {
            status: response.status,
            statusText: response.statusText,
            headers,
          });
        }
      } catch {
        // preserve original response if Location header cannot be parsed
      }
    }

    return response;
  });
}

export { handleAuthRequest as GET, handleAuthRequest as POST };

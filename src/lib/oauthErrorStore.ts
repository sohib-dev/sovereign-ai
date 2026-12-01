import { AsyncLocalStorage } from "node:async_hooks";

export interface OAuthCapturedError {
  code?: string;
  error?: string;
  errorDescription?: string;
}

export const oauthErrorStorage = new AsyncLocalStorage<OAuthCapturedError>();

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * Extracts the real OAuth `error` and `error_description` from NextAuth logger metadata
 * (including `OPError` instances thrown by `openid-client` during token exchange).
 */
export function extractOAuthErrorDetails(
  code: string,
  metadata: unknown
): OAuthCapturedError {
  const metaRecord = asRecord(metadata);
  const nestedError = metaRecord?.error ?? (metadata instanceof Error ? metadata : null);
  const errRecord = asRecord(nestedError);

  const errorClassName =
    nestedError instanceof Error && nestedError.name !== "Error"
      ? nestedError.name
      : undefined;

  const rawError =
    (typeof metaRecord?.error === "string" ? metaRecord.error : undefined) ||
    (typeof errRecord?.error === "string" ? errRecord.error : undefined) ||
    (typeof errRecord?.code === "string" ? errRecord.code : undefined) ||
    errorClassName ||
    code;

  const rawDescription =
    (typeof metaRecord?.error_description === "string"
      ? metaRecord.error_description
      : undefined) ||
    (typeof errRecord?.error_description === "string"
      ? errRecord.error_description
      : undefined) ||
    (nestedError instanceof Error ? nestedError.message : undefined) ||
    (typeof errRecord?.message === "string" ? errRecord.message : undefined) ||
    (typeof metaRecord?.message === "string" ? metaRecord.message : undefined) ||
    (typeof metadata === "string" ? metadata : undefined);

  return {
    code,
    error: rawError?.trim() || undefined,
    errorDescription: rawDescription?.trim() || undefined,
  };
}

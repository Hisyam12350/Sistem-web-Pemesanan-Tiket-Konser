import { cache } from "react";
import { cookies } from "next/headers";

export const AUTH_COOKIE_NAME = "ovation_token";

export const INTERNAL_ROLES = ["Admin", "SuperAdmin", "Scanner"] as const;
export type InternalRole = (typeof INTERNAL_ROLES)[number];

export interface SessionUser {
  id: number;
  username: string;
  email: string;
  role: InternalRole;
  created_at?: string;
}

/**
 * Resolve the Express backend base URL on the Next.js server.
 */
export function getApiBaseUrl(): string {
  return (
    process.env.API_BASE_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:5000"
  ).replace(/\/+$/, "");
}

/**
 * Type guard restricting portal access to internal staff roles only.
 */
export function isInternalRole(role: unknown): role is InternalRole {
  return (
    typeof role === "string" &&
    (INTERNAL_ROLES as readonly string[]).includes(role)
  );
}

/**
 * Map an authenticated internal user's role to their landing route.
 */
export function getRedirectPathByRole(role: InternalRole): string {
  return role === "Scanner" ? "/scanner/events" : "/admin/dashboard";
}

/**
 * Determine whether the incoming Next.js request arrived over HTTPS
 * (either directly or behind a TLS-terminating reverse proxy).
 * Prevents setting `Secure` cookies on local HTTP `next start` builds.
 */
export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();

  if (forwardedProto) {
    return forwardedProto === "https";
  }

  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Read the raw httpOnly JWT cookie on the Next.js server (memoized per request).
 * Must be called inside a dynamic boundary (e.g., <Suspense>) when cacheComponents is enabled.
 */
export const getServerAuthToken = cache(async (): Promise<string | null> => {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
});

/**
 * Read the httpOnly JWT cookie and validate it against GET /api/auth/me (memoized per request
 * so Layout and Page share a single backend auth verification call).
 * Must be called inside a dynamic boundary (e.g., <Suspense>) when cacheComponents is enabled.
 */
export const getServerSessionUser = cache(
  async (): Promise<SessionUser | null> => {
    const token = await getServerAuthToken();

    if (!token) {
      return null;
    }

    try {
      const response = await fetch(`${getApiBaseUrl()}/api/auth/me`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        return null;
      }

      const payload = (await response.json()) as {
        success?: boolean;
        data?: {
          id: number;
          username: string;
          email: string;
          role: string;
          created_at?: string;
        };
      };

      if (
        !payload.success ||
        !payload.data ||
        !isInternalRole(payload.data.role)
      ) {
        return null;
      }

      return {
        id: payload.data.id,
        username: payload.data.username,
        email: payload.data.email,
        role: payload.data.role,
        created_at: payload.data.created_at,
      };
    } catch {
      return null;
    }
  }
);

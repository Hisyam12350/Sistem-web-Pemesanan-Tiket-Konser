import { NextResponse } from "next/server";
import {
  getServerAuthToken,
  getServerSessionUser,
  type SessionUser,
} from "@/lib/auth";
import {
  extractExpressValidationMessage,
  type ExpressValidationEnvelope,
} from "@/lib/eventValidation";

export type AdminGuardResult =
  | { ok: true; token: string; user: SessionUser }
  | { ok: false; response: NextResponse };

/**
 * Ensures the caller holds a valid Admin or SuperAdmin session via httpOnly cookie.
 * Rejects unauthenticated requests (401 + sessionExpired: true) and Scanner accounts (403).
 */
export async function requireAdminBffSession(
  forbiddenMessage = "Akun Scanner tidak memiliki izin untuk aksi ini."
): Promise<AdminGuardResult> {
  const [token, user] = await Promise.all([
    getServerAuthToken(),
    getServerSessionUser(),
  ]);

  if (!token || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          sessionExpired: true,
          message:
            "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
        },
        { status: 401 }
      ),
    };
  }

  if (user.role !== "Admin" && user.role !== "SuperAdmin") {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: forbiddenMessage },
        { status: 403 }
      ),
    };
  }

  return { ok: true, token, user };
}

/**
 * Ensures the caller holds any valid internal portal session (Scanner, Admin, or SuperAdmin)
 * via the httpOnly JWT cookie. Rejects unauthenticated callers with 401 + sessionExpired: true.
 */
export async function requireInternalBffSession(
  forbiddenMessage = "Akun Anda tidak memiliki izin untuk mengakses Portal Gate Check-In."
): Promise<AdminGuardResult> {
  const [token, user] = await Promise.all([
    getServerAuthToken(),
    getServerSessionUser(),
  ]);

  if (!token || !user) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          sessionExpired: true,
          message:
            "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
        },
        { status: 401 }
      ),
    };
  }

  if (
    user.role !== "Scanner" &&
    user.role !== "Admin" &&
    user.role !== "SuperAdmin"
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, message: forbiddenMessage },
        { status: 403 }
      ),
    };
  }

  return { ok: true, token, user };
}

export function parsePositiveIntParam(raw: string | null | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) return null;
  return parsed;
}

/**
 * Strictly parses JSON numeric fields without coercing null, "", or booleans to 0/1.
 */
export function parseStrictNumber(val: unknown): number {
  if (
    val === null ||
    val === undefined ||
    typeof val === "boolean" ||
    (typeof val === "string" && val.trim() === "")
  ) {
    return Number.NaN;
  }
  return Number(val);
}

export function buildExpressErrorResponse(
  apiStatus: number,
  payload: ExpressValidationEnvelope & { duplicates?: string[] },
  fallbackMessage: string
): NextResponse {
  const validationMsg = extractExpressValidationMessage(payload.errors);
  const status = apiStatus >= 400 && apiStatus <= 599 ? apiStatus : 502;
  const body: Record<string, unknown> = {
    success: false,
    sessionExpired: status === 401,
    message:
      status === 429
        ? payload.message ||
          "Terlalu banyak permintaan ke server. Mohon tunggu beberapa saat lalu coba lagi."
        : validationMsg || payload.message || fallbackMessage,
  };

  if (Array.isArray(payload.duplicates) && payload.duplicates.length > 0) {
    body.duplicates = payload.duplicates;
  }

  return NextResponse.json(body, { status });
}

export function buildNetworkErrorResponse(
  error: unknown,
  fallbackMessage = "Gagal terhubung ke server API."
): NextResponse {
  const isTimeout = error instanceof Error && error.name === "TimeoutError";
  return NextResponse.json(
    {
      success: false,
      message: isTimeout
        ? "Koneksi ke server API melebihi batas waktu. Silakan coba lagi."
        : fallbackMessage,
    },
    { status: isTimeout ? 504 : 502 }
  );
}

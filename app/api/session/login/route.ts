import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getApiBaseUrl,
  getRedirectPathByRole,
  isHttpsRequest,
  isInternalRole,
} from "@/lib/auth";

interface LoginApiResponse {
  success?: boolean;
  message?: string;
  token?: string;
  user?: {
    id: number;
    username: string;
    email: string;
    role: string;
  };
  errors?: Record<string, string[] | undefined> | Array<{ message?: string }>;
}

/**
 * Extract the first human-readable validation message from Express Zod fieldErrors
 * (`{ email: ["..."], password: ["..."] }`) or array-style error payloads.
 */
function extractValidationMessage(
  errors: LoginApiResponse["errors"]
): string | undefined {
  if (!errors) return undefined;

  if (Array.isArray(errors)) {
    return errors.find((item) => typeof item?.message === "string")?.message;
  }

  if (typeof errors === "object") {
    for (const messages of Object.values(errors)) {
      if (Array.isArray(messages) && typeof messages[0] === "string") {
        return messages[0];
      }
    }
  }

  return undefined;
}

/**
 * BFF login handler: proxies credentials to Express POST /api/auth/login,
 * enforces internal role authorization, and stores the JWT in an httpOnly cookie.
 */
export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown };

  try {
    body = (await request.json()) as { email?: unknown; password?: unknown };
  } catch {
    return NextResponse.json(
      { success: false, message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    return NextResponse.json(
      { success: false, message: "Email dan kata sandi wajib diisi." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const data = (await apiResponse.json().catch(() => ({}))) as LoginApiResponse;

    if (!apiResponse.ok) {
      const firstValidationError = extractValidationMessage(data.errors);
      return NextResponse.json(
        {
          success: false,
          message:
            firstValidationError ||
            data.message ||
            "Gagal memverifikasi kredensial.",
        },
        { status: apiResponse.status }
      );
    }

    if (!data.token || !data.user) {
      return NextResponse.json(
        { success: false, message: "Respons autentikasi dari server tidak lengkap." },
        { status: 502 }
      );
    }

    if (!isInternalRole(data.user.role)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Akun Customer tidak memiliki akses ke Portal Internal. Gunakan akun petugas atau admin.",
        },
        { status: 403 }
      );
    }

    const redirectTo = getRedirectPathByRole(data.user.role);
    const response = NextResponse.json(
      {
        success: true,
        message: data.message || "Login berhasil.",
        user: {
          id: data.user.id,
          username: data.user.username,
          email: data.user.email,
          role: data.user.role,
        },
        redirectTo,
      },
      { status: 200 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, data.token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttpsRequest(request),
      path: "/",
      maxAge: 60 * 60 * 24,
    });

    return response;
  } catch (error) {
    const isTimeout =
      error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      {
        success: false,
        message: isTimeout
          ? "Server API tidak merespons tepat waktu. Silakan coba lagi."
          : "Tidak dapat terhubung ke server API. Pastikan backend Express berjalan.",
      },
      { status: isTimeout ? 504 : 503 }
    );
  }
}

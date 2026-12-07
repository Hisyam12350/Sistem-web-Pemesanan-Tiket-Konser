import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getApiBaseUrl,
  getServerAuthToken,
  isHttpsRequest,
} from "@/lib/auth";

interface ExpressPasswordResponse {
  success?: boolean;
  message?: string;
  token?: string;
  errors?: Record<string, string[] | undefined> | Array<{ message?: string }>;
}

function extractValidationMessage(
  errors: ExpressPasswordResponse["errors"]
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
 * BFF handler: proxies password rotation to Express PUT /api/auth/change-password
 * using the server-side httpOnly JWT cookie.
 */
export async function PUT(request: Request) {
  const token = await getServerAuthToken();

  if (!token) {
    return NextResponse.json(
      {
        success: false,
        sessionExpired: true,
        message: "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
      },
      { status: 401 }
    );
  }

  let body: { old_password?: unknown; new_password?: unknown };
  try {
    body = (await request.json()) as {
      old_password?: unknown;
      new_password?: unknown;
    };
  } catch {
    return NextResponse.json(
      { success: false, message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const oldPassword =
    typeof body.old_password === "string" ? body.old_password : "";
  const newPassword =
    typeof body.new_password === "string" ? body.new_password : "";

  if (!oldPassword || oldPassword.length > 200) {
    return NextResponse.json(
      { success: false, message: "Kata sandi saat ini tidak valid." },
      { status: 400 }
    );
  }

  if (
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Kata sandi baru minimal 8 karakter dan maksimal 72 byte (karakter non-ASCII/emoji memakan lebih dari 1 byte).",
      },
      { status: 400 }
    );
  }

  if (oldPassword === newPassword) {
    return NextResponse.json(
      {
        success: false,
        message: "Kata sandi baru harus berbeda dari kata sandi saat ini.",
      },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/auth/change-password`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressPasswordResponse;

    if (!apiResponse.ok || !payload.success) {
      const validationMsg = extractValidationMessage(payload.errors);
      const rawMessage = payload.message || "";
      // Express returns 401 for both wrong old password ("Password lama salah.")
      // and expired/invalid JWT ("Token tidak valid...", "Akun tidak ditemukan...").
      const isWrongOldPassword = rawMessage
        .toLowerCase()
        .includes("password lama");
      const sessionExpired = apiResponse.status === 401 && !isWrongOldPassword;

      return NextResponse.json(
        {
          success: false,
          sessionExpired,
          message:
            validationMsg ||
            payload.message ||
            "Gagal memperbarui kata sandi.",
        },
        { status: apiResponse.status || 500 }
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        message: payload.message || "Kata sandi berhasil diperbarui.",
      },
      { status: 200 }
    );

    // Perbarui cookie sesi dengan JWT baru (token_version terbaru) agar sesi aktif tidak ter-logout.
    if (typeof payload.token === "string" && payload.token.length > 0) {
      response.cookies.set(AUTH_COOKIE_NAME, payload.token, {
        httpOnly: true,
        sameSite: "lax",
        secure: isHttpsRequest(request),
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    }

    return response;
  } catch (error) {
    const isTimeout =
      error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      {
        success: false,
        message: isTimeout
          ? "Server API tidak merespons tepat waktu. Silakan coba lagi."
          : "Tidak dapat terhubung ke server API.",
      },
      { status: isTimeout ? 504 : 503 }
    );
  }
}

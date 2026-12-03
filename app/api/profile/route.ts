import { NextResponse } from "next/server";
import {
  getApiBaseUrl,
  getServerAuthToken,
  getServerSessionUser,
} from "@/lib/auth";

interface ExpressErrorPayload {
  success?: boolean;
  message?: string;
  data?: {
    id: number;
    username: string;
    email: string;
    role: string;
    created_at?: string;
  };
  errors?: Record<string, string[] | undefined> | Array<{ message?: string }>;
}

function extractValidationMessage(
  errors: ExpressErrorPayload["errors"]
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
 * BFF handler: updates the authenticated staff member's own username & email
 * via Express PUT /api/users/:id without exposing the httpOnly JWT to the client.
 */
export async function PUT(request: Request) {
  const [token, sessionUser] = await Promise.all([
    getServerAuthToken(),
    getServerSessionUser(),
  ]);

  if (!token || !sessionUser) {
    return NextResponse.json(
      {
        success: false,
        sessionExpired: true,
        message: "Sesi tidak valid atau telah berakhir. Silakan login kembali.",
      },
      { status: 401 }
    );
  }

  if (sessionUser.role === "Scanner") {
    return NextResponse.json(
      {
        success: false,
        message:
          "Akun Scanner tidak diizinkan mengubah username atau email resmi.",
      },
      { status: 403 }
    );
  }

  let body: { username?: unknown; email?: unknown };
  try {
    body = (await request.json()) as { username?: unknown; email?: unknown };
  } catch {
    return NextResponse.json(
      { success: false, message: "Format permintaan tidak valid." },
      { status: 400 }
    );
  }

  const username =
    typeof body.username === "string" ? body.username.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

  if (username.length < 3 || username.length > 50) {
    return NextResponse.json(
      { success: false, message: "Username harus terdiri dari 3–50 karakter." },
      { status: 400 }
    );
  }

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return NextResponse.json(
      { success: false, message: "Format email resmi tidak valid." },
      { status: 400 }
    );
  }

  // Send only fields that actually changed so unchanged columns are untouched.
  const updateBody: { username?: string; email?: string } = {};
  if (username !== sessionUser.username) {
    updateBody.username = username;
  }
  if (email !== sessionUser.email.toLowerCase()) {
    updateBody.email = email;
  }

  if (Object.keys(updateBody).length === 0) {
    return NextResponse.json(
      {
        success: true,
        message: "Tidak ada perubahan pada informasi akun.",
        data: sessionUser,
      },
      { status: 200 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/users/${sessionUser.id}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(updateBody),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressErrorPayload;

    if (!apiResponse.ok || !payload.success) {
      const validationMsg = extractValidationMessage(payload.errors);
      return NextResponse.json(
        {
          success: false,
          sessionExpired: apiResponse.status === 401,
          message:
            validationMsg ||
            payload.message ||
            "Gagal memperbarui informasi akun.",
        },
        { status: apiResponse.status || 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Data akun berhasil diperbarui.",
        data: payload.data,
      },
      { status: 200 }
    );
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

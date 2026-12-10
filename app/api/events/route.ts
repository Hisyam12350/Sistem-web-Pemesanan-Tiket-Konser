import { NextResponse } from "next/server";
import {
  getApiBaseUrl,
  getServerAuthToken,
  getServerSessionUser,
} from "@/lib/auth";
import {
  buildExpressEventRequestInit,
  extractExpressValidationMessage,
  parseEventFormData,
  type ExpressValidationEnvelope,
} from "@/lib/eventValidation";

/**
 * BFF handler: creates a new concert event via Express POST /api/events
 * (supports multipart banner upload and JSON fallback) using the httpOnly JWT cookie.
 */
export async function POST(request: Request) {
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

  if (sessionUser.role !== "Admin" && sessionUser.role !== "SuperAdmin") {
    return NextResponse.json(
      {
        success: false,
        message: "Hanya Admin atau SuperAdmin yang memiliki izin untuk membuat event.",
      },
      { status: 403 }
    );
  }

  let incomingFormData: FormData;
  try {
    incomingFormData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload form event tidak valid." },
      { status: 400 }
    );
  }

  const parsed = parseEventFormData(incomingFormData);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, message: parsed.message },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/events`,
      buildExpressEventRequestInit("POST", token, parsed.data)
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      const validationMsg = extractExpressValidationMessage(payload.errors);
      return NextResponse.json(
        {
          success: false,
          sessionExpired: apiResponse.status === 401,
          message:
            validationMsg ||
            payload.message ||
            "Gagal membuat event konser baru.",
        },
        { status: apiResponse.status || 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Event konser berhasil dibuat.",
        data: payload.data,
      },
      { status: 201 }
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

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

interface ExpressDeleteEventPayload {
  success?: boolean;
  message?: string;
  data?: unknown;
}

/**
 * BFF handler: updates an existing concert event via Express PUT /api/events/:id
 * (supports multipart banner replacement, keeping existing banner, or clearing banner to null).
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        message: "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengubah event.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(parsedId) || parsedId <= 0) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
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
      `${getApiBaseUrl()}/api/events/${id}`,
      buildExpressEventRequestInit("PUT", token, parsed.data)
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
            "Gagal memperbarui event konser.",
        },
        { status: apiResponse.status || 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Event konser berhasil diperbarui.",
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

/**
 * BFF handler: proxies event deletion to Express DELETE /api/events/:id
 * using the server-side httpOnly JWT cookie and enforcing Admin/SuperAdmin access.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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
        message: "Hanya Admin atau SuperAdmin yang memiliki izin untuk menghapus event.",
      },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  const parsedId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(parsedId) || parsedId <= 0) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/events/${id}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressDeleteEventPayload;

    if (!apiResponse.ok || !payload.success) {
      return NextResponse.json(
        {
          success: false,
          sessionExpired: apiResponse.status === 401,
          message: payload.message || "Gagal menghapus event konser.",
        },
        { status: apiResponse.status || 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Event berhasil dihapus.",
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

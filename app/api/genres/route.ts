import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import { validateGenrePayload } from "@/lib/masterDataValidation";

/**
 * BFF handler: creates a new music genre via Express POST /api/genres.
 * Only Admin / SuperAdmin are allowed.
 */
export async function POST(request: Request) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk menambah genre musik."
  );
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload JSON genre musik tidak valid." },
      { status: 400 }
    );
  }

  const parsed = validateGenrePayload(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, message: parsed.message },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/genres`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify(parsed.data),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal menambahkan genre musik baru."
      );
    }

    if (!payload.data || typeof payload.data !== "object") {
      return NextResponse.json(
        {
          success: false,
          message: "Respons server API tidak menyertakan data genre yang dibuat.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Genre musik berhasil ditambahkan.",
        data: payload.data,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menambah genre musik."
    );
  }
}

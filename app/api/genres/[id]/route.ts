import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import {
  MAX_PG_INT,
  validateGenrePayload,
} from "@/lib/masterDataValidation";

/**
 * BFF handler: updates an existing music genre via Express PUT /api/genres/:id.
 * Trims `nama_genre` and normalizes blank `deskripsi` to `null`.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengubah genre musik."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const genreId = parsePositiveIntParam(id);
  if (!genreId || genreId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID genre musik tidak valid." },
      { status: 400 }
    );
  }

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
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/genres/${genreId}`, {
      method: "PUT",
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
        "Gagal memperbarui genre musik."
      );
    }

    if (!payload.data || typeof payload.data !== "object") {
      return NextResponse.json(
        {
          success: false,
          message: "Genre musik tidak ditemukan atau sudah dihapus.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Genre musik berhasil diperbarui.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memperbarui genre musik."
    );
  }
}

/**
 * BFF handler: deletes a music genre via Express DELETE /api/genres/:id.
 * Surfaces Express 409 Conflict clearly when the genre is still used by events.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk menghapus genre musik."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const genreId = parsePositiveIntParam(id);
  if (!genreId || genreId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID genre musik tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/genres/${genreId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${auth.token}`,
      },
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
        "Gagal menghapus genre musik."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Genre musik berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menghapus genre musik."
    );
  }
}

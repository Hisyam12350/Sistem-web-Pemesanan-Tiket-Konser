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
  validateVenueTypePayload,
} from "@/lib/masterDataValidation";

/**
 * BFF handler: updates an existing venue type via Express PUT /api/venue-types/:id.
 * Trims `nama_tipe`, normalizes blank `deskripsi`/`ikon` to `null`, and validates `ICON_SLUG_REGEX`.
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengubah tipe tempat."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const venueTypeId = parsePositiveIntParam(id);
  if (!venueTypeId || venueTypeId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID tipe tempat tidak valid." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Format payload JSON tipe tempat tidak valid.",
      },
      { status: 400 }
    );
  }

  const parsed = validateVenueTypePayload(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, message: parsed.message },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/venue-types/${venueTypeId}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify(parsed.data),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memperbarui tipe tempat."
      );
    }

    if (!payload.data || typeof payload.data !== "object") {
      return NextResponse.json(
        {
          success: false,
          message: "Tipe tempat tidak ditemukan atau sudah dihapus.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Tipe tempat berhasil diperbarui.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memperbarui tipe tempat."
    );
  }
}

/**
 * BFF handler: deletes a venue type via Express DELETE /api/venue-types/:id.
 * Surfaces Express 409 Conflict clearly when the type is still used by venues.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk menghapus tipe tempat."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const venueTypeId = parsePositiveIntParam(id);
  if (!venueTypeId || venueTypeId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID tipe tempat tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/venue-types/${venueTypeId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${auth.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal menghapus tipe tempat."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Tipe tempat berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menghapus tipe tempat."
    );
  }
}

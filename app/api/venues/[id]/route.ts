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
  buildExpressVenueRequestInit,
  MAX_PG_INT,
  parseVenueFormData,
} from "@/lib/venueValidation";

/**
 * BFF handler: updates an existing venue via Express PUT /api/venues/:id
 * (supports multipart photo replacement, external `gambar_url`, deleting photo via `gambar_url: null`,
 * and facility metadata: jumlah_gerbang, denah_url, layout_zones).
 */
export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengubah venue."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const venueId = parsePositiveIntParam(id);
  if (!venueId || venueId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID venue tidak valid." },
      { status: 400 }
    );
  }

  let incomingFormData: FormData;
  try {
    incomingFormData = await request.formData();
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload form venue tidak valid." },
      { status: 400 }
    );
  }

  const parsed = parseVenueFormData(incomingFormData);
  if (!parsed.ok) {
    return NextResponse.json(
      { success: false, message: parsed.message },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/venues/${venueId}`,
      buildExpressVenueRequestInit("PUT", auth.token, parsed.data)
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memperbarui data tempat konser."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Data tempat konser berhasil diperbarui.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memperbarui venue."
    );
  }
}

/**
 * BFF handler: deletes a venue via Express DELETE /api/venues/:id.
 * Surfaces Express 409 conflict clearly when the venue is still referenced by events.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk menghapus venue."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const venueId = parsePositiveIntParam(id);
  if (!venueId || venueId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID venue tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/venues/${venueId}`, {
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
        "Gagal menghapus tempat konser."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Tempat konser berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menghapus venue."
    );
  }
}

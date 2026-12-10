import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

/**
 * BFF DELETE /api/seats/[id]
 * Deletes a single available seat via Express DELETE /api/seats/:id.
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk menghapus kursi."
  );
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const seatId = parsePositiveIntParam(id);
  if (!seatId) {
    return NextResponse.json(
      { success: false, message: "ID kursi tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/seats/${seatId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${guard.token}`,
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
        "Gagal menghapus kursi."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Kursi berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

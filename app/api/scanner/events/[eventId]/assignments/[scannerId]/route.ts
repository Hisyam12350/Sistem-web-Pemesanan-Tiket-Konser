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
 * BFF DELETE /api/scanner/events/[eventId]/assignments/[scannerId]
 */
export async function DELETE(
  _request: Request,
  context: { params: Promise<{ eventId: string; scannerId: string }> }
) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk mencabut penugasan scanner."
  );
  if (!guard.ok) return guard.response;

  const { eventId, scannerId } = await context.params;
  const parsedEventId = parsePositiveIntParam(eventId);
  const parsedScannerId = parsePositiveIntParam(scannerId);

  if (!parsedEventId || !parsedScannerId) {
    return NextResponse.json(
      { success: false, message: "ID event atau ID scanner tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${parsedEventId}/assignments/${parsedScannerId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${guard.token}`,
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
        "Gagal mencabut penugasan scanner."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Penugasan petugas scanner berhasil dicabut.",
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

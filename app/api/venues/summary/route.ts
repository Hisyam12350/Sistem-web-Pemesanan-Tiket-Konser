import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

/**
 * BFF handler: returns aggregate venue catalog summary (total_venues, max_capacity,
 * by_type KPI counts + sample names, unique cities) from Express GET /api/venues/summary.
 */
export async function GET() {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin untuk mengakses ringkasan venue."
  );
  if (!auth.ok) return auth.response;

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/venues/summary`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat ringkasan katalog tempat konser."
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memuat ringkasan venue."
    );
  }
}

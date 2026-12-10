import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import { normalizeUsersSummary } from "@/lib/userValidation";

/**
 * BFF GET /api/users/summary
 * Returns PostgreSQL-aggregated user KPI counts by role and last 7 days registrations.
 */
export async function GET() {
  const guard = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin membaca ringkasan pengguna."
  );
  if (!guard.ok) return guard.response;

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/users/summary`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${guard.token}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (
      !apiResponse.ok ||
      !payload.success ||
      !payload.data ||
      typeof payload.data !== "object" ||
      Array.isArray(payload.data)
    ) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat ringkasan pengguna."
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: normalizeUsersSummary(payload.data),
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memuat ringkasan pengguna."
    );
  }
}

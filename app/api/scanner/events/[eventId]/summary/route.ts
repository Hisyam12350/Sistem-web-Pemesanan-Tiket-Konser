import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireInternalBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import { parseGateSummaryPayload } from "@/lib/scannerEvents";
import { MAX_PG_INT } from "@/lib/userValidation";

/**
 * BFF GET /api/scanner/events/[eventId]/summary
 * Proxies Express GET /api/scanner/events/:eventId/summary for live gate counter
 * and per-category check-in breakdown resynchronization.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const guard = await requireInternalBffSession(
    "Anda tidak memiliki izin untuk mengakses ringkasan gate event."
  );
  if (!guard.ok) return guard.response;

  const { eventId } = await context.params;
  const parsedEventId = parsePositiveIntParam(eventId);
  if (!parsedEventId || parsedEventId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${parsedEventId}/summary`,
      {
        method: "GET",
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
        "Gagal memuat ringkasan check-in gate event."
      );
    }

    const parsed = parseGateSummaryPayload(payload);
    if (!parsed) {
      return NextResponse.json(
        {
          success: false,
          message: "Format respons ringkasan gate event dari server tidak valid.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        data: {
          event: parsed.event,
          categories: parsed.categories,
          my_scanned_count: parsed.myScannedCount,
        },
        checkin_window: parsed.checkinWindow,
        server_time: parsed.serverNowIso,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menyegarkan ringkasan gate."
    );
  }
}

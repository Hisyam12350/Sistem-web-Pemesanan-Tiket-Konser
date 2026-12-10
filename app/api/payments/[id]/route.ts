import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import { MAX_PG_INT } from "@/lib/orderValidation";

/**
 * BFF handler: fetches full order detail (order, items + seats, payments, tickets)
 * and triggers live Midtrans status auto-sync for pending orders via Express GET /api/payments/:orderId.
 * Uses `[id]` dynamic segment name to match sibling `[id]/mark-refunded`.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin melihat detail pembayaran order."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const orderId = parsePositiveIntParam(id);
  if (!orderId || orderId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID order tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/payments/${orderId}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${auth.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat detail pembayaran & tiket order."
      );
    }

    if (
      !payload.data ||
      typeof payload.data !== "object" ||
      Array.isArray(payload.data) ||
      !("order" in payload.data)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Data detail pembayaran order tidak ditemukan.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Status pembayaran.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memeriksa status pembayaran."
    );
  }
}

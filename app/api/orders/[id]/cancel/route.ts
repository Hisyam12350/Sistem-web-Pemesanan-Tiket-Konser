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
 * BFF handler: cancels a pending order via Express POST /api/orders/:id/cancel
 * (also cancels any pending Midtrans transaction on best-effort basis).
 */
export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin membatalkan order."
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
      `${getApiBaseUrl()}/api/orders/${orderId}/cancel`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${auth.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal membatalkan order."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Order berhasil dibatalkan.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat membatalkan order."
    );
  }
}

import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import {
  extractExpressValidationMessage,
  type ExpressValidationEnvelope,
} from "@/lib/eventValidation";
import {
  MAX_ADMIN_NOTE_LENGTH,
  MAX_PG_INT,
  MAX_REFUND_REFERENCE_LENGTH,
} from "@/lib/orderValidation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin memproses refund."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const paymentId = parsePositiveIntParam(id);
  if (!paymentId || paymentId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID pembayaran tidak valid." },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const refundReference =
    typeof body?.refund_reference === "string"
      ? body.refund_reference.trim()
      : "";
  const refundNote =
    typeof body?.refund_note === "string" ? body.refund_note.trim() : "";

  if (refundReference.length > MAX_REFUND_REFERENCE_LENGTH) {
    return NextResponse.json(
      {
        success: false,
        message: `Nomor referensi refund maksimal ${MAX_REFUND_REFERENCE_LENGTH} karakter.`,
      },
      { status: 400 }
    );
  }

  if (refundNote.length > MAX_ADMIN_NOTE_LENGTH) {
    return NextResponse.json(
      {
        success: false,
        message: `Catatan refund maksimal ${MAX_ADMIN_NOTE_LENGTH} karakter.`,
      },
      { status: 400 }
    );
  }

  try {
    const apiRes = await fetch(
      `${getApiBaseUrl()}/api/payments/${paymentId}/mark-refunded`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({
          mode: body?.mode === "hybrid" ? "hybrid" : "manual",
          refund_reference: refundReference || null,
          refund_note: refundNote || null,
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      }
    );

    const payload = (await apiRes
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope &
      Record<string, unknown>;

    if (!apiRes.ok || !payload.success) {
      const status = apiRes.status || 500;
      const validationMsg = extractExpressValidationMessage(payload.errors);
      const fallbackMessage =
        status === 429
          ? "Terlalu banyak permintaan ke server. Mohon tunggu beberapa saat lalu coba lagi."
          : "Gagal menyelesaikan proses Needs Refund.";
      return NextResponse.json(
        {
          ...payload,
          success: false,
          message: validationMsg || payload.message || fallbackMessage,
          sessionExpired: status === 401,
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        ...payload,
        success: true,
        sessionExpired: false,
      },
      { status: 200 }
    );
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError";
    return NextResponse.json(
      {
        success: false,
        requires_manual_fallback: true,
        message: isTimeout
          ? "Server API / Midtrans tidak merespons tepat waktu."
          : "Tidak dapat terhubung ke server API.",
      },
      { status: isTimeout ? 504 : 502 }
    );
  }
}

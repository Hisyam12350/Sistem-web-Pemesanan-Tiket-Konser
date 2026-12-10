import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import { MAX_ADMIN_NOTE_LENGTH, MAX_PG_INT } from "@/lib/orderValidation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin menolak refund."
  );
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const refundId = parsePositiveIntParam(id);
  if (!refundId || refundId > MAX_PG_INT) {
    return NextResponse.json(
      { success: false, message: "ID pengajuan refund tidak valid." },
      { status: 400 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const adminNote =
    typeof body?.admin_note === "string" ? body.admin_note.trim() : "";

  if (adminNote.length < 3) {
    return NextResponse.json(
      { success: false, message: "Alasan penolakan minimal 3 karakter." },
      { status: 400 }
    );
  }

  if (adminNote.length > MAX_ADMIN_NOTE_LENGTH) {
    return NextResponse.json(
      {
        success: false,
        message: `Alasan penolakan maksimal ${MAX_ADMIN_NOTE_LENGTH} karakter.`,
      },
      { status: 400 }
    );
  }

  try {
    const apiRes = await fetch(
      `${getApiBaseUrl()}/api/refunds/${refundId}/reject`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ admin_note: adminNote }),
        cache: "no-store",
        signal: AbortSignal.timeout(10000),
      }
    );

    const payload = (await apiRes
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope &
      Record<string, unknown>;

    if (!apiRes.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiRes.status,
        payload,
        "Gagal menolak pengajuan refund."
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
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat menolak refund."
    );
  }
}

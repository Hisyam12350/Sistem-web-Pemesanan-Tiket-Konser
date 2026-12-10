import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

export async function GET(request: Request) {
  const auth = await requireAdminBffSession(
    "Hanya Admin atau SuperAdmin yang memiliki izin melihat daftar refund."
  );
  if (!auth.ok) return auth.response;

  const incomingUrl = new URL(request.url);
  const qs = new URLSearchParams();
  for (const key of ["status", "q", "page", "limit"]) {
    const val = incomingUrl.searchParams.get(key);
    if (val) qs.set(key, val);
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  try {
    const apiRes = await fetch(`${getApiBaseUrl()}/api/refunds${suffix}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${auth.token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    const payload = (await apiRes
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope &
      Record<string, unknown>;

    if (!apiRes.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiRes.status,
        payload,
        "Gagal memuat daftar pengajuan refund."
      );
    }

    return NextResponse.json(
      {
        ...payload,
        sessionExpired: false,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memuat daftar refund."
    );
  }
}

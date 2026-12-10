import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parseStrictNumber,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

/**
 * BFF POST /api/seats/generate
 * Proxies bulk seat creation to Express POST /api/seats/generate (max 500 seats per request).
 */
export async function POST(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk generate kursi."
  );
  if (!guard.ok) return guard.response;

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Format payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const kategoriId = parseStrictNumber(body.kategori_id);
  const jumlah = parseStrictNumber(body.jumlah);
  const prefix = typeof body.prefix === "string" ? body.prefix.trim() : "";
  const startNumber =
    body.start_number !== undefined &&
    body.start_number !== null &&
    body.start_number !== ""
      ? parseStrictNumber(body.start_number)
      : 1;

  if (!Number.isInteger(kategoriId) || kategoriId <= 0) {
    return NextResponse.json(
      { success: false, message: "Kategori target tidak valid." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > 500) {
    return NextResponse.json(
      {
        success: false,
        message: "Jumlah kursi harus bilangan bulat antara 1 hingga 500.",
      },
      { status: 400 }
    );
  }
  if (prefix.length > 10) {
    return NextResponse.json(
      { success: false, message: "Prefix kode kursi maksimal 10 karakter." },
      { status: 400 }
    );
  }
  if (!Number.isInteger(startNumber) || startNumber < 1) {
    return NextResponse.json(
      {
        success: false,
        message: "Nomor mulai (start_number) harus bilangan bulat minimal 1.",
      },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/seats/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guard.token}`,
      },
      body: JSON.stringify({
        kategori_id: kategoriId,
        jumlah,
        prefix,
        start_number: startNumber,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const payload = (await apiResponse.json().catch(() => ({}))) as
      ExpressValidationEnvelope & { duplicates?: string[] };

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal generate kursi massal."
      );
    }

    const createdCount = Array.isArray(payload.data)
      ? payload.data.length
      : jumlah;

    return NextResponse.json(
      {
        success: true,
        message: payload.message || `${createdCount} kursi berhasil dibuat.`,
        data: payload.data,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

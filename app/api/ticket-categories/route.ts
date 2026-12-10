import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  parseStrictNumber,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import { normalizeTicketCategory } from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

/**
 * BFF GET /api/ticket-categories?event_id=...
 */
export async function GET(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk mengakses daftar kategori tiket ini."
  );
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const eventId = parsePositiveIntParam(searchParams.get("event_id"));
  if (!eventId) {
    return NextResponse.json(
      { success: false, message: "Parameter event_id tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/ticket-categories?event_id=${eventId}`,
      {
        method: "GET",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat daftar kategori tiket."
      );
    }

    const list = Array.isArray(payload.data)
      ? payload.data.map(normalizeTicketCategory)
      : [];

    return NextResponse.json(
      { success: true, data: list },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

/**
 * BFF POST /api/ticket-categories
 */
export async function POST(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk menambah kategori tiket."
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

  const eventId = parseStrictNumber(body.event_id);
  const namaKategori =
    typeof body.nama_kategori === "string" ? body.nama_kategori.trim() : "";
  const harga = parseStrictNumber(body.harga);
  const kuotaTotal = parseStrictNumber(body.kuota_total);
  const rawTipeKursi =
    body.tipe_kursi === undefined || body.tipe_kursi === null || body.tipe_kursi === ""
      ? "numbered"
      : String(body.tipe_kursi);
  const rawDeskripsiGate =
    typeof body.deskripsi_gate === "string" ? body.deskripsi_gate.trim() : "";
  const deskripsiGate = rawDeskripsiGate.length > 0 ? rawDeskripsiGate : null;

  if (!Number.isInteger(eventId) || eventId <= 0) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
    );
  }
  if (!namaKategori || namaKategori.length > 100) {
    return NextResponse.json(
      {
        success: false,
        message: "Nama kategori wajib diisi dan maksimal 100 karakter.",
      },
      { status: 400 }
    );
  }
  if (!Number.isFinite(harga) || harga < 0) {
    return NextResponse.json(
      { success: false, message: "Harga tiket harus berupa angka >= 0." },
      { status: 400 }
    );
  }
  if (
    !Number.isInteger(kuotaTotal) ||
    kuotaTotal <= 0 ||
    kuotaTotal > 2147483647
  ) {
    return NextResponse.json(
      {
        success: false,
        message: "Kuota total harus berupa bilangan bulat antara 1 hingga 2.147.483.647.",
      },
      { status: 400 }
    );
  }
  if (rawTipeKursi !== "numbered" && rawTipeKursi !== "standing") {
    return NextResponse.json(
      {
        success: false,
        message: "Tipe kursi harus bernilai 'numbered' atau 'standing'.",
      },
      { status: 400 }
    );
  }
  if (deskripsiGate && deskripsiGate.length > 255) {
    return NextResponse.json(
      {
        success: false,
        message: "Keterangan akses gate maksimal 255 karakter.",
      },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/ticket-categories`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${guard.token}`,
        },
        body: JSON.stringify({
          event_id: eventId,
          nama_kategori: namaKategori,
          harga,
          kuota_total: kuotaTotal,
          tipe_kursi: rawTipeKursi,
          deskripsi_gate: deskripsiGate,
        }),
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
        "Gagal menambahkan kategori tiket."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Kategori tiket berhasil ditambahkan.",
        data: payload.data
          ? normalizeTicketCategory(
              payload.data as Parameters<typeof normalizeTicketCategory>[0]
            )
          : null,
      },
      { status: 201 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

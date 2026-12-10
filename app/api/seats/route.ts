import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireAdminBffSession,
} from "@/lib/bffAuth";
import type { SeatItem, SeatStatus } from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

interface RawSeatRecord {
  id: number | string;
  kategori_id: number | string;
  nomor_kursi: string;
  status_kursi: string;
  locked_until?: string | null;
  locked_by_me?: boolean;
  created_at?: string;
}

function normalizeSeat(raw: RawSeatRecord): SeatItem {
  const status: SeatStatus =
    raw.status_kursi === "booked" || raw.status_kursi === "locked"
      ? raw.status_kursi
      : "available";
  return {
    id: Number(raw.id),
    kategori_id: Number(raw.kategori_id),
    nomor_kursi: String(raw.nomor_kursi ?? ""),
    status_kursi: status,
    locked_until: raw.locked_until ?? null,
    locked_by_me: Boolean(raw.locked_by_me),
    created_at: raw.created_at,
  };
}

/**
 * BFF GET /api/seats?kategori_id=...
 */
export async function GET(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk mengakses denah kursi."
  );
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const kategoriId = parsePositiveIntParam(searchParams.get("kategori_id"));
  if (!kategoriId) {
    return NextResponse.json(
      { success: false, message: "Parameter kategori_id tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/seats?kategori_id=${kategoriId}`,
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
        "Gagal memuat daftar kursi."
      );
    }

    const seats = Array.isArray(payload.data)
      ? (payload.data as RawSeatRecord[]).map(normalizeSeat)
      : [];

    return NextResponse.json({ success: true, data: seats }, { status: 200 });
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

/**
 * BFF DELETE /api/seats
 * Proxies bulk deletion of available seats to Express DELETE /api/seats (max 500 seats).
 */
export async function DELETE(request: Request) {
  const guard = await requireAdminBffSession(
    "Akun Scanner tidak memiliki izin untuk menghapus kursi."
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

  if (!Array.isArray(body.seat_ids) || body.seat_ids.length === 0) {
    return NextResponse.json(
      { success: false, message: "Pilih minimal satu kursi untuk dihapus." },
      { status: 400 }
    );
  }

  const seatIds = Array.from(
    new Set(
      body.seat_ids
        .filter((id) => typeof id !== "boolean" && id !== null && id !== "")
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  );

  if (seatIds.length === 0) {
    return NextResponse.json(
      { success: false, message: "Daftar ID kursi tidak valid." },
      { status: 400 }
    );
  }

  if (seatIds.length > 500) {
    return NextResponse.json(
      {
        success: false,
        message: "Maksimal 500 kursi dapat dihapus sekaligus per permintaan.",
      },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/seats`, {
      method: "DELETE",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guard.token}`,
      },
      body: JSON.stringify({ seat_ids: seatIds }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as ExpressValidationEnvelope;

    if (!apiResponse.ok || !payload.success) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal menghapus kursi."
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Kursi berhasil dihapus.",
        data: payload.data,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

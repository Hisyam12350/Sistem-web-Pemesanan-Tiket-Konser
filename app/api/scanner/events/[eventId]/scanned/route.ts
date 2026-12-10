import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireInternalBffSession,
} from "@/lib/bffAuth";
import { MAX_PG_INT } from "@/lib/userValidation";
import type {
  ScannedTicketItem,
  ScannedTicketsPagination,
} from "@/lib/eventDetail";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";

interface RawScannedRow {
  id: number | string;
  kode_unik: string;
  buyer_name?: string | null;
  buyer?: { username?: string | null } | null;
  status_tiket?: string;
  scanned_at?: string | null;
  scanned_by?: number | string | null;
  users?: { username?: string | null } | null;
  order_item_seats?: {
    seats?: {
      id?: number | string | null;
      nomor_kursi?: string | null;
      ticket_categories?: {
        id?: number | string | null;
        nama_kategori?: string | null;
      } | null;
    } | null;
  } | null;
}

interface RawScannedResponse extends ExpressValidationEnvelope {
  pagination?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

function normalizeScannedRow(row: RawScannedRow): ScannedTicketItem {
  const seat = row.order_item_seats?.seats;
  const cat = seat?.ticket_categories;

  return {
    id: Number(row.id),
    kode_unik: String(row.kode_unik ?? ""),
    buyer_name: row.buyer_name ?? row.buyer?.username ?? null,
    status_tiket: String(row.status_tiket ?? "scanned"),
    scanned_at: row.scanned_at ?? null,
    scanned_by:
      row.scanned_by !== null && row.scanned_by !== undefined
        ? Number(row.scanned_by)
        : null,
    scanner_username: row.users?.username ?? null,
    kategori_id:
      cat?.id !== null && cat?.id !== undefined ? Number(cat.id) : null,
    nama_kategori: cat?.nama_kategori || "-",
    seat_id:
      seat?.id !== null && seat?.id !== undefined ? Number(seat.id) : null,
    nomor_kursi: seat?.nomor_kursi ?? null,
  };
}

/**
 * BFF GET /api/scanner/events/[eventId]/scanned?page=1&limit=20&q=...&format=json|csv
 * Supports server-side search (?q=) and full CSV export (?format=csv, up to 10,000 rows).
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ eventId: string }> }
) {
  const guard = await requireInternalBffSession(
    "Anda tidak memiliki izin untuk mengakses rekap check-in event."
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

  const { searchParams } = new URL(request.url);
  const rawPage = searchParams.get("page");
  const rawLimit = searchParams.get("limit");
  const rawQ = searchParams.get("q")?.trim() ?? "";
  const rawFormat = searchParams.get("format")?.trim().toLowerCase();
  const isCsv = rawFormat === "csv";

  const parsedPage = rawPage ? parsePositiveIntParam(rawPage) ?? 1 : 1;
  const page = Math.min(100_000, Math.max(1, parsedPage));
  const parsedLimit = rawLimit ? parsePositiveIntParam(rawLimit) ?? 20 : 20;
  const limit = Math.min(100, Math.max(1, parsedLimit));

  const upstreamParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (rawQ) {
    upstreamParams.set("q", rawQ.slice(0, 100));
  }
  if (isCsv) {
    upstreamParams.set("format", "csv");
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${parsedEventId}/scanned?${upstreamParams.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${guard.token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(isCsv ? 20000 : 10000),
      }
    );

    if (isCsv) {
      if (!apiResponse.ok) {
        const payload = (await apiResponse
          .json()
          .catch(() => ({}))) as ExpressValidationEnvelope;
        return buildExpressErrorResponse(
          apiResponse.status,
          payload,
          "Gagal mengekspor CSV rekap check-in."
        );
      }

      const csvText = await apiResponse.text();
      const withBom = csvText.startsWith("\uFEFF") ? csvText : `\uFEFF${csvText}`;

      return new NextResponse(withBom, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="scanned-event-${parsedEventId}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as RawScannedResponse;

    if (!apiResponse.ok || !payload.success || !Array.isArray(payload.data)) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat rekap tiket check-in."
      );
    }

    const items: ScannedTicketItem[] = (payload.data as RawScannedRow[])
      .filter(
        (row): row is RawScannedRow =>
          Boolean(row) && typeof row === "object" && !Array.isArray(row)
      )
      .map(normalizeScannedRow)
      .filter((item) => Number.isSafeInteger(item.id) && item.id > 0);

    const total = Math.max(
      0,
      Math.trunc(Number(payload.pagination?.total ?? items.length) || 0)
    );
    const totalPages = Math.max(
      1,
      Math.trunc(
        Number(payload.pagination?.totalPages ?? Math.ceil(total / limit)) || 1
      )
    );
    const pagination: ScannedTicketsPagination = {
      page: Math.max(
        1,
        Math.trunc(Number(payload.pagination?.page ?? page) || page)
      ),
      limit: Math.min(
        100,
        Math.max(1, Math.trunc(Number(payload.pagination?.limit ?? limit) || limit))
      ),
      total,
      totalPages,
    };

    return NextResponse.json(
      {
        success: true,
        data: items,
        pagination,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

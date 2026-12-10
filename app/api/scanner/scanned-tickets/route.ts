import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildExpressErrorResponse,
  buildNetworkErrorResponse,
  parsePositiveIntParam,
  requireInternalBffSession,
} from "@/lib/bffAuth";
import type { ExpressValidationEnvelope } from "@/lib/eventValidation";
import type {
  MyScannedTicketItem,
  MyScannedTicketsPagination,
} from "@/lib/scannerTypes";
import { MAX_PG_INT } from "@/lib/userValidation";

interface RawMyScanRow {
  id: number | string;
  kode_unik?: string;
  buyer_name?: string | null;
  buyer?: { username?: string | null } | null;
  status_tiket?: string;
  scanned_at?: string | null;
  order_item_seats?: {
    seats?: {
      id?: number | string | null;
      nomor_kursi?: string | null;
      ticket_categories?: {
        id?: number | string | null;
        nama_kategori?: string | null;
      } | null;
    } | null;
    order_items?: {
      orders?: {
        id?: number | string | null;
        nama_event?: string | null;
        waktu_event?: string | null;
      } | null;
    } | null;
  } | null;
}

interface RawMyScansResponse extends ExpressValidationEnvelope {
  pagination?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

function normalizeMyScanRow(row: RawMyScanRow): MyScannedTicketItem {
  const seat = row.order_item_seats?.seats;
  const cat = seat?.ticket_categories;
  const ev = row.order_item_seats?.order_items?.orders;

  return {
    id: Number(row.id),
    kode_unik: String(row.kode_unik ?? ""),
    buyer_name: row.buyer_name ?? row.buyer?.username ?? null,
    status_tiket: String(row.status_tiket ?? "scanned"),
    scanned_at: row.scanned_at ?? null,
    event_id: ev?.id !== null && ev?.id !== undefined ? Number(ev.id) : null,
    nama_event: ev?.nama_event || "Event tidak diketahui",
    waktu_event: ev?.waktu_event ?? null,
    kategori_id:
      cat?.id !== null && cat?.id !== undefined ? Number(cat.id) : null,
    nama_kategori: cat?.nama_kategori || "-",
    seat_id:
      seat?.id !== null && seat?.id !== undefined ? Number(seat.id) : null,
    nomor_kursi: seat?.nomor_kursi ?? null,
  };
}

/**
 * BFF GET /api/scanner/scanned-tickets?page=1&limit=20&event_id=&q=&format=json|csv
 * Proxies personal scan history with optional server-side event filter, search, & CSV export.
 */
export async function GET(request: Request) {
  const guard = await requireInternalBffSession(
    "Anda tidak memiliki izin untuk membaca riwayat pemindaian tiket."
  );
  if (!guard.ok) return guard.response;

  const { searchParams } = new URL(request.url);
  const rawPage = searchParams.get("page");
  const rawLimit = searchParams.get("limit");
  const rawEventId = searchParams.get("event_id")?.trim() || null;
  const rawQ = searchParams.get("q")?.trim() ?? "";
  const rawFormat = searchParams.get("format")?.trim().toLowerCase();
  const isCsv = rawFormat === "csv";

  let eventIdFilter: number | null = null;
  if (rawEventId !== null) {
    const parsedEventId = parsePositiveIntParam(rawEventId);
    if (!parsedEventId || parsedEventId > MAX_PG_INT) {
      return NextResponse.json(
        { success: false, message: "Parameter event_id tidak valid." },
        { status: 400 }
      );
    }
    eventIdFilter = parsedEventId;
  }

  const parsedPage = rawPage ? parsePositiveIntParam(rawPage) ?? 1 : 1;
  const page = Math.min(100_000, Math.max(1, parsedPage));
  const parsedLimit = rawLimit ? parsePositiveIntParam(rawLimit) ?? 20 : 20;
  const limit = Math.min(100, Math.max(1, parsedLimit));

  const upstreamParams = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (eventIdFilter !== null) {
    upstreamParams.set("event_id", String(eventIdFilter));
  }
  if (rawQ) {
    upstreamParams.set("q", rawQ.slice(0, 100));
  }
  if (isCsv) {
    upstreamParams.set("format", "csv");
  }

  try {
    const apiResponse = await fetch(
      `${getApiBaseUrl()}/api/scanner/scanned-tickets?${upstreamParams.toString()}`,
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
        const errPayload = (await apiResponse
          .json()
          .catch(() => ({}))) as ExpressValidationEnvelope;
        return buildExpressErrorResponse(
          apiResponse.status,
          errPayload,
          "Gagal mengekspor CSV riwayat pemindaian Anda."
        );
      }

      const csvText = await apiResponse.text();
      const withBom = csvText.startsWith("\uFEFF") ? csvText : `\uFEFF${csvText}`;
      const filename = eventIdFilter
        ? `my-scanned-tickets-event-${eventIdFilter}.csv`
        : "my-scanned-tickets.csv";

      return new NextResponse(withBom, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as RawMyScansResponse;

    if (!apiResponse.ok || !payload.success || !Array.isArray(payload.data)) {
      return buildExpressErrorResponse(
        apiResponse.status,
        payload,
        "Gagal memuat riwayat pemindaian Anda."
      );
    }

    const items: MyScannedTicketItem[] = (payload.data as RawMyScanRow[])
      .filter(
        (row): row is RawMyScanRow =>
          Boolean(row) && typeof row === "object" && !Array.isArray(row)
      )
      .map(normalizeMyScanRow)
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
    const pagination: MyScannedTicketsPagination = {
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
      { success: true, data: items, pagination },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(error);
  }
}

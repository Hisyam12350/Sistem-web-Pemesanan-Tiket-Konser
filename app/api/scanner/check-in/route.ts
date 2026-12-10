import { NextResponse } from "next/server";
import { getApiBaseUrl } from "@/lib/auth";
import {
  buildNetworkErrorResponse,
  parseStrictNumber,
  requireInternalBffSession,
} from "@/lib/bffAuth";
import {
  extractExpressValidationMessage,
  type ExpressValidationEnvelope,
} from "@/lib/eventValidation";
import type {
  CheckInRejectReason,
  CheckInTicketSnapshot,
} from "@/lib/scannerTypes";
import { MAX_PG_INT } from "@/lib/userValidation";

interface RawCheckInTicket {
  id?: number | string | null;
  kode_unik?: string | null;
  status_tiket?: string | null;
  scanned_at?: string | null;
  scanned_by?: number | string | null;
  scanned_by_name?: string | null;
  buyer_name?: string | null;
  buyer?: { username?: string | null } | null;
  seat?: { id?: number | string | null; nomor_kursi?: string | null } | null;
  category?: {
    id?: number | string | null;
    nama_kategori?: string | null;
  } | null;
}

const VALID_REJECT_REASONS: readonly CheckInRejectReason[] = [
  "wrong_event",
  "order_not_paid",
  "pending_refund",
  "already_scanned",
  "ticket_inactive",
  "event_not_open",
  "window_not_open",
  "window_closed",
];

function normalizeRejectReason(val: unknown): CheckInRejectReason | null {
  if (
    typeof val === "string" &&
    (VALID_REJECT_REASONS as readonly string[]).includes(val)
  ) {
    return val as CheckInRejectReason;
  }
  return null;
}

interface RawCheckInResponse extends ExpressValidationEnvelope {
  reason?: string | null;
  ticket_event_id?: number | string | null;
  ticket_event_name?: string | null;
  ticket_event_time?: string | null;
  order_status?: string | null;
  scanned_at?: string | null;
  scanned_by?: number | string | null;
  scanned_by_name?: string | null;
  ticket?: RawCheckInTicket | null;
  event?: Record<string, unknown> | null;
}

function toSafePositiveIntOrNull(val: unknown): number | null {
  const n = parseStrictNumber(val);
  if (!Number.isSafeInteger(n) || n <= 0) return null;
  return n;
}

function normalizeTicketSnapshot(
  raw: RawCheckInTicket | null | undefined,
  fallbackCode: string
): CheckInTicketSnapshot | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  return {
    id: toSafePositiveIntOrNull(raw.id),
    kode_unik:
      typeof raw.kode_unik === "string" && raw.kode_unik.trim()
        ? raw.kode_unik.trim()
        : fallbackCode,
    status_tiket:
      typeof raw.status_tiket === "string" ? raw.status_tiket : null,
    scanned_at: typeof raw.scanned_at === "string" ? raw.scanned_at : null,
    scanned_by: toSafePositiveIntOrNull(raw.scanned_by),
    scanned_by_name:
      typeof raw.scanned_by_name === "string" && raw.scanned_by_name.trim()
        ? raw.scanned_by_name.trim()
        : null,
    buyer_name:
      typeof raw.buyer_name === "string" && raw.buyer_name.trim()
        ? raw.buyer_name.trim()
        : typeof raw.buyer?.username === "string" && raw.buyer.username.trim()
          ? raw.buyer.username.trim()
          : null,
    nomor_kursi:
      typeof raw.seat?.nomor_kursi === "string" && raw.seat.nomor_kursi.trim()
        ? raw.seat.nomor_kursi.trim()
        : null,
    category_id: toSafePositiveIntOrNull(raw.category?.id),
    nama_kategori:
      typeof raw.category?.nama_kategori === "string" &&
      raw.category.nama_kategori.trim()
        ? raw.category.nama_kategori.trim()
        : null,
  };
}

/**
 * BFF POST /api/scanner/check-in
 * Validates { kode_unik, event_id }, proxies to Express POST /api/scanner/check-in,
 * and preserves full 409 double-entry metadata (scanned_at, scanned_by_name, ticket).
 */
export async function POST(request: Request) {
  const guard = await requireInternalBffSession(
    "Anda tidak memiliki izin untuk melakukan pemindaian check-in tiket."
  );
  if (!guard.ok) return guard.response;

  let rawBody: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json(
        { success: false, message: "Format permintaan check-in tidak valid." },
        { status: 400 }
      );
    }
    rawBody = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { success: false, message: "Format JSON permintaan tidak valid." },
      { status: 400 }
    );
  }

  const kodeUnik =
    typeof rawBody.kode_unik === "string" ? rawBody.kode_unik.trim() : "";
  if (!kodeUnik) {
    return NextResponse.json(
      { success: false, message: "Kode tiket wajib diisi." },
      { status: 400 }
    );
  }
  if (kodeUnik.length > 100) {
    return NextResponse.json(
      { success: false, message: "Kode tiket maksimal 100 karakter." },
      { status: 400 }
    );
  }

  const parsedEventId = parseStrictNumber(rawBody.event_id);
  if (
    !Number.isSafeInteger(parsedEventId) ||
    parsedEventId <= 0 ||
    parsedEventId > MAX_PG_INT
  ) {
    return NextResponse.json(
      { success: false, message: "ID event tidak valid." },
      { status: 400 }
    );
  }

  try {
    const apiResponse = await fetch(`${getApiBaseUrl()}/api/scanner/check-in`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${guard.token}`,
      },
      body: JSON.stringify({
        kode_unik: kodeUnik,
        event_id: parsedEventId,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });

    const payload = (await apiResponse
      .json()
      .catch(() => ({}))) as RawCheckInResponse;

    const normalizedTicket = normalizeTicketSnapshot(payload.ticket, kodeUnik);

    if (!apiResponse.ok || !payload.success) {
      const status =
        apiResponse.status >= 400 && apiResponse.status <= 599
          ? apiResponse.status
          : 502;
      const validationMsg = extractExpressValidationMessage(payload.errors);

      return NextResponse.json(
        {
          success: false,
          sessionExpired: status === 401,
          reason: normalizeRejectReason(payload.reason),
          message:
            status === 429
              ? payload.message ||
                "Terlalu banyak percobaan scan. Tunggu sebentar lalu coba lagi."
              : validationMsg ||
                payload.message ||
                "Validasi check-in tiket ditolak oleh server.",
          ticket_event_id: toSafePositiveIntOrNull(payload.ticket_event_id),
          ticket_event_name:
            typeof payload.ticket_event_name === "string" &&
            payload.ticket_event_name.trim()
              ? payload.ticket_event_name.trim()
              : null,
          ticket_event_time:
            typeof payload.ticket_event_time === "string" &&
            payload.ticket_event_time.trim()
              ? payload.ticket_event_time.trim()
              : null,
          order_status:
            typeof payload.order_status === "string" &&
            payload.order_status.trim()
              ? payload.order_status.trim()
              : null,
          scanned_at:
            typeof payload.scanned_at === "string"
              ? payload.scanned_at
              : (normalizedTicket?.scanned_at ?? null),
          scanned_by:
            toSafePositiveIntOrNull(payload.scanned_by) ??
            normalizedTicket?.scanned_by ??
            null,
          scanned_by_name:
            typeof payload.scanned_by_name === "string" &&
            payload.scanned_by_name.trim()
              ? payload.scanned_by_name.trim()
              : (normalizedTicket?.scanned_by_name ?? null),
          ticket: normalizedTicket,
        },
        { status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: payload.message || "Check-in berhasil.",
        ticket: normalizedTicket,
        event: payload.event ?? null,
      },
      { status: 200 }
    );
  } catch (error) {
    return buildNetworkErrorResponse(
      error,
      "Tidak dapat terhubung ke server API saat memvalidasi tiket."
    );
  }
}

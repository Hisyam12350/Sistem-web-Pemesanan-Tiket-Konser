import { getApiBaseUrl } from "@/lib/auth";
import type { EventStatus } from "@/lib/dashboard";
import {
  DEFAULT_CHECKIN_WINDOW_CONFIG,
  normalizeCheckInWindowConfig,
  sortScannerEvents,
  type CheckInWindowConfig,
  type ScannerEventItem,
  type ScannerEventsPageData,
  type ScannerGateCategoryItem,
  type ScannerGateEventContext,
} from "@/lib/scannerTypes";

interface ExpressAssignedEventsEnvelope {
  success?: boolean;
  data?: RawEnrichedScannerEventRow[];
  checkin_window?: unknown;
  server_time?: unknown;
  message?: string;
}

interface ExpressScannedCountEnvelope {
  success?: boolean;
  data?: unknown[];
  pagination?: {
    total?: number;
  };
  message?: string;
}

interface RawEnrichedScannerEventRow {
  id: number | string;
  nama_event?: string | null;
  waktu_event?: string | null;
  status?: string | null;
  gate_label?: string | null;
  banner_url?: string | null;
  lokasi?: string | null;
  detail_lokasi?: string | null;
  venues?: {
    id?: number | string | null;
    nama_venue?: string | null;
    alamat?: string | null;
    kota?: string | null;
  } | null;
  genres?: {
    id?: number | string | null;
    nama_genre?: string | null;
  } | null;
  total_quota?: number | string | null;
  sold_tickets?: number | string | null;
  categories_count?: number | string | null;
  scanned_count?: number | string | null;
}

const VALID_EVENT_STATUSES: readonly EventStatus[] = [
  "upcoming",
  "ongoing",
  "completed",
  "cancelled",
];

function normalizeEventStatus(value: unknown): EventStatus {
  if (
    typeof value === "string" &&
    (VALID_EVENT_STATUSES as readonly string[]).includes(value)
  ) {
    return value as EventStatus;
  }
  return "upcoming";
}

function parseNonNegativeInt(value: unknown): number {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return 0;
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.trunc(n);
}

function parseEventLocation(row: RawEnrichedScannerEventRow): {
  venueName: string;
  venueCity: string | null;
  fullLocation: string;
} {
  if (row.venues && (row.venues.nama_venue || row.venues.alamat || row.venues.kota)) {
    const venueName = row.venues.nama_venue?.trim() || "Venue tidak diketahui";
    const venueCity =
      row.venues.kota?.trim() || row.venues.alamat?.trim() || null;
    return {
      venueName,
      venueCity,
      fullLocation: venueCity ? `${venueName}, ${venueCity}` : venueName,
    };
  }

  const cleaned = (row.lokasi || "").trim();
  const detail = (row.detail_lokasi || "").trim();
  if (!cleaned && !detail) {
    return {
      venueName: "Lokasi belum diatur",
      venueCity: null,
      fullLocation: "Lokasi belum diatur",
    };
  }
  if (!cleaned && detail) {
    return { venueName: detail, venueCity: null, fullLocation: detail };
  }
  const lastComma = cleaned.lastIndexOf(",");
  if (lastComma > 0 && lastComma < cleaned.length - 1) {
    const primary = cleaned.slice(0, lastComma).trim();
    const secondary = cleaned.slice(lastComma + 1).trim();
    if (primary && secondary) {
      return { venueName: primary, venueCity: secondary, fullLocation: cleaned };
    }
  }
  if (detail && detail.toLowerCase() !== cleaned.toLowerCase()) {
    return {
      venueName: cleaned,
      venueCity: detail,
      fullLocation: `${cleaned}, ${detail}`,
    };
  }
  return { venueName: cleaned, venueCity: null, fullLocation: cleaned };
}

function mapRawRowToScannerEvent(
  raw: unknown
): ScannerEventItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as RawEnrichedScannerEventRow;
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const loc = parseEventLocation(row);
  const scannedRaw = row.scanned_count;
  const hasScannedCount =
    scannedRaw !== null &&
    scannedRaw !== undefined &&
    typeof scannedRaw !== "boolean" &&
    !(typeof scannedRaw === "string" && scannedRaw.trim() === "");

  return {
    id,
    name: String(row.nama_event?.trim() || `Event #${id}`),
    eventTime: String(row.waktu_event || ""),
    status: normalizeEventStatus(row.status),
    gateLabel:
      typeof row.gate_label === "string" && row.gate_label.trim()
        ? row.gate_label.trim()
        : null,
    bannerUrl:
      typeof row.banner_url === "string" && row.banner_url.trim()
        ? row.banner_url.trim()
        : null,
    venueName: loc.venueName,
    venueCity: loc.venueCity,
    fullLocation: loc.fullLocation,
    genreName:
      typeof row.genres?.nama_genre === "string" && row.genres.nama_genre.trim()
        ? row.genres.nama_genre.trim()
        : null,
    totalQuota: parseNonNegativeInt(row.total_quota),
    soldTickets: parseNonNegativeInt(row.sold_tickets),
    scannedCount: hasScannedCount ? parseNonNegativeInt(scannedRaw) : null,
    categoriesCount: parseNonNegativeInt(row.categories_count),
  };
}

function resolveServerNowIso(rawServerTime: unknown): string {
  if (typeof rawServerTime === "string" && rawServerTime.trim()) {
    const parsed = new Date(rawServerTime).getTime();
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

async function fetchAssignedEventsEnvelope(token: string): Promise<{
  ok: boolean;
  status: number;
  rows: ScannerEventItem[];
  checkinWindow: CheckInWindowConfig;
  serverNowIso: string;
  error?: string;
}> {
  try {
    const response = await fetch(
      `${getApiBaseUrl()}/api/scanner/assigned-events`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        rows: [],
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        serverNowIso: new Date().toISOString(),
        error: `/api/scanner/assigned-events (${response.status})`,
      };
    }

    const payload = (await response.json()) as ExpressAssignedEventsEnvelope;
    if (!payload.success || !Array.isArray(payload.data)) {
      return {
        ok: false,
        status: response.status,
        rows: [],
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        serverNowIso: new Date().toISOString(),
        error:
          payload.message || "/api/scanner/assigned-events respons tidak valid",
      };
    }

    const rows = payload.data
      .map(mapRawRowToScannerEvent)
      .filter((item): item is ScannerEventItem => item !== null);

    return {
      ok: true,
      status: response.status,
      rows,
      checkinWindow: normalizeCheckInWindowConfig(payload.checkin_window),
      serverNowIso: resolveServerNowIso(payload.server_time),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      rows: [],
      checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
      serverNowIso: new Date().toISOString(),
      error: "/api/scanner/assigned-events tidak dapat dihubungi",
    };
  }
}

async function fetchMyScannedTotal(
  token: string,
  eventId?: number
): Promise<{
  ok: boolean;
  status: number;
  total: number;
  error?: string;
}> {
  try {
    const params = new URLSearchParams({ page: "1", limit: "1" });
    if (eventId !== undefined) {
      params.set("event_id", String(eventId));
    }
    const response = await fetch(
      `${getApiBaseUrl()}/api/scanner/scanned-tickets?${params.toString()}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        total: 0,
        error: `/api/scanner/scanned-tickets (${response.status})`,
      };
    }

    const payload = (await response.json()) as ExpressScannedCountEnvelope;
    if (!payload.success || !Array.isArray(payload.data)) {
      return {
        ok: false,
        status: response.status,
        total: 0,
        error:
          payload.message || "/api/scanner/scanned-tickets respons tidak valid",
      };
    }

    return {
      ok: true,
      status: response.status,
      total: parseNonNegativeInt(payload.pagination?.total),
    };
  } catch {
    return {
      ok: false,
      status: 0,
      total: 0,
      error: "/api/scanner/scanned-tickets tidak dapat dihubungi",
    };
  }
}

export interface ScannerEventsLoadResult extends ScannerEventsPageData {
  sessionExpired: boolean;
  eventsOk: boolean;
  eventsStatus: number;
  eventsError?: string;
}

/**
 * Server-side loader for /scanner/events:
 * Runs just 2 parallel requests:
 *  1) GET /api/scanner/assigned-events (1-query PostgreSQL enriched list for Scanner, Admin & SuperAdmin + checkin_window + server_time)
 *  2) GET /api/scanner/scanned-tickets?page=1&limit=1 (personal scanned count badge)
 */
export async function getScannerEventsPageData(
  token: string
): Promise<ScannerEventsLoadResult> {
  const [eventsRes, myScansRes] = await Promise.all([
    fetchAssignedEventsEnvelope(token),
    fetchMyScannedTotal(token),
  ]);

  const sessionExpired = eventsRes.status === 401 || myScansRes.status === 401;
  const partialErrors: string[] = [];

  if (!eventsRes.ok && eventsRes.error) {
    partialErrors.push(eventsRes.error);
  }
  if (!myScansRes.ok && myScansRes.error) {
    partialErrors.push(myScansRes.error);
  }

  const nowMs = new Date(eventsRes.serverNowIso).getTime();
  const sorted = sortScannerEvents(
    eventsRes.rows,
    nowMs,
    eventsRes.checkinWindow
  );

  return {
    events: sorted,
    myScannedTotal: myScansRes.ok ? myScansRes.total : null,
    checkinWindow: eventsRes.checkinWindow,
    partialErrors,
    serverNowIso: eventsRes.serverNowIso,
    sessionExpired,
    eventsOk: eventsRes.ok,
    eventsStatus: eventsRes.status,
    eventsError: eventsRes.error,
  };
}

interface RawGateCategoryRow {
  id?: number | string;
  nama_kategori?: string | null;
  kuota_total?: number | string | null;
  kuota_tersedia?: number | string | null;
  sold_tickets?: number | string | null;
  active_tickets?: number | string | null;
  scanned_count?: number | string | null;
  tipe_kursi?: string | null;
  deskripsi_gate?: string | null;
}

interface ExpressGateSummaryEnvelope {
  success?: boolean;
  message?: string;
  data?: {
    event?: RawEnrichedScannerEventRow | null;
    categories?: unknown[];
    my_scanned_count?: number | string | null;
  } | null;
  checkin_window?: unknown;
  server_time?: unknown;
}

export interface NormalizedGateSummaryData {
  event: ScannerEventItem;
  categories: ScannerGateCategoryItem[];
  myScannedCount: number;
  checkinWindow: CheckInWindowConfig;
  serverNowIso: string;
}

function mapRawGateCategoryRow(raw: unknown): ScannerGateCategoryItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const row = raw as RawGateCategoryRow;
  const id = Number(row.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const total = parseNonNegativeInt(row.kuota_total);
  const available = parseNonNegativeInt(row.kuota_tersedia);
  const hasExplicitSold =
    row.sold_tickets !== null &&
    row.sold_tickets !== undefined &&
    typeof row.sold_tickets !== "boolean" &&
    !(typeof row.sold_tickets === "string" && row.sold_tickets.trim() === "");
  const sold = hasExplicitSold
    ? parseNonNegativeInt(row.sold_tickets)
    : Math.max(0, total - available);

  const seatType =
    typeof row.tipe_kursi === "string" &&
    row.tipe_kursi.trim().toLowerCase() === "standing"
      ? "standing"
      : "numbered";

  return {
    id,
    nama_kategori: String(row.nama_kategori?.trim() || `Kategori #${id}`),
    kuota_total: total,
    kuota_tersedia: available,
    sold_tickets: sold,
    active_tickets: parseNonNegativeInt(row.active_tickets),
    scanned_count: parseNonNegativeInt(row.scanned_count),
    tipe_kursi: seatType,
    deskripsi_gate:
      typeof row.deskripsi_gate === "string" && row.deskripsi_gate.trim()
        ? row.deskripsi_gate.trim()
        : null,
  };
}

export function parseGateSummaryPayload(
  payload: unknown
): NormalizedGateSummaryData | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  const env = payload as ExpressGateSummaryEnvelope;
  if (!env.success || !env.data || typeof env.data !== "object") {
    return null;
  }
  const event = mapRawRowToScannerEvent(env.data.event);
  if (!event) return null;

  const categories = Array.isArray(env.data.categories)
    ? env.data.categories
        .map(mapRawGateCategoryRow)
        .filter((item): item is ScannerGateCategoryItem => item !== null)
    : [];

  return {
    event,
    categories,
    myScannedCount: parseNonNegativeInt(env.data.my_scanned_count),
    checkinWindow: normalizeCheckInWindowConfig(env.checkin_window),
    serverNowIso: resolveServerNowIso(env.server_time),
  };
}

/**
 * Server-side context loader for /scanner/events/[id]:
 * Fetches the unified Express GET /api/scanner/events/:eventId/summary in 1 request,
 * returning enriched event metadata, per-category check-in breakdown, personal scan count,
 * authoritative 403/404 status, dynamic checkin_window, and server_time.
 */
export async function getScannerEventDetailForGate(
  token: string,
  eventId: number
): Promise<ScannerGateEventContext> {
  const fallbackNowIso = new Date().toISOString();

  try {
    const response = await fetch(
      `${getApiBaseUrl()}/api/scanner/events/${eventId}/summary`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );

    const payload = (await response
      .json()
      .catch(() => ({}))) as ExpressGateSummaryEnvelope;

    if (response.status === 401) {
      return {
        event: null,
        categories: [],
        myScannedForEventTotal: 0,
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        notFound: false,
        forbidden: false,
        sessionExpired: true,
        errorMessage:
          payload.message ||
          "Sesi Anda telah berakhir atau dicabut. Silakan login kembali.",
        serverNowIso: fallbackNowIso,
      };
    }

    if (response.status === 403) {
      return {
        event: null,
        categories: [],
        myScannedForEventTotal: 0,
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        notFound: false,
        forbidden: true,
        errorMessage:
          payload.message ||
          "Anda tidak ditugaskan oleh Admin untuk menjaga gate check-in event ini.",
        serverNowIso: fallbackNowIso,
      };
    }

    if (response.status === 404) {
      return {
        event: null,
        categories: [],
        myScannedForEventTotal: 0,
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        notFound: true,
        forbidden: false,
        errorMessage: payload.message || "Event konser tidak ditemukan.",
        serverNowIso: fallbackNowIso,
      };
    }

    if (!response.ok) {
      return {
        event: null,
        categories: [],
        myScannedForEventTotal: 0,
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        notFound: false,
        forbidden: false,
        errorMessage:
          payload.message ||
          `Gagal memuat ringkasan gate event (${response.status}).`,
        serverNowIso: fallbackNowIso,
      };
    }

    const parsed = parseGateSummaryPayload(payload);
    if (!parsed) {
      return {
        event: null,
        categories: [],
        myScannedForEventTotal: 0,
        checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
        notFound: false,
        forbidden: false,
        errorMessage:
          payload.message ||
          "Format respons ringkasan gate event dari API tidak valid.",
        serverNowIso: fallbackNowIso,
      };
    }

    return {
      event: parsed.event,
      categories: parsed.categories,
      myScannedForEventTotal: parsed.myScannedCount,
      checkinWindow: parsed.checkinWindow,
      notFound: false,
      forbidden: false,
      errorMessage: null,
      serverNowIso: parsed.serverNowIso,
    };
  } catch {
    return {
      event: null,
      categories: [],
      myScannedForEventTotal: 0,
      checkinWindow: { ...DEFAULT_CHECKIN_WINDOW_CONFIG },
      notFound: false,
      forbidden: false,
      errorMessage:
        "Tidak dapat terhubung ke server API saat memuat ringkasan gate event.",
      serverNowIso: fallbackNowIso,
    };
  }
}

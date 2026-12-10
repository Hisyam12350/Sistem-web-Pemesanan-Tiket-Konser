import type { EventStatus } from "@/lib/dashboard";

/**
 * Fallback check-in window bounds matching Express API/config/limits.js defaults.
 * Authoritative values are returned dynamically by Express GET /api/scanner/assigned-events.
 */
export const DEFAULT_CHECKIN_OPENS_HOURS_BEFORE = 6;
export const DEFAULT_CHECKIN_CLOSES_HOURS_AFTER = 12;

export interface CheckInWindowConfig {
  opensHoursBefore: number;
  closesHoursAfter: number;
}

export const DEFAULT_CHECKIN_WINDOW_CONFIG: CheckInWindowConfig = {
  opensHoursBefore: DEFAULT_CHECKIN_OPENS_HOURS_BEFORE,
  closesHoursAfter: DEFAULT_CHECKIN_CLOSES_HOURS_AFTER,
};

const HOUR_MS = 60 * 60 * 1000;

export type CheckInWindowState =
  | "open"
  | "not_open_yet"
  | "closed"
  | "completed"
  | "cancelled";

export interface CheckInWindowInfo {
  state: CheckInWindowState;
  opensAtIso: string | null;
  closesAtIso: string | null;
  badgeLabel: string;
  helperText: string;
  /** True when the event is still upcoming/ongoing (Admin/Scanner can open gate UI even before window opens, with warning). */
  canOpenScanner: boolean;
}

export interface ScannerEventItem {
  id: number;
  name: string;
  eventTime: string;
  status: EventStatus;
  gateLabel: string | null;
  bannerUrl: string | null;
  venueName: string;
  venueCity: string | null;
  fullLocation: string;
  genreName: string | null;
  totalQuota: number;
  soldTickets: number;
  scannedCount: number | null;
  categoriesCount: number;
}

export interface ScannerEventsPageData {
  events: ScannerEventItem[];
  myScannedTotal: number | null;
  checkinWindow: CheckInWindowConfig;
  partialErrors: string[];
  serverNowIso: string;
}

export interface MyScannedTicketItem {
  id: number;
  kode_unik: string;
  buyer_name: string | null;
  status_tiket: string;
  scanned_at: string | null;
  event_id: number | null;
  nama_event: string;
  waktu_event: string | null;
  kategori_id: number | null;
  nama_kategori: string;
  seat_id: number | null;
  nomor_kursi: string | null;
}

export interface MyScannedTicketsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type CheckInOutcomeKind = "idle" | "success" | "duplicate" | "rejected";

export type CheckInRejectReason =
  | "wrong_event"
  | "order_not_paid"
  | "pending_refund"
  | "already_scanned"
  | "ticket_inactive"
  | "event_not_open"
  | "window_not_open"
  | "window_closed";

export interface CheckInTicketSnapshot {
  id: number | null;
  kode_unik: string;
  status_tiket: string | null;
  scanned_at: string | null;
  scanned_by: number | null;
  scanned_by_name: string | null;
  buyer_name: string | null;
  nomor_kursi: string | null;
  category_id: number | null;
  nama_kategori: string | null;
}

export interface CheckInResultState {
  kind: CheckInOutcomeKind;
  reason: CheckInRejectReason | null;
  message: string;
  attemptedCode: string;
  httpStatus: number | null;
  timestampIso: string | null;
  scannedAt: string | null;
  scannedByName: string | null;
  ticketEventName: string | null;
  ticketEventTime: string | null;
  orderStatus: string | null;
  ticket: CheckInTicketSnapshot | null;
}

export interface ScannerGateCategoryItem {
  id: number;
  nama_kategori: string;
  kuota_total: number;
  kuota_tersedia: number;
  sold_tickets: number;
  active_tickets: number;
  scanned_count: number;
  tipe_kursi: "numbered" | "standing";
  deskripsi_gate: string | null;
}

export interface ScannerGateEventContext {
  event: ScannerEventItem | null;
  categories: ScannerGateCategoryItem[];
  myScannedForEventTotal: number;
  checkinWindow: CheckInWindowConfig;
  notFound: boolean;
  forbidden: boolean;
  sessionExpired?: boolean;
  errorMessage: string | null;
  serverNowIso: string;
}

function parsePositiveWindowHours(value: unknown, fallback: number): number {
  if (
    value === null ||
    value === undefined ||
    typeof value === "boolean" ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return fallback;
  }
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1 || n > 72) return fallback;
  return Math.trunc(n);
}

export function normalizeCheckInWindowConfig(raw: unknown): CheckInWindowConfig {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_CHECKIN_WINDOW_CONFIG };
  }
  const obj = raw as Record<string, unknown>;
  return {
    opensHoursBefore: parsePositiveWindowHours(
      obj.opens_hours_before ?? obj.opensHoursBefore,
      DEFAULT_CHECKIN_OPENS_HOURS_BEFORE
    ),
    closesHoursAfter: parsePositiveWindowHours(
      obj.closes_hours_after ?? obj.closesHoursAfter,
      DEFAULT_CHECKIN_CLOSES_HOURS_AFTER
    ),
  };
}

/**
 * Compute deterministic check-in window status from event timestamp, event status,
 * a reference epoch ms, and the dynamic backend CheckInWindowConfig.
 */
export function computeCheckInWindow(
  eventTimeIso: string,
  status: EventStatus,
  nowMs: number,
  windowConfig: CheckInWindowConfig = DEFAULT_CHECKIN_WINDOW_CONFIG
): CheckInWindowInfo {
  const opensBefore = windowConfig.opensHoursBefore;
  const closesAfter = windowConfig.closesHoursAfter;

  const eventMs = new Date(eventTimeIso).getTime();
  const hasValidTime = Number.isFinite(eventMs);
  const opensMs = hasValidTime ? eventMs - opensBefore * HOUR_MS : Number.NaN;
  const closesMs = hasValidTime ? eventMs + closesAfter * HOUR_MS : Number.NaN;

  const opensAtIso = hasValidTime ? new Date(opensMs).toISOString() : null;
  const closesAtIso = hasValidTime ? new Date(closesMs).toISOString() : null;

  if (status === "cancelled") {
    return {
      state: "cancelled",
      opensAtIso,
      closesAtIso,
      badgeLabel: "Dibatalkan",
      helperText:
        "Event ini telah dibatalkan. Pemindaian dikunci oleh server API; Anda tetap dapat meninjau rekap historis.",
      canOpenScanner: false,
    };
  }

  if (status === "completed") {
    return {
      state: "completed",
      opensAtIso,
      closesAtIso,
      badgeLabel: "Event Selesai",
      helperText:
        "Event sudah berstatus selesai. Pemindaian baru dikunci; Anda tetap dapat melihat rekap check-in.",
      canOpenScanner: false,
    };
  }

  if (!hasValidTime) {
    return {
      state: "not_open_yet",
      opensAtIso: null,
      closesAtIso: null,
      badgeLabel: "Jadwal Belum Valid",
      helperText: "Waktu acara belum ditentukan dengan benar oleh penyelenggara.",
      canOpenScanner: true,
    };
  }

  if (nowMs < opensMs) {
    return {
      state: "not_open_yet",
      opensAtIso,
      closesAtIso,
      badgeLabel: "Belum Dibuka",
      helperText: `Jendela check-in dibuka ${opensBefore} jam sebelum konser. Server API akan menolak scan sebelum jam buka.`,
      canOpenScanner: true,
    };
  }

  if (nowMs > closesMs) {
    return {
      state: "closed",
      opensAtIso,
      closesAtIso,
      badgeLabel: "Jendela Ditutup",
      helperText: `Jendela check-in sudah ditutup (${closesAfter} jam setelah mulai acara). Server API akan menolak scan baru.`,
      canOpenScanner: true,
    };
  }

  return {
    state: "open",
    opensAtIso,
    closesAtIso,
    badgeLabel: "Gate Dibuka",
    helperText:
      "Jendela check-in sedang aktif. Petugas siap memindai QR Code tiket penonton di pintu masuk.",
    canOpenScanner: true,
  };
}

const WINDOW_SORT_PRIORITY: Record<CheckInWindowState, number> = {
  open: 0,
  not_open_yet: 1,
  closed: 2,
  completed: 3,
  cancelled: 4,
};

/**
 * Sort events so active open gates appear first, followed by nearest upcoming gates,
 * then closed windows, and completed/cancelled events last (most recent first).
 */
export function sortScannerEvents(
  events: ScannerEventItem[],
  nowMs: number,
  windowConfig: CheckInWindowConfig = DEFAULT_CHECKIN_WINDOW_CONFIG
): ScannerEventItem[] {
  return [...events].sort((a, b) => {
    const winA = computeCheckInWindow(
      a.eventTime,
      a.status,
      nowMs,
      windowConfig
    ).state;
    const winB = computeCheckInWindow(
      b.eventTime,
      b.status,
      nowMs,
      windowConfig
    ).state;
    if (WINDOW_SORT_PRIORITY[winA] !== WINDOW_SORT_PRIORITY[winB]) {
      return WINDOW_SORT_PRIORITY[winA] - WINDOW_SORT_PRIORITY[winB];
    }

    const timeA = new Date(a.eventTime).getTime();
    const timeB = new Date(b.eventTime).getTime();
    const safeA = Number.isFinite(timeA) ? timeA : 0;
    const safeB = Number.isFinite(timeB) ? timeB : 0;

    if (winA === "completed" || winA === "closed" || winA === "cancelled") {
      if (safeB !== safeA) return safeB - safeA;
      return b.id - a.id;
    }

    if (safeA !== safeB) return safeA - safeB;
    return a.id - b.id;
  });
}

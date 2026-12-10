import { getApiBaseUrl } from "@/lib/auth";
import type { EventRecord, EventStatus } from "@/lib/dashboard";

export interface EventDetailInfo {
  id: number;
  name: string;
  eventTime: string;
  status: EventStatus;
  deskripsi: string | null;
  bannerUrl: string | null;
  venueId: number | null;
  venueName: string;
  fullLocation: string;
  genreId: number | null;
  genreName: string | null;
}

export type SeatType = "numbered" | "standing";

export interface TicketCategoryItem {
  id: number;
  event_id: number;
  nama_kategori: string;
  harga: number;
  kuota_total: number;
  kuota_tersedia: number;
  tipe_kursi: SeatType;
  deskripsi_gate: string | null;
  created_at?: string;
}

export type SeatStatus = "available" | "locked" | "booked";

export interface SeatItem {
  id: number;
  kategori_id: number;
  nomor_kursi: string;
  status_kursi: SeatStatus;
  locked_until: string | null;
  locked_by_me?: boolean;
  created_at?: string;
}

export interface ScannerAssignmentItem {
  scanner_id: number;
  username: string;
  email: string | null;
  assigned_by: number | null;
  gate_label: string | null;
  scanned_count: number;
  assigned_at: string | null;
}

export interface ScannerOptionItem {
  id: number;
  username: string;
  email: string | null;
  role: string;
}

export interface ScannedTicketItem {
  id: number;
  kode_unik: string;
  buyer_name: string | null;
  status_tiket: string;
  scanned_at: string | null;
  scanned_by: number | null;
  scanner_username: string | null;
  kategori_id: number | null;
  nama_kategori: string;
  seat_id: number | null;
  nomor_kursi: string | null;
}

export interface ScannedTicketsPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface EventDetailPageData {
  event: EventDetailInfo | null;
  categories: TicketCategoryItem[];
  notFound: boolean;
  partialErrors: string[];
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
}

interface EventDetailApiRecord extends EventRecord {
  venues?: {
    id: number;
    nama_venue: string;
    alamat: string;
    kota: string | null;
    kapasitas: number | null;
    venue_type_id: number;
  } | null;
  genres?: {
    id: number;
    nama_genre: string;
  } | null;
}

interface TicketCategoryApiRecord {
  id: number | string;
  event_id: number | string;
  nama_kategori: string;
  harga: number | string;
  kuota_total: number | string;
  kuota_tersedia: number | string;
  tipe_kursi?: string | null;
  deskripsi_gate?: string | null;
  created_at?: string;
}

async function fetchPublicApi<T>(path: string): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  error?: string;
}> {
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: `${path} (${response.status})`,
      };
    }

    const payload = (await response.json()) as ApiEnvelope<T>;
    if (!payload.success || payload.data === undefined) {
      return {
        ok: false,
        status: response.status,
        data: null,
        error: payload.message || `${path} respons tidak valid`,
      };
    }

    return {
      ok: true,
      status: response.status,
      data: payload.data,
    };
  } catch {
    return {
      ok: false,
      status: 0,
      data: null,
      error: `${path} tidak dapat dihubungi`,
    };
  }
}

export function normalizeTicketCategory(
  raw: TicketCategoryApiRecord
): TicketCategoryItem {
  const tipeKursi: SeatType =
    raw.tipe_kursi === "standing" ? "standing" : "numbered";
  const deskripsiGate =
    typeof raw.deskripsi_gate === "string" && raw.deskripsi_gate.trim()
      ? raw.deskripsi_gate.trim()
      : null;

  return {
    id: Number(raw.id),
    event_id: Number(raw.event_id),
    nama_kategori: String(raw.nama_kategori ?? ""),
    harga: Number(raw.harga ?? 0),
    kuota_total: Number(raw.kuota_total ?? 0),
    kuota_tersedia: Number(raw.kuota_tersedia ?? 0),
    tipe_kursi: tipeKursi,
    deskripsi_gate: deskripsiGate,
    created_at: raw.created_at,
  };
}

function buildLocationDisplay(raw: EventDetailApiRecord): {
  venueName: string;
  fullLocation: string;
} {
  if (raw.venues) {
    const venueName = raw.venues.nama_venue.trim();
    const parts = [venueName];
    if (raw.venues.alamat && raw.venues.alamat.trim()) {
      parts.push(raw.venues.alamat.trim());
    }
    if (
      raw.venues.kota &&
      raw.venues.kota.trim() &&
      !parts.some((p) =>
        p.toLowerCase().includes(raw.venues!.kota!.trim().toLowerCase())
      )
    ) {
      parts.push(raw.venues.kota.trim());
    }
    return {
      venueName,
      fullLocation: parts.join(", "),
    };
  }

  const lokasi = (raw.lokasi || "").trim();
  const detail = (raw.detail_lokasi || "").trim();
  if (lokasi && detail && detail.toLowerCase() !== lokasi.toLowerCase()) {
    return { venueName: lokasi, fullLocation: `${lokasi}, ${detail}` };
  }
  if (lokasi) {
    return { venueName: lokasi, fullLocation: lokasi };
  }
  if (detail) {
    return { venueName: detail, fullLocation: detail };
  }
  return {
    venueName: "Lokasi belum diatur",
    fullLocation: "Lokasi belum diatur",
  };
}

/**
 * Initial SSR loader for /admin/events/[id].
 * Fetches only 2 public endpoints (event detail + ticket categories) to stay lean on Express rate limits.
 * Tab 2 (seats) and Tab 3 (scanner assignments & check-in log) are lazy-loaded via BFF when opened.
 */
export async function getEventDetailPageData(
  eventId: number
): Promise<EventDetailPageData> {
  const [eventRes, categoriesRes] = await Promise.all([
    fetchPublicApi<EventDetailApiRecord>(`/api/events/${eventId}`),
    fetchPublicApi<TicketCategoryApiRecord[]>(
      `/api/ticket-categories?event_id=${eventId}`
    ),
  ]);

  const partialErrors: string[] = [];
  if (!eventRes.ok && eventRes.status !== 404 && eventRes.error) {
    partialErrors.push(eventRes.error);
  }
  if (!categoriesRes.ok && categoriesRes.error) {
    partialErrors.push(categoriesRes.error);
  }

  const rawEvent = eventRes.ok ? eventRes.data : null;
  let event: EventDetailInfo | null = null;

  if (rawEvent) {
    const loc = buildLocationDisplay(rawEvent);
    event = {
      id: Number(rawEvent.id),
      name: rawEvent.nama_event,
      eventTime: rawEvent.waktu_event,
      status: rawEvent.status,
      deskripsi: rawEvent.deskripsi || null,
      bannerUrl: rawEvent.banner_url || null,
      venueId:
        rawEvent.venue_id !== null && rawEvent.venue_id !== undefined
          ? Number(rawEvent.venue_id)
          : null,
      venueName: loc.venueName,
      fullLocation: loc.fullLocation,
      genreId:
        rawEvent.genre_id !== null && rawEvent.genre_id !== undefined
          ? Number(rawEvent.genre_id)
          : null,
      genreName: rawEvent.genres?.nama_genre ?? null,
    };
  }

  const categories = Array.isArray(categoriesRes.data)
    ? categoriesRes.data.map(normalizeTicketCategory)
    : [];

  return {
    event,
    categories,
    notFound: eventRes.status === 404,
    partialErrors,
  };
}

import { getApiBaseUrl } from "@/lib/auth";
import type { EventRecord, EventStatus } from "@/lib/dashboard";

export interface GenreRecord {
  id: number;
  nama_genre: string;
  deskripsi: string | null;
  created_at?: string;
}

export interface VenueRecord {
  id: number;
  venue_type_id: number;
  nama_venue: string;
  alamat: string;
  kota: string | null;
  kapasitas: number | null;
  gambar_url: string | null;
  created_at?: string;
}

export interface EventListItem {
  id: number;
  name: string;
  bannerUrl: string | null;
  venueId: number | null;
  venueName: string;
  venueCity: string | null;
  fullLocation: string;
  genreId: number | null;
  genreName: string | null;
  eventTime: string;
  status: EventStatus;
}

export interface EventsPageData {
  events: EventListItem[];
  genres: GenreRecord[];
  partialErrors: string[];
}

export interface EventFormInitialData {
  id: number;
  name: string;
  eventTime: string;
  genreId: number | null;
  deskripsi: string;
  venueId: number | null;
  lokasi: string;
  detailLokasi: string;
  status: "upcoming" | "ongoing" | "completed";
  bannerUrl: string | null;
}

export interface EventFormDependencies {
  genres: GenreRecord[];
  venues: VenueRecord[];
  partialErrors: string[];
}

export interface EventEditPageData extends EventFormDependencies {
  event: EventFormInitialData | null;
  notFound: boolean;
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}

async function fetchPublicApi<T>(
  path: string
): Promise<{
  ok: boolean;
  status: number;
  data: T | null;
  pagination?: ApiEnvelope<T>["pagination"];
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
      pagination: payload.pagination,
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

async function fetchAllVenues(): Promise<{
  venues: VenueRecord[];
  error?: string;
}> {
  const page1 = await fetchPublicApi<VenueRecord[]>(
    "/api/venues?page=1&limit=100"
  );
  if (!page1.ok) {
    return { venues: [], error: page1.error };
  }

  const venues: VenueRecord[] = Array.isArray(page1.data)
    ? [...page1.data]
    : [];

  // Cap extra venue pages at 3 (up to 400 venues) to stay well within Express rate limits
  const totalPages = Math.min(4, page1.pagination?.total_pages ?? 1);
  if (totalPages > 1) {
    const extraPages = await Promise.all(
      Array.from({ length: totalPages - 1 }, (_, i) =>
        fetchPublicApi<VenueRecord[]>(`/api/venues?page=${i + 2}&limit=100`)
      )
    );
    for (const pageRes of extraPages) {
      if (pageRes.ok && Array.isArray(pageRes.data)) {
        venues.push(...pageRes.data);
      }
    }
  }

  return { venues };
}

/**
 * Split a free-text manual location string (+ optional detail_lokasi) into
 * primary venue label and secondary city/area.
 */
function parseManualLocation(
  lokasi: string | null,
  detailLokasi: string | null
): {
  venueName: string;
  venueCity: string | null;
  fullLocation: string;
} {
  const cleaned = (lokasi || "").trim();
  const cleanedDetail = (detailLokasi || "").trim();

  if (!cleaned && !cleanedDetail) {
    return {
      venueName: "Lokasi belum diatur",
      venueCity: null,
      fullLocation: "Lokasi belum diatur",
    };
  }

  if (!cleaned && cleanedDetail) {
    return {
      venueName: cleanedDetail,
      venueCity: null,
      fullLocation: cleanedDetail,
    };
  }

  const lastComma = cleaned.lastIndexOf(",");
  if (lastComma > 0 && lastComma < cleaned.length - 1) {
    const primary = cleaned.slice(0, lastComma).trim();
    const secondary = cleaned.slice(lastComma + 1).trim();
    if (primary && secondary) {
      return {
        venueName: primary,
        venueCity: secondary,
        fullLocation: cleaned,
      };
    }
  }

  if (
    cleanedDetail &&
    cleanedDetail.toLowerCase() !== cleaned.toLowerCase()
  ) {
    return {
      venueName: cleaned,
      venueCity: cleanedDetail,
      fullLocation: `${cleaned}, ${cleanedDetail}`,
    };
  }

  return {
    venueName: cleaned,
    venueCity: null,
    fullLocation: cleaned,
  };
}

const STATUS_PRIORITY: Record<EventStatus, number> = {
  ongoing: 0,
  upcoming: 1,
  completed: 2,
  cancelled: 3,
};

/**
 * Fetch events (with joined venues & genres from Express) and genres in parallel
 * on the server for the /admin/events operational management table.
 */
export async function getEventsPageData(): Promise<EventsPageData> {
  const [eventsRes, genresRes] = await Promise.all([
    fetchPublicApi<EventRecord[]>("/api/events"),
    fetchPublicApi<GenreRecord[]>("/api/genres"),
  ]);

  const partialErrors: string[] = [];
  if (!eventsRes.ok && eventsRes.error) partialErrors.push(eventsRes.error);
  if (!genresRes.ok && genresRes.error) partialErrors.push(genresRes.error);

  const rawEvents = Array.isArray(eventsRes.data) ? eventsRes.data : [];
  const genres = Array.isArray(genresRes.data) ? genresRes.data : [];

  const genreById = new Map<number, GenreRecord>();
  for (const g of genres) {
    genreById.set(Number(g.id), g);
  }

  const mappedEvents: EventListItem[] = rawEvents.map((ev) => {
    const id = Number(ev.id);
    const venueId =
      ev.venue_id !== null && ev.venue_id !== undefined
        ? Number(ev.venue_id)
        : null;
    const genreId =
      ev.genre_id !== null && ev.genre_id !== undefined
        ? Number(ev.genre_id)
        : null;

    const matchedVenue = ev.venues ?? undefined;
    const matchedGenre =
      ev.genres ?? (genreId !== null ? genreById.get(genreId) : undefined);

    let venueName: string;
    let venueCity: string | null;
    let fullLocation: string;

    if (matchedVenue) {
      venueName = matchedVenue.nama_venue;
      venueCity = matchedVenue.kota || matchedVenue.alamat || null;
      fullLocation = venueCity ? `${venueName}, ${venueCity}` : venueName;
    } else {
      const parsed = parseManualLocation(ev.lokasi, ev.detail_lokasi);
      venueName = parsed.venueName;
      venueCity = parsed.venueCity;
      fullLocation = parsed.fullLocation;
    }

    return {
      id,
      name: ev.nama_event,
      bannerUrl: ev.banner_url || null,
      venueId,
      venueName,
      venueCity,
      fullLocation,
      genreId,
      genreName:
        matchedGenre?.nama_genre ??
        (genreId !== null ? `Genre #${genreId}` : null),
      eventTime: ev.waktu_event,
      status: ev.status,
    };
  });

  // Sort: ongoing -> upcoming (soonest first) -> completed/cancelled (most recent first)
  mappedEvents.sort((a, b) => {
    const prioDiff =
      (STATUS_PRIORITY[a.status] ?? 9) - (STATUS_PRIORITY[b.status] ?? 9);
    if (prioDiff !== 0) return prioDiff;

    const timeA = new Date(a.eventTime).getTime();
    const timeB = new Date(b.eventTime).getTime();
    const safeA = Number.isNaN(timeA) ? 0 : timeA;
    const safeB = Number.isNaN(timeB) ? 0 : timeB;

    if (a.status === "upcoming" || a.status === "ongoing") {
      return safeA - safeB;
    }
    return safeB - safeA;
  });

  return {
    events: mappedEvents,
    genres,
    partialErrors,
  };
}

/**
 * Load genres and master venues in parallel for /admin/events/new.
 */
export async function getEventFormDependencies(): Promise<EventFormDependencies> {
  const [genresRes, venuesResult] = await Promise.all([
    fetchPublicApi<GenreRecord[]>("/api/genres"),
    fetchAllVenues(),
  ]);

  const partialErrors: string[] = [];
  if (!genresRes.ok && genresRes.error) partialErrors.push(genresRes.error);
  if (venuesResult.error) partialErrors.push(venuesResult.error);

  return {
    genres: Array.isArray(genresRes.data) ? genresRes.data : [],
    venues: venuesResult.venues,
    partialErrors,
  };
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

/**
 * Load a single event alongside genres and master venues for /admin/events/[id]/edit.
 */
export async function getEventEditPageData(
  id: number
): Promise<EventEditPageData> {
  const [eventRes, genresRes, venuesResult] = await Promise.all([
    fetchPublicApi<EventDetailApiRecord>(`/api/events/${id}`),
    fetchPublicApi<GenreRecord[]>("/api/genres"),
    fetchAllVenues(),
  ]);

  const partialErrors: string[] = [];
  if (!eventRes.ok && eventRes.status !== 404 && eventRes.error) {
    partialErrors.push(eventRes.error);
  }
  if (!genresRes.ok && genresRes.error) partialErrors.push(genresRes.error);
  if (venuesResult.error) partialErrors.push(venuesResult.error);

  const raw = eventRes.ok ? eventRes.data : null;
  const genres: GenreRecord[] = Array.isArray(genresRes.data)
    ? [...genresRes.data]
    : [];
  const venues: VenueRecord[] = [...venuesResult.venues];

  // Ensure the event's existing genre/venue is present in dropdown options even if
  // /api/genres or /api/venues had a partial error or pagination exceeded 400 venues.
  if (raw?.genres && !genres.some((g) => Number(g.id) === Number(raw.genres!.id))) {
    genres.push({
      id: Number(raw.genres.id),
      nama_genre: raw.genres.nama_genre,
      deskripsi: null,
    });
  }
  if (raw?.venues && !venues.some((v) => Number(v.id) === Number(raw.venues!.id))) {
    venues.unshift({
      id: Number(raw.venues.id),
      venue_type_id: Number(raw.venues.venue_type_id),
      nama_venue: raw.venues.nama_venue,
      alamat: raw.venues.alamat,
      kota: raw.venues.kota,
      kapasitas: raw.venues.kapasitas,
      gambar_url: null,
    });
  }

  const normalizedStatus: "upcoming" | "ongoing" | "completed" =
    raw?.status === "ongoing" || raw?.status === "completed"
      ? raw.status
      : "upcoming";

  const event: EventFormInitialData | null = raw
    ? {
        id: Number(raw.id),
        name: raw.nama_event || "",
        eventTime: raw.waktu_event || "",
        genreId:
          raw.genre_id !== null && raw.genre_id !== undefined
            ? Number(raw.genre_id)
            : null,
        deskripsi: raw.deskripsi || "",
        venueId:
          raw.venue_id !== null && raw.venue_id !== undefined
            ? Number(raw.venue_id)
            : null,
        lokasi: raw.lokasi || "",
        detailLokasi: raw.detail_lokasi || "",
        status: normalizedStatus,
        bannerUrl: raw.banner_url || null,
      }
    : null;

  return {
    event,
    notFound: eventRes.status === 404,
    genres,
    venues,
    partialErrors,
  };
}

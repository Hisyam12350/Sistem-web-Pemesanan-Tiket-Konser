import { getApiBaseUrl } from "@/lib/auth";
import {
  parseUsageCount,
  type GenreApiRecord,
  type MasterDataPageData,
  type MasterGenreItem,
  type MasterVenueTypeItem,
  type VenueTypeApiRecord,
} from "@/lib/masterDataValidation";

export type {
  GenreApiRecord,
  MasterDataPageData,
  MasterGenreItem,
  MasterVenueTypeItem,
  VenueTypeApiRecord,
};

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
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

/**
 * Load Master Data page dependencies in 2 parallel SSR calls (Express commit a0385c00):
 * 1. GET /api/venue-types (includes `venue_count` and `updated_at`)
 * 2. GET /api/genres (includes `event_count` and `updated_at`)
 */
export async function getMasterDataPageData(): Promise<MasterDataPageData> {
  const [venueTypesRes, genresRes] = await Promise.all([
    fetchPublicApi<VenueTypeApiRecord[]>("/api/venue-types"),
    fetchPublicApi<GenreApiRecord[]>("/api/genres"),
  ]);

  const partialErrors: string[] = [];

  if (!venueTypesRes.ok) {
    if (venueTypesRes.error) partialErrors.push(venueTypesRes.error);
  } else if (!Array.isArray(venueTypesRes.data)) {
    partialErrors.push("/api/venue-types format data tidak valid");
  }

  if (!genresRes.ok) {
    if (genresRes.error) partialErrors.push(genresRes.error);
  } else if (!Array.isArray(genresRes.data)) {
    partialErrors.push("/api/genres format data tidak valid");
  }

  const rawVenueTypes = Array.isArray(venueTypesRes.data)
    ? venueTypesRes.data
    : [];
  const venueTypes: MasterVenueTypeItem[] = rawVenueTypes
    .map((raw) => {
      const id = Number(raw.id);
      const createdAt = raw.created_at ?? null;
      return {
        id,
        name: raw.nama_tipe?.trim() || `Tipe #${id}`,
        description: raw.deskripsi?.trim() || null,
        icon: raw.ikon?.trim() || null,
        venueCount: parseUsageCount(raw.venue_count),
        createdAt,
        updatedAt: raw.updated_at ?? createdAt,
      };
    })
    .filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    .sort((a, b) => a.id - b.id);

  const rawGenres = Array.isArray(genresRes.data) ? genresRes.data : [];
  const genres: MasterGenreItem[] = rawGenres
    .map((raw) => {
      const id = Number(raw.id);
      const createdAt = raw.created_at ?? null;
      return {
        id,
        name: raw.nama_genre?.trim() || `Genre #${id}`,
        description: raw.deskripsi?.trim() || null,
        eventCount: parseUsageCount(raw.event_count),
        createdAt,
        updatedAt: raw.updated_at ?? createdAt,
      };
    })
    .filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    .sort((a, b) => a.id - b.id);

  return {
    venueTypes,
    genres,
    partialErrors,
  };
}

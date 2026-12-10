import { getApiBaseUrl } from "@/lib/auth";
import {
  mapVenueApiToListItem,
  normalizeVenueSummaryPayload,
  type VenueApiRecord,
  type VenueLinkedEvent,
  type VenueListItem,
  type VenuePagination,
  type VenueSummaryApiPayload,
  type VenueSummaryData,
  type VenueTypeRecord,
  type VenueTypeSummaryCard,
} from "@/lib/venueValidation";

export type {
  VenueApiRecord,
  VenueLinkedEvent,
  VenueListItem,
  VenuePagination,
  VenueSummaryData,
  VenueTypeRecord,
  VenueTypeSummaryCard,
};

export const VENUES_PAGE_SIZE = 6;

export interface VenuesPageData {
  venues: VenueListItem[];
  pagination: VenuePagination;
  summary: VenueSummaryData;
  partialErrors: string[];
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

async function fetchPublicApi<T>(path: string): Promise<{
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

/**
 * Load initial /admin/venues SSR data using just 2 parallel API calls:
 * 1. GET /api/venues/summary (KPI strip, venue types, max capacity, unique cities)
 * 2. GET /api/venues?page=1&limit=6 (enriched with venue_types, linked_event_count, active_event, facility metadata)
 */
export async function getVenuesPageData(): Promise<VenuesPageData> {
  const [summaryRes, venuesRes] = await Promise.all([
    fetchPublicApi<VenueSummaryApiPayload>("/api/venues/summary"),
    fetchPublicApi<VenueApiRecord[]>(
      `/api/venues?page=1&limit=${VENUES_PAGE_SIZE}`
    ),
  ]);

  const partialErrors: string[] = [];
  if (!summaryRes.ok && summaryRes.error) {
    partialErrors.push(summaryRes.error);
  }
  if (!venuesRes.ok && venuesRes.error) {
    partialErrors.push(venuesRes.error);
  }

  const summary = normalizeVenueSummaryPayload(summaryRes.data);
  const rawVenues = Array.isArray(venuesRes.data) ? venuesRes.data : [];

  const fallbackMaxCapacity = rawVenues.reduce((max, item) => {
    const cap =
      item.kapasitas !== null && item.kapasitas !== undefined
        ? Number(item.kapasitas)
        : 0;
    return Number.isFinite(cap) && cap > max ? cap : max;
  }, 0);
  const effectiveMaxCapacity = Math.max(
    summary.maxCapacity,
    fallbackMaxCapacity
  );

  const venues = rawVenues.map((raw) =>
    mapVenueApiToListItem(raw, effectiveMaxCapacity)
  );

  const totalFromPagination = venuesRes.pagination?.total ?? venues.length;
  const totalPagesFromPagination =
    venuesRes.pagination?.total_pages ??
    Math.max(1, Math.ceil(totalFromPagination / VENUES_PAGE_SIZE));

  const pagination: VenuePagination = {
    page: Math.max(1, Number(venuesRes.pagination?.page || 1)),
    limit: Math.max(1, Number(venuesRes.pagination?.limit || VENUES_PAGE_SIZE)),
    total: Math.max(0, Number(totalFromPagination)),
    total_pages: Math.max(1, Number(totalPagesFromPagination)),
  };

  return {
    venues,
    pagination,
    summary: {
      ...summary,
      totalVenues: summaryRes.ok
        ? summary.totalVenues
        : Math.max(summary.totalVenues, pagination.total),
      maxCapacity: effectiveMaxCapacity,
    },
    partialErrors,
  };
}

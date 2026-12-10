import type { EventStatus } from "@/lib/dashboard";

export const MAX_PG_INT = 2_147_483_647;
export const MAX_URL_LENGTH = 2048;
export const MAX_LAYOUT_ZONES = 50;
export const MAX_LAYOUT_ZONE_ROW = 20;

export type VenueZoneColorKey =
  | "emerald"
  | "purple"
  | "blue"
  | "amber"
  | "rose"
  | "slate";

export const VENUE_ZONE_COLOR_OPTIONS: ReadonlyArray<{
  value: VenueZoneColorKey;
  label: string;
}> = [
  { value: "emerald", label: "Hijau (Festival)" },
  { value: "purple", label: "Ungu (VIP)" },
  { value: "blue", label: "Biru (Tribuna)" },
  { value: "amber", label: "Kuning (Gold)" },
  { value: "rose", label: "Merah (VVIP)" },
  { value: "slate", label: "Abu-abu (Umum)" },
];

export interface VenueLayoutZone {
  name: string;
  code?: string | null;
  color?: string | null;
  capacity?: number | null;
  row?: number | null;
}

export const DEFAULT_VENUE_LAYOUT_ZONES: VenueLayoutZone[] = [
  { name: "FESTIVAL A", code: "F-A", color: "emerald", capacity: null, row: 1 },
  { name: "VIP CENTRE", code: "VIP", color: "purple", capacity: null, row: 1 },
  { name: "FESTIVAL B", code: "F-B", color: "emerald", capacity: null, row: 1 },
  {
    name: "TRIBUNA TIMUR (CAT 1)",
    code: "CAT-1",
    color: "blue",
    capacity: null,
    row: 2,
  },
  {
    name: "TRIBUNA BARAT (CAT 2)",
    code: "CAT-2",
    color: "blue",
    capacity: null,
    row: 2,
  },
];

export interface VenueTypeRecord {
  id: number;
  nama_tipe: string;
  deskripsi: string | null;
  ikon: string | null;
  created_at?: string;
}

export interface VenueLinkedEvent {
  id: number;
  name: string;
  status: EventStatus;
  eventTime: string;
}

export interface VenueApiRecord {
  id: number;
  venue_type_id: number;
  nama_venue: string;
  alamat: string;
  kota: string | null;
  kapasitas: number | null;
  gambar_url: string | null;
  jumlah_gerbang?: number | null;
  denah_url?: string | null;
  layout_zones?: VenueLayoutZone[] | null;
  created_at?: string;
  venue_types?: {
    id: number;
    nama_tipe: string;
    ikon: string | null;
  } | null;
  linked_event_count?: number;
  active_event?: {
    id: number;
    nama_event: string;
    status: EventStatus;
    waktu_event: string;
  } | null;
}

export interface VenueListItem {
  id: number;
  venueTypeId: number;
  venueTypeName: string;
  venueTypeIcon: string | null;
  name: string;
  address: string;
  city: string | null;
  capacity: number | null;
  capacityPercent: number;
  gateCount: number | null;
  imageUrl: string | null;
  mapImageUrl: string | null;
  layoutZones: VenueLayoutZone[] | null;
  createdAt: string | null;
  activeEvent: VenueLinkedEvent | null;
  linkedEventCount: number;
}

export interface VenueTypeSummaryCard {
  typeId: number;
  typeName: string;
  iconKey: string | null;
  count: number;
  sampleNames: string[];
}

export interface VenuePagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface VenueSummaryApiPayload {
  total_venues?: number;
  max_capacity?: number;
  by_type?: Array<{
    id: number;
    nama_tipe: string;
    deskripsi?: string | null;
    ikon?: string | null;
    count?: number;
    sample_names?: string[];
  }>;
  cities?: string[];
}

export interface VenueSummaryData {
  totalVenues: number;
  maxCapacity: number;
  venueTypes: VenueTypeRecord[];
  summaryCards: VenueTypeSummaryCard[];
  cities: string[];
}

/**
 * Validate an external HTTP/HTTPS URL (rejects javascript:, data:, file:, etc.).
 */
export function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Compute relative capacity percentage against the largest venue capacity in the catalog.
 */
export function computeCapacityPercent(
  capacity: number | null,
  maxCapacity: number
): number {
  if (capacity === null || capacity <= 0 || maxCapacity <= 0) {
    return 0;
  }
  const raw = Math.round((capacity / maxCapacity) * 100);
  return Math.max(1, Math.min(100, raw));
}

function normalizeLayoutZoneList(raw: unknown): VenueLayoutZone[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const cleaned: VenueLayoutZone[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name) continue;
    const code =
      typeof obj.code === "string" && obj.code.trim() !== ""
        ? obj.code.trim()
        : null;
    const color =
      typeof obj.color === "string" && obj.color.trim() !== ""
        ? obj.color.trim()
        : null;
    const capNum =
      obj.capacity !== null && obj.capacity !== undefined
        ? Number(obj.capacity)
        : null;
    const capacity =
      capNum !== null &&
      Number.isSafeInteger(capNum) &&
      capNum > 0 &&
      capNum <= MAX_PG_INT
        ? capNum
        : null;
    const rowNum =
      obj.row !== null && obj.row !== undefined ? Number(obj.row) : null;
    const row =
      rowNum !== null &&
      Number.isSafeInteger(rowNum) &&
      rowNum > 0 &&
      rowNum <= MAX_LAYOUT_ZONE_ROW
        ? rowNum
        : null;

    cleaned.push({ name, code, color, capacity, row });
  }
  return cleaned.length > 0 ? cleaned : null;
}

/**
 * Map an enriched Express venue record into the UI VenueListItem shape.
 */
export function mapVenueApiToListItem(
  raw: VenueApiRecord,
  maxCapacity: number
): VenueListItem {
  const id = Number(raw.id);
  const venueTypeId = Number(raw.venue_type_id);
  const parsedCapacity =
    raw.kapasitas !== null && raw.kapasitas !== undefined
      ? Number(raw.kapasitas)
      : null;
  const capacity =
    parsedCapacity !== null &&
    Number.isFinite(parsedCapacity) &&
    parsedCapacity > 0
      ? parsedCapacity
      : null;

  const parsedGates =
    raw.jumlah_gerbang !== null && raw.jumlah_gerbang !== undefined
      ? Number(raw.jumlah_gerbang)
      : null;
  const gateCount =
    parsedGates !== null && Number.isFinite(parsedGates) && parsedGates > 0
      ? parsedGates
      : null;

  const activeEvent: VenueLinkedEvent | null = raw.active_event
    ? {
        id: Number(raw.active_event.id),
        name: raw.active_event.nama_event || `Event #${raw.active_event.id}`,
        status: raw.active_event.status,
        eventTime: raw.active_event.waktu_event || "",
      }
    : null;

  const effectiveMaxCap = Math.max(maxCapacity, capacity ?? 0);

  return {
    id,
    venueTypeId,
    venueTypeName: raw.venue_types?.nama_tipe ?? `Tipe #${venueTypeId}`,
    venueTypeIcon: raw.venue_types?.ikon ?? null,
    name: raw.nama_venue || `Venue #${id}`,
    address: raw.alamat || "",
    city: raw.kota?.trim() || null,
    capacity,
    capacityPercent: computeCapacityPercent(capacity, effectiveMaxCap),
    gateCount,
    imageUrl: raw.gambar_url?.trim() || null,
    mapImageUrl:
      raw.denah_url && isValidHttpUrl(raw.denah_url)
        ? raw.denah_url.trim()
        : null,
    layoutZones: normalizeLayoutZoneList(raw.layout_zones),
    createdAt: raw.created_at ?? null,
    activeEvent,
    linkedEventCount: Math.max(0, Number(raw.linked_event_count || 0)),
  };
}

/**
 * Normalize Express GET /api/venues/summary payload into typed client-safe VenueSummaryData.
 */
export function normalizeVenueSummaryPayload(
  raw: VenueSummaryApiPayload | null | undefined
): VenueSummaryData {
  const byType = Array.isArray(raw?.by_type) ? raw.by_type : [];
  const venueTypes: VenueTypeRecord[] = byType.map((item) => ({
    id: Number(item.id),
    nama_tipe: item.nama_tipe,
    deskripsi: item.deskripsi ?? null,
    ikon: item.ikon ?? null,
  }));

  const summaryCards: VenueTypeSummaryCard[] = byType.slice(0, 4).map((item) => ({
    typeId: Number(item.id),
    typeName: item.nama_tipe,
    iconKey: item.ikon ?? null,
    count: Math.max(0, Number(item.count || 0)),
    sampleNames: Array.isArray(item.sample_names)
      ? item.sample_names.filter((n): n is string => typeof n === "string").slice(0, 3)
      : [],
  }));

  const cities = Array.isArray(raw?.cities)
    ? raw.cities
        .filter((c): c is string => typeof c === "string" && c.trim() !== "")
        .map((c) => c.trim())
    : [];

  return {
    totalVenues: Math.max(0, Number(raw?.total_venues || 0)),
    maxCapacity: Math.max(0, Number(raw?.max_capacity || 0)),
    venueTypes,
    summaryCards,
    cities,
  };
}

export const ALLOWED_VENUE_PHOTO_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_VENUE_PHOTO_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type VenuePhotoMode = "upload" | "url" | "keep";

export interface ParsedVenueMutationPayload {
  venue_type_id: number;
  nama_venue: string;
  alamat: string;
  kota: string | null;
  kapasitas: number | null;
  jumlah_gerbang: number | null;
  denah_url: string | null;
  layout_zones: VenueLayoutZone[] | null;
  photoMode: VenuePhotoMode;
  photoFile: File | null;
  externalPhotoUrl: string | null;
  removePhoto: boolean;
}

export function inferAllowedVenuePhotoMime(file: File): string | null {
  if (ALLOWED_VENUE_PHOTO_MIME_TYPES.has(file.type)) {
    return file.type;
  }
  // Some Windows browser configs report an empty MIME string for .webp/.jpg files.
  // Express storageService still verifies actual file magic bytes on the buffer.
  if (!file.type) {
    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".jpg") || lowerName.endsWith(".jpeg")) {
      return "image/jpeg";
    }
    if (lowerName.endsWith(".png")) {
      return "image/png";
    }
    if (lowerName.endsWith(".webp")) {
      return "image/webp";
    }
  }
  return null;
}

/**
 * Validate a venue photo File object against Express Multer rules
 * (JPG/PNG/WEBP only, no SVG, max 5 MB).
 */
export function validateVenuePhotoFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".svg") || file.type === "image/svg+xml") {
    return "Ditolak: File berformat SVG tidak didukung demi keamanan CDN. Gunakan JPG, PNG, atau WEBP.";
  }

  if (!inferAllowedVenuePhotoMime(file)) {
    return "Format file tidak didukung. Hanya gambar JPG, PNG, atau WEBP yang diperbolehkan.";
  }

  if (file.size <= 0) {
    return "File foto venue kosong dan tidak dapat diunggah.";
  }

  if (file.size > MAX_VENUE_PHOTO_SIZE_BYTES) {
    return "Ukuran file foto venue melebihi batas maksimal 5 MB.";
  }

  return null;
}

/**
 * Validate and normalize an array (or JSON string) of layout_zones matching
 * Express venueValidator.js constraints (max 50 zones, row 1..20, capacity int > 0).
 */
export function parseLayoutZonesInput(
  raw: unknown
):
  | { ok: true; zones: VenueLayoutZone[] | null }
  | { ok: false; message: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, zones: null };
  }

  let parsedValue: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: true, zones: null };
    }
    try {
      parsedValue = JSON.parse(trimmed);
    } catch {
      return {
        ok: false,
        message: "Format data zona denah (layout_zones) bukan JSON yang valid.",
      };
    }
  }

  if (parsedValue === null) {
    return { ok: true, zones: null };
  }

  if (!Array.isArray(parsedValue)) {
    return {
      ok: false,
      message: "Data zona denah (layout_zones) harus berupa daftar (array).",
    };
  }

  if (parsedValue.length === 0) {
    return { ok: true, zones: null };
  }

  if (parsedValue.length > MAX_LAYOUT_ZONES) {
    return {
      ok: false,
      message: `Maksimal ${MAX_LAYOUT_ZONES} zona pada denah venue.`,
    };
  }

  const normalized: VenueLayoutZone[] = [];
  for (let idx = 0; idx < parsedValue.length; idx++) {
    const entry = parsedValue[idx];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return {
        ok: false,
        message: `Format zona denah #${idx + 1} tidak valid.`,
      };
    }
    const obj = entry as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name.trim() : "";
    if (!name || name.length > 100) {
      return {
        ok: false,
        message: `Nama zona #${idx + 1} wajib diisi (maksimal 100 karakter).`,
      };
    }

    let code: string | null = null;
    if (obj.code !== undefined && obj.code !== null && obj.code !== "") {
      if (typeof obj.code !== "string" || obj.code.trim().length > 30) {
        return {
          ok: false,
          message: `Kode zona "${name}" maksimal 30 karakter.`,
        };
      }
      code = obj.code.trim() || null;
    }

    let color: string | null = null;
    if (obj.color !== undefined && obj.color !== null && obj.color !== "") {
      if (typeof obj.color !== "string" || obj.color.trim().length > 30) {
        return {
          ok: false,
          message: `Warna zona "${name}" maksimal 30 karakter.`,
        };
      }
      color = obj.color.trim() || null;
    }

    let capacity: number | null = null;
    if (
      obj.capacity !== undefined &&
      obj.capacity !== null &&
      String(obj.capacity).trim() !== ""
    ) {
      if (typeof obj.capacity === "boolean") {
        return {
          ok: false,
          message: `Kapasitas zona "${name}" harus berupa bilangan bulat positif.`,
        };
      }
      const capStr = String(obj.capacity).trim();
      const capNum = Number(capStr);
      if (
        !/^\d+$/.test(capStr) ||
        !Number.isSafeInteger(capNum) ||
        capNum <= 0 ||
        capNum > MAX_PG_INT
      ) {
        return {
          ok: false,
          message: `Kapasitas zona "${name}" harus berupa bilangan bulat positif.`,
        };
      }
      capacity = capNum;
    }

    let row: number | null = null;
    if (
      obj.row !== undefined &&
      obj.row !== null &&
      String(obj.row).trim() !== ""
    ) {
      if (typeof obj.row === "boolean") {
        return {
          ok: false,
          message: `Baris zona "${name}" harus antara 1 sampai ${MAX_LAYOUT_ZONE_ROW}.`,
        };
      }
      const rowStr = String(obj.row).trim();
      const rowNum = Number(rowStr);
      if (
        !/^\d+$/.test(rowStr) ||
        !Number.isSafeInteger(rowNum) ||
        rowNum <= 0 ||
        rowNum > MAX_LAYOUT_ZONE_ROW
      ) {
        return {
          ok: false,
          message: `Baris zona "${name}" harus bilangan bulat antara 1 sampai ${MAX_LAYOUT_ZONE_ROW}.`,
        };
      }
      row = rowNum;
    }

    normalized.push({ name, code, color, capacity, row });
  }

  return { ok: true, zones: normalized };
}

function getFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Parse and validate incoming multipart/form-data from VenueFormModal on the Next.js server
 * before forwarding to Express POST /api/venues or PUT /api/venues/:id.
 */
export function parseVenueFormData(
  formData: FormData
):
  | { ok: true; data: ParsedVenueMutationPayload }
  | { ok: false; message: string } {
  const venueTypeRaw = getFormString(formData, "venue_type_id");
  const nama_venue = getFormString(formData, "nama_venue");
  const alamat = getFormString(formData, "alamat");
  const kotaRaw = getFormString(formData, "kota");
  const kapasitasRaw = getFormString(formData, "kapasitas");
  const jumlahGerbangRaw = getFormString(formData, "jumlah_gerbang");
  const denahUrlRaw = getFormString(formData, "denah_url");
  const layoutZonesRaw = getFormString(formData, "layout_zones");
  const photoModeRaw = getFormString(formData, "photo_mode");
  const externalPhotoUrlRaw = getFormString(formData, "gambar_url");
  const removePhoto = getFormString(formData, "remove_photo") === "true";

  const venueTypeId = Number(venueTypeRaw);
  if (
    !venueTypeRaw ||
    !/^\d+$/.test(venueTypeRaw) ||
    !Number.isSafeInteger(venueTypeId) ||
    venueTypeId <= 0 ||
    venueTypeId > MAX_PG_INT
  ) {
    return {
      ok: false,
      message: "Tipe tempat (venue_type_id) wajib dipilih.",
    };
  }

  if (!nama_venue || nama_venue.length > 255) {
    return {
      ok: false,
      message: "Nama venue wajib diisi (maksimal 255 karakter).",
    };
  }

  if (!alamat || alamat.length > 1000) {
    return {
      ok: false,
      message: "Alamat lengkap venue wajib diisi (maksimal 1000 karakter).",
    };
  }

  if (kotaRaw.length > 100) {
    return {
      ok: false,
      message: "Nama kota / kabupaten maksimal 100 karakter.",
    };
  }

  let kapasitas: number | null = null;
  if (kapasitasRaw) {
    const parsedCap = Number(kapasitasRaw);
    if (
      !/^\d+$/.test(kapasitasRaw) ||
      !Number.isSafeInteger(parsedCap) ||
      parsedCap <= 0 ||
      parsedCap > MAX_PG_INT
    ) {
      return {
        ok: false,
        message: "Kapasitas maksimal harus berupa bilangan bulat positif.",
      };
    }
    kapasitas = parsedCap;
  }

  let jumlah_gerbang: number | null = null;
  if (jumlahGerbangRaw) {
    const parsedGates = Number(jumlahGerbangRaw);
    if (
      !/^\d+$/.test(jumlahGerbangRaw) ||
      !Number.isSafeInteger(parsedGates) ||
      parsedGates <= 0 ||
      parsedGates > MAX_PG_INT
    ) {
      return {
        ok: false,
        message: "Jumlah pintu / gerbang harus berupa bilangan bulat positif.",
      };
    }
    jumlah_gerbang = parsedGates;
  }

  let denah_url: string | null = null;
  if (denahUrlRaw) {
    if (!isValidHttpUrl(denahUrlRaw)) {
      return {
        ok: false,
        message:
          "URL gambar denah harus berupa alamat http:// atau https:// yang valid (maksimal 2048 karakter).",
      };
    }
    denah_url = denahUrlRaw;
  }

  const parsedZones = parseLayoutZonesInput(layoutZonesRaw);
  if (!parsedZones.ok) {
    return { ok: false, message: parsedZones.message };
  }

  const photoMode: VenuePhotoMode =
    photoModeRaw === "upload" || photoModeRaw === "url" ? photoModeRaw : "keep";

  let photoFile: File | null = null;
  let externalPhotoUrl: string | null = null;

  if (!removePhoto) {
    const photoEntry = formData.get("gambar");
    if (
      photoEntry instanceof File &&
      (photoEntry.size > 0 || photoEntry.name.trim() !== "")
    ) {
      const fileError = validateVenuePhotoFile(photoEntry);
      if (fileError) {
        return { ok: false, message: fileError };
      }
      photoFile = photoEntry;
    } else if (externalPhotoUrlRaw) {
      if (!isValidHttpUrl(externalPhotoUrlRaw)) {
        return {
          ok: false,
          message:
            "URL gambar venue harus berupa alamat http:// atau https:// yang valid (maksimal 2048 karakter).",
        };
      }
      externalPhotoUrl = externalPhotoUrlRaw;
    }
  }

  return {
    ok: true,
    data: {
      venue_type_id: venueTypeId,
      nama_venue,
      alamat,
      kota: kotaRaw ? kotaRaw : null,
      kapasitas,
      jumlah_gerbang,
      denah_url,
      layout_zones: parsedZones.zones,
      photoMode,
      photoFile,
      externalPhotoUrl,
      removePhoto,
    },
  };
}

/**
 * Build the outgoing Express fetch RequestInit aligned with commit b6db84ba:
 * - Uses `multipart/form-data` (field `gambar`) when a new photo file is attached.
 *   Express `venueValidator.js` converts empty strings `""` to `null` cleanly for optional fields.
 * - Uses `application/json` when no new file is attached (avoids uploadLimiter and supports
 *   setting external `gambar_url`, deleting photo via `gambar_url: null`, or preserving existing photo).
 */
export function buildExpressVenueRequestInit(
  method: "POST" | "PUT",
  token: string,
  parsed: ParsedVenueMutationPayload
): RequestInit {
  if (parsed.photoFile) {
    const outForm = new FormData();
    outForm.append("venue_type_id", String(parsed.venue_type_id));
    outForm.append("nama_venue", parsed.nama_venue);
    outForm.append("alamat", parsed.alamat);
    outForm.append("kota", parsed.kota ?? "");
    outForm.append(
      "kapasitas",
      parsed.kapasitas !== null ? String(parsed.kapasitas) : ""
    );
    outForm.append(
      "jumlah_gerbang",
      parsed.jumlah_gerbang !== null ? String(parsed.jumlah_gerbang) : ""
    );
    outForm.append("denah_url", parsed.denah_url ?? "");
    outForm.append(
      "layout_zones",
      parsed.layout_zones && parsed.layout_zones.length > 0
        ? JSON.stringify(parsed.layout_zones)
        : ""
    );

    const resolvedMime = inferAllowedVenuePhotoMime(parsed.photoFile);
    const typedPhoto =
      parsed.photoFile.type || !resolvedMime
        ? parsed.photoFile
        : new File([parsed.photoFile], parsed.photoFile.name, {
            type: resolvedMime,
          });
    outForm.append("gambar", typedPhoto, typedPhoto.name);

    return {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: outForm,
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    };
  }

  const jsonBody: Record<string, unknown> = {
    venue_type_id: parsed.venue_type_id,
    nama_venue: parsed.nama_venue,
    alamat: parsed.alamat,
    kota: parsed.kota,
    kapasitas: parsed.kapasitas,
    jumlah_gerbang: parsed.jumlah_gerbang,
    denah_url: parsed.denah_url,
    layout_zones: parsed.layout_zones,
  };

  if (parsed.removePhoto) {
    jsonBody.gambar_url = null;
  } else if (parsed.photoMode === "url") {
    jsonBody.gambar_url = parsed.externalPhotoUrl;
  } else if (method === "POST" && parsed.externalPhotoUrl) {
    jsonBody.gambar_url = parsed.externalPhotoUrl;
  }

  return {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(jsonBody),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  };
}

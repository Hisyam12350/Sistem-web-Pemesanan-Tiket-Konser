export const MAX_PG_INT = 2_147_483_647;
export const MAX_MASTER_NAME_LENGTH = 100;
export const MAX_MASTER_DESCRIPTION_LENGTH = 500;
export const MAX_VENUE_TYPE_ICON_LENGTH = 50;
export const ICON_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type VenueTypeIconPreset =
  | "stadium"
  | "apartment"
  | "park"
  | "theater"
  | "location";

export const VENUE_TYPE_ICON_OPTIONS: ReadonlyArray<{
  value: VenueTypeIconPreset;
  label: string;
  hint: string;
}> = [
  { value: "stadium", label: "Stadion & Arena", hint: "Tema Biru" },
  { value: "apartment", label: "Indoor Hall", hint: "Tema Ungu" },
  { value: "park", label: "Outdoor Park", hint: "Tema Hijau" },
  { value: "theater", label: "Convention & Teater", hint: "Tema Kuning" },
  { value: "location", label: "Lokasi Umum", hint: "Tema Standar" },
];

export interface VenueTypeApiRecord {
  id: number;
  nama_tipe: string;
  deskripsi: string | null;
  ikon: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  venue_count?: number | null;
}

export interface GenreApiRecord {
  id: number;
  nama_genre: string;
  deskripsi: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  event_count?: number | null;
}

export interface MasterVenueTypeItem {
  id: number;
  name: string;
  description: string | null;
  icon: string | null;
  venueCount: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MasterGenreItem {
  id: number;
  name: string;
  description: string | null;
  eventCount: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MasterDataPageData {
  venueTypes: MasterVenueTypeItem[];
  genres: MasterGenreItem[];
  partialErrors: string[];
}

export interface ValidatedVenueTypePayload {
  nama_tipe: string;
  deskripsi: string | null;
  ikon: string | null;
}

export type ValidatedCreateVenueTypePayload = ValidatedVenueTypePayload;

export interface ValidatedGenrePayload {
  nama_genre: string;
  deskripsi: string | null;
}

/**
 * Safely parse a non-negative integer usage count from API payload (`null` if missing/invalid).
 */
export function parseUsageCount(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "" || typeof raw === "boolean") {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.trunc(num));
}

/**
 * Validate POST /api/venue-types & PUT /api/venue-types/:id JSON payload before forwarding to Express.
 * Enforces `ICON_SLUG_REGEX` matching API/validators/venueTypeValidator.js.
 */
export function validateVenueTypePayload(
  body: unknown
):
  | { ok: true; data: ValidatedVenueTypePayload }
  | { ok: false; message: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "Format payload tipe tempat tidak valid." };
  }

  const obj = body as Record<string, unknown>;
  const rawName = typeof obj.nama_tipe === "string" ? obj.nama_tipe.trim() : "";

  if (!rawName) {
    return { ok: false, message: "Nama tipe tempat wajib diisi." };
  }

  if (rawName.length > MAX_MASTER_NAME_LENGTH) {
    return {
      ok: false,
      message: `Nama tipe tempat maksimal ${MAX_MASTER_NAME_LENGTH} karakter.`,
    };
  }

  let deskripsi: string | null = null;
  if (obj.deskripsi !== undefined && obj.deskripsi !== null) {
    if (typeof obj.deskripsi !== "string") {
      return { ok: false, message: "Deskripsi tipe tempat harus berupa teks." };
    }
    const trimmedDesc = obj.deskripsi.trim();
    if (trimmedDesc.length > MAX_MASTER_DESCRIPTION_LENGTH) {
      return {
        ok: false,
        message: `Deskripsi tipe tempat maksimal ${MAX_MASTER_DESCRIPTION_LENGTH} karakter.`,
      };
    }
    deskripsi = trimmedDesc || null;
  }

  let ikon: string | null = null;
  if (obj.ikon !== undefined && obj.ikon !== null) {
    if (typeof obj.ikon !== "string") {
      return { ok: false, message: "Ikon tipe tempat harus berupa teks." };
    }
    const trimmedIcon = obj.ikon.trim();
    if (trimmedIcon.length > MAX_VENUE_TYPE_ICON_LENGTH) {
      return {
        ok: false,
        message: `Kode ikon maksimal ${MAX_VENUE_TYPE_ICON_LENGTH} karakter.`,
      };
    }
    if (trimmedIcon && !ICON_SLUG_REGEX.test(trimmedIcon)) {
      return {
        ok: false,
        message:
          "Ikon hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).",
      };
    }
    ikon = trimmedIcon || null;
  }

  return {
    ok: true,
    data: {
      nama_tipe: rawName,
      deskripsi,
      ikon,
    },
  };
}

export const validateCreateVenueTypePayload = validateVenueTypePayload;

/**
 * Validate POST /api/genres & PUT /api/genres/:id JSON payload before forwarding to Express.
 * Always trims `nama_genre` and normalizes empty `deskripsi` to `null`.
 */
export function validateGenrePayload(
  body: unknown
):
  | { ok: true; data: ValidatedGenrePayload }
  | { ok: false; message: string } {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "Format payload genre musik tidak valid." };
  }

  const obj = body as Record<string, unknown>;
  const rawName =
    typeof obj.nama_genre === "string" ? obj.nama_genre.trim() : "";

  if (!rawName) {
    return { ok: false, message: "Nama genre musik wajib diisi." };
  }

  if (rawName.length > MAX_MASTER_NAME_LENGTH) {
    return {
      ok: false,
      message: `Nama genre musik maksimal ${MAX_MASTER_NAME_LENGTH} karakter.`,
    };
  }

  let deskripsi: string | null = null;
  if (obj.deskripsi !== undefined && obj.deskripsi !== null) {
    if (typeof obj.deskripsi !== "string") {
      return { ok: false, message: "Deskripsi genre musik harus berupa teks." };
    }
    const trimmedDesc = obj.deskripsi.trim();
    if (trimmedDesc.length > MAX_MASTER_DESCRIPTION_LENGTH) {
      return {
        ok: false,
        message: `Deskripsi genre maksimal ${MAX_MASTER_DESCRIPTION_LENGTH} karakter.`,
      };
    }
    deskripsi = trimmedDesc || null;
  }

  return {
    ok: true,
    data: {
      nama_genre: rawName,
      deskripsi,
    },
  };
}

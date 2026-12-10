export const ALLOWED_BANNER_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_BANNER_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_STATUSES = new Set(["upcoming", "ongoing", "completed"]);

export interface ParsedEventMutationPayload {
  nama_event: string;
  waktu_event: string;
  genre_id: number;
  deskripsi: string | null;
  venue_id: number | null;
  lokasi: string;
  detail_lokasi: string | null;
  status: "upcoming" | "ongoing" | "completed";
  bannerFile: File | null;
  removeBanner: boolean;
}

export interface ExpressValidationEnvelope {
  success?: boolean;
  message?: string;
  data?: unknown;
  errors?: Record<string, string[] | undefined> | Array<{ message?: string }>;
}

export function extractExpressValidationMessage(
  errors: ExpressValidationEnvelope["errors"]
): string | undefined {
  if (!errors) return undefined;
  if (Array.isArray(errors)) {
    return errors.find((item) => typeof item?.message === "string")?.message;
  }
  if (typeof errors === "object") {
    for (const messages of Object.values(errors)) {
      if (Array.isArray(messages) && typeof messages[0] === "string") {
        return messages[0];
      }
    }
  }
  return undefined;
}

function inferAllowedBannerMime(file: File): string | null {
  if (ALLOWED_BANNER_MIME_TYPES.has(file.type)) {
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
 * Validate a banner File object against the same rules enforced by Express Multer
 * (JPG/PNG/WEBP only, no SVG, max 5 MB).
 */
export function validateBannerFile(file: File): string | null {
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".svg") || file.type === "image/svg+xml") {
    return "Ditolak: File berformat SVG tidak didukung demi keamanan CDN. Gunakan JPG, PNG, atau WEBP.";
  }

  if (!inferAllowedBannerMime(file)) {
    return "Format file tidak didukung. Hanya gambar JPG, PNG, atau WEBP yang diperbolehkan.";
  }

  if (file.size <= 0) {
    return "File banner kosong dan tidak dapat diunggah.";
  }

  if (file.size > MAX_BANNER_SIZE_BYTES) {
    return "Ukuran file banner melebihi batas maksimal 5 MB.";
  }

  return null;
}

function getFormString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/**
 * Parse and validate incoming multipart/form-data from EventFormClient on the Next.js server
 * before forwarding to Express POST /api/events or PUT /api/events/:id.
 */
export function parseEventFormData(
  formData: FormData
): { ok: true; data: ParsedEventMutationPayload } | { ok: false; message: string } {
  const nama_event = getFormString(formData, "nama_event");
  const waktu_event = getFormString(formData, "waktu_event");
  const genreRaw = getFormString(formData, "genre_id");
  const deskripsiRaw = getFormString(formData, "deskripsi");
  const venueRaw = getFormString(formData, "venue_id");
  const lokasi = getFormString(formData, "lokasi");
  const detailLokasiRaw = getFormString(formData, "detail_lokasi");
  const statusRaw = getFormString(formData, "status") || "upcoming";
  const removeBanner = getFormString(formData, "remove_banner") === "true";

  if (!nama_event || nama_event.length > 255) {
    return {
      ok: false,
      message: "Nama event konser wajib diisi (maksimal 255 karakter).",
    };
  }

  // Must match Express Zod `z.string().datetime({ offset: true })`
  if (
    !waktu_event ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      waktu_event
    ) ||
    Number.isNaN(new Date(waktu_event).getTime())
  ) {
    return {
      ok: false,
      message: "Format waktu & tanggal event tidak valid (ISO 8601 WIB).",
    };
  }

  const genreId = Number(genreRaw);
  if (
    !genreRaw ||
    !/^\d+$/.test(genreRaw) ||
    !Number.isSafeInteger(genreId) ||
    genreId <= 0
  ) {
    return {
      ok: false,
      message: "Genre musik wajib dipilih.",
    };
  }

  let venueId: number | null = null;
  if (venueRaw && venueRaw !== "custom") {
    const parsedVenue = Number(venueRaw);
    if (
      !/^\d+$/.test(venueRaw) ||
      !Number.isSafeInteger(parsedVenue) ||
      parsedVenue <= 0
    ) {
      return {
        ok: false,
        message: "Pilihan Master Venue tidak valid.",
      };
    }
    venueId = parsedVenue;
  }

  if (!lokasi || lokasi.length > 500) {
    return {
      ok: false,
      message: "Alamat & nama tempat (lokasi) wajib diisi (maksimal 500 karakter).",
    };
  }

  if (deskripsiRaw.length > 2000) {
    return {
      ok: false,
      message: "Deskripsi konser maksimal 2000 karakter.",
    };
  }

  if (detailLokasiRaw.length > 1000) {
    return {
      ok: false,
      message: "Detail tambahan lokasi maksimal 1000 karakter.",
    };
  }

  if (!ALLOWED_STATUSES.has(statusRaw)) {
    return {
      ok: false,
      message: "Status publikasi acara tidak valid.",
    };
  }

  const bannerEntry = formData.get("banner");
  let bannerFile: File | null = null;
  if (bannerEntry instanceof File && bannerEntry.size > 0) {
    const fileError = validateBannerFile(bannerEntry);
    if (fileError) {
      return { ok: false, message: fileError };
    }
    bannerFile = bannerEntry;
  }

  return {
    ok: true,
    data: {
      nama_event,
      waktu_event,
      genre_id: genreId,
      deskripsi: deskripsiRaw ? deskripsiRaw : null,
      venue_id: venueId,
      lokasi,
      detail_lokasi: detailLokasiRaw ? detailLokasiRaw : null,
      status: statusRaw as "upcoming" | "ongoing" | "completed",
      bannerFile,
      removeBanner,
    },
  };
}

/**
 * Build the outgoing Express fetch init:
 * - Uses `multipart/form-data` when a banner file is attached (Multer upload).
 * - Uses `application/json` when no banner file is attached (enables sending `banner_url: null`
 *   cleanly on Edit when clearing an existing banner).
 */
export function buildExpressEventRequestInit(
  method: "POST" | "PUT",
  token: string,
  parsed: ParsedEventMutationPayload
): RequestInit {
  if (parsed.bannerFile) {
    const outForm = new FormData();
    outForm.append("nama_event", parsed.nama_event);
    outForm.append("waktu_event", parsed.waktu_event);
    outForm.append("genre_id", String(parsed.genre_id));
    outForm.append("venue_id", parsed.venue_id !== null ? String(parsed.venue_id) : "");
    outForm.append("lokasi", parsed.lokasi);
    outForm.append("deskripsi", parsed.deskripsi ?? "");
    outForm.append("detail_lokasi", parsed.detail_lokasi ?? "");
    outForm.append("status", parsed.status);
    const resolvedMime = inferAllowedBannerMime(parsed.bannerFile);
    const typedBanner =
      parsed.bannerFile.type || !resolvedMime
        ? parsed.bannerFile
        : new File([parsed.bannerFile], parsed.bannerFile.name, {
            type: resolvedMime,
          });
    outForm.append("banner", typedBanner, typedBanner.name);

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
    nama_event: parsed.nama_event,
    waktu_event: parsed.waktu_event,
    genre_id: parsed.genre_id,
    venue_id: parsed.venue_id,
    lokasi: parsed.lokasi,
    deskripsi: parsed.deskripsi,
    detail_lokasi: parsed.detail_lokasi,
    status: parsed.status,
  };

  if (method === "PUT" && parsed.removeBanner) {
    jsonBody.banner_url = null;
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

const ID_DAYS = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

const ID_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

const ID_MONTHS_LONG = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * Convert an ISO timestamp or Date to deterministic UTC+7 (WIB) wall-clock parts
 * without relying on host ICU locale data (prevents SSR/client hydration mismatches).
 */
function toWibParts(input: Date | string) {
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    dayOfWeek: shifted.getUTCDay(),
    day: shifted.getUTCDate(),
    month: shifted.getUTCMonth(),
    year: shifted.getUTCFullYear(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
  };
}

/**
 * Format an integer count with deterministic Indonesian dot thousands separators (e.g. "12.000").
 */
export function formatNumberId(value: number): string {
  const safeValue = Number.isFinite(value) ? Math.round(value) : 0;
  const sign = safeValue < 0 ? "-" : "";
  const digits = String(Math.abs(safeValue)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    "."
  );
  return `${sign}${digits}`;
}

/**
 * Format numeric values into Indonesian Rupiah (e.g. "Rp 184.500.000").
 */
export function formatRupiah(amount: number): string {
  return `Rp ${formatNumberId(amount)}`;
}

/**
 * Format an ISO timestamp as short Indonesian date "13 Okt 2026" in WIB (UTC+7).
 */
export function formatShortDateWib(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const parts = toWibParts(isoDate);
  if (!parts) return "—";
  const monthName = ID_MONTHS_SHORT[parts.month];
  return `${parts.day} ${monthName} ${parts.year}`;
}

/**
 * Format an event ISO timestamp as "28 Nov 2026 • 19:30 WIB".
 */
export function formatEventDateWib(isoDate: string): string {
  const parts = toWibParts(isoDate);
  if (!parts) {
    return "Jadwal belum ditentukan";
  }

  const monthName = ID_MONTHS_SHORT[parts.month];
  return `${pad2(parts.day)} ${monthName} ${parts.year} • ${pad2(parts.hours)}:${pad2(parts.minutes)} WIB`;
}

/**
 * Format a full executive header timestamp as "Minggu, 29 November 2026 • 17:05 WIB".
 */
export function formatExecutiveDateWib(dateInput: Date | string): string {
  const parts = toWibParts(dateInput);
  if (!parts) {
    return "";
  }

  const dayName = ID_DAYS[parts.dayOfWeek];
  const monthName = ID_MONTHS_LONG[parts.month];
  return `${dayName}, ${parts.day} ${monthName} ${parts.year} • ${pad2(parts.hours)}:${pad2(parts.minutes)} WIB`;
}

/**
 * Derive a 2-character avatar monogram from a staff username.
 */
export function getUserInitials(username: string): string {
  const cleaned = username.trim();
  if (!cleaned) return "OV";

  const words = cleaned.split(/[\s._-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }

  // Handle patterns like "Admin1" -> "A1", "SuperAdmin" -> "SA"
  const upperMatches = cleaned.match(/[A-Z]/g);
  const digitMatches = cleaned.match(/\d/);
  if (upperMatches && upperMatches.length >= 2) {
    return `${upperMatches[0]}${upperMatches[1]}`.toUpperCase();
  }
  if (digitMatches) {
    return `${cleaned[0]}${digitMatches[0]}`.toUpperCase();
  }

  return cleaned.slice(0, 2).toUpperCase();
}

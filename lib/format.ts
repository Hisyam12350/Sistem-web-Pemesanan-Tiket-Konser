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
    seconds: shifted.getUTCSeconds(),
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
 * Format an event ISO timestamp into separate deterministic WIB date & time parts
 * (e.g. { date: "14 Nov 2026", time: "19:00 WIB" }).
 */
export function formatEventDatePartsWib(isoDate: string): {
  date: string;
  time: string;
} {
  const parts = toWibParts(isoDate);
  if (!parts) {
    return { date: "Jadwal belum ditentukan", time: "—" };
  }

  const monthName = ID_MONTHS_SHORT[parts.month];
  return {
    date: `${pad2(parts.day)} ${monthName} ${parts.year}`,
    time: `${pad2(parts.hours)}:${pad2(parts.minutes)} WIB`,
  };
}

/**
 * Convert an ISO timestamp into a deterministic WIB (UTC+7) value suitable for
 * `<input type="datetime-local">` ("YYYY-MM-DDTHH:mm").
 */
export function toWibDateTimeLocalValue(isoDate?: string | null): string {
  if (!isoDate) return "";
  const parts = toWibParts(isoDate);
  if (!parts) return "";
  return `${parts.year}-${pad2(parts.month + 1)}-${pad2(parts.day)}T${pad2(parts.hours)}:${pad2(parts.minutes)}`;
}

/**
 * Convert a `<input type="datetime-local">` value ("YYYY-MM-DDTHH:mm" or with seconds)
 * into an ISO 8601 string with explicit WIB offset ("YYYY-MM-DDTHH:mm:00+07:00")
 * required by Express Zod `z.string().datetime({ offset: true })`.
 */
export function wibDateTimeLocalToIso(localValue: string): string | null {
  const trimmed = localValue.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    trimmed
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const seconds = match[6] ? Number(match[6]) : 0;

  // Validate calendar bounds (reject e.g. 2026-02-31)
  const check = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hours ||
    check.getUTCMinutes() !== minutes ||
    check.getUTCSeconds() !== seconds
  ) {
    return null;
  }

  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${pad2(seconds)}+07:00`;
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
 * Format an ISO timestamp as deterministic WIB time "19:42" (UTC+7).
 */
export function formatTimeWib(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const parts = toWibParts(isoDate);
  if (!parts) return "—";
  return `${pad2(parts.hours)}:${pad2(parts.minutes)}`;
}

/**
 * Format an ISO timestamp as deterministic WIB time with seconds "18:42:15 WIB" (UTC+7).
 */
export function formatTimeWithSecondsWib(isoDate?: string | null): string {
  if (!isoDate) return "—";
  const parts = toWibParts(isoDate);
  if (!parts) return "—";
  return `${pad2(parts.hours)}:${pad2(parts.minutes)}:${pad2(parts.seconds)} WIB`;
}

/**
 * Compute deterministic sold percentage, Indonesian label (handling small <1% values
 * without misleading 0%), and minimum visible progress bar width.
 */
export function formatSoldPercentage(
  sold: number,
  total: number
): { percent: number; label: string; barWidth: number } {
  if (total <= 0 || sold <= 0) {
    return { percent: 0, label: "0%", barWidth: 0 };
  }
  const raw = (sold / total) * 100;
  const clamped = Math.min(100, Math.max(0, raw));
  if (clamped >= 100) {
    return { percent: 100, label: "100%", barWidth: 100 };
  }
  if (clamped < 0.1) {
    return { percent: clamped, label: "<0,1%", barWidth: 2 };
  }
  const rounded1 = Math.round(clamped * 10) / 10;
  const label = Number.isInteger(rounded1)
    ? `${rounded1}%`
    : `${String(rounded1).replace(".", ",")}%`;
  return {
    percent: rounded1,
    label,
    barWidth: Math.max(2, Math.min(100, clamped)),
  };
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

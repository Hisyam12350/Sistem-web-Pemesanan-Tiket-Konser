"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Grid2X2Plus, Info, Loader2, X } from "lucide-react";
import type { TicketCategoryItem } from "@/lib/eventDetail";
import { formatNumberId } from "@/lib/format";

interface GenerateSeatsModalProps {
  categories: TicketCategoryItem[];
  defaultCategoryId: number | null;
  currentCategorySeatCount?: number | null;
  onClose: () => void;
  onGenerated: (targetCategoryId: number, message: string) => void;
  onSessionExpired: () => void;
}

function suggestPrefixFromCategory(name?: string | null): string {
  if (!name) return "SEAT-";
  const cleaned = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return "SEAT-";
  const firstToken = cleaned[0];
  if (firstToken.length <= 5) {
    return `${firstToken}-`;
  }
  return `${firstToken.slice(0, 4)}-`;
}

export function GenerateSeatsModal({
  categories,
  defaultCategoryId,
  currentCategorySeatCount,
  onClose,
  onGenerated,
  onSessionExpired,
}: GenerateSeatsModalProps) {
  const initialCatId =
    defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)
      ? defaultCategoryId
      : (categories[0]?.id ?? 0);

  const initialCategory =
    categories.find((c) => c.id === initialCatId) ?? null;
  const initialRemaining =
    initialCategory &&
    initialCatId === defaultCategoryId &&
    typeof currentCategorySeatCount === "number"
      ? Math.max(0, initialCategory.kuota_total - currentCategorySeatCount)
      : null;

  const [kategoriId, setKategoriId] = useState<number>(initialCatId);
  const [prefix, setPrefix] = useState(() =>
    suggestPrefixFromCategory(initialCategory?.nama_kategori)
  );
  const [startNumberInput, setStartNumberInput] = useState(() =>
    initialCatId === defaultCategoryId &&
    typeof currentCategorySeatCount === "number" &&
    currentCategorySeatCount > 0
      ? String(currentCategorySeatCount + 1)
      : "1"
  );
  const [jumlahInput, setJumlahInput] = useState(() => {
    if (initialRemaining !== null && initialRemaining > 0) {
      return String(Math.min(50, initialRemaining));
    }
    return "50";
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<string[]>([]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, submitting]);

  const selectedCategory =
    categories.find((c) => c.id === kategoriId) ?? null;

  const remainingGeneratable =
    selectedCategory &&
    kategoriId === defaultCategoryId &&
    typeof currentCategorySeatCount === "number"
      ? Math.max(0, selectedCategory.kuota_total - currentCategorySeatCount)
      : null;

  const trimmedPrefix = prefix.trim();
  const parsedStart = Number(startNumberInput);
  const parsedJumlah = Number(jumlahInput);
  const validRange =
    Number.isInteger(parsedStart) &&
    parsedStart >= 1 &&
    Number.isInteger(parsedJumlah) &&
    parsedJumlah >= 1 &&
    parsedJumlah <= 500;

  const previewFirst = validRange ? `${trimmedPrefix}${parsedStart}` : null;
  const previewLast = validRange
    ? `${trimmedPrefix}${parsedStart + parsedJumlah - 1}`
    : null;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setDuplicates([]);

    if (!kategoriId || !selectedCategory) {
      setErrorMessage("Pilih kategori target terlebih dahulu.");
      return;
    }
    if (trimmedPrefix.length > 10) {
      setErrorMessage("Prefix kode kursi maksimal 10 karakter.");
      return;
    }
    if (!Number.isInteger(parsedStart) || parsedStart < 1) {
      setErrorMessage("Nomor mulai harus berupa bilangan bulat minimal 1.");
      return;
    }
    if (
      !Number.isInteger(parsedJumlah) ||
      parsedJumlah < 1 ||
      parsedJumlah > 500
    ) {
      setErrorMessage(
        "Jumlah kursi harus berupa bilangan bulat antara 1 hingga 500."
      );
      return;
    }

    if (remainingGeneratable !== null && parsedJumlah > remainingGeneratable) {
      setErrorMessage(
        remainingGeneratable === 0
          ? `Slot kursi untuk kategori "${selectedCategory.nama_kategori}" sudah penuh (${formatNumberId(selectedCategory.kuota_total)} kursi). Naikkan kuota total kategori terlebih dahulu.`
          : `Jumlah kursi (${formatNumberId(parsedJumlah)}) melebihi sisa slot kuota kategori (${formatNumberId(remainingGeneratable)} kursi tersisa).`
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/seats/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kategori_id: kategoriId,
          prefix: trimmedPrefix,
          start_number: parsedStart,
          jumlah: parsedJumlah,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        duplicates?: string[];
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal generate kursi massal.");
        if (Array.isArray(payload.duplicates)) {
          setDuplicates(payload.duplicates);
        }
        return;
      }

      onGenerated(
        kategoriId,
        payload.message ||
          `${formatNumberId(parsedJumlah)} kursi baru berhasil dibuat (${previewFirst} s/d ${previewLast}).`
      );
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat generate kursi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="generate-seats-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3
              id="generate-seats-title"
              className="text-base font-heading font-bold text-slate-900"
            >
              Generate Kursi Massal
            </h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              POST /api/seats/generate
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs sm:text-sm">
          {errorMessage ? (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs space-y-1.5"
            >
              <div className="flex items-start gap-2">
                <AlertCircle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
              {duplicates.length > 0 ? (
                <div className="pl-6 font-mono text-[11px] text-rose-700 break-words">
                  Duplikat: {duplicates.slice(0, 12).join(", ")}
                  {duplicates.length > 12
                    ? ` (+${duplicates.length - 12} lainnya)`
                    : ""}
                </div>
              ) : null}
            </div>
          ) : null}

          <div>
            <label
              htmlFor="genTargetCategory"
              className="block font-semibold text-slate-700 mb-1"
            >
              Pilih Kategori Target <span className="text-rose-500">*</span>
            </label>
            <select
              id="genTargetCategory"
              required
              disabled={submitting}
              value={kategoriId}
              onChange={(e) => {
                const nextId = Number(e.target.value);
                setKategoriId(nextId);
                const nextCat = categories.find((c) => c.id === nextId);
                if (nextCat) {
                  setPrefix(suggestPrefixFromCategory(nextCat.nama_kategori));
                }
                if (
                  nextId === defaultCategoryId &&
                  typeof currentCategorySeatCount === "number" &&
                  currentCategorySeatCount > 0
                ) {
                  setStartNumberInput(String(currentCategorySeatCount + 1));
                } else {
                  setStartNumberInput("1");
                }
              }}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nama_kategori} (Kuota Total:{" "}
                  {formatNumberId(cat.kuota_total)} • Sisa Tersedia:{" "}
                  {formatNumberId(cat.kuota_tersedia)})
                </option>
              ))}
            </select>
            {remainingGeneratable !== null ? (
              <span className="text-[11px] text-slate-500 mt-1 block">
                Kursi sudah ada:{" "}
                <strong className="font-mono text-slate-700">
                  {formatNumberId(currentCategorySeatCount ?? 0)}
                </strong>{" "}
                • Sisa slot kursi sesuai kuota:{" "}
                <strong className="font-mono text-slate-700">
                  {formatNumberId(remainingGeneratable)}
                </strong>
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="genPrefixInput"
                className="block font-semibold text-slate-700 mb-1"
              >
                Prefix Kode Kursi
              </label>
              <input
                id="genPrefixInput"
                type="text"
                maxLength={10}
                disabled={submitting}
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="Contoh: VIP-, CAT1-"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Opsional, maks. 10 karakter
              </span>
            </div>

            <div>
              <label
                htmlFor="genStartInput"
                className="block font-semibold text-slate-700 mb-1"
              >
                Nomor Mulai (Start) <span className="text-rose-500">*</span>
              </label>
              <input
                id="genStartInput"
                type="number"
                min={1}
                step={1}
                required
                disabled={submitting}
                value={startNumberInput}
                onChange={(e) => setStartNumberInput(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="genCountInput"
              className="block font-semibold text-slate-700 mb-1"
            >
              Jumlah Kursi yang Digenerate{" "}
              <span className="text-rose-500">*</span>
            </label>
            <input
              id="genCountInput"
              type="number"
              min={1}
              max={500}
              step={1}
              required
              disabled={submitting}
              value={jumlahInput}
              onChange={(e) => setJumlahInput(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
            />
            <span className="text-[11px] text-slate-500 mt-1 block">
              Maksimal 500 kursi per batch (batas server 10x generate / jam).
            </span>
          </div>

          {/* Live Preview & Notice */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 space-y-1">
            <div className="flex items-start gap-2">
              <Info
                className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                Operasi ini akan membuat record unik di tabel{" "}
                <code className="font-mono font-semibold">seats</code> dengan
                status awal{" "}
                <code className="font-mono font-semibold">available</code>.
                {validRange && previewFirst && previewLast ? (
                  <div className="mt-1 font-mono text-[11px] text-amber-950">
                    Preview kode:{" "}
                    <strong>
                      {parsedJumlah === 1
                        ? previewFirst
                        : `${previewFirst} s/d ${previewLast}`}
                    </strong>{" "}
                    ({formatNumberId(parsedJumlah)} kursi)
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Grid2X2Plus className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{submitting ? "Memproses..." : "Generate Sekarang"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

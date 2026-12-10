"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, Ticket, X } from "lucide-react";
import type { SeatType, TicketCategoryItem } from "@/lib/eventDetail";
import { formatNumberId, formatRupiah } from "@/lib/format";

interface TicketCategoryModalProps {
  mode: "create" | "edit";
  eventId: number;
  eventName: string;
  initialCategory?: TicketCategoryItem | null;
  onClose: () => void;
  onSuccess: (category: TicketCategoryItem, message: string) => void;
  onSessionExpired: () => void;
}

export function TicketCategoryModal({
  mode,
  eventId,
  eventName,
  initialCategory,
  onClose,
  onSuccess,
  onSessionExpired,
}: TicketCategoryModalProps) {
  const isEdit = mode === "edit" && Boolean(initialCategory);

  const [namaKategori, setNamaKategori] = useState(
    initialCategory?.nama_kategori ?? ""
  );
  const [hargaInput, setHargaInput] = useState(
    initialCategory !== undefined && initialCategory !== null
      ? String(initialCategory.harga)
      : ""
  );
  const [kuotaInput, setKuotaInput] = useState(
    initialCategory !== undefined && initialCategory !== null
      ? String(initialCategory.kuota_total)
      : ""
  );
  const [tipeKursi, setTipeKursi] = useState<SeatType>(
    initialCategory?.tipe_kursi ?? "numbered"
  );
  const [deskripsiGate, setDeskripsiGate] = useState(
    initialCategory?.deskripsi_gate ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const soldCount = initialCategory
    ? Math.max(0, initialCategory.kuota_total - initialCategory.kuota_tersedia)
    : 0;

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

  const parsedHarga = hargaInput.trim() === "" ? 0 : Number(hargaInput);
  const parsedKuota = kuotaInput.trim() === "" ? 0 : Number(kuotaInput);
  const validPreview =
    Number.isFinite(parsedHarga) &&
    parsedHarga >= 0 &&
    Number.isInteger(parsedKuota) &&
    parsedKuota > 0;
  const estimatedValue = validPreview ? parsedHarga * parsedKuota : 0;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedName = namaKategori.trim();
    if (!trimmedName) {
      setErrorMessage("Nama kategori tiket wajib diisi.");
      return;
    }
    if (trimmedName.length > 100) {
      setErrorMessage("Nama kategori tiket maksimal 100 karakter.");
      return;
    }

    const harga = Number(hargaInput);
    if (hargaInput.trim() === "" || !Number.isFinite(harga) || harga < 0) {
      setErrorMessage("Harga tiket harus berupa angka minimal 0.");
      return;
    }

    const kuotaTotal = Number(kuotaInput);
    if (
      kuotaInput.trim() === "" ||
      !Number.isInteger(kuotaTotal) ||
      kuotaTotal < 1
    ) {
      setErrorMessage("Kuota total harus berupa bilangan bulat minimal 1.");
      return;
    }

    if (isEdit && kuotaTotal < soldCount) {
      setErrorMessage(
        `Kuota total tidak boleh lebih kecil dari tiket yang sudah terjual/tertahan (${formatNumberId(soldCount)} tiket).`
      );
      return;
    }

    const trimmedGate = deskripsiGate.trim();
    if (trimmedGate.length > 255) {
      setErrorMessage("Keterangan akses gate maksimal 255 karakter.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint =
        isEdit && initialCategory
          ? `/api/ticket-categories/${initialCategory.id}`
          : "/api/ticket-categories";
      const method = isEdit ? "PUT" : "POST";

      const payloadBody = isEdit
        ? {
            nama_kategori: trimmedName,
            harga,
            kuota_total: kuotaTotal,
            tipe_kursi: tipeKursi,
            deskripsi_gate: trimmedGate.length > 0 ? trimmedGate : null,
          }
        : {
            event_id: eventId,
            nama_kategori: trimmedName,
            harga,
            kuota_total: kuotaTotal,
            tipe_kursi: tipeKursi,
            deskripsi_gate: trimmedGate.length > 0 ? trimmedGate : null,
          };

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: TicketCategoryItem;
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success || !payload.data) {
        setErrorMessage(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui kategori tiket."
              : "Gagal menambahkan kategori tiket.")
        );
        return;
      }

      onSuccess(
        payload.data,
        payload.message ||
          (isEdit
            ? "Kategori tiket berhasil diperbarui."
            : "Kategori tiket berhasil ditambahkan.")
      );
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat menghubungi server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ticket-category-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-lg w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50/50">
          <div>
            <h3
              id="ticket-category-modal-title"
              className="text-lg font-heading font-bold text-slate-900"
            >
              {isEdit ? "Edit Kategori Tiket" : "Tambah Kategori Tiket"}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-sm">
              {eventName}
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs sm:text-sm">
          {/* Context Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 text-[#094cb2] font-mono text-xs border border-blue-200 max-w-full">
            <Ticket className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Event {eventId}: {eventName}
            </span>
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 text-xs flex items-start gap-2"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="catNameInput"
                className="block font-semibold text-slate-700"
              >
                Nama Kategori Tiket <span className="text-rose-500">*</span>
              </label>
              <span className="text-[11px] font-mono text-slate-400">
                {namaKategori.trim().length}/100
              </span>
            </div>
            <input
              id="catNameInput"
              type="text"
              maxLength={100}
              required
              disabled={submitting}
              value={namaKategori}
              onChange={(e) => setNamaKategori(e.target.value)}
              placeholder="Contoh: VIP Standing — Gate A"
              className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
            />
            <span className="text-[11px] text-slate-400 mt-1 block">
              Maks. 100 karakter
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="catPriceInput"
                className="block font-semibold text-slate-700 mb-1"
              >
                Harga Tiket (Rp) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 font-mono pointer-events-none">
                  Rp
                </span>
                <input
                  id="catPriceInput"
                  type="number"
                  min={0}
                  step="any"
                  required
                  disabled={submitting}
                  value={hargaInput}
                  onChange={(e) => setHargaInput(e.target.value)}
                  placeholder="1250000"
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
                />
              </div>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Isi 0 untuk tiket gratis
              </span>
            </div>

            <div>
              <label
                htmlFor="catSeatTypeSelect"
                className="block font-semibold text-slate-700 mb-1"
              >
                Tipe Kursi <span className="text-rose-500">*</span>
              </label>
              <select
                id="catSeatTypeSelect"
                disabled={submitting}
                value={tipeKursi}
                onChange={(e) =>
                  setTipeKursi(
                    e.target.value === "standing" ? "standing" : "numbered"
                  )
                }
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
              >
                <option value="numbered">Numbered Seating</option>
                <option value="standing">Free Standing</option>
              </select>
              <span className="text-[11px] text-slate-400 mt-1 block">
                Kursi bernomor atau area berdiri bebas
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="catQuotaInput"
                className="block font-semibold text-slate-700 mb-1"
              >
                Kuota Total <span className="text-rose-500">*</span>
              </label>
              <input
                id="catQuotaInput"
                type="number"
                min={isEdit && soldCount > 0 ? soldCount : 1}
                step={1}
                required
                disabled={submitting}
                value={kuotaInput}
                onChange={(e) => setKuotaInput(e.target.value)}
                placeholder="500"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                {isEdit && soldCount > 0
                  ? `Minimal ${formatNumberId(soldCount)} tiket (sudah terjual/tertahan)`
                  : "Minimal 1 tiket"}
              </span>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="catGateDescInput"
                  className="block font-semibold text-slate-700"
                >
                  Akses Gate / Catatan
                </label>
                <span className="text-[11px] font-mono text-slate-400">
                  {deskripsiGate.trim().length}/255
                </span>
              </div>
              <input
                id="catGateDescInput"
                type="text"
                maxLength={255}
                disabled={submitting}
                value={deskripsiGate}
                onChange={(e) => setDeskripsiGate(e.target.value)}
                placeholder="Contoh: Akses Gate A • Free Snack"
                className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#094cb2] disabled:bg-slate-50"
              />
              <span className="text-[11px] text-slate-400 mt-1 block">
                Opsional, tampil di bawah nama kategori
              </span>
            </div>
          </div>

          {/* Live Estimation Box (matches Stitch Modal) */}
          <div className="bg-slate-100 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 font-medium">
            Estimasi Kapasitas &amp; Nilai Maksimal:{" "}
            <strong className="text-slate-900 font-mono">
              {validPreview
                ? `${formatNumberId(parsedKuota)} tiket • ${formatRupiah(estimatedValue)}`
                : "—"}
            </strong>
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
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#3366cc] hover:bg-[#094cb2] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : null}
              <span>
                {submitting
                  ? "Menyimpan..."
                  : isEdit
                    ? "Simpan Perubahan"
                    : "Simpan Kategori"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, Trash2, X } from "lucide-react";
import type { SeatItem } from "@/lib/eventDetail";

interface DeleteSeatsConfirmModalProps {
  selectedSeats: SeatItem[];
  onClose: () => void;
  onDeleted: (result: { deletedCount: number; skippedCount: number }) => void;
  onSessionExpired: () => void;
}

export function DeleteSeatsConfirmModal({
  selectedSeats,
  onClose,
  onDeleted,
  onSessionExpired,
}: DeleteSeatsConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  async function handleConfirmDelete() {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/seats", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seat_ids: selectedSeats.map((s) => s.id),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: {
          deleted?: unknown[];
          skipped?: unknown[];
        };
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success) {
        setErrorMessage(payload.message || "Gagal menghapus kursi.");
        return;
      }

      const deletedCount = Array.isArray(payload.data?.deleted)
        ? payload.data.deleted.length
        : 0;
      const skippedCount = Array.isArray(payload.data?.skipped)
        ? payload.data.skipped.length
        : 0;

      onDeleted({ deletedCount, skippedCount });
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat menghapus kursi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-seats-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <Trash2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="delete-seats-title"
                className="text-base font-heading font-bold text-slate-900"
              >
                Hapus Kursi Terpilih?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">
                DELETE /api/seats
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Anda akan menghapus secara permanen{" "}
            <strong className="text-slate-900">
              {selectedSeats.length} kursi berstatus Tersedia
            </strong>{" "}
            dari denah kategori ini:
          </p>

          <div className="flex flex-wrap gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-36 overflow-y-auto">
            {selectedSeats.slice(0, 24).map((seat) => (
              <span
                key={seat.id}
                className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200"
              >
                {seat.nomor_kursi}
              </span>
            ))}
            {selectedSeats.length > 24 ? (
              <span className="font-mono text-[11px] text-slate-500 px-1.5 py-0.5">
                +{selectedSeats.length - 24} lainnya
              </span>
            ) : null}
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 leading-relaxed">
            Kursi yang baru saja dikunci, dipesan, atau memiliki riwayat tiket
            akan dilewati otomatis oleh server demi menjaga integritas data.
          </div>

          {errorMessage ? (
            <div
              role="alert"
              className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl px-3.5 py-2.5 flex items-start gap-2"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Menghapus..."
                  : `Hapus Kursi (${selectedSeats.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

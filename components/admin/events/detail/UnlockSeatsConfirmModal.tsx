"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, LockOpen, X } from "lucide-react";
import type { SeatItem } from "@/lib/eventDetail";

interface UnlockSeatsConfirmModalProps {
  selectedSeats: SeatItem[];
  onClose: (didPartialUnlock?: boolean) => void;
  onUnlocked: (result: { unlockedCount: number; skippedCount: number }) => void;
  onSessionExpired: () => void;
}

export function UnlockSeatsConfirmModal({
  selectedSeats,
  onClose,
  onUnlocked,
  onSessionExpired,
}: UnlockSeatsConfirmModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hadPartialUnlock, setHadPartialUnlock] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !submitting) {
        onClose(hadPartialUnlock);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hadPartialUnlock, onClose, submitting]);

  async function handleConfirmUnlock() {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch("/api/seats/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seat_ids: selectedSeats.map((s) => s.id),
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        partialUnlockedCount?: number;
        message?: string;
        data?: {
          unlocked?: unknown[];
          skipped?: unknown[];
        };
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success) {
        if ((payload.partialUnlockedCount ?? 0) > 0) {
          setHadPartialUnlock(true);
        }
        setErrorMessage(payload.message || "Gagal membuka kunci kursi.");
        return;
      }

      const unlockedCount = Array.isArray(payload.data?.unlocked)
        ? payload.data.unlocked.length
        : 0;
      const skippedCount = Array.isArray(payload.data?.skipped)
        ? payload.data.skipped.length
        : 0;

      onUnlocked({ unlockedCount, skippedCount });
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat membuka kunci kursi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unlock-seats-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose(hadPartialUnlock);
        }
      }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
              <LockOpen className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="unlock-seats-title"
                className="text-base font-heading font-bold text-slate-900"
              >
                Paksa Buka Kunci Kursi?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 font-mono">
                POST /api/seats/unlock
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={() => onClose(hadPartialUnlock)}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-xs">
          <p className="text-slate-600 leading-relaxed">
            Anda akan mengembalikan{" "}
            <strong className="text-slate-900">
              {selectedSeats.length} kursi terkunci
            </strong>{" "}
            menjadi status{" "}
            <span className="font-semibold text-emerald-700">
              Tersedia (available)
            </span>
            :
          </p>

          <div className="flex flex-wrap gap-1.5 bg-slate-50 border border-slate-200 rounded-xl p-3 max-h-36 overflow-y-auto">
            {selectedSeats.slice(0, 24).map((seat) => (
              <span
                key={seat.id}
                className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-200"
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

          <div className="bg-blue-50 border border-blue-200/80 rounded-xl p-3 text-blue-900 leading-relaxed">
            Kursi yang sudah terikat pada transaksi berstatus{" "}
            <code className="font-mono font-semibold">pending</code> akan
            dilewati otomatis oleh server demi mencegah double-booking.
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
              onClick={() => onClose(hadPartialUnlock)}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              {hadPartialUnlock ? "Tutup & Segarkan" : "Batal"}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmUnlock}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LockOpen className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Membuka Kunci..."
                  : `Buka Kunci (${selectedSeats.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

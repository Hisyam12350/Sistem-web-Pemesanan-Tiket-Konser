"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2, ShieldOff, X } from "lucide-react";
import type { ScannerAssignmentItem } from "@/lib/eventDetail";

interface RevokeScannerModalProps {
  eventId: number;
  scanner: ScannerAssignmentItem;
  onClose: () => void;
  onRevoked: (scannerId: number, message: string) => void;
  onSessionExpired: () => void;
}

export function RevokeScannerModal({
  eventId,
  scanner,
  onClose,
  onRevoked,
  onSessionExpired,
}: RevokeScannerModalProps) {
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

  async function handleConfirmRevoke() {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/scanner/events/${eventId}/assignments/${scanner.scanner_id}`,
        { method: "DELETE" }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message || "Gagal mencabut penugasan petugas scanner."
        );
        return;
      }

      onRevoked(
        scanner.scanner_id,
        payload.message ||
          `Penugasan petugas "${scanner.username}" berhasil dicabut.`
      );
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat mencabut tugas scanner.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="revoke-scanner-title"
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
              <ShieldOff className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="revoke-scanner-title"
                className="text-base font-heading font-bold text-slate-900"
              >
                Cabut Tugas Petugas Scanner?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Petugas tidak lagi dapat memvalidasi QR tiket di pintu masuk
                event ini.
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
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1">
            <div className="font-bold text-sm text-slate-900">
              {scanner.username}
            </div>
            <div className="text-slate-500">
              {scanner.email || "-"} • ID {scanner.scanner_id}
            </div>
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
              onClick={handleConfirmRevoke}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{submitting ? "Mencabut..." : "Cabut Tugas"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

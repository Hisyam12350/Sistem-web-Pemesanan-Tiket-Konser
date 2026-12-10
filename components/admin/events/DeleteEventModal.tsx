"use client";

import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import type { EventListItem } from "@/lib/events";

interface DeleteEventModalProps {
  event: EventListItem;
  onClose: () => void;
  onDeleted: (deletedEvent: EventListItem) => void;
  onAlreadyMissing: (missingEvent: EventListItem) => void;
}

export function DeleteEventModal({
  event,
  onClose,
  onDeleted,
  onAlreadyMissing,
}: DeleteEventModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !isDeleting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isDeleting, onClose]);

  async function handleConfirmDelete() {
    if (isDeleting) return;

    setIsDeleting(true);
    setErrorMessage(null);

    let didUnmount = false;
    try {
      const response = await fetch(`/api/events/${event.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (payload.sessionExpired) {
        didUnmount = true;
        window.location.replace("/login");
        return;
      }

      if (response.status === 404) {
        didUnmount = true;
        onAlreadyMissing(event);
        return;
      }

      if (!response.ok || !payload.success) {
        setErrorMessage(
          payload.message || "Gagal menghapus event konser. Coba lagi."
        );
        return;
      }

      didUnmount = true;
      onDeleted(event);
    } catch {
      setErrorMessage(
        "Gagal menghubungi server aplikasi. Periksa koneksi Anda."
      );
    } finally {
      if (!didUnmount) {
        setIsDeleting(false);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-event-modal-title"
      onClick={() => {
        if (!isDeleting) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3
                id="delete-event-modal-title"
                className="font-heading font-bold text-base text-slate-900"
              >
                Hapus Event Konser?
              </h3>
              <div className="font-mono text-[11px] text-slate-400">
                ID: {event.id}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            aria-label="Tutup dialog hapus event"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-1.5">
          <div className="font-semibold text-xs text-rose-900 break-words">
            {event.name}
          </div>
          <p className="text-[11px] text-rose-700 leading-relaxed">
            Tindakan ini akan memanggil{" "}
            <span className="font-mono font-semibold">
              DELETE /api/events/{event.id}
            </span>{" "}
            dan menghapus event beserta seluruh data terkait (kategori tiket,
            denah kursi, dan penugasan scanner) secara permanen.
          </p>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isDeleting}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmDelete}
            disabled={isDeleting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            {isDeleting ? (
              <>
                <Loader2
                  className="w-3.5 h-3.5 animate-spin"
                  aria-hidden="true"
                />
                <span>Menghapus...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ya, Hapus Event</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

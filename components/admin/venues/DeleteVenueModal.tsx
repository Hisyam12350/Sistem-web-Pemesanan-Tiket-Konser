"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Loader2, X } from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import type { VenueListItem } from "@/lib/venueValidation";

interface DeleteVenueModalProps {
  venue: VenueListItem;
  onClose: () => void;
  onDeleted: (venueId: number, venueName: string) => void;
  onStaleNotFound?: () => void;
}

export function DeleteVenueModal({
  venue,
  onClose,
  onDeleted,
  onStaleNotFound,
}: DeleteVenueModalProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isDeleting) {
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
    setErrorMessage(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/venues/${venue.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (response.status === 401 || payload.sessionExpired) {
        showToast(
          "Sesi Anda telah berakhir. Silakan login kembali.",
          "error"
        );
        router.replace("/login?expired=1");
        return;
      }

      if (!response.ok || !payload.success) {
        if (response.status === 404) {
          onStaleNotFound?.();
        }
        setErrorMessage(
          payload.message || "Gagal menghapus tempat konser ini."
        );
        return;
      }

      onDeleted(venue.id, venue.name);
    } catch {
      setErrorMessage(
        "Gagal menghubungi server API. Periksa koneksi Anda lalu coba lagi."
      );
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 bg-[#091e42]/55 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-venue-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="delete-venue-modal-title"
                className="font-heading font-bold text-base text-slate-900"
              >
                Hapus Tempat / Venue?
              </h3>
              <div className="font-mono text-[11px] text-slate-400">
                ID {venue.id}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="Tutup modal konfirmasi hapus"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 space-y-1.5">
          <div className="font-semibold text-xs text-rose-900">
            {venue.name}
          </div>
          <p className="text-[11px] text-rose-700 leading-relaxed">
            Tindakan ini akan memanggil{" "}
            <span className="font-mono font-semibold">
              DELETE /api/venues/{venue.id}
            </span>
            . Venue yang masih ditautkan pada event konser tidak dapat dihapus
            sebelum seluruh event dialihkan ke venue lain.
          </p>
        </div>

        {venue.linkedEventCount > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
            <AlertCircle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-relaxed">
              Terdeteksi <strong>{venue.linkedEventCount} event</strong> yang
              masih mereferensikan venue ini
              {venue.activeEvent ? ` (termasuk ${venue.activeEvent.name})` : ""}
              . Server akan menolak penghapusan dengan status{" "}
              <span className="font-mono font-semibold">409 Conflict</span>.
            </span>
          </div>
        ) : null}

        {errorMessage ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100/70 px-3.5 py-2.5 text-xs text-rose-900">
            <AlertCircle
              className="w-4 h-4 text-rose-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-relaxed">{errorMessage}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={handleConfirmDelete}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isDeleting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Menghapus...</span>
              </>
            ) : (
              <span>Ya, Hapus Venue</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

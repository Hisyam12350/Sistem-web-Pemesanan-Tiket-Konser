"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, AlertTriangle, Loader2, X } from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { formatNumberId } from "@/lib/format";

export interface DeleteMasterTarget {
  kind: "venue-type" | "genre";
  id: number;
  name: string;
  usageCount: number | null;
}

interface DeleteMasterItemModalProps {
  target: DeleteMasterTarget;
  onClose: () => void;
  onDeleted: (target: DeleteMasterTarget) => void;
  onStaleNotFound?: (target: DeleteMasterTarget) => void;
}

export function DeleteMasterItemModal({
  target,
  onClose,
  onDeleted,
  onStaleNotFound,
}: DeleteMasterItemModalProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isVenueType = target.kind === "venue-type";
  const endpointPath = isVenueType
    ? `/api/venue-types/${target.id}`
    : `/api/genres/${target.id}`;
  const entityLabel = isVenueType ? "Tipe Tempat" : "Genre Musik";
  const relatedEntity = isVenueType ? "venue" : "event";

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
    if (isDeleting || isStaleNotFound) return;
    setErrorMessage(null);
    setIsDeleting(true);

    try {
      const response = await fetch(endpointPath, {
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
          setIsStaleNotFound(true);
          onStaleNotFound?.(target);
        }
        setErrorMessage(
          payload.message ||
            `Gagal menghapus ${entityLabel.toLowerCase()} ini.`
        );
        return;
      }

      onDeleted(target);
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
      aria-labelledby="delete-master-modal-title"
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
                id="delete-master-modal-title"
                className="font-heading font-bold text-base text-slate-900"
              >
                Hapus {entityLabel}?
              </h3>
              <div className="font-mono text-[11px] text-slate-400">
                ID {target.id}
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
          <div className="font-semibold text-xs text-rose-900 break-words">
            {target.name}
          </div>
          <p className="text-[11px] text-rose-700 leading-relaxed">
            Tindakan ini permanen dan akan memanggil{" "}
            <span className="font-mono font-semibold">
              DELETE {endpointPath}
            </span>
            . {entityLabel} yang masih dipakai oleh {relatedEntity} aktif tidak
            dapat dihapus sebelum relasinya dipindahkan.
          </p>
        </div>

        {target.usageCount === null ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
            <AlertCircle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-relaxed">
              Jumlah keterikatan {relatedEntity} belum dapat dimuat dari server
              saat ini. Pastikan {entityLabel.toLowerCase()} ini benar-benar
              aman untuk dihapus.
            </span>
          </div>
        ) : target.usageCount > 0 ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[11px] text-amber-800">
            <AlertCircle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span className="leading-relaxed">
              Terdeteksi{" "}
              <strong>
                {formatNumberId(target.usageCount)} {relatedEntity}
              </strong>{" "}
              masih mereferensikan {entityLabel.toLowerCase()} ini. Server akan
              menolak penghapusan dengan status{" "}
              <span className="font-mono font-semibold">409 Conflict</span>.
            </span>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-100/70 px-3.5 py-2.5 text-xs text-rose-900"
          >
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
            {isStaleNotFound ? "Tutup" : "Batal"}
          </button>
          {!isStaleNotFound ? (
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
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
                <span>Ya, Hapus {isVenueType ? "Tipe" : "Genre"}</span>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

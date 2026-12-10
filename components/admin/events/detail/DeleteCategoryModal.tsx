"use client";

import { useEffect, useState } from "react";
import { AlertCircle, AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import type { TicketCategoryItem } from "@/lib/eventDetail";
import { formatNumberId, formatRupiah } from "@/lib/format";

interface DeleteCategoryModalProps {
  category: TicketCategoryItem;
  onClose: () => void;
  onDeleted: (categoryId: number, message: string) => void;
  onSessionExpired: () => void;
}

export function DeleteCategoryModal({
  category,
  onClose,
  onDeleted,
  onSessionExpired,
}: DeleteCategoryModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const soldCount = Math.max(0, category.kuota_total - category.kuota_tersedia);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !deleting) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [deleting, onClose]);

  async function handleConfirmDelete() {
    setErrorMessage(null);
    setDeleting(true);
    try {
      const response = await fetch(`/api/ticket-categories/${category.id}`, {
        method: "DELETE",
      });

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
          payload.message ||
            "Kategori tiket tidak dapat dihapus karena masih digunakan."
        );
        return;
      }

      onDeleted(
        category.id,
        payload.message || `Kategori "${category.nama_kategori}" berhasil dihapus.`
      );
    } catch {
      setErrorMessage("Terjadi gangguan jaringan saat menghapus kategori.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-category-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) {
          onClose();
        }
      }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="delete-category-title"
                className="text-base font-heading font-bold text-slate-900"
              >
                Hapus Kategori Tiket?
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tindakan ini bersifat permanen dan akan menghapus data kursi
                yang terkait jika belum dipakai pesanan.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={deleting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-700 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 text-xs">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-900 text-sm">
                {category.nama_kategori}
              </span>
              <span className="font-mono text-[11px] text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded">
                ID {category.id}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 font-mono">
              <span>
                Harga:{" "}
                <strong className="text-slate-900">
                  {category.harga === 0
                    ? "Gratis"
                    : formatRupiah(category.harga)}
                </strong>
              </span>
              <span>
                Kuota:{" "}
                <strong className="text-slate-900">
                  {formatNumberId(soldCount)} /{" "}
                  {formatNumberId(category.kuota_total)}
                </strong>
              </span>
            </div>
          </div>

          {soldCount > 0 ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 leading-relaxed">
              Kategori ini memiliki{" "}
              <strong>{formatNumberId(soldCount)} tiket</strong> yang terjual
              atau tertahan. Server API akan menolak penghapusan jika kategori
              sudah tercatat di riwayat pesanan.
            </div>
          ) : null}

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
              disabled={deleting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              {deleting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{deleting ? "Menghapus..." : "Hapus Kategori"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

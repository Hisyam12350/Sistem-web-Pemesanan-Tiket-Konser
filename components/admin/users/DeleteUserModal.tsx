"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { getUserInitials } from "@/lib/format";
import type { AdminUserItem } from "@/lib/userValidation";

interface DeleteUserModalProps {
  user: AdminUserItem;
  onClose: () => void;
  onDeleted: (message: string) => void;
  onStaleNotFound: () => void;
  onSessionExpired: (message?: string) => void;
}

export function DeleteUserModal({
  user,
  onClose,
  onDeleted,
  onStaleNotFound,
  onSessionExpired,
}: DeleteUserModalProps) {
  const isMountedRef = useRef(true);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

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
    setErrorMsg(null);
    setIsDeleting(true);

    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: "DELETE",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        sessionExpired?: boolean;
      };

      if (!isMountedRef.current) return;

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired(payload.message);
        return;
      }

      if (!response.ok || !payload.success) {
        if (response.status === 404) {
          setIsStaleNotFound(true);
          onStaleNotFound();
        } else if (response.status === 403 || response.status === 409) {
          onStaleNotFound();
        }
        setErrorMsg(
          payload.message ||
            "Gagal menghapus akun pengguna. Akun mungkin masih terikat pada pesanan atau data operasional."
        );
        return;
      }

      onDeleted(
        payload.message || `Akun "${user.username}" (#${user.id}) berhasil dihapus.`
      );
    } catch {
      if (!isMountedRef.current) return;
      setErrorMsg("Terjadi kesalahan jaringan saat menghubungi server API.");
    } finally {
      if (isMountedRef.current) {
        setIsDeleting(false);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-user-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isDeleting) {
          onClose();
        }
      }}
    >
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-rose-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="delete-user-modal-title"
                className="text-sm font-heading font-bold text-slate-900"
              >
                Hapus Akun Pengguna
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                DELETE /api/users/{user.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            aria-label="Tutup konfirmasi hapus akun"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          ) : null}

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-slate-800 text-white font-bold text-xs flex items-center justify-center shrink-0">
              {getUserInitials(user.username)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.username}{" "}
                <span className="font-mono text-[10px] text-slate-400 font-normal">
                  #{user.id}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {user.email} &bull;{" "}
                <span className="font-semibold text-slate-700">{user.role}</span>
              </div>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Tindakan ini <strong className="text-rose-700">permanen</strong>{" "}
            dan akan mencabut seluruh sesi aktif pengguna tersebut. Jika akun
            masih memiliki riwayat pesanan atau relasi data yang dilindungi
            database, penghapusan akan ditolak otomatis oleh server.
          </p>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-200/80 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            {isStaleNotFound ? "Tutup" : "Batal"}
          </button>
          {!isStaleNotFound ? (
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isDeleting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menghapus...</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Ya, Hapus Akun</span>
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

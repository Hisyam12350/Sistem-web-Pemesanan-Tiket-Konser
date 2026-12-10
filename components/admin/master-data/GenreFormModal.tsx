"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  Info,
  Loader2,
  Music,
  X,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import {
  MAX_MASTER_DESCRIPTION_LENGTH,
  MAX_MASTER_NAME_LENGTH,
  parseUsageCount,
  validateGenrePayload,
  type GenreApiRecord,
  type MasterGenreItem,
} from "@/lib/masterDataValidation";

interface GenreFormModalProps {
  mode: "create" | "edit";
  genre?: MasterGenreItem;
  onClose: () => void;
  onSaved: (saved: MasterGenreItem, mode: "create" | "edit") => void;
  onStaleNotFound?: (genreId: number) => void;
}

export function GenreFormModal({
  mode,
  genre,
  onClose,
  onSaved,
  onStaleNotFound,
}: GenreFormModalProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const formBodyRef = useRef<HTMLFormElement | null>(null);

  const isEdit = mode === "edit" && Boolean(genre);
  const [name, setName] = useState(isEdit && genre ? genre.name : "");
  const [description, setDescription] = useState(
    isEdit && genre?.description ? genre.description : ""
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  function showFormError(message: string) {
    setErrorMessage(message);
    formBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isStaleNotFound) return;

    setErrorMessage(null);

    const validated = validateGenrePayload({
      nama_genre: name,
      deskripsi: description,
    });

    if (!validated.ok) {
      showFormError(validated.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        isEdit && genre ? `/api/genres/${genre.id}` : "/api/genres";
      const method = isEdit ? "PUT" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(validated.data),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: GenreApiRecord;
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
        if (response.status === 404 && isEdit && genre) {
          setIsStaleNotFound(true);
          onStaleNotFound?.(genre.id);
        }
        showFormError(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui genre musik."
              : "Gagal menambahkan genre musik baru.")
        );
        return;
      }

      if (!payload.data) {
        showFormError("Respons server tidak menyertakan data genre yang valid.");
        return;
      }

      const record = payload.data;
      const recordId = Number(record.id);
      if (!Number.isSafeInteger(recordId) || recordId <= 0) {
        showFormError("Respons server tidak menyertakan ID genre yang valid.");
        return;
      }

      const parsedCount = parseUsageCount(record.event_count);
      const createdAt = record.created_at ?? genre?.createdAt ?? null;
      const updatedAt = record.updated_at ?? createdAt;

      const savedItem: MasterGenreItem = {
        id: recordId,
        name: record.nama_genre?.trim() || validated.data.nama_genre,
        description: record.deskripsi?.trim() || null,
        eventCount:
          parsedCount !== null
            ? parsedCount
            : isEdit && genre
              ? genre.eventCount
              : 0,
        createdAt,
        updatedAt,
      };

      onSaved(savedItem, isEdit ? "edit" : "create");
    } catch {
      showFormError(
        "Gagal menghubungi server API. Periksa koneksi Anda lalu coba lagi."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="genre-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3
                id="genre-modal-title"
                className="text-base font-heading font-bold text-slate-900 truncate"
              >
                {isEdit ? "Edit Genre Musik" : "Tambah Genre Musik"}
              </h3>
              {isEdit && genre ? (
                <div className="font-mono text-[11px] text-slate-400">
                  ID {genre.id}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Klasifikasi baru untuk pencarian dan katalog konser
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal genre musik"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          ref={formBodyRef}
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto"
          noValidate
        >
          {errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{errorMessage}</span>
            </div>
          ) : null}

          {/* Nama Genre */}
          <div>
            <label
              htmlFor="modal-nama-genre"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Nama Genre Musik <span className="text-rose-500">*</span>
            </label>
            <input
              id="modal-nama-genre"
              name="nama_genre"
              type="text"
              autoFocus
              required
              disabled={isSubmitting || isStaleNotFound}
              maxLength={MAX_MASTER_NAME_LENGTH}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Contoh: R&B / Hip-Hop / Electronic"
              className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094cb2]/20 focus:border-[#094cb2] transition-colors disabled:bg-slate-50"
            />
            <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
              <span>Maksimal {MAX_MASTER_NAME_LENGTH} karakter</span>
              <span className="font-mono">
                {name.length} / {MAX_MASTER_NAME_LENGTH}
              </span>
            </div>
          </div>

          {/* Deskripsi Genre */}
          <div>
            <label
              htmlFor="modal-deskripsi-genre"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Deskripsi Karakteristik Genre{" "}
              <span className="text-slate-400 font-normal">
                (Opsional, maks. {MAX_MASTER_DESCRIPTION_LENGTH} karakter)
              </span>
            </label>
            <textarea
              id="modal-deskripsi-genre"
              name="deskripsi"
              rows={3}
              disabled={isSubmitting || isStaleNotFound}
              maxLength={MAX_MASTER_DESCRIPTION_LENGTH}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Jelaskan karakteristik melodi, instrumen utama, dan nuansa pertunjukan genre ini..."
              className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094cb2]/20 focus:border-[#094cb2] transition-colors resize-none disabled:bg-slate-50"
            />
            <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
              <span>
                {isEdit
                  ? "Kosongkan bila ingin menghapus deskripsi genre"
                  : "Mendukung teks penjelasan untuk katalog penonton"}
              </span>
              <span className="font-mono">
                {description.length} / {MAX_MASTER_DESCRIPTION_LENGTH}
              </span>
            </div>
          </div>

          {/* Endpoint Info Box */}
          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-600 flex items-start gap-2.5">
            <Info
              className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <span className="leading-relaxed">
              {isEdit && genre ? (
                <>
                  Memperbarui rekaman via{" "}
                  <code className="font-mono text-amber-700 font-semibold">
                    PUT /api/genres/{genre.id}
                  </code>
                  . Perubahan langsung diterapkan ke katalog event.
                </>
              ) : (
                <>
                  Data akan dikirim via{" "}
                  <code className="font-mono text-indigo-700 font-semibold">
                    POST /api/genres
                  </code>{" "}
                  dan langsung tersedia di form pembuatan event.
                </>
              )}
            </span>
          </div>

          {/* Actions */}
          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              {isStaleNotFound ? "Tutup" : "Batal"}
            </button>
            {!isStaleNotFound ? (
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#094cb2] to-[#3366cc] hover:brightness-105 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {isEdit ? "Simpan Perubahan" : "Simpan Genre"}
                    </span>
                  </>
                )}
              </button>
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
}

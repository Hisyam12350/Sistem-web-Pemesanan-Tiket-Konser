"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  Check,
  Info,
  Landmark,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Theater,
  Trees,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import {
  ICON_SLUG_REGEX,
  MAX_MASTER_DESCRIPTION_LENGTH,
  MAX_MASTER_NAME_LENGTH,
  parseUsageCount,
  validateVenueTypePayload,
  VENUE_TYPE_ICON_OPTIONS,
  type MasterVenueTypeItem,
  type VenueTypeApiRecord,
  type VenueTypeIconPreset,
} from "@/lib/masterDataValidation";

interface VenueTypeModalProps {
  mode: "create" | "edit";
  venueType?: MasterVenueTypeItem;
  initialName?: string;
  onClose: () => void;
  onSaved: (saved: MasterVenueTypeItem, mode: "create" | "edit") => void;
  onStaleNotFound?: (venueTypeId: number) => void;
}

const PRESET_ICON_VISUALS: Record<
  VenueTypeIconPreset,
  {
    icon: LucideIcon;
    activeClass: string;
    iconBoxClass: string;
  }
> = {
  stadium: {
    icon: Landmark,
    activeClass: "border-[#094cb2] bg-blue-50/80 ring-2 ring-[#094cb2]/15",
    iconBoxClass: "bg-blue-100 text-[#094cb2]",
  },
  apartment: {
    icon: Building2,
    activeClass: "border-purple-500 bg-purple-50/80 ring-2 ring-purple-500/15",
    iconBoxClass: "bg-purple-100 text-purple-700",
  },
  park: {
    icon: Trees,
    activeClass:
      "border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-500/15",
    iconBoxClass: "bg-emerald-100 text-emerald-700",
  },
  theater: {
    icon: Theater,
    activeClass: "border-amber-500 bg-amber-50/80 ring-2 ring-amber-500/15",
    iconBoxClass: "bg-amber-100 text-amber-700",
  },
  location: {
    icon: MapPin,
    activeClass: "border-slate-500 bg-slate-100/90 ring-2 ring-slate-400/20",
    iconBoxClass: "bg-slate-200 text-slate-700",
  },
};

export function VenueTypeModal({
  mode,
  venueType,
  initialName = "",
  onClose,
  onSaved,
  onStaleNotFound,
}: VenueTypeModalProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const formBodyRef = useRef<HTMLFormElement | null>(null);

  const isEdit = mode === "edit" && Boolean(venueType);
  const [name, setName] = useState(
    isEdit && venueType
      ? venueType.name
      : initialName.slice(0, MAX_MASTER_NAME_LENGTH)
  );
  const [description, setDescription] = useState(
    isEdit && venueType?.description ? venueType.description : ""
  );
  const [selectedIcon, setSelectedIcon] = useState<string | null>(
    isEdit && venueType?.icon ? venueType.icon : null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isCustomExistingIcon = Boolean(
    selectedIcon &&
      !VENUE_TYPE_ICON_OPTIONS.some((opt) => opt.value === selectedIcon)
  );
  const isInvalidCustomIcon = Boolean(
    isCustomExistingIcon && selectedIcon && !ICON_SLUG_REGEX.test(selectedIcon)
  );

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

    const validated = validateVenueTypePayload({
      nama_tipe: name,
      deskripsi: description,
      ikon: selectedIcon,
    });

    if (!validated.ok) {
      showFormError(validated.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const endpoint =
        isEdit && venueType
          ? `/api/venue-types/${venueType.id}`
          : "/api/venue-types";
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
        data?: VenueTypeApiRecord;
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
        if (response.status === 404 && isEdit && venueType) {
          setIsStaleNotFound(true);
          onStaleNotFound?.(venueType.id);
        }
        showFormError(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui tipe tempat."
              : "Gagal menambahkan tipe tempat baru.")
        );
        return;
      }

      if (!payload.data) {
        showFormError(
          "Respons server tidak menyertakan data tipe tempat yang valid."
        );
        return;
      }

      const record = payload.data;
      const recordId = Number(record.id);
      if (!Number.isSafeInteger(recordId) || recordId <= 0) {
        showFormError(
          "Respons server tidak menyertakan ID tipe tempat yang valid."
        );
        return;
      }

      const parsedCount = parseUsageCount(record.venue_count);
      const createdAt = record.created_at ?? venueType?.createdAt ?? null;
      const updatedAt = record.updated_at ?? createdAt;

      onSaved(
        {
          id: recordId,
          name: record.nama_tipe?.trim() || validated.data.nama_tipe,
          description: record.deskripsi?.trim() || null,
          icon: record.ikon?.trim() || null,
          venueCount:
            parsedCount !== null
              ? parsedCount
              : isEdit && venueType
                ? venueType.venueCount
                : 0,
          createdAt,
          updatedAt,
        },
        isEdit ? "edit" : "create"
      );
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
      aria-labelledby="venue-type-modal-title"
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
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#094cb2] flex items-center justify-center shrink-0">
              {isEdit ? (
                <Pencil className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h3
                id="venue-type-modal-title"
                className="text-base font-heading font-bold text-slate-900 truncate"
              >
                {isEdit ? "Edit Tipe Tempat" : "Tambah Tipe Tempat"}
              </h3>
              {isEdit && venueType ? (
                <div className="font-mono text-[11px] text-slate-400">
                  ID {venueType.id}
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Kategori referensi baru untuk katalog tempat konser
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal tipe tempat"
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

          {/* Nama Tipe Tempat */}
          <div>
            <label
              htmlFor="modal-nama-tipe"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Nama Tipe Tempat <span className="text-rose-500">*</span>
            </label>
            <input
              id="modal-nama-tipe"
              name="nama_tipe"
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
              placeholder="Contoh: Convention Hall / Amphitheater"
              className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094cb2]/20 focus:border-[#094cb2] transition-colors disabled:bg-slate-50"
            />
            <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
              <span>Maksimal {MAX_MASTER_NAME_LENGTH} karakter</span>
              <span className="font-mono">
                {name.length} / {MAX_MASTER_NAME_LENGTH}
              </span>
            </div>
          </div>

          {/* Pilihan Ikon Preset */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="block text-xs font-semibold text-slate-700">
                Pilihan Ikon{" "}
                <span className="text-slate-400 font-normal">(Opsional)</span>
              </span>
              {selectedIcon ? (
                <button
                  type="button"
                  disabled={isSubmitting || isStaleNotFound}
                  onClick={() => {
                    setSelectedIcon(null);
                    if (errorMessage) setErrorMessage(null);
                  }}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-700 cursor-pointer disabled:opacity-50"
                >
                  Reset pilihan
                </button>
              ) : null}
            </div>

            {isCustomExistingIcon ? (
              <div
                className={`mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                  isInvalidCustomIcon
                    ? "border-amber-200 bg-amber-50 text-amber-900"
                    : "border-blue-200/80 bg-blue-50/70 text-slate-700"
                }`}
              >
                <span>
                  {isInvalidCustomIcon
                    ? "Ikon lama tidak sesuai format slug:"
                    : "Ikon bawaan dipertahankan:"}{" "}
                  <code
                    className={`font-mono font-semibold ${
                      isInvalidCustomIcon ? "text-amber-800" : "text-[#094cb2]"
                    }`}
                  >
                    {selectedIcon}
                  </code>
                </span>
                <span
                  className={`text-[10px] ${
                    isInvalidCustomIcon ? "text-amber-700" : "text-slate-500"
                  }`}
                >
                  {isInvalidCustomIcon
                    ? "Pilih preset baru atau Reset pilihan sebelum simpan"
                    : "Pilih preset di bawah untuk mengganti"}
                </span>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {VENUE_TYPE_ICON_OPTIONS.map((option) => {
                const visual = PRESET_ICON_VISUALS[option.value];
                const IconComponent = visual.icon;
                const isSelected = selectedIcon === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={isSelected}
                    disabled={isSubmitting || isStaleNotFound}
                    onClick={() => {
                      setSelectedIcon(isSelected ? null : option.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                      isSelected
                        ? visual.activeClass
                        : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/80 hover:border-slate-300"
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${visual.iconBoxClass}`}
                    >
                      <IconComponent className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-800 truncate">
                        {option.label}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {option.hint}
                      </div>
                    </div>
                    {isSelected ? (
                      <Check
                        className="w-4 h-4 text-[#094cb2] shrink-0"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deskripsi Opsional */}
          <div>
            <label
              htmlFor="modal-deskripsi-tipe"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Deskripsi Singkat{" "}
              <span className="text-slate-400 font-normal">
                (Opsional, maks. {MAX_MASTER_DESCRIPTION_LENGTH} karakter)
              </span>
            </label>
            <textarea
              id="modal-deskripsi-tipe"
              name="deskripsi"
              rows={3}
              disabled={isSubmitting || isStaleNotFound}
              maxLength={MAX_MASTER_DESCRIPTION_LENGTH}
              value={description}
              onChange={(event) => {
                setDescription(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Contoh: Arena terbuka berbentuk melingkar dengan akustik alami untuk konser skala menengah."
              className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#094cb2]/20 focus:border-[#094cb2] transition-colors resize-none disabled:bg-slate-50"
            />
            <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
              <span>
                {isEdit
                  ? "Kosongkan bila ingin menghapus deskripsi tipe tempat"
                  : "Membantu admin membedakan karakteristik tiap tipe venue"}
              </span>
              <span className="font-mono">
                {description.length} / {MAX_MASTER_DESCRIPTION_LENGTH}
              </span>
            </div>
          </div>

          {/* Info Box */}
          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-600 flex items-start gap-2.5">
            <Info
              className="w-4 h-4 text-[#094cb2] mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <span className="leading-relaxed">
              {isEdit && venueType ? (
                <>
                  Memperbarui rekaman via{" "}
                  <code className="font-mono text-amber-700 font-semibold">
                    PUT /api/venue-types/{venueType.id}
                  </code>
                  . Perubahan langsung diterapkan ke katalog venue.
                </>
              ) : (
                <>
                  Data ini akan dikirim via{" "}
                  <code className="font-mono text-[#094cb2] font-semibold">
                    POST /api/venue-types
                  </code>{" "}
                  dan langsung muncul pada dropdown pembuatan venue.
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
                      {isEdit ? "Simpan Perubahan" : "Simpan Tipe"}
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

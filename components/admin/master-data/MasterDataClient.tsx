"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Landmark,
  Loader2,
  MapPin,
  Music,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Tag,
  Theater,
  Trash2,
  Trees,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import {
  DeleteMasterItemModal,
  type DeleteMasterTarget,
} from "@/components/admin/master-data/DeleteMasterItemModal";
import { GenreFormModal } from "@/components/admin/master-data/GenreFormModal";
import { VenueTypeModal } from "@/components/admin/master-data/VenueTypeModal";
import { formatNumberId, formatShortDateWib } from "@/lib/format";
import {
  MAX_MASTER_NAME_LENGTH,
  parseUsageCount,
  validateVenueTypePayload,
  type MasterGenreItem,
  type MasterVenueTypeItem,
  type VenueTypeApiRecord,
} from "@/lib/masterDataValidation";

interface MasterDataClientProps {
  initialVenueTypes: MasterVenueTypeItem[];
  initialGenres: MasterGenreItem[];
  partialErrors: string[];
}

type VenueTypeModalState =
  | { mode: "create" }
  | { mode: "edit"; venueType: MasterVenueTypeItem }
  | null;

type GenreModalState =
  | { mode: "create" }
  | { mode: "edit"; genre: MasterGenreItem }
  | null;

interface VenueTypeVisual {
  icon: LucideIcon;
  iconBox: string;
}

const VENUE_TYPE_VISUALS: Record<
  "blue" | "purple" | "emerald" | "amber" | "slate",
  VenueTypeVisual
> = {
  blue: {
    icon: Landmark,
    iconBox: "bg-blue-50 text-[#094cb2] border border-blue-100",
  },
  purple: {
    icon: Building2,
    iconBox: "bg-purple-50 text-purple-600 border border-purple-100",
  },
  emerald: {
    icon: Trees,
    iconBox: "bg-emerald-50 text-emerald-600 border border-emerald-100",
  },
  amber: {
    icon: Theater,
    iconBox: "bg-amber-50 text-amber-600 border border-amber-100",
  },
  slate: {
    icon: MapPin,
    iconBox: "bg-slate-100 text-slate-600 border border-slate-200/80",
  },
};

const VISUAL_FALLBACK_ORDER: Array<keyof typeof VENUE_TYPE_VISUALS> = [
  "blue",
  "purple",
  "emerald",
  "amber",
  "slate",
];

function resolveVenueTypeVisual(
  iconKey: string | null,
  name: string,
  id: number
): VenueTypeVisual {
  const key = (iconKey || "").toLowerCase();

  // 1. Prioritize explicit icon preset / DB seed icon key first
  if (key) {
    if (
      key.includes("stadium") ||
      key.includes("landmark") ||
      key.includes("trophy")
    ) {
      return VENUE_TYPE_VISUALS.blue;
    }
    if (key.includes("apartment") || key.includes("building")) {
      return VENUE_TYPE_VISUALS.purple;
    }
    if (
      key.includes("park") ||
      key.includes("tree") ||
      key.includes("tent")
    ) {
      return VENUE_TYPE_VISUALS.emerald;
    }
    if (
      key.includes("theater") ||
      key.includes("theatre") ||
      key.includes("flag")
    ) {
      return VENUE_TYPE_VISUALS.amber;
    }
    if (key.includes("location") || key.includes("pin")) {
      return VENUE_TYPE_VISUALS.slate;
    }
  }

  // 2. Fallback to venue type name keywords when icon is empty/custom
  const lowerName = name.toLowerCase();
  if (lowerName.includes("stadion") || lowerName.includes("stadium")) {
    return VENUE_TYPE_VISUALS.blue;
  }
  if (
    lowerName.includes("indoor") ||
    lowerName.includes("hall") ||
    lowerName.includes("arena") ||
    lowerName.includes("ballroom") ||
    lowerName.includes("auditorium") ||
    lowerName.includes("gedung")
  ) {
    return VENUE_TYPE_VISUALS.purple;
  }
  if (
    lowerName.includes("outdoor") ||
    lowerName.includes("taman") ||
    lowerName.includes("park") ||
    lowerName.includes("lapangan") ||
    lowerName.includes("terbuka") ||
    lowerName.includes("festival")
  ) {
    return VENUE_TYPE_VISUALS.emerald;
  }
  if (
    lowerName.includes("teater") ||
    lowerName.includes("theater") ||
    lowerName.includes("convention") ||
    lowerName.includes("amphitheater") ||
    lowerName.includes("club") ||
    lowerName.includes("hotel")
  ) {
    return VENUE_TYPE_VISUALS.amber;
  }

  const fallbackKey =
    VISUAL_FALLBACK_ORDER[Math.abs(id - 1) % VISUAL_FALLBACK_ORDER.length];
  return VENUE_TYPE_VISUALS[fallbackKey];
}

const GENRE_DOT_COLORS = [
  "bg-[#3366cc]",
  "bg-indigo-500",
  "bg-amber-500",
  "bg-emerald-500",
  "bg-rose-500",
  "bg-purple-500",
  "bg-sky-500",
] as const;

function getGenreDotColor(id: number): string {
  return GENRE_DOT_COLORS[Math.abs(id - 1) % GENRE_DOT_COLORS.length];
}

export function MasterDataClient({
  initialVenueTypes,
  initialGenres,
  partialErrors,
}: MasterDataClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const [isSyncing, startSyncTransition] = useTransition();
  const syncPendingRef = useRef(false);

  // Sync server-refreshed props cleanly during render without useEffect setState
  const [prevInitialVenueTypes, setPrevInitialVenueTypes] =
    useState(initialVenueTypes);
  const [prevInitialGenres, setPrevInitialGenres] = useState(initialGenres);
  const [prevPartialErrors, setPrevPartialErrors] = useState(partialErrors);

  const [venueTypes, setVenueTypes] =
    useState<MasterVenueTypeItem[]>(initialVenueTypes);
  const [genres, setGenres] = useState<MasterGenreItem[]>(initialGenres);
  const [activePartialErrors, setActivePartialErrors] =
    useState<string[]>(partialErrors);

  if (initialVenueTypes !== prevInitialVenueTypes) {
    setPrevInitialVenueTypes(initialVenueTypes);
    setVenueTypes(initialVenueTypes);
  }
  if (initialGenres !== prevInitialGenres) {
    setPrevInitialGenres(initialGenres);
    setGenres(initialGenres);
  }
  if (partialErrors !== prevPartialErrors) {
    setPrevPartialErrors(partialErrors);
    setActivePartialErrors(partialErrors);
  }

  // Inline quick-add Venue Type state
  const [inlineTypeName, setInlineTypeName] = useState("");
  const [isAddingInlineType, setIsAddingInlineType] = useState(false);
  const [inlineTypeError, setInlineTypeError] = useState<string | null>(null);

  // Genre search state
  const [genreSearch, setGenreSearch] = useState("");

  // Modals state
  const [venueTypeModal, setVenueTypeModal] =
    useState<VenueTypeModalState>(null);
  const [genreModal, setGenreModal] = useState<GenreModalState>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteMasterTarget | null>(
    null
  );

  // Notify once router.refresh() transition settles
  useEffect(() => {
    if (!isSyncing && syncPendingRef.current) {
      syncPendingRef.current = false;
      if (activePartialErrors.length > 0) {
        showToast(
          "Sebagian data master gagal disinkronkan dari server.",
          "error"
        );
      } else {
        showToast(
          "Sinkronisasi data /api/venue-types & /api/genres berhasil!",
          "success"
        );
      }
    }
  }, [isSyncing, activePartialErrors.length, showToast]);

  function handleSyncData() {
    if (isSyncing) return;
    syncPendingRef.current = true;
    startSyncTransition(() => {
      router.refresh();
    });
  }

  async function handleInlineAddVenueType(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (isAddingInlineType) return;

    setInlineTypeError(null);

    const validated = validateVenueTypePayload({
      nama_tipe: inlineTypeName,
    });
    if (!validated.ok) {
      setInlineTypeError(validated.message);
      return;
    }

    setIsAddingInlineType(true);
    try {
      const response = await fetch("/api/venue-types", {
        method: "POST",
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
        setInlineTypeError(
          payload.message || "Gagal menambahkan tipe tempat baru."
        );
        return;
      }

      if (!payload.data) {
        setInlineTypeError(
          "Respons server tidak menyertakan data tipe tempat yang valid."
        );
        return;
      }

      const record = payload.data;
      const createdId = Number(record.id);
      if (!Number.isSafeInteger(createdId) || createdId <= 0) {
        setInlineTypeError(
          "Respons server tidak menyertakan ID tipe tempat yang valid."
        );
        return;
      }

      const createdAt = record.created_at ?? null;
      const newItem: MasterVenueTypeItem = {
        id: createdId,
        name: record.nama_tipe?.trim() || validated.data.nama_tipe,
        description: record.deskripsi?.trim() || null,
        icon: record.ikon?.trim() || null,
        venueCount: parseUsageCount(record.venue_count) ?? 0,
        createdAt,
        updatedAt: record.updated_at ?? createdAt,
      };

      setVenueTypes((prev) =>
        [...prev.filter((item) => item.id !== newItem.id), newItem].sort(
          (a, b) => a.id - b.id
        )
      );
      setInlineTypeName("");
      setInlineTypeError(null);
      showToast(
        `Tipe tempat "${newItem.name}" berhasil ditambahkan ke katalog!`,
        "success"
      );
      router.refresh();
    } catch {
      setInlineTypeError(
        "Gagal menghubungi server API. Periksa koneksi Anda lalu coba lagi."
      );
    } finally {
      setIsAddingInlineType(false);
    }
  }

  function handleVenueTypeSaved(
    saved: MasterVenueTypeItem,
    mode: "create" | "edit"
  ) {
    setVenueTypes((prev) =>
      [...prev.filter((item) => item.id !== saved.id), saved].sort(
        (a, b) => a.id - b.id
      )
    );
    if (mode === "create") {
      setInlineTypeName("");
      setInlineTypeError(null);
    }
    setVenueTypeModal(null);
    showToast(
      mode === "edit"
        ? `Tipe tempat "${saved.name}" berhasil diperbarui.`
        : `Tipe tempat "${saved.name}" berhasil ditambahkan ke katalog!`,
      "success"
    );
    router.refresh();
  }

  function handleStaleVenueTypeNotFound(venueTypeId: number) {
    setVenueTypes((prev) => prev.filter((item) => item.id !== venueTypeId));
    router.refresh();
  }

  function handleGenreSaved(saved: MasterGenreItem, mode: "create" | "edit") {
    setGenres((prev) =>
      [...prev.filter((item) => item.id !== saved.id), saved].sort(
        (a, b) => a.id - b.id
      )
    );
    setGenreModal(null);
    showToast(
      mode === "edit"
        ? `Genre musik "${saved.name}" berhasil diperbarui.`
        : `Genre musik "${saved.name}" berhasil ditambahkan.`,
      "success"
    );
    router.refresh();
  }

  function handleMasterItemDeleted(target: DeleteMasterTarget) {
    if (target.kind === "venue-type") {
      setVenueTypes((prev) => prev.filter((item) => item.id !== target.id));
    } else {
      setGenres((prev) => prev.filter((item) => item.id !== target.id));
    }
    setDeleteTarget(null);
    showToast(
      `Berhasil menghapus ${
        target.kind === "venue-type" ? "tipe tempat" : "genre musik"
      } "${target.name}".`,
      "success"
    );
    router.refresh();
  }

  function handleStaleGenreNotFound(genreId: number) {
    setGenres((prev) => prev.filter((item) => item.id !== genreId));
    router.refresh();
  }

  function handleStaleDeleteNotFound(target: DeleteMasterTarget) {
    if (target.kind === "venue-type") {
      setVenueTypes((prev) => prev.filter((item) => item.id !== target.id));
    } else {
      setGenres((prev) => prev.filter((item) => item.id !== target.id));
    }
    router.refresh();
  }

  const filteredGenres = useMemo(() => {
    const q = genreSearch.trim().toLowerCase();
    if (!q) return genres;
    return genres.filter((genre) => {
      const idLabel = `id ${genre.id}`;
      return (
        genre.name.toLowerCase().includes(q) ||
        (genre.description?.toLowerCase().includes(q) ?? false) ||
        String(genre.id).includes(q) ||
        idLabel.includes(q)
      );
    });
  }, [genres, genreSearch]);

  return (
    <div className="flex flex-col w-full space-y-6 pb-8">
      {/* Partial SSR Error Banner */}
      {activePartialErrors.length > 0 ? (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs text-amber-900"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Sebagian data referensi gagal dimuat dari API
              </p>
              <p className="text-[11px] text-amber-800/90 font-mono">
                {activePartialErrors.join(" • ")}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSyncData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      ) : null}

      {/* Page Header Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/70 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-[#3366cc]">
              DATABASE REFERENSI
            </span>
            <span className="text-xs text-slate-400 font-mono">
              GET /api/venue-types &amp; /api/genres
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-heading font-bold text-slate-900">
            Master Data Tipe Tempat &amp; Genre Musik
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Kelola kategori venue konser dan klasifikasi genre musik untuk
            seluruh penjadwalan tiket.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={isSyncing}
            onClick={handleSyncData}
            className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-all flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`w-4 h-4 text-slate-600 ${
                isSyncing ? "animate-spin" : ""
              }`}
              aria-hidden="true"
            />
            <span>{isSyncing ? "Menyinkronkan..." : "Sinkronisasi Data"}</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: KATALOG TIPE TEMPAT */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                Katalog Tipe Tempat
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-[#3366cc]">
                Endpoint: /api/venue-types
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-slate-100 text-slate-600">
                {formatNumberId(venueTypes.length)} Tipe
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Endpoint:{" "}
              <code className="font-mono text-slate-700">/api/venue-types</code>
              . Menentukan tata letak dasar saat pembuatan venue konser.
            </p>
          </div>

          {/* Quick-Add Inline Form + Detail Modal Trigger */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full xl:w-auto">
            <form
              onSubmit={handleInlineAddVenueType}
              className="flex items-center gap-2 flex-1 xl:flex-none"
              noValidate
            >
              <div className="relative flex-1 xl:w-64">
                <input
                  type="text"
                  name="nama_tipe"
                  aria-label="Nama tipe tempat baru"
                  maxLength={MAX_MASTER_NAME_LENGTH}
                  disabled={isAddingInlineType}
                  value={inlineTypeName}
                  onChange={(event) => {
                    setInlineTypeName(event.target.value);
                    if (inlineTypeError) setInlineTypeError(null);
                  }}
                  placeholder="Ketik tipe baru (mis: Amphitheater)..."
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] transition-all disabled:opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={isAddingInlineType}
                className="px-4 py-2.5 bg-[#3366cc] hover:brightness-105 text-white text-xs font-semibold rounded-xl shadow-sm transition-all shrink-0 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isAddingInlineType ? (
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Tambah Tipe</span>
              </button>
            </form>

            <button
              type="button"
              disabled={isAddingInlineType}
              onClick={() => {
                setInlineTypeError(null);
                setVenueTypeModal({ mode: "create" });
              }}
              title="Tambah tipe tempat dengan deskripsi dan pilihan ikon"
              className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors shrink-0 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah (Detail)</span>
            </button>
          </div>
        </div>

        {/* Inline Quick-Add Error */}
        {inlineTypeError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0"
                aria-hidden="true"
              />
              <span>{inlineTypeError}</span>
            </div>
            <button
              type="button"
              onClick={() => setInlineTypeError(null)}
              aria-label="Tutup pesan error"
              className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* 4-Column Grid of Venue Types */}
        {venueTypes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
              <Tag className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada tipe tempat terdaftar
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Tambahkan tipe tempat pertama seperti Stadion Terbuka, Indoor
                Arena, atau Gedung Teater melalui form cepat di atas atau modal
                detail.
              </p>
            </div>
            <button
              type="button"
              disabled={isAddingInlineType}
              onClick={() => setVenueTypeModal({ mode: "create" })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3366cc] hover:brightness-105 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Tipe Pertama</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
            {venueTypes.map((typeItem) => {
              const visual = resolveVenueTypeVisual(
                typeItem.icon,
                typeItem.name,
                typeItem.id
              );
              const IconComponent = visual.icon;

              return (
                <div
                  key={typeItem.id}
                  className="group bg-slate-50 hover:bg-blue-50/40 p-4 rounded-xl border border-slate-200/70 hover:border-blue-200 transition-all flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${visual.iconBox}`}
                    >
                      <IconComponent className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div
                        className="text-xs font-semibold text-slate-900 group-hover:text-[#3366cc] transition-colors truncate"
                        title={typeItem.name}
                      >
                        {typeItem.name}
                      </div>
                      <div
                        className="font-mono text-[10px] text-slate-400"
                        title={
                          typeItem.updatedAt
                            ? `Diperbarui: ${formatShortDateWib(
                                typeItem.updatedAt
                              )}`
                            : undefined
                        }
                      >
                        ID {typeItem.id}
                      </div>
                    </div>
                  </div>

                  {typeItem.description ? (
                    <p
                      className="text-[11px] text-slate-500 leading-relaxed line-clamp-2"
                      title={typeItem.description}
                    >
                      {typeItem.description}
                    </p>
                  ) : null}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/50">
                    {typeItem.venueCount === null ? (
                      <span
                        title="Jumlah venue belum dapat dimuat dari /api/venue-types"
                        className="text-[10px] px-2 py-0.5 rounded-md font-medium bg-slate-100 text-slate-400 border border-slate-200/70"
                      >
                        — Venue
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-medium ${
                          typeItem.venueCount > 0
                            ? "bg-slate-200/80 text-slate-700"
                            : "bg-blue-100/70 text-[#094cb2]"
                        }`}
                      >
                        {formatNumberId(typeItem.venueCount)} Venue Aktif
                      </span>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setVenueTypeModal({
                            mode: "edit",
                            venueType: typeItem,
                          })
                        }
                        title={`Edit tipe ${typeItem.name}`}
                        aria-label={`Edit tipe tempat ${typeItem.name}`}
                        className="w-7 h-7 rounded-lg bg-white text-slate-400 hover:text-[#3366cc] hover:bg-blue-50 border border-slate-200/60 hover:border-blue-200 flex items-center justify-center transition-all shadow-xs cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            kind: "venue-type",
                            id: typeItem.id,
                            name: typeItem.name,
                            usageCount: typeItem.venueCount,
                          })
                        }
                        title={`Hapus tipe ${typeItem.name}`}
                        aria-label={`Hapus tipe tempat ${typeItem.name}`}
                        className="w-7 h-7 rounded-lg bg-white text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200/60 hover:border-rose-200 flex items-center justify-center transition-all shadow-xs cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: DAFTAR GENRE MUSIK */}
      <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                Daftar Genre Musik
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-[#3366cc]">
                Endpoint: /api/genres
              </span>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-slate-100 text-slate-600">
                {formatNumberId(genres.length)} Genre
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Klasifikasi genre yang digunakan penonton dalam filter pencarian
              dan rekomendasi event konser.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
            {/* Search bar */}
            <div className="relative flex-1 lg:w-64">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-slate-400">
                <Search className="w-4 h-4" aria-hidden="true" />
              </span>
              <input
                type="text"
                aria-label="Cari genre musik"
                value={genreSearch}
                onChange={(event) => setGenreSearch(event.target.value)}
                placeholder="Cari genre musik..."
                className="w-full text-xs pl-9 pr-8 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] transition-all"
              />
              {genreSearch ? (
                <button
                  type="button"
                  onClick={() => setGenreSearch("")}
                  aria-label="Bersihkan pencarian genre"
                  className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            {/* Button to open modal */}
            <button
              type="button"
              onClick={() => setGenreModal({ mode: "create" })}
              className="px-4 py-2.5 bg-[#3366cc] hover:brightness-105 text-white text-xs font-semibold rounded-xl shadow-sm transition-all shrink-0 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Genre Baru</span>
            </button>
          </div>
        </div>

        {/* Table of Genres */}
        {genres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
              <Music className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Belum ada genre musik terdaftar
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Tambahkan klasifikasi genre musik pertama agar admin dapat
                mengkategorikan setiap event konser.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGenreModal({ mode: "create" })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3366cc] hover:brightness-105 text-white text-xs font-semibold shadow-sm transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tambah Genre Pertama</span>
            </button>
          </div>
        ) : filteredGenres.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 py-10 px-6 text-center space-y-3">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto shadow-xs">
              <Search className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-800">
                Genre tidak ditemukan
              </p>
              <p className="text-xs text-slate-500">
                Tidak ada genre yang cocok dengan kata kunci{" "}
                <span className="font-semibold text-slate-700">
                  &ldquo;{genreSearch.trim()}&rdquo;
                </span>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGenreSearch("")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Pencarian</span>
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-50/70">
                    <th className="py-3 px-4 rounded-l-xl">Genre Musik</th>
                    <th className="py-3 px-4">Deskripsi Singkat</th>
                    <th className="py-3 px-4 text-center">Jumlah Event</th>
                    <th className="py-3 px-4">Diperbarui</th>
                    <th className="py-3 px-4 text-right rounded-r-xl">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredGenres.map((genre) => (
                    <tr
                      key={genre.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${getGenreDotColor(
                              genre.id
                            )}`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 max-w-[220px]">
                            <div className="truncate" title={genre.name}>
                              {genre.name}
                            </div>
                            <div className="font-mono text-[10px] font-normal text-slate-400">
                              ID {genre.id}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td
                        className="py-3.5 px-4 text-slate-600 max-w-xs truncate"
                        title={genre.description ?? undefined}
                      >
                        {genre.description ? (
                          genre.description
                        ) : (
                          <span className="text-slate-400 italic">
                            Belum ada deskripsi
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {genre.eventCount === null ? (
                          <span
                            title="Jumlah event belum dapat dimuat dari /api/genres"
                            className="inline-flex items-center px-2.5 py-0.5 rounded-md font-mono text-[11px] font-medium bg-slate-50 text-slate-400 border border-slate-200/70"
                          >
                            —
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md font-mono text-[11px] font-medium ${
                              genre.eventCount > 0
                                ? "bg-slate-100 text-slate-700"
                                : "bg-slate-50 text-slate-400 border border-slate-200/70"
                            }`}
                          >
                            {formatNumberId(genre.eventCount)} Event
                          </span>
                        )}
                      </td>
                      <td
                        className="py-3.5 px-4 text-slate-500 font-mono text-[11px] whitespace-nowrap"
                        title={`Dibuat: ${formatShortDateWib(
                          genre.createdAt
                        )} • Diperbarui: ${formatShortDateWib(
                          genre.updatedAt ?? genre.createdAt
                        )}`}
                      >
                        {formatShortDateWib(
                          genre.updatedAt ?? genre.createdAt
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setGenreModal({ mode: "edit", genre })
                            }
                            title={`Edit genre ${genre.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-[#3366cc] font-medium transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "genre",
                                id: genre.id,
                                name: genre.name,
                                usageCount: genre.eventCount,
                              })
                            }
                            title={`Hapus genre ${genre.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-600 font-medium transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {genreSearch.trim() ? (
              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                <span>
                  Menampilkan{" "}
                  <strong className="text-slate-700">
                    {formatNumberId(filteredGenres.length)}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-slate-700">
                    {formatNumberId(genres.length)}
                  </strong>{" "}
                  genre musik
                </span>
                <button
                  type="button"
                  onClick={() => setGenreSearch("")}
                  className="font-semibold text-[#3366cc] hover:underline cursor-pointer"
                >
                  Tampilkan semua
                </button>
              </div>
            ) : null}
          </>
        )}
      </section>

      {/* Bottom System Bar */}
      <footer className="bg-white border border-slate-200/70 rounded-2xl px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
        <div>© 2026 Ovation Ticketing System • Master Data Backoffice</div>
        <div className="font-mono text-slate-400">
          Endpoint: GET /api/venue-types, GET /api/genres
        </div>
      </footer>

      {/* Modals */}
      {venueTypeModal ? (
        <VenueTypeModal
          key={
            venueTypeModal.mode === "edit"
              ? `edit-venue-type-${venueTypeModal.venueType.id}`
              : "create-venue-type"
          }
          mode={venueTypeModal.mode}
          venueType={
            venueTypeModal.mode === "edit"
              ? venueTypeModal.venueType
              : undefined
          }
          initialName={
            venueTypeModal.mode === "create" ? inlineTypeName.trim() : ""
          }
          onClose={() => setVenueTypeModal(null)}
          onSaved={handleVenueTypeSaved}
          onStaleNotFound={handleStaleVenueTypeNotFound}
        />
      ) : null}

      {genreModal ? (
        <GenreFormModal
          key={
            genreModal.mode === "edit"
              ? `edit-genre-${genreModal.genre.id}`
              : "create-genre"
          }
          mode={genreModal.mode}
          genre={genreModal.mode === "edit" ? genreModal.genre : undefined}
          onClose={() => setGenreModal(null)}
          onSaved={handleGenreSaved}
          onStaleNotFound={handleStaleGenreNotFound}
        />
      ) : null}

      {deleteTarget ? (
        <DeleteMasterItemModal
          key={`delete-${deleteTarget.kind}-${deleteTarget.id}`}
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleMasterItemDeleted}
          onStaleNotFound={handleStaleDeleteNotFound}
        />
      ) : null}
    </div>
  );
}

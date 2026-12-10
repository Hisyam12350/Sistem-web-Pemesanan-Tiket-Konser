"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  DoorOpen,
  Landmark,
  Loader2,
  Map as MapIcon,
  MapPin,
  MapPinOff,
  MapPinPlus,
  Navigation,
  Pencil,
  RefreshCw,
  Search,
  Theater,
  Trash2,
  Trees,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { DeleteVenueModal } from "@/components/admin/venues/DeleteVenueModal";
import { VenueFormModal } from "@/components/admin/venues/VenueFormModal";
import { VenueMapPreviewModal } from "@/components/admin/venues/VenueMapPreviewModal";
import { formatNumberId } from "@/lib/format";
import {
  mapVenueApiToListItem,
  normalizeVenueSummaryPayload,
  type VenueApiRecord,
  type VenueListItem,
  type VenuePagination,
  type VenueSummaryApiPayload,
  type VenueSummaryData,
} from "@/lib/venueValidation";

interface VenuesClientProps {
  initialVenues: VenueListItem[];
  initialPagination: VenuePagination;
  initialSummary: VenueSummaryData;
  partialErrors: string[];
}

interface VenueQueryState {
  typeId: number | "all";
  city: string;
  search: string;
  page: number;
}

interface VenueTypeTheme {
  kpiBorderLeft: string;
  kpiLabelText: string;
  kpiIconBox: string;
  badgeOverlay: string;
  cityPill: string;
  progressBar: string;
  icon: LucideIcon;
}

const VENUE_TYPE_THEMES: Record<
  "blue" | "purple" | "emerald" | "amber",
  VenueTypeTheme
> = {
  blue: {
    kpiBorderLeft: "border-l-[#094cb2]",
    kpiLabelText: "text-[#094cb2]",
    kpiIconBox: "bg-blue-50 text-[#094cb2]",
    badgeOverlay: "bg-[#094cb2]/90 text-white",
    cityPill: "text-blue-700 bg-blue-50",
    progressBar: "bg-blue-600",
    icon: Landmark,
  },
  purple: {
    kpiBorderLeft: "border-l-purple-600",
    kpiLabelText: "text-purple-600",
    kpiIconBox: "bg-purple-50 text-purple-600",
    badgeOverlay: "bg-purple-600/90 text-white",
    cityPill: "text-purple-700 bg-purple-50",
    progressBar: "bg-purple-600",
    icon: Building2,
  },
  emerald: {
    kpiBorderLeft: "border-l-emerald-600",
    kpiLabelText: "text-emerald-600",
    kpiIconBox: "bg-emerald-50 text-emerald-600",
    badgeOverlay: "bg-emerald-600/90 text-white",
    cityPill: "text-emerald-700 bg-emerald-50",
    progressBar: "bg-emerald-600",
    icon: Trees,
  },
  amber: {
    kpiBorderLeft: "border-l-amber-500",
    kpiLabelText: "text-amber-600",
    kpiIconBox: "bg-amber-50 text-amber-600",
    badgeOverlay: "bg-amber-600/90 text-white",
    cityPill: "text-amber-700 bg-amber-50",
    progressBar: "bg-amber-500",
    icon: Theater,
  },
};

const THEME_FALLBACK_ORDER: Array<keyof typeof VENUE_TYPE_THEMES> = [
  "blue",
  "purple",
  "emerald",
  "amber",
];

function resolveVenueTypeTheme(
  typeName: string,
  iconKey: string | null,
  typeId: number
): VenueTypeTheme {
  const key = (iconKey ?? "").toLowerCase();
  if (key) {
    if (
      key.includes("stadium") ||
      key.includes("landmark") ||
      key.includes("trophy")
    ) {
      return VENUE_TYPE_THEMES.blue;
    }
    if (key.includes("apartment") || key.includes("building")) {
      return VENUE_TYPE_THEMES.purple;
    }
    if (
      key.includes("park") ||
      key.includes("tree") ||
      key.includes("tent")
    ) {
      return VENUE_TYPE_THEMES.emerald;
    }
    if (
      key.includes("theater") ||
      key.includes("theatre") ||
      key.includes("flag")
    ) {
      return VENUE_TYPE_THEMES.amber;
    }
  }

  const probe = typeName.toLowerCase();
  if (
    probe.includes("stadion") ||
    probe.includes("stadium") ||
    probe.includes("arena")
  ) {
    return VENUE_TYPE_THEMES.blue;
  }
  if (
    probe.includes("indoor") ||
    probe.includes("hall") ||
    probe.includes("auditorium") ||
    probe.includes("gedung")
  ) {
    return VENUE_TYPE_THEMES.purple;
  }
  if (
    probe.includes("outdoor") ||
    probe.includes("park") ||
    probe.includes("taman") ||
    probe.includes("lapangan") ||
    probe.includes("terbuka") ||
    probe.includes("festival")
  ) {
    return VENUE_TYPE_THEMES.emerald;
  }
  if (
    probe.includes("convention") ||
    probe.includes("theater") ||
    probe.includes("teater") ||
    probe.includes("ballroom") ||
    probe.includes("club") ||
    probe.includes("hotel")
  ) {
    return VENUE_TYPE_THEMES.amber;
  }
  const fallbackKey =
    THEME_FALLBACK_ORDER[Math.abs(typeId - 1) % THEME_FALLBACK_ORDER.length];
  return VENUE_TYPE_THEMES[fallbackKey];
}

const ITEMS_PER_PAGE = 6;

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const items: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) items.push("ellipsis");
  for (let p = start; p <= end; p++) {
    items.push(p);
  }
  if (end < totalPages - 1) items.push("ellipsis");
  items.push(totalPages);
  return items;
}

function buildVenuesQueryString(q: VenueQueryState): string {
  const params = new URLSearchParams();
  params.set("page", String(q.page));
  params.set("limit", String(ITEMS_PER_PAGE));
  if (q.typeId !== "all") {
    params.set("venue_type_id", String(q.typeId));
  }
  if (q.city !== "all") {
    params.set("kota", q.city);
  }
  if (q.search.trim()) {
    params.set("search", q.search.trim());
  }
  return params.toString();
}

export function VenuesClient({
  initialVenues,
  initialPagination,
  initialSummary,
  partialErrors,
}: VenuesClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [venues, setVenues] = useState<VenueListItem[]>(initialVenues);
  const [pagination, setPagination] =
    useState<VenuePagination>(initialPagination);
  const [summary, setSummary] = useState<VenueSummaryData>(initialSummary);
  const [ssrErrors, setSsrErrors] = useState<string[]>(partialErrors);

  const [query, setQuery] = useState<VenueQueryState>({
    typeId: "all",
    city: "all",
    search: "",
    page: Math.max(1, initialPagination.page),
  });
  const [searchInput, setSearchInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Track broken image URLs per venue ID so replaced URLs retry automatically
  const [failedImageByVenueId, setFailedImageByVenueId] = useState<
    Record<number, string>
  >({});

  // Modals state
  const [formModalState, setFormModalState] = useState<
    | { mode: "create"; venue: null }
    | { mode: "edit"; venue: VenueListItem }
    | null
  >(null);
  const [deleteTarget, setDeleteTarget] = useState<VenueListItem | null>(null);
  const [mapTarget, setMapTarget] = useState<VenueListItem | null>(null);

  // Refs for race-free async server-side fetching & search debounce
  const queryRef = useRef<VenueQueryState>(query);
  const summaryMaxCapRef = useRef<number>(initialSummary.maxCapacity);
  const prevDebouncedSearchRef = useRef<string>("");
  const requestIdRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const fetchVenuesData = useCallback(
    async (
      initialTargetQuery: VenueQueryState,
      initialOptions?: { refreshSummary?: boolean }
    ) => {
      const runFetch = async (
        nextQuery: VenueQueryState,
        options?: { refreshSummary?: boolean },
        depth = 0
      ): Promise<void> => {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        const reqId = ++requestIdRef.current;

        setIsLoading(true);
        setFetchError(null);

        try {
          const listPromise = fetch(
            `/api/venues?${buildVenuesQueryString(nextQuery)}`,
            {
              method: "GET",
              cache: "no-store",
              signal: controller.signal,
            }
          );

          const summaryPromise = options?.refreshSummary
            ? fetch("/api/venues/summary", {
                method: "GET",
                cache: "no-store",
                signal: controller.signal,
              })
            : null;

          const [listRes, summaryRes] = await Promise.all([
            listPromise,
            summaryPromise,
          ]);

          if (reqId !== requestIdRef.current) return;

          const listPayload = (await listRes.json().catch(() => ({}))) as {
            success?: boolean;
            sessionExpired?: boolean;
            message?: string;
            data?: VenueApiRecord[];
            pagination?: VenuePagination;
          };

          if (listRes.status === 401 || listPayload.sessionExpired) {
            showToast(
              "Sesi Anda telah berakhir. Silakan login kembali.",
              "error"
            );
            router.replace("/login?expired=1");
            return;
          }

          let effectiveMaxCap = summaryMaxCapRef.current;
          let nextSummary: VenueSummaryData | null = null;

          if (summaryRes) {
            const summaryPayload = (await summaryRes
              .json()
              .catch(() => ({}))) as {
              success?: boolean;
              sessionExpired?: boolean;
              data?: VenueSummaryApiPayload;
            };

            if (summaryRes.status === 401 || summaryPayload.sessionExpired) {
              showToast(
                "Sesi Anda telah berakhir. Silakan login kembali.",
                "error"
              );
              router.replace("/login?expired=1");
              return;
            }

            if (summaryRes.ok && summaryPayload.success && summaryPayload.data) {
              nextSummary = normalizeVenueSummaryPayload(summaryPayload.data);
              effectiveMaxCap = nextSummary.maxCapacity;
              summaryMaxCapRef.current = effectiveMaxCap;
              setSummary(nextSummary);
              setSsrErrors([]);
            }
          }

          if (!listRes.ok || !listPayload.success) {
            setFetchError(
              listPayload.message || "Gagal memuat daftar tempat konser."
            );
            return;
          }

          const rawItems = Array.isArray(listPayload.data)
            ? listPayload.data
            : [];
          const fallbackMax = rawItems.reduce((max, item) => {
            const cap =
              item.kapasitas !== null && item.kapasitas !== undefined
                ? Number(item.kapasitas)
                : 0;
            return Number.isFinite(cap) && cap > max ? cap : max;
          }, 0);
          const capBasis = Math.max(effectiveMaxCap, fallbackMax);

          const mapped = rawItems.map((raw) =>
            mapVenueApiToListItem(raw, capBasis)
          );
          const nextTotal = Math.max(
            0,
            Number(listPayload.pagination?.total ?? mapped.length)
          );
          const nextTotalPages = Math.max(
            1,
            Number(
              listPayload.pagination?.total_pages ??
                Math.ceil(nextTotal / ITEMS_PER_PAGE)
            )
          );
          const nextPage = Math.max(
            1,
            Number(listPayload.pagination?.page ?? nextQuery.page)
          );

          // If selected city disappeared after a mutation, automatically reset city filter to "all"
          if (
            depth < 2 &&
            nextSummary &&
            nextQuery.city !== "all" &&
            !nextSummary.cities.includes(nextQuery.city)
          ) {
            const resetCityQuery: VenueQueryState = {
              ...nextQuery,
              city: "all",
              page: 1,
            };
            queryRef.current = resetCityQuery;
            setQuery(resetCityQuery);
            await runFetch(resetCityQuery, undefined, depth + 1);
            return;
          }

          // If current page is now beyond total_pages (e.g. concurrent deletion), step back cleanly
          if (depth < 2 && nextPage > nextTotalPages && nextTotal > 0) {
            const clampedQuery: VenueQueryState = {
              ...nextQuery,
              page: nextTotalPages,
            };
            queryRef.current = clampedQuery;
            setQuery(clampedQuery);
            await runFetch(clampedQuery, undefined, depth + 1);
            return;
          }

          if (nextTotal === 0 && nextQuery.page > 1) {
            const pageOneQuery: VenueQueryState = { ...nextQuery, page: 1 };
            queryRef.current = pageOneQuery;
            setQuery(pageOneQuery);
          }

          setVenues(mapped);
          setPagination({
            page: nextTotal === 0 ? 1 : nextPage,
            limit: ITEMS_PER_PAGE,
            total: nextTotal,
            total_pages: nextTotalPages,
          });
        } catch (error) {
          if (
            (error instanceof DOMException && error.name === "AbortError") ||
            reqId !== requestIdRef.current
          ) {
            return;
          }
          setFetchError(
            "Gagal menghubungi server API. Periksa koneksi jaringan Anda lalu coba lagi."
          );
        } finally {
          if (reqId === requestIdRef.current) {
            setIsLoading(false);
          }
        }
      };

      await runFetch(initialTargetQuery, initialOptions, 0);
    },
    [router, showToast]
  );

  // Debounced server-side search (300ms); skips initial empty mount cleanly
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === prevDebouncedSearchRef.current) return;

    const timer = setTimeout(() => {
      prevDebouncedSearchRef.current = trimmed;
      const nextQuery: VenueQueryState = {
        ...queryRef.current,
        search: trimmed,
        page: 1,
      };
      queryRef.current = nextQuery;
      setQuery(nextQuery);
      void fetchVenuesData(nextQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchInput, fetchVenuesData]);

  function applyQueryChange(patch: Partial<VenueQueryState>) {
    const nextQuery: VenueQueryState = {
      ...queryRef.current,
      ...patch,
    };
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    void fetchVenuesData(nextQuery);
  }

  function handleResetFilters() {
    prevDebouncedSearchRef.current = "";
    setSearchInput("");
    applyQueryChange({
      typeId: "all",
      city: "all",
      search: "",
      page: 1,
    });
  }

  function handleSelectType(typeId: number | "all") {
    applyQueryChange({ typeId, page: 1 });
  }

  function handleToggleKpiType(typeId: number) {
    const nextType = queryRef.current.typeId === typeId ? "all" : typeId;
    applyQueryChange({ typeId: nextType, page: 1 });
  }

  function handleCityChange(nextCity: string) {
    applyQueryChange({ city: nextCity, page: 1 });
  }

  function handlePageChange(nextPage: number) {
    const clamped = Math.max(1, Math.min(pagination.total_pages, nextPage));
    if (clamped === queryRef.current.page) return;
    applyQueryChange({ page: clamped });
  }

  function handleClearSearch() {
    prevDebouncedSearchRef.current = "";
    setSearchInput("");
    if (queryRef.current.search !== "") {
      applyQueryChange({ search: "", page: 1 });
    }
  }

  function handleVenueSaved(saved: VenueApiRecord, mode: "create" | "edit") {
    setFormModalState(null);
    showToast(
      mode === "edit"
        ? `Data venue "${saved.nama_venue}" berhasil diperbarui.`
        : `Venue "${saved.nama_venue}" berhasil ditambahkan.`,
      "success"
    );
    void fetchVenuesData(queryRef.current, { refreshSummary: true });
  }

  function handleVenueDeleted(_venueId: number, venueName: string) {
    setDeleteTarget(null);
    showToast(`Venue "${venueName}" berhasil dihapus.`, "success");

    const nextPage =
      venues.length <= 1 && queryRef.current.page > 1
        ? queryRef.current.page - 1
        : queryRef.current.page;
    const nextQuery: VenueQueryState = {
      ...queryRef.current,
      page: nextPage,
    };
    queryRef.current = nextQuery;
    setQuery(nextQuery);
    void fetchVenuesData(nextQuery, { refreshSummary: true });
  }

  const effectiveCity =
    query.city === "all" || summary.cities.includes(query.city)
      ? query.city
      : "all";

  const totalPages = Math.max(1, pagination.total_pages);
  const currentPage = Math.min(Math.max(1, pagination.page), totalPages);
  const rangeStart =
    pagination.total === 0 ? 0 : (currentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(currentPage * ITEMS_PER_PAGE, pagination.total);

  const hasActiveFilters =
    query.typeId !== "all" ||
    effectiveCity !== "all" ||
    query.search.trim().length > 0;

  return (
    <div className="flex flex-col w-full space-y-6">
      {/* Partial SSR Error Alert */}
      {ssrErrors.length > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">
                Sebagian data awal gagal dimuat dari API Express
              </p>
              <p className="text-[11px] text-amber-700 mt-0.5">
                Kendala pada: {ssrErrors.join(", ")}. Klik Muat Ulang untuk
                mengambil ulang data katalog dan ringkasan KPI.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              void fetchVenuesData(queryRef.current, { refreshSummary: true })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-800 font-semibold hover:bg-amber-100 transition-colors cursor-pointer shrink-0 self-start sm:self-auto disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </div>
      ) : null}

      {/* Client Fetch Error Alert */}
      {fetchError ? (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900">
          <div className="flex items-start gap-2.5">
            <AlertTriangle
              className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              void fetchVenuesData(queryRef.current, { refreshSummary: true })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-semibold hover:bg-rose-100 transition-colors cursor-pointer shrink-0 self-start sm:self-auto disabled:opacity-60"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : null}

      {/* 1. PAGE HEADER */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[#094cb2]">
              MANAJEMEN OPERASIONAL FASILITAS
            </span>
            <span className="text-slate-300">•</span>
            <span className="font-mono text-[11px] bg-slate-200/80 text-slate-600 px-2.5 py-0.5 rounded-full">
              GET /api/venues
            </span>
          </div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Manajemen Tempat Konser / Venues
          </h1>
          <p className="text-sm text-slate-500 max-w-2xl leading-relaxed">
            Kelola basis data stadion, indoor hall, taman konser terbuka, dan
            convention center lengkap dengan kapasitas gerbang serta denah tata
            letak kursi.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setFormModalState({ mode: "create", venue: null })}
            className="bg-gradient-to-r from-[#094cb2] to-[#3366cc] hover:from-[#073c8d] hover:to-[#2259bf] text-white shadow-md font-semibold text-xs sm:text-sm rounded-xl px-4 py-2.5 flex items-center gap-2 transition-all cursor-pointer"
          >
            <MapPinPlus className="w-[18px] h-[18px]" aria-hidden="true" />
            <span>+ Tambah Venue</span>
          </button>
        </div>
      </div>

      {/* 2. SUMMARY KPI STRIP (UP TO 4 TIPE VENUE CARDS FROM /api/venues/summary) */}
      {summary.summaryCards.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {summary.summaryCards.map((card) => {
            const theme = resolveVenueTypeTheme(
              card.typeName,
              card.iconKey,
              card.typeId
            );
            const Icon = theme.icon;
            const isSelected = query.typeId === card.typeId;
            const sampleText =
              card.sampleNames.length > 0
                ? card.sampleNames.join(", ")
                : "Belum ada venue pada tipe ini";

            return (
              <button
                key={card.typeId}
                type="button"
                onClick={() => handleToggleKpiType(card.typeId)}
                aria-pressed={isSelected}
                className={`text-left bg-white rounded-2xl p-4 sm:p-5 border-l-4 ${theme.kpiBorderLeft} border shadow-xs hover:shadow-md transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#094cb2]/50 ring-2 ring-[#094cb2]/20"
                    : "border-slate-200/80"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className={`text-[11px] font-bold uppercase tracking-wider truncate ${theme.kpiLabelText}`}
                    >
                      {card.typeName}
                    </p>
                    <div className="flex items-baseline gap-2 mt-1.5">
                      <h3 className="text-2xl font-bold text-slate-900 font-heading">
                        {formatNumberId(card.count)}
                      </h3>
                      <span className="text-xs font-semibold text-slate-500">
                        Lokasi Aktif
                      </span>
                    </div>
                  </div>
                  <div
                    className={`w-10 h-10 rounded-xl ${theme.kpiIconBox} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100">
                  <p
                    className="text-[11px] text-slate-500 truncate"
                    title={sampleText}
                  >
                    {sampleText}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 3. SEARCH & FILTER BAR CARD (SERVER-SIDE) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Segmented Pill Tipe Venue */}
        <div
          className="bg-slate-100 border border-slate-200/80 p-1.5 rounded-xl inline-flex flex-wrap items-center gap-1"
          role="group"
          aria-label="Filter tipe tempat konser"
        >
          <button
            type="button"
            onClick={() => handleSelectType("all")}
            className={
              query.typeId === "all"
                ? "bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white font-semibold shadow-xs rounded-lg px-3.5 py-2 text-xs transition-all cursor-pointer"
                : "text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium rounded-lg px-3 py-2 text-xs transition-colors cursor-pointer"
            }
          >
            Semua Tipe ({formatNumberId(summary.totalVenues)})
          </button>

          {summary.venueTypes.map((type) => {
            const active = query.typeId === type.id;
            return (
              <button
                key={type.id}
                type="button"
                onClick={() => handleSelectType(type.id)}
                className={
                  active
                    ? "bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white font-semibold shadow-xs rounded-lg px-3.5 py-2 text-xs transition-all cursor-pointer"
                    : "text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium rounded-lg px-3 py-2 text-xs transition-colors cursor-pointer"
                }
              >
                {type.nama_tipe}
              </button>
            );
          })}
        </div>

        {/* Search & City Filter */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={200}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari venue, alamat, kota, ID..."
              aria-label="Cari venue berdasarkan nama, alamat, kota, atau ID"
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-10 pr-8 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] transition-all"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Hapus kata kunci pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="relative sm:w-44">
            <select
              value={effectiveCity}
              onChange={(e) => handleCityChange(e.target.value)}
              aria-label="Filter berdasarkan kota"
              className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl pl-3.5 pr-9 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] transition-all cursor-pointer"
            >
              <option value="all">Semua Kota</option>
              {summary.cities.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <div className="text-[11px] font-semibold text-slate-500 whitespace-nowrap pl-1 flex items-center gap-1.5">
            {isLoading ? (
              <Loader2
                className="w-3.5 h-3.5 text-[#094cb2] animate-spin"
                aria-hidden="true"
              />
            ) : null}
            <span>
              Hasil:{" "}
              <span className="text-[#094cb2] font-bold">
                {formatNumberId(pagination.total)}
              </span>{" "}
              venue
            </span>
          </div>
        </div>
      </div>

      {/* 4. DAFTAR KARTU HORIZONTAL LEBAR (6 ROW CARDS / HALAMAN) */}
      {venues.length > 0 ? (
        <div
          className={`space-y-4 transition-opacity ${
            isLoading ? "opacity-60 pointer-events-none" : "opacity-100"
          }`}
        >
          {venues.map((venue) => {
            const theme = resolveVenueTypeTheme(
              venue.venueTypeName,
              venue.venueTypeIcon,
              venue.venueTypeId
            );
            const showImage =
              Boolean(venue.imageUrl) &&
              failedImageByVenueId[venue.id] !== venue.imageUrl;
            const hasCustomMap =
              Boolean(venue.mapImageUrl) ||
              (Array.isArray(venue.layoutZones) &&
                venue.layoutZones.length > 0);

            return (
              <div
                key={venue.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-xs hover:border-[#3366cc]/40 transition p-4 sm:p-5 flex flex-col md:flex-row items-center gap-5"
              >
                {/* Thumbnail */}
                <div className="w-full md:w-56 h-36 rounded-xl overflow-hidden relative shrink-0 bg-slate-100 border border-slate-200/60">
                  {showImage && venue.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={venue.imageUrl}
                      alt={venue.name}
                      onError={() => {
                        setFailedImageByVenueId((prev) => ({
                          ...prev,
                          [venue.id]: venue.imageUrl!,
                        }));
                      }}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#091e42] via-[#133774] to-[#1e4ea1] flex flex-col items-center justify-center text-blue-100/80 gap-1.5 px-3 text-center">
                      <Building2
                        className="w-7 h-7 opacity-80"
                        aria-hidden="true"
                      />
                      <span className="text-[10px] font-medium tracking-wide uppercase opacity-75">
                        Belum ada foto
                      </span>
                    </div>
                  )}
                  <span
                    title={venue.venueTypeName}
                    className={`absolute top-2.5 left-2.5 max-w-[calc(100%-1.25rem)] truncate px-2.5 py-0.5 rounded-full text-[10px] font-bold ${theme.badgeOverlay} backdrop-blur-xs shadow-xs uppercase tracking-wide`}
                  >
                    {venue.venueTypeName}
                  </span>
                </div>

                {/* Center Metadata */}
                <div className="flex-1 w-full min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                      ID {venue.id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        venue.city
                          ? theme.cityPill
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{venue.city || "Kota belum diatur"}</span>
                    </span>
                  </div>

                  <h2 className="font-heading font-bold text-lg text-slate-900 truncate">
                    {venue.name}
                  </h2>

                  <p
                    className="text-xs text-slate-500 flex items-center gap-1.5 min-w-0"
                    title={venue.address}
                  >
                    <Navigation
                      className="w-3.5 h-3.5 text-slate-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{venue.address}</span>
                  </p>

                  <div className="pt-1 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="text-xs font-semibold text-slate-700 flex flex-wrap items-center gap-1.5">
                      <Users
                        className="w-4 h-4 text-slate-400 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Kapasitas:{" "}
                        <strong className="text-slate-900">
                          {venue.capacity !== null
                            ? `${formatNumberId(venue.capacity)} pax`
                            : "Belum diatur"}
                        </strong>
                      </span>
                      {venue.gateCount !== null ? (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                            <DoorOpen
                              className="w-3.5 h-3.5 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {formatNumberId(venue.gateCount)} Pintu Gerbang
                            </span>
                          </span>
                        </>
                      ) : null}
                      {venue.linkedEventCount > 0 ? (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500 font-medium">
                            {formatNumberId(venue.linkedEventCount)} Event
                            Terhubung
                          </span>
                        </>
                      ) : venue.gateCount === null ? (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="text-slate-500 font-medium">
                            {venue.venueTypeName}
                          </span>
                        </>
                      ) : null}
                    </div>

                    {venue.capacity !== null ? (
                      <div
                        className="flex items-center gap-2 flex-1 max-w-xs"
                        title="Skala kapasitas relatif terhadap venue terbesar di katalog"
                      >
                        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                          <div
                            className={`${theme.progressBar} h-2 rounded-full transition-all`}
                            style={{ width: `${venue.capacityPercent}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {venue.capacityPercent}%
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Right Status & Action Buttons */}
                <div className="w-full md:w-auto flex flex-col md:items-end justify-between gap-3 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
                  <div>
                    {venue.activeEvent?.status === "ongoing" ? (
                      <span
                        title={`Sedang Digunakan: ${venue.activeEvent.name}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 max-w-full"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0" />
                        <span className="truncate max-w-[210px]">
                          Sedang Digunakan: {venue.activeEvent.name}
                        </span>
                      </span>
                    ) : venue.activeEvent?.status === "upcoming" ? (
                      <span
                        title={`Siap Pakai (${venue.activeEvent.name})`}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 max-w-full"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                        <span className="truncate max-w-[210px]">
                          Siap Pakai ({venue.activeEvent.name})
                        </span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                        <span>Siap Pakai (Tersedia)</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMapTarget(venue)}
                      title={
                        hasCustomMap
                          ? "Lihat denah khusus venue ini"
                          : "Lihat preview template denah referensi"
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#094cb2] hover:bg-[#094cb2] hover:text-white border border-blue-200 font-semibold text-xs transition-colors cursor-pointer group"
                    >
                      <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lihat Denah</span>
                      {hasCustomMap ? (
                        <span
                          className="w-1.5 h-1.5 rounded-full bg-emerald-500 group-hover:bg-emerald-300 shrink-0"
                          aria-label="Denah khusus tersedia"
                        />
                      ) : null}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormModalState({ mode: "edit", venue })
                      }
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(venue)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-3 shadow-xs">
          {isLoading ? (
            <Loader2
              className="w-8 h-8 text-[#094cb2] animate-spin mx-auto"
              aria-hidden="true"
            />
          ) : (
            <MapPinOff
              className="w-10 h-10 text-slate-300 mx-auto"
              aria-hidden="true"
            />
          )}
          <div className="font-heading font-bold text-base text-slate-800">
            {isLoading
              ? "Memuat daftar tempat konser..."
              : summary.totalVenues === 0 && !hasActiveFilters
                ? "Belum ada tempat / venue terdaftar"
                : "Tidak ada tempat / venue yang cocok"}
          </div>
          {!isLoading ? (
            <>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {summary.totalVenues === 0 && !hasActiveFilters
                  ? "Tambahkan lokasi konser pertama Anda agar dapat ditautkan saat membuat event konser baru."
                  : "Coba ubah kata kunci pencarian, filter kategori tipe tempat, atau pilihan kota."}
              </p>
              <div className="pt-1">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                  >
                    Reset Filter
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setFormModalState({ mode: "create", venue: null })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#094cb2] hover:bg-[#073c8d] text-white font-semibold text-xs transition-colors cursor-pointer"
                  >
                    <MapPinPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>+ Tambah Venue Pertama</span>
                  </button>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* 5. PAGINATION BAR (SERVER-SIDE) */}
      <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-1.5">
          <span>Menampilkan</span>
          <span className="font-semibold text-slate-900">
            {rangeStart}-{rangeEnd}
          </span>
          <span>dari</span>
          <span className="font-semibold text-slate-900">
            {formatNumberId(pagination.total)} venue
          </span>
          <span className="text-slate-300">•</span>
          <span className="text-slate-500">
            Halaman {currentPage} dari {totalPages}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isLoading || currentPage <= 1}
            onClick={() => handlePageChange(currentPage - 1)}
            className={`px-3 py-1.5 rounded-lg border border-slate-200 font-medium text-xs flex items-center gap-1 transition-colors ${
              isLoading || currentPage <= 1
                ? "text-slate-400 bg-slate-50 cursor-not-allowed"
                : "bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            }`}
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span>Prev</span>
          </button>

          {buildPaginationItems(currentPage, totalPages).map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-slate-400 select-none"
              >
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={isLoading}
                onClick={() => handlePageChange(item)}
                aria-current={item === currentPage ? "page" : undefined}
                className={
                  item === currentPage
                    ? "w-8 h-8 rounded-lg bg-[#094cb2] text-white font-semibold text-xs flex items-center justify-center shadow-xs"
                    : "w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium text-xs flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
                }
              >
                {item}
              </button>
            )
          )}

          <button
            type="button"
            disabled={isLoading || currentPage >= totalPages}
            onClick={() => handlePageChange(currentPage + 1)}
            className={`px-3 py-1.5 rounded-lg border border-slate-200 font-medium text-xs flex items-center gap-1 transition-colors ${
              isLoading || currentPage >= totalPages
                ? "text-slate-400 bg-slate-50 cursor-not-allowed"
                : "bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
            }`}
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* 6. FOOTER */}
      <footer className="pt-2 pb-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
        <div>© 2026 Ovation Ticketing System • Portal Internal</div>
        <div className="font-mono text-slate-400">
          GET /api/venues, GET /api/venues/summary, POST /api/venues, PUT
          /api/venues/:id, DELETE /api/venues/:id
        </div>
      </footer>

      {/* MODALS */}
      {formModalState ? (
        <VenueFormModal
          key={
            formModalState.mode === "edit"
              ? `edit-${formModalState.venue.id}`
              : "create"
          }
          mode={formModalState.mode}
          venue={formModalState.venue}
          venueTypes={summary.venueTypes}
          onClose={() => setFormModalState(null)}
          onSaved={handleVenueSaved}
          onStaleNotFound={() =>
            void fetchVenuesData(queryRef.current, { refreshSummary: true })
          }
        />
      ) : null}

      {deleteTarget ? (
        <DeleteVenueModal
          key={`delete-${deleteTarget.id}`}
          venue={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleVenueDeleted}
          onStaleNotFound={() =>
            void fetchVenuesData(queryRef.current, { refreshSummary: true })
          }
        />
      ) : null}

      {mapTarget ? (
        <VenueMapPreviewModal
          key={`map-${mapTarget.id}`}
          venue={mapTarget}
          onClose={() => setMapTarget(null)}
        />
      ) : null}
    </div>
  );
}

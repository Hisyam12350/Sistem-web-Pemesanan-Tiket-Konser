"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  LayoutGrid,
  MapPin,
  Music,
  Pencil,
  QrCode,
  RefreshCw,
  Ticket,
} from "lucide-react";
import type { EventStatus } from "@/lib/dashboard";
import type { EventDetailInfo, TicketCategoryItem } from "@/lib/eventDetail";
import {
  formatEventDateWib,
  formatNumberId,
  formatSoldPercentage,
} from "@/lib/format";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { TicketCategoriesTab } from "@/components/admin/events/detail/TicketCategoriesTab";
import { TicketCategoryModal } from "@/components/admin/events/detail/TicketCategoryModal";
import { DeleteCategoryModal } from "@/components/admin/events/detail/DeleteCategoryModal";
import { SeatMapTab } from "@/components/admin/events/detail/SeatMapTab";
import { ScannerCheckInTab } from "@/components/admin/events/detail/ScannerCheckInTab";

type OperationalTab = "categories" | "seats" | "scanner";

interface EventDetailClientProps {
  event: EventDetailInfo;
  initialCategories: TicketCategoryItem[];
  partialErrors: string[];
}

function parseTabParam(raw: string | null): OperationalTab {
  if (raw === "seats" || raw === "scanner" || raw === "categories") {
    return raw;
  }
  return "categories";
}

function renderStatusBadge(status: EventStatus) {
  switch (status) {
    case "ongoing":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Ongoing
        </span>
      );
    case "upcoming":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#094cb2] border border-blue-200">
          <span className="w-1.5 h-1.5 rounded-full bg-[#3366cc]" />
          Upcoming
        </span>
      );
    case "completed":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
          <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
          Completed
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
          Cancelled
        </span>
      );
  }
}

export function EventDetailClient({
  event,
  initialCategories,
  partialErrors,
}: EventDetailClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useAdminToast();

  const initialTab = parseTabParam(searchParams.get("tab"));
  const [activeTab, setActiveTab] = useState<OperationalTab>(initialTab);
  const [visitedTabs, setVisitedTabs] = useState<{
    seats: boolean;
    scanner: boolean;
  }>({
    seats: initialTab === "seats",
    scanner: initialTab === "scanner",
  });

  const [categories, setCategories] =
    useState<TicketCategoryItem[]>(initialCategories);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [seatsRefreshToken, setSeatsRefreshToken] = useState(0);
  const [scannerRefreshToken, setScannerRefreshToken] = useState(0);
  const [failedBannerUrl, setFailedBannerUrl] = useState<string | null>(null);

  // Modals for Tab 1
  const [categoryModalState, setCategoryModalState] = useState<
    | { open: false }
    | { open: true; mode: "create" }
    | { open: true; mode: "edit"; category: TicketCategoryItem }
  >({ open: false });
  const [pendingDeleteCategory, setPendingDeleteCategory] =
    useState<TicketCategoryItem | null>(null);

  const handleSessionExpired = useCallback(() => {
    showToast(
      "Sesi login Anda telah berakhir. Mengalihkan ke halaman login...",
      "error"
    );
    router.replace("/login");
  }, [router, showToast]);

  const handleSwitchTab = useCallback((tab: OperationalTab) => {
    setActiveTab(tab);
    if (tab === "seats" || tab === "scanner") {
      setVisitedTabs((prev) => ({ ...prev, [tab]: true }));
    }
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (tab === "categories") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", tab);
      }
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  async function handleRefreshAll() {
    setIsRefreshing(true);
    try {
      const response = await fetch(
        `/api/ticket-categories?event_id=${event.id}`,
        { cache: "no-store" }
      );
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: TicketCategoryItem[];
      };

      if (response.status === 401 || payload.sessionExpired) {
        handleSessionExpired();
        return;
      }

      if (!response.ok || !payload.success || !Array.isArray(payload.data)) {
        showToast(
          payload.message || "Gagal menyinkronkan data kategori tiket dari server.",
          "error"
        );
        return;
      }

      setCategories(payload.data);

      // Only refresh the currently active lazy-loaded tab to conserve Express rate-limit quota
      if (activeTab === "seats") {
        setSeatsRefreshToken((n) => n + 1);
      } else if (activeTab === "scanner") {
        setScannerRefreshToken((n) => n + 1);
      }

      router.refresh();
      showToast(
        `Sinkronisasi data operasional Event ${event.id} berhasil diperbarui.`,
        "success"
      );
    } catch {
      showToast("Gagal menyinkronkan data terbaru dari server.", "error");
    } finally {
      setIsRefreshing(false);
    }
  }

  function handleCategorySaved(saved: TicketCategoryItem, message: string) {
    setCategories((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      const next = exists
        ? prev.map((c) => (c.id === saved.id ? saved : c))
        : [...prev, saved];
      return next.sort((a, b) => a.harga - b.harga || a.id - b.id);
    });
    setCategoryModalState({ open: false });
    showToast(message, "success");
  }

  function handleCategoryDeleted(categoryId: number, message: string) {
    setCategories((prev) => prev.filter((c) => c.id !== categoryId));
    setPendingDeleteCategory(null);
    showToast(message, "success");
  }

  const quotaSummary = useMemo(() => {
    let total = 0;
    let sold = 0;
    for (const cat of categories) {
      total += cat.kuota_total;
      sold += Math.max(0, cat.kuota_total - cat.kuota_tersedia);
    }
    const { label } = formatSoldPercentage(sold, total);
    return { total, sold, label };
  }, [categories]);

  const showBannerImage = Boolean(
    event.bannerUrl && failedBannerUrl !== event.bannerUrl
  );

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto p-6 sm:p-8 space-y-6">
      {/* Partial API Warning Banner */}
      {partialErrors.length > 0 ? (
        <div
          role="status"
          className="bg-amber-50/90 border border-amber-200 rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900"
        >
          <AlertTriangle
            className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">
              Sebagian data gagal dimuat dari server API:
            </span>{" "}
            <span className="font-mono text-[11px]">
              {partialErrors.join(", ")}
            </span>
          </div>
        </div>
      ) : null}

      {/* 1. EVENT SUMMARY HEADER CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left Info Block */}
          <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-5 min-w-0">
            {/* Compact 16:9 Thumbnail Banner */}
            <div className="relative w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-slate-900 shrink-0 border border-slate-200 shadow-xs">
              {showBannerImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={event.bannerUrl!}
                  alt={`Banner ${event.name}`}
                  onError={() => setFailedBannerUrl(event.bannerUrl)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#091e42] via-[#094cb2] to-[#3366cc] flex items-center justify-center">
                  <Music
                    className="w-8 h-8 text-white/40"
                    aria-hidden="true"
                  />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
              <span className="absolute bottom-2 left-2 text-[10px] font-mono text-white/95 bg-black/60 backdrop-blur-xs px-1.5 py-0.5 rounded font-semibold">
                ID {event.id}
              </span>
            </div>

            {/* Concert Meta & Details */}
            <div className="space-y-1.5 min-w-0">
              <Link
                href="/admin/events"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#094cb2] hover:underline mb-0.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Kembali ke Daftar Event</span>
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-heading font-bold text-slate-900 tracking-tight break-words">
                  {event.name}
                </h1>
                {renderStatusBadge(event.status)}
                {event.genreName ? (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-[#094cb2] border border-blue-200">
                    {event.genreName}
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-y-1.5 gap-x-4 text-xs text-slate-600 pt-0.5">
                <div className="flex items-center gap-1.5">
                  <MapPin
                    className="w-4 h-4 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{event.fullLocation}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Calendar
                    className="w-4 h-4 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formatEventDateWib(event.eventTime)}</span>
                </div>

                <div className="flex items-center gap-1.5 font-mono text-slate-500">
                  <Ticket
                    className="w-4 h-4 text-slate-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    Total Kuota:{" "}
                    <strong className="text-slate-800">
                      {formatNumberId(quotaSummary.total)} Tiket
                    </strong>{" "}
                    (Terjual: {formatNumberId(quotaSummary.sold)} /{" "}
                    {quotaSummary.label})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2 self-start lg:self-center shrink-0">
            <Link
              href={`/admin/events/${event.id}/edit`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs transition-colors"
            >
              <Pencil className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Edit Info Event</span>
            </Link>

            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleRefreshAll}
              title="Refresh Data Operasional"
              aria-label="Refresh Data Operasional"
              className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 bg-white border border-slate-300 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? "animate-spin text-[#094cb2]" : ""}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>

      {/* 2. 3 MAIN TABS BAR */}
      <div className="flex items-center justify-between flex-wrap gap-4 border-b border-slate-200 pb-2.5">
        <div
          role="tablist"
          aria-label="Tab operasional event"
          className="bg-slate-100 border border-slate-200/80 p-1.5 rounded-xl inline-flex flex-wrap gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "categories"}
            onClick={() => handleSwitchTab("categories")}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all duration-150 flex items-center gap-2 cursor-pointer ${
              activeTab === "categories"
                ? "font-semibold bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white shadow-xs"
                : "font-medium text-slate-600 hover:text-slate-900 hover:bg-white/70"
            }`}
          >
            <Ticket
              className={`w-4 h-4 ${
                activeTab === "categories" ? "text-white" : "text-slate-500"
              }`}
              aria-hidden="true"
            />
            <span>1. Kategori Tiket &amp; Kuota</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "seats"}
            onClick={() => handleSwitchTab("seats")}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all duration-150 flex items-center gap-2 cursor-pointer ${
              activeTab === "seats"
                ? "font-semibold bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white shadow-xs"
                : "font-medium text-slate-600 hover:text-slate-900 hover:bg-white/70"
            }`}
          >
            <LayoutGrid
              className={`w-4 h-4 ${
                activeTab === "seats" ? "text-white" : "text-slate-500"
              }`}
              aria-hidden="true"
            />
            <span>2. Denah Kursi &amp; Generate Massal</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "scanner"}
            onClick={() => handleSwitchTab("scanner")}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm transition-all duration-150 flex items-center gap-2 cursor-pointer ${
              activeTab === "scanner"
                ? "font-semibold bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white shadow-xs"
                : "font-medium text-slate-600 hover:text-slate-900 hover:bg-white/70"
            }`}
          >
            <QrCode
              className={`w-4 h-4 ${
                activeTab === "scanner" ? "text-white" : "text-slate-500"
              }`}
              aria-hidden="true"
            />
            <span>3. Petugas Scanner &amp; Rekap Check-In</span>
          </button>
        </div>

        <div className="text-xs text-slate-500 font-mono flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          Live REST API Sync Active
        </div>
      </div>

      {/* 3. TAB PANELS */}
      <div className={activeTab === "categories" ? "block" : "hidden"}>
        <TicketCategoriesTab
          eventId={event.id}
          eventName={event.name}
          categories={categories}
          onAddCategory={() =>
            setCategoryModalState({ open: true, mode: "create" })
          }
          onEditCategory={(cat) =>
            setCategoryModalState({ open: true, mode: "edit", category: cat })
          }
          onDeleteCategory={(cat) => setPendingDeleteCategory(cat)}
        />
      </div>

      {visitedTabs.seats ? (
        <div className={activeTab === "seats" ? "block" : "hidden"}>
          <SeatMapTab
            categories={categories}
            refreshToken={seatsRefreshToken}
            onGoToCategories={() => handleSwitchTab("categories")}
            onShowToast={showToast}
            onSessionExpired={handleSessionExpired}
          />
        </div>
      ) : null}

      {visitedTabs.scanner ? (
        <div className={activeTab === "scanner" ? "block" : "hidden"}>
          <ScannerCheckInTab
            eventId={event.id}
            refreshToken={scannerRefreshToken}
            onShowToast={showToast}
            onSessionExpired={handleSessionExpired}
          />
        </div>
      ) : null}

      {/* 4. MODALS (Tab 1) */}
      {categoryModalState.open ? (
        <TicketCategoryModal
          key={
            categoryModalState.mode === "edit"
              ? `edit-cat-${categoryModalState.category.id}`
              : `create-cat-${categories.length}`
          }
          mode={categoryModalState.mode}
          eventId={event.id}
          eventName={event.name}
          initialCategory={
            categoryModalState.mode === "edit"
              ? categoryModalState.category
              : null
          }
          onClose={() => setCategoryModalState({ open: false })}
          onSuccess={handleCategorySaved}
          onSessionExpired={handleSessionExpired}
        />
      ) : null}

      {pendingDeleteCategory ? (
        <DeleteCategoryModal
          key={`del-cat-${pendingDeleteCategory.id}`}
          category={pendingDeleteCategory}
          onClose={() => setPendingDeleteCategory(null)}
          onDeleted={handleCategoryDeleted}
          onSessionExpired={handleSessionExpired}
        />
      ) : null}
    </main>
  );
}

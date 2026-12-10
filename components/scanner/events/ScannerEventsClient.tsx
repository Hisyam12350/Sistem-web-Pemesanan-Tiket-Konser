"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  DoorOpen,
  History,
  Info,
  Lock,
  MapPin,
  Music,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from "lucide-react";
import type { InternalRole } from "@/lib/auth";
import type { EventStatus } from "@/lib/dashboard";
import {
  formatEventDateWib,
  formatExecutiveDateWib,
  formatNumberId,
  formatShortDateWib,
  formatSoldPercentage,
  formatTimeWib,
} from "@/lib/format";
import {
  computeCheckInWindow,
  type CheckInWindowConfig,
  type CheckInWindowState,
  type ScannerEventItem,
  type ScannerEventsPageData,
} from "@/lib/scannerTypes";
import { useScannerToast } from "@/components/scanner/ScannerToastContext";
import {
  ScannerRecapDrawer,
  type RecapDrawerTab,
} from "@/components/scanner/events/ScannerRecapDrawer";

interface ScannerEventsClientProps {
  initialData: ScannerEventsPageData;
  currentUserRole: InternalRole;
}

type WindowFilterKey = "all" | "open" | "upcoming" | "finished";

function getWindowBadgeClasses(state: CheckInWindowState): string {
  if (state === "open") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (state === "not_open_yet") {
    return "bg-blue-50 text-[#094cb2] border-blue-200";
  }
  if (state === "closed") {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (state === "cancelled") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-600 border-slate-200";
}

function getEventStatusBadge(status: EventStatus): {
  label: string;
  classes: string;
} {
  if (status === "ongoing") {
    return {
      label: "Ongoing",
      classes: "bg-emerald-500 text-white",
    };
  }
  if (status === "upcoming") {
    return {
      label: "Upcoming",
      classes: "bg-[#3366cc] text-white",
    };
  }
  if (status === "completed") {
    return {
      label: "Completed",
      classes: "bg-slate-700 text-white",
    };
  }
  return {
    label: "Cancelled",
    classes: "bg-rose-600 text-white",
  };
}

export function ScannerEventsClient({
  initialData,
  currentUserRole,
}: ScannerEventsClientProps) {
  const router = useRouter();
  const { showToast } = useScannerToast();

  const [events, setEvents] = useState<ScannerEventItem[]>(initialData.events);
  const [myScannedTotal, setMyScannedTotal] = useState<number>(
    initialData.myScannedTotal ?? 0
  );
  const [checkinWindow, setCheckinWindow] = useState<CheckInWindowConfig>(
    initialData.checkinWindow
  );
  const [partialErrors, setPartialErrors] = useState<string[]>(
    initialData.partialErrors
  );
  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(initialData.serverNowIso).getTime()
  );

  const [windowFilter, setWindowFilter] = useState<WindowFilterKey>("all");
  const [searchInput, setSearchInput] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<number | null>(
    () => initialData.events[0]?.id ?? null
  );
  const [failedBanners, setFailedBanners] = useState<Record<number, boolean>>(
    {}
  );

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [recapDrawer, setRecapDrawer] = useState<{
    open: boolean;
    tab: RecapDrawerTab;
    event: ScannerEventItem | null;
  }>({ open: false, tab: "event", event: null });

  const isMountedRef = useRef(true);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const clockOffsetMsRef = useRef<number | null>(null);
  const isAdminOverride =
    currentUserRole === "Admin" || currentUserRole === "SuperAdmin";

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      refreshAbortRef.current?.abort();
    };
  }, []);

  // Anchor client clock offset to authoritative Express server_time and tick every 30s
  // so gate tablets with skewed local clocks never miscalculate H-X / +Y check-in boundaries.
  useEffect(() => {
    const initialServerMs = new Date(initialData.serverNowIso).getTime();
    if (clockOffsetMsRef.current === null && Number.isFinite(initialServerMs)) {
      clockOffsetMsRef.current = initialServerMs - Date.now();
    }
    const interval = window.setInterval(() => {
      setNowMs(Date.now() + (clockOffsetMsRef.current ?? 0));
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [initialData.serverNowIso]);

  const handleSessionExpired = useCallback(
    (customMessage?: string) => {
      setRecapDrawer((prev) => ({ ...prev, open: false }));
      showToast(
        customMessage || "Sesi Anda telah berakhir. Silakan login kembali.",
        "error"
      );
      router.replace("/login?expired=1");
    },
    [router, showToast]
  );

  async function handleRefresh() {
    if (isRefreshing) return;
    refreshAbortRef.current?.abort();
    const controller = new AbortController();
    refreshAbortRef.current = controller;
    setIsRefreshing(true);

    try {
      const response = await fetch("/api/scanner/events", {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: ScannerEventsPageData;
      };

      if (controller.signal.aborted || !isMountedRef.current) return;

      if (response.status === 401 || payload.sessionExpired) {
        handleSessionExpired(payload.message);
        return;
      }

      if (!response.ok || !payload.success || !payload.data) {
        showToast(
          payload.message || "Gagal menyegarkan daftar event gate.",
          "error"
        );
        return;
      }

      setEvents(payload.data.events);
      if (typeof payload.data.myScannedTotal === "number") {
        setMyScannedTotal(payload.data.myScannedTotal);
      }
      if (payload.data.checkinWindow) {
        setCheckinWindow(payload.data.checkinWindow);
      }
      setPartialErrors(payload.data.partialErrors);
      setFailedBanners({});
      const parsedNow = new Date(payload.data.serverNowIso).getTime();
      if (Number.isFinite(parsedNow)) {
        clockOffsetMsRef.current = parsedNow - Date.now();
        setNowMs(parsedNow);
      }

      if (payload.data.partialErrors.length > 0) {
        showToast("Sebagian data event gate gagal disegarkan.", "error");
      } else {
        showToast("Daftar event gate berhasil disinkronkan.", "success");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (!isMountedRef.current) return;
      showToast("Tidak dapat terhubung ke server API.", "error");
    } finally {
      if (isMountedRef.current) {
        setIsRefreshing(false);
      }
    }
  }

  const enrichedEvents = useMemo(
    () =>
      events.map((ev) => ({
        ...ev,
        windowInfo: computeCheckInWindow(
          ev.eventTime,
          ev.status,
          nowMs,
          checkinWindow
        ),
      })),
    [events, nowMs, checkinWindow]
  );

  const kpiCounts = useMemo(() => {
    let open = 0;
    let upcoming = 0;
    let finished = 0;
    let totalScanned = 0;

    for (const ev of enrichedEvents) {
      if (ev.windowInfo.state === "open") {
        open += 1;
      } else if (ev.windowInfo.state === "not_open_yet") {
        upcoming += 1;
      } else {
        finished += 1;
      }
      if (typeof ev.scannedCount === "number") {
        totalScanned += ev.scannedCount;
      }
    }

    return {
      total: enrichedEvents.length,
      open,
      upcoming,
      finished,
      totalScanned,
    };
  }, [enrichedEvents]);

  const filteredEvents = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    return enrichedEvents.filter((ev) => {
      if (windowFilter === "open" && ev.windowInfo.state !== "open") {
        return false;
      }
      if (
        windowFilter === "upcoming" &&
        ev.windowInfo.state !== "not_open_yet"
      ) {
        return false;
      }
      if (
        windowFilter === "finished" &&
        ev.windowInfo.state !== "completed" &&
        ev.windowInfo.state !== "closed" &&
        ev.windowInfo.state !== "cancelled"
      ) {
        return false;
      }

      if (!q) return true;
      const idToken = `#${ev.id}`;
      return (
        ev.name.toLowerCase().includes(q) ||
        ev.venueName.toLowerCase().includes(q) ||
        (ev.venueCity && ev.venueCity.toLowerCase().includes(q)) ||
        (ev.gateLabel && ev.gateLabel.toLowerCase().includes(q)) ||
        (ev.genreName && ev.genreName.toLowerCase().includes(q)) ||
        idToken.includes(q)
      );
    });
  }, [enrichedEvents, windowFilter, searchInput]);

  // Derived active event: preserves user's selection when still visible, otherwise falls back cleanly
  const selectedEvent = useMemo(() => {
    if (filteredEvents.length === 0) return null;
    if (selectedEventId !== null) {
      const matched = filteredEvents.find((ev) => ev.id === selectedEventId);
      if (matched) return matched;
    }
    return filteredEvents[0];
  }, [filteredEvents, selectedEventId]);

  const filterPills: Array<{
    key: WindowFilterKey;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "Semua", count: kpiCounts.total },
    { key: "open", label: "Gate Dibuka", count: kpiCounts.open },
    { key: "upcoming", label: "Mendatang", count: kpiCounts.upcoming },
    { key: "finished", label: "Selesai / Tutup", count: kpiCounts.finished },
  ];

  const liveClockLabel = useMemo(
    () => formatExecutiveDateWib(new Date(nowMs)),
    [nowMs]
  );

  const hasEventsLoadError = partialErrors.some((err) =>
    err.includes("/assigned-events")
  );

  const selectedAttendance = selectedEvent
    ? formatSoldPercentage(
        selectedEvent.scannedCount ?? 0,
        selectedEvent.soldTickets
      )
    : null;

  return (
    <>
      <div className="flex flex-col w-full space-y-6 pb-8">
        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-slate-900 tracking-tight">
                Pilih Event Gate Check-In
              </h1>
              <span
                className={`px-3 py-1 rounded-full text-xs font-semibold ${
                  isAdminOverride
                    ? "bg-amber-100 text-amber-800"
                    : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {isAdminOverride
                  ? "Admin Override — Semua Event"
                  : "Penugasan Petugas Gate"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              {isAdminOverride
                ? "Pilih konser mana saja untuk memantau kehadiran gate atau membuka terminal pemindai QR."
                : "Pilih konser yang ditugaskan kepada Anda untuk membuka terminal QR Check-In pintu masuk."}
            </p>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 mt-1.5">
              <Clock className="w-3.5 h-3.5 text-[#3366cc]" aria-hidden="true" />
              <span>{liveClockLabel}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setRecapDrawer({
                  open: true,
                  tab: "mine",
                  event: selectedEvent,
                })
              }
              className="px-4 py-2.5 bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <History className="w-4 h-4 text-[#3366cc]" aria-hidden="true" />
              <span>Riwayat Scan Saya</span>
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-[#094cb2]">
                {formatNumberId(myScannedTotal)}
              </span>
            </button>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleRefresh}
              className="px-4 py-2.5 bg-[#3366cc] text-white hover:brightness-105 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? "Menyegarkan..." : "Refresh Data"}</span>
            </button>
          </div>
        </div>

        {/* Partial API Error Banner */}
        {partialErrors.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs text-rose-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Sebagian data event gate gagal dimuat dari server API
                </div>
                <div className="text-[11px] font-mono text-rose-800/90">
                  {partialErrors.join(" • ")}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        ) : null}

        {/* 4 Compact KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            aria-pressed={windowFilter === "all"}
            onClick={() => setWindowFilter("all")}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              windowFilter === "all"
                ? "border-[#3366cc] ring-2 ring-[#3366cc]/10"
                : "border-slate-200 hover:border-blue-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                {isAdminOverride ? "Total Event" : "Event Ditugaskan"}
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(kpiCounts.total)}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                {isAdminOverride ? "Katalog konser aktif" : "Penugasan gate Anda"}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            aria-pressed={windowFilter === "open"}
            onClick={() => setWindowFilter("open")}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              windowFilter === "open"
                ? "border-emerald-500 ring-2 ring-emerald-500/10"
                : "border-slate-200 hover:border-emerald-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Gate Dibuka
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(kpiCounts.open)}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">
                Siap scan (H-{checkinWindow.opensHoursBefore}j s/d +
                {checkinWindow.closesHoursAfter}j)
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <DoorOpen className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            aria-pressed={windowFilter === "upcoming"}
            onClick={() => setWindowFilter("upcoming")}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              windowFilter === "upcoming"
                ? "border-[#3366cc] ring-2 ring-[#3366cc]/10"
                : "border-slate-200 hover:border-blue-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Mendatang
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(kpiCounts.upcoming)}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                Menunggu jam buka gate
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-card flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Total Check-In
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(kpiCounts.totalScanned)}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                {formatNumberId(myScannedTotal)} dipindai oleh Anda
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <Ticket className="w-5 h-5" aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Filter Pills & Search Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase mr-1">
              Status Gate:
            </span>
            <div
              role="tablist"
              aria-label="Filter status gate check-in"
              className="flex flex-wrap items-center gap-2"
            >
              {filterPills.map((pill) => {
                const active = windowFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setWindowFilter(pill.key)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? "bg-[#3366cc] text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-white text-slate-500"
                      }`}
                    >
                      {formatNumberId(pill.count)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full lg:w-80">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={100}
              aria-label="Cari event berdasarkan nama, venue, kota, atau label gate"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama konser, venue, kota, atau gate..."
              className="w-full pl-10 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] focus:bg-white transition-colors"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                aria-label="Bersihkan pencarian event"
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Empty State: API Load Failure vs No Assigned/Catalog Events */}
        {events.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-10 sm:p-14 text-center space-y-4">
            <div
              className={`w-16 h-16 rounded-2xl mx-auto flex items-center justify-center ${
                hasEventsLoadError
                  ? "bg-rose-50 text-rose-600"
                  : "bg-blue-50 text-[#3366cc]"
              }`}
            >
              {hasEventsLoadError ? (
                <AlertTriangle className="w-8 h-8" aria-hidden="true" />
              ) : (
                <QrCode className="w-8 h-8" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                {hasEventsLoadError
                  ? "Gagal Memuat Daftar Event Gate"
                  : isAdminOverride
                    ? "Belum Ada Event Konser Terdaftar"
                    : "Belum Ada Event yang Ditugaskan"}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                {hasEventsLoadError
                  ? "Koneksi ke server API sedang bermasalah sehingga daftar event gate belum dapat ditampilkan. Silakan coba muat ulang."
                  : isAdminOverride
                    ? "Buat event konser terlebih dahulu melalui Backoffice Admin agar dapat membuka terminal Gate Check-In."
                    : "Akun Scanner Anda belum ditugaskan ke konser mana pun oleh Admin. Hubungi koordinator atau Admin penyelenggara untuk penugasan gate."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={isRefreshing}
                onClick={handleRefresh}
                className="px-4 py-2.5 rounded-xl bg-[#3366cc] text-white hover:brightness-105 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {hasEventsLoadError
                    ? "Coba Muat Ulang"
                    : "Periksa Penugasan Ulang"}
                </span>
              </button>
              {isAdminOverride && !hasEventsLoadError ? (
                <Link
                  href="/admin/events/new"
                  className="px-4 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Buat Event Baru</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Search className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-heading font-bold text-slate-800">
                Tidak ada event yang cocok dengan filter saat ini
              </h2>
              <p className="text-xs text-slate-500">
                Coba ubah filter status gate atau bersihkan kata kunci pencarian.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setWindowFilter("all");
                setSearchInput("");
              }}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          /* Master-Detail Split Workspace (5:7 on Desktop) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT: Master Event List */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Daftar Event ({formatNumberId(filteredEvents.length)})
                </h2>
                <span className="text-[11px] text-slate-400">
                  Pilih untuk melihat detail gate
                </span>
              </div>

              <div className="space-y-3 max-h-[760px] overflow-y-auto pr-1">
                {filteredEvents.map((ev) => {
                  const isSelected = selectedEvent?.id === ev.id;
                  const win = ev.windowInfo;
                  const showBanner = Boolean(ev.bannerUrl && !failedBanners[ev.id]);

                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      aria-current={isSelected ? "true" : undefined}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                        isSelected
                          ? "bg-blue-50/40 border-[#3366cc] ring-2 ring-[#3366cc]/15 shadow-sm"
                          : "bg-white border-slate-200 hover:border-blue-300 hover:shadow-xs"
                      }`}
                    >
                      {/* Thumbnail */}
                      <div className="w-16 h-16 rounded-xl overflow-hidden bg-gradient-to-br from-[#091e42] to-[#3366cc] shrink-0 flex items-center justify-center relative">
                        {showBanner && ev.bannerUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={ev.bannerUrl}
                            alt={ev.name}
                            onError={() =>
                              setFailedBanners((prev) => ({
                                ...prev,
                                [ev.id]: true,
                              }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Music
                            className="w-6 h-6 text-white/80"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      {/* Card Content */}
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-heading font-bold text-sm text-slate-900 line-clamp-1">
                            {ev.name}
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 inline-flex items-center gap-1 ${getWindowBadgeClasses(
                              win.state
                            )}`}
                          >
                            {win.state === "open" ? (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            ) : null}
                            <span>{win.badgeLabel}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                          <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                            <MapPin
                              className="w-3.5 h-3.5 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">{ev.venueName}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[10px]">
                            <Calendar
                              className="w-3 h-3 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{formatEventDateWib(ev.eventTime)}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          {ev.gateLabel ? (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 text-[10px] font-semibold">
                              Gate: {ev.gateLabel}
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono text-slate-400">
                              ID #{ev.id}
                              {ev.genreName ? ` • ${ev.genreName}` : ""}
                            </span>
                          )}

                          <span className="text-[11px] font-mono text-slate-600">
                            <strong className="text-slate-900">
                              {ev.scannedCount !== null
                                ? formatNumberId(ev.scannedCount)
                                : "—"}
                            </strong>
                            {" / "}
                            {formatNumberId(ev.soldTickets)} terjual
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* RIGHT: Sticky Detail Workspace for Selected Event */}
            {selectedEvent ? (
              <div className="lg:col-span-7 lg:sticky lg:top-20 bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
                {/* Hero Banner */}
                <div className="relative h-48 sm:h-56 w-full bg-gradient-to-br from-[#091e42] via-[#094cb2] to-[#3366cc] overflow-hidden">
                  {selectedEvent.bannerUrl &&
                  !failedBanners[selectedEvent.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedEvent.bannerUrl}
                      alt={selectedEvent.name}
                      onError={() =>
                        setFailedBanners((prev) => ({
                          ...prev,
                          [selectedEvent.id]: true,
                        }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <QrCode
                        className="w-16 h-16 text-white/25"
                        aria-hidden="true"
                      />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#091e42]/90 via-[#091e42]/30 to-transparent" />

                  {/* Top Badges */}
                  <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold shadow-xs ${
                          getEventStatusBadge(selectedEvent.status).classes
                        }`}
                      >
                        {getEventStatusBadge(selectedEvent.status).label}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-xs inline-flex items-center gap-1.5 ${getWindowBadgeClasses(
                          selectedEvent.windowInfo.state
                        )}`}
                      >
                        {selectedEvent.windowInfo.state === "open" ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        ) : null}
                        <span>{selectedEvent.windowInfo.badgeLabel}</span>
                      </span>
                    </div>

                    {selectedEvent.gateLabel ? (
                      <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-semibold shadow-xs">
                        Penugasan: {selectedEvent.gateLabel}
                      </span>
                    ) : isAdminOverride ? (
                      <span className="px-3 py-1 rounded-full bg-amber-500 text-white text-[11px] font-semibold shadow-xs inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Akses Semua Gate</span>
                      </span>
                    ) : null}
                  </div>

                  {/* Bottom Title Overlay */}
                  <div className="absolute bottom-4 left-5 right-5 text-white">
                    <div className="flex items-center gap-2 text-[11px] text-blue-200 font-mono">
                      <span>EVENT #{selectedEvent.id}</span>
                      {selectedEvent.genreName ? (
                        <>
                          <span>&bull;</span>
                          <span>{selectedEvent.genreName}</span>
                        </>
                      ) : null}
                    </div>
                    <h2 className="text-xl sm:text-2xl font-heading font-extrabold leading-tight mt-0.5 line-clamp-2">
                      {selectedEvent.name}
                    </h2>
                  </div>
                </div>

                {/* Detail Body */}
                <div className="p-6 space-y-5">
                  {/* Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          Lokasi &amp; Venue
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {selectedEvent.venueName}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 break-words">
                          {selectedEvent.fullLocation}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 flex items-start gap-3">
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                          Jadwal Konser (WIB)
                        </div>
                        <div className="text-xs font-bold text-slate-900 mt-0.5">
                          {formatEventDateWib(selectedEvent.eventTime)}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {selectedEvent.categoriesCount > 0
                            ? `${formatNumberId(selectedEvent.categoriesCount)} kategori tiket terdaftar`
                            : "Kategori tiket belum diatur"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Check-In Window Timeline Card */}
                  <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-heading font-bold text-slate-900 flex items-center gap-1.5">
                        <Clock
                          className="w-4 h-4 text-[#3366cc]"
                          aria-hidden="true"
                        />
                        <span>Jendela Waktu Check-In Gate</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        H-{checkinWindow.opensHoursBefore}j s/d +
                        {checkinWindow.closesHoursAfter}j
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-400 font-medium">
                          Gate Dibuka
                        </div>
                        <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                          {formatTimeWib(selectedEvent.windowInfo.opensAtIso)}{" "}
                          WIB
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {formatShortDateWib(selectedEvent.windowInfo.opensAtIso)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-100">
                        <div className="text-[10px] text-[#094cb2] font-medium">
                          Acara Mulai
                        </div>
                        <div className="text-xs font-mono font-bold text-[#094cb2] mt-0.5">
                          {formatTimeWib(selectedEvent.eventTime)} WIB
                        </div>
                        <div className="text-[10px] font-mono text-[#094cb2]/70 mt-0.5">
                          {formatShortDateWib(selectedEvent.eventTime)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                        <div className="text-[10px] text-slate-400 font-medium">
                          Gate Ditutup
                        </div>
                        <div className="text-xs font-mono font-bold text-slate-800 mt-0.5">
                          {formatTimeWib(selectedEvent.windowInfo.closesAtIso)}{" "}
                          WIB
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          {formatShortDateWib(selectedEvent.windowInfo.closesAtIso)}
                        </div>
                      </div>
                    </div>

                    {/* Contextual Alert per Check-In Window State */}
                    {selectedEvent.windowInfo.state === "open" ? (
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs text-emerald-800 flex items-start gap-2">
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{selectedEvent.windowInfo.helperText}</span>
                      </div>
                    ) : selectedEvent.windowInfo.state === "cancelled" ? (
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                        <Lock
                          className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{selectedEvent.windowInfo.helperText}</span>
                      </div>
                    ) : selectedEvent.windowInfo.state === "completed" ? (
                      <div className="p-3 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
                        <Lock
                          className="w-4 h-4 text-slate-500 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{selectedEvent.windowInfo.helperText}</span>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
                        <Info
                          className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{selectedEvent.windowInfo.helperText}</span>
                      </div>
                    )}
                  </div>

                  {/* Attendance Progress Card */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-700 inline-flex items-center gap-1.5">
                        <Users
                          className="w-4 h-4 text-[#3366cc]"
                          aria-hidden="true"
                        />
                        <span>Progres Check-In Penonton</span>
                      </span>
                      <span className="font-mono font-bold text-slate-900">
                        {selectedEvent.scannedCount !== null
                          ? formatNumberId(selectedEvent.scannedCount)
                          : "—"}{" "}
                        <span className="font-normal text-slate-400">
                          / {formatNumberId(selectedEvent.soldTickets)} tiket
                          terjual
                        </span>
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#094cb2] to-[#3366cc] rounded-full transition-all duration-300"
                        style={{
                          width: `${selectedAttendance?.barWidth ?? 0}%`,
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Tingkat kehadiran:{" "}
                        <strong className="text-slate-800">
                          {selectedEvent.scannedCount !== null
                            ? (selectedAttendance?.label ?? "0%")
                            : "—"}
                        </strong>
                      </span>
                      <span>
                        Kapasitas kuota:{" "}
                        <strong className="font-mono text-slate-700">
                          {formatNumberId(selectedEvent.totalQuota)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                    {selectedEvent.windowInfo.canOpenScanner ? (
                      <Link
                        href={`/scanner/events/${selectedEvent.id}`}
                        className="flex-1 px-5 py-3 rounded-xl bg-[#094cb2] hover:bg-[#3366cc] text-white font-semibold text-xs sm:text-sm shadow-sm transition-all inline-flex items-center justify-center gap-2"
                      >
                        <QrCode className="w-4 h-4" aria-hidden="true" />
                        <span>Buka Scanner Pintu Masuk</span>
                      </Link>
                    ) : (
                      <button
                        type="button"
                        disabled
                        title={
                          selectedEvent.windowInfo.state === "cancelled"
                            ? "Event dibatalkan — pemindaian dikunci"
                            : "Event sudah selesai — pemindaian dikunci"
                        }
                        className="flex-1 px-5 py-3 rounded-xl bg-slate-100 text-slate-400 border border-slate-200 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-not-allowed"
                      >
                        <Lock className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {selectedEvent.windowInfo.state === "cancelled"
                            ? "Pemindaian Dikunci (Dibatalkan)"
                            : "Pemindaian Dikunci (Selesai)"}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setRecapDrawer({
                          open: true,
                          tab: "event",
                          event: selectedEvent,
                        })
                      }
                      className="px-4 py-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs sm:text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <ClipboardList
                        className="w-4 h-4 text-[#3366cc]"
                        aria-hidden="true"
                      />
                      <span>Lihat Rekap Check-In</span>
                    </button>
                  </div>

                  {isAdminOverride ? (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Butuh menugaskan petugas Scanner lain atau melihat peta
                        kursi?
                      </span>
                      <Link
                        href={`/admin/events/${selectedEvent.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-[#094cb2] hover:underline shrink-0"
                      >
                        <span>Kelola di Backoffice</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Bottom Portal Footer */}
        <footer className="bg-white border border-slate-200/70 rounded-2xl px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>
            © 2026 Ovation Ticketing System • Portal Gate Check-In Petugas
          </div>
          <div className="font-mono text-slate-400">
            Endpoint: GET /api/scanner/assigned-events, GET
            /api/scanner/scanned-tickets
          </div>
        </footer>
      </div>

      {/* Recap & Personal Scan History Drawer */}
      {recapDrawer.open ? (
        <ScannerRecapDrawer
          key={`recap-${recapDrawer.tab}-${recapDrawer.event?.id ?? "none"}`}
          initialTab={recapDrawer.tab}
          event={recapDrawer.event}
          initialMyScannedTotal={myScannedTotal}
          onClose={() => setRecapDrawer((prev) => ({ ...prev, open: false }))}
          onSessionExpired={handleSessionExpired}
          onNotify={showToast}
        />
      ) : null}
    </>
  );
}

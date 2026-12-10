"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ClipboardList,
  Download,
  History,
  Loader2,
  RefreshCw,
  Search,
  Ticket,
  X,
} from "lucide-react";
import type {
  ScannedTicketItem,
  ScannedTicketsPagination,
} from "@/lib/eventDetail";
import {
  formatNumberId,
  formatShortDateWib,
  formatTimeWithSecondsWib,
} from "@/lib/format";
import type {
  MyScannedTicketItem,
  MyScannedTicketsPagination,
  ScannerEventItem,
} from "@/lib/scannerTypes";

export type RecapDrawerTab = "event" | "mine";

interface ScannerRecapDrawerProps {
  initialTab: RecapDrawerTab;
  event: ScannerEventItem | null;
  initialMyScannedTotal: number;
  onClose: () => void;
  onSessionExpired: (message?: string) => void;
  onNotify: (message: string, variant?: "success" | "error" | "info") => void;
}

interface EventRecapFetchState {
  key: string;
  hasLoaded: boolean;
  items: ScannedTicketItem[];
  pagination: ScannedTicketsPagination;
  error: string | null;
}

interface MyScansFetchState {
  key: string;
  hasLoaded: boolean;
  items: MyScannedTicketItem[];
  pagination: MyScannedTicketsPagination;
  error: string | null;
}

const PAGE_LIMIT = 20;

export function ScannerRecapDrawer({
  initialTab,
  event,
  initialMyScannedTotal,
  onClose,
  onSessionExpired,
  onNotify,
}: ScannerRecapDrawerProps) {
  const [activeTab, setActiveTab] = useState<RecapDrawerTab>(
    initialTab === "event" && !event ? "mine" : initialTab
  );

  // Tab 1: Event Scanned Recap state
  const [eventSearchInput, setEventSearchInput] = useState("");
  const [eventQuery, setEventQuery] = useState<{ q: string; page: number }>({
    q: "",
    page: 1,
  });
  const [eventNonce, setEventNonce] = useState(0);
  const [eventState, setEventState] = useState<EventRecapFetchState>({
    key: "",
    hasLoaded: false,
    items: [],
    pagination: { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 },
    error: null,
  });
  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const [isExportingMyCsv, setIsExportingMyCsv] = useState(false);

  // Tab 2: My Personal Scan History state
  const [mySearchInput, setMySearchInput] = useState("");
  const [myQuery, setMyQuery] = useState<{
    q: string;
    page: number;
    onlyCurrentEvent: boolean;
  }>({
    q: "",
    page: 1,
    onlyCurrentEvent: false,
  });
  const [myNonce, setMyNonce] = useState(0);
  const [myState, setMyState] = useState<MyScansFetchState>({
    key: "",
    hasLoaded: false,
    items: [],
    pagination: { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 },
    error: null,
  });

  const isMountedRef = useRef(true);
  const exportAbortRef = useRef<AbortController | null>(null);
  const myExportAbortRef = useRef<AbortController | null>(null);
  const eventId = event?.id ?? null;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      exportAbortRef.current?.abort();
      myExportAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Debounce event search query (350ms) and reset page atomically
  useEffect(() => {
    const trimmed = eventSearchInput.trim();
    const timer = window.setTimeout(() => {
      setEventQuery((prev) =>
        prev.q === trimmed ? prev : { q: trimmed, page: 1 }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [eventSearchInput]);

  // Debounce personal scan search query (350ms) and reset page atomically
  useEffect(() => {
    const trimmed = mySearchInput.trim();
    const timer = window.setTimeout(() => {
      setMyQuery((prev) =>
        prev.q === trimmed ? prev : { ...prev, q: trimmed, page: 1 }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [mySearchInput]);

  const eventFetchKey =
    activeTab === "event" && eventId !== null
      ? `${eventNonce}-${eventId}-${eventQuery.page}-${eventQuery.q}`
      : "";
  const eventLoading = Boolean(eventFetchKey) && eventState.key !== eventFetchKey;

  useEffect(() => {
    if (!eventFetchKey || eventId === null) return;
    const controller = new AbortController();
    let cancelled = false;
    const currentKey = eventFetchKey;
    const targetPage = eventQuery.page;
    const targetQ = eventQuery.q;

    async function loadEventRecap() {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(PAGE_LIMIT),
      });
      if (targetQ) {
        params.set("q", targetQ);
      }

      try {
        const response = await fetch(
          `/api/scanner/events/${eventId}/scanned?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: ScannedTicketItem[];
          pagination?: ScannedTicketsPagination;
        };

        if (cancelled) return;

        if (response.status === 401 || payload.sessionExpired) {
          onSessionExpired(payload.message);
          return;
        }

        if (!response.ok || !payload.success || !Array.isArray(payload.data)) {
          setEventState((prev) => ({
            ...prev,
            key: currentKey,
            error:
              payload.message || "Gagal memuat rekap tiket check-in event.",
          }));
          return;
        }

        setEventState({
          key: currentKey,
          hasLoaded: true,
          items: payload.data,
          pagination: payload.pagination ?? {
            page: targetPage,
            limit: PAGE_LIMIT,
            total: payload.data.length,
            totalPages: 1,
          },
          error: null,
        });
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setEventState((prev) => ({
          ...prev,
          key: currentKey,
          error: "Tidak dapat terhubung ke server API.",
        }));
      }
    }

    void loadEventRecap();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [eventFetchKey, eventId, eventQuery.page, eventQuery.q, onSessionExpired]);

  const myEventFilterId = myQuery.onlyCurrentEvent && eventId !== null ? eventId : null;
  const myFetchKey =
    activeTab === "mine"
      ? `${myNonce}-${myQuery.page}-${myEventFilterId ?? "all"}-${myQuery.q}`
      : "";
  const myLoading = Boolean(myFetchKey) && myState.key !== myFetchKey;

  useEffect(() => {
    if (!myFetchKey) return;
    const controller = new AbortController();
    let cancelled = false;
    const currentKey = myFetchKey;
    const targetPage = myQuery.page;
    const targetQ = myQuery.q;
    const targetEventFilter = myEventFilterId;

    async function loadMyScans() {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: String(PAGE_LIMIT),
      });
      if (targetEventFilter !== null) {
        params.set("event_id", String(targetEventFilter));
      }
      if (targetQ) {
        params.set("q", targetQ);
      }

      try {
        const response = await fetch(
          `/api/scanner/scanned-tickets?${params.toString()}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: MyScannedTicketItem[];
          pagination?: MyScannedTicketsPagination;
        };

        if (cancelled) return;

        if (response.status === 401 || payload.sessionExpired) {
          onSessionExpired(payload.message);
          return;
        }

        if (!response.ok || !payload.success || !Array.isArray(payload.data)) {
          setMyState((prev) => ({
            ...prev,
            key: currentKey,
            error:
              payload.message || "Gagal memuat riwayat pemindaian pribadi.",
          }));
          return;
        }

        setMyState({
          key: currentKey,
          hasLoaded: true,
          items: payload.data,
          pagination: payload.pagination ?? {
            page: targetPage,
            limit: PAGE_LIMIT,
            total: payload.data.length,
            totalPages: 1,
          },
          error: null,
        });
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setMyState((prev) => ({
          ...prev,
          key: currentKey,
          error: "Tidak dapat terhubung ke server API.",
        }));
      }
    }

    void loadMyScans();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [myFetchKey, myQuery.page, myQuery.q, myEventFilterId, onSessionExpired]);

  async function handleExportCsv() {
    if (!event || isExportingCsv) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExportingCsv(true);

    try {
      const params = new URLSearchParams({ format: "csv" });
      const activeQ = eventSearchInput.trim();
      if (activeQ) {
        params.set("q", activeQ);
      }

      const response = await fetch(
        `/api/scanner/events/${event.id}/scanned?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted || !isMountedRef.current) return;

      if (response.status === 401) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        if (controller.signal.aborted || !isMountedRef.current) return;
        onSessionExpired(errPayload.message);
        return;
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          message?: string;
          sessionExpired?: boolean;
        };
        if (controller.signal.aborted || !isMountedRef.current) return;
        if (errPayload.sessionExpired) {
          onSessionExpired(errPayload.message);
          return;
        }
        onNotify(
          errPayload.message || "Gagal mengekspor CSV rekap check-in.",
          "error"
        );
        return;
      }

      const blob = await response.blob();
      if (controller.signal.aborted || !isMountedRef.current) return;
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `rekap-checkin-event-${event.id}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      onNotify("Rekap check-in CSV berhasil diunduh.", "success");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (!isMountedRef.current) return;
      onNotify("Gagal mengunduh file CSV rekap check-in.", "error");
    } finally {
      if (isMountedRef.current) {
        setIsExportingCsv(false);
      }
    }
  }

  async function handleExportMyCsv() {
    if (isExportingMyCsv) return;
    myExportAbortRef.current?.abort();
    const controller = new AbortController();
    myExportAbortRef.current = controller;
    setIsExportingMyCsv(true);

    try {
      const params = new URLSearchParams({ format: "csv" });
      if (myEventFilterId !== null) {
        params.set("event_id", String(myEventFilterId));
      }
      const activeQ = mySearchInput.trim();
      if (activeQ) {
        params.set("q", activeQ);
      }

      const response = await fetch(
        `/api/scanner/scanned-tickets?${params.toString()}`,
        {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        }
      );

      if (controller.signal.aborted || !isMountedRef.current) return;

      if (response.status === 401) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        if (controller.signal.aborted || !isMountedRef.current) return;
        onSessionExpired(errPayload.message);
        return;
      }

      if (!response.ok) {
        const errPayload = (await response.json().catch(() => ({}))) as {
          message?: string;
          sessionExpired?: boolean;
        };
        if (controller.signal.aborted || !isMountedRef.current) return;
        if (errPayload.sessionExpired) {
          onSessionExpired(errPayload.message);
          return;
        }
        onNotify(
          errPayload.message || "Gagal mengekspor CSV riwayat pemindaian Anda.",
          "error"
        );
        return;
      }

      const blob = await response.blob();
      if (controller.signal.aborted || !isMountedRef.current) return;
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download =
        myEventFilterId !== null
          ? `riwayat-scan-saya-event-${myEventFilterId}.csv`
          : "riwayat-scan-saya.csv";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      onNotify("Riwayat pemindaian pribadi (CSV) berhasil diunduh.", "success");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (!isMountedRef.current) return;
      onNotify("Gagal mengunduh file CSV riwayat pemindaian Anda.", "error");
    } finally {
      if (isMountedRef.current) {
        setIsExportingMyCsv(false);
      }
    }
  }

  function handleRefreshActiveTab() {
    if (activeTab === "event" && event) {
      const activeQ = eventSearchInput.trim();
      if (activeQ !== eventQuery.q) {
        setEventQuery({ q: activeQ, page: 1 });
      }
      setEventNonce((n) => n + 1);
    } else if (activeTab === "mine") {
      const activeMyQ = mySearchInput.trim();
      if (activeMyQ !== myQuery.q) {
        setMyQuery((prev) => ({ ...prev, q: activeMyQ, page: 1 }));
      }
      setMyNonce((n) => n + 1);
    }
  }

  const isLoadingActive = activeTab === "event" ? eventLoading : myLoading;
  const eventItems = eventState.items;
  const eventPagination = eventState.pagination;
  const eventError = eventState.error;
  const myItems = myState.items;
  const myPagination = myState.pagination;
  const eventTabBadgeCount = eventState.hasLoaded
    ? eventPagination.total
    : (event?.scannedCount ?? null);
  const myTabBadgeCount = myState.hasLoaded
    ? myPagination.total
    : initialMyScannedTotal;
  const safeEventPage = Math.min(eventQuery.page, eventPagination.totalPages);
  const safeMyPage = Math.min(myQuery.page, myPagination.totalPages);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-recap-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-3xl h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3
              id="scanner-recap-drawer-title"
              className="text-base font-heading font-bold text-slate-900"
            >
              Rekap Check-In &amp; Riwayat Pemindaian
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {event
                ? `Event aktif: ${event.name} (#${event.id})`
                : "Pantau seluruh riwayat tiket yang telah Anda pindai"}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoadingActive}
              onClick={handleRefreshActiveTab}
              title="Segarkan data"
              className="p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoadingActive ? "animate-spin text-[#3366cc]" : ""}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup drawer rekap check-in"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="px-6 pt-3 border-b border-slate-200 bg-white flex items-center gap-2 shrink-0">
          {event ? (
            <button
              type="button"
              onClick={() => setActiveTab("event")}
              className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-2 cursor-pointer ${
                activeTab === "event"
                  ? "border-[#3366cc] text-[#094cb2]"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <ClipboardList className="w-4 h-4" aria-hidden="true" />
              <span>Rekap Gate Event</span>
              {eventTabBadgeCount !== null ? (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
                  {formatNumberId(eventTabBadgeCount)}
                </span>
              ) : null}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setActiveTab("mine")}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-2 cursor-pointer ${
              activeTab === "mine"
                ? "border-[#3366cc] text-[#094cb2]"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>Riwayat Scan Saya</span>
            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600">
              {formatNumberId(myTabBadgeCount)}
            </span>
          </button>
        </div>

        {/* Drawer Body */}
        {activeTab === "event" && event ? (
          <div className="flex-1 flex flex-col min-h-0">
            {/* Search & Export Toolbar */}
            <div className="px-6 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40 shrink-0">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  maxLength={100}
                  value={eventSearchInput}
                  onChange={(e) => setEventSearchInput(e.target.value)}
                  placeholder="Cari kode tiket, kursi, kategori, pembeli, atau petugas..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
                />
                {eventSearchInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEventSearchInput("");
                      setEventQuery((prev) =>
                        prev.q === "" ? prev : { q: "", page: 1 }
                      );
                    }}
                    aria-label="Bersihkan pencarian rekap"
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                disabled={
                  isExportingCsv ||
                  eventLoading ||
                  Boolean(eventError) ||
                  eventPagination.total === 0
                }
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExportingCsv ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#3366cc]" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-[#3366cc]" />
                )}
                <span>Export CSV</span>
              </button>
            </div>

            {/* Table Area */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {eventLoading && (eventItems.length === 0 || Boolean(eventError)) ? (
                <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#3366cc]" />
                  <span>Memuat rekap tiket check-in...</span>
                </div>
              ) : eventError ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{eventError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshActiveTab}
                    className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold shrink-0 cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : eventItems.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                    <Ticket className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">
                    Belum ada tiket tercatat check-in
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {eventQuery.q
                      ? "Tidak ditemukan tiket yang cocok dengan kata kunci pencarian."
                      : "Tiket yang dipindai di pintu masuk event ini akan langsung muncul di sini."}
                  </p>
                </div>
              ) : (
                <div
                  className={`overflow-x-auto border border-slate-200 rounded-xl transition-opacity ${
                    eventLoading ? "opacity-60" : "opacity-100"
                  }`}
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Kode Tiket</th>
                        <th className="py-3 px-4">Kategori &amp; Kursi</th>
                        <th className="py-3 px-4">Pembeli</th>
                        <th className="py-3 px-4">Petugas</th>
                        <th className="py-3 px-4 text-right">Waktu WIB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {eventItems.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {item.kode_unik}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-blue-50 text-[#094cb2] font-semibold text-[11px]">
                              {item.nama_kategori}
                            </span>
                            {item.nomor_kursi ? (
                              <span className="ml-1.5 font-mono text-[11px] text-slate-600">
                                {item.nomor_kursi}
                              </span>
                            ) : (
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                Standing
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {item.buyer_name || "—"}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {item.scanner_username || "—"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            <div>{formatTimeWithSecondsWib(item.scanned_at)}</div>
                            <div className="text-[10px] text-slate-400">
                              {formatShortDateWib(item.scanned_at)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Event Pagination Footer */}
            {eventPagination.total > 0 && !eventError ? (
              <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
                <span>
                  Halaman{" "}
                  <strong className="text-slate-800">
                    {formatNumberId(safeEventPage)}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-slate-800">
                    {formatNumberId(eventPagination.totalPages)}
                  </strong>{" "}
                  &bull; {formatNumberId(eventPagination.total)} tiket
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeEventPage <= 1 || eventLoading}
                    onClick={() =>
                      setEventQuery((prev) => ({
                        ...prev,
                        page: Math.max(1, safeEventPage - 1),
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={
                      safeEventPage >= eventPagination.totalPages ||
                      eventLoading
                    }
                    onClick={() =>
                      setEventQuery((prev) => ({
                        ...prev,
                        page: Math.min(
                          eventPagination.totalPages,
                          safeEventPage + 1
                        ),
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          /* Tab 2: My Personal Scan History */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Search & Optional Current-Event Filter Toolbar */}
            <div className="px-6 py-3.5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40 shrink-0">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  maxLength={100}
                  value={mySearchInput}
                  onChange={(e) => setMySearchInput(e.target.value)}
                  placeholder="Cari kode tiket, nama event, kursi, kategori, atau pembeli..."
                  className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
                />
                {mySearchInput ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMySearchInput("");
                      setMyQuery((prev) =>
                        prev.q === "" ? prev : { ...prev, q: "", page: 1 }
                      );
                    }}
                    aria-label="Bersihkan pencarian riwayat saya"
                    className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {event ? (
                  <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200/70 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        setMyQuery((prev) =>
                          !prev.onlyCurrentEvent
                            ? prev
                            : { ...prev, onlyCurrentEvent: false, page: 1 }
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        !myQuery.onlyCurrentEvent
                          ? "bg-white text-[#094cb2] shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Semua Event
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMyQuery((prev) =>
                          prev.onlyCurrentEvent
                            ? prev
                            : { ...prev, onlyCurrentEvent: true, page: 1 }
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
                        myQuery.onlyCurrentEvent
                          ? "bg-white text-[#094cb2] shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Event Ini Saja
                    </button>
                  </div>
                ) : null}

                <button
                  type="button"
                  title={
                    myEventFilterId !== null
                      ? "Ekspor riwayat scan pribadi Anda untuk event ini ke CSV"
                      : "Ekspor seluruh riwayat scan pribadi Anda ke CSV"
                  }
                  disabled={
                    isExportingMyCsv ||
                    myLoading ||
                    Boolean(myState.error) ||
                    myPagination.total === 0
                  }
                  onClick={handleExportMyCsv}
                  className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isExportingMyCsv ? (
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin text-[#3366cc]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Download
                      className="w-3.5 h-3.5 text-[#3366cc]"
                      aria-hidden="true"
                    />
                  )}
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4">
              {myLoading && (myItems.length === 0 || Boolean(myState.error)) ? (
                <div className="py-16 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs">
                  <Loader2 className="w-6 h-6 animate-spin text-[#3366cc]" />
                  <span>Memuat riwayat pemindaian Anda...</span>
                </div>
              ) : myState.error ? (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle
                      className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{myState.error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRefreshActiveTab}
                    className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold shrink-0 cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : myItems.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                    <History className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">
                    {myQuery.q || myQuery.onlyCurrentEvent
                      ? "Tidak ada riwayat scan yang cocok"
                      : "Belum ada riwayat pemindaian pribadi"}
                  </p>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    {myQuery.q || myQuery.onlyCurrentEvent
                      ? "Coba bersihkan kata kunci pencarian atau tampilkan seluruh event."
                      : "Seluruh tiket yang berhasil Anda pindai menggunakan akun ini akan tercatat otomatis di sini."}
                  </p>
                </div>
              ) : (
                <div
                  className={`overflow-x-auto border border-slate-200 rounded-xl transition-opacity ${
                    myLoading ? "opacity-60" : "opacity-100"
                  }`}
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        <th className="py-3 px-4">Kode Tiket</th>
                        <th className="py-3 px-4">Event Konser</th>
                        <th className="py-3 px-4">Pembeli</th>
                        <th className="py-3 px-4">Kategori &amp; Kursi</th>
                        <th className="py-3 px-4 text-right">Waktu Scan WIB</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myItems.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                            {item.kode_unik}
                          </td>
                          <td className="py-3 px-4 font-semibold text-slate-800 max-w-[180px] truncate">
                            {item.nama_event}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {item.buyer_name || "—"}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold text-[11px]">
                              {item.nama_kategori}
                            </span>
                            {item.nomor_kursi ? (
                              <span className="ml-1.5 font-mono text-[11px] text-slate-600">
                                {item.nomor_kursi}
                              </span>
                            ) : (
                              <span className="ml-1.5 text-[11px] text-slate-400">
                                Standing
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            <div>{formatTimeWithSecondsWib(item.scanned_at)}</div>
                            <div className="text-[10px] text-slate-400">
                              {formatShortDateWib(item.scanned_at)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {myPagination.total > 0 && !myState.error ? (
              <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
                <span>
                  Halaman{" "}
                  <strong className="text-slate-800">
                    {formatNumberId(safeMyPage)}
                  </strong>{" "}
                  dari{" "}
                  <strong className="text-slate-800">
                    {formatNumberId(myPagination.totalPages)}
                  </strong>{" "}
                  &bull; {formatNumberId(myPagination.total)} tiket
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safeMyPage <= 1 || myLoading}
                    onClick={() =>
                      setMyQuery((prev) => ({
                        ...prev,
                        page: Math.max(1, safeMyPage - 1),
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={safeMyPage >= myPagination.totalPages || myLoading}
                    onClick={() =>
                      setMyQuery((prev) => ({
                        ...prev,
                        page: Math.min(myPagination.totalPages, safeMyPage + 1),
                      }))
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

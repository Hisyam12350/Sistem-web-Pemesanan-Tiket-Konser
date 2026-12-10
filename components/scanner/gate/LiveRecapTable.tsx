"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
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
} from "@/lib/scannerTypes";

type LiveRecapTab = "all" | "mine";

interface LiveRecapTableProps {
  eventId: number;
  currentUsername: string;
  eventScannedTotal: number;
  myScannedTotal: number;
  allPage: number;
  minePage: number;
  onAllPageChange: (page: number) => void;
  onMinePageChange: (page: number) => void;
  onResetPages: () => void;
  refreshTrigger: number;
  onSessionExpired: (message?: string) => void;
  onNotify: (message: string, variant?: "success" | "error" | "info") => void;
  onEventTotalSynced?: (total: number) => void;
  onMyTotalSynced?: (total: number) => void;
  onSummaryRefresh?: () => void;
}

interface AllRecapState {
  key: string;
  hasLoaded: boolean;
  items: ScannedTicketItem[];
  pagination: ScannedTicketsPagination;
  error: string | null;
}

interface MineRecapState {
  key: string;
  hasLoaded: boolean;
  items: MyScannedTicketItem[];
  pagination: MyScannedTicketsPagination;
  error: string | null;
}

const PAGE_LIMIT = 20;

export function LiveRecapTable({
  eventId,
  currentUsername,
  eventScannedTotal,
  myScannedTotal,
  allPage,
  minePage,
  onAllPageChange,
  onMinePageChange,
  onResetPages,
  refreshTrigger,
  onSessionExpired,
  onNotify,
  onEventTotalSynced,
  onMyTotalSynced,
  onSummaryRefresh,
}: LiveRecapTableProps) {
  const [activeTab, setActiveTab] = useState<LiveRecapTab>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [manualNonce, setManualNonce] = useState(0);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  const [allState, setAllState] = useState<AllRecapState>({
    key: "",
    hasLoaded: false,
    items: [],
    pagination: { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 },
    error: null,
  });

  const [mineState, setMineState] = useState<MineRecapState>({
    key: "",
    hasLoaded: false,
    items: [],
    pagination: { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 },
    error: null,
  });

  const isMountedRef = useRef(true);
  const exportAbortRef = useRef<AbortController | null>(null);
  const onEventTotalSyncedRef = useRef(onEventTotalSynced);
  const onMyTotalSyncedRef = useRef(onMyTotalSynced);

  useEffect(() => {
    onEventTotalSyncedRef.current = onEventTotalSynced;
    onMyTotalSyncedRef.current = onMyTotalSynced;
  }, [onEventTotalSynced, onMyTotalSynced]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      exportAbortRef.current?.abort();
    };
  }, []);

  // Debounce search input 350ms & reset both tab pages atomically
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedQ) return;
    const timer = window.setTimeout(() => {
      setDebouncedQ(trimmed);
      onResetPages();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput, debouncedQ, onResetPages]);

  // Tab 1: Semua Rekap Event
  const allFetchKey =
    activeTab === "all"
      ? `${refreshTrigger}-${manualNonce}-${eventId}-${allPage}-${debouncedQ}`
      : "";
  const allLoading = Boolean(allFetchKey) && allState.key !== allFetchKey;

  useEffect(() => {
    if (!allFetchKey) return;
    const controller = new AbortController();
    let cancelled = false;
    const currentKey = allFetchKey;
    const targetPage = allPage;
    const targetQ = debouncedQ;

    async function loadAllScanned() {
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
          setAllState((prev) => ({
            ...prev,
            key: currentKey,
            error:
              payload.message || "Gagal memuat rekap tiket check-in event.",
          }));
          return;
        }

        const nextPagination = payload.pagination ?? {
          page: targetPage,
          limit: PAGE_LIMIT,
          total: payload.data.length,
          totalPages: 1,
        };

        setAllState({
          key: currentKey,
          hasLoaded: true,
          items: payload.data,
          pagination: nextPagination,
          error: null,
        });

        if (!targetQ) {
          onEventTotalSyncedRef.current?.(nextPagination.total);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setAllState((prev) => ({
          ...prev,
          key: currentKey,
          error: "Tidak dapat terhubung ke server API.",
        }));
      }
    }

    void loadAllScanned();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [allFetchKey, eventId, allPage, debouncedQ, onSessionExpired]);

  // Tab 2: Dipindai Saya (for this event)
  const mineFetchKey =
    activeTab === "mine"
      ? `${refreshTrigger}-${manualNonce}-${eventId}-${minePage}-${debouncedQ}`
      : "";
  const mineLoading = Boolean(mineFetchKey) && mineState.key !== mineFetchKey;

  useEffect(() => {
    if (!mineFetchKey) return;
    const controller = new AbortController();
    let cancelled = false;
    const currentKey = mineFetchKey;
    const targetPage = minePage;
    const targetQ = debouncedQ;

    async function loadMineScanned() {
      const params = new URLSearchParams({
        event_id: String(eventId),
        page: String(targetPage),
        limit: String(PAGE_LIMIT),
      });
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
          setMineState((prev) => ({
            ...prev,
            key: currentKey,
            error:
              payload.message || "Gagal memuat riwayat tiket yang Anda pindai.",
          }));
          return;
        }

        const nextPagination = payload.pagination ?? {
          page: targetPage,
          limit: PAGE_LIMIT,
          total: payload.data.length,
          totalPages: 1,
        };

        setMineState({
          key: currentKey,
          hasLoaded: true,
          items: payload.data,
          pagination: nextPagination,
          error: null,
        });

        if (!targetQ) {
          onMyTotalSyncedRef.current?.(nextPagination.total);
        }
      } catch (err) {
        if (cancelled || (err instanceof Error && err.name === "AbortError")) {
          return;
        }
        setMineState((prev) => ({
          ...prev,
          key: currentKey,
          error: "Tidak dapat terhubung ke server API.",
        }));
      }
    }

    void loadMineScanned();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mineFetchKey, eventId, minePage, debouncedQ, onSessionExpired]);

  async function handleExportCsv() {
    if (isExportingCsv) return;
    exportAbortRef.current?.abort();
    const controller = new AbortController();
    exportAbortRef.current = controller;
    setIsExportingCsv(true);

    const exportingMine = activeTab === "mine";

    try {
      const params = new URLSearchParams({ format: "csv" });
      const activeQ = searchInput.trim();
      if (activeQ) {
        params.set("q", activeQ);
      }
      if (exportingMine) {
        params.set("event_id", String(eventId));
      }

      const endpoint = exportingMine
        ? `/api/scanner/scanned-tickets?${params.toString()}`
        : `/api/scanner/events/${eventId}/scanned?${params.toString()}`;

      const response = await fetch(endpoint, {
        method: "GET",
        cache: "no-store",
        signal: controller.signal,
      });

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
      anchor.download = exportingMine
        ? `rekap-scan-saya-event-${eventId}.csv`
        : `rekap-checkin-event-${eventId}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      onNotify(
        exportingMine
          ? "Riwayat scan pribadi Anda (CSV) berhasil diunduh."
          : "Rekap check-in seluruh event (CSV) berhasil diunduh.",
        "success"
      );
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

  function handleManualRefresh() {
    const activeQ = searchInput.trim();
    if (activeQ !== debouncedQ) {
      setDebouncedQ(activeQ);
      onResetPages();
    }
    setManualNonce((n) => n + 1);
    onSummaryRefresh?.();
  }

  const isLoading = activeTab === "all" ? allLoading : mineLoading;
  const activeError = activeTab === "all" ? allState.error : mineState.error;

  const safeAllPage = Math.min(allPage, allState.pagination.totalPages);
  const safeMinePage = Math.min(minePage, mineState.pagination.totalPages);
  const totalForExport =
    activeTab === "all"
      ? debouncedQ && allState.hasLoaded
        ? allState.pagination.total
        : eventScannedTotal
      : debouncedQ && mineState.hasLoaded
        ? mineState.pagination.total
        : myScannedTotal;

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
      {/* Header & Controls (Stitch 2dfaa0e1) */}
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-heading font-bold text-slate-900">
              Rekap Tiket Check-In
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Riwayat pemindaian QR dan validasi gate secara real-time
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isLoading}
              onClick={handleManualRefresh}
              className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#3366cc] ${
                  isLoading ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              title={
                activeTab === "mine"
                  ? "Ekspor riwayat tiket yang Anda pindai pada event ini ke CSV"
                  : "Ekspor seluruh rekap check-in event ini ke file CSV"
              }
              disabled={
                isExportingCsv ||
                isLoading ||
                Boolean(activeError) ||
                totalForExport === 0
              }
              onClick={handleExportCsv}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isExportingCsv ? (
                <Loader2
                  className="w-4 h-4 animate-spin text-[#3366cc]"
                  aria-hidden="true"
                />
              ) : (
                <Download
                  className="w-4 h-4 text-slate-500"
                  aria-hidden="true"
                />
              )}
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Tabs */}
          <div
            role="tablist"
            aria-label="Filter tab rekap check-in"
            className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "all"}
              onClick={() => setActiveTab("all")}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                activeTab === "all"
                  ? "bg-[#094cb2] text-white font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900 font-medium"
              }`}
            >
              Semua Rekap Event ({formatNumberId(eventScannedTotal)})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "mine"}
              onClick={() => setActiveTab("mine")}
              className={`px-3.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                activeTab === "mine"
                  ? "bg-[#094cb2] text-white font-semibold shadow-xs"
                  : "text-slate-600 hover:text-slate-900 font-medium"
              }`}
            >
              Dipindai Saya ({formatNumberId(myScannedTotal)})
            </button>
          </div>

          {/* Server-Side Search Input */}
          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={100}
              aria-label="Cari rekap check-in berdasarkan kode tiket, pengunjung, kategori, atau kursi"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari kode TKT, nama, kategori, atau kursi..."
              className="w-full text-xs pl-9 pr-8 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  if (debouncedQ !== "") {
                    setDebouncedQ("");
                    onResetPages();
                  }
                }}
                aria-label="Bersihkan pencarian rekap"
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Table Content */}
      {isLoading &&
      ((activeTab === "all" && allState.items.length === 0) ||
        (activeTab === "mine" && mineState.items.length === 0) ||
        Boolean(activeError)) ? (
        <div className="py-14 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs">
          <Loader2
            className="w-6 h-6 animate-spin text-[#3366cc]"
            aria-hidden="true"
          />
          <span>Memuat data rekap check-in...</span>
        </div>
      ) : activeError ? (
        <div className="p-6">
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{activeError}</span>
            </div>
            <button
              type="button"
              onClick={handleManualRefresh}
              className="px-3 py-1.5 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold shrink-0 cursor-pointer"
            >
              Coba Lagi
            </button>
          </div>
        </div>
      ) : (activeTab === "all" ? allState.items : mineState.items).length ===
        0 ? (
        <div className="py-14 px-6 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Ticket className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-slate-700">
            {debouncedQ
              ? "Tidak ditemukan tiket yang cocok"
              : activeTab === "all"
                ? "Belum ada tiket yang tercatat check-in pada event ini"
                : "Anda belum memindai tiket pada event ini"}
          </p>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            {debouncedQ
              ? "Coba gunakan kata kunci kode tiket, nomor kursi, kategori, atau nama pengunjung lain."
              : "Setiap check-in QR yang berhasil akan langsung tampil otomatis di tabel ini."}
          </p>
        </div>
      ) : (
        <div
          className={`overflow-x-auto transition-opacity ${
            isLoading ? "opacity-60" : "opacity-100"
          }`}
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="px-5 py-3.5">Kode Tiket</th>
                <th className="px-5 py-3.5">Pengunjung</th>
                <th className="px-5 py-3.5">Kategori &amp; Kursi</th>
                <th className="px-5 py-3.5">Waktu Scan</th>
                <th className="px-5 py-3.5">Petugas Gate</th>
                <th className="px-5 py-3.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {activeTab === "all"
                ? allState.items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.kode_unik}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-800">
                        {item.buyer_name || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        <span>{item.nama_kategori}</span>
                        {" • "}
                        <span className="font-mono font-semibold text-slate-800">
                          {item.nomor_kursi || "Standing"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500 whitespace-nowrap">
                        <div>{formatTimeWithSecondsWib(item.scanned_at)}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatShortDateWib(item.scanned_at)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {item.scanner_username || "—"}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
                          Berhasil
                        </span>
                      </td>
                    </tr>
                  ))
                : mineState.items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {item.kode_unik}
                      </td>
                      <td className="px-5 py-3.5 font-medium text-slate-800">
                        {item.buyer_name || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 whitespace-nowrap">
                        <span>{item.nama_kategori}</span>
                        {" • "}
                        <span className="font-mono font-semibold text-slate-800">
                          {item.nomor_kursi || "Standing"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-mono text-slate-500 whitespace-nowrap">
                        <div>{formatTimeWithSecondsWib(item.scanned_at)}</div>
                        <div className="text-[10px] text-slate-400">
                          {formatShortDateWib(item.scanned_at)}
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">
                        {currentUsername}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
                          Berhasil
                        </span>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {activeTab === "all" && allState.pagination.total > 0 && !allState.error ? (
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Halaman{" "}
            <strong className="text-slate-800">
              {formatNumberId(safeAllPage)}
            </strong>{" "}
            dari{" "}
            <strong className="text-slate-800">
              {formatNumberId(allState.pagination.totalPages)}
            </strong>{" "}
            &bull; {formatNumberId(allState.pagination.total)} tiket
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeAllPage <= 1 || allLoading}
              onClick={() => onAllPageChange(Math.max(1, safeAllPage - 1))}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={
                safeAllPage >= allState.pagination.totalPages || allLoading
              }
              onClick={() =>
                onAllPageChange(
                  Math.min(allState.pagination.totalPages, safeAllPage + 1)
                )
              }
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Berikutnya
            </button>
          </div>
        </div>
      ) : null}

      {activeTab === "mine" &&
      mineState.pagination.total > 0 &&
      !mineState.error ? (
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            Halaman{" "}
            <strong className="text-slate-800">
              {formatNumberId(safeMinePage)}
            </strong>{" "}
            dari{" "}
            <strong className="text-slate-800">
              {formatNumberId(mineState.pagination.totalPages)}
            </strong>{" "}
            &bull; {formatNumberId(mineState.pagination.total)} tiket
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safeMinePage <= 1 || mineLoading}
              onClick={() => onMinePageChange(Math.max(1, safeMinePage - 1))}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Sebelumnya
            </button>
            <button
              type="button"
              disabled={
                safeMinePage >= mineState.pagination.totalPages || mineLoading
              }
              onClick={() =>
                onMinePageChange(
                  Math.min(mineState.pagination.totalPages, safeMinePage + 1)
                )
              }
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Berikutnya
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

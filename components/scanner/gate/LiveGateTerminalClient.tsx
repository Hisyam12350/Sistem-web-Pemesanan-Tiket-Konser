"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Info,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  Ticket,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  formatNumberId,
  formatShortDateWib,
  formatSoldPercentage,
  formatTimeWib,
} from "@/lib/format";
import { playScanBeep } from "@/lib/scannerAudio";
import {
  computeCheckInWindow,
  normalizeCheckInWindowConfig,
  type CheckInRejectReason,
  type CheckInResultState,
  type CheckInTicketSnapshot,
  type CheckInWindowConfig,
  type ScannerEventItem,
  type ScannerGateCategoryItem,
} from "@/lib/scannerTypes";
import { useScannerToast } from "@/components/scanner/ScannerToastContext";
import { LiveRecapTable } from "@/components/scanner/gate/LiveRecapTable";
import {
  QrCameraViewfinder,
  type CameraSourceValue,
} from "@/components/scanner/gate/QrCameraViewfinder";
import { ScanValidationCard } from "@/components/scanner/gate/ScanValidationCard";

interface LiveGateTerminalClientProps {
  event: ScannerEventItem;
  categories: ScannerGateCategoryItem[];
  initialMyScannedTotal: number;
  checkinWindow: CheckInWindowConfig;
  serverNowIso: string;
  currentUsername: string;
}

const INITIAL_RESULT_STATE: CheckInResultState = {
  kind: "idle",
  reason: null,
  message: "",
  attemptedCode: "",
  httpStatus: null,
  timestampIso: null,
  scannedAt: null,
  scannedByName: null,
  ticketEventName: null,
  ticketEventTime: null,
  orderStatus: null,
  ticket: null,
};

const CATEGORY_BAR_COLORS = [
  "bg-emerald-500",
  "bg-[#3366cc]",
  "bg-indigo-500",
  "bg-purple-500",
  "bg-amber-500",
] as const;

export function LiveGateTerminalClient({
  event,
  categories,
  initialMyScannedTotal,
  checkinWindow,
  serverNowIso,
  currentUsername,
}: LiveGateTerminalClientProps) {
  const router = useRouter();
  const { showToast } = useScannerToast();

  const [nowMs, setNowMs] = useState<number>(() =>
    new Date(serverNowIso).getTime()
  );
  const [liveEvent, setLiveEvent] = useState<ScannerEventItem>(event);
  const [liveCheckinWindow, setLiveCheckinWindow] =
    useState<CheckInWindowConfig>(checkinWindow);
  const [liveScannedCount, setLiveScannedCount] = useState<number>(
    event.scannedCount ?? 0
  );
  const [liveMyScannedTotal, setLiveMyScannedTotal] = useState<number>(
    initialMyScannedTotal
  );
  const [liveCategories, setLiveCategories] =
    useState<ScannerGateCategoryItem[]>(categories);
  const [isSyncingSummary, setIsSyncingSummary] = useState(false);
  const [recapRefreshTrigger, setRecapRefreshTrigger] = useState(0);
  const [recapPages, setRecapPages] = useState<{
    allPage: number;
    minePage: number;
  }>({ allPage: 1, minePage: 1 });

  const [cameraSource, setCameraSource] = useState<CameraSourceValue>("auto");
  const [isCameraEnabled, setIsCameraEnabled] = useState(true);
  const [isSoundEnabled, setIsSoundEnabled] = useState(true);

  const [manualCode, setManualCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [validationResult, setValidationResult] =
    useState<CheckInResultState>(INITIAL_RESULT_STATE);

  const isMountedRef = useRef(true);
  const inFlightRef = useRef(false);
  const checkInAbortRef = useRef<AbortController | null>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);
  const summaryInFlightRef = useRef(false);
  const liveCategoriesRef = useRef<ScannerGateCategoryItem[]>(categories);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const clockOffsetMsRef = useRef<number | null>(null);
  const isSoundEnabledRef = useRef(isSoundEnabled);

  useEffect(() => {
    isSoundEnabledRef.current = isSoundEnabled;
  }, [isSoundEnabled]);

  useEffect(() => {
    liveCategoriesRef.current = liveCategories;
  }, [liveCategories]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      checkInAbortRef.current?.abort();
      summaryAbortRef.current?.abort();
    };
  }, []);

  // Anchor clock offset to Express server_time and tick every 30s
  useEffect(() => {
    const initialServerMs = new Date(serverNowIso).getTime();
    if (clockOffsetMsRef.current === null && Number.isFinite(initialServerMs)) {
      clockOffsetMsRef.current = initialServerMs - Date.now();
    }
    const interval = window.setInterval(() => {
      setNowMs(Date.now() + (clockOffsetMsRef.current ?? 0));
    }, 30_000);
    return () => window.clearInterval(interval);
  }, [serverNowIso]);

  const windowInfo = useMemo(
    () =>
      computeCheckInWindow(
        liveEvent.eventTime,
        liveEvent.status,
        nowMs,
        liveCheckinWindow
      ),
    [liveEvent.eventTime, liveEvent.status, nowMs, liveCheckinWindow]
  );

  const isTerminalLocked = !windowInfo.canOpenScanner;

  const attendanceProgress = useMemo(
    () => formatSoldPercentage(liveScannedCount, liveEvent.soldTickets),
    [liveScannedCount, liveEvent.soldTickets]
  );

  const handleResetRecapPages = useCallback(() => {
    setRecapPages((prev) =>
      prev.allPage === 1 && prev.minePage === 1
        ? prev
        : { allPage: 1, minePage: 1 }
    );
  }, []);

  const handleAllPageChange = useCallback((page: number) => {
    setRecapPages((prev) => (prev.allPage === page ? prev : { ...prev, allPage: page }));
  }, []);

  const handleMinePageChange = useCallback((page: number) => {
    setRecapPages((prev) =>
      prev.minePage === page ? prev : { ...prev, minePage: page }
    );
  }, []);

  const windowScheduleLabel = useMemo(() => {
    if (!windowInfo.opensAtIso || !windowInfo.closesAtIso) {
      return "Jadwal belum valid";
    }
    const openDate = formatShortDateWib(windowInfo.opensAtIso);
    const closeDate = formatShortDateWib(windowInfo.closesAtIso);
    const openTime = formatTimeWib(windowInfo.opensAtIso);
    const closeTime = formatTimeWib(windowInfo.closesAtIso);
    if (openDate !== closeDate) {
      return `${openDate} ${openTime} – ${closeDate} ${closeTime} WIB`;
    }
    return `${openTime}–${closeTime} WIB`;
  }, [windowInfo.opensAtIso, windowInfo.closesAtIso]);

  const handleSessionExpired = useCallback(
    (customMessage?: string) => {
      showToast(
        customMessage || "Sesi Anda telah berakhir. Silakan login kembali.",
        "error"
      );
      router.replace("/login?expired=1");
    },
    [router, showToast]
  );

  const handleRefreshGateSummary = useCallback(
    async (notifyOnResult = false) => {
      summaryAbortRef.current?.abort();
      const controller = new AbortController();
      summaryAbortRef.current = controller;
      summaryInFlightRef.current = true;
      setIsSyncingSummary(true);

      try {
        const response = await fetch(`/api/scanner/events/${event.id}/summary`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: {
            event?: ScannerEventItem;
            categories?: ScannerGateCategoryItem[];
            my_scanned_count?: number;
          };
          checkin_window?: unknown;
          server_time?: string;
        };

        if (controller.signal.aborted || !isMountedRef.current) return;

        if (response.status === 401 || payload.sessionExpired) {
          handleSessionExpired(payload.message);
          return;
        }

        if (!response.ok || !payload.success || !payload.data) {
          if (notifyOnResult) {
            showToast(
              payload.message || "Gagal menyegarkan ringkasan check-in.",
              "error"
            );
          }
          return;
        }

        if (Array.isArray(payload.data.categories)) {
          setLiveCategories(payload.data.categories);
        }
        if (payload.data.event) {
          setLiveEvent(payload.data.event);
          if (typeof payload.data.event.scannedCount === "number") {
            setLiveScannedCount(payload.data.event.scannedCount);
          }
        }
        if (typeof payload.data.my_scanned_count === "number") {
          setLiveMyScannedTotal(payload.data.my_scanned_count);
        }
        if (payload.checkin_window) {
          setLiveCheckinWindow(
            normalizeCheckInWindowConfig(payload.checkin_window)
          );
        }
        if (payload.server_time) {
          const parsedServerMs = new Date(payload.server_time).getTime();
          if (Number.isFinite(parsedServerMs)) {
            clockOffsetMsRef.current = parsedServerMs - Date.now();
            setNowMs(parsedServerMs);
          }
        }

        if (notifyOnResult) {
          showToast("Ringkasan check-in per kategori diperbarui.", "success");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (notifyOnResult && isMountedRef.current) {
          showToast(
            "Tidak dapat terhubung ke server API saat menyegarkan ringkasan.",
            "error"
          );
        }
      } finally {
        if (summaryAbortRef.current === controller) {
          summaryInFlightRef.current = false;
          if (isMountedRef.current) {
            setIsSyncingSummary(false);
          }
        }
      }
    },
    [event.id, handleSessionExpired, showToast]
  );

  const handleSilentSummaryRefresh = useCallback(() => {
    void handleRefreshGateSummary(false);
  }, [handleRefreshGateSummary]);

  const handleEventTotalSynced = useCallback(
    (serverTotal: number) => {
      setLiveScannedCount(serverTotal);
      const localCategoryScannedSum = liveCategoriesRef.current.reduce(
        (sum, cat) => sum + cat.scanned_count,
        0
      );
      if (
        serverTotal !== localCategoryScannedSum &&
        !summaryInFlightRef.current
      ) {
        void handleRefreshGateSummary(false);
      }
    },
    [handleRefreshGateSummary]
  );

  const submitCheckIn = useCallback(
    async (rawCode: string, fromManualForm: boolean) => {
      const cleaned = rawCode.trim();
      if (!cleaned) {
        if (fromManualForm) {
          showToast("Masukkan kode tiket terlebih dahulu.", "error");
          manualInputRef.current?.focus();
        }
        return;
      }

      if (cleaned.length > 100) {
        if (isSoundEnabledRef.current) playScanBeep("error");
        setValidationResult({
          kind: "rejected",
          reason: null,
          message: "Kode tiket melebihi batas maksimal 100 karakter.",
          attemptedCode: cleaned.slice(0, 100),
          httpStatus: 400,
          timestampIso: new Date(
            Date.now() + (clockOffsetMsRef.current ?? 0)
          ).toISOString(),
          scannedAt: null,
          scannedByName: null,
          ticketEventName: null,
          ticketEventTime: null,
          orderStatus: null,
          ticket: null,
        });
        showToast("Kode tiket maksimal 100 karakter.", "error");
        if (fromManualForm) {
          manualInputRef.current?.focus();
        }
        return;
      }

      if (isTerminalLocked || inFlightRef.current) return;

      inFlightRef.current = true;
      setIsSubmitting(true);
      checkInAbortRef.current?.abort();
      const controller = new AbortController();
      checkInAbortRef.current = controller;
      let didExpire = false;

      try {
        const response = await fetch("/api/scanner/check-in", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kode_unik: cleaned,
            event_id: event.id,
          }),
          cache: "no-store",
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          reason?: CheckInRejectReason | null;
          message?: string;
          ticket_event_name?: string | null;
          ticket_event_time?: string | null;
          order_status?: string | null;
          scanned_at?: string | null;
          scanned_by_name?: string | null;
          ticket?: CheckInTicketSnapshot | null;
        };

        if (controller.signal.aborted || !isMountedRef.current) return;

        if (response.status === 401 || payload.sessionExpired) {
          didExpire = true;
          handleSessionExpired(payload.message);
          return;
        }

        const attemptIso = new Date(
          Date.now() + (clockOffsetMsRef.current ?? 0)
        ).toISOString();

        if (response.ok && payload.success) {
          if (isSoundEnabledRef.current) playScanBeep("success");

          const ticketSnap = payload.ticket ?? null;
          setValidationResult({
            kind: "success",
            reason: null,
            message: payload.message || "Check-in berhasil.",
            attemptedCode: cleaned,
            httpStatus: response.status,
            timestampIso: ticketSnap?.scanned_at || attemptIso,
            scannedAt: ticketSnap?.scanned_at || attemptIso,
            scannedByName: ticketSnap?.scanned_by_name || currentUsername,
            ticketEventName: null,
            ticketEventTime: null,
            orderStatus: null,
            ticket: ticketSnap,
          });

          // Cancel any older in-flight /summary fetch so it cannot overwrite fresher optimistic state
          summaryAbortRef.current?.abort();
          summaryInFlightRef.current = false;

          setLiveScannedCount((prev) => prev + 1);
          setLiveMyScannedTotal((prev) => prev + 1);
          if (ticketSnap?.category_id) {
            const matchedCatId = ticketSnap.category_id;
            const hasMatchedCategory = liveCategoriesRef.current.some(
              (cat) => cat.id === matchedCatId
            );
            if (hasMatchedCategory) {
              setLiveCategories((prev) =>
                prev.map((cat) =>
                  cat.id === matchedCatId
                    ? {
                        ...cat,
                        scanned_count: cat.scanned_count + 1,
                        active_tickets: Math.max(0, cat.active_tickets - 1),
                      }
                    : cat
                )
              );
            } else {
              void handleRefreshGateSummary(false);
            }
          }
          setRecapPages({ allPage: 1, minePage: 1 });
          setRecapRefreshTrigger((n) => n + 1);
          showToast(
            `Check-in berhasil: ${ticketSnap?.kode_unik || cleaned}`,
            "success"
          );
        } else {
          const msg =
            payload.message || "Validasi check-in tiket ditolak oleh server.";
          const reason = payload.reason ?? null;
          const isDuplicateEntry =
            reason === "already_scanned" ||
            (response.status === 409 &&
              reason === null &&
              (Boolean(payload.scanned_at) ||
                payload.ticket?.status_tiket === "scanned" ||
                msg.toLowerCase().includes("sudah dipindai")));

          if (isSoundEnabledRef.current) {
            playScanBeep(isDuplicateEntry ? "duplicate" : "error");
          }

          setValidationResult({
            kind: isDuplicateEntry ? "duplicate" : "rejected",
            reason,
            message: msg,
            attemptedCode: cleaned,
            httpStatus: response.status,
            timestampIso: attemptIso,
            scannedAt: payload.scanned_at ?? payload.ticket?.scanned_at ?? null,
            scannedByName:
              payload.scanned_by_name ??
              payload.ticket?.scanned_by_name ??
              null,
            ticketEventName: payload.ticket_event_name ?? null,
            ticketEventTime: payload.ticket_event_time ?? null,
            orderStatus: payload.order_status ?? null,
            ticket: payload.ticket ?? null,
          });

          showToast(msg, "error");
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (!isMountedRef.current) return;
        if (isSoundEnabledRef.current) playScanBeep("error");
        const attemptIso = new Date(
          Date.now() + (clockOffsetMsRef.current ?? 0)
        ).toISOString();
        setValidationResult({
          kind: "rejected",
          reason: null,
          message: "Tidak dapat terhubung ke server API saat memvalidasi QR.",
          attemptedCode: cleaned,
          httpStatus: null,
          timestampIso: attemptIso,
          scannedAt: null,
          scannedByName: null,
          ticketEventName: null,
          ticketEventTime: null,
          orderStatus: null,
          ticket: null,
        });
        showToast("Tidak dapat terhubung ke server API.", "error");
      } finally {
        inFlightRef.current = false;
        if (isMountedRef.current) {
          setIsSubmitting(false);
          if (fromManualForm && !didExpire) {
            setManualCode("");
            window.requestAnimationFrame(() => {
              manualInputRef.current?.focus();
            });
          }
        }
      }
    },
    [
      currentUsername,
      event.id,
      handleRefreshGateSummary,
      handleSessionExpired,
      isTerminalLocked,
      showToast,
    ]
  );

  const handleCameraDetected = useCallback(
    (code: string) => {
      void submitCheckIn(code, false);
    },
    [submitCheckIn]
  );

  function handleManualSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitCheckIn(manualCode, true);
  }

  const windowPillClass =
    windowInfo.state === "open"
      ? "bg-emerald-100 text-emerald-700 border-emerald-200"
      : windowInfo.state === "not_open_yet"
        ? "bg-blue-100 text-[#094cb2] border-blue-200"
        : windowInfo.state === "closed"
          ? "bg-amber-100 text-amber-800 border-amber-200"
          : windowInfo.state === "cancelled"
            ? "bg-rose-100 text-rose-700 border-rose-200"
            : "bg-slate-100 text-slate-600 border-slate-200";

  return (
    <div className="flex flex-col w-full space-y-6 pb-8">
      {/* 1. Event Context Header Bar (Stitch 2dfaa0e1) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
          <Link
            href="/scanner/events"
            className="self-start sm:self-auto px-3.5 py-2 bg-slate-100 hover:bg-slate-200/80 text-slate-700 text-xs font-semibold rounded-xl transition-all inline-flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Ganti Event</span>
          </Link>
          <div className="h-8 w-px bg-slate-200 hidden sm:block shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg sm:text-xl font-heading font-extrabold text-slate-900 tracking-tight truncate">
                {liveEvent.name}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border inline-flex items-center gap-1.5 shrink-0 ${windowPillClass}`}
              >
                {windowInfo.state === "open" ? (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                ) : null}
                <span>
                  {windowInfo.state === "open"
                    ? "Gate Dibuka (Live)"
                    : windowInfo.badgeLabel}
                </span>
              </span>
              {liveEvent.gateLabel ? (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 shrink-0">
                  Gate: {liveEvent.gateLabel}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 mt-1">
              <span className="inline-flex items-center gap-1.5">
                <MapPin
                  className="w-3.5 h-3.5 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <span>{liveEvent.fullLocation}</span>
              </span>
              <span className="text-slate-300">&bull;</span>
              <span className="font-mono text-[11px] text-slate-600 font-medium">
                Jendela: {windowScheduleLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Live Counter Badge */}
        <div className="flex items-center gap-3 bg-blue-50/70 border border-blue-200/80 px-4 py-2.5 rounded-xl shrink-0">
          <div className="w-9 h-9 rounded-xl bg-[#094cb2] text-white flex items-center justify-center shrink-0">
            <Ticket className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              Live Counter
            </div>
            <div className="text-sm sm:text-base font-mono font-bold text-[#094cb2]">
              {formatNumberId(liveScannedCount)} /{" "}
              {formatNumberId(liveEvent.soldTickets)} Tiket (
              {attendanceProgress.label})
            </div>
          </div>
        </div>
      </div>

      {/* Contextual Window Warning / Locked Banner */}
      {isTerminalLocked ? (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5"
        >
          <Lock
            className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <strong className="font-semibold">
              Pemindaian Dikunci ({windowInfo.badgeLabel}):
            </strong>{" "}
            {windowInfo.helperText}
          </div>
        </div>
      ) : windowInfo.state !== "open" ? (
        <div
          role="status"
          className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5"
        >
          <AlertTriangle
            className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <strong className="font-semibold">
              Di Luar Jendela Check-In ({windowInfo.badgeLabel}):
            </strong>{" "}
            {windowInfo.helperText}
          </div>
        </div>
      ) : null}

      {/* 2. 2-Column Balanced Split Section (Stitch 2dfaa0e1) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (6 cols): Live QR Camera + Controls + USB/Manual Input */}
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-5">
          <QrCameraViewfinder
            source={cameraSource}
            onSourceChange={(val) => {
              setCameraSource(val);
              if (val === "usb-hid") {
                showToast("Beralih ke Mode USB Barcode/QR Scanner.", "info");
                window.requestAnimationFrame(() => {
                  manualInputRef.current?.focus();
                });
              } else {
                setIsCameraEnabled(true);
              }
            }}
            isCameraEnabled={isCameraEnabled}
            isSubmitting={isSubmitting}
            disabled={isTerminalLocked}
            disabledReason={windowInfo.helperText}
            onCodeDetected={handleCameraDetected}
          />

          {/* Camera & Audio Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-5">
              <label
                className={`inline-flex items-center gap-2.5 text-xs font-semibold ${
                  isTerminalLocked || cameraSource === "usb-hid"
                    ? "text-slate-400 cursor-not-allowed"
                    : "text-slate-700 cursor-pointer"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isCameraEnabled && cameraSource !== "usb-hid"}
                  disabled={isTerminalLocked || cameraSource === "usb-hid"}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIsCameraEnabled(next);
                    showToast(
                      next ? "Kamera diaktifkan." : "Kamera dijeda.",
                      "info"
                    );
                  }}
                  className="w-4 h-4 rounded text-[#094cb2] focus:ring-[#3366cc] cursor-pointer disabled:cursor-not-allowed"
                />
                <span>Kamera Aktif</span>
              </label>

              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSoundEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIsSoundEnabled(next);
                    showToast(
                      next ? "Suara beep aktif." : "Suara beep dimatikan.",
                      "info"
                    );
                  }}
                  className="w-4 h-4 rounded text-[#094cb2] focus:ring-[#3366cc] cursor-pointer"
                />
                <span className="inline-flex items-center gap-1">
                  {isSoundEnabled ? (
                    <Volume2
                      className="w-3.5 h-3.5 text-[#3366cc]"
                      aria-hidden="true"
                    />
                  ) : (
                    <VolumeX
                      className="w-3.5 h-3.5 text-slate-400"
                      aria-hidden="true"
                    />
                  )}
                  <span>Suara Beep</span>
                </span>
              </label>
            </div>
            <span className="text-[11px] font-mono text-slate-400">
              Limit: 60 scan/menit • Per petugas
            </span>
          </div>

          {/* Manual / USB-Scanner Fallback Input */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <label
              htmlFor="manual-ticket-input"
              className="block text-xs font-semibold text-slate-700"
            >
              Input Manual / Scanner USB
            </label>
            <form
              onSubmit={handleManualSubmit}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <input
                ref={manualInputRef}
                id="manual-ticket-input"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                disabled={isTerminalLocked}
                readOnly={isSubmitting}
                aria-busy={isSubmitting}
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Masukkan kode tiket manual, mis. TKT-1-5-ABC123"
                className="flex-1 font-mono text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50 read-only:bg-slate-50"
              />
              <button
                type="submit"
                disabled={isTerminalLocked || isSubmitting}
                className="px-5 py-2.5 bg-gradient-to-r from-[#094cb2] to-[#3366cc] hover:brightness-105 text-white font-semibold text-xs rounded-xl shadow-sm transition-all shrink-0 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="w-3.5 h-3.5 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Memvalidasi...</span>
                  </>
                ) : (
                  <span>Validasi &amp; Check-In</span>
                )}
              </button>
            </form>
            <p className="text-[11px] text-slate-400">
              Scanner USB HID otomatis mengetik kode + Enter; kolom ini akan
              kembali fokus otomatis setelah validasi selesai.
            </p>
          </div>
        </div>

        {/* Right Column (6 cols): Validation Result Card + Category & Gate Breakdown */}
        <div className="lg:col-span-6 space-y-6">
          <ScanValidationCard result={validationResult} />

          {/* Breakdown Check-In per Kategori (100% Real API /summary Data, Stitch 2dfaa0e1) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-heading font-bold text-slate-900">
                  Breakdown Check-In per Kategori
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Progres kehadiran penonton yang sudah dipindai per kategori
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-mono text-slate-500">
                  Hadir: {formatNumberId(liveScannedCount)} /{" "}
                  {formatNumberId(liveEvent.soldTickets)}
                </span>
                <button
                  type="button"
                  disabled={isSyncingSummary}
                  onClick={() => void handleRefreshGateSummary(true)}
                  title="Segarkan ringkasan check-in per kategori"
                  aria-label="Segarkan ringkasan check-in per kategori"
                  className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#3366cc] ${
                      isSyncingSummary ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>

            {liveCategories.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-500 flex items-center gap-2">
                <Info
                  className="w-4 h-4 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Belum ada kategori tiket yang terdaftar untuk event ini.</span>
              </div>
            ) : (
              <div className="space-y-3">
                {liveCategories.map((cat, idx) => {
                  const pct = formatSoldPercentage(
                    cat.scanned_count,
                    cat.sold_tickets
                  );
                  const barColor =
                    CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length];

                  return (
                    <div
                      key={cat.id}
                      className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-xl space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-semibold text-slate-800 truncate">
                            {cat.nama_kategori}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-medium text-slate-500 shrink-0">
                            {cat.tipe_kursi === "standing"
                              ? "Standing"
                              : "Numbered"}
                          </span>
                          {cat.deskripsi_gate ? (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#094cb2] text-[10px] font-semibold truncate max-w-[140px]">
                              {cat.deskripsi_gate}
                            </span>
                          ) : null}
                        </div>
                        <span className="font-mono font-semibold text-slate-700 shrink-0">
                          {formatNumberId(cat.scanned_count)} /{" "}
                          {formatNumberId(cat.sold_tickets)}{" "}
                          <span className="text-slate-400">({pct.label})</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${barColor} rounded-full transition-all duration-300`}
                          style={{ width: `${pct.barWidth}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Full-Width Bottom Section: Live Check-In Recap Table */}
      <LiveRecapTable
        eventId={event.id}
        currentUsername={currentUsername}
        eventScannedTotal={liveScannedCount}
        myScannedTotal={liveMyScannedTotal}
        allPage={recapPages.allPage}
        minePage={recapPages.minePage}
        onAllPageChange={handleAllPageChange}
        onMinePageChange={handleMinePageChange}
        onResetPages={handleResetRecapPages}
        refreshTrigger={recapRefreshTrigger}
        onSessionExpired={handleSessionExpired}
        onNotify={showToast}
        onEventTotalSynced={handleEventTotalSynced}
        onMyTotalSynced={setLiveMyScannedTotal}
        onSummaryRefresh={handleSilentSummaryRefresh}
      />

      {/* Footer */}
      <footer className="bg-white border border-slate-200/70 rounded-2xl px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
        <div>
          © 2026 Ovation Ticketing System • Live QR Gate Check-In Terminal
        </div>
        <div className="font-mono text-slate-400">
          Endpoint: POST /api/scanner/check-in • GET /api/scanner/events/
          {event.id}/summary
        </div>
      </footer>
    </div>
  );
}

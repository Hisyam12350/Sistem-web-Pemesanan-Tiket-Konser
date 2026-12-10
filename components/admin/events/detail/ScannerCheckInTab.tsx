"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  Loader2,
  QrCode,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import type {
  ScannerAssignmentItem,
  ScannerOptionItem,
  ScannedTicketItem,
  ScannedTicketsPagination,
} from "@/lib/eventDetail";
import {
  formatNumberId,
  formatShortDateWib,
  formatTimeWithSecondsWib,
  getUserInitials,
} from "@/lib/format";
import { RevokeScannerModal } from "@/components/admin/events/detail/RevokeScannerModal";

interface ScannerCheckInTabProps {
  eventId: number;
  refreshToken: number;
  onShowToast: (message: string, variant?: "success" | "error" | "info") => void;
  onSessionExpired: () => void;
}

const AVATAR_TONES = [
  "bg-blue-100 text-[#094cb2]",
  "bg-emerald-100 text-emerald-800",
  "bg-purple-100 text-purple-800",
  "bg-amber-100 text-amber-800",
] as const;

const CATEGORY_PILL_TONES = [
  "bg-purple-50 text-purple-700",
  "bg-blue-50 text-blue-700",
  "bg-emerald-50 text-emerald-700",
  "bg-amber-50 text-amber-700",
] as const;

function buildPaginationSlots(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 5) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const slots: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) slots.push("ellipsis");
  for (let p = start; p <= end; p++) {
    slots.push(p);
  }
  if (end < totalPages - 1) slots.push("ellipsis");
  slots.push(totalPages);
  return slots;
}

interface AssignmentsFetchState {
  nonce: number;
  loaded: boolean;
  scanners: ScannerAssignmentItem[];
  scannerUsers: ScannerOptionItem[];
  error: string | null;
}

interface ScannedFetchState {
  key: string;
  loaded: boolean;
  items: ScannedTicketItem[];
  pagination: ScannedTicketsPagination;
  error: string | null;
}

const PAGE_LIMIT = 20;

export function ScannerCheckInTab({
  eventId,
  refreshToken,
  onShowToast,
  onSessionExpired,
}: ScannerCheckInTabProps) {
  const [assignmentNonce, setAssignmentNonce] = useState(0);
  const [scannedNonce, setScannedNonce] = useState(0);
  const [scannedQuery, setScannedQuery] = useState<{ q: string; page: number }>({
    q: "",
    page: 1,
  });
  const [selectedScannerId, setSelectedScannerId] = useState("");
  const [gateLabelInput, setGateLabelInput] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [pendingRevoke, setPendingRevoke] =
    useState<ScannerAssignmentItem | null>(null);
  const [searchCode, setSearchCode] = useState("");
  const [exportingCsv, setExportingCsv] = useState(false);

  const page = scannedQuery.page;
  const debouncedSearch = scannedQuery.q;

  const [assignmentState, setAssignmentState] = useState<AssignmentsFetchState>(
    {
      nonce: -1,
      loaded: false,
      scanners: [],
      scannerUsers: [],
      error: null,
    }
  );

  const [scannedState, setScannedState] = useState<ScannedFetchState>({
    key: "",
    loaded: false,
    items: [],
    pagination: { page: 1, limit: PAGE_LIMIT, total: 0, totalPages: 1 },
    error: null,
  });

  // Debounce server-side search query (?q=) and reset page in one pure atomic state update
  useEffect(() => {
    const trimmed = searchCode.trim();
    const timer = window.setTimeout(() => {
      setScannedQuery((prev) =>
        prev.q === trimmed ? prev : { q: trimmed, page: 1 }
      );
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchCode]);

  const combinedAssignmentNonce = refreshToken * 100000 + assignmentNonce;
  const scannedFetchKey = `${refreshToken}-${scannedNonce}-${page}-${debouncedSearch}`;

  // Lazy-load assigned scanners & available Scanner accounts
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadAssignments(nonce: number) {
      try {
        const [assignRes, usersRes] = await Promise.all([
          fetch(`/api/scanner/events/${eventId}/assignments`, {
            signal: controller.signal,
            cache: "no-store",
          }),
          fetch("/api/users?role=Scanner", {
            signal: controller.signal,
            cache: "no-store",
          }),
        ]);

        const [assignPayload, usersPayload] = (await Promise.all([
          assignRes.json().catch(() => ({})),
          usersRes.json().catch(() => ({})),
        ])) as [
          {
            success?: boolean;
            sessionExpired?: boolean;
            message?: string;
            data?: { scanners?: ScannerAssignmentItem[] };
          },
          {
            success?: boolean;
            sessionExpired?: boolean;
            message?: string;
            data?: ScannerOptionItem[];
          },
        ];

        if (cancelled) return;

        if (
          assignRes.status === 401 ||
          assignPayload.sessionExpired ||
          usersRes.status === 401 ||
          usersPayload.sessionExpired
        ) {
          onSessionExpired();
          return;
        }

        const errors: string[] = [];
        if (!assignRes.ok || !assignPayload.success) {
          errors.push(
            assignPayload.message || "Gagal memuat penugasan scanner."
          );
        }
        if (!usersRes.ok || !usersPayload.success) {
          errors.push(
            usersPayload.message || "Gagal memuat daftar akun scanner."
          );
        }

        setAssignmentState({
          nonce,
          loaded: true,
          scanners: Array.isArray(assignPayload.data?.scanners)
            ? assignPayload.data.scanners
            : [],
          scannerUsers: Array.isArray(usersPayload.data)
            ? usersPayload.data
            : [],
          error: errors.length > 0 ? errors.join(" ") : null,
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setAssignmentState({
          nonce,
          loaded: true,
          scanners: [],
          scannerUsers: [],
          error: "Terjadi gangguan jaringan saat memuat data petugas scanner.",
        });
      }
    }

    void loadAssignments(combinedAssignmentNonce);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [eventId, combinedAssignmentNonce, onSessionExpired]);

  // Lazy-load scanned check-in log (paginated + server-side ?q=)
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    async function loadScanned(
      fetchKey: string,
      targetPage: number,
      query: string
    ) {
      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: String(PAGE_LIMIT),
        });
        if (query) {
          params.set("q", query);
        }

        const response = await fetch(
          `/api/scanner/events/${eventId}/scanned?${params.toString()}`,
          {
            signal: controller.signal,
            cache: "no-store",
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
          onSessionExpired();
          return;
        }

        if (!response.ok || !payload.success) {
          setScannedState({
            key: fetchKey,
            loaded: true,
            items: [],
            pagination: {
              page: targetPage,
              limit: PAGE_LIMIT,
              total: 0,
              totalPages: 1,
            },
            error: payload.message || "Gagal memuat rekap tiket check-in.",
          });
          return;
        }

        setScannedState({
          key: fetchKey,
          loaded: true,
          items: Array.isArray(payload.data) ? payload.data : [],
          pagination: payload.pagination ?? {
            page: targetPage,
            limit: PAGE_LIMIT,
            total: Array.isArray(payload.data) ? payload.data.length : 0,
            totalPages: 1,
          },
          error: null,
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setScannedState({
          key: fetchKey,
          loaded: true,
          items: [],
          pagination: {
            page: targetPage,
            limit: PAGE_LIMIT,
            total: 0,
            totalPages: 1,
          },
          error: "Terjadi gangguan jaringan saat memuat rekap check-in.",
        });
      }
    }

    void loadScanned(scannedFetchKey, page, debouncedSearch);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [eventId, page, debouncedSearch, scannedFetchKey, onSessionExpired]);

  const loadingAssignments =
    !assignmentState.loaded ||
    assignmentState.nonce !== combinedAssignmentNonce;
  const loadingScanned =
    !scannedState.loaded || scannedState.key !== scannedFetchKey;

  const assignedIdSet = useMemo(
    () => new Set(assignmentState.scanners.map((s) => s.scanner_id)),
    [assignmentState.scanners]
  );

  const availableScannerOptions = useMemo(
    () =>
      assignmentState.scannerUsers.filter((u) => !assignedIdSet.has(u.id)),
    [assignmentState.scannerUsers, assignedIdSet]
  );

  async function handleAssignScanner() {
    const scannerId = Number(selectedScannerId);
    if (!selectedScannerId || !Number.isInteger(scannerId) || scannerId <= 0) {
      onShowToast("Pilih akun petugas scanner terlebih dahulu.", "info");
      return;
    }

    const trimmedGate = gateLabelInput.trim();
    if (trimmedGate.length > 100) {
      onShowToast("Label gate maksimal 100 karakter.", "error");
      return;
    }

    setAssigning(true);
    try {
      const response = await fetch(
        `/api/scanner/events/${eventId}/assignments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scanner_id: scannerId,
            gate_label: trimmedGate.length > 0 ? trimmedGate : null,
          }),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!response.ok || !payload.success) {
        onShowToast(
          payload.message || "Gagal menugaskan petugas scanner.",
          "error"
        );
        return;
      }

      setSelectedScannerId("");
      setGateLabelInput("");
      setAssignmentNonce((n) => n + 1);
      onShowToast(
        payload.message || "Petugas scanner berhasil ditugaskan ke event.",
        "success"
      );
    } catch {
      onShowToast("Terjadi gangguan jaringan saat menugaskan scanner.", "error");
    } finally {
      setAssigning(false);
    }
  }

  function handleRevoked(_scannerId: number, message: string) {
    setPendingRevoke(null);
    setAssignmentNonce((n) => n + 1);
    onShowToast(message, "success");
  }

  async function handleExportCsv() {
    const activeQuery = searchCode.trim();
    if (
      activeQuery === debouncedSearch &&
      scannedState.pagination.total === 0
    ) {
      onShowToast(
        "Belum ada data tiket check-in yang dapat diekspor ke CSV.",
        "info"
      );
      return;
    }

    setExportingCsv(true);
    try {
      const params = new URLSearchParams({ format: "csv" });
      if (activeQuery) {
        params.set("q", activeQuery);
      }

      const response = await fetch(
        `/api/scanner/events/${eventId}/scanned?${params.toString()}`,
        { cache: "no-store" }
      );

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as {
          message?: string;
          sessionExpired?: boolean;
        };
        if (payload.sessionExpired) {
          onSessionExpired();
          return;
        }
        onShowToast(
          payload.message || "Gagal mengekspor data check-in ke CSV.",
          "error"
        );
        return;
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `scanned-event-${eventId}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onShowToast(
        activeQuery === debouncedSearch
          ? `Berhasil mengekspor seluruh rekap check-in (${formatNumberId(scannedState.pagination.total)} tiket) ke CSV.`
          : "Berhasil mengekspor rekap check-in ke CSV.",
        "success"
      );
    } catch {
      onShowToast("Terjadi gangguan jaringan saat mengekspor CSV.", "error");
    } finally {
      setExportingCsv(false);
    }
  }

  const { total, totalPages, limit } = scannedState.pagination;
  const safeTotalPages = Math.max(1, totalPages);
  const startRow = total === 0 ? 0 : (page - 1) * limit + 1;
  const endRow = Math.min(total, page * limit);
  const pageSlots = buildPaginationSlots(page, safeTotalPages);

  return (
    <section
      className="space-y-6"
      aria-label="Petugas Scanner dan Rekap Check-In"
    >
      {/* Top Panel: Penugasan Petugas Scanner Gate */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                Penugasan Petugas Scanner Gate
              </h2>
              <span className="font-mono text-[11px] bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded">
                GET / POST /api/scanner/events/{eventId}/assignments
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Kelola akun staf lapangan dengan peran Scanner, tetapkan posisi
              gate, dan pantau jumlah tiket yang divalidasi per petugas.
            </p>
          </div>

          {/* Quick Add Scanner Assignment */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              id="selectScannerUser"
              aria-label="Pilih Akun Petugas Scanner"
              disabled={loadingAssignments || assigning}
              value={selectedScannerId}
              onChange={(e) => setSelectedScannerId(e.target.value)}
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094cb2] min-w-[210px] disabled:bg-slate-50"
            >
              <option value="">
                {loadingAssignments
                  ? "Memuat daftar scanner..."
                  : availableScannerOptions.length === 0
                    ? "-- Semua akun Scanner sudah ditugaskan --"
                    : "-- Pilih Akun Petugas Scanner --"}
              </option>
              {availableScannerOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.username}
                  {u.email ? ` (${u.email})` : ""}
                </option>
              ))}
            </select>

            <input
              type="text"
              maxLength={100}
              disabled={
                loadingAssignments ||
                assigning ||
                availableScannerOptions.length === 0
              }
              value={gateLabelInput}
              onChange={(e) => setGateLabelInput(e.target.value)}
              placeholder="Label Gate (mis. Gate A VIP)"
              aria-label="Label Gate (opsional)"
              className="bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094cb2] w-48 disabled:bg-slate-50"
            />

            <button
              type="button"
              disabled={
                loadingAssignments ||
                assigning ||
                !selectedScannerId ||
                availableScannerOptions.length === 0
              }
              onClick={handleAssignScanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {assigning ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <UserPlus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{assigning ? "Menugaskan..." : "+ Tugaskan Scanner"}</span>
            </button>
          </div>
        </div>

        {assignmentState.error ? (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{assignmentState.error}</span>
            </div>
            <button
              type="button"
              onClick={() => setAssignmentNonce((n) => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        ) : null}

        {loadingAssignments ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#094cb2]" />
            <span>Memuat daftar petugas scanner...</span>
          </div>
        ) : assignmentState.scanners.length === 0 ? (
          <div className="py-8 px-4 text-center border border-dashed border-slate-200 rounded-xl bg-slate-50/50 space-y-1.5">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 mx-auto flex items-center justify-center">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="font-heading text-sm font-bold text-slate-800">
              Belum Ada Petugas Scanner Ditugaskan
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Pilih akun staf ber-role Scanner pada dropdown di atas, isi posisi
              gate bila diperlukan, lalu klik{" "}
              <strong>+ Tugaskan Scanner</strong>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assignmentState.scanners.map((sc, idx) => (
              <div
                key={sc.scanner_id}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                      AVATAR_TONES[idx % AVATAR_TONES.length]
                    }`}
                    aria-hidden="true"
                  >
                    {getUserInitials(sc.username)}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {sc.username}
                    </div>
                    <div
                      className="text-[11px] text-slate-500 truncate"
                      title={`${sc.gate_label || "Semua Gate"} • ${sc.email || "-"}`}
                    >
                      <span className="font-medium text-slate-700">
                        {sc.gate_label || "Semua Gate"}
                      </span>{" "}
                      • {formatNumberId(sc.scanned_count)} Tiket Discan
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPendingRevoke(sc)}
                  className="text-xs font-medium text-rose-600 hover:text-rose-800 bg-white border border-rose-200 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                >
                  Cabut Tugas
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Card: Tabel Rekap Tiket Tercatat Check-In */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                Tabel Rekap Tiket Tercatat Check-In
              </h2>
              <span className="font-mono text-[11px] bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded">
                GET /api/scanner/events/{eventId}/scanned
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Audit log validasi barcode tiket masuk gate secara real-time demi
              mencegah tiket ganda.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                maxLength={100}
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                placeholder="Cari kode, pembeli, kursi..."
                aria-label="Cari kode unik tiket, nama pembeli, atau kursi"
                className="bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094cb2] w-56"
              />
            </div>

            <button
              type="button"
              disabled={exportingCsv || loadingScanned}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              {exportingCsv ? (
                <Loader2
                  className="w-3.5 h-3.5 text-[#094cb2] animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <Download
                  className="w-3.5 h-3.5 text-slate-500"
                  aria-hidden="true"
                />
              )}
              <span>{exportingCsv ? "Mengekspor..." : "Export CSV"}</span>
            </button>
          </div>
        </div>

        {scannedState.error ? (
          <div
            role="alert"
            className="m-5 bg-rose-50 border border-rose-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{scannedState.error}</span>
            </div>
            <button
              type="button"
              onClick={() => setScannedNonce((n) => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        ) : null}

        {loadingScanned ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#094cb2]" />
            <span>Memuat riwayat check-in tiket...</span>
          </div>
        ) : scannedState.items.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <QrCode className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="font-heading text-sm font-bold text-slate-800">
              {debouncedSearch
                ? "Tiket Tidak Ditemukan"
                : "Belum Ada Tiket Tercatat Check-In"}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {debouncedSearch
                ? `Tidak ada data check-in yang cocok dengan kata kunci "${debouncedSearch}".`
                : "Saat petugas scanner memindai QR tiket pengunjung di pintu masuk, riwayat check-in akan muncul otomatis di sini."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3 px-6">Kode Unik Tiket</th>
                  <th className="py-3 px-4">Nama Pembeli</th>
                  <th className="py-3 px-4">Kategori Tiket</th>
                  <th className="py-3 px-4">Nomor Kursi</th>
                  <th className="py-3 px-4">Waktu Scan (WIB)</th>
                  <th className="py-3 px-4">Petugas Scanner</th>
                  <th className="py-3 px-6 text-center">Status Gate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 bg-white font-mono text-xs">
                {scannedState.items.map((row) => {
                  const pillTone =
                    CATEGORY_PILL_TONES[
                      (row.kategori_id ?? row.id) % CATEGORY_PILL_TONES.length
                    ];

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-3.5 px-6 font-bold text-[#094cb2] whitespace-nowrap">
                        {row.kode_unik}
                      </td>
                      <td className="py-3.5 px-4 font-sans font-medium text-slate-900 whitespace-nowrap">
                        {row.buyer_name || "-"}
                      </td>
                      <td className="py-3.5 px-4 font-sans whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${pillTone}`}
                        >
                          {row.nama_kategori}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {row.nomor_kursi ? (
                          <span className="font-bold text-slate-900">
                            {row.nomor_kursi}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-sans italic">
                            Standing
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                        <div>{formatTimeWithSecondsWib(row.scanned_at)}</div>
                        <div className="text-[10px] text-slate-400 font-sans">
                          {formatShortDateWib(row.scanned_at)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-sans text-slate-700 whitespace-nowrap">
                        {row.scanner_username ||
                          (row.scanned_by ? `User ${row.scanned_by}` : "-")}
                      </td>
                      <td className="py-3.5 px-6 text-center font-sans whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          Validated
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            Menampilkan{" "}
            <strong className="text-slate-900">
              {formatNumberId(startRow)} - {formatNumberId(endRow)}
            </strong>{" "}
            dari{" "}
            <strong className="text-slate-900">
              {formatNumberId(total)} tiket
            </strong>{" "}
            tercatat scan masuk
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1 || loadingScanned}
              onClick={() =>
                setScannedQuery((prev) => ({
                  ...prev,
                  page: Math.max(1, prev.page - 1),
                }))
              }
              className="px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-400 disabled:hover:bg-white disabled:cursor-not-allowed cursor-pointer"
            >
              Sebelumnya
            </button>

            {pageSlots.map((slot, index) =>
              slot === "ellipsis" ? (
                <span key={`e-${index}`} className="px-1 text-slate-400">
                  ...
                </span>
              ) : (
                <button
                  key={slot}
                  type="button"
                  disabled={loadingScanned}
                  onClick={() =>
                    setScannedQuery((prev) => ({ ...prev, page: slot }))
                  }
                  aria-current={slot === page ? "page" : undefined}
                  className={`px-2.5 py-1 rounded border cursor-pointer ${
                    slot === page
                      ? "border-[#094cb2] bg-[#094cb2] text-white font-bold"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {slot}
                </button>
              )
            )}

            <button
              type="button"
              disabled={page >= safeTotalPages || loadingScanned}
              onClick={() =>
                setScannedQuery((prev) => ({
                  ...prev,
                  page: Math.min(safeTotalPages, prev.page + 1),
                }))
              }
              className="px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:text-slate-400 disabled:hover:bg-white disabled:cursor-not-allowed cursor-pointer"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      </div>

      {pendingRevoke ? (
        <RevokeScannerModal
          key={`revoke-${pendingRevoke.scanner_id}`}
          eventId={eventId}
          scanner={pendingRevoke}
          onClose={() => setPendingRevoke(null)}
          onRevoked={handleRevoked}
          onSessionExpired={onSessionExpired}
        />
      ) : null}
    </section>
  );
}

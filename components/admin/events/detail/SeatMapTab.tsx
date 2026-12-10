"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckSquare,
  Info,
  LayoutGrid,
  Loader2,
  LockOpen,
  PlusCircle,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
} from "lucide-react";
import type { SeatItem, SeatStatus, TicketCategoryItem } from "@/lib/eventDetail";
import { formatNumberId, formatTimeWib } from "@/lib/format";
import { DeleteSeatsConfirmModal } from "@/components/admin/events/detail/DeleteSeatsConfirmModal";
import { GenerateSeatsModal } from "@/components/admin/events/detail/GenerateSeatsModal";
import { UnlockSeatsConfirmModal } from "@/components/admin/events/detail/UnlockSeatsConfirmModal";

interface SeatMapTabProps {
  categories: TicketCategoryItem[];
  refreshToken: number;
  onGoToCategories: () => void;
  onShowToast: (message: string, variant?: "success" | "error" | "info") => void;
  onSessionExpired: () => void;
}

type SeatStatusFilter = "all" | SeatStatus;

interface SeatsFetchState {
  categoryId: number | null;
  fetchNonce: number;
  items: SeatItem[];
  error: string | null;
  loaded: boolean;
}

export function SeatMapTab({
  categories,
  refreshToken,
  onGoToCategories,
  onShowToast,
  onSessionExpired,
}: SeatMapTabProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(
    categories[0]?.id ?? null
  );
  const [localRefreshNonce, setLocalRefreshNonce] = useState(0);
  const [statusFilter, setStatusFilter] = useState<SeatStatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSeatIds, setSelectedSeatIds] = useState<number[]>([]);
  const [selectedAvailableIds, setSelectedAvailableIds] = useState<number[]>(
    []
  );
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [showUnlockModal, setShowUnlockModal] = useState(false);
  const [showDeleteSeatsModal, setShowDeleteSeatsModal] = useState(false);

  const [seatState, setSeatState] = useState<SeatsFetchState>({
    categoryId: null,
    fetchNonce: -1,
    items: [],
    error: null,
    loaded: false,
  });

  // Always resolve to a valid category present in `categories` (handles deletions in Tab 1 seamlessly)
  const effectiveCategoryId = useMemo(() => {
    if (
      selectedCategoryId !== null &&
      categories.some((c) => c.id === selectedCategoryId)
    ) {
      return selectedCategoryId;
    }
    return categories[0]?.id ?? null;
  }, [categories, selectedCategoryId]);

  const effectiveCategory = useMemo(
    () => categories.find((c) => c.id === effectiveCategoryId) ?? null,
    [categories, effectiveCategoryId]
  );

  const combinedNonce = refreshToken * 100000 + localRefreshNonce;

  useEffect(() => {
    if (effectiveCategoryId === null) {
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    async function loadSeats(categoryId: number, nonce: number) {
      try {
        const response = await fetch(`/api/seats?kategori_id=${categoryId}`, {
          signal: controller.signal,
          cache: "no-store",
        });

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: SeatItem[];
        };

        if (cancelled) return;

        if (response.status === 401 || payload.sessionExpired) {
          onSessionExpired();
          return;
        }

        if (!response.ok || !payload.success) {
          setSeatState({
            categoryId,
            fetchNonce: nonce,
            items: [],
            error: payload.message || "Gagal memuat denah kursi.",
            loaded: true,
          });
          return;
        }

        setSeatState({
          categoryId,
          fetchNonce: nonce,
          items: Array.isArray(payload.data) ? payload.data : [],
          error: null,
          loaded: true,
        });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === "AbortError") return;
        setSeatState({
          categoryId,
          fetchNonce: nonce,
          items: [],
          error: "Terjadi gangguan jaringan saat memuat kursi.",
          loaded: true,
        });
      }
    }

    void loadSeats(effectiveCategoryId, combinedNonce);

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [effectiveCategoryId, combinedNonce, onSessionExpired]);

  const isLoading =
    effectiveCategoryId !== null &&
    (!seatState.loaded ||
      seatState.categoryId !== effectiveCategoryId ||
      seatState.fetchNonce !== combinedNonce);

  const seats = useMemo(
    () =>
      seatState.categoryId === effectiveCategoryId ? seatState.items : [],
    [seatState.categoryId, seatState.items, effectiveCategoryId]
  );

  const seatError =
    seatState.categoryId === effectiveCategoryId ? seatState.error : null;

  const statusCounts = useMemo(() => {
    let available = 0;
    let locked = 0;
    let booked = 0;
    for (const s of seats) {
      if (s.status_kursi === "available") available++;
      else if (s.status_kursi === "locked") locked++;
      else booked++;
    }
    return { total: seats.length, available, locked, booked };
  }, [seats]);

  const lockedSeats = useMemo(
    () => seats.filter((s) => s.status_kursi === "locked"),
    [seats]
  );

  const availableSeats = useMemo(
    () => seats.filter((s) => s.status_kursi === "available"),
    [seats]
  );

  const activeSelectedSeats = useMemo(() => {
    const selectedSet = new Set(selectedSeatIds);
    return lockedSeats.filter((s) => selectedSet.has(s.id));
  }, [lockedSeats, selectedSeatIds]);

  const activeSelectedIdSet = useMemo(
    () => new Set(activeSelectedSeats.map((s) => s.id)),
    [activeSelectedSeats]
  );

  const activeSelectedAvailableSeats = useMemo(() => {
    const selectedSet = new Set(selectedAvailableIds);
    return availableSeats.filter((s) => selectedSet.has(s.id));
  }, [availableSeats, selectedAvailableIds]);

  const activeSelectedAvailableIdSet = useMemo(
    () => new Set(activeSelectedAvailableSeats.map((s) => s.id)),
    [activeSelectedAvailableSeats]
  );

  const filteredSeats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return seats.filter((seat) => {
      if (statusFilter !== "all" && seat.status_kursi !== statusFilter) {
        return false;
      }
      if (q && !seat.nomor_kursi.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [seats, statusFilter, searchQuery]);

  function toggleLockedSeat(seatId: number) {
    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= 100) {
        onShowToast(
          "Maksimal 100 kursi terkunci dapat dipilih sekaligus untuk dibuka.",
          "info"
        );
        return prev;
      }
      return [...prev, seatId];
    });
  }

  function toggleAvailableSeat(seatId: number) {
    setSelectedAvailableIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= 500) {
        onShowToast(
          "Maksimal 500 kursi tersedia dapat dipilih sekaligus untuk dihapus.",
          "info"
        );
        return prev;
      }
      return [...prev, seatId];
    });
  }

  function handleSelectCategory(newId: number) {
    setSelectedCategoryId(newId);
    setSelectedSeatIds([]);
    setSelectedAvailableIds([]);
    setSearchQuery("");
    setStatusFilter("all");
  }

  function handleGenerated(targetCategoryId: number, message: string) {
    setShowGenerateModal(false);
    setSelectedSeatIds([]);
    setSelectedAvailableIds([]);
    if (targetCategoryId !== effectiveCategoryId) {
      setSelectedCategoryId(targetCategoryId);
    } else {
      setLocalRefreshNonce((n) => n + 1);
    }
    onShowToast(message, "success");
  }

  function handleDeletedSeats(result: {
    deletedCount: number;
    skippedCount: number;
  }) {
    setShowDeleteSeatsModal(false);
    setSelectedAvailableIds([]);
    setLocalRefreshNonce((n) => n + 1);

    if (result.deletedCount > 0 && result.skippedCount > 0) {
      onShowToast(
        `${formatNumberId(result.deletedCount)} kursi dihapus; ${formatNumberId(result.skippedCount)} kursi dilewati karena sedang digunakan.`,
        "info"
      );
    } else if (result.deletedCount > 0) {
      onShowToast(
        `${formatNumberId(result.deletedCount)} kursi berhasil dihapus dari denah.`,
        "success"
      );
    } else {
      onShowToast(
        `Tidak ada kursi yang dihapus (${formatNumberId(result.skippedCount)} kursi sudah dikunci atau dipesan).`,
        "info"
      );
    }
  }

  function handleUnlocked(result: {
    unlockedCount: number;
    skippedCount: number;
  }) {
    setShowUnlockModal(false);
    setSelectedSeatIds([]);
    setLocalRefreshNonce((n) => n + 1);

    if (result.unlockedCount > 0 && result.skippedCount > 0) {
      onShowToast(
        `${result.unlockedCount} kursi dibuka menjadi tersedia; ${result.skippedCount} kursi dilewati (terikat order pending).`,
        "info"
      );
    } else if (result.unlockedCount > 0) {
      onShowToast(
        `${result.unlockedCount} kursi berhasil dibuka kembali menjadi Tersedia.`,
        "success"
      );
    } else {
      onShowToast(
        `Tidak ada kursi yang dibuka (${result.skippedCount} kursi sudah terikat order pending atau tidak terkunci).`,
        "info"
      );
    }
  }

  if (categories.length === 0) {
    return (
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-xs py-14 px-6 text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
          <Ticket className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="font-heading text-base font-bold text-slate-900">
            Kategori Tiket Belum Tersedia
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Tambahkan kategori tiket terlebih dahulu di Tab 1 sebelum mengelola
            denah kursi dan generate kursi massal.
          </p>
        </div>
        <div className="pt-1">
          <button
            type="button"
            onClick={onGoToCategories}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer"
          >
            <span>Ke Tab Kategori Tiket</span>
          </button>
        </div>
        {showDeleteSeatsModal && activeSelectedAvailableSeats.length > 0 ? (
        <DeleteSeatsConfirmModal
          key={`del-seats-${activeSelectedAvailableSeats.map((s) => s.id).join("-")}`}
          selectedSeats={activeSelectedAvailableSeats}
          onClose={() => setShowDeleteSeatsModal(false)}
          onDeleted={handleDeletedSeats}
          onSessionExpired={onSessionExpired}
        />
      ) : null}
    </section>
    );
  }

  return (
    <section className="space-y-6" aria-label="Denah Kursi dan Generate Massal">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 sm:p-6 space-y-6">
        {/* Toolbar & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label
                htmlFor="selectSeatCategory"
                className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1"
              >
                Pilih Kategori Kursi
              </label>
              <select
                id="selectSeatCategory"
                value={effectiveCategoryId ?? ""}
                onChange={(e) => handleSelectCategory(Number(e.target.value))}
                className="bg-white border border-slate-300 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-[#094cb2] focus:outline-none min-w-[230px]"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.nama_kategori} (
                    {cat.tipe_kursi === "standing" ? "Standing" : "Numbered"} •{" "}
                    {formatNumberId(cat.kuota_total)} Kuota)
                  </option>
                ))}
              </select>
            </div>

            {/* Legend Indicator */}
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium pb-2">
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-emerald-500 border border-emerald-600 shadow-xs" />
                <span className="text-slate-700">Tersedia (Available)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-amber-400 border border-amber-500 shadow-xs" />
                <span className="text-slate-700">Terkunci Sesi (Locked)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-slate-300 border border-slate-400 shadow-xs" />
                <span className="text-slate-500">Terpesan / Lunas (Booked)</span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={activeSelectedSeats.length === 0}
              onClick={() => setShowUnlockModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <LockOpen className="w-4 h-4 text-amber-600" aria-hidden="true" />
              <span>
                Paksa Buka Kunci ({activeSelectedSeats.length})
              </span>
            </button>

            <button
              type="button"
              disabled={activeSelectedAvailableSeats.length === 0}
              onClick={() => setShowDeleteSeatsModal(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 shadow-xs transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Trash2 className="w-4 h-4 text-rose-600" aria-hidden="true" />
              <span>
                Hapus Kursi ({activeSelectedAvailableSeats.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowGenerateModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" aria-hidden="true" />
              <span>+ Generate Kursi Massal</span>
            </button>
          </div>
        </div>

        {/* Status Filter Pills & Search Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            {(
              [
                { key: "all", label: "Semua", count: statusCounts.total },
                {
                  key: "available",
                  label: "Tersedia",
                  count: statusCounts.available,
                },
                {
                  key: "locked",
                  label: "Terkunci",
                  count: statusCounts.locked,
                },
                {
                  key: "booked",
                  label: "Terpesan",
                  count: statusCounts.booked,
                },
              ] as const
            ).map((pill) => {
              const active = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-white text-[#094cb2] shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {pill.label}{" "}
                  <span className="font-mono text-[11px] opacity-80">
                    ({formatNumberId(pill.count)})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {lockedSeats.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSeatIds(
                      lockedSeats.slice(0, 100).map((s) => s.id)
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pilih Terkunci</span>
                </button>
              ) : null}

              {availableSeats.length > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAvailableIds(
                      availableSeats.slice(0, 500).map((s) => s.id)
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition-colors cursor-pointer"
                >
                  <CheckSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Pilih Tersedia</span>
                </button>
              ) : null}

              {activeSelectedSeats.length > 0 ||
              activeSelectedAvailableSeats.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSeatIds([]);
                    setSelectedAvailableIds([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-600 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              ) : null}
            </div>

            <div className="relative w-full sm:w-56">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nomor kursi (VIP-05)..."
                aria-label="Cari nomor kursi"
                className="w-full bg-white border border-slate-300 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#094cb2]"
              />
            </div>
          </div>
        </div>

        {/* Free Standing Category Context Notice */}
        {effectiveCategory?.tipe_kursi === "standing" ? (
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-sky-900">
            <Info
              className="w-4 h-4 text-sky-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="leading-relaxed">
              Kategori <strong>{effectiveCategory.nama_kategori}</strong>{" "}
              bertipe <strong>Free Standing</strong>. Anda tetap dapat membuat
              slot tiket/kursi bernomor bila alur pemesanan mewajibkan pemilihan
              slot, atau kelola kuota total pada Tab 1.
            </div>
          </div>
        ) : null}

        {/* Stage Visual Reference */}
        <div className="w-full bg-slate-100/90 rounded-xl p-3 text-center border border-dashed border-slate-300">
          <span className="text-xs font-mono font-bold tracking-widest text-slate-500 uppercase">
            ▲ PANGGUNG UTAMA / MAIN STAGE ▲
          </span>
        </div>

        {/* Error Banner */}
        {seatError ? (
          <div
            role="alert"
            className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-800"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{seatError}</span>
            </div>
            <button
              type="button"
              onClick={() => setLocalRefreshNonce((n) => n + 1)}
              className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 font-semibold text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        ) : null}

        {/* Loading / Empty / Visual Seat Grid */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#094cb2]" />
            <span>
              Memuat denah kursi untuk{" "}
              <strong className="text-slate-700">
                {effectiveCategory?.nama_kategori}
              </strong>
              ...
            </span>
          </div>
        ) : seats.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
            <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 text-slate-400 mx-auto flex items-center justify-center">
              <LayoutGrid className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading text-sm font-bold text-slate-900">
                Belum Ada Kursi pada Kategori Ini
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Kategori{" "}
                <strong>{effectiveCategory?.nama_kategori}</strong> belum
                memiliki nomor kursi terdaftar (kuota:{" "}
                <span className="font-mono">
                  {formatNumberId(effectiveCategory?.kuota_total ?? 0)}
                </span>
                ). Gunakan tombol Generate Kursi Massal untuk membuatnya.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => setShowGenerateModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" aria-hidden="true" />
                <span>Generate Kursi Massal</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                Klik kursi <strong>kuning (terkunci)</strong> untuk buka kunci
                paksa, atau klik kursi <strong>hijau (tersedia)</strong> untuk
                memilih kursi yang akan dihapus.
              </span>
              <span className="font-mono">
                Kategori:{" "}
                <strong className="text-slate-800">
                  {effectiveCategory?.nama_kategori}
                </strong>{" "}
                ({formatNumberId(filteredSeats.length)} /{" "}
                {formatNumberId(seats.length)} kursi)
              </span>
            </div>

            {filteredSeats.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                Tidak ada kursi yang cocok dengan filter atau pencarian{" "}
                <span className="font-mono font-semibold text-slate-700">
                  &ldquo;{searchQuery}&rdquo;
                </span>
                .
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 lg:grid-cols-8 gap-2.5 pt-1 max-h-[520px] overflow-y-auto pr-1">
                {filteredSeats.map((seat) => {
                  if (seat.status_kursi === "booked") {
                    return (
                      <div
                        key={seat.id}
                        title={`Kursi ${seat.nomor_kursi} — Terpesan / Lunas`}
                        className="p-2.5 rounded-xl bg-slate-200/90 border border-slate-300 text-center opacity-75 cursor-not-allowed select-none"
                      >
                        <div className="font-mono text-xs font-bold text-slate-700 truncate">
                          {seat.nomor_kursi}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Terpesan
                        </div>
                      </div>
                    );
                  }

                  if (seat.status_kursi === "locked") {
                    const isSelected = activeSelectedIdSet.has(seat.id);
                    const lockLabel = seat.locked_until
                      ? `Lock s/d ${formatTimeWib(seat.locked_until)}`
                      : "Terkunci";

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        onClick={() => toggleLockedSeat(seat.id)}
                        aria-pressed={isSelected}
                        title={`Klik untuk ${isSelected ? "membatalkan pilihan" : "memilih"} kursi ${seat.nomor_kursi}`}
                        className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all shadow-xs ${
                          isSelected
                            ? "ring-2 ring-rose-500 bg-rose-100 border-rose-300"
                            : "bg-amber-50 hover:bg-amber-100 border-amber-300"
                        }`}
                      >
                        <div
                          className={`font-mono text-xs font-bold truncate ${
                            isSelected ? "text-rose-900" : "text-amber-900"
                          }`}
                        >
                          {seat.nomor_kursi}
                        </div>
                        <div
                          className={`text-[10px] font-medium truncate ${
                            isSelected ? "text-rose-700" : "text-amber-700"
                          }`}
                        >
                          {lockLabel}
                        </div>
                      </button>
                    );
                  }

                  const isAvailableSelected = activeSelectedAvailableIdSet.has(
                    seat.id
                  );

                  return (
                    <button
                      key={seat.id}
                      type="button"
                      onClick={() => toggleAvailableSeat(seat.id)}
                      aria-pressed={isAvailableSelected}
                      title={`Klik untuk ${isAvailableSelected ? "membatalkan pilihan hapus" : "memilih hapus"} kursi ${seat.nomor_kursi}`}
                      className={`p-2.5 rounded-xl border text-center cursor-pointer transition-all shadow-xs ${
                        isAvailableSelected
                          ? "ring-2 ring-rose-500 bg-rose-50 border-rose-300"
                          : "bg-emerald-50 hover:bg-emerald-100 border-emerald-300"
                      }`}
                    >
                      <div
                        className={`font-mono text-xs font-bold truncate ${
                          isAvailableSelected
                            ? "text-rose-900"
                            : "text-emerald-800"
                        }`}
                      >
                        {seat.nomor_kursi}
                      </div>
                      <div
                        className={`text-[10px] font-medium ${
                          isAvailableSelected
                            ? "text-rose-700"
                            : "text-emerald-600"
                        }`}
                      >
                        {isAvailableSelected ? "Akan Dihapus" : "Tersedia"}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Seat Audit Note */}
        <div className="bg-blue-50 border border-blue-200/80 rounded-xl p-4 flex items-start gap-3 text-xs text-blue-900">
          <Info
            className="w-4 h-4 text-[#094cb2] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="leading-relaxed">
            <strong>Catatan Operasional Kursi (Lock Expiry 15 Menit):</strong>{" "}
            Sesi transaksi Midtrans yang belum diselesaikan pembeli akan
            mengunci kursi selama maksimal 15 menit. Petugas Admin dapat memilih
            kursi berstatus kuning dan menekan{" "}
            <em>&ldquo;Paksa Buka Kunci&rdquo;</em> untuk mengembalikan status
            ke{" "}
            <span className="text-emerald-700 font-semibold">
              Tersedia (available)
            </span>{" "}
            jika kursi belum terikat pada transaksi pending.
          </div>
        </div>
      </div>

      {showGenerateModal ? (
        <GenerateSeatsModal
          key={`gen-${effectiveCategoryId ?? 0}-${seats.length}`}
          categories={categories}
          defaultCategoryId={effectiveCategoryId}
          currentCategorySeatCount={isLoading ? null : seats.length}
          onClose={() => setShowGenerateModal(false)}
          onGenerated={handleGenerated}
          onSessionExpired={onSessionExpired}
        />
      ) : null}

      {showUnlockModal && activeSelectedSeats.length > 0 ? (
        <UnlockSeatsConfirmModal
          key={`unlock-${activeSelectedSeats.map((s) => s.id).join("-")}`}
          selectedSeats={activeSelectedSeats}
          onClose={(didPartialUnlock) => {
            setShowUnlockModal(false);
            if (didPartialUnlock) {
              setSelectedSeatIds([]);
              setLocalRefreshNonce((n) => n + 1);
            }
          }}
          onUnlocked={handleUnlocked}
          onSessionExpired={onSessionExpired}
        />
      ) : null}
      {showDeleteSeatsModal && activeSelectedAvailableSeats.length > 0 ? (
        <DeleteSeatsConfirmModal
          key={`del-seats-${activeSelectedAvailableSeats.map((s) => s.id).join("-")}`}
          selectedSeats={activeSelectedAvailableSeats}
          onClose={() => setShowDeleteSeatsModal(false)}
          onDeleted={handleDeletedSeats}
          onSessionExpired={onSessionExpired}
        />
      ) : null}
    </section>
  );
}

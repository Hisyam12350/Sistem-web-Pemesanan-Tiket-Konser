"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarX2,
  ChevronDown,
  Music,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Ticket,
  Trash2,
  X,
} from "lucide-react";
import type { EventStatus } from "@/lib/dashboard";
import type { EventListItem, GenreRecord } from "@/lib/events";
import { formatEventDatePartsWib } from "@/lib/format";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { DeleteEventModal } from "@/components/admin/events/DeleteEventModal";

type StatusFilterTab = "all" | "upcoming" | "ongoing" | "completed";

interface EventsClientProps {
  initialEvents: EventListItem[];
  genres: GenreRecord[];
  partialErrors: string[];
}

function getGenreBadgeClasses(genreName: string | null): string {
  if (!genreName) {
    return "bg-slate-50 text-slate-500 border-slate-200";
  }

  const key = genreName.trim().toLowerCase();
  if (key.includes("pop")) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (key.includes("rock")) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  if (key.includes("indie")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (key.includes("jazz")) {
    return "bg-purple-50 text-purple-700 border-purple-200";
  }
  if (key.includes("klasik") || key.includes("classic")) {
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  }
  if (key.includes("edm") || key.includes("elektronik")) {
    return "bg-cyan-50 text-cyan-700 border-cyan-200";
  }
  if (key.includes("hip hop") || key.includes("rap")) {
    return "bg-orange-50 text-orange-700 border-orange-200";
  }
  if (key.includes("dangdut")) {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (key.includes("r&b")) {
    return "bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function renderStatusBadge(status: EventStatus) {
  if (status === "ongoing") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        Ongoing
      </span>
    );
  }
  if (status === "upcoming") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-blue-600" />
        Upcoming
      </span>
    );
  }
  if (status === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
        Cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      Completed
    </span>
  );
}

function EventBannerThumb({
  bannerUrl,
  eventName,
}: {
  bannerUrl: string | null;
  eventName: string;
}) {
  const [hasError, setHasError] = useState(false);

  if (!bannerUrl || hasError) {
    return (
      <div
        className="w-20 h-12 rounded-lg shrink-0 bg-gradient-to-br from-slate-100 via-blue-50/70 to-slate-100 border border-slate-200/70 flex items-center justify-center text-slate-400"
        aria-hidden="true"
      >
        <Music className="w-4 h-4 text-[#094cb2]/60" />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- Arbitrary external/Supabase banner URLs with graceful onError fallback
    <img
      src={bannerUrl}
      alt={`Banner ${eventName}`}
      onError={() => setHasError(true)}
      className="w-20 h-12 rounded-lg object-cover shrink-0 bg-slate-100 border border-slate-200/60"
    />
  );
}

export function EventsClient({
  initialEvents,
  genres,
  partialErrors,
}: EventsClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [deletedIds, setDeletedIds] = useState<number[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [pendingDeleteEvent, setPendingDeleteEvent] =
    useState<EventListItem | null>(null);

  // Derive visible events from server prop minus confirmed deletions so router.refresh()
  // always syncs additions/edits without stale local state.
  const events = useMemo(
    () => initialEvents.filter((ev) => !deletedIds.includes(ev.id)),
    [initialEvents, deletedIds]
  );

  const statusCounts = useMemo(() => {
    let upcoming = 0;
    let ongoing = 0;
    let completed = 0;

    for (const ev of events) {
      if (ev.status === "upcoming") upcoming += 1;
      else if (ev.status === "ongoing") ongoing += 1;
      else if (ev.status === "completed") completed += 1;
    }

    return {
      all: events.length,
      upcoming,
      ongoing,
      completed,
    };
  }, [events]);

  const hasUngeneredEvents = useMemo(
    () => events.some((ev) => !ev.genreName),
    [events]
  );

  const genreOptions = useMemo(() => {
    const names = new Set<string>();
    for (const g of genres) {
      if (g.nama_genre) names.add(g.nama_genre);
    }
    for (const ev of events) {
      if (ev.genreName) names.add(ev.genreName);
    }
    return Array.from(names);
  }, [genres, events]);

  const filteredEvents = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return events.filter((ev) => {
      const matchesStatus =
        statusFilter === "all" || ev.status === statusFilter;
      const matchesGenre =
        genreFilter === "all"
          ? true
          : genreFilter === "__none__"
            ? !ev.genreName
            : ev.genreName === genreFilter;
      const matchesQuery =
        !query ||
        ev.name.toLowerCase().includes(query) ||
        ev.fullLocation.toLowerCase().includes(query) ||
        String(ev.id).includes(query);

      return matchesStatus && matchesGenre && matchesQuery;
    });
  }, [events, statusFilter, genreFilter, searchQuery]);

  const isFiltered =
    statusFilter !== "all" || genreFilter !== "all" || searchQuery.trim() !== "";

  function handleResetFilters() {
    setStatusFilter("all");
    setGenreFilter("all");
    setSearchQuery("");
  }

  function handleEventDeleted(deletedEvent: EventListItem) {
    setDeletedIds((prev) =>
      prev.includes(deletedEvent.id) ? prev : [...prev, deletedEvent.id]
    );
    setPendingDeleteEvent(null);
    showToast(
      `Event "${deletedEvent.name}" (ID ${deletedEvent.id}) berhasil dihapus.`,
      "success"
    );
    router.refresh();
  }

  function handleEventAlreadyMissing(missingEvent: EventListItem) {
    setDeletedIds((prev) =>
      prev.includes(missingEvent.id) ? prev : [...prev, missingEvent.id]
    );
    setPendingDeleteEvent(null);
    showToast(
      `Event "${missingEvent.name}" (ID ${missingEvent.id}) sudah tidak ada di server. Daftar disinkronkan.`,
      "info"
    );
    router.refresh();
  }

  const tabs: Array<{ key: StatusFilterTab; label: string; count: number }> = [
    { key: "all", label: "Semua", count: statusCounts.all },
    { key: "upcoming", label: "Upcoming", count: statusCounts.upcoming },
    { key: "ongoing", label: "Ongoing", count: statusCounts.ongoing },
    { key: "completed", label: "Completed", count: statusCounts.completed },
  ];

  return (
    <>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="flex flex-col w-full space-y-6">
          {/* 1. PAGE HEADER */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-[#094cb2]">
                  Manajemen Jadwal
                </span>
                <span className="text-slate-300">&bull;</span>
                <span className="font-mono text-[11px] bg-slate-200/80 text-slate-600 px-2.5 py-0.5 rounded-full">
                  GET /api/events
                </span>
              </div>
              <h1 className="font-heading text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Daftar &amp; Manajemen Event Konser
              </h1>
              <p className="text-sm text-slate-500 max-w-2xl leading-relaxed">
                Kelola jadwal konser, banner, venue, dan masuk ke pengaturan
                tiket, kursi, serta petugas scanner.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {/* Neutral Secondary CTA per Stitch Refinement 1 */}
              <Link
                href="/admin/events/new"
                className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-xs font-semibold text-xs sm:text-sm rounded-xl px-4 py-2.5 flex items-center gap-2 transition-all"
              >
                <Plus className="w-4 h-4 text-slate-600" aria-hidden="true" />
                <span>Buat Event Konser</span>
              </Link>
            </div>
          </div>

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

          {/* 2. FILTER & SEARCH BAR CARD */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Status Filter Tabs */}
            <div
              className="bg-slate-100 border border-slate-200/80 p-1.5 rounded-xl inline-flex items-center gap-1 overflow-x-auto max-w-full"
              role="tablist"
              aria-label="Filter status event konser"
            >
              {tabs.map((tab) => {
                const isActive = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(tab.key)}
                    className={`rounded-lg px-3.5 py-2 text-xs whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? "bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white font-semibold shadow-xs"
                        : "text-slate-600 hover:text-slate-900 hover:bg-white/70 font-medium"
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>

            {/* Search & Genre Filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
              <div className="relative flex-1 sm:w-72">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="eventSearchInput"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama konser, venue, kota, atau ID..."
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-10 pr-8 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] transition-all"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Hapus kata kunci pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              <div className="relative sm:w-44">
                <select
                  id="genreFilterSelect"
                  aria-label="Filter berdasarkan genre musik"
                  value={genreFilter}
                  onChange={(e) => setGenreFilter(e.target.value)}
                  className="w-full appearance-none bg-slate-50 border border-slate-200 text-slate-700 text-xs font-medium rounded-xl pl-3.5 pr-9 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] transition-all cursor-pointer"
                >
                  <option value="all">Semua Genre</option>
                  {genreOptions.map((genreName) => (
                    <option key={genreName} value={genreName}>
                      {genreName}
                    </option>
                  ))}
                  {hasUngeneredEvents ? (
                    <option value="__none__">Tanpa Genre</option>
                  ) : null}
                </select>
                <ChevronDown
                  className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>

          {/* 3. STRUCTURED DATA TABLE */}
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
            {filteredEvents.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold text-xs uppercase tracking-wider">
                      <th className="py-4 px-5">Event &amp; Banner</th>
                      <th className="py-4 px-4">Venue &amp; Lokasi</th>
                      <th className="py-4 px-4">Genre</th>
                      <th className="py-4 px-4">Tanggal &amp; Jam</th>
                      <th className="py-4 px-4">Status</th>
                      <th className="py-4 px-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs text-slate-800 bg-white">
                    {filteredEvents.map((ev) => {
                      const { date, time } = formatEventDatePartsWib(
                        ev.eventTime
                      );

                      return (
                        <tr
                          key={ev.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          {/* Event & Banner */}
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3.5 min-w-[240px]">
                              <EventBannerThumb
                                key={ev.bannerUrl ?? "no-banner"}
                                bannerUrl={ev.bannerUrl}
                                eventName={ev.name}
                              />
                              <div className="min-w-0">
                                <div
                                  className="font-heading font-bold text-sm text-slate-900 truncate max-w-[240px]"
                                  title={ev.name}
                                >
                                  {ev.name}
                                </div>
                                <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                                  {ev.id}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Venue & Lokasi */}
                          <td className="py-4 px-4">
                            <div
                              className="truncate max-w-[210px] whitespace-nowrap text-xs"
                              title={ev.fullLocation}
                            >
                              <span className="font-semibold text-slate-900">
                                {ev.venueName}
                              </span>
                              {ev.venueCity ? (
                                <>
                                  ,{" "}
                                  <span className="text-slate-500">
                                    {ev.venueCity}
                                  </span>
                                </>
                              ) : null}
                            </div>
                          </td>

                          {/* Genre */}
                          <td className="py-4 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${getGenreBadgeClasses(ev.genreName)}`}
                            >
                              {ev.genreName || "Tanpa Genre"}
                            </span>
                          </td>

                          {/* Tanggal & Jam */}
                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="font-medium text-slate-800">
                              {date}
                            </div>
                            <div className="text-slate-500 text-[11px] mt-0.5">
                              {time}
                            </div>
                          </td>

                          {/* Status */}
                          <td className="py-4 px-4">
                            {renderStatusBadge(ev.status)}
                          </td>

                          {/* Aksi */}
                          <td className="py-4 px-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <Link
                                href={`/admin/events/${ev.id}`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 text-[#094cb2] hover:bg-[#094cb2] hover:text-white border border-blue-200 font-semibold text-[11px] transition-colors whitespace-nowrap"
                              >
                                <Ticket
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Kelola Tiket, Kursi &amp; Scanner</span>
                              </Link>

                              <Link
                                href={`/admin/events/${ev.id}/edit`}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-[11px] transition-colors"
                              >
                                <Pencil
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Edit</span>
                              </Link>

                              <button
                                type="button"
                                onClick={() => setPendingDeleteEvent(ev)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-[11px] transition-colors cursor-pointer"
                              >
                                <Trash2
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Hapus</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Empty State */
              <div className="py-14 px-6 text-center space-y-2.5">
                <CalendarX2
                  className="w-10 h-10 text-slate-300 mx-auto"
                  aria-hidden="true"
                />
                <div className="font-heading font-bold text-base text-slate-800">
                  {events.length === 0
                    ? "Belum ada event konser terdaftar"
                    : "Tidak ada event konser yang cocok"}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {events.length === 0
                    ? "Tambahkan event konser pertama Anda untuk mulai mengatur kategori tiket, kursi, dan petugas scanner."
                    : "Coba ubah kata kunci pencarian, filter status, atau pilihan genre."}
                </p>
                {isFiltered ? (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Reset Filter</span>
                    </button>
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* 4. FOOTER */}
          <footer className="pt-2 pb-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
            <div>&copy; 2026 Ovation Ticketing System &bull; Portal Internal</div>
            <div className="font-mono text-slate-400">
              GET /api/events, DELETE /api/events/:id
            </div>
          </footer>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {pendingDeleteEvent ? (
        <DeleteEventModal
          key={pendingDeleteEvent.id}
          event={pendingDeleteEvent}
          onClose={() => setPendingDeleteEvent(null)}
          onDeleted={handleEventDeleted}
          onAlreadyMissing={handleEventAlreadyMissing}
        />
      ) : null}
    </>
  );
}

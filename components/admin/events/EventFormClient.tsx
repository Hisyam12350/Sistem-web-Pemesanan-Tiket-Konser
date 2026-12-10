"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  EventFormInitialData,
  GenreRecord,
  VenueRecord,
} from "@/lib/events";
import {
  formatNumberId,
  toWibDateTimeLocalValue,
  wibDateTimeLocalToIso,
} from "@/lib/format";
import { validateBannerFile } from "@/lib/eventValidation";
import { useAdminToast } from "@/components/admin/AdminToastContext";

type EventPublishStatus = "upcoming" | "ongoing" | "completed";

interface EventFormClientProps {
  mode: "create" | "edit";
  initialEvent?: EventFormInitialData;
  genres: GenreRecord[];
  venues: VenueRecord[];
  partialErrors: string[];
}

function formatVenueLocationText(venue: VenueRecord): string {
  const parts = [venue.nama_venue.trim()];
  if (venue.alamat && venue.alamat.trim()) {
    parts.push(venue.alamat.trim());
  }
  if (
    venue.kota &&
    venue.kota.trim() &&
    !venue.alamat?.toLowerCase().includes(venue.kota.trim().toLowerCase())
  ) {
    parts.push(venue.kota.trim());
  }
  return parts.join(", ");
}

function extractFilenameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const segment = parsed.pathname.split("/").filter(Boolean).pop();
    return segment ? decodeURIComponent(segment) : "banner-tersimpan.jpg";
  } catch {
    return "banner-tersimpan.jpg";
  }
}

export function EventFormClient({
  mode,
  initialEvent,
  genres,
  venues,
  partialErrors,
}: EventFormClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const isEdit = mode === "edit" && Boolean(initialEvent);

  // Form fields
  const [namaEvent, setNamaEvent] = useState(initialEvent?.name ?? "");
  const [waktuEventLocal, setWaktuEventLocal] = useState(
    toWibDateTimeLocalValue(initialEvent?.eventTime)
  );
  const [genreId, setGenreId] = useState(
    initialEvent?.genreId ? String(initialEvent.genreId) : ""
  );
  const [deskripsi, setDeskripsi] = useState(initialEvent?.deskripsi ?? "");

  const [venueId, setVenueId] = useState(
    initialEvent?.venueId ? String(initialEvent.venueId) : "custom"
  );
  const [lokasi, setLokasi] = useState(initialEvent?.lokasi ?? "");
  const [isVenueSynced, setIsVenueSynced] = useState(() => {
    if (!initialEvent?.venueId) return false;
    const matched = venues.find(
      (v) => Number(v.id) === Number(initialEvent.venueId)
    );
    if (!matched) return false;
    const currentLokasi = (initialEvent.lokasi || "").trim().toLowerCase();
    const defaultFormatted = formatVenueLocationText(matched).toLowerCase();
    const backendAuto = matched.alamat
      ? `${matched.nama_venue}, ${matched.alamat}`.toLowerCase()
      : matched.nama_venue.toLowerCase();
    return currentLokasi === defaultFormatted || currentLokasi === backendAuto;
  });
  const [detailLokasi, setDetailLokasi] = useState(
    initialEvent?.detailLokasi ?? ""
  );
  const [status, setStatus] = useState<EventPublishStatus>(
    initialEvent?.status ?? "upcoming"
  );

  // Banner state
  const [selectedBannerFile, setSelectedBannerFile] = useState<File | null>(
    null
  );
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [isExistingBannerRemoved, setIsExistingBannerRemoved] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [failedPreviewUrl, setFailedPreviewUrl] = useState<string | null>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Revoke any remaining object URL when the form unmounts
  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  function replaceLocalPreviewUrl(nextUrl: string | null) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = nextUrl;
    setLocalPreviewUrl(nextUrl);
  }

  const existingBannerUrl =
    isEdit && !isExistingBannerRemoved ? (initialEvent?.bannerUrl ?? null) : null;
  const activePreviewUrl = localPreviewUrl || existingBannerUrl;

  const activeBannerName = useMemo(() => {
    if (selectedBannerFile) return selectedBannerFile.name;
    if (existingBannerUrl) return extractFilenameFromUrl(existingBannerUrl);
    return "";
  }, [selectedBannerFile, existingBannerUrl]);

  const activeBannerMeta = useMemo(() => {
    if (selectedBannerFile) {
      const sizeMb = (selectedBannerFile.size / (1024 * 1024)).toFixed(2);
      return `${sizeMb} MB • Siap Diunggah`;
    }
    if (existingBannerUrl) {
      return "Tersimpan di CDN • Tidak berubah bila tidak diganti";
    }
    return "";
  }, [selectedBannerFile, existingBannerUrl]);

  // 4 Required parameters readiness per Stitch & /grill-me agreement
  const readinessCount = useMemo(() => {
    let count = 0;
    if (namaEvent.trim().length > 0) count += 1;
    if (waktuEventLocal.trim().length > 0) count += 1;
    if (genreId !== "") count += 1;
    if (lokasi.trim().length > 0) count += 1;
    return count;
  }, [namaEvent, waktuEventLocal, genreId, lokasi]);

  const isAllRequiredReady = readinessCount === 4;

  function handleVenueSelect(nextVenueId: string) {
    setVenueId(nextVenueId);
    if (nextVenueId === "custom") {
      setIsVenueSynced(false);
      return;
    }

    const matched = venues.find((v) => String(v.id) === nextVenueId);
    if (matched) {
      setLokasi(formatVenueLocationText(matched));
      setIsVenueSynced(true);
    } else {
      setIsVenueSynced(false);
    }
  }

  function handleLokasiChange(nextValue: string) {
    setLokasi(nextValue);
    if (isVenueSynced) {
      setIsVenueSynced(false);
    }
  }

  function processPickedFile(file: File | undefined | null) {
    if (!file) return;

    const validationError = validateBannerFile(file);
    if (validationError) {
      setFileError(validationError);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setFileError(null);
    setSelectedBannerFile(file);
    replaceLocalPreviewUrl(URL.createObjectURL(file));
    setIsExistingBannerRemoved(false);
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Reset input value so re-selecting the same filename still triggers onChange
    event.target.value = "";
    processPickedFile(file);
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!isDraggingFile) setIsDraggingFile(true);
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }
    setIsDraggingFile(false);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setIsDraggingFile(false);
    processPickedFile(event.dataTransfer.files?.[0]);
  }

  function handleRemoveBanner() {
    setSelectedBannerFile(null);
    replaceLocalPreviewUrl(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (isEdit && initialEvent?.bannerUrl) {
      setIsExistingBannerRemoved(true);
    }
  }

  function handleRestoreExistingBanner() {
    setSelectedBannerFile(null);
    replaceLocalPreviewUrl(null);
    setFileError(null);
    setIsExistingBannerRemoved(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);

    const trimmedName = namaEvent.trim();
    const trimmedLokasi = lokasi.trim();
    const isoEventTime = wibDateTimeLocalToIso(waktuEventLocal);

    if (!trimmedName) {
      setSubmitError("Nama event konser wajib diisi.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!isoEventTime) {
      setSubmitError("Waktu & tanggal event (WIB) belum diisi atau tidak valid.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!genreId) {
      setSubmitError("Genre musik wajib dipilih.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (!trimmedLokasi) {
      setSubmitError("Alamat & nama tempat (lokasi) wajib diisi.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    const formData = new FormData();
    formData.append("nama_event", trimmedName);
    formData.append("waktu_event", isoEventTime);
    formData.append("genre_id", genreId);
    formData.append("deskripsi", deskripsi.trim());
    formData.append("venue_id", venueId === "custom" ? "" : venueId);
    formData.append("lokasi", trimmedLokasi);
    formData.append("detail_lokasi", detailLokasi.trim());
    formData.append("status", status);

    if (selectedBannerFile) {
      formData.append("banner", selectedBannerFile, selectedBannerFile.name);
    } else if (isEdit && isExistingBannerRemoved) {
      formData.append("remove_banner", "true");
    }

    setIsSubmitting(true);

    try {
      const targetUrl =
        isEdit && initialEvent
          ? `/api/events/${initialEvent.id}`
          : "/api/events";

      const response = await fetch(targetUrl, {
        method: isEdit ? "PUT" : "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (payload.sessionExpired) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok || !payload.success) {
        setSubmitError(
          payload.message ||
            (isEdit
              ? "Gagal memperbarui event konser."
              : "Gagal membuat event konser baru.")
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      showToast(
        isEdit && initialEvent
          ? `Event "${trimmedName}" (ID ${initialEvent.id}) berhasil diperbarui.`
          : `Event konser "${trimmedName}" berhasil dibuat.`,
        "success"
      );
      router.push("/admin/events");
      router.refresh();
    } catch {
      setSubmitError(
        "Gagal menghubungi server aplikasi. Periksa koneksi dan coba lagi."
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setIsSubmitting(false);
    }
  }

  const statusOptions: Array<{
    value: EventPublishStatus;
    title: string;
    description: string;
    dotClass: string;
  }> = [
    {
      value: "upcoming",
      title: "Upcoming (Mendatang)",
      description:
        "Penjualan tiket dibuka atau terjadwal. Scanner belum diaktifkan.",
      dotClass: "bg-blue-500",
    },
    {
      value: "ongoing",
      title: "Ongoing (Hari H / Berjalan)",
      description:
        "Gate check-in aktif. Petugas scanner dapat memindai tiket penonton.",
      dotClass: "bg-emerald-500",
    },
    {
      value: "completed",
      title: "Completed (Selesai / Arsip)",
      description:
        "Event selesai. Transaksi ditutup dan masuk laporan settlement.",
      dotClass: "bg-slate-400",
    },
  ];

  return (
    <>
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 py-8">
        <div className="max-w-4xl mx-auto space-y-6 pb-36 sm:pb-28">
          {/* Page Header Block */}
          <div className="pb-4 border-b border-slate-200/80">
            <Link
              href="/admin/events"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#094cb2] hover:text-[#073c8d] transition-colors mb-2"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Kembali ke Daftar Event</span>
            </Link>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-heading">
                {isEdit && initialEvent
                  ? `Edit Event Konser (ID ${initialEvent.id})`
                  : "Buat Event Konser Baru"}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono font-semibold border ${
                  isEdit
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-blue-50 text-blue-700 border-blue-200"
                }`}
              >
                {isEdit && initialEvent
                  ? `PUT /api/events/${initialEvent.id}`
                  : "POST /api/events"}
              </span>
            </div>

            <p className="text-sm text-slate-500 mt-1">
              {isEdit && initialEvent
                ? `Memperbarui jadwal, lokasi venue, status pelaksanaan, dan banner event terdaftar ID ${initialEvent.id}.`
                : "Lengkapi detail jadwal, venue, genre, dan unggah banner resmi konser untuk membuka gate & alokasi tiket."}
            </p>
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
                  Sebagian data referensi gagal dimuat dari server API:
                </span>{" "}
                <span className="font-mono text-[11px]">
                  {partialErrors.join(", ")}
                </span>
              </div>
            </div>
          ) : null}

          {/* Submit Error Alert */}
          {submitError ? (
            <div
              role="alert"
              className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm flex items-start justify-between gap-3 shadow-xs"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle
                  className="w-5 h-5 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="font-medium leading-relaxed">
                  {submitError}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSubmitError(null)}
                aria-label="Tutup pesan kesalahan"
                className="text-rose-500 hover:text-rose-700 p-0.5 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {/* Centered Single-Column Form: 3 Stacked Cards */}
          <form
            id="eventForm"
            className="space-y-6"
            onSubmit={handleSubmit}
            noValidate
          >
            {/* CARD 1: 1. Identitas & Jadwal Konser */}
            <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-card space-y-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#094cb2] flex items-center justify-center font-bold text-sm shrink-0">
                    1
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 font-heading">
                      1. Identitas &amp; Jadwal Konser
                    </h2>
                    <p className="text-xs text-slate-500">
                      Parameter primer judul konser, genre resmi, dan tanggal
                      pelaksanaan.
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-1 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                  Tabel: events
                </span>
              </div>

              {/* nama_event */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1"
                    htmlFor="inputNamaEvent"
                  >
                    Nama Event Konser <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {namaEvent.length} / 255 karakter
                  </span>
                </div>
                <input
                  id="inputNamaEvent"
                  name="nama_event"
                  type="text"
                  maxLength={255}
                  required
                  disabled={isSubmitting}
                  value={namaEvent}
                  onChange={(e) => setNamaEvent(e.target.value)}
                  placeholder="Contoh: Sheila on 7: Tunggu Aku Di Jakarta 2026"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
                <p className="text-[11px] text-slate-500">
                  Wajib diisi. Akan menjadi judul utama pada tiket elektronik
                  dan halaman pemesanan.
                </p>
              </div>

              {/* waktu_event & genre_id */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="space-y-1.5">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1"
                    htmlFor="inputWaktuEvent"
                  >
                    Waktu &amp; Tanggal Event (WIB){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="inputWaktuEvent"
                    name="waktu_event"
                    type="datetime-local"
                    required
                    disabled={isSubmitting}
                    value={waktuEventLocal}
                    onChange={(e) => setWaktuEventLocal(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all bg-white disabled:bg-slate-50 disabled:text-slate-500"
                  />
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>
                      Format ISO 8601:{" "}
                      <code className="text-blue-700">+07:00</code>
                    </span>
                    <span className="text-slate-400">WIB (UTC+7)</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1"
                      htmlFor="selectGenre"
                    >
                      Genre Musik <span className="text-rose-500">*</span>
                    </label>
                    <span className="text-[10px] text-slate-400 font-mono">
                      GET /api/genres
                    </span>
                  </div>
                  <select
                    id="selectGenre"
                    name="genre_id"
                    required
                    disabled={isSubmitting}
                    value={genreId}
                    onChange={(e) => setGenreId(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer"
                  >
                    <option value="" disabled>
                      Pilih Kategori Genre...
                    </option>
                    {genres.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        {g.nama_genre}
                        {g.deskripsi ? ` — ${g.deskripsi}` : ""}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500">
                    Digunakan untuk filter katalog konser publik dan analitik.
                  </p>
                </div>
              </div>

              {/* deskripsi */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700"
                    htmlFor="inputDeskripsi"
                  >
                    Deskripsi Lengkap &amp; Ketentuan Konser
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {deskripsi.length} / 2000 karakter
                  </span>
                </div>
                <textarea
                  id="inputDeskripsi"
                  name="deskripsi"
                  rows={4}
                  maxLength={2000}
                  disabled={isSubmitting}
                  value={deskripsi}
                  onChange={(e) => setDeskripsi(e.target.value)}
                  placeholder="Jelaskan ringkasan konser, ketentuan usia penonton, line-up musisi pembuka, kebijakan barang bawaan, dan aturan gate check-in..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all resize-y disabled:bg-slate-50 disabled:text-slate-500"
                />
                <p className="text-[11px] text-slate-500">
                  Mendukung format paragraf informatif yang akan ditampilkan
                  pada detail event publik.
                </p>
              </div>
            </section>

            {/* CARD 2: 2. Pengaturan Venue & Lokasi Panggung */}
            <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-card space-y-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#094cb2] flex items-center justify-center font-bold text-sm shrink-0">
                    2
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 font-heading">
                      2. Pengaturan Venue &amp; Lokasi Panggung
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tautkan master venue terdaftar atau isi alamat manual bila
                      lokasi belum terindeks.
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-1 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                  GET /api/venues
                </span>
              </div>

              {/* venue_id */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700"
                    htmlFor="selectVenue"
                  >
                    Pilih Master Venue Terdaftar
                  </label>
                  <span className="text-[11px] text-blue-600 font-medium">
                    Sinkronisasi Otomatis
                  </span>
                </div>
                <select
                  id="selectVenue"
                  name="venue_id"
                  disabled={isSubmitting}
                  value={venueId}
                  onChange={(e) => handleVenueSelect(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500 cursor-pointer"
                >
                  <option value="custom">
                    -- Input Manual / Tanpa Master Venue Terdaftar --
                  </option>
                  {venues.map((v) => {
                    const areaLabel = v.kota || v.alamat;
                    const capLabel =
                      v.kapasitas && v.kapasitas > 0
                        ? ` (Kapasitas: ${formatNumberId(v.kapasitas)})`
                        : "";
                    return (
                      <option key={v.id} value={String(v.id)}>
                        {v.nama_venue}
                        {areaLabel ? ` — ${areaLabel}` : ""}
                        {capLabel}
                      </option>
                    );
                  })}
                </select>
                <p className="text-[11px] text-slate-500">
                  Memilih master venue akan otomatis mengisi kolom alamat lokasi
                  di bawah dan tetap dapat disunting manual bila diperlukan.
                </p>
              </div>

              {/* lokasi */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1"
                    htmlFor="inputLokasi"
                  >
                    Alamat &amp; Nama Tempat (Lokasi){" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="flex items-center gap-2">
                    {isVenueSynced ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                        Otomatis dari Master Venue
                      </span>
                    ) : null}
                    <span className="text-[11px] font-mono text-slate-400">
                      {lokasi.length} / 500 karakter
                    </span>
                  </div>
                </div>
                <input
                  id="inputLokasi"
                  name="lokasi"
                  type="text"
                  maxLength={500}
                  required
                  disabled={isSubmitting}
                  value={lokasi}
                  onChange={(e) => handleLokasiChange(e.target.value)}
                  placeholder="Alamat lengkap stadion, gedung, aula, atau kota konser..."
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
                <p className="text-[11px] text-slate-500">
                  Alamat ini akan dicetak pada e-ticket dan ditampilkan di
                  halaman detail konser penonton.
                </p>
              </div>

              {/* detail_lokasi */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    className="text-xs font-bold uppercase tracking-wider text-slate-700"
                    htmlFor="inputDetailLokasi"
                  >
                    Detail Tambahan / Akses Pintu Masuk
                  </label>
                  <span className="text-[11px] font-mono text-slate-400">
                    {detailLokasi.length} / 1000 karakter
                  </span>
                </div>
                <input
                  id="inputDetailLokasi"
                  name="detail_lokasi"
                  type="text"
                  maxLength={1000}
                  disabled={isSubmitting}
                  value={detailLokasi}
                  onChange={(e) => setDetailLokasi(e.target.value)}
                  placeholder="Contoh: Pintu Masuk Gate 5 Sektor Timur, Penukaran Wristband di Lapangan Parkir"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc] focus:border-transparent transition-all disabled:bg-slate-50 disabled:text-slate-500"
                />
                <p className="text-[11px] text-slate-500">
                  Catatan operasional tambahan untuk memandu arus antrean
                  check-in tiket.
                </p>
              </div>
            </section>

            {/* CARD 3: 3. Status Publikasi & Upload Banner 16:9 */}
            <section className="bg-white border border-slate-200/80 rounded-2xl p-6 sm:p-7 shadow-card space-y-6">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#094cb2] flex items-center justify-center font-bold text-sm shrink-0">
                    3
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-slate-900 font-heading">
                      3. Status Publikasi &amp; Upload Banner 16:9
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tentukan status ketersediaan tiket konser serta visual
                      banner utama acara.
                    </p>
                  </div>
                </div>
                <span className="hidden sm:inline-block text-[11px] font-mono px-2.5 py-1 rounded bg-slate-100 text-slate-600 font-medium shrink-0">
                  field: banner &amp; status
                </span>
              </div>

              {/* Status Radio Cards */}
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1">
                  Status Publikasi Acara <span className="text-rose-500">*</span>
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {statusOptions.map((opt) => {
                    const checked = status === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-all relative ${
                          checked
                            ? "border-[#3366cc] bg-blue-50/40 ring-1 ring-[#3366cc]/30"
                            : "border-slate-200 hover:border-slate-300 bg-white"
                        } ${isSubmitting ? "opacity-60 pointer-events-none" : ""}`}
                      >
                        <input
                          type="radio"
                          name="status"
                          value={opt.value}
                          checked={checked}
                          disabled={isSubmitting}
                          onChange={() => setStatus(opt.value)}
                          className="mt-1 text-[#3366cc] focus:ring-[#3366cc]"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-full ${opt.dotClass}`}
                            />
                            <span>{opt.title}</span>
                          </div>
                          <p className="text-slate-500 mt-1 leading-relaxed">
                            {opt.description}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Banner Upload Zone */}
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="bannerFileInput"
                    className="text-xs font-bold uppercase tracking-wider text-slate-700"
                  >
                    Upload Banner Resmi Konser (Rasio 16:9 Disarankan)
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Format: JPG, PNG, WEBP (Maks. 5 MB)
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  id="bannerFileInput"
                  name="banner"
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  disabled={isSubmitting}
                  onChange={handleFileInputChange}
                  className="hidden"
                />

                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => {
                    if (!isSubmitting && !activePreviewUrl) {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all relative ${
                    isDraggingFile
                      ? "border-[#094cb2] bg-blue-50/50"
                      : activePreviewUrl
                        ? "border-slate-200 bg-slate-50/40"
                        : "border-slate-300 hover:border-[#3366cc] bg-slate-50/50 hover:bg-blue-50/20 cursor-pointer group"
                  }`}
                >
                  {!activePreviewUrl ? (
                    <div className="space-y-3 py-4">
                      <div className="w-14 h-14 rounded-full bg-blue-50 text-[#094cb2] mx-auto flex items-center justify-center group-hover:scale-105 transition-transform">
                        <UploadCloud className="w-7 h-7" aria-hidden="true" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-800">
                          <span className="text-[#094cb2] underline">
                            Klik untuk unggah banner
                          </span>{" "}
                          atau seret file ke sini
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          Rasio 16:9 disarankan untuk banner beresolusi tinggi
                          (Maks. 5 MB)
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-600 shrink-0"
                          aria-hidden="true"
                        />
                        <span>SVG ditolak oleh sistem keamanan CDN</span>
                      </div>

                      {isEdit &&
                      initialEvent?.bannerUrl &&
                      isExistingBannerRemoved ? (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRestoreExistingBanner();
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                          >
                            <RotateCcw
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Pulihkan Banner Sebelumnya</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-900 border border-slate-200 shadow-sm max-w-2xl mx-auto">
                        {failedPreviewUrl === activePreviewUrl ? (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center bg-slate-100 text-slate-500">
                            <AlertTriangle
                              className="w-7 h-7 text-amber-500"
                              aria-hidden="true"
                            />
                            <p className="text-xs font-semibold text-slate-700">
                              Preview banner tersimpan tidak dapat dimuat
                            </p>
                            <p className="text-[11px] text-slate-400">
                              Klik Ganti Banner untuk mengunggah gambar baru atau
                              Hapus Banner untuk mengosongkan.
                            </p>
                          </div>
                        ) : (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element -- Local ObjectURL & external Supabase CDN banner preview */}
                            <img
                              src={activePreviewUrl}
                              alt="Preview Banner Konser"
                              onError={() => setFailedPreviewUrl(activePreviewUrl)}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent flex items-end p-4">
                              <span className="text-xs text-white font-medium truncate">
                                {activeBannerName}
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs max-w-2xl mx-auto px-1">
                        <span className="text-xs text-slate-500 font-mono">
                          {activeBannerMeta}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={(e) => {
                              e.stopPropagation();
                              fileInputRef.current?.click();
                            }}
                            className="inline-flex items-center gap-1 text-[#094cb2] hover:text-[#073c8d] font-semibold text-xs cursor-pointer disabled:opacity-50"
                          >
                            <RefreshCw
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Ganti Banner</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveBanner();
                            }}
                            className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-800 font-semibold text-xs cursor-pointer disabled:opacity-50"
                          >
                            <Trash2
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Hapus Banner</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* File Validation Error Alert */}
                {fileError ? (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2"
                  >
                    <AlertCircle
                      className="w-4 h-4 text-rose-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{fileError}</span>
                  </div>
                ) : null}
              </div>
            </section>
          </form>
        </div>
      </main>

      {/* 4. STICKY BOTTOM ACTION BAR */}
      <div className="fixed bottom-0 left-0 lg:left-64 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200/90 px-4 sm:px-8 py-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 z-30 shadow-lg">
        {/* Left: Validation Readiness Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              isAllRequiredReady
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isAllRequiredReady
                  ? "bg-emerald-500"
                  : "bg-amber-500 animate-pulse"
              }`}
            />
            <span className="truncate">
              Status Validasi: {readinessCount} dari 4 parameter wajib siap
              {isAllRequiredReady && activePreviewUrl
                ? " + Banner terunggah"
                : ""}
            </span>
          </div>
        </div>

        {/* Right: Cancel & Submit Actions */}
        <div className="flex items-center justify-end gap-3 shrink-0">
          <Link
            href="/admin/events"
            aria-disabled={isSubmitting}
            className={`px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-all text-xs sm:text-sm shadow-xs flex items-center gap-2 ${
              isSubmitting ? "pointer-events-none opacity-50" : ""
            }`}
          >
            <X className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span>Batal</span>
          </Link>

          <button
            type="submit"
            form="eventForm"
            disabled={isSubmitting}
            className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#094cb2] to-[#3366cc] text-white font-semibold shadow-md flex items-center gap-2 hover:brightness-110 transition-all text-xs sm:text-sm cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>
                  {isEdit ? "Memperbarui Event..." : "Menyimpan Event..."}
                </span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isEdit ? "Perbarui Event Konser" : "Simpan Event Konser"}
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
}

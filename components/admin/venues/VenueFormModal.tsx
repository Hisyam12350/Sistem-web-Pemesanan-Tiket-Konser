"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Image as ImageIcon,
  Layers,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import {
  DEFAULT_VENUE_LAYOUT_ZONES,
  isValidHttpUrl,
  MAX_LAYOUT_ZONE_ROW,
  MAX_LAYOUT_ZONES,
  MAX_PG_INT,
  MAX_URL_LENGTH,
  parseLayoutZonesInput,
  validateVenuePhotoFile,
  VENUE_ZONE_COLOR_OPTIONS,
  type VenueApiRecord,
  type VenueLayoutZone,
  type VenueListItem,
  type VenueTypeRecord,
} from "@/lib/venueValidation";

interface VenueFormModalProps {
  mode: "create" | "edit";
  venue: VenueListItem | null;
  venueTypes: VenueTypeRecord[];
  onClose: () => void;
  onSaved: (record: VenueApiRecord, mode: "create" | "edit") => void;
  onStaleNotFound?: () => void;
}

type PhotoTab = "upload" | "url";

interface ZoneDraft {
  uid: string;
  name: string;
  code: string;
  row: string;
  color: string;
  capacity: string;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const ZONE_COLOR_ALIAS: Record<string, string> = {
  green: "emerald",
  violet: "purple",
  yellow: "amber",
  red: "rose",
};

function normalizeDraftZoneColor(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").trim();
  if (!cleaned) return "blue";
  const lower = cleaned.toLowerCase();
  return ZONE_COLOR_ALIAS[lower] ?? cleaned;
}

function buildInitialZoneDrafts(
  zones: VenueLayoutZone[] | null | undefined
): ZoneDraft[] {
  if (!Array.isArray(zones) || zones.length === 0) return [];
  return zones.map((z, idx) => ({
    uid: `init-${idx}`,
    name: z.name ?? "",
    code: z.code ?? "",
    row: z.row !== null && z.row !== undefined ? String(z.row) : "1",
    color: normalizeDraftZoneColor(z.color),
    capacity:
      z.capacity !== null && z.capacity !== undefined ? String(z.capacity) : "",
  }));
}

export function VenueFormModal({
  mode,
  venue,
  venueTypes,
  onClose,
  onSaved,
  onStaleNotFound,
}: VenueFormModalProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const photoPreviewUrlRef = useRef<string | null>(null);
  const zoneUidCounterRef = useRef<number>(100);

  const isEdit = mode === "edit" && venue !== null;
  const defaultTypeId = isEdit
    ? String(venue.venueTypeId)
    : venueTypes[0]
      ? String(venueTypes[0].id)
      : "";

  const [namaVenue, setNamaVenue] = useState(isEdit ? venue.name : "");
  const [venueTypeId, setVenueTypeId] = useState(defaultTypeId);
  const [kota, setKota] = useState(isEdit ? (venue.city ?? "") : "");
  const [kapasitas, setKapasitas] = useState(
    isEdit && venue.capacity !== null ? String(venue.capacity) : ""
  );
  const [jumlahGerbang, setJumlahGerbang] = useState(
    isEdit && venue.gateCount !== null ? String(venue.gateCount) : ""
  );
  const [alamat, setAlamat] = useState(isEdit ? venue.address : "");

  // Photo state (supports Upload File, External URL, and Delete/Restore on Edit)
  const [photoTab, setPhotoTab] = useState<PhotoTab>("upload");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [externalPhotoUrl, setExternalPhotoUrl] = useState("");
  const [failedExternalUrl, setFailedExternalUrl] = useState<string | null>(
    null
  );
  const [removePhoto, setRemovePhoto] = useState(false);
  const [existingImgFailed, setExistingImgFailed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Facility floorplan & zones collapsible state
  const hasExistingMapConfig =
    isEdit &&
    (Boolean(venue.mapImageUrl) ||
      (Array.isArray(venue.layoutZones) && venue.layoutZones.length > 0));
  const [isMapSectionOpen, setIsMapSectionOpen] =
    useState<boolean>(hasExistingMapConfig);
  const [denahUrl, setDenahUrl] = useState(
    isEdit ? (venue.mapImageUrl ?? "") : ""
  );
  const [failedDenahPreviewUrl, setFailedDenahPreviewUrl] = useState<
    string | null
  >(null);
  const [zoneDrafts, setZoneDrafts] = useState<ZoneDraft[]>(() =>
    isEdit ? buildInitialZoneDrafts(venue.layoutZones) : []
  );

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function showSubmitError(message: string) {
    setSubmitError(message);
    formRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrlRef.current) {
        URL.revokeObjectURL(photoPreviewUrlRef.current);
        photoPreviewUrlRef.current = null;
      }
    };
  }, []);

  function clearStagedFileOnly() {
    if (photoPreviewUrlRef.current) {
      URL.revokeObjectURL(photoPreviewUrlRef.current);
      photoPreviewUrlRef.current = null;
    }
    setPhotoFile(null);
    setPhotoPreviewUrl(null);
    setPhotoError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleSelectFile(file: File | null) {
    setPhotoError(null);
    if (!file) return;

    const validationErr = validateVenuePhotoFile(file);
    if (validationErr) {
      setPhotoError(validationErr);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    if (photoPreviewUrlRef.current) {
      URL.revokeObjectURL(photoPreviewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    photoPreviewUrlRef.current = nextUrl;
    setPhotoFile(file);
    setPhotoPreviewUrl(nextUrl);
    setExternalPhotoUrl("");
    setRemovePhoto(false);
  }

  function handleExternalUrlChange(value: string) {
    setExternalPhotoUrl(value);
    if (value.trim() !== "") {
      if (photoFile) {
        clearStagedFileOnly();
      }
      setRemovePhoto(false);
    }
  }

  function handleMarkRemovePhoto() {
    clearStagedFileOnly();
    setExternalPhotoUrl("");
    setRemovePhoto(true);
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (!isSubmitting) setIsDragging(true);
  }

  function handleDragLeave(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) {
      return;
    }
    setIsDragging(false);
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);
    if (isSubmitting) return;
    const dropped = event.dataTransfer.files?.[0] ?? null;
    handleSelectFile(dropped);
  }

  // Layout zone editor handlers
  function handleApplyDefaultZones() {
    setZoneDrafts(
      DEFAULT_VENUE_LAYOUT_ZONES.map((z) => ({
        uid: `zone-${++zoneUidCounterRef.current}`,
        name: z.name,
        code: z.code ?? "",
        row: z.row ? String(z.row) : "1",
        color: z.color ?? "blue",
        capacity: z.capacity ? String(z.capacity) : "",
      }))
    );
  }

  function handleAddZoneRow() {
    if (zoneDrafts.length >= MAX_LAYOUT_ZONES) return;
    const lastRow =
      zoneDrafts.length > 0 ? zoneDrafts[zoneDrafts.length - 1].row : "1";
    setZoneDrafts((prev) => [
      ...prev,
      {
        uid: `zone-${++zoneUidCounterRef.current}`,
        name: "",
        code: "",
        row: lastRow || "1",
        color: "blue",
        capacity: "",
      },
    ]);
  }

  function handleUpdateZone(
    uid: string,
    field: keyof Omit<ZoneDraft, "uid">,
    value: string
  ) {
    setZoneDrafts((prev) =>
      prev.map((z) => (z.uid === uid ? { ...z, [field]: value } : z))
    );
  }

  function handleDeleteZone(uid: string) {
    setZoneDrafts((prev) => prev.filter((z) => z.uid !== uid));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setSubmitError(null);

    const trimmedName = namaVenue.trim();
    const trimmedAddress = alamat.trim();
    const trimmedCity = kota.trim();
    const trimmedCap = kapasitas.trim();
    const trimmedGates = jumlahGerbang.trim();
    const trimmedExtPhoto = externalPhotoUrl.trim();
    const trimmedDenahUrl = denahUrl.trim();

    if (!trimmedName || trimmedName.length > 255) {
      showSubmitError("Nama venue wajib diisi (maksimal 255 karakter).");
      return;
    }

    const parsedTypeId = Number(venueTypeId);
    if (
      !venueTypeId ||
      !/^\d+$/.test(venueTypeId) ||
      !Number.isSafeInteger(parsedTypeId) ||
      parsedTypeId <= 0
    ) {
      showSubmitError("Tipe tempat wajib dipilih.");
      return;
    }

    if (!trimmedAddress || trimmedAddress.length > 1000) {
      showSubmitError(
        "Alamat lengkap venue wajib diisi (maksimal 1000 karakter)."
      );
      return;
    }

    if (trimmedCity.length > 100) {
      showSubmitError("Kota / kabupaten maksimal 100 karakter.");
      return;
    }

    if (trimmedCap) {
      const capNum = Number(trimmedCap);
      if (
        !/^\d+$/.test(trimmedCap) ||
        !Number.isSafeInteger(capNum) ||
        capNum <= 0 ||
        capNum > MAX_PG_INT
      ) {
        showSubmitError(
          "Kapasitas maksimal harus berupa angka bulat positif tanpa titik atau koma (contoh: 16500)."
        );
        return;
      }
    }

    if (trimmedGates) {
      const gatesNum = Number(trimmedGates);
      if (
        !/^\d+$/.test(trimmedGates) ||
        !Number.isSafeInteger(gatesNum) ||
        gatesNum <= 0 ||
        gatesNum > MAX_PG_INT
      ) {
        showSubmitError(
          "Jumlah pintu / gerbang harus berupa angka bulat positif (contoh: 8)."
        );
        return;
      }
    }

    if (!removePhoto && !photoFile && trimmedExtPhoto) {
      if (!isValidHttpUrl(trimmedExtPhoto)) {
        showSubmitError(
          "URL foto venue eksternal harus diawali http:// atau https:// yang valid."
        );
        return;
      }
    }

    if (trimmedDenahUrl && !isValidHttpUrl(trimmedDenahUrl)) {
      showSubmitError(
        "URL gambar denah harus diawali http:// atau https:// yang valid."
      );
      setIsMapSectionOpen(true);
      return;
    }

    // Validate layout_zones drafts if any exist
    const rawZoneObjects = zoneDrafts.map((z) => ({
      name: z.name.trim(),
      code: z.code.trim() || null,
      color: z.color.trim() || null,
      capacity: z.capacity.trim() || null,
      row: z.row.trim() || null,
    }));
    const validatedZones = parseLayoutZonesInput(rawZoneObjects);
    if (!validatedZones.ok) {
      showSubmitError(validatedZones.message);
      setIsMapSectionOpen(true);
      return;
    }

    const formData = new FormData();
    formData.append("venue_type_id", String(parsedTypeId));
    formData.append("nama_venue", trimmedName);
    formData.append("alamat", trimmedAddress);
    formData.append("kota", trimmedCity);
    formData.append("kapasitas", trimmedCap);
    formData.append("jumlah_gerbang", trimmedGates);
    formData.append("denah_url", trimmedDenahUrl);
    formData.append(
      "layout_zones",
      validatedZones.zones ? JSON.stringify(validatedZones.zones) : ""
    );

    if (removePhoto) {
      formData.append("remove_photo", "true");
      formData.append("photo_mode", "keep");
    } else if (photoFile) {
      formData.append("photo_mode", "upload");
      formData.append("gambar", photoFile, photoFile.name);
    } else if (trimmedExtPhoto) {
      formData.append("photo_mode", "url");
      formData.append("gambar_url", trimmedExtPhoto);
    } else {
      formData.append("photo_mode", "keep");
    }

    setIsSubmitting(true);
    try {
      const endpoint = isEdit ? `/api/venues/${venue.id}` : "/api/venues";
      const response = await fetch(endpoint, {
        method: isEdit ? "PUT" : "POST",
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: VenueApiRecord;
      };

      if (response.status === 401 || payload.sessionExpired) {
        showToast(
          "Sesi Anda telah berakhir. Silakan login kembali.",
          "error"
        );
        router.replace("/login?expired=1");
        return;
      }

      if (!response.ok || !payload.success || !payload.data) {
        if (response.status === 404 && isEdit) {
          onStaleNotFound?.();
        }
        showSubmitError(
          response.status === 413
            ? "Ukuran file foto melebihi batas maksimal 5 MB."
            : payload.message ||
                (isEdit
                  ? "Gagal memperbarui data tempat konser."
                  : "Gagal menambahkan tempat konser baru.")
        );
        return;
      }

      onSaved(payload.data, isEdit ? "edit" : "create");
    } catch {
      showSubmitError(
        "Gagal menghubungi server. Periksa koneksi jaringan Anda lalu coba lagi."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const trimmedExtPreview = externalPhotoUrl.trim();
  const canShowExtPreview =
    isValidHttpUrl(trimmedExtPreview) &&
    failedExternalUrl !== trimmedExtPreview;

  const trimmedDenahPreview = denahUrl.trim();
  const canShowDenahPreview =
    isValidHttpUrl(trimmedDenahPreview) &&
    failedDenahPreviewUrl !== trimmedDenahPreview;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="venue-form-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50 shrink-0">
          <div>
            <h3
              id="venue-form-modal-title"
              className="font-heading font-bold text-lg text-slate-900"
            >
              {isEdit ? `Edit Venue (ID ${venue.id})` : "Tambah Venue Baru"}
            </h3>
            <p className="text-xs text-slate-500">
              {isEdit
                ? "Perbarui profil lokasi, kapasitas, jumlah gerbang, foto, atau denah tempat konser."
                : "Daftarkan lokasi konser atau gedung acara baru"}
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="p-6 space-y-4 overflow-y-auto"
          noValidate
        >
          {submitError ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{submitError}</span>
            </div>
          ) : null}

          {/* Row 1: Nama Venue & Tipe Tempat */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="inputVenueName"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nama Venue <span className="text-rose-500">*</span>
              </label>
              <input
                id="inputVenueName"
                type="text"
                required
                maxLength={255}
                value={namaVenue}
                onChange={(e) => setNamaVenue(e.target.value)}
                disabled={isSubmitting}
                placeholder="Indonesia Arena Senayan"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
              />
              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
                <span>Maks. 255 karakter</span>
                <span className="font-mono">{namaVenue.length}/255</span>
              </div>
            </div>

            <div>
              <label
                htmlFor="inputVenueType"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Tipe Tempat <span className="text-rose-500">*</span>
              </label>
              <select
                id="inputVenueType"
                required
                value={venueTypeId}
                onChange={(e) => setVenueTypeId(e.target.value)}
                disabled={isSubmitting || (!isEdit && venueTypes.length === 0)}
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60 cursor-pointer"
              >
                {venueTypes.length === 0 && !isEdit ? (
                  <option value="">Tipe tempat belum tersedia</option>
                ) : (
                  <>
                    {isEdit &&
                    !venueTypes.some(
                      (type) => type.id === venue.venueTypeId
                    ) ? (
                      <option value={String(venue.venueTypeId)}>
                        {venue.venueTypeName}
                      </option>
                    ) : null}
                    {venueTypes.map((type) => (
                      <option key={type.id} value={String(type.id)}>
                        {type.nama_tipe}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>
          </div>

          {/* Row 2: Kota, Kapasitas Maksimal, Jumlah Pintu / Gerbang */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="inputVenueCity"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kota / Kabupaten
              </label>
              <input
                id="inputVenueCity"
                type="text"
                maxLength={100}
                value={kota}
                onChange={(e) => setKota(e.target.value)}
                disabled={isSubmitting}
                placeholder="Jakarta Pusat"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
              />
            </div>

            <div>
              <label
                htmlFor="inputVenueCapacity"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kapasitas Maksimal
              </label>
              <div className="relative">
                <input
                  id="inputVenueCapacity"
                  type="text"
                  inputMode="numeric"
                  maxLength={10}
                  value={kapasitas}
                  onChange={(e) => setKapasitas(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="16500"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-3.5 pr-14 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-medium pointer-events-none">
                  orang
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="inputVenueGates"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Jumlah Pintu / Gerbang
              </label>
              <div className="relative">
                <input
                  id="inputVenueGates"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={jumlahGerbang}
                  onChange={(e) => setJumlahGerbang(e.target.value)}
                  disabled={isSubmitting}
                  placeholder="8"
                  className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-3.5 pr-16 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 font-medium pointer-events-none">
                  gerbang
                </span>
              </div>
            </div>
          </div>

          {/* Row 3: Alamat Lengkap */}
          <div>
            <label
              htmlFor="inputVenueAddress"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Alamat Lengkap <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="inputVenueAddress"
              rows={2}
              required
              maxLength={1000}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              disabled={isSubmitting}
              placeholder="Jl. Asia Afrika, Gelora, Tanah Abang, Kota Jakarta Pusat, DKI Jakarta 10270"
              className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl px-3.5 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60 resize-y"
            />
            <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1">
              <span>Maks. 1000 karakter</span>
              <span className="font-mono">{alamat.length}/1000</span>
            </div>
          </div>

          {/* Row 4: Foto Venue (Upload File & External URL both active + Delete/Restore on Edit) */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Foto Venue
            </label>
            <div
              className="flex items-center bg-slate-100 p-1 rounded-xl w-fit mb-2.5 border border-slate-200/80"
              role="tablist"
              aria-label="Metode unggah foto venue"
            >
              <button
                type="button"
                role="tab"
                disabled={isSubmitting}
                aria-selected={photoTab === "upload"}
                onClick={() => setPhotoTab("upload")}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
                  photoTab === "upload"
                    ? "font-semibold bg-[#3366cc] text-white shadow-xs"
                    : "font-medium text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>Upload File</span>
                {photoFile ? (
                  <span
                    className={`px-1.5 py-0.5 leading-none rounded-full text-[10px] font-bold ${
                      photoTab === "upload"
                        ? "bg-white/20 text-white"
                        : "bg-blue-100 text-[#094cb2]"
                    }`}
                  >
                    1
                  </span>
                ) : null}
              </button>
              <button
                type="button"
                role="tab"
                disabled={isSubmitting}
                aria-selected={photoTab === "url"}
                onClick={() => setPhotoTab("url")}
                className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5 ${
                  photoTab === "url"
                    ? "font-semibold bg-[#3366cc] text-white shadow-xs"
                    : "font-medium text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>URL Gambar Eksternal</span>
                {trimmedExtPreview ? (
                  <span
                    className={`px-1.5 py-0.5 leading-none rounded-full text-[10px] font-bold ${
                      photoTab === "url"
                        ? "bg-white/20 text-white"
                        : "bg-blue-100 text-[#094cb2]"
                    }`}
                  >
                    1
                  </span>
                ) : null}
              </button>
            </div>

            {photoTab === "upload" ? (
              <div className="space-y-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  disabled={isSubmitting}
                  onChange={(e) =>
                    handleSelectFile(e.target.files?.[0] ?? null)
                  }
                  className="hidden"
                />

                {photoFile && photoPreviewUrl ? (
                  <div className="flex items-center gap-3.5 rounded-xl border border-blue-200 bg-blue-50/40 p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoPreviewUrl}
                      alt="Preview foto venue baru"
                      className="w-24 h-16 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-semibold text-slate-800 truncate">
                        {photoFile.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatFileSize(photoFile.size)} • Siap diunggah
                      </p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[11px] font-semibold text-[#094cb2] hover:underline cursor-pointer disabled:opacity-50"
                        >
                          Ganti File
                        </button>
                        <span className="text-slate-300">•</span>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={clearStagedFileOnly}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Batalkan</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (!isSubmitting) fileInputRef.current?.click();
                    }}
                    onKeyDown={(e) => {
                      if (
                        (e.key === "Enter" || e.key === " ") &&
                        !isSubmitting
                      ) {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`border-2 border-dashed rounded-xl p-5 text-center transition-colors cursor-pointer ${
                      isDragging
                        ? "border-[#094cb2] bg-blue-50/70"
                        : "border-slate-200 bg-slate-50 hover:bg-slate-100/50"
                    }`}
                  >
                    <CloudUpload
                      className="w-7 h-7 text-slate-400 mx-auto mb-1.5"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-medium text-slate-700">
                      Klik atau seret file PNG, JPG, WebP
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Maks. 5 MB • Format SVG tidak didukung
                    </p>
                  </div>
                )}

                {photoError ? (
                  <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{photoError}</span>
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="relative">
                  <Link2
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="url"
                    maxLength={MAX_URL_LENGTH}
                    value={externalPhotoUrl}
                    onChange={(e) => handleExternalUrlChange(e.target.value)}
                    disabled={isSubmitting}
                    placeholder="https://cdn.example.com/venue-photo.webp"
                    aria-label="URL Gambar Eksternal Venue"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-10 pr-8 py-2.5 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
                  />
                  {externalPhotoUrl ? (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setExternalPhotoUrl("")}
                      aria-label="Kosongkan URL foto"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>

                {trimmedExtPreview ? (
                  isValidHttpUrl(trimmedExtPreview) ? (
                    <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-2.5">
                      <div className="w-20 h-14 rounded-lg overflow-hidden bg-white border border-slate-200 shrink-0 flex items-center justify-center">
                        {canShowExtPreview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={trimmedExtPreview}
                            alt="Preview URL gambar venue"
                            onError={() =>
                              setFailedExternalUrl(trimmedExtPreview)
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon
                            className="w-5 h-5 text-slate-300"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-slate-800">
                          {canShowExtPreview
                            ? "Preview URL Gambar Eksternal"
                            : "Preview tidak dapat dimuat (URL tetap valid)"}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          {trimmedExtPreview}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] font-medium text-rose-600 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        URL harus diawali http:// atau https:// yang valid.
                      </span>
                    </p>
                  )
                ) : (
                  <p className="text-[10px] text-slate-400">
                    Masukkan URL gambar publik (http:// atau https://, maks.
                    2048 karakter).
                  </p>
                )}
              </div>
            )}

            {/* Existing Photo Status Bar on Edit Mode (with Hapus Foto & Pulihkan) */}
            {isEdit && venue.imageUrl && !photoFile && !trimmedExtPreview ? (
              removePhoto ? (
                <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5">
                  <div className="flex items-center gap-2 text-[11px] text-rose-800">
                    <Trash2
                      className="w-3.5 h-3.5 text-rose-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Foto venue saat ini akan <strong>dihapus</strong> saat
                      perubahan disimpan.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setRemovePhoto(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Pulihkan</span>
                  </button>
                </div>
              ) : (
                <div className="mt-2.5 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50 px-3 py-2">
                  <div className="w-14 h-10 rounded-lg overflow-hidden bg-slate-200 shrink-0 flex items-center justify-center">
                    {!existingImgFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={venue.imageUrl}
                        alt={`Foto saat ini ${venue.name}`}
                        onError={() => setExistingImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <ImageIcon
                        className="w-4 h-4 text-slate-400"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-semibold text-slate-700 flex items-center gap-1">
                      <ImageIcon
                        className="w-3.5 h-3.5 text-[#094cb2]"
                        aria-hidden="true"
                      />
                      <span>Foto venue saat ini tersimpan</span>
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Unggah file baru / masukkan URL untuk mengganti, atau
                      hapus foto.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={handleMarkRemovePhoto}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Hapus Foto</span>
                  </button>
                </div>
              )
            ) : null}
          </div>

          {/* Row 5: Collapsible Konfigurasi Denah Venue (denah_url + layout_zones) */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/50 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsMapSectionOpen((prev) => !prev)}
              aria-expanded={isMapSectionOpen}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Layers
                  className="w-4 h-4 text-[#094cb2] shrink-0"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Konfigurasi Denah Venue (Opsional)
                </span>
                {trimmedDenahPreview || zoneDrafts.length > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-[#094cb2]">
                    {[
                      zoneDrafts.length > 0 ? `${zoneDrafts.length} zona` : "",
                      trimmedDenahPreview ? "Gambar denah" : "",
                    ]
                      .filter(Boolean)
                      .join(" • ")}
                  </span>
                ) : null}
              </div>
              {isMapSectionOpen ? (
                <ChevronUp
                  className="w-4 h-4 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
              ) : (
                <ChevronDown
                  className="w-4 h-4 text-slate-400 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>

            {isMapSectionOpen ? (
              <div className="px-4 pb-4 pt-2 border-t border-slate-200/80 space-y-4 bg-white">
                {/* URL Gambar Denah (denah_url) */}
                <div>
                  <label
                    htmlFor="inputVenueDenahUrl"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    URL Gambar Denah (Opsional)
                  </label>
                  <div className="relative">
                    <Link2
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="inputVenueDenahUrl"
                      type="url"
                      maxLength={MAX_URL_LENGTH}
                      value={denahUrl}
                      onChange={(e) => setDenahUrl(e.target.value)}
                      disabled={isSubmitting}
                      placeholder="https://cdn.example.com/denah-stadion.png"
                      className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder:text-slate-400 text-xs rounded-xl pl-10 pr-8 py-2 focus:outline-none focus:bg-white focus:border-[#094cb2] focus:ring-1 focus:ring-[#094cb2] disabled:opacity-60"
                    />
                    {denahUrl ? (
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => setDenahUrl("")}
                        aria-label="Kosongkan URL denah"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  {trimmedDenahPreview ? (
                    isValidHttpUrl(trimmedDenahPreview) ? (
                      <div className="mt-2 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2">
                        <div className="w-16 h-11 rounded overflow-hidden border border-slate-200 bg-white shrink-0 flex items-center justify-center">
                          {canShowDenahPreview ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={trimmedDenahPreview}
                              alt="Preview gambar denah"
                              onError={() =>
                                setFailedDenahPreviewUrl(trimmedDenahPreview)
                              }
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <ImageIcon
                              className="w-4 h-4 text-slate-300"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <span className="text-[10px] text-slate-500 truncate">
                          {canShowDenahPreview
                            ? "Preview gambar denah aktif"
                            : "Preview tidak dapat dimuat (URL tetap valid)"}
                        </span>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-[11px] font-medium text-rose-600 flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          URL gambar denah harus diawali http:// atau https://
                          yang valid.
                        </span>
                      </p>
                    )
                  ) : null}
                </div>

                {/* Editor Daftar Zona Denah (layout_zones) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-700">
                        Daftar Zona Denah ({zoneDrafts.length}/
                        {MAX_LAYOUT_ZONES})
                      </span>
                      <p className="text-[10px] text-slate-400">
                        Zona dikelompokkan berdasarkan nomor baris (1–
                        {MAX_LAYOUT_ZONE_ROW}) di modal Lihat Denah.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleApplyDefaultZones}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#094cb2] border border-blue-200 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                        <span>Isi Template Standar</span>
                      </button>
                      <button
                        type="button"
                        disabled={
                          isSubmitting || zoneDrafts.length >= MAX_LAYOUT_ZONES
                        }
                        onClick={handleAddZoneRow}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Tambah Zona</span>
                      </button>
                      {zoneDrafts.length > 0 ? (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setZoneDrafts([])}
                          className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Kosongkan
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {zoneDrafts.length > 0 ? (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {zoneDrafts.map((zone, idx) => (
                        <div
                          key={zone.uid}
                          className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-200/80 bg-slate-50/70 p-2"
                        >
                          <div className="col-span-12 sm:col-span-4">
                            <input
                              type="text"
                              maxLength={100}
                              value={zone.name}
                              onChange={(e) =>
                                handleUpdateZone(
                                  zone.uid,
                                  "name",
                                  e.target.value
                                )
                              }
                              disabled={isSubmitting}
                              placeholder={`Nama Zona #${idx + 1} *`}
                              aria-label={`Nama zona ${idx + 1}`}
                              className="w-full bg-white border border-slate-200 text-slate-800 text-[11px] rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#094cb2]"
                            />
                          </div>
                          <div className="col-span-4 sm:col-span-2">
                            <input
                              type="text"
                              maxLength={30}
                              value={zone.code}
                              onChange={(e) =>
                                handleUpdateZone(
                                  zone.uid,
                                  "code",
                                  e.target.value
                                )
                              }
                              disabled={isSubmitting}
                              placeholder="Kode"
                              aria-label={`Kode zona ${idx + 1}`}
                              className="w-full bg-white border border-slate-200 text-slate-800 text-[11px] font-mono rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#094cb2]"
                            />
                          </div>
                          <div className="col-span-3 sm:col-span-1">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={2}
                              value={zone.row}
                              onChange={(e) =>
                                handleUpdateZone(
                                  zone.uid,
                                  "row",
                                  e.target.value
                                )
                              }
                              disabled={isSubmitting}
                              placeholder="Brs"
                              title="Nomor baris (1–20)"
                              aria-label={`Baris zona ${idx + 1}`}
                              className="w-full bg-white border border-slate-200 text-slate-800 text-[11px] text-center rounded-lg px-1.5 py-1.5 focus:outline-none focus:border-[#094cb2]"
                            />
                          </div>
                          <div className="col-span-5 sm:col-span-2">
                            <select
                              value={zone.color}
                              onChange={(e) =>
                                handleUpdateZone(
                                  zone.uid,
                                  "color",
                                  e.target.value
                                )
                              }
                              disabled={isSubmitting}
                              aria-label={`Warna zona ${idx + 1}`}
                              className="w-full bg-white border border-slate-200 text-slate-700 text-[11px] rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#094cb2] cursor-pointer"
                            >
                              {!VENUE_ZONE_COLOR_OPTIONS.some(
                                (opt) => opt.value === zone.color
                              ) && zone.color ? (
                                <option value={zone.color}>
                                  Kustom ({zone.color})
                                </option>
                              ) : null}
                              {VENUE_ZONE_COLOR_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="col-span-10 sm:col-span-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={10}
                              value={zone.capacity}
                              onChange={(e) =>
                                handleUpdateZone(
                                  zone.uid,
                                  "capacity",
                                  e.target.value
                                )
                              }
                              disabled={isSubmitting}
                              placeholder="Kapasitas"
                              aria-label={`Kapasitas zona ${idx + 1}`}
                              className="w-full bg-white border border-slate-200 text-slate-800 text-[11px] rounded-lg px-2 py-1.5 focus:outline-none focus:border-[#094cb2]"
                            />
                          </div>
                          <div className="col-span-2 sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleDeleteZone(zone.uid)}
                              aria-label={`Hapus zona ${idx + 1}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 py-3 text-center text-[11px] text-slate-500">
                      Belum ada zona khusus. Klik{" "}
                      <span className="font-semibold text-[#094cb2]">
                        Isi Template Standar
                      </span>{" "}
                      atau{" "}
                      <span className="font-semibold text-slate-700">
                        + Tambah Zona
                      </span>{" "}
                      untuk menyusun denah khusus venue ini.
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          {/* Modal Footer Actions */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !venueTypeId}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3366cc] hover:bg-[#073c8d] text-white font-semibold text-xs shadow-sm transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>{isEdit ? "Simpan Perubahan" : "Simpan Venue"}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

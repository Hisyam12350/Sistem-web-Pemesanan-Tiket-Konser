"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  DoorOpen,
  ExternalLink,
  ImageOff,
  Users,
  X,
} from "lucide-react";
import { formatNumberId } from "@/lib/format";
import {
  DEFAULT_VENUE_LAYOUT_ZONES,
  isValidHttpUrl,
  type VenueLayoutZone,
  type VenueListItem,
} from "@/lib/venueValidation";

interface VenueMapPreviewModalProps {
  venue: VenueListItem;
  onClose: () => void;
}

type PreviewMode = "zones" | "image";

const ZONE_COLOR_STYLES: Record<string, string> = {
  emerald: "bg-emerald-950/60 border-emerald-500/40 text-emerald-300",
  green: "bg-emerald-950/60 border-emerald-500/40 text-emerald-300",
  purple: "bg-purple-950/60 border-purple-500/40 text-purple-300",
  violet: "bg-purple-950/60 border-purple-500/40 text-purple-300",
  blue: "bg-blue-950/60 border-blue-500/40 text-blue-300",
  amber: "bg-amber-950/60 border-amber-500/40 text-amber-300",
  yellow: "bg-amber-950/60 border-amber-500/40 text-amber-300",
  rose: "bg-rose-950/60 border-rose-500/40 text-rose-300",
  red: "bg-rose-950/60 border-rose-500/40 text-rose-300",
  slate: "bg-slate-800/80 border-slate-500/40 text-slate-200",
};

function resolveZoneCardClass(color: string | null | undefined): string {
  const key = (color ?? "").trim().toLowerCase();
  return ZONE_COLOR_STYLES[key] ?? ZONE_COLOR_STYLES.blue;
}

function groupZonesByRow(
  zones: VenueLayoutZone[]
): Array<{ rowKey: number; items: VenueLayoutZone[] }> {
  const buckets = new Map<number, VenueLayoutZone[]>();
  for (const zone of zones) {
    const rowNum =
      zone.row !== null && zone.row !== undefined && zone.row > 0
        ? zone.row
        : 99;
    const list = buckets.get(rowNum) ?? [];
    list.push(zone);
    buckets.set(rowNum, list);
  }
  return Array.from(buckets.entries())
    .sort(([rowA], [rowB]) => rowA - rowB)
    .map(([rowKey, items]) => ({ rowKey, items }));
}

function resolveRowGridCols(count: number): string {
  if (count <= 1) return "grid-cols-1";
  if (count === 2) return "grid-cols-2";
  if (count === 3) return "grid-cols-2 sm:grid-cols-3";
  return "grid-cols-2 sm:grid-cols-4";
}

export function VenueMapPreviewModal({
  venue,
  onClose,
}: VenueMapPreviewModalProps) {
  const hasCustomZones =
    Array.isArray(venue.layoutZones) && venue.layoutZones.length > 0;
  const safeMapImageUrl =
    venue.mapImageUrl && isValidHttpUrl(venue.mapImageUrl)
      ? venue.mapImageUrl
      : null;
  const hasMapImage = Boolean(safeMapImageUrl);
  const hasCustomConfig = hasCustomZones || hasMapImage;

  const [previewMode, setPreviewMode] = useState<PreviewMode>(
    hasCustomZones ? "zones" : hasMapImage ? "image" : "zones"
  );
  const [mapImgFailed, setMapImgFailed] = useState(false);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const activeZones = useMemo(
    () => (hasCustomZones ? venue.layoutZones! : DEFAULT_VENUE_LAYOUT_ZONES),
    [hasCustomZones, venue.layoutZones]
  );

  const groupedRows = useMemo(
    () => groupZonesByRow(activeZones),
    [activeZones]
  );

  return (
    <div
      className="fixed inset-0 bg-[#091e42]/55 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="map-modal-venue-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-slate-200 space-y-4 my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3
              id="map-modal-venue-title"
              className="font-heading font-bold text-base text-slate-900 truncate"
            >
              Denah Tata Letak — {venue.name}
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
              <span className="font-mono text-slate-400">ID {venue.id}</span>
              <span className="text-slate-300">•</span>
              <span>{venue.venueTypeName}</span>
              {venue.capacity !== null ? (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    <Users className="w-3 h-3 text-slate-400" />
                    {formatNumberId(venue.capacity)} pax
                  </span>
                </>
              ) : null}
              {venue.gateCount !== null ? (
                <>
                  <span className="text-slate-300">•</span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    <DoorOpen className="w-3 h-3 text-slate-400" />
                    {formatNumberId(venue.gateCount)} Pintu Gerbang
                  </span>
                </>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup preview denah"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Toggle Switcher when BOTH layout_zones and denah_url exist */}
        {hasCustomZones && hasMapImage ? (
          <div
            className="flex items-center bg-slate-100 p-1 rounded-xl w-fit border border-slate-200/80"
            role="tablist"
            aria-label="Tampilan denah venue"
          >
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === "zones"}
              onClick={() => setPreviewMode("zones")}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                previewMode === "zones"
                  ? "font-semibold bg-[#094cb2] text-white shadow-xs"
                  : "font-medium text-slate-600 hover:text-slate-900"
              }`}
            >
              Skema Zona ({venue.layoutZones!.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewMode === "image"}
              onClick={() => setPreviewMode("image")}
              className={`px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                previewMode === "image"
                  ? "font-semibold bg-[#094cb2] text-white shadow-xs"
                  : "font-medium text-slate-600 hover:text-slate-900"
              }`}
            >
              Gambar Denah
            </button>
          </div>
        ) : null}

        {/* Dynamic Preview Body */}
        {previewMode === "image" && safeMapImageUrl ? (
          <div className="p-4 bg-slate-900 rounded-xl space-y-3">
            {!mapImgFailed ? (
              <div className="rounded-lg overflow-hidden bg-slate-950/70 border border-slate-700/70 flex items-center justify-center p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={safeMapImageUrl}
                  alt={`Denah ${venue.name}`}
                  onError={() => setMapImgFailed(true)}
                  className="max-h-[340px] w-auto object-contain rounded"
                />
              </div>
            ) : (
              <div className="py-10 text-center space-y-2 text-slate-400">
                <ImageOff className="w-8 h-8 mx-auto opacity-75" />
                <p className="text-xs font-medium text-slate-300">
                  Gambar denah tidak dapat dimuat
                </p>
                <p className="text-[11px] text-slate-400 break-all px-4">
                  {safeMapImageUrl}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Sumber gambar denah eksternal venue</span>
              <a
                href={safeMapImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-blue-300 hover:text-blue-200 font-semibold hover:underline"
              >
                <span>Buka Ukuran Penuh</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        ) : (
          <div className="p-5 sm:p-6 bg-slate-900 rounded-xl text-center space-y-3">
            <div className="w-full h-8 bg-blue-500/30 text-blue-300 font-mono text-xs flex items-center justify-center rounded border border-blue-400/40 tracking-wider">
              [ PANGGUNG UTAMA / STAGE ]
            </div>

            <div className="space-y-2 pt-1">
              {groupedRows.map((group) => (
                <div
                  key={group.rowKey}
                  className={`grid ${resolveRowGridCols(group.items.length)} gap-2 text-[11px] sm:text-xs`}
                >
                  {group.items.map((zone, idx) => (
                    <div
                      key={`${group.rowKey}-${idx}-${zone.name}`}
                      className={`p-3 sm:p-3.5 border rounded font-semibold flex flex-col items-center justify-center gap-1 ${resolveZoneCardClass(zone.color)}`}
                    >
                      <span className="leading-snug break-words">
                        {zone.name}
                      </span>
                      {zone.code || zone.capacity ? (
                        <div className="flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-normal opacity-85">
                          {zone.code ? (
                            <span className="font-mono px-1.5 py-0.5 rounded bg-black/25">
                              {zone.code}
                            </span>
                          ) : null}
                          {zone.capacity ? (
                            <span>{formatNumberId(zone.capacity)} pax</span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              ))}
            </div>

            <p className="text-[11px] text-slate-400 pt-2">
              {hasCustomZones
                ? `Menampilkan ${venue.layoutZones!.length} zona denah tersimpan. Denah kursi aktual per kategori dikelola pada Detail Operasional Event.`
                : "Template referensi default — klik tombol Edit pada kartu venue untuk mengatur daftar zona atau gambar denah khusus."}
            </p>
          </div>
        )}

        {/* Footer with optional live event shortcut */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 pt-1">
          {venue.activeEvent ? (
            <Link
              href={`/admin/events/${venue.activeEvent.id}?tab=seats`}
              className="inline-flex items-center gap-1.5 font-semibold text-[#094cb2] hover:text-[#073c8d] hover:underline"
            >
              <span className="truncate max-w-[260px]">
                Buka Denah Live: {venue.activeEvent.name}
              </span>
              <ArrowUpRight
                className="w-3.5 h-3.5 shrink-0"
                aria-hidden="true"
              />
            </Link>
          ) : (
            <span>
              Status denah:{" "}
              {hasCustomConfig ? (
                <strong className="text-emerald-600">
                  Denah Khusus Terkonfigurasi
                </strong>
              ) : (
                <strong className="text-slate-600">
                  Template Referensi Default
                </strong>
              )}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer self-end sm:self-auto"
          >
            Tutup Denah
          </button>
        </div>
      </div>
    </div>
  );
}

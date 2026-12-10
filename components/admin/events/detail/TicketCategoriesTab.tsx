"use client";

import { Pencil, Plus, Ticket, Trash2 } from "lucide-react";
import type { TicketCategoryItem } from "@/lib/eventDetail";
import {
  formatNumberId,
  formatRupiah,
  formatSoldPercentage,
} from "@/lib/format";

interface TicketCategoriesTabProps {
  eventId: number;
  eventName: string;
  categories: TicketCategoryItem[];
  onAddCategory: () => void;
  onEditCategory: (category: TicketCategoryItem) => void;
  onDeleteCategory: (category: TicketCategoryItem) => void;
}

const DOT_PALETTE = [
  { dot: "bg-purple-600", bar: "bg-purple-600" },
  { dot: "bg-blue-600", bar: "bg-blue-600" },
  { dot: "bg-emerald-600", bar: "bg-emerald-600" },
  { dot: "bg-amber-500", bar: "bg-amber-500" },
  { dot: "bg-indigo-600", bar: "bg-indigo-600" },
] as const;

export function TicketCategoriesTab({
  eventId,
  eventName,
  categories,
  onAddCategory,
  onEditCategory,
  onDeleteCategory,
}: TicketCategoriesTabProps) {
  let totalQuota = 0;
  let totalSold = 0;
  let totalEstimatedRevenue = 0;

  for (const cat of categories) {
    const sold = Math.max(0, cat.kuota_total - cat.kuota_tersedia);
    totalQuota += cat.kuota_total;
    totalSold += sold;
    totalEstimatedRevenue += sold * cat.harga;
  }

  return (
    <section className="space-y-6" aria-label="Kategori Tiket dan Kuota">
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {/* Header Bar */}
        <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50/50">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-heading font-bold text-slate-900">
                Kategori Tiket &amp; Kuota Alokasi
              </h2>
              <span className="font-mono text-[11px] bg-slate-200/70 text-slate-700 px-2 py-0.5 rounded">
                GET /api/ticket-categories?event_id={eventId}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Atur batasan kuota penjualan, harga per kategori, dan pantau
              persentase penyerapan kursi.
            </p>
          </div>

          <button
            type="button"
            onClick={onAddCategory}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Kategori Tiket</span>
          </button>
        </div>

        {/* Data Table or Empty State */}
        {categories.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#094cb2] mx-auto flex items-center justify-center">
              <Ticket className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h3 className="font-heading text-sm font-bold text-slate-900">
                Belum Ada Kategori Tiket
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Tambahkan minimal satu kategori tiket (misal VIP, Festival, atau
                CAT 1) agar tiket konser dapat dialokasikan dan kursi bisa
                digenerate.
              </p>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={onAddCategory}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#094cb2] hover:bg-[#0a3d8f] text-white shadow-xs transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Tambah Kategori Pertama</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[11px] tracking-wider">
                <tr>
                  <th className="py-3.5 px-6">Nama Kategori</th>
                  <th className="py-3.5 px-4">Tipe Kursi</th>
                  <th className="py-3.5 px-4">Harga Satuan</th>
                  <th className="py-3.5 px-6">Status Kuota Terjual / Total</th>
                  <th className="py-3.5 px-4 text-center">Persentase</th>
                  <th className="py-3.5 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-slate-800 bg-white">
                {categories.map((cat, idx) => {
                  const sold = Math.max(0, cat.kuota_total - cat.kuota_tersedia);
                  const remaining = Math.max(0, cat.kuota_tersedia);
                  const { percent, label, barWidth } = formatSoldPercentage(
                    sold,
                    cat.kuota_total
                  );
                  const isSoldOut = remaining === 0 && cat.kuota_total > 0;
                  const isNearlyFull = !isSoldOut && percent >= 90;
                  const palette = DOT_PALETTE[idx % DOT_PALETTE.length];

                  return (
                    <tr
                      key={cat.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="py-4 px-6 font-medium text-slate-900">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-3 h-3 rounded-full shrink-0 ${palette.dot}`}
                            aria-hidden="true"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">
                                {cat.nama_kategori}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                                ID {cat.id}
                              </span>
                            </div>
                            <span className="text-[11px] text-slate-500 block mt-0.5">
                              {cat.deskripsi_gate || "-"}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 whitespace-nowrap">
                        {cat.tipe_kursi === "standing" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            Free Standing
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                            Numbered Seating
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {cat.harga === 0 ? (
                          <span className="text-emerald-700">Gratis</span>
                        ) : (
                          formatRupiah(cat.harga)
                        )}
                      </td>

                      <td className="py-4 px-6">
                        <div className="w-full max-w-xs space-y-1.5">
                          <div className="flex justify-between gap-3 text-xs font-mono">
                            <span className="text-slate-900 font-semibold">
                              {formatNumberId(sold)} Terjual
                            </span>
                            <span className="text-slate-500">
                              {formatNumberId(cat.kuota_total)} Total Kuota
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${palette.bar}`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                          {isSoldOut ? (
                            <span className="text-[10px] text-emerald-600 font-medium block">
                              Tiket Habis Terjual (Sold Out)
                            </span>
                          ) : (
                            <span className="text-[10px] text-slate-500 block">
                              Tersisa {formatNumberId(remaining)} kuota kosong
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        {isSoldOut ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold font-mono bg-emerald-50 text-emerald-700 border border-emerald-200">
                            100% Sold Out
                          </span>
                        ) : isNearlyFull ? (
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold font-mono bg-rose-50 text-rose-700 border border-rose-200">
                            {label} (Hampir Habis)
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-bold font-mono bg-blue-50 text-blue-700 border border-blue-200">
                            {label}
                          </span>
                        )}
                      </td>

                      <td className="py-4 px-6 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEditCategory(cat)}
                          title={`Edit Kategori ${cat.nama_kategori}`}
                          aria-label={`Edit Kategori ${cat.nama_kategori}`}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-[#094cb2] hover:bg-slate-100 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat)}
                          title={`Hapus Kategori ${cat.nama_kategori}`}
                          aria-label={`Hapus Kategori ${cat.nama_kategori}`}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Summary Strip */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            Menampilkan{" "}
            <strong className="text-slate-900">
              {formatNumberId(categories.length)} Kategori Tiket
            </strong>{" "}
            terdaftar untuk {eventName}.
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono">
            <span>
              Total Estimasi Revenue:{" "}
              <strong className="text-slate-900">
                {formatRupiah(totalEstimatedRevenue)}
              </strong>
            </span>
            <span>
              Akumulasi Kuota:{" "}
              <strong className="text-slate-900">
                {formatNumberId(totalSold)} / {formatNumberId(totalQuota)} Tiket
              </strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

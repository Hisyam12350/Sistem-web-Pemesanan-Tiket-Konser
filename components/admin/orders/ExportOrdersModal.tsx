"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Info, X } from "lucide-react";
import { formatNumberId } from "@/lib/format";
import {
  buildNeedsRefundCsvContent,
  buildOrdersCsvContent,
  buildRefundRequestsCsvContent,
  getWibDateStamp,
  matchesWibDateRange,
  type AdminNeedsRefundItem,
  type AdminOrderItem,
  type AdminRefundRequestItem,
  type ExportCsvScope,
  type ExportDateRange,
} from "@/lib/orderValidation";

interface ExportOrdersModalProps {
  defaultScope: ExportCsvScope;
  orders: AdminOrderItem[];
  refundRequests: AdminRefundRequestItem[];
  needsRefundItems: AdminNeedsRefundItem[];
  onClose: () => void;
  onExported: (filename: string, rowCount: number) => void;
}

export function ExportOrdersModal({
  defaultScope,
  orders,
  refundRequests,
  needsRefundItems,
  onClose,
  onExported,
}: ExportOrdersModalProps) {
  const [scope, setScope] = useState<ExportCsvScope>(defaultScope);
  const [dateRange, setDateRange] = useState<ExportDateRange>("all");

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

  const filteredResult = useMemo(() => {
    const now = new Date();
    if (scope === "orders") {
      const items = orders.filter((item) =>
        matchesWibDateRange(item.createdAt, dateRange, now)
      );
      return { kind: "orders" as const, items, count: items.length };
    }
    if (scope === "refund-requests") {
      const items = refundRequests.filter((item) =>
        matchesWibDateRange(item.createdAt, dateRange, now)
      );
      return { kind: "refund-requests" as const, items, count: items.length };
    }
    const items = needsRefundItems.filter((item) =>
      matchesWibDateRange(item.createdAt, dateRange, now)
    );
    return { kind: "needs-refund" as const, items, count: items.length };
  }, [scope, dateRange, orders, refundRequests, needsRefundItems]);

  function handleDownloadCsv() {
    if (filteredResult.count === 0) return;

    let csvContent = "";
    let slug = "pesanan";

    if (filteredResult.kind === "orders") {
      csvContent = buildOrdersCsvContent(filteredResult.items);
      slug = "pesanan";
    } else if (filteredResult.kind === "refund-requests") {
      csvContent = buildRefundRequestsCsvContent(filteredResult.items);
      slug = "pengajuan-refund";
    } else {
      csvContent = buildNeedsRefundCsvContent(filteredResult.items);
      slug = "needs-refund";
    }

    const rangeTag =
      dateRange === "today"
        ? "hari-ini"
        : dateRange === "month"
          ? "bulan-ini"
          : "semua";
    const filename = `ovation-${slug}-${rangeTag}-${getWibDateStamp()}.csv`;

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 1000);

    onExported(filename, filteredResult.count);
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-orders-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#094cb2] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="export-orders-modal-title"
                className="text-base font-heading font-bold text-slate-900"
              >
                Export Laporan Pesanan
              </h3>
              <p className="text-[11px] text-slate-500">
                CSV UTF-8 BOM (kompatibel langsung dengan Microsoft Excel)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal export"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div>
            <label
              htmlFor="export-scope-select"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Cakupan Data
            </label>
            <select
              id="export-scope-select"
              value={scope}
              onChange={(event) =>
                setScope(event.target.value as ExportCsvScope)
              }
              className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
            >
              <option value="orders">
                Semua Pesanan Customer ({formatNumberId(orders.length)} total)
              </option>
              <option value="refund-requests">
                Pengajuan Refund Pembeli ({formatNumberId(refundRequests.length)}{" "}
                total)
              </option>
              <option value="needs-refund">
                Needs Refund / Late Payment (
                {formatNumberId(needsRefundItems.length)} total)
              </option>
            </select>
          </div>

          <div>
            <label
              htmlFor="export-range-select"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Rentang Waktu (WIB)
            </label>
            <select
              id="export-range-select"
              value={dateRange}
              onChange={(event) =>
                setDateRange(event.target.value as ExportDateRange)
              }
              className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
            >
              <option value="all">Semua Riwayat</option>
              <option value="month">Bulan Ini (WIB)</option>
              <option value="today">Hari Ini (WIB)</option>
            </select>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5 text-xs text-slate-600">
            <Info
              className="w-4 h-4 text-[#3366cc] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-0.5 leading-relaxed">
              <div>
                Siap mengunduh{" "}
                <strong className="text-slate-900">
                  {formatNumberId(filteredResult.count)} baris data
                </strong>{" "}
                dalam format <span className="font-mono">.csv</span>.
              </div>
              {filteredResult.count === 0 ? (
                <div className="text-[11px] text-amber-700 font-medium">
                  Tidak ada data pada rentang waktu ini. Ubah rentang waktu
                  untuk mengunduh berkas.
                </div>
              ) : null}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={filteredResult.count === 0}
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-[#094cb2] to-[#3366cc] hover:brightness-105 rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Unduh Berkas CSV</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

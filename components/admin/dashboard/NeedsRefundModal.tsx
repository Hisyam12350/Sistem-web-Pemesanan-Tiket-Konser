"use client";

import { useEffect } from "react";
import { ArrowUpRight, CheckCircle2, X } from "lucide-react";
import type { DashboardNeedsRefundItem } from "@/lib/dashboard";
import { formatEventDateWib, formatRupiah } from "@/lib/format";

interface NeedsRefundModalProps {
  isOpen: boolean;
  items: DashboardNeedsRefundItem[];
  onClose: () => void;
}

export function NeedsRefundModal({
  isOpen,
  items,
  onClose,
}: NeedsRefundModalProps) {
  useEffect(() => {
    if (!isOpen) return;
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
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="needs-refund-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
          <h3
            id="needs-refund-modal-title"
            className="font-heading font-bold text-base text-slate-900 flex items-center gap-2"
          >
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 shrink-0" />
            <span>
              Tinjau Pembayaran Needs Refund ({items.length} Kasus)
            </span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog tinjauan refund"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed shrink-0">
          Invoice Midtrans diterima setelah status order kadaluarsa atau
          dibatalkan (late webhook callback). Tiket tidak diterbitkan. Segera
          verifikasi dan eksekusi refund manual melalui Dashboard Midtrans:
        </p>

        <div className="space-y-3 overflow-y-auto pr-1">
          {items.length === 0 ? (
            <div className="p-6 rounded-xl bg-emerald-50/70 border border-emerald-200 text-center space-y-1.5">
              <CheckCircle2
                className="w-6 h-6 text-emerald-600 mx-auto"
                aria-hidden="true"
              />
              <div className="text-xs font-semibold text-emerald-900">
                Tidak ada transaksi Needs Refund saat ini
              </div>
              <p className="text-[11px] text-emerald-700">
                Seluruh settlement Midtrans sesuai dengan status order aktif.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.paymentId}
                className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-mono font-bold text-xs text-rose-950 truncate">
                    {item.orderCode} — {item.buyerName}
                  </div>
                  <div className="text-[11px] text-rose-700 truncate">
                    {item.eventName} &bull; {formatRupiah(item.amount)} &bull;
                    Order: {item.orderStatus}
                  </div>
                  <div className="text-[10px] text-rose-600/80 font-mono truncate">
                    {item.transactionId ? `TX: ${item.transactionId} • ` : ""}
                    {formatEventDateWib(item.createdAt)}
                  </div>
                </div>
                <a
                  href="https://dashboard.midtrans.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-rose-300 text-rose-700 text-xs font-semibold rounded-lg hover:bg-rose-50 shadow-xs shrink-0 transition-colors"
                >
                  <span>Midtrans</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            ))
          )}
        </div>

        <div className="pt-2 flex justify-end gap-2 shrink-0 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Tutup Dialog
          </button>
        </div>
      </div>
    </div>
  );
}

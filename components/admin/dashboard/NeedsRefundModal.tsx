"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  X,
} from "lucide-react";
import type { DashboardNeedsRefundItem } from "@/lib/dashboard";
import {
  formatEventDateWib,
  formatNumberId,
  formatRupiah,
} from "@/lib/format";
import { formatPaymentMethodLabel } from "@/lib/orderValidation";
import { useAdminToast } from "@/components/admin/AdminToastContext";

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
  const router = useRouter();
  const { showToast } = useAdminToast();
  const isMountedRef = useRef(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [fallbackIds, setFallbackIds] = useState<Record<number, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleClose = () => {
    setErrorMsg(null);
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && processingId === null) {
        setErrorMsg(null);
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, processingId]);

  if (!isOpen) return null;

  async function handleResolveRefund(
    paymentId: number,
    mode: "hybrid" | "manual"
  ) {
    if (processingId !== null) return;
    setErrorMsg(null);
    setProcessingId(paymentId);
    try {
      const res = await fetch(`/api/payments/${paymentId}/mark-refunded`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          refund_note:
            mode === "manual"
              ? "Ditandai selesai manual dari Dashboard Needs Refund"
              : "Refund otomatis via Midtrans API dari Dashboard",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        sessionExpired?: boolean;
        requires_manual_fallback?: boolean;
      };

      if (!isMountedRef.current) return;

      if (res.status === 401 || data.sessionExpired) {
        onClose();
        showToast(
          "Sesi Anda telah berakhir. Silakan login kembali.",
          "error"
        );
        router.replace("/login?expired=1");
        return;
      }

      if (!res.ok || !data.success) {
        if (res.status === 404 || res.status === 409) {
          router.refresh();
        }
        if (data.requires_manual_fallback) {
          setFallbackIds((prev) => ({ ...prev, [paymentId]: true }));
        }
        setErrorMsg(data.message || "Gagal memproses refund.");
        return;
      }

      showToast(data.message || "Pembayaran berhasil ditandai sebagai refunded.");
      router.refresh();
    } catch {
      if (!isMountedRef.current) return;
      setErrorMsg("Gagal menghubungi server API.");
    } finally {
      if (isMountedRef.current) {
        setProcessingId(null);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="needs-refund-modal-title"
      onClick={() => {
        if (processingId === null) handleClose();
      }}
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
            disabled={processingId !== null}
            onClick={handleClose}
            aria-label="Tutup dialog tinjauan refund"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed shrink-0">
          Invoice Midtrans diterima setelah status order kadaluwarsa atau
          dibatalkan (late webhook callback). Tiket tidak diterbitkan. Anda
          dapat mencoba refund otomatis via Midtrans API atau menandai selesai
          manual setelah memproses di Dashboard Midtrans:
        </p>

        {errorMsg ? (
          <div
            role="alert"
            className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 shrink-0"
          >
            {errorMsg}
          </div>
        ) : null}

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
            items.map((item) => {
              const isBusy = processingId === item.paymentId;
              const useManual =
                Boolean(fallbackIds[item.paymentId]) || !item.transactionId;
              return (
                <div
                  key={item.paymentId}
                  className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-bold text-xs text-rose-950 truncate">
                          {item.orderCode} — {item.buyerName}
                        </span>
                        {item.paymentMethod ? (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-rose-200 text-rose-700 shrink-0">
                            {formatPaymentMethodLabel(item.paymentMethod)}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-rose-700 truncate">
                        {item.eventName}
                        {item.totalTickets > 0
                          ? ` (${formatNumberId(item.totalTickets)} tiket)`
                          : ""}{" "}
                        &bull; {formatRupiah(item.amount)} &bull; Order:{" "}
                        {item.orderStatus}
                      </div>
                      <div className="text-[10px] text-rose-600/80 font-mono truncate">
                        {item.transactionId ? `TX: ${item.transactionId} • ` : ""}
                        {item.createdAt
                          ? formatEventDateWib(item.createdAt)
                          : "—"}
                      </div>
                    </div>
                    <a
                      href="https://dashboard.sandbox.midtrans.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-rose-300 text-rose-700 text-xs font-semibold rounded-lg hover:bg-rose-50 shadow-xs shrink-0 transition-colors"
                    >
                      <span>Midtrans</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-rose-200/70">
                    {useManual ? (
                      <button
                        type="button"
                        disabled={processingId !== null}
                        onClick={() =>
                          handleResolveRefund(item.paymentId, "manual")
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : null}
                        <span>Selesaikan Manual</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={processingId !== null}
                          onClick={() =>
                            handleResolveRefund(item.paymentId, "manual")
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          Tandai Manual
                        </button>
                        <button
                          type="button"
                          disabled={processingId !== null}
                          onClick={() =>
                            handleResolveRefund(item.paymentId, "hybrid")
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : null}
                          <span>Refund Otomatis</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="pt-2 flex items-center justify-between gap-2 shrink-0 border-t border-slate-100">
          <Link
            href="/admin/orders?tab=needs-refund"
            onClick={handleClose}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#094cb2] hover:underline"
          >
            <span>Buka Halaman Pesanan &amp; Refund</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
          <button
            type="button"
            disabled={processingId !== null}
            onClick={handleClose}
            className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
          >
            Tutup Dialog
          </button>
        </div>
      </div>
    </div>
  );
}

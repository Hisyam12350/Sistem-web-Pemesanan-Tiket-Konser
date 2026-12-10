"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { formatNumberId, formatRupiah } from "@/lib/format";
import {
  formatPaymentMethodLabel,
  MAX_ADMIN_NOTE_LENGTH,
  MAX_REFUND_REFERENCE_LENGTH,
  type AdminNeedsRefundItem,
  type AdminRefundRequestItem,
} from "@/lib/orderValidation";

export type RefundModalTarget =
  | { kind: "approve"; item: AdminRefundRequestItem }
  | { kind: "reject"; item: AdminRefundRequestItem }
  | { kind: "needs-refund"; item: AdminNeedsRefundItem };

interface RefundActionModalProps {
  target: RefundModalTarget | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onStaleNotFound?: () => void;
  onSessionExpired: () => void;
}

export function RefundActionModal({
  target,
  onClose,
  onSuccess,
  onStaleNotFound,
  onSessionExpired,
}: RefundActionModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [refundReference, setRefundReference] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsManualFallback, setNeedsManualFallback] = useState(false);
  const [manualFallbackMessage, setManualFallbackMessage] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!target) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [target, isSubmitting, onClose]);

  if (!target) return null;

  function showModalError(message: string) {
    setErrorMsg(message);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(mode: "hybrid" | "manual") {
    if (!target || isSubmitting || isStaleNotFound) return;
    setErrorMsg(null);

    if (target.kind === "reject" && adminNote.trim().length < 3) {
      showModalError("Alasan penolakan wajib diisi minimal 3 karakter.");
      return;
    }

    setIsSubmitting(true);
    try {
      let url = "";
      let method: "POST" | "PATCH" = "POST";
      let payloadBody: Record<string, unknown> = {};

      if (target.kind === "approve") {
        url = `/api/refunds/${target.item.id}/approve`;
        method = "POST";
        payloadBody = {
          mode,
          admin_note: adminNote.trim() || null,
          refund_reference: refundReference.trim() || null,
        };
      } else if (target.kind === "reject") {
        url = `/api/refunds/${target.item.id}/reject`;
        method = "POST";
        payloadBody = { admin_note: adminNote.trim() };
      } else {
        url = `/api/payments/${target.item.paymentId}/mark-refunded`;
        method = "PATCH";
        payloadBody = {
          mode,
          refund_reference: refundReference.trim() || null,
          refund_note: adminNote.trim() || null,
        };
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadBody),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        sessionExpired?: boolean;
        requires_manual_fallback?: boolean;
      };

      if (res.status === 401 || data.sessionExpired) {
        onSessionExpired();
        return;
      }

      if (!res.ok || !data.success) {
        if (res.status === 404 || res.status === 409) {
          setIsStaleNotFound(true);
          onStaleNotFound?.();
        }
        if (data.requires_manual_fallback) {
          setNeedsManualFallback(true);
          setManualFallbackMessage(
            data.message ||
              "Metode pembayaran ini perlu diproses manual melalui Dashboard Midtrans."
          );
          scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        showModalError(data.message || "Gagal memproses permintaan refund.");
        return;
      }

      onSuccess(data.message || "Refund berhasil diproses.");
    } catch {
      showModalError("Terjadi kesalahan jaringan saat menghubungi server.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const isReject = target.kind === "reject";
  const orderCode = target.item.orderCode;
  const buyerName = target.item.buyerName;
  const amount = target.item.amount;
  const txId = target.item.transactionId;
  const inputsDisabled = isSubmitting || isStaleNotFound;

  return (
    <div
      className="fixed inset-0 bg-[#091e42]/55 backdrop-blur-xs z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="refund-action-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isReject ? (
              <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <XCircle className="w-4 h-4" aria-hidden="true" />
              </div>
            ) : (
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0">
              <h3
                id="refund-action-modal-title"
                className="font-heading font-bold text-base text-slate-900 truncate"
              >
                {target.kind === "approve"
                  ? "Setujui & Proses Refund"
                  : target.kind === "reject"
                    ? "Tolak Pengajuan Refund"
                    : "Selesaikan Needs Refund"}
              </h3>
              <div className="font-mono text-[11px] text-slate-400">
                Order {orderCode}
                {target.kind === "needs-refund"
                  ? ` • Pay ID ${target.item.paymentId}`
                  : ` • Refund ID ${target.item.id}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup dialog refund"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div ref={scrollRef} className="p-6 space-y-4 overflow-y-auto">
          {/* General / Manual Error Banner */}
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          ) : null}

          {/* Midtrans Manual Fallback Guidance Banner */}
          {needsManualFallback ? (
            <div
              role="status"
              className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs text-amber-900"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle
                  className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="font-semibold">
                    Midtrans Refund API Otomatis Tidak Didukung
                  </div>
                  <p className="text-amber-800 leading-relaxed">
                    {manualFallbackMessage ||
                      "Metode pembayaran ini perlu diproses manual melalui Dashboard Midtrans."}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <a
                  href="https://dashboard.sandbox.midtrans.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-amber-900 underline hover:text-amber-700"
                >
                  <span>Buka Dashboard Midtrans</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <span className="text-[11px] text-amber-700">
                  Setelah selesai, klik &ldquo;Selesaikan Manual&rdquo;
                </span>
              </div>
            </div>
          ) : null}

          {/* Summary Box */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-slate-900">
                Order {orderCode}
              </span>
              <span className="font-mono font-bold text-[#094cb2]">
                {formatRupiah(amount)}
              </span>
            </div>
            <div className="text-slate-600">
              Pembeli:{" "}
              <span className="font-semibold text-slate-800">{buyerName}</span>
              {" • "}
              {target.item.eventName}
              {target.item.totalTickets > 0
                ? ` (${formatNumberId(target.item.totalTickets)} tiket)`
                : ""}
            </div>
            {target.kind === "needs-refund" && target.item.paymentMethod ? (
              <div className="text-[11px] text-slate-600">
                Metode Bayar:{" "}
                <span className="font-semibold text-slate-800">
                  {formatPaymentMethodLabel(target.item.paymentMethod)}
                </span>
              </div>
            ) : null}
            {txId ? (
              <div className="text-[11px] font-mono text-slate-500 truncate">
                Midtrans TX: {txId}
              </div>
            ) : null}
            {target.kind !== "needs-refund" ? (
              <div className="pt-2 mt-1.5 border-t border-slate-200 text-slate-700">
                <span className="text-[11px] text-slate-500 block mb-0.5">
                  Alasan pembeli:
                </span>
                <p className="leading-relaxed break-words">
                  &ldquo;{target.item.reason}&rdquo;
                </p>
              </div>
            ) : null}
          </div>

          {/* Inputs */}
          {!isReject ? (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="modal-refund-ref"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Nomor Referensi Refund{" "}
                  <span className="font-normal text-slate-400">
                    (opsional / untuk refund manual)
                  </span>
                </label>
                <input
                  id="modal-refund-ref"
                  type="text"
                  disabled={inputsDisabled}
                  maxLength={MAX_REFUND_REFERENCE_LENGTH}
                  value={refundReference}
                  onChange={(e) => {
                    setRefundReference(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Mis. RF-MANUAL-2026-001 atau ID transaksi Midtrans"
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/25 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <div className="flex justify-end text-[11px] font-mono text-slate-400 mt-1">
                  {refundReference.length} / {MAX_REFUND_REFERENCE_LENGTH}
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-refund-note"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Catatan Admin{" "}
                  <span className="font-normal text-slate-400">(opsional)</span>
                </label>
                <textarea
                  id="modal-refund-note"
                  rows={2}
                  disabled={inputsDisabled}
                  maxLength={MAX_ADMIN_NOTE_LENGTH}
                  value={adminNote}
                  onChange={(e) => {
                    setAdminNote(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Tambahkan catatan verifikasi atau metode pengembalian dana..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/25 focus:border-[#3366cc] resize-none disabled:bg-slate-50"
                />
                <div className="flex justify-end text-[11px] font-mono text-slate-400 mt-1">
                  {adminNote.length} / {MAX_ADMIN_NOTE_LENGTH}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label
                htmlFor="modal-reject-note"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Alasan Penolakan <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="modal-reject-note"
                rows={3}
                autoFocus
                disabled={inputsDisabled}
                maxLength={MAX_ADMIN_NOTE_LENGTH}
                value={adminNote}
                onChange={(e) => {
                  setAdminNote(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Jelaskan alasan penolakan (akan ditampilkan ke pembeli di aplikasi mobile)..."
                className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/25 focus:border-rose-500 resize-none disabled:bg-slate-50"
              />
              <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
                <span>Minimal 3 karakter</span>
                <span className="font-mono">
                  {adminNote.length} / {MAX_ADMIN_NOTE_LENGTH}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-200/80 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50"
          >
            {isStaleNotFound ? "Tutup" : "Batal"}
          </button>

          {!isStaleNotFound ? (
            isReject ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit("manual")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : null}
                <span>Tolak Pengajuan</span>
              </button>
            ) : needsManualFallback || !txId ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSubmit("manual")}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : null}
                <span>Selesaikan Manual</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSubmit("manual")}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Tandai Manual
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => handleSubmit("hybrid")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : null}
                  <span>Proses Otomatis (Midtrans)</span>
                </button>
              </>
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}

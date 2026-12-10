"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  History,
  Loader2,
  ReceiptText,
  RefreshCw,
  Ticket,
  X,
  XCircle,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import type { RefundModalTarget } from "@/components/admin/orders/RefundActionModal";
import { formatEventDateWib, formatNumberId, formatRupiah } from "@/lib/format";
import {
  formatPaymentMethodLabel,
  normalizeOrderDetailData,
  type AdminNeedsRefundItem,
  type AdminOrderItem,
  type AdminRefundRequestItem,
  type OrderDetailData,
} from "@/lib/orderValidation";

interface OrderDetailDrawerProps {
  order: AdminOrderItem;
  pendingRefundRequest: AdminRefundRequestItem | null;
  needsRefundItem: AdminNeedsRefundItem | null;
  onClose: () => void;
  onOrderMutated: () => void;
  onOpenRefundModal: (target: RefundModalTarget) => void;
}

function getOrderStatusPill(status: string) {
  if (status === "paid") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-400/30";
  }
  if (status === "pending") {
    return "bg-amber-500/20 text-amber-300 border-amber-400/30";
  }
  if (status === "cancelled") {
    return "bg-rose-500/20 text-rose-300 border-rose-400/30";
  }
  return "bg-slate-500/25 text-slate-200 border-slate-400/30";
}

function getPaymentStatusMeta(status: string, needsRefund: boolean) {
  if (needsRefund) {
    return {
      label: "Late Payment — Perlu Refund",
      className: "text-rose-700",
    };
  }
  const s = status.toLowerCase();
  if (s === "success") {
    return { label: "Lunas / Settlement", className: "text-emerald-700" };
  }
  if (s === "pending") {
    return { label: "Pending / Belum Dibayar", className: "text-amber-600" };
  }
  if (s === "refunded") {
    return { label: "Sudah Di-refund", className: "text-blue-700" };
  }
  if (s === "expired") {
    return { label: "Kedaluwarsa", className: "text-slate-600" };
  }
  return { label: "Gagal / Dibatalkan", className: "text-rose-700" };
}

function getTicketStatusBadge(status: string) {
  const s = status.toLowerCase();
  if (s === "scanned") {
    return {
      label: "Sudah Check-In",
      boxClass: "bg-blue-50/60 border-blue-200",
      codeClass: "text-blue-900",
      pillClass: "bg-blue-100 text-blue-700",
    };
  }
  if (s === "cancelled") {
    return {
      label: "Dibatalkan",
      boxClass: "bg-rose-50/50 border-rose-200",
      codeClass: "text-rose-800 line-through",
      pillClass: "bg-rose-100 text-rose-700",
    };
  }
  return {
    label: "Valid",
    boxClass: "bg-emerald-50/50 border-emerald-200",
    codeClass: "text-emerald-900",
    pillClass: "bg-emerald-100 text-emerald-700",
  };
}

export function OrderDetailDrawer({
  order,
  pendingRefundRequest,
  needsRefundItem,
  onClose,
  onOrderMutated,
  onOpenRefundModal,
}: OrderDetailDrawerProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();
  const bodyScrollRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef(true);
  const initialStatusRef = useRef(order.status);
  const initialHasNeedsRefundRef = useRef(Boolean(needsRefundItem));
  const initialHasSuccessPaymentRef = useRef(false);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [detail, setDetail] = useState<OrderDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showPaymentHistory, setShowPaymentHistory] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const isBusy = isSyncing || isCancelling;

  // Lock body scroll and listen for Escape
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isBusy) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isBusy, onClose]);

  // Initial fetch of order detail (payments, items+seats, tickets) via GET /api/payments/[id]
  useEffect(() => {
    const controller = new AbortController();

    async function loadDetail() {
      try {
        const response = await fetch(`/api/payments/${order.id}`, {
          method: "GET",
          signal: controller.signal,
        });

        const payload = (await response.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: OrderDetailData;
        };

        if (controller.signal.aborted) return;

        if (response.status === 401 || payload.sessionExpired) {
          showToast(
            "Sesi Anda telah berakhir. Silakan login kembali.",
            "error"
          );
          router.replace("/login?expired=1");
          return;
        }

        const normalized = normalizeOrderDetailData(payload.data);
        if (!response.ok || !payload.success || !normalized) {
          if (response.status === 404) {
            onOrderMutated();
          }
          setLoadError(
            payload.message || "Gagal memuat detail order dari server."
          );
          setIsLoading(false);
          return;
        }

        setDetail(normalized);
        setLoadError(null);
        setIsLoading(false);

        // Refresh parent table once if GET /api/payments/:orderId auto-synced a pending/paid/needs-refund order
        const liveHasNeedsRefund = normalized.payments.some((p) =>
          Boolean(p.needs_refund)
        );
        const needsRefundChanged =
          liveHasNeedsRefund !== initialHasNeedsRefundRef.current;
        const hasSuccessPayment = normalized.payments.some(
          (p) => p.status === "success"
        );
        const pendingSettled =
          initialStatusRef.current === "pending" &&
          !initialHasSuccessPaymentRef.current &&
          hasSuccessPayment;

        if (
          normalized.order.status_order !== initialStatusRef.current ||
          needsRefundChanged ||
          pendingSettled
        ) {
          initialStatusRef.current = normalized.order.status_order;
          initialHasNeedsRefundRef.current = liveHasNeedsRefund;
          if (hasSuccessPayment) {
            initialHasSuccessPaymentRef.current = true;
          }
          onOrderMutated();
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadError(
          "Gagal menghubungi server API. Periksa koneksi Anda lalu coba lagi."
        );
        setIsLoading(false);
      }
    }

    loadDetail();
    return () => controller.abort();
  }, [order.id, reloadNonce, router, showToast, onOrderMutated]);

  async function handleSyncMidtrans() {
    if (isBusy) return;
    setActionError(null);
    setIsSyncing(true);

    try {
      const response = await fetch(`/api/payments/${order.id}`, {
        method: "GET",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: OrderDetailData;
      };

      if (!isMountedRef.current) return;

      if (response.status === 401 || payload.sessionExpired) {
        showToast(
          "Sesi Anda telah berakhir. Silakan login kembali.",
          "error"
        );
        router.replace("/login?expired=1");
        return;
      }

      const normalized = normalizeOrderDetailData(payload.data);
      if (!response.ok || !payload.success || !normalized) {
        if (response.status === 404) {
          onOrderMutated();
        }
        setActionError(
          payload.message || "Gagal menyinkronkan status Midtrans."
        );
        bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      const prevStatus = detail?.order.status_order ?? order.status;
      const nextStatus = normalized.order.status_order;
      const prevPayments = detail?.payments ?? [];
      const nextPayments = normalized.payments;
      const paymentChanged =
        prevPayments.length !== nextPayments.length ||
        nextPayments.some((nextP, idx) => {
          const prevP = prevPayments[idx];
          return (
            !prevP ||
            prevP.id !== nextP.id ||
            prevP.status !== nextP.status ||
            Boolean(prevP.needs_refund) !== Boolean(nextP.needs_refund) ||
            (prevP.payment_method ?? null) !== (nextP.payment_method ?? null) ||
            (prevP.refund_reference ?? null) !==
              (nextP.refund_reference ?? null) ||
            (prevP.refund_note ?? null) !== (nextP.refund_note ?? null) ||
            (prevP.refunded_by_name ?? null) !==
              (nextP.refunded_by_name ?? null) ||
            (prevP.refunded_at ?? null) !== (nextP.refunded_at ?? null)
          );
        });
      const ticketsChanged =
        (detail?.tickets.length ?? 0) !== normalized.tickets.length;

      setDetail(normalized);
      setLoadError(null);
      initialStatusRef.current = nextStatus;
      if (nextStatus !== "pending") {
        setShowCancelConfirm(false);
      }
      initialHasNeedsRefundRef.current = normalized.payments.some((p) =>
        Boolean(p.needs_refund)
      );
      if (normalized.payments.some((p) => p.status === "success")) {
        initialHasSuccessPaymentRef.current = true;
      }

      if (nextStatus !== prevStatus) {
        showToast(
          `Sinkronisasi berhasil: status Order #${order.id} berubah dari ${prevStatus} menjadi ${nextStatus}.`,
          "success"
        );
        onOrderMutated();
      } else if (paymentChanged || ticketsChanged) {
        showToast(
          `Sinkronisasi Midtrans berhasil: data pembayaran & tiket Order #${order.id} telah diperbarui.`,
          "success"
        );
        onOrderMutated();
      } else {
        showToast(
          `Sinkronisasi Midtrans selesai: status Order #${order.id} tetap ${nextStatus}.`,
          "info"
        );
      }
    } catch {
      if (!isMountedRef.current) return;
      setActionError(
        "Tidak dapat terhubung ke server API saat menyinkronkan Midtrans."
      );
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      if (isMountedRef.current) {
        setIsSyncing(false);
      }
    }
  }

  async function handleConfirmCancelOrder() {
    if (isBusy) return;
    setActionError(null);
    setIsCancelling(true);

    try {
      const response = await fetch(`/api/orders/${order.id}/cancel`, {
        method: "POST",
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (!isMountedRef.current) return;

      if (response.status === 401 || payload.sessionExpired) {
        showToast(
          "Sesi Anda telah berakhir. Silakan login kembali.",
          "error"
        );
        router.replace("/login?expired=1");
        return;
      }

      if (!response.ok || !payload.success) {
        setActionError(payload.message || "Gagal membatalkan order ini.");
        setShowCancelConfirm(false);
        bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        if (response.status === 404 || response.status === 409) {
          onOrderMutated();
          if (response.status === 409) {
            setReloadNonce((n) => n + 1);
          }
        }
        return;
      }

      showToast(
        payload.message || `Order #${order.id} berhasil dibatalkan.`,
        "success"
      );
      onOrderMutated();
      onClose();
    } catch {
      if (!isMountedRef.current) return;
      setActionError(
        "Gagal menghubungi server API saat membatalkan order."
      );
      setShowCancelConfirm(false);
      bodyScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      if (isMountedRef.current) {
        setIsCancelling(false);
      }
    }
  }

  const liveStatus = detail?.order.status_order ?? order.status;
  const parsedDetailCustomerId =
    detail?.order.cutsomer_id !== undefined &&
    detail?.order.cutsomer_id !== null &&
    String(detail.order.cutsomer_id).trim() !== ""
      ? Number(detail.order.cutsomer_id)
      : Number.NaN;
  const liveCustomerId =
    Number.isSafeInteger(parsedDetailCustomerId) && parsedDetailCustomerId > 0
      ? parsedDetailCustomerId
      : order.customerId;
  const liveBuyerName = detail?.order.buyer_name?.trim() || order.buyerName;
  const liveBuyerEmail = detail?.order.buyer_email?.trim() || order.buyerEmail;
  const liveEventName = detail?.order.nama_event?.trim() || order.eventName;
  const liveEventTime = detail?.order.waktu_event ?? order.eventTime;
  const parsedDetailTickets =
    detail?.order.total_tickets !== undefined &&
    detail?.order.total_tickets !== null
      ? Number(detail.order.total_tickets)
      : Number.NaN;
  const liveTotalTickets =
    Number.isFinite(parsedDetailTickets) && parsedDetailTickets > 0
      ? Math.trunc(parsedDetailTickets)
      : order.totalTickets;

  // Prioritize surfacing any late-payment (needs_refund) or settled/refunded attempt over older/newer failed attempts
  const latestPayment =
    detail && detail.payments.length > 0
      ? (detail.payments.find((p) => Boolean(p.needs_refund)) ??
        detail.payments.find(
          (p) =>
            p.status.toLowerCase() === "refunded" ||
            p.status.toLowerCase() === "success"
        ) ??
        detail.payments[0])
      : null;
  const paymentAttemptsCount = detail?.payments.length ?? 0;
  const paymentStatusMeta = latestPayment
    ? getPaymentStatusMeta(
        latestPayment.status,
        Boolean(latestPayment.needs_refund)
      )
    : null;

  const auditedRefundPayment =
    detail?.payments.find((p) => p.status.toLowerCase() === "refunded") ??
    detail?.payments.find((p) =>
      Boolean(
        p.refund_reference ||
          p.refund_note ||
          p.refunded_at ||
          p.refunded_by_name
      )
    ) ??
    null;

  // Synthesize live Needs Refund target immediately if Midtrans auto-sync just detected a late payment,
  // and hide stale action shortcuts immediately if live sync already resolved a refund.
  const liveNeedsRefundPayment =
    detail?.payments.find((p) => Boolean(p.needs_refund)) ?? null;
  const effectiveNeedsRefundItem: AdminNeedsRefundItem | null = detail
    ? liveNeedsRefundPayment
      ? needsRefundItem &&
        needsRefundItem.paymentId === liveNeedsRefundPayment.id
        ? {
            ...needsRefundItem,
            paymentMethod:
              liveNeedsRefundPayment.payment_method?.trim() ||
              needsRefundItem.paymentMethod,
            eventName: liveEventName,
            eventTime: liveEventTime,
            totalTickets: liveTotalTickets,
          }
        : {
            paymentId: liveNeedsRefundPayment.id,
            orderId: order.id,
            orderCode: order.orderCode,
            transactionId: liveNeedsRefundPayment.transaction_id?.trim() || null,
            paymentMethod: liveNeedsRefundPayment.payment_method?.trim() || null,
            buyerName: liveBuyerName,
            buyerEmail: liveBuyerEmail,
            eventName: liveEventName,
            eventTime: liveEventTime,
            totalTickets: liveTotalTickets,
            amount: Math.max(0, Number(liveNeedsRefundPayment.amount) || 0),
            orderStatus: liveStatus,
            createdAt: liveNeedsRefundPayment.created_at || order.createdAt,
          }
      : null
    : needsRefundItem;
  const effectivePendingRefundRequest =
    pendingRefundRequest &&
    !(
      auditedRefundPayment &&
      auditedRefundPayment.status.toLowerCase() === "refunded"
    )
      ? pendingRefundRequest
      : null;

  const categoryNameById = new Map<number, string>();
  if (detail) {
    for (const item of detail.items) {
      if (item.nama_kategori) {
        categoryNameById.set(Number(item.kategori_id), item.nama_kategori);
      }
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-detail-drawer-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-[#091e42]/55 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (!isBusy) onClose();
        }}
      />

      {/* Slide-over Panel */}
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-4 sm:pl-10">
        <div className="w-screen max-w-xl bg-white shadow-2xl flex flex-col">
          {/* Drawer Dark Navy Header */}
          <div className="px-6 py-5 bg-[#091e42] text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#3366cc] text-white flex items-center justify-center font-bold font-mono text-sm shrink-0">
                #O
              </div>
              <div className="min-w-0">
                <h3
                  id="order-detail-drawer-title"
                  className="text-base font-heading font-bold text-white flex flex-wrap items-center gap-2"
                >
                  <span>Detail Order {order.orderCode}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getOrderStatusPill(
                      liveStatus
                    )}`}
                  >
                    {liveStatus}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-300 font-mono truncate">
                  GET /api/payments/{order.id}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              aria-label="Tutup drawer detail order"
              className="text-slate-300 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Drawer Scrollable Body */}
          <div
            ref={bodyScrollRef}
            className="flex-1 overflow-y-auto p-6 space-y-5 text-slate-700 text-xs"
          >
            {actionError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-xs text-rose-800"
              >
                <AlertCircle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span className="leading-relaxed">{actionError}</span>
              </div>
            ) : null}

            {/* Midtrans Gateway Card */}
            <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900 flex items-center gap-2">
                  <CreditCard
                    className="w-4 h-4 text-[#3366cc]"
                    aria-hidden="true"
                  />
                  <span>Midtrans Payment Gateway</span>
                  {paymentAttemptsCount > 1 ? (
                    <span className="text-[10px] font-mono font-normal px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-600">
                      {paymentAttemptsCount} percobaan
                    </span>
                  ) : null}
                </span>
                <span className="font-mono text-[11px] text-slate-500 truncate max-w-[220px]">
                  {latestPayment?.transaction_id ||
                    latestPayment?.midtrans_order_id ||
                    "Belum ada transaksi Midtrans"}
                </span>
              </div>

              {isLoading ? (
                <div className="grid grid-cols-2 gap-3 animate-pulse">
                  <div className="h-14 rounded-xl bg-slate-200/70" />
                  <div className="h-14 rounded-xl bg-slate-200/70" />
                </div>
              ) : loadError ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-center justify-between gap-2">
                  <span>{loadError}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoading(true);
                      setLoadError(null);
                      setReloadNonce((n) => n + 1);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 font-semibold text-amber-900 shrink-0 cursor-pointer"
                  >
                    Coba Lagi
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-400 block">
                      Metode Pembayaran
                    </span>
                    <span className="font-semibold text-slate-800">
                      {latestPayment
                        ? formatPaymentMethodLabel(latestPayment.payment_method)
                        : "Belum dipilih pembeli"}
                    </span>
                  </div>
                  <div className="bg-white p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-400 block">Status Gateway</span>
                    <span
                      className={`font-semibold ${
                        paymentStatusMeta?.className || "text-slate-600"
                      }`}
                    >
                      {paymentStatusMeta?.label || "Belum Ada Pembayaran"}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={isLoading || isBusy}
                onClick={handleSyncMidtrans}
                className="w-full py-2.5 bg-white hover:bg-slate-100 text-[#3366cc] font-semibold rounded-xl border border-[#3366cc]/30 shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isSyncing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {isSyncing
                    ? "Menyinkronkan Midtrans..."
                    : "Sync Status Midtrans"}
                </span>
              </button>

              {/* Multi-Attempt Payment History Accordion */}
              {!isLoading && detail && detail.payments.length > 1 ? (
                <div className="pt-2 border-t border-slate-200/80">
                  <button
                    type="button"
                    aria-expanded={showPaymentHistory}
                    onClick={() => setShowPaymentHistory((prev) => !prev)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-slate-900 py-1 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>
                        Riwayat Percobaan Pembayaran ({detail.payments.length})
                      </span>
                    </span>
                    {showPaymentHistory ? (
                      <ChevronUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    )}
                  </button>

                  {showPaymentHistory ? (
                    <div className="mt-2 space-y-2">
                      {detail.payments.map((pay) => {
                        const meta = getPaymentStatusMeta(
                          pay.status,
                          Boolean(pay.needs_refund)
                        );
                        return (
                          <div
                            key={pay.id}
                            className="p-2.5 rounded-xl bg-white border border-slate-200/90 text-[11px] space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono font-bold text-slate-800 inline-flex items-center gap-1.5 flex-wrap">
                                <span>
                                  Pay ID {pay.id} &bull;{" "}
                                  {formatPaymentMethodLabel(pay.payment_method)}
                                </span>
                                {latestPayment && pay.id === latestPayment.id ? (
                                  <span className="font-sans text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 text-[#3366cc] border border-blue-200">
                                    Utama
                                  </span>
                                ) : null}
                              </span>
                              <span className={`font-semibold ${meta.className}`}>
                                {meta.label}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                              <span className="font-mono truncate">
                                {pay.transaction_id ||
                                  pay.midtrans_order_id ||
                                  "Tanpa TX ID"}
                              </span>
                              <span className="font-mono font-semibold text-slate-700 shrink-0">
                                {formatRupiah(Number(pay.amount || 0))}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {pay.created_at
                                ? formatEventDateWib(pay.created_at)
                                : "—"}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Dedicated Refund Audit Card (when payment is refunded / carries audit metadata) */}
            {!isLoading && auditedRefundPayment ? (
              <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#094cb2] text-xs inline-flex items-center gap-1.5">
                    <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Audit Refund Pembayaran (Pay ID {auditedRefundPayment.id})</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#094cb2] border border-blue-200">
                    {auditedRefundPayment.status.toLowerCase() === "refunded"
                      ? "Refunded"
                      : auditedRefundPayment.status}
                  </span>
                </div>
                <div className="bg-white/90 rounded-xl border border-blue-100 p-3 space-y-1.5 text-[11px]">
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">Referensi Refund</span>
                    <span className="font-mono font-semibold text-slate-800 text-right break-all">
                      {auditedRefundPayment.refund_reference?.trim() || "—"}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">Diproses Oleh</span>
                    <span className="font-semibold text-slate-800 text-right">
                      {auditedRefundPayment.refunded_by_name?.trim() ||
                        (auditedRefundPayment.refunded_by
                          ? `Admin ID ${auditedRefundPayment.refunded_by}`
                          : "Webhook / Midtrans")}
                    </span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 shrink-0">Waktu Refund</span>
                    <span className="font-mono text-slate-700 text-right">
                      {auditedRefundPayment.refunded_at
                        ? formatEventDateWib(auditedRefundPayment.refunded_at)
                        : "—"}
                    </span>
                  </div>
                  {auditedRefundPayment.refund_note?.trim() ? (
                    <div className="pt-1.5 mt-1 border-t border-slate-100 text-slate-700">
                      <span className="text-[10px] text-slate-400 block mb-0.5">
                        Catatan Audit:
                      </span>
                      <p className="leading-relaxed break-words">
                        {auditedRefundPayment.refund_note.trim()}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Active Refund Queue Callout inside Drawer */}
            {effectivePendingRefundRequest ? (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-amber-900 text-xs">
                    Pengajuan Refund Menunggu Tinjauan (ID{" "}
                    {effectivePendingRefundRequest.id})
                  </span>
                  <span className="font-mono font-bold text-amber-900">
                    {formatRupiah(effectivePendingRefundRequest.amount)}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Alasan pembeli: &ldquo;{effectivePendingRefundRequest.reason}&rdquo;
                </p>
              </div>
            ) : effectiveNeedsRefundItem ? (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-rose-900 text-xs">
                    Transaksi Late Payment — Perlu Refund Manual (Pay ID{" "}
                    {effectiveNeedsRefundItem.paymentId})
                  </span>
                  <span className="font-mono font-bold text-rose-900">
                    {formatRupiah(effectiveNeedsRefundItem.amount)}
                  </span>
                </div>
                <p className="text-[11px] text-rose-800">
                  Dana masuk setelah order kedaluwarsa/dibatalkan. Gunakan
                  pintasan di footer untuk menyelesaikan refund.
                </p>
              </div>
            ) : null}

            {/* Informasi Pelanggan & Event */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Informasi Pelanggan &amp; Event
              </h4>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Nama Pelanggan</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {liveBuyerName}
                    {liveCustomerId ? (
                      <span className="ml-1.5 font-mono text-[11px] font-normal text-slate-400">
                        (ID {liveCustomerId})
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Email</span>
                  <span className="font-mono text-slate-800 text-right break-all">
                    {liveBuyerEmail}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">Event Konser</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {liveEventName}
                  </span>
                </div>
                {liveEventTime ? (
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 shrink-0">Jadwal Acara</span>
                    <span className="text-slate-800 text-right">
                      {formatEventDateWib(liveEventTime)}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500 shrink-0">
                    Batas Waktu Bayar
                  </span>
                  <span className="font-mono text-[11px] text-slate-700 text-right">
                    {detail?.order.batas_waktu_bayar || order.paymentDeadline
                      ? formatEventDateWib(
                          detail?.order.batas_waktu_bayar ||
                            order.paymentDeadline
                        )
                      : "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* Rincian Kategori & Kursi */}
            <div className="space-y-2.5">
              <h4 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Rincian Kategori &amp; Kursi
              </h4>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 space-y-3">
                {isLoading ? (
                  <div className="space-y-2 animate-pulse">
                    <div className="h-10 rounded-xl bg-slate-100" />
                    <div className="h-6 rounded-lg bg-slate-100" />
                  </div>
                ) : detail && detail.items.length > 0 ? (
                  <>
                    {detail.items.map((item) => {
                      const seatNumbers = Array.isArray(item.seats)
                        ? item.seats
                            .map((s) => s.nomor_kursi)
                            .filter(Boolean)
                            .join(", ")
                        : "";
                      const lineSubtotal =
                        Number(item.harga_satuan || 0) *
                        Number(item.jumlah || 0);
                      return (
                        <div
                          key={item.id}
                          className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="font-semibold text-slate-900">
                              {item.nama_kategori ||
                                `Kategori ID ${item.kategori_id}`}
                            </div>
                            <div className="text-slate-500 text-[11px]">
                              {seatNumbers
                                ? `Kursi: ${seatNumbers} (${formatNumberId(
                                    item.jumlah
                                  )} Tiket)`
                                : `${formatNumberId(item.jumlah)} Tiket`}
                            </div>
                            <div className="text-[10px] font-mono text-slate-400">
                              {formatRupiah(Number(item.harga_satuan || 0))} ×{" "}
                              {item.jumlah}
                            </div>
                          </div>
                          <div className="text-right font-mono font-semibold text-slate-900 shrink-0">
                            {formatRupiah(lineSubtotal)}
                          </div>
                        </div>
                      );
                    })}
                    <div className="flex justify-between items-center font-semibold text-slate-900 pt-1">
                      <span>Total Tagihan</span>
                      <span className="font-mono text-[#3366cc] text-sm font-bold">
                        {formatRupiah(
                          Number(
                            detail.order.total_pembayaran ?? order.totalAmount
                          )
                        )}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between items-center font-semibold text-slate-900">
                    <span>
                      {liveTotalTickets > 0
                        ? `Total Tagihan (${formatNumberId(liveTotalTickets)} tiket)`
                        : "Total Tagihan"}
                    </span>
                    <span className="font-mono text-[#3366cc] text-sm font-bold">
                      {formatRupiah(
                        Number(
                          detail?.order.total_pembayaran ?? order.totalAmount
                        )
                      )}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Daftar E-Ticket */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Daftar E-Ticket (Generated)
                </h4>
                {detail ? (
                  <span className="font-mono text-[10px] text-slate-400">
                    {formatNumberId(detail.tickets.length)} Tiket
                  </span>
                ) : null}
              </div>

              {isLoading ? (
                <div className="space-y-2 animate-pulse">
                  <div className="h-14 rounded-xl bg-slate-100" />
                  <div className="h-14 rounded-xl bg-slate-100" />
                </div>
              ) : detail && detail.tickets.length > 0 ? (
                <div className="space-y-2">
                  {detail.tickets.map((tkt) => {
                    const meta = getTicketStatusBadge(tkt.status_tiket);
                    const catName =
                      categoryNameById.get(Number(tkt.kategori_id)) ||
                      `Kategori ${tkt.kategori_id}`;
                    return (
                      <div
                        key={tkt.id}
                        className={`p-3 border rounded-xl flex items-center justify-between gap-3 ${meta.boxClass}`}
                      >
                        <div className="min-w-0">
                          <div
                            className={`font-mono font-bold text-[11px] truncate ${meta.codeClass}`}
                            title={tkt.kode_unik}
                          >
                            {tkt.kode_unik}
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {catName}
                            {tkt.nomor_kursi ? ` · Kursi ${tkt.nomor_kursi}` : ""}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${meta.pillClass}`}
                        >
                          {meta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center text-[11px] text-slate-500 flex flex-col items-center gap-1.5">
                  <Ticket className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  <span>
                    {liveStatus === "pending"
                      ? "E-Ticket akan diterbitkan otomatis setelah pembayaran Midtrans lunas."
                      : "Belum ada E-Ticket aktif untuk order ini."}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Sticky 2-Step Inline Cancel Confirmation Bar (always visible above footer) */}
          {showCancelConfirm && liveStatus === "pending" ? (
            <div
              role="alert"
              className="px-6 py-4 bg-rose-50 border-t border-rose-200 space-y-3 shrink-0"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="font-bold text-rose-900 text-xs">
                    Konfirmasi Pembatalan Order {order.orderCode}
                  </div>
                  <p className="text-[11px] text-rose-800 leading-relaxed">
                    Tindakan ini akan memanggil{" "}
                    <code className="font-mono font-semibold">
                      POST /api/orders/{order.id}/cancel
                    </code>
                    , melepaskan kursi yang terkunci, dan menutup transaksi
                    Midtrans yang menggantung.
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => setShowCancelConfirm(false)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={handleConfirmCancelOrder}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs cursor-pointer disabled:opacity-60"
                >
                  {isCancelling ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Membatalkan...</span>
                    </>
                  ) : (
                    <span>Ya, Batalkan Order</span>
                  )}
                </button>
              </div>
            </div>
          ) : null}

          {/* Contextual Drawer Footer */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              {liveStatus === "pending" ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    setActionError(null);
                    setShowCancelConfirm((prev) => !prev);
                  }}
                  className="px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Batalkan Order</span>
                </button>
              ) : null}

              {effectivePendingRefundRequest ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onOpenRefundModal({
                        kind: "approve",
                        item: effectivePendingRefundRequest,
                      })
                    }
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Setujui Refund</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onOpenRefundModal({
                        kind: "reject",
                        item: effectivePendingRefundRequest,
                      })
                    }
                    className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-xs rounded-xl transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Tolak
                  </button>
                </>
              ) : effectiveNeedsRefundItem ? (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() =>
                    onOpenRefundModal({
                      kind: "needs-refund",
                      item: effectiveNeedsRefundItem,
                    })
                  }
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Proses Needs Refund</span>
                </button>
              ) : null}
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={onClose}
              className="px-4 py-2 bg-[#3366cc] hover:brightness-105 text-white font-semibold text-xs rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50 ml-auto"
            >
              Tutup Detail
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

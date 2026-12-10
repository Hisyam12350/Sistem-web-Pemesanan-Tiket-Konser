"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Download,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { ExportOrdersModal } from "@/components/admin/orders/ExportOrdersModal";
import { OrderDetailDrawer } from "@/components/admin/orders/OrderDetailDrawer";
import {
  RefundActionModal,
  type RefundModalTarget,
} from "@/components/admin/orders/RefundActionModal";
import type { OrderStatus } from "@/lib/dashboard";
import {
  formatEventDateWib,
  formatNumberId,
  formatRupiah,
} from "@/lib/format";
import {
  formatPaymentMethodLabel,
  type AdminNeedsRefundItem,
  type AdminOrderItem,
  type AdminRefundRequestItem,
  type RefundRequestStatus,
} from "@/lib/orderValidation";

type ActiveTab = "orders" | "refund-requests" | "needs-refund";
type OrderFilterStatus = "all" | OrderStatus | "refund_needed";

interface OrdersRefundClientProps {
  orders: AdminOrderItem[];
  refundRequests: AdminRefundRequestItem[];
  needsRefundItems: AdminNeedsRefundItem[];
  partialErrors: string[];
}

const ITEMS_PER_PAGE = 10;

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

function renderOrderStatusBadge(status: OrderStatus) {
  if (status === "paid") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        paid
      </span>
    );
  }
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
        pending
      </span>
    );
  }
  if (status === "cancelled") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
        cancelled
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
      expired
    </span>
  );
}

function renderRefundStatusBadge(status: RefundRequestStatus) {
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
        <Clock className="w-3 h-3 text-amber-600" aria-hidden="true" />
        Menunggu
      </span>
    );
  }
  if (status === "approved") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3 h-3 text-emerald-600" aria-hidden="true" />
        Disetujui
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3 h-3 text-rose-600" aria-hidden="true" />
        Ditolak
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      Dibatalkan Pembeli
    </span>
  );
}

export function OrdersRefundClient({
  orders,
  refundRequests,
  needsRefundItems,
  partialErrors,
}: OrdersRefundClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useAdminToast();
  const [isRefreshing, startRefreshTransition] = useTransition();
  const refreshPendingRef = useRef(false);

  const tabParam = searchParams.get("tab");
  const activeTab: ActiveTab =
    tabParam === "orders" ||
    tabParam === "refund-requests" ||
    tabParam === "needs-refund"
      ? tabParam
      : "orders";
  const [searchQuery, setSearchQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] =
    useState<OrderFilterStatus>("all");
  const [refundStatusFilter, setRefundStatusFilter] = useState<
    "all" | RefundRequestStatus
  >("all");
  const [ordersPage, setOrdersPage] = useState(1);
  const [refundsPage, setRefundsPage] = useState(1);

  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const [modalTarget, setModalTarget] = useState<RefundModalTarget | null>(
    null
  );
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  // Notify once manual Refresh Status transition completes
  useEffect(() => {
    if (!isRefreshing && refreshPendingRef.current) {
      refreshPendingRef.current = false;
      if (partialErrors.length > 0) {
        showToast(
          "Sebagian data transaksi gagal disegarkan dari server.",
          "error"
        );
      } else {
        showToast(
          "Data pesanan & refund berhasil disinkronkan dari server.",
          "success"
        );
      }
    }
  }, [isRefreshing, partialErrors.length, showToast]);

  function handleManualRefresh() {
    if (isRefreshing) return;
    refreshPendingRef.current = true;
    startRefreshTransition(() => {
      router.refresh();
    });
  }

  const handleBackgroundRefresh = useCallback(() => {
    router.refresh();
  }, [router]);

  function handleTabChange(nextTab: ActiveTab) {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextTab === "orders") {
        url.searchParams.delete("tab");
      } else {
        url.searchParams.set("tab", nextTab);
      }
      const nextRelativeUrl = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, "", nextRelativeUrl);
    }
  }

  // Lookup maps so Orders table & Detail Drawer know active refund queues per orderId
  const pendingRefundByOrderId = useMemo(() => {
    const map = new Map<number, AdminRefundRequestItem>();
    for (const req of refundRequests) {
      if (req.status === "pending" && !map.has(req.orderId)) {
        map.set(req.orderId, req);
      }
    }
    return map;
  }, [refundRequests]);

  const needsRefundByOrderId = useMemo(() => {
    const map = new Map<number, AdminNeedsRefundItem>();
    for (const item of needsRefundItems) {
      if (!map.has(item.orderId)) {
        map.set(item.orderId, item);
      }
    }
    return map;
  }, [needsRefundItems]);

  // KPI metrics
  const kpiMetrics = useMemo(() => {
    let pendingOrders = 0;
    let paidOrders = 0;
    for (const order of orders) {
      if (order.status === "pending") pendingOrders += 1;
      else if (order.status === "paid") paidOrders += 1;
    }
    const pendingRefundCount = refundRequests.filter(
      (r) => r.status === "pending"
    ).length;
    const totalActionRequired = pendingRefundCount + needsRefundItems.length;
    return {
      totalOrders: orders.length,
      pendingOrders,
      paidOrders,
      pendingRefundCount,
      needsRefundCount: needsRefundItems.length,
      totalActionRequired,
    };
  }, [orders, refundRequests, needsRefundItems]);

  // Filtered lists
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      const hasRefundAction =
        pendingRefundByOrderId.has(order.id) ||
        needsRefundByOrderId.has(order.id);
      if (orderStatusFilter === "refund_needed") {
        if (!hasRefundAction) return false;
      } else if (
        orderStatusFilter !== "all" &&
        order.status !== orderStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        order.orderCode.toLowerCase().includes(q) ||
        `id ${order.id}`.includes(q) ||
        String(order.id).includes(q) ||
        (order.customerId ? `id ${order.customerId}`.includes(q) : false) ||
        order.buyerName.toLowerCase().includes(q) ||
        order.buyerEmail.toLowerCase().includes(q) ||
        order.eventName.toLowerCase().includes(q)
      );
    });
  }, [
    orders,
    orderStatusFilter,
    searchQuery,
    pendingRefundByOrderId,
    needsRefundByOrderId,
  ]);

  const filteredRefunds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return refundRequests.filter((req) => {
      if (refundStatusFilter !== "all" && req.status !== refundStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        req.orderCode.toLowerCase().includes(q) ||
        `order ${req.orderCode}`.toLowerCase().includes(q) ||
        `id ${req.orderId}`.includes(q) ||
        `refund id ${req.id}`.includes(q) ||
        String(req.orderId).includes(q) ||
        String(req.id).includes(q) ||
        req.buyerName.toLowerCase().includes(q) ||
        req.buyerEmail.toLowerCase().includes(q) ||
        req.eventName.toLowerCase().includes(q) ||
        req.reason.toLowerCase().includes(q) ||
        (req.transactionId || "").toLowerCase().includes(q) ||
        (req.refundReference || "").toLowerCase().includes(q)
      );
    });
  }, [refundRequests, refundStatusFilter, searchQuery]);

  const filteredNeedsRefund = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return needsRefundItems;
    return needsRefundItems.filter((item) => {
      const methodLabel = item.paymentMethod
        ? formatPaymentMethodLabel(item.paymentMethod).toLowerCase()
        : "";
      return (
        item.orderCode.toLowerCase().includes(q) ||
        `order ${item.orderCode}`.toLowerCase().includes(q) ||
        `id ${item.orderId}`.includes(q) ||
        `pay id ${item.paymentId}`.includes(q) ||
        String(item.orderId).includes(q) ||
        String(item.paymentId).includes(q) ||
        item.buyerName.toLowerCase().includes(q) ||
        item.buyerEmail.toLowerCase().includes(q) ||
        item.eventName.toLowerCase().includes(q) ||
        (item.paymentMethod || "").toLowerCase().includes(q) ||
        methodLabel.includes(q) ||
        (item.transactionId || "").toLowerCase().includes(q)
      );
    });
  }, [needsRefundItems, searchQuery]);

  // Derived safe pagination (avoids useEffect setState on filter changes)
  const ordersTotalPages = Math.max(
    1,
    Math.ceil(filteredOrders.length / ITEMS_PER_PAGE)
  );
  const safeOrdersPage = Math.min(ordersPage, ordersTotalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safeOrdersPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, safeOrdersPage]);

  const refundsTotalPages = Math.max(
    1,
    Math.ceil(filteredRefunds.length / ITEMS_PER_PAGE)
  );
  const safeRefundsPage = Math.min(refundsPage, refundsTotalPages);
  const paginatedRefunds = useMemo(() => {
    const start = (safeRefundsPage - 1) * ITEMS_PER_PAGE;
    return filteredRefunds.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredRefunds, safeRefundsPage]);

  const selectedOrder = useMemo<AdminOrderItem | null>(() => {
    if (selectedOrderId === null) return null;

    const existing = orders.find((o) => o.id === selectedOrderId);
    if (existing) return existing;

    // Fallback when GET /api/orders failed partially or an order is opened from Tab 2/3
    const refundMatch = refundRequests.find(
      (r) => r.orderId === selectedOrderId
    );
    if (refundMatch) {
      return {
        id: refundMatch.orderId,
        orderCode: refundMatch.orderCode,
        customerId: null,
        buyerName: refundMatch.buyerName,
        buyerEmail: refundMatch.buyerEmail,
        eventName: refundMatch.eventName,
        eventTime: refundMatch.eventTime,
        totalTickets: refundMatch.totalTickets,
        totalAmount: refundMatch.amount,
        status: refundMatch.status === "approved" ? "cancelled" : "paid",
        createdAt: refundMatch.createdAt,
        paymentDeadline: "",
      };
    }

    const needsRefundMatch = needsRefundItems.find(
      (n) => n.orderId === selectedOrderId
    );
    if (needsRefundMatch) {
      return {
        id: needsRefundMatch.orderId,
        orderCode: needsRefundMatch.orderCode,
        customerId: null,
        buyerName: needsRefundMatch.buyerName,
        buyerEmail: needsRefundMatch.buyerEmail,
        eventName: needsRefundMatch.eventName,
        eventTime: needsRefundMatch.eventTime,
        totalTickets: needsRefundMatch.totalTickets,
        totalAmount: needsRefundMatch.amount,
        status: needsRefundMatch.orderStatus,
        createdAt: needsRefundMatch.createdAt,
        paymentDeadline: "",
      };
    }

    return null;
  }, [orders, refundRequests, needsRefundItems, selectedOrderId]);

  return (
    <>
      <div className="flex flex-col w-full space-y-6 pb-8">
        {/* Title & Action Bar (Stitch 2c49977a) */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-slate-900 tracking-tight">
              Monitoring Pesanan, Pembayaran &amp; Refund
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Kelola transaksi tiket, sinkronisasi pembayaran Midtrans, tinjau
              pengajuan refund pembeli, dan selesaikan kasus late payment.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleManualRefresh}
              className="px-4 py-2.5 bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#3366cc] ${
                  isRefreshing ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? "Menyegarkan..." : "Refresh Status"}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              className="px-4 py-2.5 bg-[#3366cc] text-white hover:brightness-105 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Partial API Errors Banner */}
        {partialErrors.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs text-amber-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Sebagian data transaksi gagal dimuat dari API
                </div>
                <div className="text-[11px] text-amber-800/90 font-mono">
                  {partialErrors.join(" • ")}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        ) : null}

        {/* 4 Interactive KPI Summary Cards (Stitch 2c49977a) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Pesanan */}
          <button
            type="button"
            onClick={() => {
              handleTabChange("orders");
              setOrderStatusFilter("all");
              setOrdersPage(1);
            }}
            className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-blue-300 shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer"
          >
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Total Pesanan
              </p>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(kpiMetrics.totalOrders)}
              </div>
              <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">
                {formatNumberId(kpiMetrics.paidOrders)} pesanan lunas
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
              <ClipboardList className="w-6 h-6" aria-hidden="true" />
            </div>
          </button>

          {/* Card 2: Menunggu Bayar */}
          <button
            type="button"
            onClick={() => {
              handleTabChange("orders");
              setOrderStatusFilter("pending");
              setOrdersPage(1);
            }}
            className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-amber-300 shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer"
          >
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Menunggu Bayar
              </p>
              <div className="text-2xl font-heading font-bold text-amber-600 mt-1">
                {formatNumberId(kpiMetrics.pendingOrders)}
              </div>
              <span className="text-[11px] text-slate-500 font-medium mt-1 inline-block">
                Klik untuk filter pending
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-6 h-6" aria-hidden="true" />
            </div>
          </button>

          {/* Card 3: Lunas / Paid */}
          <button
            type="button"
            onClick={() => {
              handleTabChange("orders");
              setOrderStatusFilter("paid");
              setOrdersPage(1);
            }}
            className="text-left bg-white p-5 rounded-2xl border border-slate-200 hover:border-emerald-300 shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer"
          >
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Lunas / Paid
              </p>
              <div className="text-2xl font-heading font-bold text-emerald-600 mt-1">
                {formatNumberId(kpiMetrics.paidOrders)}
              </div>
              <span className="text-[11px] text-emerald-600 font-medium flex items-center gap-1 mt-1">
                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                <span>Terverifikasi Midtrans</span>
              </span>
            </div>
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
          </button>

          {/* Card 4: Perlu Refund (Combined Action Queue) */}
          <button
            type="button"
            onClick={() => {
              if (kpiMetrics.pendingRefundCount > 0) {
                handleTabChange("refund-requests");
                setRefundStatusFilter("pending");
                setRefundsPage(1);
              } else {
                handleTabChange("needs-refund");
              }
            }}
            className="text-left bg-gradient-to-br from-rose-50 to-white p-5 rounded-2xl border border-rose-200 hover:border-rose-300 shadow-card transition-all flex items-center justify-between gap-3 relative overflow-hidden cursor-pointer"
          >
            <div className="absolute -right-4 -bottom-4 w-20 h-20 bg-rose-500/10 rounded-full blur-xl pointer-events-none" />
            <div className="relative">
              <p className="text-[11px] font-semibold text-rose-600 uppercase tracking-wider">
                Perlu Refund
              </p>
              <div className="text-2xl font-heading font-bold text-rose-700 mt-1">
                {formatNumberId(kpiMetrics.totalActionRequired)}
              </div>
              <span className="text-[11px] text-rose-600 font-medium mt-1 inline-block">
                {kpiMetrics.totalActionRequired > 0
                  ? `${kpiMetrics.pendingRefundCount} pengajuan • ${kpiMetrics.needsRefundCount} late pay`
                  : "Tidak ada antrean"}
              </span>
            </div>
            <div className="relative w-12 h-12 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-sm shrink-0">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
          </button>
        </div>

        {/* Main Card with Stitch Pill Tabs + Search + Filter + Table */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          {/* Tabs & Filter Bar Header */}
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
            {/* 3 Stitch-Styled Pill Tabs */}
            <div
              role="tablist"
              aria-label="Kategori pesanan dan refund"
              className="flex flex-wrap items-center gap-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "orders"}
                onClick={() => handleTabChange("orders")}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer ${
                  activeTab === "orders"
                    ? "bg-[#3366cc] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span>Semua Pesanan</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    activeTab === "orders"
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {formatNumberId(orders.length)}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "refund-requests"}
                onClick={() => handleTabChange("refund-requests")}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer ${
                  activeTab === "refund-requests"
                    ? "bg-[#3366cc] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span>Pengajuan Refund</span>
                {kpiMetrics.pendingRefundCount > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-white">
                    {formatNumberId(kpiMetrics.pendingRefundCount)}
                  </span>
                ) : (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeTab === "refund-requests"
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {formatNumberId(refundRequests.length)}
                  </span>
                )}
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "needs-refund"}
                onClick={() => handleTabChange("needs-refund")}
                className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer ${
                  activeTab === "needs-refund"
                    ? "bg-rose-600 text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span>Needs Refund</span>
                {kpiMetrics.needsRefundCount > 0 ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeTab === "needs-refund"
                        ? "bg-white/25 text-white"
                        : "bg-rose-500 text-white"
                    }`}
                  >
                    {formatNumberId(kpiMetrics.needsRefundCount)}
                  </span>
                ) : null}
              </button>
            </div>

            {/* Search & Status Filter */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label="Cari pesanan atau refund"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setOrdersPage(1);
                    setRefundsPage(1);
                  }}
                  placeholder={
                    activeTab === "orders"
                      ? "Cari #ID Order, pembeli, event..."
                      : activeTab === "refund-requests"
                        ? "Cari #ID Order, pembeli, alasan, TX..."
                        : "Cari #ID Order, Pay ID, event, metode, pembeli..."
                  }
                  className="w-full text-xs pl-9 pr-8 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setOrdersPage(1);
                      setRefundsPage(1);
                    }}
                    aria-label="Bersihkan pencarian"
                    className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>

              {activeTab === "orders" ? (
                <select
                  aria-label="Filter status pesanan"
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value as OrderFilterStatus);
                    setOrdersPage(1);
                  }}
                  className="text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
                >
                  <option value="all">Semua Status</option>
                  <option value="pending">pending</option>
                  <option value="paid">paid</option>
                  <option value="expired">expired</option>
                  <option value="cancelled">cancelled</option>
                  <option value="refund_needed">refund_needed</option>
                </select>
              ) : activeTab === "refund-requests" ? (
                <select
                  aria-label="Filter status pengajuan refund"
                  value={refundStatusFilter}
                  onChange={(e) => {
                    setRefundStatusFilter(
                      e.target.value as "all" | RefundRequestStatus
                    );
                    setRefundsPage(1);
                  }}
                  className="text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc]"
                >
                  <option value="all">Semua Status Refund</option>
                  <option value="pending">Menunggu (pending)</option>
                  <option value="approved">Disetujui (approved)</option>
                  <option value="rejected">Ditolak (rejected)</option>
                  <option value="cancelled">Dibatalkan Pembeli</option>
                </select>
              ) : null}
            </div>
          </div>

          {/* TAB 1: SEMUA PESANAN */}
          {activeTab === "orders" ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-6">ID Order</th>
                      <th className="py-3.5 px-4">Customer</th>
                      <th className="py-3.5 px-4">Event Konser</th>
                      <th className="py-3.5 px-4 text-right">
                        Total Pembayaran
                      </th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Batas Waktu / Dibuat</th>
                      <th className="py-3.5 px-6 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {paginatedOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-6 py-12 text-center text-slate-400"
                        >
                          Tidak ada pesanan yang cocok dengan filter saat ini.
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((order) => {
                        const pendingReq = pendingRefundByOrderId.get(order.id);
                        const needsRef = needsRefundByOrderId.get(order.id);
                        const hasRefundAction = Boolean(pendingReq || needsRef);
                        const isSelected = selectedOrderId === order.id;

                        return (
                          <tr
                            key={order.id}
                            className={`transition-colors ${
                              isSelected
                                ? "bg-blue-50/40"
                                : hasRefundAction
                                  ? "bg-rose-50/20 hover:bg-rose-50/40"
                                  : "hover:bg-slate-50/80"
                            }`}
                          >
                            <td className="py-4 px-6 whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedOrderId(order.id)}
                                className={`font-mono font-bold hover:underline cursor-pointer ${
                                  hasRefundAction
                                    ? "text-rose-700"
                                    : "text-[#3366cc]"
                                }`}
                              >
                                {order.orderCode}
                              </button>
                            </td>
                            <td className="py-4 px-4">
                              <div className="font-semibold text-slate-900">
                                {order.buyerName}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {order.buyerEmail}
                                {order.customerId ? (
                                  <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                                    ID {order.customerId}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-4 px-4">
                              <div className="font-medium text-slate-900 max-w-xs truncate">
                                {order.eventName}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {formatNumberId(order.totalTickets)} Tiket
                              </div>
                            </td>
                            <td className="py-4 px-4 text-right font-mono font-semibold text-slate-900 whitespace-nowrap">
                              {formatRupiah(order.totalAmount)}
                            </td>
                            <td className="py-4 px-4 whitespace-nowrap">
                              <div className="flex flex-col items-start gap-1">
                                {renderOrderStatusBadge(order.status)}
                                {hasRefundAction ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                                    {needsRef ? "needs_refund" : "refund_pending"}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-4 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                              {order.status === "pending" ? (
                                <div className="font-medium text-amber-700">
                                  Batas:{" "}
                                  {order.paymentDeadline
                                    ? formatEventDateWib(order.paymentDeadline)
                                    : "—"}
                                </div>
                              ) : null}
                              <div className="text-slate-400">
                                Dibuat:{" "}
                                {order.createdAt
                                  ? formatEventDateWib(order.createdAt)
                                  : "—"}
                              </div>
                            </td>
                            <td className="py-4 px-6 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setSelectedOrderId(order.id)}
                                className={`px-3 py-1.5 rounded-xl font-semibold text-xs shadow-xs transition-all inline-flex items-center gap-1 cursor-pointer ${
                                  hasRefundAction
                                    ? "bg-rose-600 text-white hover:bg-rose-700"
                                    : order.status === "pending"
                                      ? "bg-[#3366cc] text-white hover:brightness-105"
                                      : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
                                }`}
                              >
                                <span>
                                  {hasRefundAction
                                    ? "Detail & Refund"
                                    : "Detail & Sync"}
                                </span>
                                <ChevronRight
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Orders Pagination Footer */}
              {filteredOrders.length > 0 ? (
                <div className="px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                  <div>
                    Menampilkan{" "}
                    <strong className="text-slate-800">
                      {formatNumberId(
                        (safeOrdersPage - 1) * ITEMS_PER_PAGE + 1
                      )}{" "}
                      -{" "}
                      {formatNumberId(
                        Math.min(
                          safeOrdersPage * ITEMS_PER_PAGE,
                          filteredOrders.length
                        )
                      )}
                    </strong>{" "}
                    dari total{" "}
                    <strong className="text-slate-800">
                      {formatNumberId(filteredOrders.length)}
                    </strong>{" "}
                    pesanan
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={safeOrdersPage <= 1}
                      onClick={() =>
                        setOrdersPage((p) => Math.max(1, p - 1))
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      Sebelumnya
                    </button>
                    {buildPaginationItems(safeOrdersPage, ordersTotalPages).map(
                      (item, idx) =>
                        item === "ellipsis" ? (
                          <span
                            key={`orders-ellipsis-${idx}`}
                            className="px-2 text-slate-400"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={item}
                            type="button"
                            aria-current={
                              safeOrdersPage === item ? "page" : undefined
                            }
                            onClick={() => setOrdersPage(item)}
                            className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                              safeOrdersPage === item
                                ? "border-[#3366cc] bg-[#3366cc] text-white"
                                : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                            }`}
                          >
                            {item}
                          </button>
                        )
                    )}
                    <button
                      type="button"
                      disabled={safeOrdersPage >= ordersTotalPages}
                      onClick={() =>
                        setOrdersPage((p) => Math.min(ordersTotalPages, p + 1))
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      Selanjutnya
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : activeTab === "refund-requests" ? (
            /* TAB 2: PENGAJUAN REFUND PEMBELI */
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      <th className="py-3.5 px-6">Order &amp; Pembeli</th>
                      <th className="py-3.5 px-4">Event &amp; Alasan</th>
                      <th className="py-3.5 px-4 text-right">Nominal</th>
                      <th className="py-3.5 px-4">Status &amp; Metode</th>
                      <th className="py-3.5 px-6 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paginatedRefunds.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-6 py-12 text-center text-slate-400"
                        >
                          Belum ada pengajuan refund pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      paginatedRefunds.map((req) => (
                        <tr
                          key={req.id}
                          className="hover:bg-slate-50/70 align-top"
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedOrderId(req.orderId)}
                                className="font-mono font-bold text-[#3366cc] hover:underline cursor-pointer"
                              >
                                {req.orderCode}
                              </button>
                              <span className="font-mono text-[10px] text-slate-400">
                                Refund ID {req.id}
                              </span>
                            </div>
                            <div className="font-semibold text-slate-800 mt-0.5">
                              {req.buyerName}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {req.buyerEmail}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-1">
                              Diajukan: {formatEventDateWib(req.createdAt)}
                            </div>
                          </td>
                          <td className="px-4 py-4 max-w-sm">
                            <div className="font-semibold text-slate-800">
                              {req.eventName}{" "}
                              <span className="font-normal text-slate-500">
                                ({formatNumberId(req.totalTickets)} tiket)
                              </span>
                            </div>
                            <p className="text-slate-600 mt-1 leading-relaxed break-words">
                              &ldquo;{req.reason}&rdquo;
                            </p>
                            {req.adminNote ? (
                              <div className="mt-1.5 text-[11px] text-slate-600 bg-slate-100 px-2.5 py-1.5 rounded-lg break-words">
                                Catatan Admin: {req.adminNote}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-4 py-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                            {formatRupiah(req.amount)}
                          </td>
                          <td className="px-4 py-4 space-y-1">
                            <div>{renderRefundStatusBadge(req.status)}</div>
                            {req.refundMethod ? (
                              <div className="text-[11px] text-slate-500 font-mono">
                                {req.refundMethod === "midtrans_api"
                                  ? "Midtrans API"
                                  : "Manual"}
                                {req.refundReference
                                  ? ` • ${req.refundReference}`
                                  : ""}
                              </div>
                            ) : null}
                            {req.processedByName ? (
                              <div className="text-[10px] text-slate-400">
                                Oleh: {req.processedByName}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            {req.status === "pending" ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModalTarget({
                                      kind: "approve",
                                      item: req,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer"
                                >
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModalTarget({
                                      kind: "reject",
                                      item: req,
                                    })
                                  }
                                  className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition-colors cursor-pointer"
                                >
                                  Tolak
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setSelectedOrderId(req.orderId)}
                                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium cursor-pointer"
                              >
                                Detail Order
                              </button>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Refunds Pagination Footer */}
              {filteredRefunds.length > 0 ? (
                <div className="px-6 py-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                  <div>
                    Menampilkan{" "}
                    <strong className="text-slate-800">
                      {formatNumberId(
                        (safeRefundsPage - 1) * ITEMS_PER_PAGE + 1
                      )}{" "}
                      -{" "}
                      {formatNumberId(
                        Math.min(
                          safeRefundsPage * ITEMS_PER_PAGE,
                          filteredRefunds.length
                        )
                      )}
                    </strong>{" "}
                    dari total{" "}
                    <strong className="text-slate-800">
                      {formatNumberId(filteredRefunds.length)}
                    </strong>{" "}
                    pengajuan refund
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      disabled={safeRefundsPage <= 1}
                      onClick={() =>
                        setRefundsPage((p) => Math.max(1, p - 1))
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      Sebelumnya
                    </button>
                    {buildPaginationItems(
                      safeRefundsPage,
                      refundsTotalPages
                    ).map((item, idx) =>
                      item === "ellipsis" ? (
                        <span
                          key={`refunds-ellipsis-${idx}`}
                          className="px-2 text-slate-400"
                        >
                          …
                        </span>
                      ) : (
                        <button
                          key={item}
                          type="button"
                          aria-current={
                            safeRefundsPage === item ? "page" : undefined
                          }
                          onClick={() => setRefundsPage(item)}
                          className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors ${
                            safeRefundsPage === item
                              ? "border-[#3366cc] bg-[#3366cc] text-white"
                              : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                          }`}
                        >
                          {item}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      disabled={safeRefundsPage >= refundsTotalPages}
                      onClick={() =>
                        setRefundsPage((p) =>
                          Math.min(refundsTotalPages, p + 1)
                        )
                      }
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                    >
                      Selanjutnya
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            /* TAB 3: NEEDS REFUND (LATE PAYMENT) */
            <div className="p-6 space-y-3">
              {filteredNeedsRefund.length === 0 ? (
                <div className="p-8 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-center space-y-1.5">
                  <CheckCircle2
                    className="w-6 h-6 text-emerald-600 mx-auto"
                    aria-hidden="true"
                  />
                  <div className="text-sm font-semibold text-emerald-900">
                    Tidak ada transaksi Needs Refund saat ini
                  </div>
                  <p className="text-xs text-emerald-700">
                    Seluruh settlement Midtrans sesuai dengan status order
                    aktif.
                  </p>
                </div>
              ) : (
                filteredNeedsRefund.map((item) => (
                  <div
                    key={item.paymentId}
                    className="p-4 rounded-2xl bg-rose-50/60 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(item.orderId)}
                          className="font-mono font-bold text-sm text-rose-950 hover:underline cursor-pointer"
                        >
                          Order {item.orderCode}
                        </button>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">
                          Pay ID {item.paymentId}
                        </span>
                        {item.paymentMethod ? (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white border border-rose-200 text-rose-700">
                            {formatPaymentMethodLabel(item.paymentMethod)}
                          </span>
                        ) : null}
                        <span className="text-xs font-semibold text-rose-800">
                          {item.buyerName} ({item.buyerEmail})
                        </span>
                      </div>
                      <div className="text-xs text-rose-900 font-medium truncate">
                        {item.eventName}
                        {item.totalTickets > 0 ? (
                          <span className="font-normal text-rose-700 ml-1">
                            ({formatNumberId(item.totalTickets)} tiket)
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs text-rose-700">
                        Nominal:{" "}
                        <span className="font-mono font-bold">
                          {formatRupiah(item.amount)}
                        </span>{" "}
                        &bull; Status Order:{" "}
                        <span className="font-semibold">
                          {item.orderStatus}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-rose-600/90 truncate">
                        {item.transactionId
                          ? `TX: ${item.transactionId} • `
                          : ""}
                        {item.createdAt
                          ? formatEventDateWib(item.createdAt)
                          : "—"}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(item.orderId)}
                        className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        Detail
                      </button>
                      <a
                        href="https://dashboard.sandbox.midtrans.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-rose-300 text-rose-700 text-xs font-semibold hover:bg-rose-50 transition-colors"
                      >
                        <span>Midtrans</span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        />
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setModalTarget({ kind: "needs-refund", item })
                        }
                        className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors cursor-pointer"
                      >
                        Proses Refund
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Bottom System Footer */}
        <footer className="bg-white border border-slate-200/70 rounded-2xl px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>
            © 2026 Ovation Ticketing System • Transaksi &amp; Refund Backoffice
          </div>
          <div className="font-mono text-slate-400">
            Endpoint: GET /api/orders, /api/refunds, /api/payments/needs-refund
          </div>
        </footer>
      </div>

      {/* Right Slide-Over Order Detail & Midtrans Sync Drawer */}
      {selectedOrder ? (
        <OrderDetailDrawer
          key={`order-drawer-${selectedOrder.id}`}
          order={selectedOrder}
          pendingRefundRequest={
            pendingRefundByOrderId.get(selectedOrder.id) ?? null
          }
          needsRefundItem={needsRefundByOrderId.get(selectedOrder.id) ?? null}
          onClose={() => setSelectedOrderId(null)}
          onOrderMutated={handleBackgroundRefresh}
          onOpenRefundModal={(target) => {
            setSelectedOrderId(null);
            setModalTarget(target);
          }}
        />
      ) : null}

      {/* Export CSV Modal */}
      {isExportModalOpen ? (
        <ExportOrdersModal
          defaultScope={activeTab}
          orders={orders}
          refundRequests={refundRequests}
          needsRefundItems={needsRefundItems}
          onClose={() => setIsExportModalOpen(false)}
          onExported={(filename, rowCount) => {
            setIsExportModalOpen(false);
            showToast(
              `Berhasil mengunduh ${filename} (${formatNumberId(
                rowCount
              )} baris).`,
              "success"
            );
          }}
        />
      ) : null}

      {/* Refund Action Modal */}
      <RefundActionModal
        key={
          modalTarget
            ? `${modalTarget.kind}-${
                modalTarget.kind === "needs-refund"
                  ? modalTarget.item.paymentId
                  : modalTarget.item.id
              }`
            : "refund-modal-closed"
        }
        target={modalTarget}
        onClose={() => setModalTarget(null)}
        onSuccess={(msg) => {
          setModalTarget(null);
          showToast(msg, "success");
          router.refresh();
        }}
        onStaleNotFound={handleBackgroundRefresh}
        onSessionExpired={() => {
          setModalTarget(null);
          showToast(
            "Sesi Anda telah berakhir. Silakan login kembali.",
            "error"
          );
          router.replace("/login?expired=1");
        }}
      />
    </>
  );
}

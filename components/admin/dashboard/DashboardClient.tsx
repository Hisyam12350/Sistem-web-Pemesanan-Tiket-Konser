"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  MapPin,
  Plus,
  ReceiptText,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import type { DashboardData, DashboardOrderRow } from "@/lib/dashboard";
import {
  formatEventDateWib,
  formatExecutiveDateWib,
  formatNumberId,
  formatRupiah,
} from "@/lib/format";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { NeedsRefundModal } from "@/components/admin/dashboard/NeedsRefundModal";

type OrderFilter = "all" | "paid" | "pending" | "needs-refund";

interface DashboardClientProps {
  data: DashboardData;
  user: SessionUser;
}

function renderStatusBadge(status: DashboardOrderRow["status"]) {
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
        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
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
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
      expired
    </span>
  );
}

export function DashboardClient({ data, user }: DashboardClientProps) {
  const [activeFilter, setActiveFilter] = useState<OrderFilter>("all");
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const { showToast } = useAdminToast();

  const filteredOrders = useMemo(() => {
    const matched = data.recentOrders.filter((order) => {
      if (activeFilter === "all") return true;
      if (activeFilter === "needs-refund") return order.isNeedsRefund;
      return order.status === activeFilter;
    });
    return matched.slice(0, 5);
  }, [data.recentOrders, activeFilter]);

  const headerTimestamp = useMemo(
    () => formatExecutiveDateWib(data.fetchedAtIso),
    [data.fetchedAtIso]
  );

  const hasNeedsRefund = data.metrics.needsRefundCount > 0;

  function handleFilterChange(nextFilter: OrderFilter, label: string) {
    setActiveFilter(nextFilter);
    showToast(`Filter tabel diterapkan: ${label}`);
  }

  return (
    <>
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Executive Header Row */}
        <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-card flex flex-col md:flex-row md:items-center md:justify-between gap-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="absolute -right-16 -top-16 w-56 h-56 bg-blue-50/60 rounded-full blur-2xl pointer-events-none"
          />

          <div className="relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 text-[#094cb2] text-[11px] font-bold border border-blue-100">
                <span className="w-1.5 h-1.5 rounded-full bg-[#094cb2] animate-pulse" />
                Executive Console
              </span>
              {headerTimestamp ? (
                <span className="text-xs text-slate-400 font-medium">
                  {headerTimestamp}
                </span>
              ) : null}
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight font-heading">
              Selamat Datang,{" "}
              <span className="text-[#094cb2]">
                {user.role === "SuperAdmin"
                  ? "Ovation Executive"
                  : user.username}
              </span>
            </h1>

            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Monitor performa operasional multi-event, kepatuhan settlement
              Midtrans, dan analitik tiket konser terpusat.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative z-10">
            <div className="hidden lg:flex flex-col text-right pr-2">
              <span className="text-[11px] font-bold text-slate-700 flex items-center justify-end gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    data.apiHealth === "connected"
                      ? "bg-emerald-500"
                      : data.apiHealth === "partial"
                        ? "bg-amber-500"
                        : "bg-rose-500"
                  }`}
                />
                Backend &amp; Midtrans API
              </span>
              <span
                className={`text-[10px] font-mono ${
                  data.apiHealth === "connected"
                    ? "text-emerald-600"
                    : data.apiHealth === "partial"
                      ? "text-amber-600"
                      : "text-rose-600"
                }`}
              >
                {data.apiHealth === "connected"
                  ? `Terhubung • Latensi ${data.apiLatencyMs}ms`
                  : data.apiHealth === "partial"
                    ? `Koneksi Parsial • ${data.apiLatencyMs}ms`
                    : "Koneksi API terganggu"}
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                showToast(
                  "Form pendaftaran Event Konser baru akan tersedia pada tahap slicing Manajemen Event.",
                  "info"
                )
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#094cb2] hover:bg-[#073c8d] text-white text-xs sm:text-sm font-semibold transition-all shadow-md shadow-blue-700/20 active:scale-[0.98] cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" aria-hidden="true" />
              <span>Buat Event Konser</span>
            </button>
          </div>
        </div>

        {/* Partial API Warning Banner (only if any endpoint failed) */}
        {data.partialErrors.length > 0 ? (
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
                Sebagian data gagal dimuat dari server API:
              </span>{" "}
              <span className="font-mono text-[11px]">
                {data.partialErrors.join(", ")}
              </span>
            </div>
          </div>
        ) : null}

        {/* Alert Strip Ringkas: Needs Refund */}
        {hasNeedsRefund && !isBannerDismissed ? (
          <div
            role="alert"
            className="bg-rose-50/90 border border-rose-200/90 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="text-xs leading-relaxed">
                <span className="font-bold text-rose-900">
                  Perhatian: Ada {data.metrics.needsRefundCount} Transaksi
                  Terindikasi Needs Refund
                </span>
                <span className="text-rose-700 hidden md:inline ml-1">
                  — Dana diterima Midtrans pasca sesi checkout kadaluarsa. Tiket
                  tidak terbit.
                </span>
                <span className="ml-2 font-mono text-[10px] bg-rose-200/70 text-rose-900 px-1.5 py-0.5 rounded font-semibold">
                  GET /api/payments/needs-refund
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => setIsRefundModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs shadow-xs transition-colors cursor-pointer"
              >
                <span>Tinjau {data.metrics.needsRefundCount} Kasus</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBannerDismissed(true);
                  showToast("Peringatan Needs Refund ditutup sementara.");
                }}
                title="Tutup pemberitahuan"
                aria-label="Tutup pemberitahuan Needs Refund"
                className="text-rose-400 hover:text-rose-700 p-1.5 rounded-md hover:bg-rose-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* ==================== BENTO ROW 1: 4 HORIZONTAL KPI METRIC CARDS ==================== */}
        <section
          aria-label="Ringkasan Metrik Utama"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
        >
          {/* Card 1: Total Event Aktif */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-card hover:border-blue-300 transition-all group flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Event Aktif
                </span>
                <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#094cb2] flex items-center justify-center group-hover:scale-105 transition-transform">
                  <Calendar className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="text-3xl font-extrabold text-slate-900 font-heading">
                {formatNumberId(data.metrics.activeEventsCount)}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
              <span className="text-slate-600 font-medium truncate">
                {data.metrics.upcomingCount} upcoming &bull;{" "}
                {data.metrics.ongoingCount} ongoing
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded shrink-0">
                GET /api/events
              </span>
            </div>
          </div>

          {/* Card 2: Total Pesanan Lunas */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-card hover:border-emerald-300 transition-all group flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Pesanan Lunas
                </span>
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div className="text-3xl font-extrabold text-slate-900 font-heading">
                {formatNumberId(data.metrics.paidOrdersCount)}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
              <span className="text-emerald-700 font-medium flex items-center gap-1.5 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                Status: paid
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded shrink-0">
                GET /api/orders
              </span>
            </div>
          </div>

          {/* Card 3: Total Pendapatan Tiket */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-card hover:border-blue-300 transition-all group flex flex-col justify-between h-full">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Total Pendapatan Tiket
                </span>
                <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center group-hover:scale-105 transition-transform">
                  <CircleDollarSign className="w-4 h-4" aria-hidden="true" />
                </div>
              </div>
              <div
                className="text-2xl sm:text-[26px] font-extrabold text-slate-900 font-heading tracking-tight truncate"
                title={formatRupiah(data.metrics.totalRevenue)}
              >
                {formatRupiah(data.metrics.totalRevenue)}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
              <span className="text-slate-600 font-medium truncate">
                Akumulasi order paid
              </span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded shrink-0">
                total_pembayaran
              </span>
            </div>
          </div>

          {/* Card 4: Needs Refund Alert Metric */}
          <button
            type="button"
            onClick={() => setIsRefundModalOpen(true)}
            className={`text-left w-full h-full flex flex-col justify-between rounded-2xl p-5 shadow-card transition-all group cursor-pointer ${
              hasNeedsRefund
                ? "bg-gradient-to-b from-white to-rose-50/30 border border-rose-200 hover:border-rose-300"
                : "bg-white border border-slate-200/80 hover:border-emerald-300"
            }`}
          >
            <div className="w-full">
              <div className="flex items-center justify-between mb-3">
                <span
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    hasNeedsRefund ? "text-rose-700" : "text-slate-500"
                  }`}
                >
                  Needs Refund
                </span>
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform ${
                    hasNeedsRefund
                      ? "bg-rose-100 text-rose-700"
                      : "bg-emerald-50 text-emerald-600"
                  }`}
                >
                  {hasNeedsRefund ? (
                    <AlertCircle className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  )}
                </div>
              </div>

              <div className="flex items-baseline gap-2 flex-wrap">
                <div
                  className={`text-3xl font-extrabold font-heading ${
                    hasNeedsRefund ? "text-rose-700" : "text-slate-900"
                  }`}
                >
                  {formatNumberId(data.metrics.needsRefundCount)}
                </div>
                {hasNeedsRefund ? (
                  <span className="text-xs font-semibold text-rose-600 bg-rose-100 px-2 py-0.5 rounded-full">
                    Perlu Tindakan Segera
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    Semua Aman
                  </span>
                )}
              </div>
            </div>

            <div
              className={`w-full mt-3 pt-3 border-t flex items-center justify-between text-xs gap-2 ${
                hasNeedsRefund ? "border-rose-100" : "border-slate-100"
              }`}
            >
              <span
                className={`font-medium truncate ${
                  hasNeedsRefund ? "text-rose-800" : "text-slate-600"
                }`}
              >
                Refund Midtrans
              </span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                  hasNeedsRefund
                    ? "text-rose-500 bg-rose-50"
                    : "text-slate-400 bg-slate-50"
                }`}
              >
                needs-refund
              </span>
            </div>
          </button>
        </section>

        {/* ==================== BENTO ROW 2: ASYMMETRICAL 8:4 GRID ==================== */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN (8 Cols): 5 PESANAN TERBARU & QUICK FILTERS */}
          <section className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-card flex flex-col overflow-hidden">
            {/* Table Header & Quick Filters */}
            <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2 className="font-heading font-bold text-base text-slate-900">
                    5 Pesanan Terbaru
                  </h2>
                  <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-2 py-0.5 rounded border border-slate-100">
                    GET /api/orders
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pantau arus tiket yang baru diproses dan status payment
                  gateway
                </p>
              </div>

              {/* Quick Filter Pills */}
              <div
                className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-lg text-xs self-start sm:self-auto border border-slate-200/60"
                role="tablist"
                aria-label="Filter status pesanan terbaru"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === "all"}
                  onClick={() => handleFilterChange("all", "SEMUA")}
                  className={`px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                    activeFilter === "all"
                      ? "font-semibold bg-white text-[#094cb2] shadow-xs"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === "paid"}
                  onClick={() => handleFilterChange("paid", "PAID")}
                  className={`px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                    activeFilter === "paid"
                      ? "font-semibold bg-white text-[#094cb2] shadow-xs"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Paid
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === "pending"}
                  onClick={() => handleFilterChange("pending", "PENDING")}
                  className={`px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                    activeFilter === "pending"
                      ? "font-semibold bg-white text-[#094cb2] shadow-xs"
                      : "font-medium text-slate-600 hover:text-slate-900"
                  }`}
                >
                  Pending
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === "needs-refund"}
                  onClick={() =>
                    handleFilterChange("needs-refund", "NEEDS REFUND")
                  }
                  className={`px-2.5 py-1 rounded-md text-xs transition-all cursor-pointer ${
                    activeFilter === "needs-refund"
                      ? "font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-xs"
                      : "font-medium text-rose-600 hover:text-rose-800"
                  }`}
                >
                  Refund ({data.metrics.needsRefundCount})
                </button>
              </div>
            </div>

            {/* Table Responsive Container */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 px-4 font-semibold">ID Order</th>
                    <th className="py-3 px-4 font-semibold">Pembeli</th>
                    <th className="py-3 px-4 font-semibold">Event Konser</th>
                    <th className="py-3 px-4 font-semibold text-right">
                      Total Tagihan
                    </th>
                    <th className="py-3 px-4 font-semibold text-center">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 px-4 text-center">
                        <div className="inline-flex flex-col items-center gap-1.5 text-slate-400">
                          <ReceiptText
                            className="w-6 h-6 text-slate-300"
                            aria-hidden="true"
                          />
                          <p className="font-semibold text-slate-600">
                            Belum ada transaksi untuk filter ini
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Pesanan tiket konser yang masuk akan tampil otomatis
                            di sini.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => {
                      const isExpired = order.status === "expired";
                      const isRefundRow = order.isNeedsRefund;

                      return (
                        <tr
                          key={order.id}
                          className={`transition-colors ${
                            isRefundRow
                              ? "hover:bg-rose-50/50"
                              : "hover:bg-blue-50/40"
                          }`}
                        >
                          <td
                            className={`py-3.5 px-4 font-mono font-semibold whitespace-nowrap ${
                              isRefundRow
                                ? "text-rose-800"
                                : isExpired
                                  ? "text-slate-400"
                                  : order.status === "paid"
                                    ? "text-[#094cb2]"
                                    : "text-slate-800"
                            }`}
                          >
                            {order.orderCode}
                          </td>

                          <td className="py-3.5 px-4">
                            <div
                              className={`font-medium ${
                                isExpired ? "text-slate-600" : "text-slate-800"
                              }`}
                            >
                              {order.buyerName}
                            </div>
                            {isRefundRow ? (
                              <div className="text-[10px] text-rose-600 font-semibold flex items-center gap-1">
                                <span className="w-1 h-1 rounded-full bg-rose-500" />
                                needs-refund Midtrans
                              </div>
                            ) : (
                              <div className="text-[10px] text-slate-400 truncate max-w-[180px]">
                                {order.buyerEmail}
                              </div>
                            )}
                          </td>

                          <td
                            className={`py-3.5 px-4 font-medium max-w-[210px] truncate ${
                              isExpired ? "text-slate-500" : "text-slate-700"
                            }`}
                            title={order.eventName}
                          >
                            {order.eventName}
                          </td>

                          <td
                            className={`py-3.5 px-4 font-semibold text-right whitespace-nowrap ${
                              isExpired ? "text-slate-500" : "text-slate-900"
                            }`}
                          >
                            {formatRupiah(order.totalAmount)}
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {renderStatusBadge(order.status)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Table Bottom Status Bar */}
            <div className="p-3.5 bg-slate-50 border-t border-slate-100 text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
              <span>
                Menampilkan {filteredOrders.length} transaksi terbaru dari{" "}
                <strong className="text-slate-700">
                  {formatNumberId(data.metrics.totalOrdersCount)} total pesanan
                </strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  showToast(
                    "Modul Arsip Pesanan & Refund segera hadir pada tahap slicing berikutnya."
                  )
                }
                className="font-semibold text-[#094cb2] hover:text-[#073c8d] flex items-center gap-1 transition-colors cursor-pointer"
              >
                <span>Buka Seluruh Arsip Pesanan</span>
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>

          {/* RIGHT COLUMN (4 Cols): DAFTAR KONSER MENDATANG */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-card flex flex-col overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h2 className="font-heading font-bold text-base text-slate-900 truncate">
                    Konser Mendatang
                  </h2>
                  <span className="text-[10px] font-mono text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 shrink-0">
                    GET /api/events
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      "Modul Kelola Event Konser segera hadir pada tahap slicing berikutnya."
                    )
                  }
                  className="text-xs font-semibold text-[#094cb2] hover:text-[#073c8d] transition-colors shrink-0 cursor-pointer"
                >
                  Kelola Event
                </button>
              </div>

              {/* Event List Rows */}
              <div className="divide-y divide-slate-100 p-2">
                {data.upcomingConcerts.length === 0 ? (
                  <div className="py-10 px-4 text-center space-y-1.5">
                    <Calendar
                      className="w-6 h-6 text-slate-300 mx-auto"
                      aria-hidden="true"
                    />
                    <p className="text-xs font-semibold text-slate-600">
                      Belum ada konser aktif
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Event dengan status upcoming atau ongoing akan tampil di
                      sini.
                    </p>
                  </div>
                ) : (
                  data.upcomingConcerts.map((concert) => (
                    <div
                      key={concert.id}
                      className="p-3 rounded-xl hover:bg-slate-50 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3
                            className="font-semibold text-xs text-slate-900 truncate"
                            title={concert.name}
                          >
                            {concert.name}
                          </h3>
                          <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                            <MapPin
                              className="w-3 h-3 text-slate-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate" title={concert.location}>
                              {concert.location}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {formatEventDateWib(concert.eventTime)}
                          </div>
                        </div>

                        {concert.isSoldOut ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            sold out
                          </span>
                        ) : concert.status === "ongoing" ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                            ongoing
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200 shrink-0">
                            upcoming
                          </span>
                        )}
                      </div>

                      {concert.hasCategories ? (
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                            <span>
                              {formatNumberId(concert.soldTickets)} /{" "}
                              {formatNumberId(concert.totalQuota)} Tiket
                            </span>
                            <span
                              className={`font-semibold ${
                                concert.isSoldOut
                                  ? "text-emerald-600"
                                  : "text-blue-600"
                              }`}
                            >
                              {concert.soldPercentLabel} Terjual
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-1.5 rounded-full transition-all ${
                                concert.isSoldOut
                                  ? "bg-emerald-500"
                                  : "bg-blue-600"
                              }`}
                              style={{ width: `${concert.soldBarWidth}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400 italic">
                          Kategori tiket belum dikonfigurasi
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Bottom Card Action */}
              <div className="p-3 bg-slate-50/70 border-t border-slate-100 text-center">
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      "Form pendaftaran konser baru segera hadir pada tahap slicing Manajemen Event."
                    )
                  }
                  className="text-xs font-semibold text-[#094cb2] hover:text-[#073c8d] transition-colors cursor-pointer"
                >
                  + Daftarkan Konser Baru
                </button>
              </div>
            </div>
          </aside>
        </div>

        {/* Executive Footer */}
        <footer className="pt-6 pb-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
          <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
            <span className="font-semibold text-slate-700">
              Ovation Ticketing System
            </span>
            <span>&bull;</span>
            <span>Portal Internal Eksekutif</span>
          </div>
          <div className="font-mono text-[11px] text-slate-400 bg-white px-3 py-1 rounded-md border border-slate-200">
            Endpoint: /api/events, /api/orders, /api/payments/needs-refund
          </div>
        </footer>
      </main>

      {/* Modal Needs Refund Preview */}
      <NeedsRefundModal
        isOpen={isRefundModalOpen}
        items={data.needsRefundItems}
        onClose={() => setIsRefundModalOpen(false)}
      />
    </>
  );
}

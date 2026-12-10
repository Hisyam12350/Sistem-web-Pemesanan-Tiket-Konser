"use client";

import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  QrCode,
  ShieldAlert,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  formatEventDateWib,
  formatShortDateWib,
  formatTimeWithSecondsWib,
} from "@/lib/format";
import type {
  CheckInRejectReason,
  CheckInResultState,
} from "@/lib/scannerTypes";

const REJECT_REASON_LABEL: Record<CheckInRejectReason, string> = {
  wrong_event: "Salah Event",
  order_not_paid: "Order Belum Lunas",
  pending_refund: "Pending Refund",
  already_scanned: "Duplikat / Sudah Dipindai",
  ticket_inactive: "Tiket Tidak Aktif",
  event_not_open: "Event Tidak Aktif",
  window_not_open: "Check-In Belum Dibuka",
  window_closed: "Check-In Sudah Ditutup",
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  pending: "Menunggu Pembayaran",
  cancelled: "Dibatalkan",
  refund_needed: "Perlu Refund",
  refunded: "Sudah Direfund",
  expired: "Kedaluwarsa",
  failed: "Gagal",
};

interface ScanValidationCardProps {
  result: CheckInResultState;
}

export function ScanValidationCard({ result }: ScanValidationCardProps) {
  const isSuccess = result.kind === "success";
  const isDuplicate = result.kind === "duplicate";
  const isRejected = result.kind === "rejected";
  const isIdle = result.kind === "idle";

  const containerClasses = isSuccess
    ? "bg-emerald-50/80 border-2 border-emerald-300"
    : isDuplicate
      ? "bg-amber-50/90 border-2 border-amber-300"
      : isRejected
        ? "bg-rose-50/90 border-2 border-rose-300"
        : "bg-white border-2 border-slate-200";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${containerClasses} rounded-2xl shadow-card p-6 space-y-5 transition-colors duration-200`}
    >
      {/* Top Status Badge & Timestamp */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {isSuccess ? (
          <span className="px-3 py-1 rounded-full text-xs font-extrabold tracking-wide bg-emerald-600 text-white inline-flex items-center gap-1.5 shadow-xs">
            <Check className="w-4 h-4" strokeWidth={2.75} aria-hidden="true" />
            <span>CHECK-IN BERHASIL</span>
          </span>
        ) : isDuplicate ? (
          <span className="px-3 py-1 rounded-full text-xs font-extrabold tracking-wide bg-amber-600 text-white inline-flex items-center gap-1.5 shadow-xs">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>DUPLIKAT / SUDAH DIPINDAI</span>
          </span>
        ) : isRejected ? (
          <span className="px-3 py-1 rounded-full text-xs font-extrabold tracking-wide bg-rose-600 text-white inline-flex items-center gap-1.5 shadow-xs">
            <XCircle className="w-4 h-4" aria-hidden="true" />
            <span>
              {result.httpStatus === 429
                ? "BATAS SCAN TERCAPAI (429)"
                : "TIKET DITOLAK"}
            </span>
          </span>
        ) : (
          <span className="px-3 py-1 rounded-full text-xs font-bold tracking-wide bg-slate-100 text-slate-600 border border-slate-200 inline-flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-[#3366cc]" aria-hidden="true" />
            <span>SIAP MEMINDAI TIKET</span>
          </span>
        )}

        {result.timestampIso ? (
          <span
            className={`font-mono text-xs font-semibold px-2.5 py-1 rounded-lg border ${
              isSuccess
                ? "text-emerald-800 bg-emerald-100 border-emerald-200"
                : isDuplicate
                  ? "text-amber-900 bg-amber-100 border-amber-200"
                  : "text-rose-800 bg-rose-100 border-rose-200"
            }`}
          >
            {formatTimeWithSecondsWib(result.timestampIso)}
          </span>
        ) : (
          <span className="font-mono text-[11px] text-slate-400">
            Menunggu scan...
          </span>
        )}
      </div>

      {/* Main Content Card */}
      {isIdle ? (
        <div className="bg-slate-50/80 rounded-xl border border-dashed border-slate-300 p-6 text-center space-y-2">
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#3366cc] mx-auto flex items-center justify-center">
            <QrCode className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-sm font-heading font-bold text-slate-800">
            Arahkan QR Code atau Ketik Kode Tiket
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            Hasil validasi instan dari server (Valid, Double Entry, Event Salah,
            atau Belum Lunas) akan langsung muncul di panel ini.
          </p>
        </div>
      ) : (
        <div
          className={`bg-white rounded-xl border p-4 space-y-3.5 ${
            isSuccess
              ? "border-emerald-200/80"
              : isDuplicate
                ? "border-amber-200"
                : "border-rose-200"
          }`}
        >
          {/* Ticket Code Row */}
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
              Kode Tiket
            </span>
            <span className="font-mono text-base sm:text-lg font-bold text-slate-900 tracking-tight break-all">
              {result.ticket?.kode_unik || result.attemptedCode || "—"}
            </span>
          </div>

          {/* Duplicate First-Scan Audit Callout (409 Double Entry) */}
          {isDuplicate ? (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/90 text-xs text-amber-900 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                <span>{result.message}</span>
              </div>
              <div className="text-[11px] text-amber-800 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span>
                  Pertama dipindai:{" "}
                  <strong className="font-mono">
                    {result.scannedAt
                      ? `${formatTimeWithSecondsWib(result.scannedAt)} (${formatShortDateWib(result.scannedAt)})`
                      : "Waktu tidak tercatat"}
                  </strong>
                </span>
                {result.scannedByName ? (
                  <span className="inline-flex items-center gap-1">
                    <UserCheck className="w-3 h-3" aria-hidden="true" />
                    <span>
                      Oleh: <strong>{result.scannedByName}</strong>
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Rejected Message Box */}
          {isRejected ? (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
              <ShieldAlert
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="font-bold leading-snug">{result.message}</div>
                  {result.reason ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                      {REJECT_REASON_LABEL[result.reason]}
                    </span>
                  ) : null}
                </div>

                {result.reason === "wrong_event" && result.ticketEventName ? (
                  <div className="p-2 rounded-lg bg-white/80 border border-rose-200/80 text-[11px] text-rose-900 space-y-0.5">
                    <div>
                      Event asli tiket:{" "}
                      <strong className="font-semibold">
                        {result.ticketEventName}
                      </strong>
                    </div>
                    {result.ticketEventTime ? (
                      <div className="inline-flex items-center gap-1 text-rose-700 font-mono text-[10px]">
                        <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>{formatEventDateWib(result.ticketEventTime)}</span>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {result.reason === "order_not_paid" && result.orderStatus ? (
                  <div className="text-[11px] text-rose-800">
                    Status order saat ini:{" "}
                    <strong className="font-semibold">
                      {ORDER_STATUS_LABEL[result.orderStatus.toLowerCase()] ||
                        result.orderStatus}
                    </strong>
                  </div>
                ) : null}

                {result.httpStatus ? (
                  <div className="text-[10px] font-mono text-rose-700/80">
                    HTTP {result.httpStatus} • Validasi Server API
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}

          {/* Ticket Holder / Category / Seat Grid (when ticket metadata available) */}
          {result.ticket ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Nama Pemegang
                </span>
                <span className="font-semibold text-slate-900 text-sm mt-0.5 block truncate">
                  {result.ticket.buyer_name || "—"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Kategori Tiket
                </span>
                <span className="font-semibold text-[#094cb2] text-sm mt-0.5 block truncate">
                  {result.ticket.nama_kategori || "—"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-slate-400 font-medium block">
                  Nomor Kursi
                </span>
                <span className="font-mono font-bold text-slate-800 text-sm mt-0.5 block">
                  {result.ticket.nomor_kursi || "Standing"}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Compact State Indicator Legend Strip (Stitch 2dfaa0e1) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[11px] font-semibold text-slate-500">
          Indikator Status Penolakan:
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
            <span>Duplikat / Sudah Discan</span>
          </span>
          <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            <span>Salah Event / Belum Lunas</span>
          </span>
        </div>
      </div>
    </div>
  );
}

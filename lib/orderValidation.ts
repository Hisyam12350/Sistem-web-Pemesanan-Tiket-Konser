import type { OrderStatus } from "@/lib/dashboard";
import { formatEventDateWib } from "@/lib/format";

export const MAX_PG_INT = 2_147_483_647;
export const MAX_ADMIN_NOTE_LENGTH = 500;
export const MAX_REFUND_REFERENCE_LENGTH = 120;

export type RefundRequestStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "cancelled";

export type PaymentStatus =
  | "pending"
  | "success"
  | "expired"
  | "failed"
  | "refunded";

export type TicketStatus = "active" | "scanned" | "cancelled";

export type ExportCsvScope = "orders" | "refund-requests" | "needs-refund";
export type ExportDateRange = "all" | "today" | "month";

export interface AdminOrderItem {
  id: number;
  orderCode: string;
  customerId: number | null;
  buyerName: string;
  buyerEmail: string;
  eventName: string;
  eventTime: string | null;
  totalTickets: number;
  totalAmount: number;
  status: OrderStatus;
  createdAt: string;
  paymentDeadline: string;
}

export interface AdminRefundRequestItem {
  id: number;
  orderId: number;
  orderCode: string;
  paymentId: number | null;
  transactionId: string | null;
  buyerName: string;
  buyerEmail: string;
  eventName: string;
  eventTime: string | null;
  totalTickets: number;
  amount: number;
  reason: string;
  status: RefundRequestStatus;
  refundMethod: "midtrans_api" | "manual" | null;
  refundReference: string | null;
  adminNote: string | null;
  processedByName: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface AdminNeedsRefundItem {
  paymentId: number;
  orderId: number;
  orderCode: string;
  transactionId: string | null;
  paymentMethod: string | null;
  buyerName: string;
  buyerEmail: string;
  eventName: string;
  eventTime: string | null;
  totalTickets: number;
  amount: number;
  orderStatus: OrderStatus;
  createdAt: string;
}

export interface OrdersRefundPageData {
  orders: AdminOrderItem[];
  refundRequests: AdminRefundRequestItem[];
  needsRefundItems: AdminNeedsRefundItem[];
  partialErrors: string[];
}

export interface OrderDetailItemSeat {
  id: number;
  nomor_kursi: string;
  status_kursi: string;
}

export interface OrderDetailLineItem {
  id: number;
  order_id: number;
  kategori_id: number;
  jumlah: number;
  harga_satuan: number;
  nama_kategori: string | null;
  seats: OrderDetailItemSeat[];
}

export interface OrderDetailPayment {
  id: number;
  order_id: number;
  transaction_id: string | null;
  payment_method: string | null;
  amount: number;
  status: PaymentStatus | string;
  snap_token?: string | null;
  redirect_url?: string | null;
  midtrans_order_id?: string | null;
  needs_refund: boolean;
  created_at: string;
  refunded_at?: string | null;
  refunded_by?: number | null;
  refunded_by_name?: string | null;
  refund_reference?: string | null;
  refund_note?: string | null;
}

export interface OrderDetailTicket {
  id: number;
  order_id: number;
  kategori_id: number;
  seat_id: number | null;
  nomor_kursi: string | null;
  kode_unik: string;
  status_tiket: TicketStatus | string;
  created_at: string;
}

export interface OrderDetailData {
  order: {
    id: number;
    cutsomer_id: number | null;
    total_pembayaran: number;
    status_order: OrderStatus;
    batas_waktu_bayar: string;
    created_at: string;
    buyer_name?: string | null;
    buyer_email?: string | null;
    event_id?: number | string | null;
    nama_event?: string | null;
    waktu_event?: string | null;
    total_tickets?: number | null;
  };
  items: OrderDetailLineItem[];
  payments: OrderDetailPayment[];
  tickets: OrderDetailTicket[];
}

export function normalizeOrderDetailData(
  raw: unknown
): OrderDetailData | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Partial<OrderDetailData>;
  if (!record.order || typeof record.order !== "object") return null;

  const items: OrderDetailLineItem[] = Array.isArray(record.items)
    ? record.items
        .map((item) => ({
          ...item,
          id: Number(item.id),
          order_id: Number(item.order_id),
          kategori_id: Number(item.kategori_id),
          jumlah: Math.max(0, Math.trunc(Number(item.jumlah) || 0)),
          harga_satuan: Number(item.harga_satuan) || 0,
          seats: Array.isArray(item.seats) ? item.seats : [],
        }))
        .filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    : [];

  const payments: OrderDetailPayment[] = Array.isArray(record.payments)
    ? record.payments
        .map((pay) => ({
          ...pay,
          id: Number(pay.id),
          order_id: Number(pay.order_id),
          amount: Math.max(0, Number(pay.amount) || 0),
          status: typeof pay.status === "string" ? pay.status : "",
          needs_refund: Boolean(pay.needs_refund),
        }))
        .filter((pay) => Number.isSafeInteger(pay.id) && pay.id > 0)
    : [];

  const tickets: OrderDetailTicket[] = Array.isArray(record.tickets)
    ? record.tickets
        .map((tkt) => ({
          ...tkt,
          id: Number(tkt.id),
          order_id: Number(tkt.order_id),
          kategori_id: Number(tkt.kategori_id),
          status_tiket:
            typeof tkt.status_tiket === "string" ? tkt.status_tiket : "",
        }))
        .filter((tkt) => Number.isSafeInteger(tkt.id) && tkt.id > 0)
    : [];

  return {
    order: {
      ...record.order,
      id: Number(record.order.id),
      total_pembayaran: Math.max(0, Number(record.order.total_pembayaran) || 0),
    },
    items,
    payments,
    tickets,
  };
}

/**
 * Pure integer display format matching Stitch (#1048) without fabricated prefixes.
 */
export function formatOrderId(orderId: number): string {
  return `#${orderId}`;
}

/**
 * Format raw payment method slug into readable Indonesian/gateway label.
 */
export function formatPaymentMethodLabel(method?: string | null): string {
  const m = typeof method === "string" ? method.toLowerCase().trim() : "";
  if (!m || m === "midtrans_snap") return "Midtrans Snap";
  if (m === "bank_transfer") return "Transfer Bank (VA)";
  if (m === "echannel") return "Mandiri Bill (VA)";
  if (m === "gopay") return "GoPay";
  if (m === "qris") return "QRIS";
  if (m === "shopeepay") return "ShopeePay";
  if (m === "dana") return "DANA";
  if (m === "ovo") return "OVO";
  if (m === "permata") return "Permata VA";
  if (m === "credit_card") return "Kartu Kredit";
  if (m === "cstore") return "Minimarket (Indomaret/Alfamart)";
  return m
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Deterministic UTC+7 (WIB) date range filter for CSV export.
 */
export function matchesWibDateRange(
  isoDate: string | null | undefined,
  range: ExportDateRange,
  now: Date = new Date()
): boolean {
  if (range === "all") return true;
  if (!isoDate) return false;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return false;

  const targetWib = new Date(target.getTime() + WIB_OFFSET_MS);
  const nowWib = new Date(now.getTime() + WIB_OFFSET_MS);

  const sameYear = targetWib.getUTCFullYear() === nowWib.getUTCFullYear();
  const sameMonth = targetWib.getUTCMonth() === nowWib.getUTCMonth();
  if (range === "month") {
    return sameYear && sameMonth;
  }
  return (
    sameYear && sameMonth && targetWib.getUTCDate() === nowWib.getUTCDate()
  );
}

/**
 * Format current WIB date as YYYYMMDD for clean export filenames.
 */
export function getWibDateStamp(now: Date = new Date()): string {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS);
  const y = wib.getUTCFullYear();
  const m = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const d = String(wib.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

/**
 * RFC 4180 CSV cell escaping with spreadsheet formula-injection neutralization
 * (prefixes leading =, +, -, @, tab, newline, or carriage return with a single quote).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  if (/^[\t\r\n]/.test(str) || /^\s*[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvDocument(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  // UTF-8 BOM ensures Excel opens Indonesian characters & currency cleanly
  return `\uFEFF${lines.join("\r\n")}`;
}

export function buildOrdersCsvContent(orders: AdminOrderItem[]): string {
  const headers = [
    "ID Order",
    "ID Pembeli",
    "Nama Pembeli",
    "Email Pembeli",
    "Event Konser",
    "Jumlah Tiket",
    "Total Pembayaran (IDR)",
    "Status Order",
    "Batas Waktu Bayar (WIB)",
    "Dibuat (WIB)",
  ];
  const rows = orders.map((order) => [
    order.id,
    order.customerId ?? "",
    order.buyerName,
    order.buyerEmail,
    order.eventName,
    order.totalTickets,
    order.totalAmount,
    order.status,
    order.paymentDeadline ? formatEventDateWib(order.paymentDeadline) : "",
    order.createdAt ? formatEventDateWib(order.createdAt) : "",
  ]);
  return toCsvDocument(headers, rows);
}

export function buildRefundRequestsCsvContent(
  requests: AdminRefundRequestItem[]
): string {
  const headers = [
    "ID Refund",
    "ID Order",
    "Nama Pembeli",
    "Email Pembeli",
    "Event Konser",
    "Jumlah Tiket",
    "Nominal Refund (IDR)",
    "Status Refund",
    "Alasan Pembeli",
    "Metode Refund",
    "Referensi Refund",
    "Midtrans TX ID",
    "Catatan Admin",
    "Diproses Oleh",
    "Diajukan (WIB)",
    "Diproses (WIB)",
  ];
  const rows = requests.map((req) => [
    req.id,
    req.orderId,
    req.buyerName,
    req.buyerEmail,
    req.eventName,
    req.totalTickets,
    req.amount,
    req.status,
    req.reason,
    req.refundMethod ?? "",
    req.refundReference ?? "",
    req.transactionId ?? "",
    req.adminNote ?? "",
    req.processedByName ?? "",
    req.createdAt ? formatEventDateWib(req.createdAt) : "",
    req.processedAt ? formatEventDateWib(req.processedAt) : "",
  ]);
  return toCsvDocument(headers, rows);
}

export function buildNeedsRefundCsvContent(
  items: AdminNeedsRefundItem[]
): string {
  const headers = [
    "ID Pembayaran",
    "ID Order",
    "Nama Pembeli",
    "Email Pembeli",
    "Event Konser",
    "Jumlah Tiket",
    "Metode Pembayaran",
    "Nominal (IDR)",
    "Status Order",
    "Midtrans TX ID",
    "Waktu Transaksi (WIB)",
  ];
  const rows = items.map((item) => [
    item.paymentId,
    item.orderId,
    item.buyerName,
    item.buyerEmail,
    item.eventName,
    item.totalTickets,
    item.paymentMethod ? formatPaymentMethodLabel(item.paymentMethod) : "",
    item.amount,
    item.orderStatus,
    item.transactionId ?? "",
    item.createdAt ? formatEventDateWib(item.createdAt) : "",
  ]);
  return toCsvDocument(headers, rows);
}

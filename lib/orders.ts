import { getApiBaseUrl } from "@/lib/auth";
import type { NeedsRefundRecord, OrderStatus } from "@/lib/dashboard";
import {
  formatOrderId,
  type AdminNeedsRefundItem,
  type AdminOrderItem,
  type AdminRefundRequestItem,
  type OrdersRefundPageData,
  type RefundRequestStatus,
} from "@/lib/orderValidation";

export type {
  AdminNeedsRefundItem,
  AdminOrderItem,
  AdminRefundRequestItem,
  OrdersRefundPageData,
  RefundRequestStatus,
};

interface RawOrderRow {
  id: number | string;
  cutsomer_id?: number | string | null;
  total_pembayaran: number | string;
  status_order: OrderStatus;
  batas_waktu_bayar: string;
  created_at: string;
  buyer_name?: string | null;
  buyer_email?: string | null;
  nama_event?: string | null;
  waktu_event?: string | null;
  total_tickets?: number | null;
}

interface RawRefundRow {
  id: number | string;
  order_id: number | string;
  payment_id?: number | string | null;
  transaction_id?: string | null;
  buyer_name?: string | null;
  buyer_email?: string | null;
  nama_event?: string | null;
  waktu_event?: string | null;
  total_tickets?: number | null;
  amount: number | string;
  reason: string;
  status: RefundRequestStatus;
  refund_method?: "midtrans_api" | "manual" | null;
  refund_reference?: string | null;
  admin_note?: string | null;
  processed_by_name?: string | null;
  processed_at?: string | null;
  created_at: string;
}

async function fetchAuthedJson<T>(
  path: string,
  token: string
): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const res = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      return { ok: false, data: null, error: `${path} (${res.status})` };
    }

    const payload = (await res.json()) as {
      success?: boolean;
      data?: T;
      message?: string;
    };
    if (!payload.success || payload.data === undefined) {
      return {
        ok: false,
        data: null,
        error: payload.message || `${path} respons tidak valid`,
      };
    }

    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, data: null, error: `${path} tidak dapat dihubungi` };
  }
}

function parseSafeNumber(raw: unknown, fallback = 0): number {
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function parseOptionalPositiveInt(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export async function getOrdersRefundPageData(
  token: string
): Promise<OrdersRefundPageData> {
  const [ordersRes, refundsRes, needsRefundRes] = await Promise.all([
    fetchAuthedJson<RawOrderRow[]>("/api/orders", token),
    fetchAuthedJson<RawRefundRow[]>("/api/refunds", token),
    fetchAuthedJson<NeedsRefundRecord[]>("/api/payments/needs-refund", token),
  ]);

  const partialErrors: string[] = [];
  if (!ordersRes.ok) {
    if (ordersRes.error) partialErrors.push(ordersRes.error);
  } else if (!Array.isArray(ordersRes.data)) {
    partialErrors.push("/api/orders format data tidak valid");
  }

  if (!refundsRes.ok) {
    if (refundsRes.error) partialErrors.push(refundsRes.error);
  } else if (!Array.isArray(refundsRes.data)) {
    partialErrors.push("/api/refunds format data tidak valid");
  }

  if (!needsRefundRes.ok) {
    if (needsRefundRes.error) partialErrors.push(needsRefundRes.error);
  } else if (!Array.isArray(needsRefundRes.data)) {
    partialErrors.push("/api/payments/needs-refund format data tidak valid");
  }

  const orders: AdminOrderItem[] = Array.isArray(ordersRes.data)
    ? ordersRes.data
        .map((row) => {
          const id = Number(row.id);
          const customerId = parseOptionalPositiveInt(row.cutsomer_id);
          return {
            id,
            orderCode: formatOrderId(id),
            customerId,
            buyerName:
              row.buyer_name?.trim() ||
              (customerId ? `ID ${customerId}` : "Pelanggan"),
            buyerEmail: row.buyer_email?.trim() || "—",
            eventName: row.nama_event?.trim() || "Event Konser",
            eventTime: row.waktu_event || null,
            totalTickets: Math.max(0, Math.trunc(parseSafeNumber(row.total_tickets))),
            totalAmount: Math.max(0, parseSafeNumber(row.total_pembayaran)),
            status: row.status_order,
            createdAt: row.created_at,
            paymentDeadline: row.batas_waktu_bayar,
          };
        })
        .filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    : [];

  const refundRequests: AdminRefundRequestItem[] = Array.isArray(
    refundsRes.data
  )
    ? refundsRes.data
        .map((row) => {
          const id = Number(row.id);
          const orderId = Number(row.order_id);
          return {
            id,
            orderId,
            orderCode: formatOrderId(orderId),
            paymentId: parseOptionalPositiveInt(row.payment_id),
            transactionId: row.transaction_id?.trim() || null,
            buyerName: row.buyer_name?.trim() || "Pelanggan",
            buyerEmail: row.buyer_email?.trim() || "—",
            eventName: row.nama_event?.trim() || "Event Konser",
            eventTime: row.waktu_event || null,
            totalTickets: Math.max(0, Math.trunc(parseSafeNumber(row.total_tickets))),
            amount: Math.max(0, parseSafeNumber(row.amount)),
            reason: row.reason || "",
            status: row.status,
            refundMethod: row.refund_method || null,
            refundReference: row.refund_reference?.trim() || null,
            adminNote: row.admin_note?.trim() || null,
            processedByName: row.processed_by_name?.trim() || null,
            processedAt: row.processed_at || null,
            createdAt: row.created_at,
          };
        })
        .filter(
          (item) =>
            Number.isSafeInteger(item.id) &&
            item.id > 0 &&
            Number.isSafeInteger(item.orderId) &&
            item.orderId > 0
        )
    : [];

  const needsRefundItems: AdminNeedsRefundItem[] = Array.isArray(
    needsRefundRes.data
  )
    ? needsRefundRes.data
        .map((row) => {
          const paymentId = Number(row.id);
          const orderId = Number(row.order_id);
          const customerId = parseOptionalPositiveInt(row.cutsomer_id);
          return {
            paymentId,
            orderId,
            orderCode: formatOrderId(orderId),
            transactionId: row.transaction_id?.trim() || null,
            paymentMethod: row.payment_method?.trim() || null,
            buyerName:
              row.username?.trim() ||
              (customerId ? `ID ${customerId}` : "Pelanggan"),
            buyerEmail: row.email?.trim() || "—",
            eventName: row.nama_event?.trim() || "Event Konser",
            eventTime: row.waktu_event || null,
            totalTickets: Math.max(
              0,
              Math.trunc(parseSafeNumber(row.total_tickets))
            ),
            amount: Math.max(0, parseSafeNumber(row.amount)),
            orderStatus: row.status_order,
            createdAt: row.created_at,
          };
        })
        .filter(
          (item) =>
            Number.isSafeInteger(item.paymentId) &&
            item.paymentId > 0 &&
            Number.isSafeInteger(item.orderId) &&
            item.orderId > 0
        )
    : [];

  return {
    orders,
    refundRequests,
    needsRefundItems,
    partialErrors,
  };
}

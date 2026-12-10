import { cache } from "react";
import { getApiBaseUrl } from "@/lib/auth";

export type EventStatus = "upcoming" | "ongoing" | "completed" | "cancelled";
export type OrderStatus = "pending" | "paid" | "expired" | "cancelled";
export type ApiHealthStatus = "connected" | "partial" | "disconnected";

export interface EventRecord {
  id: number;
  nama_event: string;
  lokasi: string | null;
  waktu_event: string;
  banner_url: string | null;
  status: EventStatus;
  venue_id: number | null;
  genre_id: number | null;
  deskripsi: string | null;
  detail_lokasi: string | null;
  created_at?: string;
  venues?: {
    id: number;
    nama_venue: string;
    alamat: string;
    kota: string | null;
    kapasitas: number | null;
    venue_type_id: number;
  } | null;
  genres?: {
    id: number;
    nama_genre: string;
  } | null;
}

export interface OrderRecord {
  id: number | string;
  cutsomer_id: number | string | null;
  total_pembayaran: string | number;
  status_order: OrderStatus;
  batas_waktu_bayar: string;
  created_at: string;
  buyer_name?: string | null;
  buyer_email?: string | null;
  event_id?: number | string | null;
  nama_event?: string | null;
  waktu_event?: string | null;
  total_tickets?: number;
}

export interface TicketCategoryRecord {
  id: number;
  event_id: number;
  nama_kategori: string;
  harga: string | number;
  kuota_total: number;
  kuota_tersedia: number;
}

export interface NeedsRefundRecord {
  id: number | string;
  order_id: number | string;
  transaction_id: string | null;
  payment_method?: string | null;
  amount: string | number;
  status: string;
  created_at: string;
  status_order: OrderStatus;
  cutsomer_id: number | string | null;
  username: string | null;
  email: string | null;
  event_id?: number | string | null;
  nama_event?: string | null;
  waktu_event?: string | null;
  total_tickets?: number | null;
}

export interface UserSummaryRecord {
  id: number;
  username: string;
  email: string;
  role: string;
}

interface OrderDetailApiPayload {
  order: OrderRecord;
  items: Array<{
    id: number | string;
    kategori_id: number | string;
    jumlah: number;
    harga_satuan: string | number;
    nama_kategori?: string | null;
  }>;
}

export interface DashboardOrderRow {
  id: number;
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  eventName: string;
  totalAmount: number;
  status: OrderStatus;
  isNeedsRefund: boolean;
  createdAt: string;
}

export interface DashboardUpcomingConcert {
  id: number;
  name: string;
  location: string;
  eventTime: string;
  status: EventStatus;
  isSoldOut: boolean;
  totalQuota: number;
  soldTickets: number;
  soldPercent: number;
  soldPercentLabel: string;
  soldBarWidth: number;
  hasCategories: boolean;
}

export interface DashboardNeedsRefundItem {
  paymentId: number;
  orderId: number;
  orderCode: string;
  buyerName: string;
  buyerEmail: string;
  eventName: string;
  totalTickets: number;
  paymentMethod: string | null;
  amount: number;
  transactionId: string | null;
  orderStatus: OrderStatus;
  createdAt: string;
}

export interface DashboardData {
  metrics: {
    activeEventsCount: number;
    upcomingCount: number;
    ongoingCount: number;
    paidOrdersCount: number;
    totalOrdersCount: number;
    totalRevenue: number;
    needsRefundCount: number;
  };
  recentOrders: DashboardOrderRow[];
  upcomingConcerts: DashboardUpcomingConcert[];
  needsRefundItems: DashboardNeedsRefundItem[];
  apiHealth: ApiHealthStatus;
  apiLatencyMs: number;
  fetchedAtIso: string;
  partialErrors: string[];
}

interface ApiEnvelope<T> {
  success?: boolean;
  data?: T;
  message?: string;
}

async function fetchBackendJson<T>(
  path: string,
  token?: string
): Promise<{ ok: boolean; data: T | null; error?: string }> {
  try {
    const headers: HeadersInit = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      return {
        ok: false,
        data: null,
        error: `${path} (${response.status})`,
      };
    }

    const payload = (await response.json()) as ApiEnvelope<T>;
    if (!payload.success || payload.data === undefined) {
      return {
        ok: false,
        data: null,
        error: payload.message || `${path} respons tidak valid`,
      };
    }

    return { ok: true, data: payload.data };
  } catch {
    return {
      ok: false,
      data: null,
      error: `${path} tidak dapat dihubungi`,
    };
  }
}

/**
 * Per-request memoized fetcher for GET /api/payments/needs-refund so AdminLayoutGate
 * and AdminDashboardPage share a single Express API request instead of double-fetching.
 */
const fetchNeedsRefundMemoized = cache(async (token: string) => {
  return fetchBackendJson<NeedsRefundRecord[]>(
    "/api/payments/needs-refund",
    token
  );
});

const fetchPendingRefundRequestsMemoized = cache(async (token: string) => {
  return fetchBackendJson<Array<{ id: number | string }>>(
    "/api/refunds?status=pending",
    token
  );
});

/**
 * Lightweight count fetcher used in AdminLayout for the persistent sidebar refund badge
 * (gabungan needs_refund late payments + pengajuan refund pending dari customer).
 */
export async function getNeedsRefundCount(token: string): Promise<number> {
  const [lateRes, pendingRes] = await Promise.all([
    fetchNeedsRefundMemoized(token),
    fetchPendingRefundRequestsMemoized(token),
  ]);
  const lateCount =
    lateRes.ok && Array.isArray(lateRes.data) ? lateRes.data.length : 0;
  const pendingCount =
    pendingRes.ok && Array.isArray(pendingRes.data)
      ? pendingRes.data.length
      : 0;
  return lateCount + pendingCount;
}

/**
 * Aggregate live operational metrics, recent orders, upcoming concerts, and needs-refund
 * alerts from the Express backend in parallel on the server.
 */
export async function getDashboardData(token: string): Promise<DashboardData> {
  const startedAt = Date.now();

  const [eventsRes, ordersRes, refundRes, categoriesRes] =
    await Promise.all([
      fetchBackendJson<EventRecord[]>("/api/events"),
      fetchBackendJson<OrderRecord[]>("/api/orders", token),
      fetchNeedsRefundMemoized(token),
      fetchBackendJson<TicketCategoryRecord[]>("/api/ticket-categories"),
    ]);

  const apiLatencyMs = Math.max(1, Date.now() - startedAt);
  const partialErrors: string[] = [];

  if (!eventsRes.ok && eventsRes.error) partialErrors.push(eventsRes.error);
  if (!ordersRes.ok && ordersRes.error) partialErrors.push(ordersRes.error);
  if (!refundRes.ok && refundRes.error) partialErrors.push(refundRes.error);
  if (!categoriesRes.ok && categoriesRes.error) {
    partialErrors.push(categoriesRes.error);
  }

  const events = Array.isArray(eventsRes.data) ? eventsRes.data : [];
  const orders = Array.isArray(ordersRes.data) ? ordersRes.data : [];
  const needsRefundRaw = Array.isArray(refundRes.data) ? refundRes.data : [];
  const categories = Array.isArray(categoriesRes.data) ? categoriesRes.data : [];

  const coreResults = [eventsRes.ok, ordersRes.ok, refundRes.ok];
  const okCoreCount = coreResults.filter(Boolean).length;
  const apiHealth: ApiHealthStatus =
    okCoreCount === coreResults.length && partialErrors.length === 0
      ? "connected"
      : okCoreCount > 0
        ? "partial"
        : "disconnected";

  // Lookup maps for relational enrichment
  const eventById = new Map<number, EventRecord>();
  for (const ev of events) {
    eventById.set(Number(ev.id), ev);
  }

  const categoryToEventId = new Map<number, number>();
  const quotaByEventId = new Map<
    number,
    { total: number; available: number; count: number }
  >();

  for (const cat of categories) {
    const catId = Number(cat.id);
    const eventId = Number(cat.event_id);
    categoryToEventId.set(catId, eventId);

    const prev = quotaByEventId.get(eventId) ?? {
      total: 0,
      available: 0,
      count: 0,
    };
    prev.total += Math.max(0, Number(cat.kuota_total) || 0);
    prev.available += Math.max(0, Number(cat.kuota_tersedia) || 0);
    prev.count += 1;
    quotaByEventId.set(eventId, prev);
  }

  const orderById = new Map<number, OrderRecord>();
  for (const ord of orders) {
    orderById.set(Number(ord.id), ord);
  }

  const needsRefundOrderIds = new Set<number>(
    needsRefundRaw.map((item) => Number(item.order_id))
  );

  // KPI Metrics
  const upcomingCount = events.filter((ev) => ev.status === "upcoming").length;
  const ongoingCount = events.filter((ev) => ev.status === "ongoing").length;
  const activeEventsCount = upcomingCount + ongoingCount;

  const paidOrders = orders.filter((ord) => ord.status_order === "paid");
  const paidOrdersCount = paidOrders.length;
  const totalOrdersCount = orders.length;
  const totalRevenue = paidOrders.reduce(
    (sum, ord) => sum + (Number(ord.total_pembayaran) || 0),
    0
  );

  // Sort orders newest first and build per-filter buckets (top 5 each) so
  // switching between Semua / Paid / Pending / Refund never misses matching rows.
  const sortedOrders = [...orders].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  const topAll = sortedOrders.slice(0, 5);
  const topPaid = sortedOrders
    .filter((ord) => ord.status_order === "paid")
    .slice(0, 5);
  const topPending = sortedOrders
    .filter((ord) => ord.status_order === "pending")
    .slice(0, 5);
  const topRefund = sortedOrders
    .filter((ord) => needsRefundOrderIds.has(Number(ord.id)))
    .slice(0, 5);

  const candidateOrderMap = new Map<number, OrderRecord>();
  for (const ord of [...topAll, ...topPaid, ...topPending, ...topRefund]) {
    candidateOrderMap.set(Number(ord.id), ord);
  }
  const candidateOrders = Array.from(candidateOrderMap.values()).sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  // Populate event names directly from joined GET /api/orders & GET /api/payments/needs-refund responses first
  const eventNameByOrderId = new Map<number, string>();
  for (const ord of orders) {
    if (ord.nama_event) {
      eventNameByOrderId.set(Number(ord.id), ord.nama_event);
    }
  }
  for (const ref of needsRefundRaw) {
    const refOrderId = Number(ref.order_id);
    if (ref.nama_event && !eventNameByOrderId.has(refOrderId)) {
      eventNameByOrderId.set(refOrderId, ref.nama_event);
    }
  }

  // Fallback to GET /api/orders/:id only for prioritized orders missing joined nama_event
  const detailTargetIds = Array.from(
    new Set([
      ...topAll.map((ord) => Number(ord.id)),
      ...needsRefundRaw.slice(0, 3).map((item) => Number(item.order_id)),
    ])
  )
    .filter((id) => !eventNameByOrderId.has(id))
    .slice(0, 4);

  if (detailTargetIds.length > 0) {
    const detailResults = await Promise.all(
      detailTargetIds.map(async (orderId) => {
        const res = await fetchBackendJson<OrderDetailApiPayload>(
          `/api/orders/${orderId}`,
          token
        );
        return { orderId, res };
      })
    );

    for (const { orderId, res } of detailResults) {
      if (!res.ok || !res.data) continue;
      if (res.data.order?.nama_event?.trim()) {
        eventNameByOrderId.set(orderId, res.data.order.nama_event.trim());
        continue;
      }
      if (!Array.isArray(res.data.items)) continue;
      const firstItem = res.data.items[0];
      if (!firstItem) continue;
      const eventId = categoryToEventId.get(Number(firstItem.kategori_id));
      const matchedEvent = eventId ? eventById.get(eventId) : undefined;
      if (matchedEvent?.nama_event) {
        eventNameByOrderId.set(orderId, matchedEvent.nama_event);
      } else if (firstItem.nama_kategori) {
        eventNameByOrderId.set(orderId, firstItem.nama_kategori);
      }
    }
  }

  const recentOrders: DashboardOrderRow[] = candidateOrders.map((ord) => {
    const orderId = Number(ord.id);
    const customerId =
      ord.cutsomer_id !== null && ord.cutsomer_id !== undefined
        ? Number(ord.cutsomer_id)
        : null;
    const matchedRefund = needsRefundRaw.find(
      (ref) => Number(ref.order_id) === orderId
    );

    const buyerName =
      ord.buyer_name ||
      matchedRefund?.username ||
      (customerId ? `Customer #${customerId}` : "Pembeli");
    const buyerEmail = ord.buyer_email || matchedRefund?.email || "—";

    return {
      id: orderId,
      orderCode: `#ORD-${orderId}`,
      buyerName,
      buyerEmail,
      eventName:
        ord.nama_event ||
        eventNameByOrderId.get(orderId) ||
        "Tiket Event Ovation",
      totalAmount: Number(ord.total_pembayaran) || 0,
      status: ord.status_order,
      isNeedsRefund: needsRefundOrderIds.has(orderId),
      createdAt: ord.created_at,
    };
  });

  // Upcoming / Ongoing concerts sorted chronologically
  const upcomingConcerts: DashboardUpcomingConcert[] = events
    .filter((ev) => ev.status === "upcoming" || ev.status === "ongoing")
    .sort(
      (a, b) =>
        new Date(a.waktu_event).getTime() - new Date(b.waktu_event).getTime()
    )
    .slice(0, 4)
    .map((ev) => {
      const evId = Number(ev.id);
      const quota = quotaByEventId.get(evId);
      const totalQuota = quota?.total ?? 0;
      const available = quota?.available ?? 0;
      const soldTickets = Math.max(0, totalQuota - available);
      const rawPercent =
        totalQuota > 0 ? Math.min(100, (soldTickets / totalQuota) * 100) : 0;
      const hasCategories = (quota?.count ?? 0) > 0 && totalQuota > 0;
      const isSoldOut = hasCategories && available === 0;

      let soldPercentLabel = "0%";
      let soldPercent = 0;
      if (soldTickets > 0 && totalQuota > 0) {
        if (isSoldOut) {
          soldPercent = 100;
          soldPercentLabel = "100%";
        } else if (rawPercent < 0.1) {
          soldPercent = rawPercent;
          soldPercentLabel = "<0,1%";
        } else if (rawPercent < 1) {
          const oneDec = Number(rawPercent.toFixed(1));
          soldPercent = oneDec;
          soldPercentLabel = `${String(oneDec).replace(".", ",")}%`;
        } else if (rawPercent >= 99.5) {
          const capped = Math.min(99.9, Number(rawPercent.toFixed(1)));
          soldPercent = capped;
          soldPercentLabel = `${String(capped).replace(".", ",")}%`;
        } else {
          const rounded = Math.round(rawPercent);
          soldPercent = rounded;
          soldPercentLabel = `${rounded}%`;
        }
      }

      const soldBarWidth =
        soldTickets === 0 ? 0 : isSoldOut ? 100 : Math.max(2, rawPercent);

      const venueLocation = ev.venues
        ? ev.venues.kota
          ? `${ev.venues.nama_venue}, ${ev.venues.kota}`
          : ev.venues.nama_venue
        : ev.lokasi || "Lokasi belum diatur";

      return {
        id: evId,
        name: ev.nama_event,
        location: venueLocation,
        eventTime: ev.waktu_event,
        status: ev.status,
        isSoldOut,
        totalQuota,
        soldTickets,
        soldPercent,
        soldPercentLabel,
        soldBarWidth,
        hasCategories,
      };
    });

  // Needs refund items for Alert Banner & Review Modal
  const needsRefundItems: DashboardNeedsRefundItem[] = needsRefundRaw.map(
    (item) => {
      const orderId = Number(item.order_id);
      const customerId =
        item.cutsomer_id !== null && item.cutsomer_id !== undefined
          ? Number(item.cutsomer_id)
          : null;
      const matchedOrder = orderById.get(orderId);

      return {
        paymentId: Number(item.id),
        orderId,
        orderCode: `#ORD-${orderId}`,
        buyerName:
          item.username ||
          matchedOrder?.buyer_name ||
          (customerId ? `Customer #${customerId}` : "Pembeli"),
        buyerEmail: item.email || matchedOrder?.buyer_email || "—",
        eventName:
          item.nama_event?.trim() ||
          matchedOrder?.nama_event ||
          eventNameByOrderId.get(orderId) ||
          "Pesanan Tiket Konser",
        totalTickets: Math.max(
          0,
          Math.trunc(
            Number(item.total_tickets ?? matchedOrder?.total_tickets ?? 0) || 0
          )
        ),
        paymentMethod: item.payment_method?.trim() || null,
        amount: Number(item.amount) || 0,
        transactionId: item.transaction_id,
        orderStatus: item.status_order,
        createdAt: item.created_at,
      };
    }
  );

  return {
    metrics: {
      activeEventsCount,
      upcomingCount,
      ongoingCount,
      paidOrdersCount,
      totalOrdersCount,
      totalRevenue,
      needsRefundCount: needsRefundItems.length,
    },
    recentOrders,
    upcomingConcerts,
    needsRefundItems,
    apiHealth,
    apiLatencyMs,
    fetchedAtIso: new Date().toISOString(),
    partialErrors,
  };
}

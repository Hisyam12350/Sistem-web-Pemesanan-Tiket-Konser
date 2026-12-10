import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { getOrdersRefundPageData } from "@/lib/orders";
import { OrdersRefundClient } from "@/components/admin/orders/OrdersRefundClient";
import { OrdersRefundSkeleton } from "@/components/admin/orders/OrdersRefundSkeleton";

export const metadata: Metadata = {
  title: "Monitoring Pesanan & Refund",
};

async function AdminOrdersContent() {
  const [user, token] = await Promise.all([
    getServerSessionUser(),
    getServerAuthToken(),
  ]);

  if (!user || !token) {
    redirect("/login");
  }

  if (user.role !== "Admin" && user.role !== "SuperAdmin") {
    redirect(user.role === "Scanner" ? "/scanner/events" : "/login");
  }

  const data = await getOrdersRefundPageData(token);

  return (
    <OrdersRefundClient
      orders={data.orders}
      refundRequests={data.refundRequests}
      needsRefundItems={data.needsRefundItems}
      partialErrors={data.partialErrors}
    />
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<OrdersRefundSkeleton />}>
      <AdminOrdersContent />
    </Suspense>
  );
}

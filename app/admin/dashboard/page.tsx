import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { getDashboardData } from "@/lib/dashboard";
import { DashboardClient } from "@/components/admin/dashboard/DashboardClient";
import { DashboardSkeleton } from "@/components/admin/dashboard/DashboardSkeleton";

export const metadata: Metadata = {
  title: "Dashboard Executive Overview",
};

async function AdminDashboardContent() {
  const [user, token] = await Promise.all([
    getServerSessionUser(),
    getServerAuthToken(),
  ]);

  if (!user || !token) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  const dashboardData = await getDashboardData(token);

  return <DashboardClient data={dashboardData} user={user} />;
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <AdminDashboardContent />
    </Suspense>
  );
}

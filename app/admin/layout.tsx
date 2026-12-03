import { Suspense, type ReactNode } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { getNeedsRefundCount } from "@/lib/dashboard";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminShellSkeleton } from "@/components/admin/dashboard/DashboardSkeleton";

async function AdminLayoutGate({ children }: { children: ReactNode }) {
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

  const needsRefundCount = await getNeedsRefundCount(token);

  return (
    <AdminShell user={user} needsRefundCount={needsRefundCount}>
      {children}
    </AdminShell>
  );
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminShellSkeleton />}>
      <AdminLayoutGate>{children}</AdminLayoutGate>
    </Suspense>
  );
}

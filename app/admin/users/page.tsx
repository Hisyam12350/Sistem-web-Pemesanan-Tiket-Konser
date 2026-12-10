import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { getUsersPageData } from "@/lib/users";
import { UsersClient } from "@/components/admin/users/UsersClient";
import { UsersSkeleton } from "@/components/admin/users/UsersSkeleton";

export const metadata: Metadata = {
  title: "Manajemen Pengguna",
};

async function AdminUsersContent() {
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

  if (user.role !== "Admin" && user.role !== "SuperAdmin") {
    redirect("/login");
  }

  const data = await getUsersPageData(token);

  return (
    <UsersClient
      initialUsers={data.users}
      initialPagination={data.pagination}
      initialSummary={data.summary}
      initialPartialErrors={data.partialErrors}
      currentUser={{
        id: Number(user.id),
        username: user.username,
        email: user.email,
        role: user.role,
      }}
    />
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<UsersSkeleton />}>
      <AdminUsersContent />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { ProfileClient } from "@/components/admin/profile/ProfileClient";
import { ProfileSkeleton } from "@/components/admin/profile/ProfileSkeleton";

export const metadata: Metadata = {
  title: "Profil & Keamanan Akun",
};

async function AdminProfileContent() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  return <ProfileClient user={user} />;
}

export default function AdminProfilePage() {
  return (
    <Suspense fallback={<ProfileSkeleton />}>
      <AdminProfileContent />
    </Suspense>
  );
}

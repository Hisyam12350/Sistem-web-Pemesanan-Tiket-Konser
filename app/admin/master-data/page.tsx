import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { getMasterDataPageData } from "@/lib/masterData";
import { MasterDataClient } from "@/components/admin/master-data/MasterDataClient";
import { MasterDataSkeleton } from "@/components/admin/master-data/MasterDataSkeleton";

export const metadata: Metadata = {
  title: "Master Data Tipe Tempat & Genre Musik",
};

async function AdminMasterDataContent() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  if (user.role !== "Admin" && user.role !== "SuperAdmin") {
    redirect("/login");
  }

  const data = await getMasterDataPageData();

  return (
    <MasterDataClient
      initialVenueTypes={data.venueTypes}
      initialGenres={data.genres}
      partialErrors={data.partialErrors}
    />
  );
}

export default function AdminMasterDataPage() {
  return (
    <Suspense fallback={<MasterDataSkeleton />}>
      <AdminMasterDataContent />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { getVenuesPageData } from "@/lib/venues";
import { VenuesClient } from "@/components/admin/venues/VenuesClient";
import { VenuesSkeleton } from "@/components/admin/venues/VenuesSkeleton";

export const metadata: Metadata = {
  title: "Manajemen Tempat Konser / Venues",
};

async function AdminVenuesContent() {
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

  const data = await getVenuesPageData();

  return (
    <VenuesClient
      initialVenues={data.venues}
      initialPagination={data.pagination}
      initialSummary={data.summary}
      partialErrors={data.partialErrors}
    />
  );
}

export default function AdminVenuesPage() {
  return (
    <Suspense fallback={<VenuesSkeleton />}>
      <AdminVenuesContent />
    </Suspense>
  );
}

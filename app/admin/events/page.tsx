import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { getEventsPageData } from "@/lib/events";
import { EventsClient } from "@/components/admin/events/EventsClient";
import { EventsSkeleton } from "@/components/admin/events/EventsSkeleton";

export const metadata: Metadata = {
  title: "Manajemen Event Konser",
};

async function AdminEventsContent() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  const data = await getEventsPageData();

  return (
    <EventsClient
      initialEvents={data.events}
      genres={data.genres}
      partialErrors={data.partialErrors}
    />
  );
}

export default function AdminEventsPage() {
  return (
    <Suspense fallback={<EventsSkeleton />}>
      <AdminEventsContent />
    </Suspense>
  );
}

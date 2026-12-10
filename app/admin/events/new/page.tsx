import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { getEventFormDependencies } from "@/lib/events";
import { EventFormClient } from "@/components/admin/events/EventFormClient";
import { EventFormSkeleton } from "@/components/admin/events/EventFormSkeleton";

export const metadata: Metadata = {
  title: "Buat Event Konser Baru",
};

async function CreateEventContent() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role === "Scanner") {
    redirect("/scanner/events");
  }

  const { genres, venues, partialErrors } = await getEventFormDependencies();

  return (
    <EventFormClient
      mode="create"
      genres={genres}
      venues={venues}
      partialErrors={partialErrors}
    />
  );
}

export default function NewEventPage() {
  return (
    <Suspense fallback={<EventFormSkeleton />}>
      <CreateEventContent />
    </Suspense>
  );
}

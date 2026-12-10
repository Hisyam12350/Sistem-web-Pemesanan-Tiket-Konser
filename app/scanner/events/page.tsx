import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { getScannerEventsPageData } from "@/lib/scannerEvents";
import { ScannerEventsClient } from "@/components/scanner/events/ScannerEventsClient";
import { ScannerEventsSkeleton } from "@/components/scanner/events/ScannerEventsSkeleton";

export const metadata: Metadata = {
  title: "Pilih Event Gate Check-In",
};

async function ScannerEventsContent() {
  const [user, token] = await Promise.all([
    getServerSessionUser(),
    getServerAuthToken(),
  ]);

  if (!user || !token) {
    redirect("/login");
  }

  const { sessionExpired, eventsOk, eventsStatus, eventsError, ...data } =
    await getScannerEventsPageData(token);
  void eventsOk;
  void eventsStatus;
  void eventsError;

  if (sessionExpired) {
    redirect("/login?expired=1");
  }

  return (
    <ScannerEventsClient initialData={data} currentUserRole={user.role} />
  );
}

export default function ScannerEventsPage() {
  return (
    <Suspense fallback={<ScannerEventsSkeleton />}>
      <ScannerEventsContent />
    </Suspense>
  );
}

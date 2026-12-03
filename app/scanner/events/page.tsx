import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { PortalSessionStub } from "@/components/auth/PortalSessionStub";

async function ScannerEventsContent() {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <PortalSessionStub
      title="Gate Scanner Events (Stub)"
      routeLabel="Portal Petugas Scanner"
      user={user}
    />
  );
}

export default function ScannerEventsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9fa] flex items-center justify-center text-xs text-slate-500">
          Memverifikasi sesi petugas gate...
        </div>
      }
    >
      <ScannerEventsContent />
    </Suspense>
  );
}

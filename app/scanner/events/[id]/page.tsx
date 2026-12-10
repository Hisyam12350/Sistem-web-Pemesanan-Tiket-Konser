import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, ShieldAlert } from "lucide-react";
import { getServerAuthToken, getServerSessionUser } from "@/lib/auth";
import { parsePositiveIntParam } from "@/lib/bffAuth";
import { getScannerEventDetailForGate } from "@/lib/scannerEvents";
import { MAX_PG_INT } from "@/lib/userValidation";
import { LiveGateSkeleton } from "@/components/scanner/gate/LiveGateSkeleton";
import { LiveGateTerminalClient } from "@/components/scanner/gate/LiveGateTerminalClient";

export const metadata: Metadata = {
  title: "Live QR Scanner & Rekap Check-In",
};

async function ScannerGateContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, user, token] = await Promise.all([
    params,
    getServerSessionUser(),
    getServerAuthToken(),
  ]);

  if (!user || !token) {
    redirect("/login");
  }

  const eventId = parsePositiveIntParam(id);
  if (!eventId || eventId > MAX_PG_INT) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-slate-200 shadow-card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h1 className="text-lg font-heading font-bold text-slate-900">
            ID Event Tidak Valid
          </h1>
          <p className="text-xs text-slate-500">
            Parameter event pada URL tidak sesuai format ID numerik yang valid.
          </p>
        </div>
        <Link
          href="/scanner/events"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3366cc] text-white text-xs font-semibold hover:brightness-105"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Pilih Event</span>
        </Link>
      </div>
    );
  }

  const context = await getScannerEventDetailForGate(token, eventId);

  if (context.sessionExpired) {
    redirect("/login?expired=1");
  }

  if (context.forbidden) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-rose-200 shadow-card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-heading font-bold text-slate-900">
            Akses Gate Ditolak (403)
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {context.errorMessage ||
              "Anda tidak ditugaskan oleh Admin untuk menjaga event ini."}
          </p>
        </div>
        <Link
          href="/scanner/events"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3366cc] text-white text-xs font-semibold hover:brightness-105"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Daftar Event Saya</span>
        </Link>
      </div>
    );
  }

  if (context.notFound || !context.event) {
    return (
      <div className="max-w-xl mx-auto mt-10 bg-white rounded-2xl border border-slate-200 shadow-card p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 mx-auto flex items-center justify-center">
          <AlertTriangle className="w-6 h-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-heading font-bold text-slate-900">
            {context.notFound
              ? "Event Tidak Ditemukan (404)"
              : "Gagal Memuat Event Gate"}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600">
            {context.errorMessage || "Data event tidak tersedia saat ini."}
          </p>
        </div>
        <Link
          href="/scanner/events"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3366cc] text-white text-xs font-semibold hover:brightness-105"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Kembali ke Pilih Event</span>
        </Link>
      </div>
    );
  }

  return (
    <LiveGateTerminalClient
      key={context.event.id}
      event={context.event}
      categories={context.categories}
      initialMyScannedTotal={context.myScannedForEventTotal}
      checkinWindow={context.checkinWindow}
      serverNowIso={context.serverNowIso}
      currentUsername={user.username}
    />
  );
}

export default function ScannerEventGatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<LiveGateSkeleton />}>
      <ScannerGateContent params={params} />
    </Suspense>
  );
}

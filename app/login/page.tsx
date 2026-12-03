import type { Metadata } from "next";
import { InternalLoginForm } from "@/components/auth/InternalLoginForm";

export const metadata: Metadata = {
  title: "Login Portal Internal",
};

export default function LoginPage() {
  return (
    <div className="min-h-screen w-full flex flex-col justify-between items-center bg-[#faf9fa] relative overflow-x-hidden px-4 py-8 sm:py-10">
      {/* Ambient Glow in Top Corners */}
      <div
        aria-hidden="true"
        className="absolute -top-32 -left-20 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -top-28 -right-20 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"
      />

      {/* Top Brand Header (Centered directly above the card) */}
      <header className="relative z-10 flex flex-col items-center gap-2.5 pt-2 sm:pt-4">
        <div className="flex items-center gap-2">
          <span className="font-heading font-extrabold text-3xl sm:text-4xl text-slate-900 tracking-tight">
            Ovation
          </span>
          <span className="w-2.5 h-2.5 rounded-full bg-[#094cb2]" />
        </div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200/80 text-[11px] font-semibold text-[#094cb2] tracking-wider uppercase shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          <span>PORTAL INTERNAL</span>
        </div>
      </header>

      {/* Central Card */}
      <main className="relative z-10 w-full max-w-[460px] my-6">
        <div className="bg-white border border-slate-200/60 rounded-2xl shadow-xl shadow-slate-200/50 p-8 sm:p-10">
          <InternalLoginForm />

          {/* Note below button */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-center">
            <p className="text-xs text-slate-400 leading-relaxed">
              Belum punya akses? Hubungi SuperAdmin atau PIC Event untuk
              pembuatan akun petugas di Manajemen Pengguna.
            </p>
          </div>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer className="relative z-10 text-center pb-2">
        <p className="text-xs text-slate-400">
          &copy; 2026 Ovation Ticketing System &bull; Internal Access Only
          &bull; JWT HS256 &amp; Verifikasi Role Real-Time
        </p>
      </footer>
    </div>
  );
}

"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Info,
  LogOut,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { getUserInitials } from "@/lib/format";
import { LogoutConfirmModal } from "@/components/admin/LogoutConfirmModal";
import { ScannerProfileModal } from "@/components/scanner/ScannerProfileModal";
import {
  ScannerToastContext,
  type ScannerToastVariant,
} from "@/components/scanner/ScannerToastContext";

interface ScannerShellProps {
  user: SessionUser;
  children: ReactNode;
}

interface ActiveToast {
  message: string;
  variant: ScannerToastVariant;
}

export function ScannerShell({ user, children }: ScannerShellProps) {
  const router = useRouter();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, variant: ScannerToastVariant = "success") => {
      setToast({ message, variant });
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const handleSessionExpired = useCallback(
    (customMessage?: string) => {
      setIsProfileOpen(false);
      setIsLogoutOpen(false);
      showToast(
        customMessage || "Sesi Anda telah berakhir. Silakan login kembali.",
        "error"
      );
      router.replace("/login?expired=1");
    },
    [router, showToast]
  );

  const toastContextValue = useMemo(() => ({ showToast }), [showToast]);
  const isAdminOverride = user.role === "Admin" || user.role === "SuperAdmin";
  const initials = getUserInitials(user.username);

  return (
    <ScannerToastContext value={toastContextValue}>
      <div className="min-h-screen bg-[#f4f6fa] text-slate-800 antialiased flex flex-col">
        {/* Dedicated Scanner Portal Topbar */}
        <header className="h-16 bg-[#091e42] border-b border-[#0e2b5c] text-white sticky top-0 z-30 shrink-0 shadow-sm">
          <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
            {/* Left: Brand & Backoffice Return for Admin/SuperAdmin */}
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/scanner/events"
                className="flex items-center shrink-0 group"
              >
                <span className="font-heading font-extrabold text-xl sm:text-2xl tracking-tight text-white flex items-center">
                  Ovation
                  <span className="ml-2.5 inline-block w-2 h-2 rounded-full bg-[#3366cc] shadow-[0_0_8px_#3366cc]" />
                </span>
              </Link>

              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 border border-white/10 text-[11px] font-semibold text-slate-200 shrink-0">
                <QrCode className="w-3.5 h-3.5 text-blue-300" aria-hidden="true" />
                <span>Gate Check-In Portal</span>
              </span>

              {isAdminOverride ? (
                <Link
                  href="/admin/dashboard"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white transition-colors shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden md:inline">Kembali ke Backoffice</span>
                  <span className="md:hidden">Backoffice</span>
                </Link>
              ) : null}
            </div>

            {/* Right: Role Mode Pill, Account Chip (Profile Modal), Logout */}
            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {isAdminOverride ? (
                <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-[11px] font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mode Admin Override ({user.role})</span>
                </span>
              ) : (
                <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 text-[11px] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Petugas Gate Aktif</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsProfileOpen(true)}
                title="Profil & Ganti Kata Sandi"
                className="flex items-center gap-2.5 px-2 py-1 rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 ${
                    user.role === "SuperAdmin"
                      ? "bg-purple-600 ring-2 ring-purple-300/40"
                      : user.role === "Admin"
                        ? "bg-[#3366cc] ring-2 ring-blue-300/40"
                        : "bg-emerald-600 ring-2 ring-emerald-300/40"
                  }`}
                  aria-hidden="true"
                >
                  {initials}
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-bold text-white leading-tight max-w-[130px] truncate">
                    {user.username}
                  </div>
                  <div className="text-[10px] text-slate-300 leading-tight">
                    {user.role} &bull; Profil
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsLogoutOpen(true)}
                title="Keluar Sesi"
                aria-label="Keluar Sesi"
                className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-rose-500/20 border border-transparent hover:border-rose-400/30 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace Container */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>

        {/* Profile & Change Password Modal */}
        {isProfileOpen ? (
          <ScannerProfileModal
            user={user}
            onClose={() => setIsProfileOpen(false)}
            onPasswordChanged={(message) => showToast(message, "success")}
            onSessionExpired={handleSessionExpired}
          />
        ) : null}

        {/* Logout Confirmation Modal */}
        <LogoutConfirmModal
          isOpen={isLogoutOpen}
          username={user.username}
          onClose={() => setIsLogoutOpen(false)}
        />

        {/* Unified Toast Notification */}
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-6 right-6 z-50 transition-all duration-300 ${
            toast
              ? "translate-y-0 opacity-100"
              : "translate-y-12 opacity-0 pointer-events-none"
          }`}
        >
          <div className="bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 text-xs font-medium max-w-sm">
            {toast?.variant === "error" ? (
              <AlertCircle
                className="w-4 h-4 text-rose-400 shrink-0"
                aria-hidden="true"
              />
            ) : toast?.variant === "info" ? (
              <Info
                className="w-4 h-4 text-blue-400 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Check
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-hidden="true"
              />
            )}
            <span>{toast?.message}</span>
          </div>
        </div>
      </div>
    </ScannerToastContext>
  );
}

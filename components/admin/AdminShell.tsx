"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AlertCircle, Check, Info } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { AdminTopbar } from "@/components/admin/AdminTopbar";
import {
  AdminToastContext,
  type AdminToastVariant,
} from "@/components/admin/AdminToastContext";
import { LogoutConfirmModal } from "@/components/admin/LogoutConfirmModal";

interface AdminShellProps {
  user: SessionUser;
  needsRefundCount: number;
  children: ReactNode;
}

interface ActiveToast {
  message: string;
  variant: AdminToastVariant;
}

export function AdminShell({
  user,
  needsRefundCount,
  children,
}: AdminShellProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback(
    (message: string, variant: AdminToastVariant = "success") => {
      setToast({ message, variant });
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
      }, 3000);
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

  const toastContextValue = useMemo(() => ({ showToast }), [showToast]);

  return (
    <AdminToastContext value={toastContextValue}>
      <div className="min-h-screen bg-[#f4f6fa] text-slate-800 antialiased flex flex-row">
        <AdminSidebar
          needsRefundCount={needsRefundCount}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
          onRequestLogout={() => {
            setIsMobileMenuOpen(false);
            setIsLogoutModalOpen(true);
          }}
          onUpcomingModuleClick={(label) =>
            showToast(
              `Modul "${label}" segera hadir pada tahap slicing berikutnya.`,
              "info"
            )
          }
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          <AdminTopbar
            user={user}
            onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
            onRequestLogout={() => setIsLogoutModalOpen(true)}
          />
          {children}
        </div>

        <LogoutConfirmModal
          isOpen={isLogoutModalOpen}
          username={user.username}
          onClose={() => setIsLogoutModalOpen(false)}
        />

        {/* Single Unified Toast Notification across all Admin Shell & Page interactions */}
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
    </AdminToastContext>
  );
}

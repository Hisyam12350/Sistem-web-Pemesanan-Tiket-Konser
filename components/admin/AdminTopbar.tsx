"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LogOut, Menu } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { getUserInitials } from "@/lib/format";

interface AdminTopbarProps {
  user: SessionUser;
  onOpenMobileMenu: () => void;
  onRequestLogout: () => void;
}

interface BreadcrumbItem {
  label: string;
  href?: string;
}

function getBreadcrumbs(pathname: string): BreadcrumbItem[] {
  if (pathname === "/admin/events/new") {
    return [
      { label: "Event Konser", href: "/admin/events" },
      { label: "Buat Event Baru" },
    ];
  }
  const editEventMatch = /^\/admin\/events\/(\d+)\/edit$/.exec(pathname);
  if (editEventMatch) {
    return [
      { label: "Event Konser", href: "/admin/events" },
      { label: `Edit Event ${editEventMatch[1]}` },
    ];
  }
  const detailEventMatch = /^\/admin\/events\/(\d+)$/.exec(pathname);
  if (detailEventMatch) {
    return [
      { label: "Event Konser", href: "/admin/events" },
      { label: `Detail Operasional ${detailEventMatch[1]}` },
    ];
  }
  if (pathname.startsWith("/admin/events")) {
    return [{ label: "Event Konser" }];
  }
  if (pathname.startsWith("/admin/venues")) {
    return [{ label: "Manajemen Tempat / Venue" }];
  }
  if (pathname.startsWith("/admin/master-data")) {
    return [{ label: "Master Tipe & Genre" }];
  }
  if (pathname.startsWith("/admin/orders")) {
    return [{ label: "Pesanan & Refund" }];
  }
  if (pathname.startsWith("/admin/users")) {
    return [{ label: "Manajemen Pengguna" }];
  }
  if (pathname.startsWith("/admin/profile")) {
    return [{ label: "Pengaturan Akun Petugas" }];
  }
  return [{ label: "Dashboard Overview" }];
}

export function AdminTopbar({
  user,
  onOpenMobileMenu,
  onRequestLogout,
}: AdminTopbarProps) {
  const pathname = usePathname();
  const breadcrumbs = getBreadcrumbs(pathname);
  const initials = getUserInitials(user.username);
  const isSuperAdmin = user.role === "SuperAdmin";

  return (
    <header className="h-16 bg-white/90 backdrop-blur-md border-b border-slate-200 flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 sticky top-0 z-30">
      {/* Left: Mobile Drawer Button & Breadcrumbs */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs font-medium text-slate-500 min-w-0"
        >
          <Link
            href="/admin/dashboard"
            className="hidden sm:inline shrink-0 hover:text-slate-800 transition-colors"
          >
            Portal Internal
          </Link>
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <span
                key={crumb.label}
                className="flex items-center gap-2 min-w-0"
              >
                <ChevronRight
                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 ${
                    index === 0 ? "hidden sm:inline" : ""
                  }`}
                  aria-hidden="true"
                />
                {crumb.href && !isLast ? (
                  <Link
                    href={crumb.href}
                    className="hover:text-slate-800 transition-colors truncate"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-slate-900 font-semibold truncate">
                    {crumb.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>
      </div>

      {/* Right: Verified Role Pill & User Profile Controls */}
      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {/* Verified Active Role Pill (replaces prototype role switcher) */}
        <div className="hidden md:flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200/70 text-xs">
          <span className="text-[10px] font-semibold text-slate-400 px-2 uppercase tracking-wider">
            Role:
          </span>
          <span
            className={`px-2.5 py-1 rounded-md font-semibold text-xs bg-white shadow-xs ${
              isSuperAdmin ? "text-purple-700" : "text-[#094cb2]"
            }`}
          >
            {user.role}
          </span>
        </div>

        <div className="hidden md:block h-5 w-px bg-slate-200" />

        {/* User Profile */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/profile"
            title="Buka Profil & Keamanan Akun"
            className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 -mx-1.5 hover:bg-slate-100/80 transition-colors"
          >
            <div
              className={`w-9 h-9 rounded-full text-white flex items-center justify-center font-bold text-xs shadow-xs ${
                isSuperAdmin
                  ? "bg-gradient-to-tr from-purple-700 to-indigo-600 ring-2 ring-purple-100"
                  : "bg-[#094cb2] ring-2 ring-blue-100/70"
              }`}
              aria-hidden="true"
            >
              {initials}
            </div>

            <div className="text-left hidden sm:block">
              <div className="text-xs font-bold text-slate-900 leading-tight max-w-[140px] truncate">
                {user.username}
              </div>
              <div
                className={`text-[11px] font-medium flex items-center gap-1 ${
                  isSuperAdmin ? "text-purple-600" : "text-emerald-600"
                }`}
              >
                <span
                  className={`inline-block w-1.5 h-1.5 rounded-full ${
                    isSuperAdmin ? "bg-purple-500" : "bg-emerald-500"
                  }`}
                />
                <span>
                  {isSuperAdmin ? "Root Executive" : "Otorisasi Penuh"}
                </span>
              </div>
            </div>
          </Link>

          <button
            type="button"
            onClick={onRequestLogout}
            title="Keluar Sesi"
            aria-label="Keluar Sesi"
            className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors ml-1 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

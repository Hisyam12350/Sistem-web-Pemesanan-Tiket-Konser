"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardCheck,
  Home,
  Layers,
  LogOut,
  MapPin,
  QrCode,
  Settings,
  Tag,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";

interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: LucideIcon;
  implemented: boolean;
  badgeCount?: number;
}

interface AdminSidebarProps {
  needsRefundCount: number;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onRequestLogout: () => void;
  onUpcomingModuleClick: (moduleLabel: string) => void;
}

export function AdminSidebar({
  needsRefundCount,
  isMobileOpen,
  onCloseMobile,
  onRequestLogout,
  onUpcomingModuleClick,
}: AdminSidebarProps) {
  const pathname = usePathname();

  useEffect(() => {
    if (!isMobileOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseMobile();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMobileOpen, onCloseMobile]);

  const operationalItems: NavItem[] = [
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/admin/dashboard",
      icon: Home,
      implemented: true,
    },
    {
      id: "events",
      label: "Event Konser",
      href: "/admin/events",
      icon: Layers,
      implemented: false,
    },
    {
      id: "venues",
      label: "Tempat / Venue",
      href: "/admin/venues",
      icon: MapPin,
      implemented: false,
    },
    {
      id: "master-data",
      label: "Master Tipe & Genre",
      href: "/admin/master-data",
      icon: Tag,
      implemented: false,
    },
    {
      id: "orders",
      label: "Pesanan & Refund",
      href: "/admin/orders",
      icon: ClipboardCheck,
      implemented: false,
      badgeCount: needsRefundCount,
    },
    {
      id: "scanner",
      label: "Gate Check-In",
      href: "/scanner/events",
      icon: QrCode,
      implemented: true,
    },
    {
      id: "users",
      label: "Manajemen Pengguna",
      href: "/admin/users",
      icon: Users,
      implemented: false,
    },
  ];

  const accountItems: NavItem[] = [
    {
      id: "profile",
      label: "Profil & Keamanan",
      href: "/admin/profile",
      icon: Settings,
      implemented: true,
    },
  ];

  function isItemActive(href: string): boolean {
    if (href === "/admin/dashboard") {
      return pathname === "/admin/dashboard" || pathname === "/admin";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function renderNavItem(item: NavItem) {
    const Icon = item.icon;
    const active = isItemActive(item.href);

    const activeClasses =
      "flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-sm font-semibold bg-[#3366cc] text-white shadow-md transition-all";
    const inactiveClasses =
      "flex items-center justify-between w-full px-3 py-2.5 rounded-xl text-sm font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors";

    const content = (
      <>
        <div className="flex items-center gap-3 min-w-0">
          <Icon
            className={`w-5 h-5 shrink-0 ${active ? "text-white" : "text-slate-400"}`}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </div>
        {active ? (
          <span className="w-2 h-2 rounded-full bg-white shadow-sm shrink-0" />
        ) : item.badgeCount && item.badgeCount > 0 ? (
          <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-rose-500 text-white shrink-0">
            {item.badgeCount}
          </span>
        ) : null}
      </>
    );

    if (item.implemented) {
      return (
        <Link
          key={item.id}
          href={item.href}
          onClick={onCloseMobile}
          aria-current={active ? "page" : undefined}
          className={active ? activeClasses : inactiveClasses}
        >
          {content}
        </Link>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          onCloseMobile();
          onUpcomingModuleClick(item.label);
        }}
        className={`${inactiveClasses} text-left cursor-pointer`}
      >
        {content}
      </button>
    );
  }

  const sidebarBody = (
    <div className="w-64 bg-[#091e42] border-r border-[#0e2b5c] text-slate-300 flex flex-col shrink-0 h-full">
      {/* Brand Header */}
      <div className="h-16 px-6 border-b border-[#0e2b5c] flex items-center justify-between bg-[#061329]/40 shrink-0">
        <Link
          href="/admin/dashboard"
          onClick={onCloseMobile}
          className="flex items-center group"
        >
          <span className="font-heading font-extrabold text-2xl tracking-tight text-white flex items-center">
            Ovation
            <span className="ml-3 inline-block w-2 h-2 rounded-full bg-[#3366cc] shadow-[0_0_8px_#3366cc]" />
          </span>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Tutup menu navigasi"
          className="lg:hidden text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Menu Groups */}
      <div className="flex-1 py-6 px-4 space-y-6 overflow-y-auto">
        <div>
          <div className="px-3 mb-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Menu Operasional
          </div>
          <nav className="space-y-1" aria-label="Menu Operasional">
            {operationalItems.map(renderNavItem)}
          </nav>
        </div>

        <div>
          <div className="px-3 mb-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
            Pengaturan Akun
          </div>
          <nav className="space-y-1" aria-label="Pengaturan Akun">
            {accountItems.map(renderNavItem)}
          </nav>
        </div>
      </div>

      {/* Footer Logout & Version */}
      <div className="p-4 border-t border-[#0e2b5c] bg-[#061329]/50 flex items-center justify-between text-xs shrink-0">
        <button
          type="button"
          onClick={onRequestLogout}
          className="text-slate-400 hover:text-white flex items-center gap-2 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" aria-hidden="true" />
          <span className="font-medium">Keluar Sesi</span>
        </button>
        <span className="text-slate-500 font-mono text-[11px]">v2.0</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Persistent Desktop Sidebar */}
      <aside className="hidden lg:flex lg:sticky lg:top-0 lg:h-screen shrink-0 z-20">
        {sidebarBody}
      </aside>

      {/* Responsive Mobile Drawer */}
      {isMobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full shadow-2xl">
            {sidebarBody}
          </aside>
        </div>
      ) : null}
    </>
  );
}

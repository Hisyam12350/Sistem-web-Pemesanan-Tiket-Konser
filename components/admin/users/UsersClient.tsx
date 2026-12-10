"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Loader2,
  Lock,
  Pencil,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  UserCog,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { useAdminToast } from "@/components/admin/AdminToastContext";
import { CreateUserModal } from "@/components/admin/users/CreateUserModal";
import { DeleteUserModal } from "@/components/admin/users/DeleteUserModal";
import { EditUserModal } from "@/components/admin/users/EditUserModal";
import {
  formatNumberId,
  formatShortDateWib,
  getUserInitials,
} from "@/lib/format";
import {
  canActorDeleteUser,
  canActorEditUser,
  normalizeUsersPagination,
  normalizeUsersSummary,
  type AdminUserItem,
  type UserRole,
  type UsersPaginationMeta,
  type UsersRoleFilter,
  type UsersSummaryData,
} from "@/lib/userValidation";

interface UsersClientProps {
  initialUsers: AdminUserItem[];
  initialPagination: UsersPaginationMeta;
  initialSummary: UsersSummaryData;
  initialPartialErrors: string[];
  currentUser: {
    id: number;
    username: string;
    email: string;
    role: UserRole;
  };
}

const ITEMS_PER_PAGE = 10;

function buildPaginationItems(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

function getRoleBadgeClasses(role: UserRole): string {
  if (role === "SuperAdmin") {
    return "bg-purple-100 text-purple-700 border-purple-200";
  }
  if (role === "Admin") {
    return "bg-amber-100 text-amber-700 border-amber-200";
  }
  if (role === "Scanner") {
    return "bg-emerald-100 text-emerald-700 border-emerald-200";
  }
  return "bg-blue-100 text-[#3366cc] border-blue-200";
}

function getAvatarBgClass(role: UserRole): string {
  if (role === "SuperAdmin") return "bg-slate-900";
  if (role === "Admin") return "bg-amber-600";
  if (role === "Scanner") return "bg-emerald-600";
  return "bg-[#3366cc]";
}

export function UsersClient({
  initialUsers,
  initialPagination,
  initialSummary,
  initialPartialErrors,
  currentUser,
}: UsersClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [pagination, setPagination] =
    useState<UsersPaginationMeta>(initialPagination);
  const [summary, setSummary] = useState<UsersSummaryData>(initialSummary);
  const [listError, setListError] = useState<string | null>(
    () => initialPartialErrors.find((err) => !err.includes("/summary")) ?? null
  );
  const [summaryError, setSummaryError] = useState<string | null>(
    () => initialPartialErrors.find((err) => err.includes("/summary")) ?? null
  );
  const partialErrors = [listError, summaryError].filter(
    (item): item is string => Boolean(item)
  );

  const [roleFilter, setRoleFilter] = useState<UsersRoleFilter>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(initialPagination.page);

  const [isTableLoading, setIsTableLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);
  const [deletingUser, setDeletingUser] = useState<AdminUserItem | null>(null);

  const lastQueryKeyRef = useRef(`all::::${initialPagination.page}`);
  const debouncedQueryRef = useRef("");
  const activeAbortRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  const isSuperAdmin = currentUser.role === "SuperAdmin";

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      activeAbortRef.current?.abort();
    };
  }, []);

  // Debounce search input 300ms before triggering server-side query (pure state updates, no nested setState)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const nextQ = searchInput.trim();
      if (nextQ === debouncedQueryRef.current) return;
      debouncedQueryRef.current = nextQ;
      setDebouncedQuery(nextQ);
      setPage(1);
    }, 300);

    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const handleSessionExpired = useCallback(
    (customMessage?: string) => {
      setIsCreateOpen(false);
      setEditingUser(null);
      setDeletingUser(null);
      showToast(
        customMessage || "Sesi Anda telah berakhir. Silakan login kembali.",
        "error"
      );
      router.replace("/login?expired=1");
    },
    [router, showToast]
  );

  const fetchUsersAndSummary = useCallback(
    async (options: {
      role: UsersRoleFilter;
      q: string;
      targetPage: number;
      includeSummary: boolean;
      notifyToast?: boolean;
    }) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;

      setIsTableLoading(true);
      setIsRefreshing(Boolean(options.notifyToast));

      const params = new URLSearchParams();
      params.set("page", String(options.targetPage));
      params.set("limit", String(ITEMS_PER_PAGE));
      if (options.role !== "all") {
        params.set("role", options.role);
      }
      if (options.q) {
        params.set("q", options.q);
      }

      try {
        const listPromise = fetch(`/api/users?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
        });
        const summaryPromise = options.includeSummary
          ? fetch("/api/users/summary", {
              method: "GET",
              cache: "no-store",
              signal: controller.signal,
            })
          : Promise.resolve(null);

        const [listRes, summaryRes] = await Promise.all([
          listPromise,
          summaryPromise,
        ]);

        if (controller.signal.aborted || !isMountedRef.current) return;
        if (requestSeqRef.current !== seq) return;

        const listPayload = (await listRes.json().catch(() => ({}))) as {
          success?: boolean;
          sessionExpired?: boolean;
          message?: string;
          data?: AdminUserItem[];
          pagination?: unknown;
        };

        const summaryPayload = summaryRes
          ? ((await summaryRes.json().catch(() => ({}))) as {
              success?: boolean;
              sessionExpired?: boolean;
              message?: string;
              data?: unknown;
            })
          : null;

        if (controller.signal.aborted || !isMountedRef.current) return;
        if (requestSeqRef.current !== seq) return;

        if (
          listRes.status === 401 ||
          listPayload.sessionExpired ||
          summaryRes?.status === 401 ||
          summaryPayload?.sessionExpired
        ) {
          handleSessionExpired(listPayload.message || summaryPayload?.message);
          return;
        }

        let nextListError: string | null = null;
        let nextSummaryError: string | null = null;

        if (!listRes.ok || !listPayload.success || !Array.isArray(listPayload.data)) {
          nextListError =
            listPayload.message || `/api/users (${listRes.status})`;
        } else {
          const nextPagination = normalizeUsersPagination(
            listPayload.pagination,
            listPayload.data.length,
            options.targetPage,
            ITEMS_PER_PAGE
          );

          // If deleting the last item on page > 1 left this page empty, step back automatically
          if (
            listPayload.data.length === 0 &&
            options.targetPage > 1 &&
            nextPagination.total > 0 &&
            options.targetPage > nextPagination.totalPages
          ) {
            if (summaryRes) {
              if (
                summaryRes.ok &&
                summaryPayload?.success &&
                summaryPayload.data &&
                typeof summaryPayload.data === "object" &&
                !Array.isArray(summaryPayload.data)
              ) {
                setSummary(normalizeUsersSummary(summaryPayload.data));
              } else {
                nextSummaryError =
                  summaryPayload?.message ||
                  `/api/users/summary (${summaryRes.status})`;
              }
              setSummaryError(nextSummaryError);
            }
            setListError(null);
            if (options.notifyToast) {
              showToast(
                nextSummaryError
                  ? "Sebagian data direktori pengguna gagal disegarkan."
                  : "Direktori pengguna berhasil disinkronkan dari server.",
                nextSummaryError ? "error" : "success"
              );
            }
            setPage(nextPagination.totalPages);
            return;
          }

          if (options.targetPage > 1 && nextPagination.total === 0) {
            lastQueryKeyRef.current = `${options.role}::${options.q}::1`;
            setPage(1);
            setUsers(listPayload.data);
            setPagination({ ...nextPagination, page: 1 });
          } else {
            setUsers(listPayload.data);
            setPagination(nextPagination);
          }
        }

        if (summaryRes) {
          if (
            !summaryRes.ok ||
            !summaryPayload?.success ||
            !summaryPayload.data ||
            typeof summaryPayload.data !== "object" ||
            Array.isArray(summaryPayload.data)
          ) {
            nextSummaryError =
              summaryPayload?.message || `/api/users/summary (${summaryRes.status})`;
          } else {
            setSummary(normalizeUsersSummary(summaryPayload.data));
          }
          setSummaryError(nextSummaryError);
        }

        setListError(nextListError);

        if (options.notifyToast) {
          if (nextListError || nextSummaryError) {
            showToast(
              "Sebagian data direktori pengguna gagal disegarkan.",
              "error"
            );
          } else {
            showToast(
              "Direktori pengguna berhasil disinkronkan dari server.",
              "success"
            );
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        if (!isMountedRef.current || requestSeqRef.current !== seq) return;
        setListError("Tidak dapat terhubung ke server API.");
        if (options.includeSummary) {
          setSummaryError(null);
        }
        if (options.notifyToast) {
          showToast("Gagal menyegarkan direktori pengguna dari server.", "error");
        }
      } finally {
        if (isMountedRef.current && requestSeqRef.current === seq) {
          setIsTableLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [handleSessionExpired, showToast]
  );

  // Trigger server-side fetch whenever roleFilter, debouncedQuery, or page changes
  // (keyed ref stays StrictMode-safe and avoids duplicate fetch on initial SSR hydration)
  useEffect(() => {
    const queryKey = `${roleFilter}::${debouncedQuery}::${page}`;
    if (queryKey === lastQueryKeyRef.current) {
      return;
    }
    lastQueryKeyRef.current = queryKey;
    fetchUsersAndSummary({
      role: roleFilter,
      q: debouncedQuery,
      targetPage: page,
      includeSummary: false,
    });
  }, [roleFilter, debouncedQuery, page, fetchUsersAndSummary]);

  function handleManualRefresh() {
    if (isRefreshing) return;
    const activeQ = searchInput.trim();
    const targetPage = activeQ !== debouncedQuery ? 1 : page;
    if (activeQ !== debouncedQuery) {
      debouncedQueryRef.current = activeQ;
      setDebouncedQuery(activeQ);
      setPage(1);
    }
    lastQueryKeyRef.current = `${roleFilter}::${activeQ}::${targetPage}`;
    fetchUsersAndSummary({
      role: roleFilter,
      q: activeQ,
      targetPage,
      includeSummary: true,
      notifyToast: true,
    });
  }

  const refreshAfterMutation = useCallback(() => {
    lastQueryKeyRef.current = `${roleFilter}::${debouncedQuery}::${page}`;
    fetchUsersAndSummary({
      role: roleFilter,
      q: debouncedQuery,
      targetPage: page,
      includeSummary: true,
    });
  }, [fetchUsersAndSummary, roleFilter, debouncedQuery, page]);

  const roleFilterPills: Array<{
    key: Exclude<UsersRoleFilter, "admin_group">;
    label: string;
    count: number;
  }> = [
    { key: "all", label: "Semua", count: summary.total },
    { key: "Customer", label: "Customer", count: summary.byRole.Customer },
    { key: "Scanner", label: "Scanner", count: summary.byRole.Scanner },
    { key: "Admin", label: "Admin", count: summary.byRole.Admin },
    { key: "SuperAdmin", label: "SuperAdmin", count: summary.byRole.SuperAdmin },
  ];

  const safePage = Math.min(page, pagination.totalPages);

  return (
    <>
      <div className="flex flex-col w-full space-y-6 pb-8">
        {/* Page Header (Stitch c136e549) */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-heading font-extrabold text-slate-900 tracking-tight">
                Manajemen Pengguna
              </h1>
              <span
                className={`px-3 py-1 text-xs font-semibold rounded-full ${
                  isSuperAdmin
                    ? "bg-purple-100 text-purple-700"
                    : "bg-blue-100 text-[#3366cc]"
                }`}
              >
                Mode Akses: {isSuperAdmin ? "SuperAdmin" : "Admin"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Kelola direktori pengguna sistem tiket, hak akses gate, dan status
              akun penonton.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleManualRefresh}
              className="px-4 py-2.5 bg-white text-slate-700 hover:bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 text-[#3366cc] ${
                  isRefreshing ? "animate-spin" : ""
                }`}
                aria-hidden="true"
              />
              <span>{isRefreshing ? "Menyegarkan..." : "Refresh Data"}</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="px-4 py-2.5 bg-[#3366cc] text-white hover:brightness-105 rounded-xl text-xs font-semibold shadow-xs transition-all inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>Tambah Pengguna</span>
            </button>
          </div>
        </div>

        {/* Partial API Error Banner */}
        {partialErrors.length > 0 ? (
          <div
            role="alert"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-xs text-rose-900"
          >
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Sebagian data direktori pengguna gagal dimuat dari server API
                </div>
                <div className="text-[11px] font-mono text-rose-800/90">
                  {partialErrors.join(" • ")}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleManualRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-semibold text-xs transition-colors shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span>Muat Ulang</span>
            </button>
          </div>
        ) : null}

        {/* Contextual Authorization Info Banner (Stitch c136e549) */}
        {isSuperAdmin ? (
          <div className="p-4 bg-purple-50/70 border border-purple-200/80 rounded-2xl flex items-start gap-3 text-purple-900 text-xs sm:text-sm">
            <ShieldCheck
              className="w-5 h-5 text-purple-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <span className="font-bold">Otorisasi Penuh SuperAdmin:</span>{" "}
              Anda dapat membuat, mengubah role seluruh akun (Customer, Scanner,
              Admin, SuperAdmin), mereset kata sandi akun lain, serta menghapus
              akun. Akun Anda sendiri dan SuperAdmin terakhir tetap terlindungi
              dari penghapusan atau penurunan role.
            </div>
          </div>
        ) : (
          <div className="p-4 bg-amber-50 border border-amber-200/80 rounded-2xl flex items-start gap-3 text-amber-800 text-xs sm:text-sm">
            <AlertTriangle
              className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <span className="font-bold">Batasan Hak Akses:</span> Sebagai
              Admin, Anda hanya dapat mengubah akun Customer/Scanner (angkat
              menjadi Scanner atau kembalikan ke Customer). Akun Admin lain
              &amp; SuperAdmin terkunci dan fitur Hapus User hanya tersedia
              untuk SuperAdmin.
            </div>
          </div>
        )}

        {/* 4 Interactive KPI Cards (backed by GET /api/users/summary) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            aria-pressed={roleFilter === "all"}
            onClick={() => {
              setRoleFilter("all");
              setPage(1);
            }}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              roleFilter === "all"
                ? "border-[#3366cc] ring-2 ring-[#3366cc]/10"
                : "border-slate-200 hover:border-blue-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Total Pengguna
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(summary.total)}
              </div>
              <div className="text-[11px] text-emerald-600 font-medium mt-1">
                {summary.joinedLast7Days > 0
                  ? `+${formatNumberId(summary.joinedLast7Days)} minggu ini`
                  : "Direktori aktif"}
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            aria-pressed={roleFilter === "Customer"}
            onClick={() => {
              setRoleFilter("Customer");
              setPage(1);
            }}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              roleFilter === "Customer"
                ? "border-[#3366cc] ring-2 ring-[#3366cc]/10"
                : "border-slate-200 hover:border-blue-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Customer
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(summary.byRole.Customer)}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                Penonton terdaftar
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <UserIcon className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            aria-pressed={roleFilter === "Scanner"}
            onClick={() => {
              setRoleFilter("Scanner");
              setPage(1);
            }}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              roleFilter === "Scanner"
                ? "border-emerald-500 ring-2 ring-emerald-500/10"
                : "border-slate-200 hover:border-emerald-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Scanner
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(summary.byRole.Scanner)}
              </div>
              <div className="text-[11px] text-slate-500 font-medium mt-1">
                Petugas gate aktif
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>

          <button
            type="button"
            aria-pressed={roleFilter === "admin_group"}
            onClick={() => {
              setRoleFilter("admin_group");
              setPage(1);
            }}
            className={`text-left bg-white p-5 rounded-2xl border shadow-card transition-all flex items-center justify-between gap-3 cursor-pointer ${
              roleFilter === "admin_group"
                ? "border-amber-500 ring-2 ring-amber-500/10"
                : "border-slate-200 hover:border-amber-300"
            }`}
          >
            <div>
              <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                Admin / SuperAdmin
              </div>
              <div className="text-2xl font-heading font-bold text-slate-900 mt-1">
                {formatNumberId(summary.adminGroup)}
              </div>
              <div className="text-[11px] text-amber-600 font-medium mt-1">
                {formatNumberId(summary.byRole.Admin)} Admin &bull;{" "}
                {formatNumberId(summary.byRole.SuperAdmin)} SuperAdmin
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
          </button>
        </div>

        {/* Search & Role Filter Pills (Stitch c136e549) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-card flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 uppercase mr-1">
              Filter Role:
            </span>
            <div
              role="tablist"
              aria-label="Filter role pengguna"
              className="flex flex-wrap items-center gap-2"
            >
              {roleFilterPills.map((pill) => {
                const active = roleFilter === pill.key;
                return (
                  <button
                    key={pill.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setRoleFilter(pill.key);
                      setPage(1);
                    }}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all inline-flex items-center gap-1.5 cursor-pointer ${
                      active
                        ? "bg-[#3366cc] text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        active
                          ? "bg-white/20 text-white"
                          : "bg-white text-slate-500"
                      }`}
                    >
                      {formatNumberId(pill.count)}
                    </span>
                  </button>
                );
              })}
            </div>
            {roleFilter === "admin_group" ? (
              <span className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-100 text-amber-800 inline-flex items-center gap-1.5">
                <span>Admin &amp; SuperAdmin</span>
                <button
                  type="button"
                  onClick={() => {
                    setRoleFilter("all");
                    setPage(1);
                  }}
                  aria-label="Hapus filter grup admin"
                  className="hover:text-amber-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </span>
            ) : null}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              aria-label="Cari pengguna berdasarkan username, email, atau ID"
              maxLength={200}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari username, email, atau #ID..."
              className="w-full pl-10 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] focus:bg-white transition-colors"
            />
            {searchInput ? (
              <button
                type="button"
                onClick={() => {
                  const hadQuery = debouncedQueryRef.current !== "";
                  setSearchInput("");
                  debouncedQueryRef.current = "";
                  if (hadQuery) {
                    setDebouncedQuery("");
                    setPage(1);
                  }
                }}
                aria-label="Bersihkan pencarian"
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Users Table Card (Server-Side Paginated) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="font-heading font-bold text-slate-900 text-sm">
                Direktori Pengguna Sistem
              </h2>
              {isTableLoading ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3366cc]">
                  <Loader2
                    className="w-3.5 h-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Memuat...</span>
                </span>
              ) : null}
            </div>
            <span className="text-xs text-slate-400 font-mono">
              Menampilkan {formatNumberId(users.length)} dari{" "}
              {formatNumberId(pagination.total)} rekaman
            </span>
          </div>

          <div
            className={`overflow-x-auto transition-opacity ${
              isTableLoading ? "opacity-60" : "opacity-100"
            }`}
          >
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-6">ID</th>
                  <th className="py-3.5 px-6">Username</th>
                  <th className="py-3.5 px-6">Email</th>
                  <th className="py-3.5 px-6">Role Badge</th>
                  <th className="py-3.5 px-6">Tanggal Daftar</th>
                  <th className="py-3.5 px-6 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-12 text-center text-slate-400"
                    >
                      Tidak ada pengguna yang cocok dengan filter atau pencarian
                      saat ini.
                    </td>
                  </tr>
                ) : (
                  users.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const canEdit = canActorEditUser(
                      currentUser.role,
                      currentUser.id,
                      u
                    );
                    const canDelete = canActorDeleteUser(
                      currentUser.role,
                      currentUser.id,
                      u
                    );

                    return (
                      <tr
                        key={u.id}
                        className={`transition-colors ${
                          isSelf
                            ? "bg-blue-50/35 hover:bg-blue-50/55"
                            : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="py-4 px-6 font-mono text-slate-400 whitespace-nowrap">
                          #{u.id}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-full ${getAvatarBgClass(
                                u.role
                              )} text-white font-bold text-[10px] flex items-center justify-center shrink-0`}
                            >
                              {getUserInitials(u.username)}
                            </div>
                            <span
                              title={u.username}
                              className="font-semibold text-slate-900 truncate max-w-[200px]"
                            >
                              {u.username}
                            </span>
                            {isSelf ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-[#094cb2] shrink-0">
                                Anda
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-4 px-6 text-slate-600 font-mono text-[11px]">
                          <div
                            title={u.email}
                            className="truncate max-w-[240px]"
                          >
                            {u.email}
                          </div>
                        </td>
                        <td className="py-4 px-6 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${getRoleBadgeClasses(
                              u.role
                            )}`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-slate-500 font-mono text-[11px] whitespace-nowrap">
                          {formatShortDateWib(u.createdAt)}
                        </td>
                        <td className="py-4 px-6 text-right whitespace-nowrap">
                          {isSelf ? (
                            <Link
                              href="/admin/profile"
                              className="px-3 py-1.5 bg-white text-[#094cb2] hover:bg-blue-50 border border-blue-200 font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 text-xs"
                            >
                              <UserCog
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Profil Saya</span>
                            </Link>
                          ) : canEdit ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingUser(u)}
                                className="px-3 py-1.5 bg-[#3366cc] text-white font-semibold rounded-lg shadow-xs hover:brightness-105 transition-all inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Pencil
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                <span>Edit</span>
                              </button>
                              {canDelete ? (
                                <button
                                  type="button"
                                  onClick={() => setDeletingUser(u)}
                                  aria-label={`Hapus akun ${u.username}`}
                                  className="px-2.5 py-1.5 bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-semibold rounded-lg transition-colors inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                  <span className="hidden sm:inline">
                                    Hapus
                                  </span>
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            <div
                              title="Admin tidak dapat mengubah akun Admin lain atau SuperAdmin"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-400 rounded-lg text-xs cursor-not-allowed select-none"
                            >
                              <Lock
                                className="w-3.5 h-3.5"
                                aria-hidden="true"
                              />
                              <span>Terkunci</span>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          {pagination.total > 0 ? (
            <div className="px-6 py-4 bg-slate-50/50 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
              <div>
                Halaman{" "}
                <strong className="text-slate-800">
                  {formatNumberId(safePage)}
                </strong>{" "}
                dari{" "}
                <strong className="text-slate-800">
                  {formatNumberId(pagination.totalPages)}
                </strong>{" "}
                &bull; Total{" "}
                <strong className="text-slate-800">
                  {formatNumberId(pagination.total)}
                </strong>{" "}
                pengguna
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={safePage <= 1 || isTableLoading}
                  onClick={() => setPage(Math.max(1, safePage - 1))}
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  Sebelumnya
                </button>
                {buildPaginationItems(safePage, pagination.totalPages).map(
                  (item, idx) =>
                    item === "ellipsis" ? (
                      <span
                        key={`users-ellipsis-${idx}`}
                        className="px-2 text-slate-400"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        disabled={isTableLoading}
                        aria-current={safePage === item ? "page" : undefined}
                        onClick={() => setPage(item)}
                        className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
                          safePage === item
                            ? "border-[#3366cc] bg-[#3366cc] text-white"
                            : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        {item}
                      </button>
                    )
                )}
                <button
                  type="button"
                  disabled={safePage >= pagination.totalPages || isTableLoading}
                  onClick={() =>
                    setPage(Math.min(pagination.totalPages, safePage + 1))
                  }
                  className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium cursor-pointer disabled:bg-slate-50 disabled:text-slate-400 disabled:cursor-not-allowed"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Bottom System Footer */}
        <footer className="bg-white border border-slate-200/70 rounded-2xl px-6 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div>
            © 2026 Ovation Ticketing System • Manajemen Pengguna Backoffice
          </div>
          <div className="font-mono text-slate-400">
            Endpoint: GET /api/users/summary, GET/POST/PUT/DELETE /api/users
          </div>
        </footer>
      </div>

      {/* Create User Modal */}
      {isCreateOpen ? (
        <CreateUserModal
          actorRole={currentUser.role}
          onClose={() => setIsCreateOpen(false)}
          onCreated={(message) => {
            setIsCreateOpen(false);
            showToast(message, "success");
            refreshAfterMutation();
          }}
          onSessionExpired={handleSessionExpired}
        />
      ) : null}

      {/* Edit User & Role Modal */}
      {editingUser ? (
        <EditUserModal
          key={`edit-user-${editingUser.id}`}
          user={editingUser}
          actorRole={currentUser.role}
          canDelete={canActorDeleteUser(
            currentUser.role,
            currentUser.id,
            editingUser
          )}
          onClose={() => setEditingUser(null)}
          onUpdated={(message) => {
            setEditingUser(null);
            showToast(message, "success");
            refreshAfterMutation();
          }}
          onRequestDelete={(target) => {
            setEditingUser(null);
            setDeletingUser(target);
          }}
          onStaleNotFound={refreshAfterMutation}
          onSessionExpired={handleSessionExpired}
        />
      ) : null}

      {/* Delete User Confirmation Modal (SuperAdmin only) */}
      {deletingUser ? (
        <DeleteUserModal
          key={`delete-user-${deletingUser.id}`}
          user={deletingUser}
          onClose={() => setDeletingUser(null)}
          onDeleted={(message) => {
            setDeletingUser(null);
            showToast(message, "success");
            refreshAfterMutation();
          }}
          onStaleNotFound={refreshAfterMutation}
          onSessionExpired={handleSessionExpired}
        />
      ) : null}
    </>
  );
}

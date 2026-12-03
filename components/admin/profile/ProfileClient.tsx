"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Download,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import type { InternalRole, SessionUser } from "@/lib/auth";
import { formatShortDateWib, getUserInitials } from "@/lib/format";
import { useAdminToast } from "@/components/admin/AdminToastContext";

type ProfileTab = "profile" | "security";

interface InlineBanner {
  type: "success" | "error";
  message: string;
}

interface RolePresentation {
  badgeTitle: string;
  jobTitle: string;
  canEditProfile: boolean;
  pillClass: string;
  dotClass: string;
  avatarClass: string;
  topBarClass: string;
  accessScope: string;
  policyTitle: string;
  policyDesc: string;
}

const ROLE_PRESENTATION: Record<InternalRole, RolePresentation> = {
  Admin: {
    badgeTitle: "Admin Backoffice",
    jobTitle: "Supervisor Operasional Konser & Pengelola Venue",
    canEditProfile: true,
    pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    avatarClass:
      "bg-gradient-to-br from-[#094cb2] via-[#1d5bbd] to-[#3366cc] ring-blue-50",
    topBarClass: "from-[#094cb2] via-[#245ebb] to-[#3366cc]",
    accessScope:
      "Akses Penuh Operasional: Manajemen Konser, Venue, Order & Laporan Penjualan Tiket.",
    policyTitle: "Kebijakan Akun Admin",
    policyDesc:
      "Anda memiliki otorisasi penuh untuk memperbarui Username dan Email resmi. Perubahan akan langsung tersinkronisasi ke sesi akun portal internal.",
  },
  SuperAdmin: {
    badgeTitle: "Master SuperAdmin",
    jobTitle: "Chief System Architect & Infrastructure Lead",
    canEditProfile: true,
    pillClass: "bg-purple-50 text-purple-700 border-purple-200",
    dotClass: "bg-purple-500",
    avatarClass:
      "bg-gradient-to-br from-purple-700 via-indigo-600 to-blue-600 ring-purple-50",
    topBarClass: "from-purple-700 via-indigo-600 to-[#3366cc]",
    accessScope:
      "Hak Akses Tertinggi: Konfigurasi Seluruh Modul, Manajemen Akun Tim, Audit Sesi & Keuangan Global.",
    policyTitle: "Kebijakan Akun SuperAdmin",
    policyDesc:
      "Hak akses tingkat root. Identitas akun dapat diperbarui langsung, sementara perubahan role tetap terkunci pada akun sendiri untuk keamanan sistem.",
  },
  Scanner: {
    badgeTitle: "Petugas Scanner Gate",
    jobTitle: "Petugas Verifikasi Tiket & Barcode Check-In",
    canEditProfile: false,
    pillClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500",
    avatarClass:
      "bg-gradient-to-br from-amber-600 via-orange-500 to-amber-500 ring-amber-50",
    topBarClass: "from-amber-500 via-orange-500 to-amber-600",
    accessScope:
      "Validasi Tiket Gate: Operasional pemindaian QR tiket pengunjung konser di gate masuk venue.",
    policyTitle: "Kebijakan Akun Scanner (Akses Terbatas)",
    policyDesc:
      "Khusus akun Scanner, perubahan Username dan Email resmi dikunci oleh Administrator demi integritas data gerbang. Hanya pembaruan Kata Sandi yang diizinkan.",
  },
};

interface ProfileClientProps {
  user: SessionUser;
}

export function ProfileClient({ user }: ProfileClientProps) {
  const router = useRouter();
  const { showToast } = useAdminToast();

  const [activeTab, setActiveTab] = useState<ProfileTab>("profile");
  const [banner, setBanner] = useState<InlineBanner | null>(null);
  const [isSupportModalOpen, setIsSupportModalOpen] = useState(false);

  // Synced identity state (updates immediately upon successful PUT /api/profile)
  const [savedUsername, setSavedUsername] = useState(user.username);
  const [savedEmail, setSavedEmail] = useState(user.email);

  // Tab 1: Account Info Form State
  const [usernameInput, setUsernameInput] = useState(user.username);
  const [emailInput, setEmailInput] = useState(user.email);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Tab 2: Change Password Form State
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  const roleConfig = ROLE_PRESENTATION[user.role];
  const initials = getUserInitials(savedUsername);
  const registeredDate = formatShortDateWib(user.created_at);

  const isProfileDirty =
    usernameInput.trim() !== savedUsername ||
    emailInput.trim().toLowerCase() !== savedEmail.toLowerCase();

  // Password strength calculation matching Stitch 4-segment meter + checklist
  const passwordMetrics = useMemo(() => {
    const hasLength = newPassword.length >= 8;
    const hasNumber = /\d/.test(newPassword);
    const hasMixedCase =
      /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword);
    const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
    const isMatch =
      newPassword.length > 0 &&
      confirmPassword.length > 0 &&
      newPassword === confirmPassword;
    const isDifferentFromOld =
      oldPassword.length === 0 || newPassword !== oldPassword;

    let score = 0;
    if (newPassword.length > 0) {
      if (hasLength) score += 1;
      if (hasNumber) score += 1;
      if (hasMixedCase) score += 1;
      if (hasSpecial || newPassword.length >= 12) score += 1;
    }

    let strengthLabel = "Belum diisi";
    let strengthTextClass = "text-slate-400";
    let activeBarClass = "bg-slate-200";

    if (newPassword.length > 0) {
      if (score <= 1) {
        strengthLabel = "Lemah";
        strengthTextClass = "text-rose-500";
        activeBarClass = "bg-rose-500";
      } else if (score === 2) {
        strengthLabel = "Cukup";
        strengthTextClass = "text-amber-500";
        activeBarClass = "bg-amber-500";
      } else if (score === 3) {
        strengthLabel = "Kuat";
        strengthTextClass = "text-blue-500";
        activeBarClass = "bg-blue-500";
      } else {
        strengthLabel = "Sangat Kuat";
        strengthTextClass = "text-emerald-600";
        activeBarClass = "bg-emerald-500";
      }
    }

    return {
      hasLength,
      hasNumber,
      hasMixedCase,
      isMatch,
      isDifferentFromOld,
      score,
      strengthLabel,
      strengthTextClass,
      activeBarClass,
    };
  }, [oldPassword, newPassword, confirmPassword]);

  useEffect(() => {
    if (!isSupportModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsSupportModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSupportModalOpen]);

  function handleTabSwitch(tab: ProfileTab) {
    if (tab === activeTab) return;
    setActiveTab(tab);
    setBanner(null);
  }

  async function handleAccountUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roleConfig.canEditProfile || isSavingProfile || !isProfileDirty) {
      return;
    }

    const trimmedUsername = usernameInput.trim();
    const normalizedEmail = emailInput.trim().toLowerCase();

    if (trimmedUsername.length < 3 || trimmedUsername.length > 50) {
      setBanner({
        type: "error",
        message: "Username petugas harus terdiri dari 3–50 karakter.",
      });
      return;
    }

    setBanner(null);
    setIsSavingProfile(true);

    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: trimmedUsername,
          email: normalizedEmail,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
        data?: { username?: string; email?: string };
      };

      if (payload.sessionExpired) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok || !payload.success) {
        setBanner({
          type: "error",
          message:
            payload.message || "Gagal memperbarui informasi akun petugas.",
        });
        return;
      }

      const nextUsername = payload.data?.username || trimmedUsername;
      const nextEmail = payload.data?.email || normalizedEmail;

      setSavedUsername(nextUsername);
      setSavedEmail(nextEmail);
      setUsernameInput(nextUsername);
      setEmailInput(nextEmail);

      setBanner({
        type: "success",
        message:
          "Sukses! Informasi profil berhasil diperbarui via PUT /api/users/:id.",
      });
      showToast("Informasi akun berhasil diperbarui.", "success");
      router.refresh();
    } catch {
      setBanner({
        type: "error",
        message: "Gagal menghubungi server aplikasi. Periksa koneksi Anda.",
      });
    } finally {
      setIsSavingProfile(false);
    }
  }

  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSavingPassword) return;

    if (!oldPassword) {
      setBanner({
        type: "error",
        message: "Masukkan kata sandi saat ini terlebih dahulu.",
      });
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 72) {
      setBanner({
        type: "error",
        message: "Kata sandi baru harus terdiri dari 8–72 karakter.",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setBanner({
        type: "error",
        message:
          "Gagal memperbarui: Konfirmasi kata sandi baru tidak sesuai.",
      });
      return;
    }

    if (oldPassword === newPassword) {
      setBanner({
        type: "error",
        message:
          "Gagal: Kata sandi baru wajib berbeda dari kata sandi saat ini.",
      });
      return;
    }

    setBanner(null);
    setIsSavingPassword(true);

    try {
      const response = await fetch("/api/profile/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          old_password: oldPassword,
          new_password: newPassword,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        sessionExpired?: boolean;
        message?: string;
      };

      if (payload.sessionExpired) {
        window.location.replace("/login");
        return;
      }

      if (!response.ok || !payload.success) {
        setBanner({
          type: "error",
          message: payload.message || "Gagal memperbarui kata sandi.",
        });
        return;
      }

      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowOldPass(false);
      setShowNewPass(false);
      setShowConfirmPass(false);

      setBanner({
        type: "success",
        message:
          "Berhasil! Kata sandi telah dienkripsi dan diperbarui via PUT /api/auth/change-password.",
      });
      showToast("Kata sandi berhasil diperbarui.", "success");
    } catch {
      setBanner({
        type: "error",
        message: "Gagal menghubungi server aplikasi. Periksa koneksi Anda.",
      });
    } finally {
      setIsSavingPassword(false);
    }
  }

  function handleDownloadSessionLog() {
    const sessionExport = {
      exported_at: new Date().toISOString(),
      system: "Ovation Ticketing System — Portal Internal",
      auth_mechanism: "JWT HS256 (httpOnly cookie)",
      account: {
        id: user.id,
        username: savedUsername,
        email: savedEmail,
        role: user.role,
        created_at: user.created_at ?? null,
      },
      authorization_status: "verified",
    };

    const blob = new Blob([JSON.stringify(sessionExport, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeSlug = savedUsername.toLowerCase().replace(/[^a-z0-9_-]/g, "-");
    link.href = url;
    link.download = `ovation-session-${safeSlug || "staff"}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setBanner({
      type: "success",
      message: `Berkas riwayat sesi JWT untuk akun ${savedUsername} berhasil diunduh (JSON).`,
    });
    showToast("Riwayat sesi JSON berhasil diunduh.", "success");
  }

  return (
    <>
      <main className="flex-1 max-w-7xl w-full mx-auto py-8 px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Page Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200/70">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium mb-1">
              <Link
                href="/admin/dashboard"
                className="hover:text-slate-600 transition-colors"
              >
                Portal Internal
              </Link>
              <span>/</span>
              <span className="text-slate-700 font-semibold">
                Pengaturan Akun Petugas
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 font-heading">
              Pengaturan Akun &amp; Profil Petugas
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Kelola parameter autentikasi, metadata identitas, dan kredensial
              keamanan akses backoffice Ovation.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto bg-white px-3.5 py-2 rounded-xl border border-slate-200 shadow-xs shrink-0">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
            </span>
            <span className="text-xs font-semibold text-slate-700">
              JWT Session Valid
            </span>
            <span className="text-[10px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-mono">
              HS256
            </span>
          </div>
        </div>

        {/* Inline Feedback Banner */}
        {banner ? (
          <div
            role={banner.type === "error" ? "alert" : "status"}
            className={`p-4 rounded-xl border text-xs flex items-center justify-between gap-3 shadow-xs transition-all ${
              banner.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {banner.type === "success" ? (
                <CheckCircle2
                  className="w-5 h-5 shrink-0 text-emerald-600"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="w-5 h-5 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
              )}
              <span className="font-medium leading-relaxed">
                {banner.message}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Tutup notifikasi"
              className="text-slate-400 hover:text-slate-600 p-1 rounded-md cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Asymmetric 4:8 Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* LEFT COLUMN (4 Cols): Identity Card */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden relative">
              <div
                className={`h-2 w-full bg-gradient-to-r ${roleConfig.topBarClass}`}
              />
              <div className="p-6">
                <div className="flex flex-col items-center text-center">
                  <div className="relative mb-3">
                    <div
                      className={`w-20 h-20 rounded-full text-white flex items-center justify-center font-heading font-extrabold text-2xl shadow-md ring-4 ${roleConfig.avatarClass}`}
                      aria-hidden="true"
                    >
                      {initials}
                    </div>
                    <div
                      className="absolute bottom-0 right-0 w-5 h-5 bg-emerald-500 border-2 border-white rounded-full flex items-center justify-center"
                      title="Sesi Terverifikasi"
                    >
                      <Check
                        className="w-3 h-3 text-white stroke-[3]"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <h2 className="text-xl font-bold text-slate-900 tracking-tight font-heading break-all">
                    {savedUsername}
                  </h2>
                  <p className="text-xs text-slate-500 font-medium mt-0.5 break-all">
                    {savedEmail}
                  </p>

                  <div className="mt-2.5">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${roleConfig.pillClass}`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full mr-1.5 ${roleConfig.dotClass}`}
                      />
                      <span>{roleConfig.badgeTitle}</span>
                    </span>
                  </div>
                </div>

                {/* Account Metadata */}
                <div className="mt-6 pt-5 border-t border-slate-100 space-y-3.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-slate-400 font-medium">
                      Terdaftar Sejak
                    </span>
                    <span className="text-slate-700 font-semibold text-right">
                      {registeredDate}{" "}
                      <span className="text-[10px] text-slate-400 font-mono font-normal">
                        created_at
                      </span>
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <span className="text-slate-400 font-medium">
                      Status Otorisasi
                    </span>
                    <span className="text-emerald-700 bg-emerald-50 font-semibold px-2 py-0.5 rounded border border-emerald-200/60 text-[11px]">
                      Terverifikasi JWT
                    </span>
                  </div>

                  <div className="flex flex-col gap-1 pt-1">
                    <span className="text-slate-400 font-medium">
                      Lingkup Hak Akses:
                    </span>
                    <p className="text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200/70 font-medium text-[11px] leading-relaxed">
                      {roleConfig.accessScope}
                    </p>
                  </div>
                </div>

                {/* Security Mini Badges */}
                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                  <div className="bg-blue-50/60 border border-blue-100 rounded-lg p-2 text-center text-blue-900 font-medium">
                    <div className="text-[10px] text-blue-500 font-bold uppercase tracking-wider">
                      Keamanan
                    </div>
                    <span>Cookie HttpOnly</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 text-center text-slate-700 font-medium">
                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      Audit Sesi
                    </div>
                    <span>Logging Aktif</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="mt-6 space-y-2">
                  <button
                    type="button"
                    onClick={handleDownloadSessionLog}
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download
                      className="w-4 h-4 text-slate-500"
                      aria-hidden="true"
                    />
                    <span>Unduh Riwayat Sesi (JSON)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSupportModalOpen(true)}
                    className="w-full py-2.5 px-3 rounded-xl text-[#094cb2] bg-blue-50/70 hover:bg-blue-100/70 text-xs font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LifeBuoy className="w-4 h-4" aria-hidden="true" />
                    <span>Bantuan Administrator</span>
                  </button>
                </div>
              </div>
            </div>
          </aside>

          {/* RIGHT COLUMN (8 Cols): Tabbed Profile & Password Forms */}
          <section className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-card overflow-hidden">
              {/* Tabs Header */}
              <div
                className="border-b border-slate-200 bg-slate-50/70 px-4 sm:px-6 pt-3 flex space-x-2 overflow-x-auto"
                role="tablist"
                aria-label="Tab pengaturan akun petugas"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "profile"}
                  onClick={() => handleTabSwitch("profile")}
                  className={`pb-3 px-4 text-xs sm:text-sm border-b-2 flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === "profile"
                      ? "font-semibold border-[#094cb2] text-[#094cb2]"
                      : "font-medium border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  <span>Informasi Profil &amp; Data Diri</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "security"}
                  onClick={() => handleTabSwitch("security")}
                  className={`pb-3 px-4 text-xs sm:text-sm border-b-2 flex items-center gap-2 transition-all whitespace-nowrap cursor-pointer ${
                    activeTab === "security"
                      ? "font-semibold border-[#094cb2] text-[#094cb2]"
                      : "font-medium border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>Keamanan &amp; Ganti Sandi</span>
                </button>
              </div>

              {/* TAB 1: Informasi Profil & Data Diri */}
              {activeTab === "profile" ? (
                <div className="p-6 sm:p-7 space-y-6" role="tabpanel">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 font-heading">
                        Data Kredensial Petugas
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Perbarui nama tampilan dan kontak korespondensi internal
                        Anda.
                      </p>
                    </div>
                    <span
                      className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border ${
                        roleConfig.canEditProfile
                          ? "text-blue-700 bg-blue-50 border-blue-200"
                          : "text-amber-700 bg-amber-50 border-amber-200"
                      }`}
                    >
                      {roleConfig.canEditProfile
                        ? "Akses Edit Diizinkan"
                        : "Hanya-Baca untuk Scanner"}
                    </span>
                  </div>

                  {/* Role Policy Notice */}
                  <div
                    className={`p-3.5 rounded-xl border text-xs flex items-start gap-3 ${
                      roleConfig.canEditProfile
                        ? "bg-blue-50/70 border-blue-200/80 text-blue-900"
                        : "bg-amber-50/70 border-amber-200/80 text-amber-900"
                    }`}
                  >
                    <Info
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        roleConfig.canEditProfile
                          ? "text-[#094cb2]"
                          : "text-amber-600"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="space-y-0.5">
                      <div
                        className={`font-bold ${
                          roleConfig.canEditProfile
                            ? "text-blue-950"
                            : "text-amber-950"
                        }`}
                      >
                        {roleConfig.policyTitle}
                      </div>
                      <div
                        className={`text-[11px] leading-relaxed ${
                          roleConfig.canEditProfile
                            ? "text-blue-800"
                            : "text-amber-800"
                        }`}
                      >
                        {roleConfig.policyDesc}
                      </div>
                    </div>
                  </div>

                  {/* Account Form */}
                  <form className="space-y-4" onSubmit={handleAccountUpdate}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            className="text-xs font-semibold text-slate-700"
                            htmlFor="inputUsername"
                          >
                            Username Petugas
                          </label>
                          <span className="text-[10px] text-slate-400">
                            3–50 karakter
                          </span>
                        </div>
                        <input
                          id="inputUsername"
                          name="username"
                          type="text"
                          minLength={3}
                          maxLength={50}
                          required
                          disabled={!roleConfig.canEditProfile || isSavingProfile}
                          value={usernameInput}
                          onChange={(e) => setUsernameInput(e.target.value)}
                          className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094cb2] focus:border-transparent transition-all font-medium ${
                            roleConfig.canEditProfile
                              ? "text-slate-800 bg-slate-50/30"
                              : "bg-slate-100 text-slate-500 cursor-not-allowed"
                          }`}
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            className="text-xs font-semibold text-slate-700"
                            htmlFor="inputEmail"
                          >
                            Email Resmi Internal
                          </label>
                          <span className="text-[10px] text-slate-400">
                            Format email valid
                          </span>
                        </div>
                        <input
                          id="inputEmail"
                          name="email"
                          type="email"
                          maxLength={254}
                          required
                          disabled={!roleConfig.canEditProfile || isSavingProfile}
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          className={`w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094cb2] focus:border-transparent transition-all font-medium ${
                            roleConfig.canEditProfile
                              ? "text-slate-800 bg-slate-50/30"
                              : "bg-slate-100 text-slate-500 cursor-not-allowed"
                          }`}
                        />
                      </div>
                    </div>

                    {/* Derived Operational Responsibility (read-only from role) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="block text-xs font-semibold text-slate-700"
                          htmlFor="inputJobTitle"
                        >
                          Deskripsi Jabatan / Tanggung Jawab Operasional
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Diturunkan dari role akun
                        </span>
                      </div>
                      <input
                        id="inputJobTitle"
                        type="text"
                        readOnly
                        disabled
                        value={roleConfig.jobTitle}
                        className="w-full text-xs sm:text-sm px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100/80 text-slate-600 font-medium cursor-not-allowed"
                      />
                    </div>

                    {/* Locked Role Field */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="text-xs font-semibold text-slate-700"
                          htmlFor="inputRole"
                        >
                          Role &amp; Tingkat Akses Akun
                        </label>
                        <span className="text-[11px] text-amber-600 flex items-center gap-1 font-medium">
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Terkunci oleh Sistem Ovation</span>
                        </span>
                      </div>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <input
                          id="inputRole"
                          type="text"
                          readOnly
                          disabled
                          value={user.role}
                          className="w-full text-xs sm:text-sm pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-100 text-slate-600 font-semibold cursor-not-allowed"
                        />
                      </div>
                      <p className="text-[11px] text-slate-400 mt-1 italic">
                        Perubahan hierarki role akun hanya dapat dilakukan
                        melalui Master SuperAdmin via portal Manajemen Pengguna.
                      </p>
                    </div>

                    {/* Form Footer */}
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-slate-400">
                        Target Endpoint: PUT /api/users/{user.id}
                      </span>
                      <button
                        type="submit"
                        disabled={
                          !roleConfig.canEditProfile ||
                          isSavingProfile ||
                          !isProfileDirty
                        }
                        className="w-full sm:w-auto px-6 h-11 bg-[#094cb2] hover:bg-[#073c8d] text-white text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 focus:ring-4 focus:ring-blue-100 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSavingProfile ? (
                          <>
                            <Loader2
                              className="w-4 h-4 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Menyimpan...</span>
                          </>
                        ) : (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>Simpan Informasi Akun</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                /* TAB 2: Keamanan & Ganti Sandi */
                <div className="p-6 sm:p-7 space-y-6" role="tabpanel">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 font-heading">
                        Pembaruan Kata Sandi
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Jaga kerahasiaan akun portal internal dengan sandi kuat
                        dan unik.
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                      Terbuka untuk Semua Petugas
                    </span>
                  </div>

                  <form className="space-y-4" onSubmit={handlePasswordUpdate}>
                    {/* Current Password */}
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="oldPassword"
                      >
                        Kata Sandi Saat Ini (Lama)
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <input
                          id="oldPassword"
                          type={showOldPass ? "text" : "password"}
                          autoComplete="current-password"
                          maxLength={200}
                          required
                          disabled={isSavingPassword}
                          value={oldPassword}
                          onChange={(e) => setOldPassword(e.target.value)}
                          placeholder="Masukkan kata sandi lama Anda"
                          className="w-full text-xs sm:text-sm pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094cb2] focus:border-transparent transition-all placeholder:text-slate-400 bg-slate-50/30 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() => setShowOldPass((prev) => !prev)}
                          aria-label={
                            showOldPass
                              ? "Sembunyikan sandi lama"
                              : "Tampilkan sandi lama"
                          }
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showOldPass ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* New Password + Strength Meter */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="text-xs font-semibold text-slate-700"
                          htmlFor="newPassword"
                        >
                          Kata Sandi Baru
                        </label>
                        <span className="text-[10px] text-slate-400">
                          Min. 8 karakter (maks. 72)
                        </span>
                      </div>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <KeyRound className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <input
                          id="newPassword"
                          type={showNewPass ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          maxLength={72}
                          required
                          disabled={isSavingPassword}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimal 8 karakter unik"
                          className="w-full text-xs sm:text-sm pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094cb2] focus:border-transparent transition-all placeholder:text-slate-400 bg-slate-50/30 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass((prev) => !prev)}
                          aria-label={
                            showNewPass
                              ? "Sembunyikan sandi baru"
                              : "Tampilkan sandi baru"
                          }
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showNewPass ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {/* 4-Segment Strength Bar */}
                      <div className="mt-2.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400 font-medium">
                            Kekuatan Kata Sandi:
                          </span>
                          <span
                            className={`font-semibold ${passwordMetrics.strengthTextClass}`}
                          >
                            {passwordMetrics.strengthLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden p-0.5">
                          {[1, 2, 3, 4].map((segment) => (
                            <div
                              key={segment}
                              className={`h-full rounded-full transition-colors ${
                                newPassword.length > 0 &&
                                segment <= Math.max(1, passwordMetrics.score)
                                  ? passwordMetrics.activeBarClass
                                  : "bg-slate-200"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Confirm New Password */}
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="confirmPassword"
                      >
                        Konfirmasi Kata Sandi Baru
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <input
                          id="confirmPassword"
                          type={showConfirmPass ? "text" : "password"}
                          autoComplete="new-password"
                          minLength={8}
                          maxLength={72}
                          required
                          disabled={isSavingPassword}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ulangi kata sandi baru"
                          className="w-full text-xs sm:text-sm pl-10 pr-10 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#094cb2] focus:border-transparent transition-all placeholder:text-slate-400 bg-slate-50/30 disabled:opacity-60"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPass((prev) => !prev)}
                          aria-label={
                            showConfirmPass
                              ? "Sembunyikan konfirmasi sandi"
                              : "Tampilkan konfirmasi sandi"
                          }
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          {showConfirmPass ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {/* Live Match Hint */}
                      <div className="text-[11px] mt-2 flex items-center gap-1.5">
                        {confirmPassword.length > 0 &&
                        !passwordMetrics.isMatch ? (
                          <>
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
                            <span className="text-rose-600 font-semibold">
                              Konfirmasi sandi tidak sesuai dengan sandi baru.
                            </span>
                          </>
                        ) : newPassword.length > 0 &&
                          !passwordMetrics.isDifferentFromOld ? (
                          <>
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                            <span className="text-amber-700 font-semibold">
                              Kata sandi baru wajib berbeda dari kata sandi saat
                              ini.
                            </span>
                          </>
                        ) : passwordMetrics.isMatch ? (
                          <>
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                            <span className="text-emerald-600 font-semibold">
                              Konfirmasi sandi cocok dan siap disimpan.
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="inline-block w-1.5 h-1.5 rounded-full bg-slate-400 shrink-0" />
                            <span className="text-slate-400">
                              Sandi baru minimal 8 karakter, wajib berbeda dari
                              sandi lama &amp; cocok saat konfirmasi.
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Security Rules Checklist */}
                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2 text-[11px] text-slate-600">
                      <div className="font-bold text-slate-800 text-xs">
                        Aturan Keamanan Sandi Backoffice:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {[
                          {
                            label: "Minimal 8 karakter",
                            passed: passwordMetrics.hasLength,
                          },
                          {
                            label: "Kombinasi angka (0–9)",
                            passed: passwordMetrics.hasNumber,
                          },
                          {
                            label: "Huruf kapital & kecil",
                            passed: passwordMetrics.hasMixedCase,
                          },
                          {
                            label: "Konfirmasi sandi cocok",
                            passed: passwordMetrics.isMatch,
                          },
                        ].map((rule) => (
                          <div
                            key={rule.label}
                            className="flex items-center gap-1.5"
                          >
                            {rule.passed ? (
                              <Check
                                className="w-3.5 h-3.5 text-emerald-500 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Circle
                                className="w-3 h-3 text-slate-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span
                              className={
                                rule.passed ? "text-slate-800 font-medium" : ""
                              }
                            >
                              {rule.label}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Form Footer */}
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <span className="text-[11px] font-mono text-slate-400">
                        Target Endpoint: PUT /api/auth/change-password
                      </span>
                      <button
                        type="submit"
                        disabled={isSavingPassword}
                        className="w-full sm:w-auto px-6 h-11 bg-gradient-to-r from-[#094cb2] to-[#3366cc] hover:from-[#073c8d] hover:to-[#2855ab] text-white text-xs sm:text-sm font-semibold rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 focus:ring-4 focus:ring-blue-100 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {isSavingPassword ? (
                          <>
                            <Loader2
                              className="w-4 h-4 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Memperbarui Sandi...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-4 h-4" aria-hidden="true" />
                            <span>Perbarui Kata Sandi Sekarang</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <footer className="pt-6 pb-4 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 gap-2">
          <div className="flex items-center space-x-2">
            <span>&copy; 2026 Ovation Ticketing System</span>
            <span>&bull;</span>
            <span>Internal Backoffice Enterprise Edition</span>
          </div>
          <div className="flex items-center space-x-3">
            <span>
              Endpoint:{" "}
              <code className="font-mono text-[10px] bg-white px-2 py-0.5 rounded border border-slate-200">
                /api/auth/me, /api/users/:id
              </code>
            </span>
            <span>&bull;</span>
            <span>Encrypted JWT HS256</span>
          </div>
        </footer>
      </main>

      {/* Support Modal (replaces window.alert) */}
      {isSupportModalOpen ? (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="support-modal-title"
          onClick={() => setIsSupportModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#094cb2] flex items-center justify-center border border-blue-100">
                  <LifeBuoy className="w-4 h-4" aria-hidden="true" />
                </div>
                <h3
                  id="support-modal-title"
                  className="font-heading font-bold text-base text-slate-900"
                >
                  Pusat Bantuan Administrator
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSupportModalOpen(false)}
                aria-label="Tutup dialog bantuan"
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Untuk eskalasi kendala kredensial, reset akun yang terkunci, atau
              permohonan perubahan hak akses role permanen, silakan hubungi tim
              IT SuperAdmin internal Ovation:
            </p>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Email IT Support</span>
                <span className="font-mono font-semibold text-slate-800">
                  support-ticketing@ovation.id
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Saluran Internal</span>
                <span className="font-semibold text-slate-800">
                  Ext. 102 (SuperAdmin Desk)
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsSupportModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#094cb2] hover:bg-[#073c8d] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

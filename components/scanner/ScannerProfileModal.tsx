"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { formatShortDateWib, getUserInitials } from "@/lib/format";
import {
  getUtf8ByteLength,
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
} from "@/lib/userValidation";

interface ScannerProfileModalProps {
  user: SessionUser;
  onClose: () => void;
  onPasswordChanged: (message: string) => void;
  onSessionExpired: (message?: string) => void;
}

export function ScannerProfileModal({
  user,
  onClose,
  onPasswordChanged,
  onSessionExpired,
}: ScannerProfileModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef(true);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isSubmitting) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSubmitting, onClose]);

  function showError(message: string) {
    setSuccessMsg(null);
    setErrorMsg(message);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!oldPassword || oldPassword.length > 200) {
      showError(
        !oldPassword
          ? "Kata sandi saat ini wajib diisi."
          : "Kata sandi saat ini tidak valid."
      );
      return;
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      showError(`Kata sandi baru minimal ${MIN_PASSWORD_LENGTH} karakter.`);
      return;
    }
    if (getUtf8ByteLength(newPassword) > MAX_PASSWORD_BYTES) {
      showError(
        `Kata sandi baru maksimal ${MAX_PASSWORD_BYTES} byte UTF-8 (karakter non-ASCII/emoji memakan lebih dari 1 byte).`
      );
      return;
    }
    if (oldPassword === newPassword) {
      showError("Kata sandi baru harus berbeda dari kata sandi saat ini.");
      return;
    }
    if (newPassword !== confirmPassword) {
      showError("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    setIsSubmitting(true);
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
        message?: string;
        sessionExpired?: boolean;
      };

      if (!isMountedRef.current) return;

      if (payload.sessionExpired) {
        onSessionExpired(payload.message);
        return;
      }

      if (!response.ok || !payload.success) {
        showError(payload.message || "Gagal memperbarui kata sandi.");
        return;
      }

      const msg = payload.message || "Kata sandi berhasil diperbarui.";
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccessMsg(msg);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      onPasswordChanged(msg);
    } catch {
      if (!isMountedRef.current) return;
      showError("Tidak dapat terhubung ke server API.");
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  const isAdminOrSuper = user.role === "Admin" || user.role === "SuperAdmin";
  const newPasswordBytes = getUtf8ByteLength(newPassword);

  const roleBadgeClass =
    user.role === "SuperAdmin"
      ? "bg-purple-100 text-purple-700 border-purple-200"
      : user.role === "Admin"
        ? "bg-blue-100 text-[#094cb2] border-blue-200"
        : "bg-emerald-100 text-emerald-700 border-emerald-200";

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-profile-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-lg w-full max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h3
                id="scanner-profile-modal-title"
                className="text-sm font-heading font-bold text-slate-900"
              >
                Profil &amp; Keamanan Akun
              </h3>
              <p className="text-[11px] text-slate-500">
                Identitas petugas aktif dan pembaruan kata sandi
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal profil petugas"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div ref={scrollRef} className="p-6 space-y-5 overflow-y-auto">
          {errorMsg ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800"
            >
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          ) : null}

          {successMsg ? (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800"
            >
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span className="leading-relaxed">{successMsg}</span>
            </div>
          ) : null}

          {/* Identity Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-[#094cb2] text-white font-bold text-xs flex items-center justify-center shrink-0">
                  {getUserInitials(user.username)}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                    <span>{user.username}</span>
                    <span className="font-mono text-[10px] font-normal text-slate-400">
                      #{user.id}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-mono truncate">
                    {user.email}
                  </div>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${roleBadgeClass}`}
              >
                {user.role}
              </span>
            </div>

            <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                Terdaftar:{" "}
                <strong className="text-slate-700 font-mono">
                  {formatShortDateWib(user.created_at)}
                </strong>
              </span>
              {isAdminOrSuper ? (
                <Link
                  href="/admin/profile"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 text-[#094cb2] hover:underline font-semibold"
                >
                  <span>Kelola Profil Lengkap</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Akses Khusus Gate Check-In</span>
                </span>
              )}
            </div>
          </div>

          {!isAdminOrSuper ? (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100 text-[11px] text-blue-800 leading-relaxed">
              Sesuai kebijakan otorisasi API, akun <strong>Scanner</strong>{" "}
              dapat mengganti kata sandi secara mandiri di bawah ini. Untuk
              perubahan username atau email, hubungi Admin penyelenggara.
            </div>
          ) : null}

          {/* Change Password Form */}
          <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
            <div className="text-xs font-heading font-bold text-slate-900">
              Ganti Kata Sandi
            </div>

            <div>
              <label
                htmlFor="scanner-old-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kata Sandi Saat Ini <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="scanner-old-password"
                  type={showOld ? "text" : "password"}
                  autoComplete="current-password"
                  maxLength={200}
                  disabled={isSubmitting}
                  value={oldPassword}
                  onChange={(e) => {
                    setOldPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Masukkan kata sandi lama"
                  className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowOld((v) => !v)}
                  aria-label={
                    showOld
                      ? "Sembunyikan kata sandi saat ini"
                      : "Tampilkan kata sandi saat ini"
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showOld ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="scanner-new-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kata Sandi Baru <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="scanner-new-password"
                  type={showNew ? "text" : "password"}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Minimal 8 karakter"
                  className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={
                    showNew
                      ? "Sembunyikan kata sandi baru"
                      : "Tampilkan kata sandi baru"
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showNew ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="flex justify-between text-[10px] mt-1">
                <span className="text-slate-400">
                  Min. {MIN_PASSWORD_LENGTH} karakter • maks.{" "}
                  {MAX_PASSWORD_BYTES} byte UTF-8
                </span>
                <span
                  className={`font-mono ${
                    newPasswordBytes > MAX_PASSWORD_BYTES
                      ? "text-rose-600 font-semibold"
                      : "text-slate-400"
                  }`}
                >
                  {newPasswordBytes} / {MAX_PASSWORD_BYTES} B
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="scanner-confirm-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Konfirmasi Kata Sandi Baru{" "}
                <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="scanner-confirm-password"
                  type={showConfirm ? "text" : "password"}
                  autoComplete="new-password"
                  disabled={isSubmitting}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Ulangi kata sandi baru"
                  className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={
                    showConfirm
                      ? "Sembunyikan konfirmasi kata sandi"
                      : "Tampilkan konfirmasi kata sandi"
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showConfirm ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Tutup
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#3366cc] hover:brightness-105 rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Perbarui Kata Sandi</span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

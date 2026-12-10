"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Info,
  Loader2,
  UserPlus,
  X,
} from "lucide-react";
import {
  getAllowedRolesForActor,
  getUtf8ByteLength,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_BYTES,
  MAX_USERNAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  MIN_USERNAME_LENGTH,
  validateCreateUserPayload,
  type UserRole,
} from "@/lib/userValidation";

interface CreateUserModalProps {
  actorRole: UserRole;
  onClose: () => void;
  onCreated: (message: string) => void;
  onSessionExpired: (message?: string) => void;
}

export function CreateUserModal({
  actorRole,
  onClose,
  onCreated,
  onSessionExpired,
}: CreateUserModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef(true);
  const allowedRoles = getAllowedRolesForActor(actorRole);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<UserRole>("Scanner");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    setErrorMsg(message);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const validation = validateCreateUserPayload({
      username,
      email,
      password,
      role,
    });
    if (!validation.ok) {
      showError(validation.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(validation.data),
      });

      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        sessionExpired?: boolean;
      };

      if (!isMountedRef.current) return;

      if (response.status === 401 || payload.sessionExpired) {
        onSessionExpired(payload.message);
        return;
      }

      if (!response.ok || !payload.success) {
        showError(payload.message || "Gagal membuat akun pengguna baru.");
        return;
      }

      onCreated(
        payload.message ||
          `Pengguna "${validation.data.username}" berhasil dibuat.`
      );
    } catch {
      if (!isMountedRef.current) return;
      showError("Terjadi kesalahan jaringan saat menghubungi server API.");
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  }

  const passwordBytes = getUtf8ByteLength(password);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-lg w-full max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header (Stitch 0a5f4aab) */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#3366cc] flex items-center justify-center shrink-0">
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3
                id="create-user-modal-title"
                className="text-sm font-heading font-bold text-slate-900"
              >
                Tambah Pengguna Baru
              </h3>
              <p className="text-[11px] text-slate-500">
                Buat akun operasional internal atau pengguna baru Ovation
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal tambah pengguna"
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col flex-1 min-h-0"
        >
          <div ref={scrollRef} className="p-6 space-y-4 overflow-y-auto">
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

            <div>
              <label
                htmlFor="create-user-username"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Username <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-user-username"
                type="text"
                autoFocus
                required
                disabled={isSubmitting}
                maxLength={MAX_USERNAME_LENGTH}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Mis. nanda.scanner"
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>
                  {MIN_USERNAME_LENGTH}–{MAX_USERNAME_LENGTH} karakter
                </span>
                <span className="font-mono">
                  {username.trim().length} / {MAX_USERNAME_LENGTH}
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="create-user-email"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Alamat Email <span className="text-rose-500">*</span>
              </label>
              <input
                id="create-user-email"
                type="email"
                required
                disabled={isSubmitting}
                maxLength={MAX_EMAIL_LENGTH}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Mis. nanda.scanner@ovation.id"
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Maks. {MAX_EMAIL_LENGTH} karakter • Harus unik
              </span>
            </div>

            <div>
              <label
                htmlFor="create-user-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Kata Sandi <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <input
                  id="create-user-password"
                  type={showPassword ? "text" : "password"}
                  required
                  disabled={isSubmitting}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Minimal 8 karakter"
                  className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi"
                      : "Tampilkan kata sandi"
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="flex justify-between text-[10px] mt-1">
                <span className="text-slate-400">
                  Minimal {MIN_PASSWORD_LENGTH} karakter (maks.{" "}
                  {MAX_PASSWORD_BYTES} byte UTF-8)
                </span>
                <span
                  className={`font-mono ${
                    passwordBytes > MAX_PASSWORD_BYTES
                      ? "text-rose-600 font-semibold"
                      : "text-slate-400"
                  }`}
                >
                  {passwordBytes} / {MAX_PASSWORD_BYTES} B
                </span>
              </div>
            </div>

            <div>
              <label
                htmlFor="create-user-role"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Role Akun <span className="text-rose-500">*</span>
              </label>
              <select
                id="create-user-role"
                disabled={isSubmitting}
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 font-medium focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
              >
                {allowedRoles.map((roleOpt) => (
                  <option key={roleOpt} value={roleOpt}>
                    {roleOpt}
                  </option>
                ))}
              </select>
              <div className="mt-2 p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-[11px] text-blue-800 flex items-start gap-2">
                <Info
                  className="w-4 h-4 text-[#3366cc] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  {actorRole === "SuperAdmin"
                    ? "Sebagai SuperAdmin, Anda dapat membuat akun dengan seluruh role (Customer, Scanner, Admin, atau SuperAdmin)."
                    : "Role Admin dan SuperAdmin hanya dapat dibuat oleh SuperAdmin. Anda dapat membuat akun Customer atau Scanner."}
                </span>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#3366cc] hover:brightness-105 rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Membuat Akun...</span>
                </>
              ) : (
                <span>Buat Pengguna</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

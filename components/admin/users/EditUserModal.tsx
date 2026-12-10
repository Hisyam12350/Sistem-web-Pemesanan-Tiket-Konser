"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { getUserInitials } from "@/lib/format";
import {
  getUtf8ByteLength,
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_BYTES,
  MAX_USERNAME_LENGTH,
  MIN_PASSWORD_LENGTH,
  MIN_USERNAME_LENGTH,
  ROLE_OPTIONS_META,
  validateUpdateUserPayload,
  type AdminUserItem,
  type UserRole,
} from "@/lib/userValidation";

interface EditUserModalProps {
  user: AdminUserItem;
  actorRole: UserRole;
  canDelete: boolean;
  onClose: () => void;
  onUpdated: (message: string) => void;
  onRequestDelete: (user: AdminUserItem) => void;
  onStaleNotFound: () => void;
  onSessionExpired: (message?: string) => void;
}

function getRolePillClass(role: UserRole): string {
  if (role === "SuperAdmin") return "bg-purple-100 text-purple-700";
  if (role === "Admin") return "bg-amber-100 text-amber-700";
  if (role === "Scanner") return "bg-emerald-100 text-emerald-700";
  return "bg-blue-100 text-[#3366cc]";
}

function getAvatarBgClass(role: UserRole): string {
  if (role === "SuperAdmin") return "bg-slate-900";
  if (role === "Admin") return "bg-amber-600";
  if (role === "Scanner") return "bg-emerald-600";
  return "bg-[#3366cc]";
}

export function EditUserModal({
  user,
  actorRole,
  canDelete,
  onClose,
  onUpdated,
  onRequestDelete,
  onStaleNotFound,
  onSessionExpired,
}: EditUserModalProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isMountedRef = useRef(true);

  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [selectedRole, setSelectedRole] = useState<UserRole>(user.role);
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStaleNotFound, setIsStaleNotFound] = useState(false);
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
    if (isSubmitting || isStaleNotFound) return;
    setErrorMsg(null);

    const diffPayload: {
      username?: string;
      email?: string;
      password?: string;
      role?: UserRole;
    } = {};

    const trimmedUsername = username.trim();
    const normalizedEmail = email.trim().toLowerCase();

    if (trimmedUsername !== user.username) {
      diffPayload.username = trimmedUsername;
    }
    if (normalizedEmail !== user.email.toLowerCase()) {
      diffPayload.email = normalizedEmail;
    }
    if (selectedRole !== user.role) {
      diffPayload.role = selectedRole;
    }
    if (newPassword !== "") {
      diffPayload.password = newPassword;
    }

    if (Object.keys(diffPayload).length === 0) {
      showError("Belum ada perubahan data yang dilakukan.");
      return;
    }

    const validation = validateUpdateUserPayload(diffPayload);
    if (!validation.ok) {
      showError(validation.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch(`/api/users/${user.id}`, {
        method: "PUT",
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
        if (response.status === 404) {
          setIsStaleNotFound(true);
          onStaleNotFound();
        } else if (response.status === 403 || response.status === 409) {
          onStaleNotFound();
        }
        showError(payload.message || "Gagal memperbarui data pengguna.");
        return;
      }

      const baseMsg =
        payload.message ||
        `Data pengguna "${trimmedUsername}" berhasil diperbarui.`;
      onUpdated(
        diffPayload.password
          ? `${baseMsg} Sesi login aktif pengguna telah dicabut.`
          : baseMsg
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

  const inputsDisabled = isSubmitting || isStaleNotFound;
  const passwordBytes = getUtf8ByteLength(newPassword);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#091e42]/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-user-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) {
          onClose();
        }
      }}
    >
      <div className="max-w-lg w-full max-h-[92vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header (Stitch d9d62d83) */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/70 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3
                id="edit-user-modal-title"
                className="text-sm font-heading font-bold text-slate-900"
              >
                Edit Pengguna &amp; Ubah Role
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-medium text-slate-600">
                PUT /api/users/{user.id}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Perbarui data akun atau ubah otorisasi role pengguna sesuai hak
              akses Anda.
            </p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Tutup modal edit pengguna"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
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

            {/* Target Identity Summary Card (Stitch d9d62d83) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-full ${getAvatarBgClass(
                    user.role
                  )} text-white font-bold text-xs flex items-center justify-center shrink-0`}
                >
                  {getUserInitials(user.username)}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-1.5">
                    <span>{user.username}</span>
                    <span className="font-mono text-[10px] text-slate-400 font-normal">
                      #{user.id}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {user.email}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getRolePillClass(
                    user.role
                  )}`}
                >
                  Role Saat Ini: {user.role}
                </span>
                {selectedRole !== user.role ? (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getRolePillClass(
                      selectedRole
                    )}`}
                  >
                    → {selectedRole}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Username & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="edit-user-username"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Username / Nama Lengkap
                </label>
                <input
                  id="edit-user-username"
                  type="text"
                  required
                  disabled={inputsDisabled}
                  minLength={MIN_USERNAME_LENGTH}
                  maxLength={MAX_USERNAME_LENGTH}
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
              </div>
              <div>
                <label
                  htmlFor="edit-user-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  Alamat Email
                </label>
                <input
                  id="edit-user-email"
                  type="email"
                  required
                  disabled={inputsDisabled}
                  maxLength={MAX_EMAIL_LENGTH}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
              </div>
            </div>

            {/* Optional Password Reset (for other users) */}
            <div>
              <label
                htmlFor="edit-user-password"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Reset Kata Sandi{" "}
                <span className="font-normal text-slate-400">(opsional)</span>
              </label>
              <div className="relative">
                <input
                  id="edit-user-password"
                  type={showPassword ? "text" : "password"}
                  disabled={inputsDisabled}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Kosongkan jika tidak ingin mereset kata sandi"
                  className="w-full text-xs px-3.5 py-2.5 pr-10 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={inputsDisabled}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={
                    showPassword
                      ? "Sembunyikan kata sandi baru"
                      : "Tampilkan kata sandi baru"
                  }
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer disabled:opacity-50"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className="flex justify-between items-center text-[10px] mt-1 gap-2">
                <span className="text-slate-400">
                  Min. {MIN_PASSWORD_LENGTH} karakter jika diisi • Seluruh sesi
                  aktif pengguna otomatis dicabut.
                </span>
                {newPassword ? (
                  <span
                    className={`font-mono shrink-0 ${
                      passwordBytes > MAX_PASSWORD_BYTES
                        ? "text-rose-600 font-semibold"
                        : "text-slate-400"
                    }`}
                  >
                    {passwordBytes} / {MAX_PASSWORD_BYTES} B
                  </span>
                ) : null}
              </div>
            </div>

            {/* 4 Visual Role Selection Cards (Stitch d9d62d83) */}
            <div>
              <div className="block text-xs font-semibold text-slate-700 mb-2">
                Peran &amp; Hak Akses (Role)
              </div>
              <div
                role="radiogroup"
                aria-label="Pilih role pengguna"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
              >
                {ROLE_OPTIONS_META.map((opt) => {
                  const isLockedForAdmin =
                    opt.superAdminOnly && actorRole !== "SuperAdmin";
                  const isSelected = selectedRole === opt.role;
                  const disabled = inputsDisabled || isLockedForAdmin;

                  return (
                    <button
                      key={opt.role}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={disabled}
                      onClick={() => {
                        if (!disabled) {
                          setSelectedRole(opt.role);
                          if (errorMsg) setErrorMsg(null);
                        }
                      }}
                      className={`p-3 rounded-xl text-left transition-all disabled:cursor-not-allowed ${
                        isSelected
                          ? "border-2 border-[#3366cc] bg-blue-50/50 cursor-pointer disabled:opacity-70"
                          : isLockedForAdmin
                            ? "border border-slate-200 bg-slate-50/80 opacity-75 cursor-not-allowed"
                            : "border border-slate-200 bg-white hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={`text-xs ${
                            isSelected
                              ? "font-bold text-[#094cb2]"
                              : "font-semibold text-slate-800"
                          }`}
                        >
                          {opt.label}
                        </span>
                        {isSelected ? (
                          <span className="w-4 h-4 rounded-full bg-[#3366cc] text-white flex items-center justify-center shrink-0">
                            <Check className="w-2.5 h-2.5" aria-hidden="true" />
                          </span>
                        ) : opt.superAdminOnly ? (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-100 text-purple-700 shrink-0">
                            Hanya SuperAdmin
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {opt.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Authorization Rule Banner */}
            <div className="p-3 bg-amber-50 border border-amber-200/80 rounded-xl text-[11px] text-amber-800 flex items-start gap-2.5">
              <ShieldCheck
                className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                <strong className="font-semibold">Aturan Otorisasi API:</strong>{" "}
                Admin hanya dapat mengubah role antara Customer ⇄ Scanner.
                SuperAdmin dapat mengubah seluruh role (kecuali menurunkan role
                sendiri).
              </span>
            </div>
          </div>

          {/* Footer (Stitch d9d62d83) */}
          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div>
              {canDelete && !isStaleNotFound ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => onRequestDelete(user)}
                  className="px-3 py-2 text-xs font-semibold text-rose-600 border border-rose-200 bg-white hover:bg-rose-50 rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hapus Akun</span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                {isStaleNotFound ? "Tutup" : "Batal"}
              </button>
              {!isStaleNotFound ? (
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#094cb2] hover:bg-[#3366cc] rounded-xl shadow-xs transition-all inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Perubahan</span>
                  )}
                </button>
              ) : null}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  X,
} from "lucide-react";

type SubmitStatus = "idle" | "loading" | "success";

interface SessionLoginResponse {
  success?: boolean;
  message?: string;
  redirectTo?: string;
}

export function InternalLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState<SubmitStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showForgotNotice, setShowForgotNotice] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "loading" || status === "success") return;

    setErrorMessage(null);
    setStatus("loading");

    try {
      const response = await fetch("/api/session/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = (await response
        .json()
        .catch(() => ({}))) as SessionLoginResponse;

      if (!response.ok || !data.success) {
        setErrorMessage(
          data.message || "Email atau kata sandi tidak dapat diverifikasi."
        );
        setStatus("idle");
        return;
      }

      setStatus("success");
      window.location.replace(data.redirectTo || "/admin/dashboard");
    } catch {
      setErrorMessage(
        "Gagal menghubungi server aplikasi. Periksa koneksi dan coba lagi."
      );
      setStatus("idle");
    }
  }

  return (
    <>
      {/* Inside Card Header */}
      <div className="mb-6">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-[#094cb2] text-xs font-semibold mb-3">
          <Shield className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="tracking-wide text-[11px]">
            AKSES PETUGAS &amp; ADMIN
          </span>
        </div>
        <h1 className="text-2xl font-bold font-heading text-slate-900 tracking-tight mb-2">
          Masuk ke Portal Internal
        </h1>
        <p className="text-slate-500 text-sm leading-relaxed">
          Gunakan akun resmi Anda untuk mengelola konser, kursi, atau validasi
          QR Gate.
        </p>
      </div>

      {/* API / Validation Error Banner */}
      {errorMessage ? (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 leading-relaxed"
        >
          <AlertCircle
            className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">{errorMessage}</div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Tutup pesan kesalahan"
            className="text-rose-500 hover:text-rose-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Inline Forgot Password Notice (replaces browser alert) */}
      {showForgotNotice ? (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-slate-700 leading-relaxed"
        >
          <Shield
            className="w-4 h-4 text-[#094cb2] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1">
            <span className="font-semibold text-slate-900">
              Reset Kredensial Internal:
            </span>{" "}
            Silakan hubungi SuperAdmin internal untuk permohonan pembaruan kata
            sandi akun petugas Anda.
          </div>
          <button
            type="button"
            onClick={() => setShowForgotNotice(false)}
            aria-label="Tutup informasi lupa sandi"
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {/* Form (POST /api/session/login -> POST /api/auth/login) */}
      <form className="space-y-4" onSubmit={handleSubmit}>
        {/* Field 1: Email Resmi */}
        <div>
          <label
            className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-2"
            htmlFor="email"
          >
            EMAIL RESMI PETUGAS / ADMIN
          </label>
          <div className="relative rounded-xl shadow-xs">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Mail className="w-4 h-4" aria-hidden="true" />
            </div>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={status !== "idle"}
              placeholder="admin@ovation.id"
              className="block w-full pl-10 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#094cb2] focus:ring-2 focus:ring-blue-100 transition-all disabled:bg-slate-50 disabled:text-slate-500"
            />
          </div>
        </div>

        {/* Field 2: Kata Sandi */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <label
              className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider"
              htmlFor="password"
            >
              KATA SANDI
            </label>
            <button
              type="button"
              onClick={() => setShowForgotNotice((prev) => !prev)}
              className="text-xs text-[#094cb2] hover:underline font-medium cursor-pointer"
            >
              Lupa sandi?
            </button>
          </div>
          <div className="relative rounded-xl shadow-xs">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </div>
            <input
              id="password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={status !== "idle"}
              placeholder="Masukkan kata sandi Anda"
              className="block w-full pl-10 pr-11 py-3 bg-white border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#094cb2] focus:ring-2 focus:ring-blue-100 transition-all disabled:bg-slate-50 disabled:text-slate-500"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={
                showPassword
                  ? "Sembunyikan kata sandi"
                  : "Tampilkan kata sandi"
              }
              title="Tampilkan / Sembunyikan sandi"
              className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Eye className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Security Notice Box */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-800 leading-relaxed">
          <AlertTriangle
            className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">Perlindungan Rate Limit:</span>{" "}
            Maksimal 10 percobaan login per 15 menit. Role akun (SuperAdmin,
            Admin Event, Scanner) otomatis diarahkan sesuai hak akses.
          </div>
        </div>

        {/* Primary CTA Button */}
        <button
          type="submit"
          disabled={status !== "idle"}
          className="w-full h-12 rounded-xl text-white font-heading font-medium text-sm bg-gradient-to-r from-[#094cb2] to-[#3366cc] shadow-md shadow-blue-600/20 hover:shadow-lg transition-all active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-80 disabled:cursor-not-allowed"
        >
          {status === "loading" ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              <span>Memverifikasi Kredensial...</span>
            </>
          ) : status === "success" ? (
            <>
              <span>Akses Diberikan</span>
              <Check className="w-4 h-4" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Masuk ke Panel</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </button>
      </form>
    </>
  );
}

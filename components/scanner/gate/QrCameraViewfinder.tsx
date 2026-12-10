"use client";

import { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  Usb,
  VideoOff,
} from "lucide-react";

export type CameraSourceValue = "auto" | "usb-hid" | string;

interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

interface QrCameraViewfinderProps {
  source: CameraSourceValue;
  onSourceChange: (value: CameraSourceValue) => void;
  isCameraEnabled: boolean;
  isSubmitting: boolean;
  disabled: boolean;
  disabledReason?: string;
  onCodeDetected: (code: string) => void;
}

interface StreamStatusState {
  key: string;
  phase: "live" | "error";
  errorMessage: string | null;
  resolutionLabel: string | null;
}

const SAME_CODE_COOLDOWN_MS = 3000;
const DECODE_INTERVAL_MS = 120;

export function QrCameraViewfinder({
  source,
  onSourceChange,
  isCameraEnabled,
  isSubmitting,
  disabled,
  disabledReason,
  onCodeDetected,
}: QrCameraViewfinderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCodeDetectedRef = useRef(onCodeDetected);
  const isSubmittingRef = useRef(isSubmitting);
  const lastDecodedRef = useRef<{ code: string; at: number }>({
    code: "",
    at: 0,
  });

  const [cameras, setCameras] = useState<CameraDeviceOption[]>([]);
  const [retryNonce, setRetryNonce] = useState(0);
  const [streamState, setStreamState] = useState<StreamStatusState>({
    key: "",
    phase: "live",
    errorMessage: null,
    resolutionLabel: null,
  });

  useEffect(() => {
    onCodeDetectedRef.current = onCodeDetected;
  }, [onCodeDetected]);

  useEffect(() => {
    isSubmittingRef.current = isSubmitting;
  }, [isSubmitting]);

  const isUsbMode = source === "usb-hid";
  const shouldRunCamera = !disabled && isCameraEnabled && !isUsbMode;
  const activeStreamKey = shouldRunCamera
    ? `cam-${source}-${retryNonce}`
    : "";

  // Listen to USB webcam hot-plug / unplug events to keep the camera dropdown accurate
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== "function"
    ) {
      return;
    }

    let cancelled = false;
    async function syncDevices() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        const videoInputs = devices
          .filter((d) => d.kind === "videoinput")
          .map((d, index) => ({
            deviceId: d.deviceId,
            label: d.label?.trim() || `Kamera #${index + 1}`,
          }))
          .filter((d) => Boolean(d.deviceId));
        setCameras(videoInputs);
      } catch {
        // Ignore device enumeration errors
      }
    }

    const mediaDevices = navigator.mediaDevices;
    const handleDeviceChange = () => {
      void syncDevices();
    };
    mediaDevices.addEventListener?.("devicechange", handleDeviceChange);

    return () => {
      cancelled = true;
      mediaDevices.removeEventListener?.("devicechange", handleDeviceChange);
    };
  }, []);

  // Enumerate cameras + start/stop getUserMedia stream & jsQR decode loop
  useEffect(() => {
    if (!activeStreamKey) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let activeVideoTrack: MediaStreamTrack | null = null;
    let handleTrackEnded: (() => void) | null = null;
    let rafId = 0;
    let lastDecodeTs = 0;

    async function refreshCameraList() {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        if (cancelled) return;
        const videoInputs = devices
          .filter((d) => d.kind === "videoinput")
          .map((d, index) => ({
            deviceId: d.deviceId,
            label: d.label?.trim() || `Kamera #${index + 1}`,
          }))
          .filter((d) => Boolean(d.deviceId));
        setCameras(videoInputs);
      } catch {
        // Ignore device enumeration errors
      }
    }

    async function startCamera() {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        if (!cancelled) {
          setStreamState({
            key: activeStreamKey,
            phase: "error",
            errorMessage:
              "Browser atau koneksi non-HTTPS ini tidak mendukung akses kamera. Gunakan Input Manual / Scanner USB di bawah.",
            resolutionLabel: null,
          });
        }
        return;
      }

      const videoConstraints: MediaTrackConstraints =
        source === "auto"
          ? {
              facingMode: { ideal: "environment" },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              deviceId: { exact: source },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        videoEl.srcObject = stream;
        await videoEl.play().catch(() => {});

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        activeVideoTrack = stream.getVideoTracks()[0] ?? null;
        if (activeVideoTrack) {
          handleTrackEnded = () => {
            if (cancelled) return;
            if (rafId) {
              window.cancelAnimationFrame(rafId);
              rafId = 0;
            }
            setStreamState({
              key: activeStreamKey,
              phase: "error",
              errorMessage:
                "Koneksi perangkat kamera terputus di tengah sesi. Periksa sambungan kamera lalu klik Coba Lagi.",
              resolutionLabel: null,
            });
          };
          activeVideoTrack.addEventListener("ended", handleTrackEnded);
        }

        const trackSettings = activeVideoTrack?.getSettings();
        const resLabel =
          trackSettings?.width && trackSettings?.height
            ? `${trackSettings.width}×${trackSettings.height}`
            : null;

        setStreamState({
          key: activeStreamKey,
          phase: "live",
          errorMessage: null,
          resolutionLabel: resLabel,
        });

        void refreshCameraList();

        const decodeTick = (ts: number) => {
          if (cancelled) return;
          rafId = window.requestAnimationFrame(decodeTick);

          if (document.hidden) return;
          if (ts - lastDecodeTs < DECODE_INTERVAL_MS) return;
          lastDecodeTs = ts;

          if (isSubmittingRef.current) return;

          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (
            !video ||
            !canvas ||
            video.readyState < 2 ||
            video.videoWidth === 0 ||
            video.videoHeight === 0
          ) {
            return;
          }

          // Downscale large camera frames to max 720px wide for fast CPU-friendly QR decoding
          const scale = Math.min(1, 720 / video.videoWidth);
          const targetWidth = Math.max(1, Math.round(video.videoWidth * scale));
          const targetHeight = Math.max(
            1,
            Math.round(video.videoHeight * scale)
          );

          if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
            canvas.width = targetWidth;
            canvas.height = targetHeight;
          }

          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          if (!ctx) return;

          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          const imageData = ctx.getImageData(0, 0, targetWidth, targetHeight);
          const decoded = jsQR(
            imageData.data,
            imageData.width,
            imageData.height,
            { inversionAttempts: "attemptBoth" }
          );

          const rawText = decoded?.data?.trim();
          if (!rawText) return;

          const now = Date.now();
          if (
            lastDecodedRef.current.code === rawText &&
            now - lastDecodedRef.current.at < SAME_CODE_COOLDOWN_MS
          ) {
            return;
          }

          lastDecodedRef.current = { code: rawText, at: now };
          onCodeDetectedRef.current(rawText);
        };

        rafId = window.requestAnimationFrame(decodeTick);
      } catch (err) {
        if (cancelled) return;
        let message =
          "Kamera tidak dapat diakses. Gunakan Input Manual / Scanner USB di bawah.";
        if (err instanceof Error) {
          if (
            err.name === "NotAllowedError" ||
            err.name === "PermissionDeniedError"
          ) {
            message =
              "Izin akses kamera ditolak oleh browser. Izinkan kamera pada address bar atau gunakan Input Manual / Scanner USB.";
          } else if (
            err.name === "NotFoundError" ||
            err.name === "DevicesNotFoundError"
          ) {
            message =
              "Perangkat kamera tidak ditemukan. Beralih ke Mode USB Barcode/QR Scanner atau ketik kode tiket manual.";
          } else if (
            err.name === "NotReadableError" ||
            err.name === "TrackStartError"
          ) {
            message =
              "Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi lain atau pilih kamera berbeda.";
          } else if (err.name === "OverconstrainedError") {
            message =
              "Perangkat kamera yang dipilih tidak lagi tersedia atau tidak mendukung konfigurasi ini. Coba beralih ke Kamera Otomatis.";
          }
        }
        setStreamState({
          key: activeStreamKey,
          phase: "error",
          errorMessage: message,
          resolutionLabel: null,
        });
      }
    }

    void startCamera();

    const videoElForCleanup = videoRef.current;
    return () => {
      cancelled = true;
      lastDecodedRef.current = { code: "", at: 0 };
      if (activeVideoTrack && handleTrackEnded) {
        activeVideoTrack.removeEventListener("ended", handleTrackEnded);
      }
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (videoElForCleanup) {
        videoElForCleanup.srcObject = null;
      }
    };
  }, [activeStreamKey, source]);

  const hasSelectedDeviceInList =
    source === "auto" ||
    source === "usb-hid" ||
    cameras.some((cam) => cam.deviceId === source);

  const isStartingCamera =
    Boolean(activeStreamKey) && streamState.key !== activeStreamKey;
  const isCameraLive =
    Boolean(activeStreamKey) &&
    streamState.key === activeStreamKey &&
    streamState.phase === "live";
  const isCameraError =
    Boolean(activeStreamKey) &&
    streamState.key === activeStreamKey &&
    streamState.phase === "error";

  const statusPill = disabled
    ? {
        dotClass: "bg-slate-400",
        textClass: "text-slate-300",
        label: "TERMINAL TERKUNCI",
      }
    : isUsbMode
      ? {
          dotClass: "bg-sky-400",
          textClass: "text-sky-300",
          label: "USB HID MODE",
        }
      : !isCameraEnabled
        ? {
            dotClass: "bg-amber-400",
            textClass: "text-amber-300",
            label: "KAMERA JEDA",
          }
        : isStartingCamera
          ? {
              dotClass: "bg-blue-400 animate-pulse",
              textClass: "text-blue-300",
              label: "MENGHUBUNGKAN KAMERA...",
            }
          : isCameraError
            ? {
                dotClass: "bg-rose-400",
                textClass: "text-rose-300",
                label: "KAMERA TIDAK TERSEDIA",
              }
            : {
                dotClass: "bg-emerald-400 animate-pulse",
                textClass: "text-emerald-400",
                label: streamState.resolutionLabel
                  ? `CAM_LIVE • ${streamState.resolutionLabel}`
                  : "CAM_LIVE • READY",
              };

  return (
    <div className="space-y-4">
      {/* Header + Camera Source Dropdown */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-heading font-bold text-slate-900">
            Pemindai QR Kamera Live
          </h2>
          <p className="text-xs text-slate-500">
            Arahkan QR tiket pengunjung ke dalam kotak bidik
          </p>
        </div>
        <select
          aria-label="Sumber Kamera atau Mode Scanner"
          disabled={disabled}
          value={source}
          onChange={(e) => onSourceChange(e.target.value)}
          className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#3366cc]/20 focus:border-[#3366cc] max-w-[240px] disabled:opacity-60"
        >
          <option value="auto">Kamera Otomatis (Belakang / Default)</option>
          {!hasSelectedDeviceInList ? (
            <option value={source}>Kamera Terpilih (Tidak Terdeteksi)</option>
          ) : null}
          {cameras.map((cam) => (
            <option key={cam.deviceId} value={cam.deviceId}>
              {cam.label}
            </option>
          ))}
          <option value="usb-hid">Mode USB Barcode/QR Scanner</option>
        </select>
      </div>

      {/* Dark Camera Preview Viewfinder (Stitch 2dfaa0e1) */}
      <div className="relative w-full aspect-[16/10] bg-[#061329] rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center">
        {/* Live Video Stream */}
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
            isCameraLive ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        />

        {/* Hidden Offscreen Canvas for jsQR Decoding */}
        <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

        {/* Subtle Cyan Dot-Grid Overlay */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            isCameraLive ? "opacity-10" : "opacity-15"
          }`}
          style={{
            backgroundImage: "radial-gradient(#38bdf8 1px, transparent 1px)",
            backgroundSize: "20px 20px",
          }}
        />

        {/* Top-left Status Pill */}
        <div
          className={`absolute top-3.5 left-3.5 z-10 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/85 border border-slate-700 text-[11px] font-mono ${statusPill.textClass}`}
        >
          <span className={`w-2 h-2 rounded-full ${statusPill.dotClass}`} />
          <span>{statusPill.label}</span>
        </div>

        {/* Submitting Badge Top-Right */}
        {isSubmitting ? (
          <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#094cb2]/90 border border-blue-400/40 text-[11px] font-mono text-white">
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>MEMVALIDASI...</span>
          </div>
        ) : null}

        {/* Center Content: Live Reticle vs Paused/USB/Error/Locked Overlay */}
        {disabled ? (
          <div className="relative z-10 text-center px-6 max-w-sm space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-slate-800/90 border border-slate-700 text-slate-300 mx-auto flex items-center justify-center">
              <Lock className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="text-sm font-heading font-bold text-white">
              Pemindaian Gate Dikunci
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {disabledReason ||
                "Event ini tidak dalam status aktif untuk pemindaian baru."}
            </p>
          </div>
        ) : isUsbMode ? (
          <div className="relative z-10 text-center px-6 max-w-sm space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-300 mx-auto flex items-center justify-center">
              <Usb className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="text-sm font-heading font-bold text-white">
              Mode USB Barcode / QR Scanner Aktif
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Kamera dinonaktifkan untuk menghemat baterai. Arahkan kursor pada
              kolom input di bawah lalu tembak QR pengunjung menggunakan alat
              scanner USB.
            </p>
          </div>
        ) : !isCameraEnabled ? (
          <div className="relative z-10 text-center px-6 max-w-sm space-y-2.5">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-300 mx-auto flex items-center justify-center">
              <CameraOff className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="text-sm font-heading font-bold text-white">
              Kamera Sedang Dijeda
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Centang <strong>Kamera Aktif</strong> di bawah untuk melanjutkan
              pemindaian QR live, atau gunakan input manual.
            </p>
          </div>
        ) : isCameraError ? (
          <div className="relative z-10 text-center px-6 max-w-md space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-400/30 text-rose-300 mx-auto flex items-center justify-center">
              <VideoOff className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="text-sm font-heading font-bold text-white">
              Kamera Tidak Dapat Diakses
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {streamState.errorMessage}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Coba Lagi</span>
              </button>
              {source !== "auto" ? (
                <button
                  type="button"
                  onClick={() => onSourceChange("auto")}
                  className="px-3.5 py-1.5 rounded-xl bg-[#094cb2] hover:bg-[#094cb2]/90 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  Kamera Otomatis
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          /* Live or Connecting Scanning Reticle Box */
          <div className="relative z-10 w-44 h-44 sm:w-52 sm:h-52 pointer-events-none">
            {/* 4 Cyan Corner Brackets */}
            <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#38bdf8] rounded-tl-lg" />
            <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#38bdf8] rounded-tr-lg" />
            <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#38bdf8] rounded-bl-lg" />
            <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#38bdf8] rounded-br-lg" />

            {isStartingCamera ? (
              <div className="w-full h-full flex flex-col items-center justify-center text-sky-300/80 gap-2">
                <Camera className="w-10 h-10 animate-pulse" aria-hidden="true" />
                <span className="text-[11px] font-mono">Memulai kamera...</span>
              </div>
            ) : (
              <>
                <div className="w-full h-full flex items-center justify-center text-white/15">
                  <QrCode className="w-14 h-14" aria-hidden="true" />
                </div>
                <div className="animate-scan-laser absolute left-2 right-2 h-0.5 bg-gradient-to-r from-transparent via-[#38bdf8] to-transparent shadow-[0_0_12px_#38bdf8]" />
              </>
            )}
          </div>
        )}

        {/* Bottom-center Hint */}
        {isCameraLive ? (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-slate-900/85 border border-slate-700 text-[11px] text-slate-200 whitespace-nowrap">
            Posisikan QR Code di tengah area bidik • Cooldown 3d
          </div>
        ) : null}
      </div>
    </div>
  );
}

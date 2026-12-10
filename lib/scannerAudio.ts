"use client";

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === "closed") {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number
) {
  const now = ctx.currentTime + startOffsetSec;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  oscillator.connect(gain);
  gain.connect(ctx.destination);

  oscillator.start(now);
  oscillator.stop(now + durationSec + 0.02);
}

function scheduleBeepTones(
  ctx: AudioContext,
  kind: "success" | "duplicate" | "error"
) {
  if (kind === "success") {
    playTone(ctx, 880, 0, 0.09, "sine", 0.16);
    playTone(ctx, 1175, 0.1, 0.14, "sine", 0.18);
    return;
  }

  if (kind === "duplicate") {
    playTone(ctx, 390, 0, 0.12, "triangle", 0.18);
    playTone(ctx, 310, 0.14, 0.18, "triangle", 0.18);
    return;
  }

  playTone(ctx, 220, 0, 0.28, "sawtooth", 0.13);
}

/**
 * Play crisp synthesized Web Audio API feedback without external audio files.
 * Awaits AudioContext.resume() when suspended so the first beep is never clipped.
 */
export function playScanBeep(kind: "success" | "duplicate" | "error"): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === "suspended") {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            scheduleBeepTones(ctx, kind);
          }
        })
        .catch(() => {});
      return;
    }

    scheduleBeepTones(ctx, kind);
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return null;
    if (!sharedCtx) {
      sharedCtx = new Ctx();
    }
    if (sharedCtx.state === "suspended") {
      void sharedCtx.resume();
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

/**
 * Quiet 45ms tactile glass tick for manual copy clicks.
 */
export function playCopyTick(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.045);

    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    // Ignore audio hardware restrictions
  }
}

/**
 * Musical two-note Apple/Droppy harmonic fifth chime when OCR completes.
 */
export function playOcrSuccessChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;

    // Fundamental note A5 (880 Hz) -> E6 (1318.5 Hz)
    const primary = ctx.createOscillator();
    const primaryGain = ctx.createGain();
    primary.type = "sine";
    primary.frequency.setValueAtTime(880, now);
    primary.frequency.setValueAtTime(1318.5, now + 0.065);
    primaryGain.gain.setValueAtTime(0.001, now);
    primaryGain.gain.linearRampToValueAtTime(0.06, now + 0.015);
    primaryGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    primary.connect(primaryGain);
    primaryGain.connect(ctx.destination);
    primary.start(now);
    primary.stop(now + 0.23);

    // Subtle octave shimmer overtone (1760 Hz)
    const shimmer = ctx.createOscillator();
    const shimmerGain = ctx.createGain();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(1760, now + 0.065);
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.setValueAtTime(0.02, now + 0.068);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(ctx.destination);
    shimmer.start(now + 0.065);
    shimmer.stop(now + 0.22);
  } catch {
    // Ignore audio hardware restrictions
  }
}

/**
 * Subtle soft low tone for OCR errors.
 */
export function playErrorThud(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(170, now + 0.09);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  } catch {
    // Ignore audio hardware restrictions
  }
}

/**
 * Optional, user-triggered hospital bedside monitor audio synthesizer.
 * Uses pure Web Audio API oscillators (zero external audio files).
 * Strictly off by default; toggled only via explicit user click.
 */
class ClinicalAudio {
  private ctx: AudioContext | null = null;
  public enabled = false;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Explicitly unlock AudioContext inside a user click gesture */
  public unlock() {
    if (!this.enabled) return;
    this.ensureContext();
  }

  /** Crisp medical "tit" tone helper */
  private emitTit(freq: number, durationSec = 0.055, peakGain = 0.085, startOffset = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Pure sine at mid-high frequency gives the classic crisp hospital monitor "tit"
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peakGain, start + 0.005);
    gain.gain.setValueAtTime(peakGain, start + Math.max(0.01, durationSec - 0.014));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.01);
  }

  /** Rhythmic scanner pulse: sharp "tit, tit, tit, tit" synchronized with the 60s scan */
  public playScanTick(isAlert = false) {
    this.emitTit(isAlert ? 1180 : 1480, 0.052, 0.095, 0);
  }

  /** Crisp SpO2-modulated hospital pulse-oximeter "tit" beep */
  public playPulseBeep(spo2: number) {
    const clampedSpo2 = Math.max(85, Math.min(100, spo2));
    const freq = 980 + (clampedSpo2 - 85) * 32;
    this.emitTit(freq, 0.055, 0.065, 0);
  }

  /** Crisp double "tit-tit" when scanner locks onto a new organ */
  public playScanLock(isAlert = false) {
    const freq = isAlert ? 1120 : 1680;
    this.emitTit(freq, 0.045, 0.085, 0);
    this.emitTit(freq, 0.045, 0.085, 0.085);
  }

  /** Triple crisp "tit-tit-tit" when 60-second scan completes */
  public playScanComplete() {
    this.emitTit(1320, 0.06, 0.09, 0);
    this.emitTit(1568, 0.06, 0.09, 0.11);
    this.emitTit(1976, 0.12, 0.1, 0.22);
  }
}

export const clinicalAudio = new ClinicalAudio();

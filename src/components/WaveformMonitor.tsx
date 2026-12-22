import { useEffect, useRef } from 'react';
import type { Biometrics } from '../types/clinical';
import { clinicalAudio } from '../utils/audioPulse';

interface WaveformMonitorProps {
  biometrics: Biometrics;
  liveMode: boolean;
  audioEnabled: boolean;
}

/** Realistic P-Q-R-S-T ECG Lead II normalized curve for cycle t in [0, 1) */
function sampleECG(t: number): number {
  let v = 0;
  v += 0.14 * Math.exp(-Math.pow((t - 0.16) / 0.026, 2));
  v -= 0.12 * Math.exp(-Math.pow((t - 0.255) / 0.011, 2));
  v += 1.0 * Math.exp(-Math.pow((t - 0.285) / 0.013, 2));
  v -= 0.28 * Math.exp(-Math.pow((t - 0.315) / 0.013, 2));
  v += 0.28 * Math.exp(-Math.pow((t - 0.51) / 0.045, 2));
  v += 0.012 * Math.sin(t * Math.PI * 2);
  return v;
}

/** Realistic SpO2 Plethysmograph (PPG) with systolic upstroke + dicrotic notch */
function samplePPG(t: number): number {
  const p = (t - 0.14 + 1) % 1;
  const systolic = Math.pow(Math.sin(Math.min(1, p * 2.2) * Math.PI), 1.65) * 0.92;
  const dicrotic = 0.28 * Math.exp(-Math.pow((p - 0.44) / 0.085, 2));
  const decay = p > 0.45 ? 0.14 * Math.exp(-(p - 0.45) * 5.2) : 0;
  return systolic * (p < 0.45 ? 1 : 0.2) + dicrotic + decay - 0.32;
}

/** Realistic Arterial Pressure Waveform (ABP) normalized [0..1] */
function sampleABP(t: number): number {
  const p = (t - 0.09 + 1) % 1;
  if (p < 0.14) return Math.sin((p / 0.14) * (Math.PI / 2));
  if (p < 0.32) return 1 - 0.36 * ((p - 0.14) / 0.18);
  if (p < 0.42) return 0.64 + 0.09 * Math.sin(((p - 0.32) / 0.1) * Math.PI);
  return 0.64 * Math.exp(-(p - 0.42) * 3.1);
}

const WAVE_COLORS = {
  ecg: '#15803d', // Hijau gelap (sama persis dengan angka Nadi)
  ppg: '#1d4ed8', // Biru gelap (sama persis dengan angka SpO₂)
  abp: '#b91c1c', // Merah gelap (sama persis dengan angka Napas)
} as const;

const MONITOR_BG = '#070E1A';

export function WaveformMonitor({ biometrics, liveMode, audioEnabled }: WaveformMonitorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bioRef = useRef<Biometrics>(biometrics);
  const audioRef = useRef<boolean>(audioEnabled);
  const liveRef = useRef<boolean>(liveMode);

  bioRef.current = biometrics;
  audioRef.current = audioEnabled;
  liveRef.current = liveMode;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTime = performance.now();
    let phase = 0;
    let sweepX = 0;
    let lastBeatIdx = -1;
    let traceSamples: Array<{ x: number; ecg: number; ppg: number; abp: number } | null> = [];
    let currentWidth = 0;
    let currentHeight = 0;

    const drawGrid = (c: CanvasRenderingContext2D, w: number, h: number) => {
      c.save();
      c.strokeStyle = 'rgba(34, 211, 238, 0.05)';
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 28) {
        c.beginPath();
        c.moveTo(x + 0.5, 0);
        c.lineTo(x + 0.5, h);
        c.stroke();
      }
      for (let y = 0; y < h; y += 22) {
        c.beginPath();
        c.moveTo(0, y + 0.5);
        c.lineTo(w, y + 0.5);
        c.stroke();
      }
      c.strokeStyle = 'rgba(30, 49, 79, 0.72)';
      c.beginPath();
      c.moveTo(0, Math.floor(h / 3) + 0.5);
      c.lineTo(w, Math.floor(h / 3) + 0.5);
      c.moveTo(0, Math.floor((h * 2) / 3) + 0.5);
      c.lineTo(w, Math.floor((h * 2) / 3) + 0.5);
      c.stroke();
      c.restore();
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.floor(rect.width));
      const h = Math.max(88, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        currentWidth = w;
        currentHeight = h;
        traceSamples = new Array(w + 1).fill(null);
        sweepX = 0;
        ctx.fillStyle = MONITOR_BG;
        ctx.fillRect(0, 0, w, h);
        drawGrid(ctx, w, h);
      }
    };

    const drawStaticSnapshot = () => {
      const w = currentWidth || 240;
      const h = currentHeight || 120;
      ctx.fillStyle = MONITOR_BG;
      ctx.fillRect(0, 0, w, h);
      drawGrid(ctx, w, h);
      const bio = bioRef.current;
      const beatsPerWidth = (w / 128) * (bio.heartRate / 72);
      const laneH = h / 3;

      const drawCurve = (color: string, yFn: (t: number) => number) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let x = 0; x < w; x += 2) {
          const t = ((x / w) * beatsPerWidth) % 1;
          const y = yFn(t);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };
      drawCurve(WAVE_COLORS.ecg, (t) => laneH * 0.68 - sampleECG(t) * laneH * 0.48);
      drawCurve(WAVE_COLORS.ppg, (t) => laneH * 1.56 - samplePPG(t) * laneH * 0.46);
      drawCurve(WAVE_COLORS.abp, (t) => laneH * 2.76 - sampleABP(t) * laneH * 0.48);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    if (prefersReduced) {
      drawStaticSnapshot();
      return () => ro.disconnect();
    }

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const w = currentWidth;
      const h = currentHeight;
      if (w <= 0 || h <= 0) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }
      const laneH = h / 3;
      const bio = bioRef.current;
      const bpm = Math.max(40, Math.min(150, bio.heartRate));
      const speedPx = liveRef.current ? 118 : 80;
      const gapWidth = 22;

      const prevX = sweepX;
      const nextX = sweepX + speedPx * dt;
      const stepCount = Math.max(1, Math.ceil(nextX - prevX));

      // Sub-step along x so high-speed sweeps stay crisp and smooth (never losing R-wave peaks)
      let headEcg = 0;
      let headPpg = 0;
      let headAbp = 0;
      let headCol = 0;

      for (let s = 1; s <= stepCount; s++) {
        const subDt = dt / stepCount;
        phase += (bpm / 60) * subDt;
        const currentBeatIdx = Math.floor(phase);
        const t = phase - currentBeatIdx;

        if (currentBeatIdx !== lastBeatIdx && t >= 0.27 && t <= 0.42) {
          lastBeatIdx = currentBeatIdx;
          if (audioRef.current) clinicalAudio.playPulseBeep(bio.spo2);
        }

        const ecgY = laneH * 0.68 - sampleECG(t) * laneH * 0.48;
        const ppgY = laneH * 1.56 - samplePPG(t) * (laneH * 0.42 * Math.max(0.55, Math.min(1.05, bio.perfusionIndex / 4.2)));
        const abpY = laneH * 2.78 - sampleABP(t) * (laneH * 0.50 * Math.max(0.5, Math.min(1.05, (bio.systolic - bio.diastolic) / 52)));

        const xi = Math.floor((prevX + (nextX - prevX) * (s / stepCount)) % w);
        traceSamples[xi] = { x: xi, ecg: ecgY, ppg: ppgY, abp: abpY };

        // Clear leading erase window ahead of the cursor
        for (let g = 1; g <= gapWidth; g++) {
          traceSamples[(xi + g) % w] = null;
        }

        headCol = xi;
        headEcg = ecgY;
        headPpg = ppgY;
        headAbp = abpY;
      }

      sweepX = nextX % w;

      // Clean full redraw guarantees pure exact hex color with zero white-dot ghosting or muddy blur
      ctx.fillStyle = MONITOR_BG;
      ctx.fillRect(0, 0, w, h);
      drawGrid(ctx, w, h);

      const drawChannel = (channel: 'ecg' | 'ppg' | 'abp', color: string) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();
        let drawing = false;
        let prevIdx = -1;
        for (let i = 0; i < w; i++) {
          const pt = traceSamples[i];
          if (!pt) {
            drawing = false;
            prevIdx = -1;
            continue;
          }
          const y = pt[channel];
          if (!drawing || i - prevIdx > 4) {
            ctx.moveTo(i + 0.5, y);
            drawing = true;
          } else {
            ctx.lineTo(i + 0.5, y);
          }
          prevIdx = i;
        }
        ctx.stroke();
        ctx.restore();
      };

      drawChannel('ecg', WAVE_COLORS.ecg);
      drawChannel('ppg', WAVE_COLORS.ppg);
      drawChannel('abp', WAVE_COLORS.abp);

      // Leading cursor dot uses the exact same channel color as the line and numeric readout
      const drawDot = (cx: number, cy: number, color: string) => {
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx + 0.5, cy, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawDot(headCol, headEcg, WAVE_COLORS.ecg);
      drawDot(headCol, headPpg, WAVE_COLORS.ppg);
      drawDot(headCol, headAbp, WAVE_COLORS.abp);

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <section
      aria-label="Monitor Gelombang Vital Real-Time"
      className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden shrink-0"
    >
      <div className="grid grid-cols-[minmax(0,1fr)_228px]">
        {/* Wide horizontal 3-channel sweeping waveform strip */}
        <div className="relative h-[104px] lg:h-[126px] bg-[#070E1A] border-r border-[#1A2942]">
          <canvas ref={canvasRef} className="block w-full h-full" />
          <div
            className="pointer-events-none absolute top-1 left-2.5 text-[10px] font-mono"
            style={{ color: WAVE_COLORS.ecg }}
          >
            EKG II · 25 mm/s
          </div>
          <div
            className="pointer-events-none absolute top-[calc(33.33%+4px)] left-2.5 text-[10px] font-mono"
            style={{ color: WAVE_COLORS.ppg }}
          >
            PLETH SpO₂ · PI {biometrics.perfusionIndex.toFixed(1)}%
          </div>
          <div
            className="pointer-events-none absolute top-[calc(66.66%+4px)] left-2.5 text-[10px] font-mono"
            style={{ color: WAVE_COLORS.abp }}
          >
            ABP · {Math.round(biometrics.systolic)}/{Math.round(biometrics.diastolic)} mmHg
          </div>
          <div className="pointer-events-none absolute top-1 right-2.5 text-[10px] font-mono text-slate-400">
            {liveMode ? '● Langsung' : '● Stabil'}
          </div>
        </div>

        {/* Compact 3-cell horizontal/side numeric readout */}
        <div className="grid grid-cols-3 divide-x divide-[#1A2942] bg-[#070E1A]">
          <div className="px-3 py-2.5 flex flex-col justify-center gap-0.5">
            <span className="text-[10px] font-mono text-slate-400">Nadi</span>
            <div className="flex items-baseline gap-1">
              <span
                className="font-mono tabular-nums text-2xl font-semibold leading-none"
                style={{ color: WAVE_COLORS.ecg }}
              >
                {Math.round(biometrics.heartRate)}
              </span>
              <span className="font-mono text-[10px] text-slate-500">bpm</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500">60–90</span>
          </div>

          <div className="px-3 py-2.5 flex flex-col justify-center gap-0.5">
            <span className="text-[10px] font-mono text-slate-400">SpO₂</span>
            <div className="flex items-baseline gap-1">
              <span
                className="font-mono tabular-nums text-2xl font-semibold leading-none"
                style={{ color: WAVE_COLORS.ppg }}
              >
                {Math.round(biometrics.spo2)}
              </span>
              <span className="font-mono text-[10px] text-slate-500">%</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500">95–100</span>
          </div>

          <div className="px-3 py-2.5 flex flex-col justify-center gap-0.5">
            <span className="text-[10px] font-mono text-slate-400">Napas</span>
            <div className="flex items-baseline gap-1">
              <span
                className="font-mono tabular-nums text-2xl font-semibold leading-none"
                style={{ color: WAVE_COLORS.abp }}
              >
                {Math.round(biometrics.respirationRate)}
              </span>
              <span className="font-mono text-[10px] text-slate-500">rpm</span>
            </div>
            <span className="text-[10px] font-mono text-slate-500">12–20</span>
          </div>
        </div>
      </div>
    </section>
  );
}

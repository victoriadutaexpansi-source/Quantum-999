import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Biometrics, MetricRangeBar, OrganEvaluation } from '../types/clinical';
import { getStatusGlyph, getStatusToneClasses } from '../data/clinicalData';

interface OrganInspectorProps {
  organ: OrganEvaluation;
  biometrics: Biometrics;
  onPrev: () => void;
  onNext: () => void;
}

/** Organ-specific real-time animated physiological mini-trace */
function OrganMicroWave({
  waveType,
  color,
  heartRate,
  respirationRate,
}: {
  waveType: OrganEvaluation['waveType'];
  color: string;
  heartRate: number;
  respirationRate: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
    let t0 = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(48, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const sample = (xNorm: number, elapsed: number): number => {
      const bpmFreq = Math.max(0.7, heartRate / 60);
      const rpmFreq = Math.max(0.18, respirationRate / 60);
      switch (waveType) {
        case 'eeg':
          return (
            0.42 * Math.sin((xNorm * 14 - elapsed * 2.4) * Math.PI) +
            0.25 * Math.sin((xNorm * 27 - elapsed * 3.8) * Math.PI) +
            0.14 * Math.cos((xNorm * 6 - elapsed * 1.1) * Math.PI)
          );
        case 'ecg': {
          const p = ((xNorm * 2.6 - elapsed * bpmFreq * 0.85) % 1 + 1) % 1;
          return (
            0.14 * Math.exp(-Math.pow((p - 0.16) / 0.03, 2)) +
            0.95 * Math.exp(-Math.pow((p - 0.29) / 0.014, 2)) -
            0.26 * Math.exp(-Math.pow((p - 0.32) / 0.015, 2)) +
            0.28 * Math.exp(-Math.pow((p - 0.52) / 0.05, 2))
          );
        }
        case 'spirometry':
          return Math.sin((xNorm * 2.2 - elapsed * rpmFreq * 2.2) * Math.PI * 2) * 0.72;
        case 'doppler': {
          const p = ((xNorm * 3.2 - elapsed * bpmFreq * 0.7) % 1 + 1) % 1;
          return 0.72 * Math.exp(-p * 3.8) * (0.6 + 0.4 * Math.sin(p * 18));
        }
        case 'renal':
          return 0.45 * Math.sin((xNorm * 4 - elapsed * 1.4) * Math.PI) + 0.28 * Math.sin((xNorm * 8 - elapsed * 2.1) * Math.PI);
        case 'gastric':
        case 'peristalsis':
          return 0.55 * Math.sin((xNorm * 3 - elapsed * 0.9) * Math.PI * 2) + 0.16 * Math.sin((xNorm * 9 - elapsed * 1.3) * Math.PI);
        case 'insulin': {
          const p = ((xNorm * 1.6 - elapsed * 0.35) % 1 + 1) % 1;
          return 0.85 * Math.exp(-Math.pow((p - 0.35) / 0.14, 2)) - 0.2;
        }
        case 'spleen':
        case 'biliary':
          return 0.5 * Math.sin((xNorm * 2.5 - elapsed * 0.8) * Math.PI * 2) * Math.exp(-Math.abs(xNorm - 0.5) * 0.4);
      }
    };

    const draw = (now: number) => {
      const elapsed = prefersReduced ? 0 : (now - t0) / 1000;
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(48, Math.floor(rect.height));

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(26, 41, 66, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      for (let x = 0; x < w; x += 2) {
        const y = h * 0.58 - sample(x / w, elapsed) * (h * 0.38);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [waveType, color, heartRate, respirationRate]);

  return <canvas ref={canvasRef} className="w-full h-14 block" />;
}

export function CalibratedRangeBar({ metric }: { metric: MetricRangeBar }) {
  const tone = getStatusToneClasses(metric.status);
  const span = Math.max(0.01, metric.max - metric.min);
  const normalStartPct = ((metric.normalMin - metric.min) / span) * 100;
  const normalWidthPct = ((metric.normalMax - metric.normalMin) / span) * 100;
  const markerPct = Math.max(1, Math.min(99, ((metric.value - metric.min) / span) * 100));

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-slate-300 font-medium">{metric.label}</span>
        <div className="flex items-baseline gap-1 font-mono tabular-nums">
          <span className={`font-semibold ${tone.text}`}>
            {Number.isInteger(metric.value) ? metric.value : metric.value.toFixed(1)}
          </span>
          <span className="text-[11px] text-slate-400">{metric.unit}</span>
          <span className="text-[11px] text-slate-500 ml-1.5">({metric.referenceText})</span>
        </div>
      </div>

      <div className="relative h-2 rounded-sm bg-[#111D30] overflow-hidden">
        {/* Calibrated normal reference window */}
        <div
          className="absolute top-0 bottom-0 bg-emerald-500/20 border-x border-emerald-500/35"
          style={{ left: `${normalStartPct}%`, width: `${normalWidthPct}%` }}
        />
        {/* Measured pointer marker */}
        <div
          className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-[1px] transition-[left] duration-300"
          style={{ left: `${markerPct}%`, backgroundColor: tone.hex }}
        />
      </div>
    </div>
  );
}

const WAVE_LABELS: Record<OrganEvaluation['waveType'], string> = {
  eeg: 'Sinyal Gelombang Alfa EEG',
  ecg: 'Aktivitas Listrik Miokardium',
  spirometry: 'Siklus Aliran Spirometri',
  doppler: 'Aliran Vena Porta Doppler',
  renal: 'Ritme Perfusi Glomerular',
  gastric: 'Gelombang Lambat Gastrik',
  insulin: 'Kurva Respons Insulin',
  peristalsis: 'Irama Peristaltik Usus',
  spleen: 'Aliran Vaskular Lienalis',
  biliary: 'Dinamika Ejeksi Bilier',
};

export function OrganInspector({ organ, biometrics, onPrev, onNext }: OrganInspectorProps) {
  const [imgError, setImgError] = useState(false);
  const tone = getStatusToneClasses(organ.status);

  // Reset image error flag whenever organ image changes
  useEffect(() => {
    setImgError(false);
  }, [organ.imageUrl]);

  return (
    <aside
      aria-label={`Detail pemeriksaan ${organ.name}`}
      className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col h-full min-h-0 animate-panel-in"
      key={organ.id}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5 px-3.5 py-2.5 border-b border-[#1A2942] bg-[#080F1C]">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] text-slate-400 font-mono">
            <span>{String(organ.order).padStart(2, '0')}/10</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{organ.system}</span>
          </div>
          <h3 className="text-base font-semibold text-slate-100 leading-tight">
            {organ.name}
          </h3>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Organ sebelumnya"
            className="p-1.5 rounded border border-[#1A2942] bg-[#070E1A] text-slate-300 hover:border-cyan-500/50 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Organ berikutnya"
            className="p-1.5 rounded border border-[#1A2942] bg-[#070E1A] text-slate-300 hover:border-cyan-500/50 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal Split Content: Left = 3D Scan + Live Trace, Right = Parameters + Summary */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(0,46%)_minmax(0,54%)] divide-x divide-[#1A2942]">
        {/* Left Sub-Pane: Unique Organ 3D Image + Real-Time Micro Waveform */}
        <div className="flex flex-col min-h-0 min-w-0 bg-[#050A12] clinical-grid-fine">
          <div className="relative flex-1 min-h-[84px] bg-[#050A12] clinical-grid-fine overflow-hidden border-b border-[#1A2942] flex items-center justify-center p-1.5">
            {!imgError ? (
              <img
                src={organ.imageUrl}
                alt={`Pencitraan ${organ.modality} untuk ${organ.name}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-contain mix-blend-screen transition-opacity duration-300"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#050A12] text-xs font-mono text-slate-400">
                Citra {organ.modality} — {organ.name}
              </div>
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050A12]/85 via-transparent to-[#050A12]/40"
            />

            <div aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="relative w-14 h-14">
                <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t border-l" style={{ borderColor: tone.hex }} />
                <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t border-r" style={{ borderColor: tone.hex }} />
                <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l" style={{ borderColor: tone.hex }} />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r" style={{ borderColor: tone.hex }} />
              </div>
            </div>

            <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[10px] font-mono">
              <span className="text-slate-200 truncate">{organ.modality}</span>
              <span className={`${tone.text} shrink-0 whitespace-nowrap`}>
                {getStatusGlyph(organ.status)} {organ.statusLabel}
              </span>
            </div>

            <div className="absolute bottom-2 left-2.5 right-2.5 flex items-baseline justify-between gap-2">
              <span className="text-[11px] text-slate-300">Indeks Fungsi</span>
              <span className={`font-mono tabular-nums text-lg font-semibold ${tone.text}`}>
                {organ.indexPercent}%
              </span>
            </div>
          </div>

          <div className="px-3 py-2 shrink-0 bg-[#070E1A] clinical-grid-fine">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="truncate">{WAVE_LABELS[organ.waveType]}</span>
              <span className="shrink-0">Live</span>
            </div>
            <OrganMicroWave
              waveType={organ.waveType}
              color={tone.hex}
              heartRate={biometrics.heartRate}
              respirationRate={biometrics.respirationRate}
            />
          </div>
        </div>

        {/* Right Sub-Pane: Calibrated Metrics & Clinical Assessment */}
        <div className="p-3.5 space-y-3 overflow-y-auto min-h-0 min-w-0 flex flex-col">
          <div className="space-y-2.5">
            {organ.parameters.map((param) => (
              <CalibratedRangeBar key={param.label} metric={param} />
            ))}
          </div>

          <div className="pt-2.5 border-t border-[#1A2942] space-y-1">
            <h4 className="text-[11px] font-semibold text-slate-200">Ringkasan Klinis</h4>
            <p className="text-xs leading-relaxed text-slate-300">{organ.summary}</p>
          </div>

          <div className="pt-2.5 border-t border-[#1A2942] space-y-1">
            <h4 className="text-[11px] font-semibold text-slate-200">Saran Tindak Lanjut</h4>
            <p className="text-xs leading-relaxed text-slate-400">{organ.recommendation}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}

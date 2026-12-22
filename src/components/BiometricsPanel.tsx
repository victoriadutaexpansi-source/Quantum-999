import { FileText } from 'lucide-react';
import type { BiometricEvaluation, Biometrics } from '../types/clinical';
import { getStatusGlyph, getStatusToneClasses } from '../data/clinicalData';
import { CalibratedRangeBar } from './OrganInspector';

interface BiometricsStripProps {
  evaluations: BiometricEvaluation[];
  onOpenEditor: () => void;
  onOpenReport?: () => void;
}

/** Sleek horizontal clinical telemetry ribbon for the main wide console */
export function BiometricsStrip({ evaluations, onOpenEditor, onOpenReport }: BiometricsStripProps) {
  return (
    <section
      aria-label="Ringkasan 5 Biometrik Utama"
      className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden shrink-0 flex flex-row items-stretch"
    >
      <div className="grid grid-cols-5 divide-x divide-[#1A2942] flex-1 min-w-0">
        {evaluations.map((item) => {
          const tone = getStatusToneClasses(item.status);
          return (
            <button
              key={item.id}
              type="button"
              onClick={onOpenEditor}
              className="text-left px-2.5 py-2 hover:bg-[#0E192D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400 flex flex-col justify-center min-w-0"
            >
              <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-400">
                <span className="truncate">
                  {item.title.replace(' (Tensi)', '').replace('Profil ', '').replace(' (SpO₂)', '')}
                </span>
                <span className={`${tone.text} shrink-0`} title={item.statusLabel}>
                  {getStatusGlyph(item.status)}
                </span>
              </div>

              <div className="flex items-baseline gap-1 mt-0.5 min-w-0">
                <span className="font-mono tabular-nums text-base lg:text-lg font-semibold text-slate-100 leading-none truncate">
                  {item.primaryValue}
                </span>
                <span className="font-mono text-[10px] text-slate-400 shrink-0">{item.unit}</span>
              </div>
            </button>
          );
        })}
      </div>

      {onOpenReport && (
        <button
          type="button"
          onClick={onOpenReport}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 border-l border-[#1A2942] bg-[#080F1C] text-xs font-medium text-slate-200 hover:bg-[#0F1C33] hover:text-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" />
          Laporan
        </button>
      )}
    </section>
  );
}

interface BiometricsFullViewProps {
  evaluations: BiometricEvaluation[];
  biometrics: Biometrics;
  onOpenEditor: () => void;
}

/** Full clinical deep-dive panel for the Biometrik tab */
export function BiometricsFullView({ evaluations, biometrics, onOpenEditor }: BiometricsFullViewProps) {
  const totalChol = Math.max(1, biometrics.ldl + biometrics.hdl + biometrics.triglycerides / 5);
  const ldlPct = (biometrics.ldl / totalChol) * 100;
  const hdlPct = (biometrics.hdl / totalChol) * 100;
  const vldlPct = 100 - ldlPct - hdlPct;

  const spo2Clamped = Math.max(84, Math.min(100, biometrics.spo2));
  const spo2MarkerX = ((spo2Clamped - 84) / 16) * 260 + 20;
  const spo2MarkerY = 105 - Math.pow((spo2Clamped - 84) / 16, 0.72) * 82;

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2942] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100 tracking-tight">
            Analisis 5 Parameter Biometrik Utama
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Evaluasi terperinci tekanan darah, gula darah, profil kolesterol, asam urat, dan saturasi oksigen darah beserta rentang rujukan klinis.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenEditor}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Perbarui Nilai Lab
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {evaluations.map((item) => {
          const tone = getStatusToneClasses(item.status);
          return (
            <article
              key={item.id}
              className={`bg-[#0A1220] border border-[#1A2942] rounded-lg p-5 flex flex-col justify-between gap-4 ${
                item.id === 'kolesterol' ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-slate-400">
                    Rujukan: {item.normalRangeLabel}
                  </div>
                  <h2 className="text-lg font-semibold text-slate-100 mt-0.5">{item.title}</h2>
                </div>
                <div className="text-right">
                  <div className="flex items-baseline justify-end gap-1.5">
                    <span className={`font-mono tabular-nums text-3xl font-semibold leading-none ${tone.text}`}>
                      {item.primaryValue}
                    </span>
                    <span className="font-mono text-xs text-slate-400">{item.unit}</span>
                  </div>
                  <div className={`text-xs font-mono mt-1 ${tone.text}`}>
                    {getStatusGlyph(item.status)} {item.statusLabel}
                  </div>
                </div>
              </div>

              <div className="text-xs font-mono text-slate-400 border-y border-[#1A2942] py-2">
                {item.secondaryLine}
              </div>

              <div className={`grid gap-4 ${item.id === 'kolesterol' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
                {item.bars.map((bar) => (
                  <CalibratedRangeBar key={bar.label} metric={bar} />
                ))}
              </div>

              {item.id === 'kolesterol' && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                    <span>Proporsi Fraksi Lipid (LDL / HDL / VLDL Est.)</span>
                    <span>
                      LDL {ldlPct.toFixed(0)}% · HDL {hdlPct.toFixed(0)}% · VLDL {vldlPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex h-3 rounded-sm overflow-hidden bg-[#111D30]">
                    <div className="bg-amber-400/80 transition-[width] duration-300" style={{ width: `${ldlPct}%` }} />
                    <div className="bg-emerald-400/85 transition-[width] duration-300" style={{ width: `${hdlPct}%` }} />
                    <div className="bg-sky-400/75 transition-[width] duration-300" style={{ width: `${vldlPct}%` }} />
                  </div>
                </div>
              )}

              {item.id === 'spo2' && (
                <div className="bg-[#070E1A] border border-[#1A2942] rounded-md p-3">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 mb-1">
                    <span>Zona Saturasi Oksigen Arteri</span>
                    <span>84% – 100%</span>
                  </div>
                  <svg viewBox="0 0 300 120" className="w-full h-24">
                    <rect x="20" y="15" width="130" height="90" fill="rgba(244,63,94,0.08)" />
                    <rect x="150" y="15" width="32" height="90" fill="rgba(245,158,11,0.10)" />
                    <rect x="182" y="15" width="98" height="90" fill="rgba(16,185,129,0.09)" />
                    <path
                      d="M 20 105 C 65 92, 110 56, 178 32 C 218 20, 250 18, 280 17"
                      fill="none"
                      stroke="#22d3ee"
                      strokeWidth="2.2"
                    />
                    <line x1="20" y1="105" x2="280" y2="105" stroke="#273c5e" strokeWidth="1" />
                    <circle cx={spo2MarkerX} cy={spo2MarkerY} r="5" fill={tone.hex} stroke="#050a12" strokeWidth="1.5" />
                    <text x="24" y="116" fill="#64748b" fontSize="9" fontFamily="IBM Plex Mono">84%</text>
                    <text x="166" y="116" fill="#f59e0b" fontSize="9" fontFamily="IBM Plex Mono">94%</text>
                    <text x="256" y="116" fill="#10b981" fontSize="9" fontFamily="IBM Plex Mono">100%</text>
                  </svg>
                </div>
              )}

              <div className="pt-3 border-t border-[#1A2942] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
                <div>
                  <span className="font-semibold text-slate-200 block mb-0.5">Interpretasi</span>
                  <span className="text-slate-400">{item.interpretation}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-200 block mb-0.5">Saran Medis</span>
                  <span className="text-slate-300">{item.recommendation}</span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

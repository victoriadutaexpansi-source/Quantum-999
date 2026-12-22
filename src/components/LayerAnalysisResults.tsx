import { Printer, Save, ScanLine, SlidersHorizontal } from 'lucide-react';
import type {
  BiometricEvaluation,
  Biometrics,
  OrganEvaluation,
  OrganId,
  PatientProfile,
} from '../types/clinical';
import {
  computeBMI,
  getStatusGlyph,
  getStatusLabel,
  getStatusToneClasses,
  worstStatus,
} from '../data/clinicalData';
import { CalibratedRangeBar } from './OrganInspector';

interface LayerAnalysisResultsProps {
  patient: PatientProfile;
  biometrics: Biometrics;
  evaluations: BiometricEvaluation[];
  organs: OrganEvaluation[];
  selectedOrganId: OrganId;
  onInspectOrganInScanner: (id: OrganId) => void;
  onEditInput: () => void;
  onRescan: () => void;
  onSaveToHistory: () => void;
  onOpenReport: () => void;
}

export function LayerAnalysisResults({
  patient,
  evaluations,
  organs,
  selectedOrganId,
  onInspectOrganInScanner,
  onEditInput,
  onRescan,
  onSaveToHistory,
  onOpenReport,
}: LayerAnalysisResultsProps) {
  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const overall = worstStatus([...evaluations.map((e) => e.status), ...organs.map((o) => o.status)]);
  const overallTone = getStatusToneClasses(overall);
  const normalOrgans = organs.filter((o) => o.status === 'normal').length;
  const warnOrgans = organs.filter((o) => o.status === 'waspada').length;
  const critOrgans = organs.filter((o) => o.status === 'kritis').length;
  const avgScore = Math.round(organs.reduce((acc, o) => acc + o.indexPercent, 0) / organs.length);

  return (
    <div className="flex-1 min-h-0 min-w-[700px] flex flex-col gap-2.5 animate-panel-in">
      {/* Compact Horizontal Summary Ribbon */}
      <section
        aria-label="Ringkasan Pasien Layer 3 Hasil Analisis"
        className="shrink-0 bg-[#0A1220] border border-[#1A2942] rounded-lg px-3.5 py-2 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-4 min-w-0 flex-1 divide-x divide-[#1A2942]">
          <div className="min-w-0 pr-1">
            <div className="text-[10px] font-mono text-slate-400">
              LAYER 3 · HASIL ANALISIS
            </div>
            <h1 className="text-sm font-semibold text-slate-100 leading-tight truncate">
              {patient.name || 'Pasien Tanpa Nama'}
            </h1>
            <div className="text-[10px] font-mono text-slate-400 whitespace-nowrap">
              {patient.sex === 'L' ? 'L' : 'P'}, {patient.age} th · IMT {bmi.value.toFixed(1)}
            </div>
          </div>

          <div className="pl-4 min-w-0 max-w-[260px] hidden md:block">
            <span className="text-[10px] font-mono text-slate-400 block">Keluhan</span>
            <div className="text-[11px] text-slate-200 leading-snug truncate" title={patient.notes}>
              {patient.notes?.trim() || 'Tidak ada keluhan khusus.'}
            </div>
          </div>

          <div className="pl-4 shrink-0">
            <span className="text-[10px] font-mono text-slate-400 block">Indeks Organ</span>
            <div className="flex items-baseline gap-2">
              <span className={`font-mono tabular-nums text-lg font-semibold leading-none ${overallTone.text}`}>
                {avgScore}%
              </span>
              <div className="flex items-center gap-1.5 text-[10px] font-mono whitespace-nowrap">
                <span className="text-emerald-400">● {normalOrgans} Baik</span>
                <span className="text-amber-400">▲ {warnOrgans} Sedang</span>
                <span className="text-rose-400">■ {critOrgans} Perhatian</span>
              </div>
            </div>
          </div>

          <div className="pl-4 shrink-0">
            <span className="text-[10px] font-mono text-slate-400 block">Status</span>
            <div className={`font-mono font-semibold text-xs whitespace-nowrap ${overallTone.text}`}>
              {getStatusGlyph(overall)} {getStatusLabel(overall)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRescan}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#1A2942] bg-[#070E1A] text-slate-200 hover:border-cyan-500/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ScanLine className="w-3.5 h-3.5" />
            Pindai Ulang
          </button>
          <button
            type="button"
            onClick={onSaveToHistory}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#1A2942] bg-[#070E1A] text-slate-200 hover:border-cyan-500/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Laporan
          </button>
        </div>
      </section>

      {/* Main Horizontal 2-Pane Split: Left = 5 Biometrik, Right = 10 Organ Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-[minmax(280px,36%)_minmax(0,64%)] gap-2.5 items-stretch">
        {/* Left Pane: 5 Parameter Biometrik Utama */}
        <section
          aria-label="Evaluasi 5 Parameter Biometrik Utama"
          className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col min-h-0"
        >
          <div className="shrink-0 px-3.5 py-2 border-b border-[#1A2942] bg-[#080F1C] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-slate-100 leading-tight">
                5 Parameter Biometrik Utama
              </h2>
              <p className="text-[10px] text-slate-400">Tensi, gula darah, kolesterol, asam urat & SpO₂</p>
            </div>
            <button
              type="button"
              onClick={onEditInput}
              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-medium rounded border border-[#1A2942] bg-[#070E1A] text-cyan-300 hover:border-cyan-500/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3 h-3" />
              Ubah
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
            {evaluations.map((item) => {
              const tone = getStatusToneClasses(item.status);
              return (
                <article
                  key={item.id}
                  className="bg-[#070E1A] border border-[#1A2942] rounded-md p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-xs font-semibold text-slate-100 truncate">{item.title}</h3>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        Rujukan: {item.normalRangeLabel}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="flex items-baseline justify-end gap-1">
                        <span className={`font-mono tabular-nums text-base font-semibold leading-none ${tone.text}`}>
                          {item.primaryValue}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400">{item.unit}</span>
                      </div>
                      <div className={`text-[10px] font-mono mt-0.5 ${tone.text}`}>
                        {getStatusGlyph(item.status)} {item.statusLabel}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {item.bars.map((bar) => (
                      <CalibratedRangeBar key={bar.label} metric={bar} />
                    ))}
                  </div>

                  <p className="text-[10px] leading-relaxed text-slate-400 pt-1.5 border-t border-[#1A2942]/80">
                    {item.recommendation}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* Right Pane: Horizontal 10-Organ Grid */}
        <section
          aria-label="Direktori Pemeriksaan 10 Organ"
          className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col min-h-0"
        >
          <div className="shrink-0 px-3.5 py-2 border-b border-[#1A2942] bg-[#080F1C] flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold text-slate-100 leading-tight">
                Direktori 10 Organ (Klik untuk Pindai Detail)
              </h2>
              <p className="text-[10px] text-slate-400">
                Kategori hasil: Baik (hijau) · Sedang (kuning) · Perhatian (merah)
              </p>
            </div>
            <span className="text-[10px] font-mono text-slate-400 shrink-0">10 Organ</span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-3">
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-2.5">
              {organs.map((organ) => {
                const tone = getStatusToneClasses(organ.status);
                const isSelected = organ.id === selectedOrganId;
                return (
                  <button
                    key={organ.id}
                    type="button"
                    onClick={() => onInspectOrganInScanner(organ.id)}
                    className={`group text-left bg-[#070E1A] border rounded-md overflow-hidden transition-colors cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      isSelected ? 'border-cyan-400' : 'border-[#1A2942] hover:border-cyan-500/50'
                    }`}
                  >
                    <div className="relative aspect-[16/9] w-full shrink-0 bg-[#050A12] clinical-grid-fine overflow-hidden border-b border-[#1A2942] flex items-center justify-center">
                      <img
                        src={organ.imageUrl}
                        alt={`Pencitraan ${organ.name}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain mix-blend-screen transition-transform duration-300 group-hover:scale-105"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050A12]/80 via-transparent to-transparent"
                      />
                      <span className="absolute top-1.5 left-2 text-[10px] font-mono text-slate-300">
                        {String(organ.order).padStart(2, '0')}
                      </span>
                      <span className={`absolute bottom-1.5 right-2 font-mono tabular-nums text-sm font-semibold ${tone.text}`}>
                        {organ.indexPercent}%
                      </span>
                    </div>

                    <div className="p-2.5 shrink-0 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <h3 className="text-xs font-semibold text-slate-100 leading-tight truncate">
                          {organ.name}
                        </h3>
                        <span className={`text-[10px] font-mono whitespace-nowrap shrink-0 ${tone.text}`}>
                          {getStatusGlyph(organ.status)} {organ.statusLabel}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 truncate">{organ.system}</p>
                      {organ.parameters[0] && (
                        <div className="flex items-baseline justify-between gap-1.5 text-[10px] pt-1 border-t border-[#1A2942]/80">
                          <span className="text-slate-400 truncate">{organ.parameters[0].label}</span>
                          <span className="font-mono tabular-nums text-slate-200 shrink-0">
                            {Number.isInteger(organ.parameters[0].value)
                              ? organ.parameters[0].value
                              : organ.parameters[0].value.toFixed(1)}{' '}
                            {organ.parameters[0].unit}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

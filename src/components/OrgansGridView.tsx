import type { OrganEvaluation, OrganId } from '../types/clinical';
import { getStatusGlyph, getStatusToneClasses } from '../data/clinicalData';

interface OrgansGridViewProps {
  organs: OrganEvaluation[];
  selectedOrganId: OrganId;
  onInspectOrgan: (id: OrganId) => void;
  onStartScan: () => void;
}

export function OrgansGridView({
  organs,
  selectedOrganId,
  onInspectOrgan,
  onStartScan,
}: OrgansGridViewProps) {
  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#1A2942] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-100 tracking-tight">
            Direktori Pemeriksaan 10 Organ Vital
          </h1>
          <p className="text-sm text-slate-400 mt-1 max-w-2xl">
            Pilih salah satu organ untuk membuka tampilan radiologi detail, grafik fisiologis langsung, serta saran tindak lanjut.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartScan}
          className="px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
        >
          Jalankan Pemindaian Ulang
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {organs.map((organ) => {
          const tone = getStatusToneClasses(organ.status);
          const isSelected = organ.id === selectedOrganId;
          return (
            <button
              key={organ.id}
              type="button"
              onClick={() => onInspectOrgan(organ.id)}
              className={`group text-left bg-[#0A1220] border rounded-lg overflow-hidden transition-colors cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                isSelected ? 'border-cyan-400' : 'border-[#1A2942] hover:border-cyan-500/50'
              }`}
            >
              <div className="relative aspect-[16/9] bg-[#050A12] clinical-grid-fine overflow-hidden border-b border-[#1A2942] flex items-center justify-center">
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
                <span className="absolute top-2 left-2 text-[11px] font-mono text-slate-200">
                  {String(organ.order).padStart(2, '0')}
                </span>
                <span className={`absolute bottom-2 right-2 font-mono tabular-nums text-sm font-semibold ${tone.text}`}>
                  {organ.indexPercent}%
                </span>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100 leading-snug">
                    {organ.name}
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">{organ.system}</p>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[#1A2942]">
                  {organ.parameters.slice(0, 2).map((p) => (
                    <div key={p.label} className="flex items-baseline justify-between gap-2 text-[11px]">
                      <span className="text-slate-400 truncate">{p.label}</span>
                      <span className="font-mono tabular-nums text-slate-200 shrink-0">
                        {Number.isInteger(p.value) ? p.value : p.value.toFixed(1)} {p.unit}
                      </span>
                    </div>
                  ))}
                  <div className={`text-[11px] font-mono pt-1 ${tone.text}`}>
                    {getStatusGlyph(organ.status)} {organ.statusLabel}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2, VolumeX, Radio } from 'lucide-react';
import type { OrganEvaluation, OrganId, PatientProfile } from '../types/clinical';
import { CLINICAL_IMAGES, getStatusToneClasses } from '../data/clinicalData';
import type { QrmaTelemetry } from '../utils/qrmaUsb';

interface BodyScannerProps {
  organs: OrganEvaluation[];
  selectedOrganId: OrganId;
  onSelectOrgan: (id: OrganId) => void;
  isScanning: boolean;
  waitingForSensor: boolean;
  scanProgress: number; // 0..100
  scanRemainingSec: number; // 0..60
  activeScanOrganId: OrganId | null;
  onStartScan: () => void;
  onStopScan: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  liveMode: boolean;
  onToggleLive: () => void;
  patient: PatientProfile;
  lastScanLabel: string;
  qrma: QrmaTelemetry;
  onConnectQrma: (allowAny?: boolean) => void;
  onDisconnectQrma: () => void;
}

/** Proportional holographic organ overlay sizes matching the 390x388 full-body cyan scan GIF */
const ORGAN_OVERLAY_SPEC: Record<OrganId, { wPct: number; hPct: number; center?: { x: number; y: number } }> = {
  otak: { wPct: 10, hPct: 9 },
  jantung: { wPct: 10, hPct: 9 },
  paru: { wPct: 18, hPct: 13.5, center: { x: 52.0, y: 23.0 } },
  hati: { wPct: 11, hPct: 8.5 },
  ginjal: { wPct: 14, hPct: 9, center: { x: 52.1, y: 38.2 } },
  lambung: { wPct: 10, hPct: 8.5 },
  pankreas: { wPct: 11, hPct: 7 },
  usus: { wPct: 15, hPct: 11.5 },
  limpa: { wPct: 8.5, hPct: 7 },
  empedu: { wPct: 8.5, hPct: 7 },
};

const BODY_ASPECT_RATIO = 390 / 388;

export function BodyScanner({
  organs,
  selectedOrganId,
  onSelectOrgan,
  isScanning,
  waitingForSensor,
  scanProgress,
  scanRemainingSec,
  activeScanOrganId,
  onStartScan,
  onStopScan,
  audioEnabled,
  onToggleAudio,
  liveMode,
  onToggleLive,
  patient,
  lastScanLabel,
  qrma,
  onConnectQrma,
  onDisconnectQrma,
}: BodyScannerProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const compute = () => {
      const rect = el.getBoundingClientRect();
      // The 390x388 GIF already has wide dark grid padding on both sides of the body,
      // so filling the stage width cleanly leaves generous space for organ labels without clipping.
      const padX = 4;
      const padTop = 18;
      const padBottom = 22;
      const availW = Math.max(120, rect.width - padX * 2);
      const availH = Math.max(120, rect.height - padTop - padBottom);
      let w = availW;
      let h = w / BODY_ASPECT_RATIO;
      if (h > availH) {
        h = availH;
        w = h * BODY_ASPECT_RATIO;
      }
      setFrameSize({ w: Math.floor(w), h: Math.floor(h) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activeOrgan = organs.find((o) => o.id === (activeScanOrganId || selectedOrganId)) || organs[0];
  const activeTone = getStatusToneClasses(activeOrgan.status);
  const normalCount = organs.filter((o) => o.status === 'normal').length;
  const warnCount = organs.filter((o) => o.status === 'waspada').length;
  const critCount = organs.filter((o) => o.status === 'kritis').length;

  const overlaySpec = ORGAN_OVERLAY_SPEC[activeOrgan.id];
  const overlayX = overlaySpec.center ? overlaySpec.center.x : activeOrgan.markerX;
  const overlayY = overlaySpec.center ? overlaySpec.center.y : activeOrgan.markerY;

  const isUsbConnected = qrma.status === 'connected';
  const isHolding = isUsbConnected && qrma.isHoldingSensor;

  return (
    <section
      aria-label="Pemindai Anatomi 10 Organ Vital"
      className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col h-full min-h-0"
    >
      {/* Compact workstation header */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[#1A2942] bg-[#080F1C] shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-slate-100 leading-tight truncate">
            Pemindaian Anatomi · {activeOrgan.name}
          </h2>
          <p className="text-[10px] text-slate-400 font-mono truncate">
            {patient.medicalRecordNo} · {patient.name} ({patient.sex === 'L' ? 'L' : 'P'}, {patient.age} th)
          </p>
        </div>

        <div className="flex items-center gap-2.5 text-[10px] font-mono shrink-0">
          <button
            type="button"
            disabled={qrma.status === 'unsupported'}
            onClick={() => (isUsbConnected ? onDisconnectQrma() : onConnectQrma(false))}
            title={
              isUsbConnected
                ? 'QRMA-999 terhubung (klik untuk putuskan)'
                : 'QRMA-999 belum terhubung (klik untuk sambungkan USB)'
            }
            className={`font-bold tracking-wider whitespace-nowrap cursor-pointer disabled:cursor-default ${
              isUsbConnected
                ? 'text-emerald-400'
                : 'text-rose-500 animate-pulse'
            }`}
          >
            QRMA-999
          </button>
          <span className="text-emerald-400 whitespace-nowrap" title="Baik">
            ● {normalCount}
          </span>
          <span className="text-amber-400 whitespace-nowrap" title="Sedang">
            ▲ {warnCount}
          </span>
          <span className="text-rose-400 whitespace-nowrap" title="Perhatian">
            ■ {critCount}
          </span>
        </div>
      </div>

      {/* Full-Width Anatomical Body Scan Viewport (full dark radiology background, zero tooltip clipping) */}
      <div
        ref={stageRef}
        className="relative bg-[#050A12] clinical-grid-fine flex-1 min-h-0 flex items-center justify-center overflow-hidden px-3"
      >
        {/* Full-stage subtle radial ambience so body blends seamlessly into the entire panel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 48%, rgba(6, 182, 212, 0.11) 0%, rgba(5, 10, 18, 0.15) 52%, rgba(5, 10, 18, 0.78) 100%)',
          }}
        />

        {/* Full-stage corner calibration brackets */}
        <div aria-hidden="true" className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t border-l border-cyan-400/50 z-10" />
        <div aria-hidden="true" className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t border-r border-cyan-400/50 z-10" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b border-l border-cyan-400/50 z-10" />
        <div aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b border-r border-cyan-400/50 z-10" />

        {/* Corner orientation meta */}
        <span aria-hidden="true" className="pointer-events-none absolute top-2.5 left-7 text-[10px] font-mono text-slate-400 z-10">
          AP
        </span>
        {isUsbConnected && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-2.5 right-7 text-[10px] font-mono z-10 ${
              isHolding ? 'text-emerald-400' : 'text-amber-300/90'
            }`}
          >
            {isHolding ? 'GRIP OK' : 'NO GRIP'}
          </span>
        )}

        {/* Active Full-Width CT Laser Scan Beam across the entire background */}
        {isScanning && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-[26px] bottom-[30px] z-20 will-change-transform"
            style={{ transform: `translateY(${scanProgress}%)` }}
          >
            <div
              className="w-full h-14 -translate-y-full"
              style={{
                background:
                  'linear-gradient(to bottom, transparent 0%, rgba(34,211,238,0.06) 45%, rgba(34,211,238,0.42) 95%, rgba(248,250,252,0.95) 100%)',
                boxShadow: '0 4px 20px rgba(34,211,238,0.45)',
              }}
            />
          </div>
        )}

        {/* Centered Aspect-Locked Anatomical Body Stage (NOT overflow-hidden so organ tooltips never clip!) */}
        <div
          className="relative select-none z-20"
          style={
            frameSize
              ? { width: frameSize.w, height: frameSize.h }
              : { height: 'calc(100% - 56px)', aspectRatio: `${BODY_ASPECT_RATIO}` }
          }
        >
          {/* Inner clipped layer strictly for the body scan GIF & soft edge blend */}
          <div
            className="relative w-full h-full overflow-hidden"
            style={{
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 4%, black 95%, transparent 100%)',
              WebkitMaskComposite: 'source-in',
              maskImage:
                'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 4%, black 95%, transparent 100%)',
              maskComposite: 'intersect',
            }}
          >
            {!imgFailed ? (
              <img
                src={CLINICAL_IMAGES.bodyFull}
                alt="Pemindaian tubuh manusia holografik sian lengkap dari kepala hingga kaki"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-contain mix-blend-screen"
                draggable={false}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#050A12] text-xs font-mono text-slate-400">
                Citra Tubuh Medis
              </div>
            )}

            {/* Dynamic Holographic Organ Reveal inside the anatomical silhouette */}
            <div
              key={`reveal-${activeOrgan.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 animate-panel-in"
              style={{
                left: `${overlayX}%`,
                top: `${overlayY}%`,
                width: `${overlaySpec.wPct}%`,
                height: `${overlaySpec.hPct}%`,
                mixBlendMode: 'screen',
                WebkitMaskImage: 'radial-gradient(ellipse at center, black 52%, transparent 85%)',
                maskImage: 'radial-gradient(ellipse at center, black 52%, transparent 85%)',
                filter: `drop-shadow(0 0 12px ${activeTone.hex})`,
              }}
            >
              <img
                src={activeOrgan.imageUrl}
                alt=""
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain opacity-95"
              />
            </div>

            {/* Passive Calibrated Crosshair Alignment Rule */}
            {!isScanning && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 opacity-30"
                style={{
                  transform: `translateY(${activeOrgan.markerY}%)`,
                  transition: 'transform 340ms cubic-bezier(0.16, 1, 0.3, 1)',
                }}
              >
                <div className="w-full h-px bg-cyan-400" />
              </div>
            )}
          </div>
        </div>

        {/* Bottom centered/left status readout — cleanly inside padding, never cut off */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2 left-7 right-7 truncate text-[10px] font-mono tabular-nums text-cyan-300/95 z-10"
        >
          {isScanning
            ? `Memindai · ${scanRemainingSec} dtk · ${scanProgress.toFixed(0)}%`
            : waitingForSensor
            ? 'Menunggu deteksi sensor genggam…'
            : `${activeOrgan.name} · ${activeOrgan.indexPercent}%`}
        </span>
      </div>

      {/* Scan Progress Bar */}
      <div className="h-1 bg-[#111D30] overflow-hidden shrink-0">
        <div
          className="h-full bg-cyan-400 transition-[width] duration-150 ease-linear"
          style={{
            width: `${isScanning ? scanProgress : 100}%`,
            opacity: isScanning ? 1 : 0.3,
          }}
        />
      </div>

      {/* Compact Control Toolbar */}
      <div className="flex items-center justify-between gap-2 px-2.5 py-2 bg-[#070E1A] border-t border-[#1A2942] shrink-0">
        {!isScanning && !waitingForSensor ? (
          <button
            type="button"
            onClick={onStartScan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
          >
            <Play className="w-3 h-3 fill-current" />
            Pindai (60d)
          </button>
        ) : (
          <button
            type="button"
            onClick={onStopScan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold font-mono tabular-nums rounded-md bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" />
            {isScanning ? `Stop (${scanRemainingSec}d)` : 'Batal Siaga'}
          </button>
        )}

        <div className="flex items-center gap-1.5" title={`Terakhir dipindai: ${lastScanLabel}`}>
          <button
            type="button"
            onClick={onToggleLive}
            aria-pressed={liveMode}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              liveMode
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-[#0A1220] border-[#1A2942] text-slate-300 hover:border-[#2A4166]'
            }`}
          >
            <Radio className="w-3 h-3" />
            Live
          </button>

          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? 'Matikan suara monitor' : 'Aktifkan suara monitor'}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              audioEnabled
                ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                : 'bg-[#0A1220] border-[#1A2942] text-slate-300 hover:border-[#2A4166]'
            }`}
          >
            {audioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
          </button>
        </div>
      </div>
    </section>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Download, Plus, ScanLine } from 'lucide-react';
import type {
  Biometrics,
  ClinicalPreset,
  ExamRecord,
  OrganId,
  PatientProfile,
} from './types/clinical';
import {
  DEFAULT_PATIENT,
  INITIAL_BIOMETRICS,
  createSeedHistory,
  evaluateBiometrics,
  evaluateOrgans,
  worstStatus,
} from './data/clinicalData';
import { clinicalAudio } from './utils/audioPulse';
import { qrmaUsb, type QrmaTelemetry } from './utils/qrmaUsb';
import { WaveformMonitor } from './components/WaveformMonitor';
import { BodyScanner } from './components/BodyScanner';
import { OrganInspector } from './components/OrganInspector';
import { BiometricsStrip } from './components/BiometricsPanel';
import { LayerInputData } from './components/LayerInputData';
import { LayerAnalysisResults } from './components/LayerAnalysisResults';
import { HistoryView, ReportModal } from './components/HistoryAndReport';

type LayerKey = 'input' | 'pindai' | 'analisis' | 'riwayat';

const STORAGE_KEYS = {
  patient: 'quantum_analyzer_patient_v1',
  biometrics: 'quantum_analyzer_biometrics_v1',
  history: 'quantum_analyzer_history_v1',
};

const LEGACY_KEYS = {
  patient: 'medikascan_patient_v1',
  biometrics: 'medikascan_biometrics_v1',
  history: 'medikascan_history_v1',
};

/** Total scan duration in milliseconds (60 seconds / 6s per vital organ) */
const SCAN_DURATION_MS = 60_000;
const SCAN_TOTAL_SEC = SCAN_DURATION_MS / 1000;

/** Top-to-bottom full-body AP scan sequence */
const SCAN_SEQUENCE: OrganId[] = [
  'otak',
  'paru',
  'jantung',
  'hati',
  'limpa',
  'lambung',
  'empedu',
  'pankreas',
  'ginjal',
  'usus',
];

function safeLoadWithFallback<T>(key: string, legacyKey: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key) || localStorage.getItem(legacyKey);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeLayer, setActiveLayer] = useState<LayerKey>('input');
  const [patient, setPatient] = useState<PatientProfile>(() =>
    safeLoadWithFallback<PatientProfile>(STORAGE_KEYS.patient, LEGACY_KEYS.patient, DEFAULT_PATIENT)
  );
  const [baseBiometrics, setBaseBiometrics] = useState<Biometrics>(() =>
    safeLoadWithFallback<Biometrics>(STORAGE_KEYS.biometrics, LEGACY_KEYS.biometrics, INITIAL_BIOMETRICS)
  );
  const [history, setHistory] = useState<ExamRecord[]>(() =>
    safeLoadWithFallback<ExamRecord[]>(STORAGE_KEYS.history, LEGACY_KEYS.history, createSeedHistory())
  );

  const [liveMode, setLiveMode] = useState(true);
  const [drift, setDrift] = useState({ hr: 0, sys: 0, dia: 0, spo2: 0 });
  const [audioEnabled, setAudioEnabled] = useState(true);

  const [selectedOrganId, setSelectedOrganId] = useState<OrganId>('jantung');
  const [isScanning, setIsScanning] = useState(false);
  const [waitingForSensor, setWaitingForSensor] = useState(false);
  const [scanProgress, setScanProgress] = useState(100);
  const [scanRemainingSec, setScanRemainingSec] = useState(SCAN_TOTAL_SEC);
  const [activeScanOrganId, setActiveScanOrganId] = useState<OrganId | null>(null);
  const [lastScanTime, setLastScanTime] = useState<string>('Siap dipindai');
  const [qrma, setQrma] = useState<QrmaTelemetry>(() => qrmaUsb.getTelemetry());

  const [reportOpen, setReportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const scanRafRef = useRef<number | null>(null);
  const lastLockOrganRef = useRef<OrganId | null>(null);
  const lastTickSecRef = useRef<number>(-1);
  const isScanningRef = useRef(false);
  const waitingForSensorRef = useRef(false);
  const prevHoldingRef = useRef(false);
  const scanCompletedRef = useRef(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.patient, JSON.stringify(patient));
    } catch {
      /* ignore quota */
    }
  }, [patient]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.biometrics, JSON.stringify(baseBiometrics));
    } catch {
      /* ignore quota */
    }
  }, [baseBiometrics]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      /* ignore quota */
    }
  }, [history]);

  useEffect(() => {
    if (!liveMode) {
      setDrift({ hr: 0, sys: 0, dia: 0, spo2: 0 });
      return;
    }
    const timer = window.setInterval(() => {
      setDrift({
        hr: Math.round((Math.random() - 0.5) * 4),
        sys: Math.round((Math.random() - 0.5) * 4),
        dia: Math.round((Math.random() - 0.5) * 2),
        spo2: Math.random() > 0.72 ? (Math.random() > 0.5 ? 1 : -1) : 0,
      });
    }, 2400);
    return () => window.clearInterval(timer);
  }, [liveMode]);

  useEffect(() => {
    clinicalAudio.enabled = audioEnabled;
  }, [audioEnabled]);

  useEffect(() => {
    isScanningRef.current = isScanning;
  }, [isScanning]);

  useEffect(() => {
    waitingForSensorRef.current = waitingForSensor;
  }, [waitingForSensor]);

  useEffect(() => {
    const unsubscribe = qrmaUsb.subscribe((next) => {
      setQrma(next);
    });
    void qrmaUsb.initAutoConnect();
    return unsubscribe;
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3200);
  }, []);

  const effectiveBiometrics: Biometrics = useMemo(() => {
    if (!liveMode) return baseBiometrics;
    return {
      ...baseBiometrics,
      heartRate: Math.max(45, Math.min(145, baseBiometrics.heartRate + drift.hr)),
      systolic: Math.max(70, Math.min(200, baseBiometrics.systolic + drift.sys)),
      diastolic: Math.max(45, Math.min(130, baseBiometrics.diastolic + drift.dia)),
      spo2: Math.max(84, Math.min(100, baseBiometrics.spo2 + drift.spo2)),
    };
  }, [baseBiometrics, liveMode, drift]);

  const bioEvals = useMemo(
    () => evaluateBiometrics(effectiveBiometrics, patient),
    [effectiveBiometrics, patient]
  );

  const organs = useMemo(
    () => evaluateOrgans(effectiveBiometrics, patient),
    [effectiveBiometrics, patient]
  );

  const selectedOrgan = useMemo(
    () => organs.find((o) => o.id === selectedOrganId) || organs[0],
    [organs, selectedOrganId]
  );

  const stopScan = useCallback((keepWaiting = false) => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    setIsScanning(false);
    isScanningRef.current = false;
    setWaitingForSensor(keepWaiting);
    waitingForSensorRef.current = keepWaiting;
    setActiveScanOrganId(null);
    setScanRemainingSec(SCAN_TOTAL_SEC);
    lastTickSecRef.current = -1;
    void qrmaUsb.sendIdleFrame();
  }, []);

  const beginScanLoop = useCallback(() => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    clinicalAudio.unlock();
    setActiveLayer('pindai');
    setWaitingForSensor(false);
    waitingForSensorRef.current = false;
    setIsScanning(true);
    isScanningRef.current = true;
    scanCompletedRef.current = false;
    setScanProgress(0);
    setScanRemainingSec(SCAN_TOTAL_SEC);
    lastLockOrganRef.current = null;
    lastTickSecRef.current = -1;

    // Send ready frame matching packet #1537 (01 00 03 00 00 80 00 00)
    void qrmaUsb.sendReadyFrame();

    const seq = SCAN_SEQUENCE;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / SCAN_DURATION_MS) * 100);
      const elapsedSec = Math.floor(elapsed / 1000);
      const remaining = Math.max(0, Math.ceil((SCAN_DURATION_MS - elapsed) / 1000));

      // Stream live 00..60 LED/progress counter OUT report to QRMA 999
      qrmaUsb.sendScanProgressFrame(elapsed);

      setScanProgress(pct);
      setScanRemainingSec(remaining);

      const idx = Math.min(seq.length - 1, Math.floor((pct / 100) * seq.length));
      const currentId = seq[idx];
      const orgEval = organs.find((o) => o.id === currentId);
      const isAlert = orgEval ? orgEval.status !== 'normal' : false;

      if (lastLockOrganRef.current !== currentId) {
        lastLockOrganRef.current = currentId;
        setActiveScanOrganId(currentId);
        setSelectedOrganId(currentId);
      }

      // Steady metronomic "tit, tit, tit, tit" every 1 second across the 60s scan
      if (elapsedSec !== lastTickSecRef.current && pct < 100) {
        lastTickSecRef.current = elapsedSec;
        if (clinicalAudio.enabled) {
          clinicalAudio.playScanTick(isAlert);
        }
      }

      if (pct < 100) {
        scanRafRef.current = requestAnimationFrame(step);
      } else {
        scanRafRef.current = null;
        setIsScanning(false);
        isScanningRef.current = false;
        setWaitingForSensor(false);
        waitingForSensorRef.current = false;
        scanCompletedRef.current = true;
        setActiveScanOrganId(null);
        setScanRemainingSec(0);
        void qrmaUsb.sendIdleFrame();
        const timeStr = new Intl.DateTimeFormat('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(new Date());
        setLastScanTime(timeStr);
        if (clinicalAudio.enabled) clinicalAudio.playScanComplete();
        showToast('Pemindaian 60 detik selesai. Buka Layer 3 untuk hasil analisis lengkap.');
      }
    };

    scanRafRef.current = requestAnimationFrame(step);
  }, [organs, showToast]);

  const startScan = useCallback(() => {
    setActiveLayer('pindai');
    const liveTel = qrmaUsb.getTelemetry();
    if (liveTel.status === 'connected' && liveTel.isHoldingSensor) {
      beginScanLoop();
      return;
    }

    stopScan(true);
    setScanProgress(0);
    setScanRemainingSec(SCAN_TOTAL_SEC);
    if (liveTel.status !== 'connected') {
      showToast('Sambungkan USB QRMA 999 & genggam sensor untuk memulai pemindaian 60 detik.');
    } else {
      showToast('Menunggu deteksi sensor genggam QRMA 999 sebelum pemindaian berjalan.');
    }
  }, [beginScanLoop, stopScan, showToast]);

  // Sensor-gated trigger: auto-start when gripped, auto-stop when released mid-scan
  useEffect(() => {
    const isHoldingNow = qrma.status === 'connected' && qrma.isHoldingSensor;
    const wasHolding = prevHoldingRef.current;
    prevHoldingRef.current = isHoldingNow;

    if (!isHoldingNow) {
      // Reset completion lock once user lets go so next grip can start a new 60s scan
      scanCompletedRef.current = false;
      if (isScanningRef.current) {
        stopScan(true);
        setScanProgress(0);
        showToast(
          qrma.status === 'connected'
            ? 'Sensor genggam terlepas — pemindaian dihentikan. Genggam kembali sensor untuk memulai ulang.'
            : 'Koneksi USB QRMA 999 terputus — pemindaian dihentikan.'
        );
      }
      return;
    }

    // Just gripped the sensor (rising edge) or already holding when armed on Layer 2
    if (
      !isScanningRef.current &&
      !scanCompletedRef.current &&
      ((waitingForSensorRef.current && isHoldingNow) || (activeLayer === 'pindai' && !wasHolding && isHoldingNow))
    ) {
      beginScanLoop();
    }
  }, [qrma.status, qrma.isHoldingSensor, activeLayer, beginScanLoop, stopScan, showToast]);

  const handleConnectQrma = useCallback(
    async (allowAny = false) => {
      const ok = await qrmaUsb.requestAndConnect(allowAny);
      if (ok) {
        showToast('QRMA 999 terhubung melalui USB. Genggam sensor untuk memulai pemindaian 60 dtk.');
      } else {
        const latest = qrmaUsb.getTelemetry();
        if (latest.errorMessage) {
          showToast(latest.errorMessage);
        }
      }
    },
    [showToast]
  );

  const handleDisconnectQrma = useCallback(async () => {
    stopScan(false);
    await qrmaUsb.disconnect();
    showToast('Sambungan USB QRMA 999 diputuskan.');
  }, [stopScan, showToast]);

  useEffect(() => {
    return () => {
      if (scanRafRef.current !== null) cancelAnimationFrame(scanRafRef.current);
      void qrmaUsb.sendIdleFrame();
    };
  }, []);

  const handleSaveCurrentRecord = useCallback(() => {
    const map = {} as Record<OrganId, 'normal' | 'waspada' | 'kritis'>;
    organs.forEach((o) => {
      map[o.id] = o.status;
    });
    const newRec: ExamRecord = {
      id: `ex-${Date.now()}`,
      timestamp: new Date().toISOString(),
      patient: { ...patient },
      biometrics: { ...baseBiometrics },
      summaryStatus: worstStatus(organs.map((o) => o.status)),
      organSummary: map,
      notes: patient.notes,
    };
    setHistory((prev) => [newRec, ...prev].slice(0, 50));
    showToast('Hasil pemeriksaan disimpan ke Layer 4 Riwayat.');
  }, [organs, patient, baseBiometrics, showToast]);

  const handleApplyPreset = useCallback(
    (preset: ClinicalPreset) => {
      setBaseBiometrics({ ...preset.biometrics });
      showToast(`Preset diterapkan: ${preset.label}.`);
    },
    [showToast]
  );

  const handleLoadRecord = useCallback(
    (rec: ExamRecord) => {
      setPatient(rec.patient);
      setBaseBiometrics(rec.biometrics);
      setActiveLayer('analisis');
      showToast(`Data pemeriksaan ${rec.patient.name} dimuat.`);
    },
    [showToast]
  );

  const handleDeleteRecord = useCallback(
    (id: string) => {
      setHistory((prev) => prev.filter((r) => r.id !== id));
      showToast('Catatan pemeriksaan dihapus.');
    },
    [showToast]
  );

  const handleCycleOrgan = useCallback(
    (dir: -1 | 1) => {
      const idx = organs.findIndex((o) => o.id === selectedOrganId);
      const nextIdx = (idx + dir + organs.length) % organs.length;
      setSelectedOrganId(organs[nextIdx].id);
    },
    [organs, selectedOrganId]
  );

  const layers: Array<{ key: LayerKey; num: number; label: string }> = [
    { key: 'input', num: 1, label: 'Input Data' },
    { key: 'pindai', num: 2, label: 'Pindai' },
    { key: 'analisis', num: 3, label: 'Hasil Analisis' },
    { key: 'riwayat', num: 4, label: 'Riwayat' },
  ];

  const handleRightCta = () => {
    if (activeLayer === 'input') {
      startScan();
    } else if (activeLayer === 'pindai') {
      stopScan();
      setActiveLayer('analisis');
    } else if (activeLayer === 'analisis') {
      setReportOpen(true);
    } else {
      setActiveLayer('input');
    }
  };

  return (
    <div className="h-screen overflow-hidden bg-[#050A12] text-slate-100 flex flex-col">
      {/* Compact Horizontal 3-Zone Top Bar with 4-Layer Stepper */}
      <header className="no-print shrink-0 z-40 min-h-12 bg-[#070E1A]/95 backdrop-blur border-b border-[#1A2942] px-2.5 sm:px-3.5 py-1.5 sm:py-0 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 lg:gap-4">
        <button
          type="button"
          onClick={() => setActiveLayer('input')}
          className="inline-flex items-center gap-2 text-xs sm:text-[13px] lg:text-base font-bold tracking-[0.06em] lg:tracking-[0.08em] text-slate-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          <img
            src="/assets/aistudio/file_0000000098488211a27a828fe0b367ba_2cc3bda8.png"
            alt="Logo PT. Victoria Duta Expansi"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white p-[1px] object-contain shrink-0"
          />
          <span>
            QUANTUM <span className="text-cyan-400">ANALYZER</span>
          </span>
        </button>

        <nav
          aria-label="Navigasi 4 Layer"
          className="order-3 sm:order-none w-full sm:w-auto sm:flex-1 min-w-0 flex items-center justify-between sm:justify-center gap-1 lg:gap-2 overflow-x-auto sm:overflow-visible py-0.5 sm:py-1"
        >
          {layers.map((layer, idx) => {
            const isActive = activeLayer === layer.key;
            return (
              <div key={layer.key} className="flex items-center gap-1 lg:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (layer.key !== 'pindai') stopScan();
                    setActiveLayer(layer.key);
                  }}
                  className={`inline-flex items-center gap-1 lg:gap-1.5 px-1.5 sm:px-2 lg:px-3 py-1 lg:py-1.5 rounded-md text-[10.5px] sm:text-[11px] lg:text-xs font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                    isActive
                      ? 'bg-cyan-500/15 border-cyan-400 text-cyan-200 font-semibold'
                      : 'bg-transparent border-transparent text-slate-400 hover:text-slate-100 hover:bg-[#0C172A]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-mono inline-flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-cyan-400 text-slate-950 font-bold'
                        : 'bg-[#132138] text-slate-400'
                    }`}
                  >
                    {layer.num}
                  </span>
                  <span>{layer.label}</span>
                </button>
                {idx < layers.length - 1 && (
                  <span aria-hidden="true" className="text-slate-700 text-xs hidden lg:inline">
                    ›
                  </span>
                )}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 flex items-center gap-2.5">
          <button
            type="button"
            disabled={qrma.status === 'unsupported'}
            onClick={() =>
              qrma.status === 'connected' ? handleDisconnectQrma() : handleConnectQrma(false)
            }
            className={`inline-flex items-center text-[11px] lg:text-xs font-mono font-bold tracking-wider whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default transition-colors ${
              qrma.status === 'connected'
                ? 'text-emerald-400 hover:text-emerald-300'
                : 'text-rose-500 animate-pulse hover:text-rose-400'
            }`}
            title={
              qrma.status === 'connected'
                ? 'QRMA-999 terhubung (klik untuk putuskan)'
                : 'QRMA-999 belum terhubung (klik untuk sambungkan USB)'
            }
          >
            QRMA-999
          </button>

          {activeLayer !== 'analisis' && (
            <button
              type="button"
              onClick={handleRightCta}
              className="inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1 lg:py-1.5 text-[11px] lg:text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              {activeLayer === 'input' && (
                <>
                  <ScanLine className="w-3.5 h-3.5" />
                  Mulai Pindai
                </>
              )}
              {activeLayer === 'pindai' && (
                <>
                  Hasil Analisis
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
              {activeLayer === 'riwayat' && (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  Input Baru
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main Full-Viewport Horizontal Workspace */}
      <main className="no-print flex-1 min-h-0 w-full max-w-full mx-auto px-3 py-2.5 flex flex-col gap-2.5 overflow-x-auto overflow-y-hidden">
        {/* LAYER 1: INPUT DATA */}
        {activeLayer === 'input' && (
          <LayerInputData
            patient={patient}
            biometrics={baseBiometrics}
            onChangePatient={setPatient}
            onChangeBiometrics={setBaseBiometrics}
            onApplyPreset={handleApplyPreset}
            onProceedToScan={() => {
              handleSaveCurrentRecord();
              startScan();
            }}
          />
        )}

        {/* LAYER 2: PINDAI (Horizontal 2-Column Workstation) */}
        {activeLayer === 'pindai' && (
          <div className="flex-1 min-h-0 min-w-[740px] grid grid-cols-[minmax(300px,38%)_minmax(0,1fr)] lg:grid-cols-[minmax(360px,420px)_minmax(0,1fr)] xl:grid-cols-[minmax(410px,470px)_minmax(0,1fr)] gap-2.5 items-stretch">
            {/* Column 1: Full-Height Anatomical Body Scanner */}
            <BodyScanner
              organs={organs}
              selectedOrganId={selectedOrganId}
              onSelectOrgan={setSelectedOrganId}
              isScanning={isScanning}
              waitingForSensor={waitingForSensor}
              scanProgress={scanProgress}
              scanRemainingSec={scanRemainingSec}
              activeScanOrganId={activeScanOrganId}
              onStartScan={startScan}
              onStopScan={() => stopScan(false)}
              audioEnabled={audioEnabled}
              onToggleAudio={() => setAudioEnabled((prev) => !prev)}
              liveMode={liveMode}
              onToggleLive={() => setLiveMode((prev) => !prev)}
              patient={patient}
              lastScanLabel={lastScanTime}
              qrma={qrma}
              onConnectQrma={handleConnectQrma}
              onDisconnectQrma={handleDisconnectQrma}
            />

            {/* Column 3: Horizontal Diagnostic Dashboard Stack */}
            <div className="h-full min-h-0 flex flex-col gap-2.5 min-w-0">
              {/* Top: 5-Biometric Horizontal Ribbon */}
              <BiometricsStrip
                evaluations={bioEvals}
                onOpenEditor={() => setActiveLayer('input')}
                onOpenReport={() => setActiveLayer('analisis')}
              />

              {/* Compact active patient complaint strip */}
              {patient.notes?.trim() && (
                <div className="shrink-0 px-3 py-1.5 rounded-md bg-[#080F1C] border border-[#1A2942] flex items-center justify-between gap-3 text-[11px]">
                  <span className="text-slate-400 truncate">
                    <span className="font-mono text-cyan-400 mr-1.5">Keluhan:</span>
                    <span className="text-slate-200">{patient.notes}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveLayer('input')}
                    className="text-cyan-400 hover:text-cyan-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Ubah
                  </button>
                </div>
              )}

              {/* Middle: Horizontal Split Organ 3D Scan & Clinical Detail */}
              <div className="flex-1 min-h-0">
                <OrganInspector
                  organ={selectedOrgan}
                  biometrics={effectiveBiometrics}
                  onPrev={() => handleCycleOrgan(-1)}
                  onNext={() => handleCycleOrgan(1)}
                />
              </div>

              {/* Bottom: Full-Width Horizontal Live Bedside Waveform Monitor */}
              <WaveformMonitor
                biometrics={effectiveBiometrics}
                liveMode={liveMode}
                audioEnabled={audioEnabled && !isScanning}
              />
            </div>
          </div>
        )}

        {/* LAYER 3: HASIL ANALISIS */}
        {activeLayer === 'analisis' && (
          <LayerAnalysisResults
            patient={patient}
            biometrics={effectiveBiometrics}
            evaluations={bioEvals}
            organs={organs}
            selectedOrganId={selectedOrganId}
            onInspectOrganInScanner={(id) => {
              setSelectedOrganId(id);
              setActiveLayer('pindai');
            }}
            onEditInput={() => setActiveLayer('input')}
            onRescan={startScan}
            onSaveToHistory={handleSaveCurrentRecord}
            onOpenReport={() => setReportOpen(true)}
          />
        )}

        {/* LAYER 4: RIWAYAT */}
        {activeLayer === 'riwayat' && (
          <HistoryView
            records={history}
            onLoadRecord={handleLoadRecord}
            onDeleteRecord={handleDeleteRecord}
            onSaveCurrent={handleSaveCurrentRecord}
            onOpenReport={() => setReportOpen(true)}
          />
        )}
      </main>

      <footer className="no-print shrink-0 border-t border-[#1A2942] bg-[#070E1A]">
        <div className="w-full px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
          <span className="truncate">
            QUANTUM ANALYZER — Hasil bersifat preventif bukan pengganti diagnosis dokter.
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href="/quantum-analyzer-all-in-one.html"
              download="quantum-analyzer-all-in-one.html"
              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Unduh HTML
            </a>
            <a
              href="/quantum-analyzer.zip"
              download="quantum-analyzer.zip"
              className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              Unduh ZIP
            </a>
            <span className="hidden sm:inline font-mono text-slate-400 whitespace-nowrap">
              {patient.name || 'Pasien'} · {patient.sex === 'L' ? 'L' : 'P'}, {patient.age} th
            </span>
          </div>
        </div>
      </footer>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-md bg-[#0F1E34] border border-cyan-500/50 text-xs font-medium text-slate-100 shadow-lg animate-panel-in"
        >
          {toast}
        </div>
      )}

      <ReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        patient={patient}
        biometrics={effectiveBiometrics}
        bioEvals={bioEvals}
        organs={organs}
      />
    </div>
  );
}

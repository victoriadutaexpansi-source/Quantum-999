import { useEffect, useRef, useState } from 'react';
import { Download, Printer, Trash2, ArrowUpRight, X, ChevronDown, FileDown, Receipt } from 'lucide-react';
import type {
  BiometricEvaluation,
  Biometrics,
  ExamRecord,
  OrganEvaluation,
  PatientProfile,
} from '../types/clinical';
import { computeBMI, getStatusGlyph, getStatusLabel, getStatusToneClasses } from '../data/clinicalData';
import {
  computeHealthSummaryIndices,
  isWebBluetoothSupported,
  printReceipt58mmBluetooth,
  renderReceiptPngDataUrl,
} from '../utils/bluetoothPrinter';

interface HistoryViewProps {
  records: ExamRecord[];
  onLoadRecord: (rec: ExamRecord) => void;
  onDeleteRecord: (id: string) => void;
  onSaveCurrent: () => void;
  onOpenReport: () => void;
}

export function HistoryView({
  records,
  onLoadRecord,
  onDeleteRecord,
  onSaveCurrent,
  onOpenReport,
}: HistoryViewProps) {
  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return iso;
    }
  };

  const handleExportCSV = () => {
    const header = [
      'Tanggal',
      'Pasien',
      'JenisKelamin',
      'Usia',
      'KeluhanKesehatan',
      'Sistolik',
      'Diastolik',
      'Nadi',
      'SpO2',
      'GulaDarah',
      'ModeGula',
      'KolesterolTotal',
      'LDL',
      'HDL',
      'Trigliserida',
      'AsamUrat',
      'StatusUmum',
    ].join(',');
    const rows = records.map((r) =>
      [
        r.timestamp,
        `"${r.patient.name.replace(/"/g, '""')}"`,
        r.patient.sex === 'L' ? 'Laki-laki' : 'Perempuan',
        r.patient.age,
        `"${(r.patient.notes || '').replace(/"/g, '""')}"`,
        r.biometrics.systolic,
        r.biometrics.diastolic,
        r.biometrics.heartRate,
        r.biometrics.spo2,
        r.biometrics.glucose,
        r.biometrics.glucoseMode,
        r.biometrics.totalCholesterol,
        r.biometrics.ldl,
        r.biometrics.hdl,
        r.biometrics.triglycerides,
        r.biometrics.uricAcid,
        getStatusLabel(r.summaryStatus),
      ].join(',')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'riwayat-pemeriksaan-quantum-analyzer.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex-1 min-h-0 min-w-[700px] flex flex-col gap-2.5 animate-panel-in">
      <div className="shrink-0 bg-[#0A1220] border border-[#1A2942] rounded-lg px-4 py-2.5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-slate-100 leading-tight">
            Layer 4 · Riwayat Pemeriksaan
          </h1>
          <p className="text-[11px] text-slate-400 truncate">
            Catatan hasil pemeriksaan tersimpan secara lokal di perangkat Anda untuk pemantauan berkala.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={records.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#1A2942] bg-[#070E1A] text-slate-200 hover:border-cyan-500/50 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#1A2942] bg-[#070E1A] text-slate-200 hover:border-cyan-500/50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Laporan Medis
          </button>
          <button
            type="button"
            onClick={onSaveCurrent}
            className="px-3 py-1.5 text-[11px] font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer whitespace-nowrap"
          >
            Simpan Sesi Ini
          </button>
        </div>
      </div>

      {records.length === 0 ? (
        <div className="flex-1 min-h-0 bg-[#0A1220] border border-[#1A2942] rounded-lg p-12 flex flex-col items-center justify-center text-center">
          <p className="text-sm text-slate-300">Belum ada riwayat pemeriksaan tersimpan.</p>
          <button
            type="button"
            onClick={onSaveCurrent}
            className="mt-4 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
          >
            Simpan Hasil Saat Ini
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col">
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-[#1A2942] bg-[#070E1A] text-[11px] font-mono text-slate-400">
                  <th className="py-3 px-4 font-medium">Waktu</th>
                  <th className="py-3 px-4 font-medium">Pasien</th>
                  <th className="py-3 px-4 font-medium">Keluhan Kesehatan</th>
                  <th className="py-3 px-4 font-medium text-right">Tensi</th>
                  <th className="py-3 px-4 font-medium text-right">Gula Darah</th>
                  <th className="py-3 px-4 font-medium text-right">Kolesterol</th>
                  <th className="py-3 px-4 font-medium text-right">Asam Urat</th>
                  <th className="py-3 px-4 font-medium text-right">SpO₂</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1A2942] text-xs">
                {records.map((rec) => {
                  const tone = getStatusToneClasses(rec.summaryStatus);
                  return (
                    <tr key={rec.id} className="hover:bg-[#0D1729] transition-colors">
                      <td className="py-3 px-4 font-mono text-slate-400 whitespace-nowrap">
                        {formatDate(rec.timestamp)}
                      </td>
                      <td className="py-3 px-4 text-slate-200 font-medium whitespace-nowrap">
                        <div>{rec.patient.name}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {rec.patient.sex === 'L' ? 'L' : 'P'}, {rec.patient.age} th
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-400 max-w-[200px] truncate" title={rec.patient.notes}>
                        {rec.patient.notes || '—'}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                        {Math.round(rec.biometrics.systolic)}/{Math.round(rec.biometrics.diastolic)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                        {Math.round(rec.biometrics.glucose)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                        {Math.round(rec.biometrics.totalCholesterol)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                        {rec.biometrics.uricAcid.toFixed(1)}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-right text-cyan-300">
                        {Math.round(rec.biometrics.spo2)}%
                      </td>
                      <td className={`py-3 px-4 font-mono whitespace-nowrap ${tone.text}`}>
                        {getStatusGlyph(rec.summaryStatus)} {getStatusLabel(rec.summaryStatus)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onLoadRecord(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border border-[#1A2942] text-slate-200 hover:border-cyan-500/50 cursor-pointer"
                          >
                            Muat
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(rec.id)}
                            aria-label={`Hapus pemeriksaan ${rec.id}`}
                            className="p-1 rounded border border-[#1A2942] text-slate-400 hover:text-rose-400 hover:border-rose-500/40 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface ReportModalProps {
  open: boolean;
  onClose: () => void;
  patient: PatientProfile;
  biometrics: Biometrics;
  bioEvals: BiometricEvaluation[];
  organs: OrganEvaluation[];
}

export function ReportModal({
  open,
  onClose,
  patient,
  biometrics,
  bioEvals,
  organs,
}: ReportModalProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [printMode, setPrintMode] = useState<'a4' | '58mm'>('a4');
  const [viewTab, setViewTab] = useState<'a4' | 'png'>('png');
  const [receiptPngUrl, setReceiptPngUrl] = useState<string | null>(null);
  const [btStatus, setBtStatus] = useState<string | null>(null);
  const [isBtPrinting, setIsBtPrinting] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  useEffect(() => {
    if (!open) {
      setMenuOpen(false);
      setPrintMode('a4');
      setBtStatus(null);
      setIsBtPrinting(false);
      return;
    }
    let cancelled = false;
    void renderReceiptPngDataUrl({ patient, biometrics, bioEvals, organs })
      .then((url) => {
        if (!cancelled) setReceiptPngUrl(url);
      })
      .catch(() => {
        if (!cancelled) setReceiptPngUrl(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, patient, biometrics, bioEvals, organs]);

  if (!open) return null;

  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const nowStr = new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'long',
    timeStyle: 'short',
  }).format(new Date());
  const shortDateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  const triggerPrint = async (mode: 'a4' | '58mm') => {
    setMenuOpen(false);

    if (mode === '58mm') {
      if (!isWebBluetoothSupported()) {
        setBtStatus('Browser tidak mendukung Web Bluetooth — membuka dialog cetak 58 mm.');
        setPrintMode('58mm');
        const styleEl = document.createElement('style');
        styleEl.setAttribute('data-qrma-print-page', '58mm');
        styleEl.textContent = '@media print { @page { size: 58mm auto; margin: 1.5mm; } }';
        document.head.appendChild(styleEl);
        const cleanup = () => {
          if (styleEl.parentNode) styleEl.parentNode.removeChild(styleEl);
          setPrintMode('a4');
          window.removeEventListener('afterprint', cleanup);
        };
        window.addEventListener('afterprint', cleanup);
        window.setTimeout(() => {
          window.print();
          window.setTimeout(cleanup, 1200);
        }, 80);
        return;
      }

      try {
        setIsBtPrinting(true);
        setBtStatus('Menghubungkan ke printer Bluetooth 58 mm…');
        const { deviceName } = await printReceipt58mmBluetooth({
          patient,
          biometrics,
          bioEvals,
          organs,
        });
        setBtStatus(`Struk berhasil dicetak ke ${deviceName}.`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('abort')) {
          setBtStatus(null);
        } else {
          setBtStatus(msg || 'Gagal mencetak ke printer Bluetooth.');
        }
      } finally {
        setIsBtPrinting(false);
      }
      return;
    }

    setBtStatus(null);
    setPrintMode('a4');

    const existing = document.querySelector('style[data-qrma-print-page]');
    if (existing) existing.remove();

    window.setTimeout(() => {
      window.print();
    }, 80);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 overflow-y-auto"
    >
      <div
        className={`print-sheet w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white text-slate-900 rounded-lg shadow-2xl ${
          printMode === '58mm' ? 'print-thermal-58' : ''
        }`}
      >
        {/* Screen-only toolbar */}
        <div className="no-print sticky top-0 z-20 flex items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-slate-900 text-slate-100 border-b border-slate-700">
          <span className="text-xs sm:text-sm font-semibold leading-tight">
            Pratinjau Laporan Pemeriksaan Klinis
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] sm:text-xs font-semibold rounded bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span>Cetak / PDF</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-48 rounded-md bg-slate-800 border border-slate-600 shadow-xl py-1 z-30"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => triggerPrint('a4')}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-slate-100 hover:bg-slate-700 flex items-center gap-2.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>Save PDF</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={isBtPrinting}
                    onClick={() => triggerPrint('58mm')}
                    className="w-full px-3 py-2 text-left text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-50 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Receipt className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Print ( 58 mm )</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup laporan"
              className="p-1.5 rounded border border-slate-600 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {btStatus && (
          <div className="no-print px-4 sm:px-6 py-2 bg-slate-800 border-b border-slate-700 text-[11px] font-medium text-cyan-200 flex items-center justify-between gap-2">
            <span>{btStatus}</span>
            <button
              type="button"
              onClick={() => setBtStatus(null)}
              aria-label="Tutup pesan printer"
              className="text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Screen-only preview switcher: PNG Struk 58 mm vs Laporan A4 */}
        <div className="no-print px-4 sm:px-6 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="inline-flex rounded-md bg-slate-200/80 p-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setViewTab('png')}
              className={`px-3 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewTab === 'png'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Hasil Struk (PNG)
            </button>
            <button
              type="button"
              onClick={() => setViewTab('a4')}
              className={`px-3 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                viewTab === 'a4'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Laporan A4
            </button>
          </div>

          {viewTab === 'png' && receiptPngUrl && (
            <a
              href={receiptPngUrl}
              download={`struk-qrma-999-${(patient.name || 'pasien').toLowerCase().replace(/\s+/g, '-')}.png`}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-semibold bg-slate-900 text-white hover:bg-slate-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh PNG
            </a>
          )}
        </div>

        {/* Live PNG preview of the 58 mm thermal receipt */}
        {viewTab === 'png' && (
          <div className="no-print bg-slate-200/70 p-4 sm:p-6 flex flex-col items-center justify-center min-h-[340px]">
            {receiptPngUrl ? (
              <img
                src={receiptPngUrl}
                alt="Pratinjau PNG hasil struk thermal 58 mm Quantum Analyzer"
                className="w-full max-w-[320px] h-auto rounded-sm shadow-xl border border-slate-300 bg-white"
              />
            ) : (
              <div className="text-xs font-mono text-slate-600">Membuat pratinjau PNG struk…</div>
            )}
          </div>
        )}

        {/* Dedicated 58 mm Thermal Receipt layout (rendered when printing 58 mm) */}
        <div className="thermal-only hidden font-mono text-black bg-white">
          <div className="text-center border-b border-dashed border-black pb-2 mb-2">
            <img
              src="/assets/aistudio/file_0000000098488211a27a828fe0b367ba_2cc3bda8.png"
              alt="Logo PT. Victoria Duta Expansi"
              className="w-9 h-9 mx-auto mb-1 object-contain"
            />
            <div className="text-[12px] font-bold tracking-wide">QUANTUM ANALYZER</div>
            <div className="text-[9px]">PT. Victoria Duta Expansi</div>
            <div className="text-[8px] mt-0.5">{shortDateStr}</div>
          </div>

          <div className="text-[9px] leading-snug border-b border-dashed border-black pb-1.5 mb-1.5 space-y-0.5">
            <div>Pasien : {patient.name}</div>
            <div>
              Usia/JK: {patient.age} th / {patient.sex === 'L' ? 'L' : 'P'}
            </div>
            <div>
              TB/BB  : {patient.heightCm}cm / {patient.weightKg}kg ({bmi.value.toFixed(1)})
            </div>
            <div>
              Nadi/RR: {Math.round(biometrics.heartRate)}bpm / {Math.round(biometrics.respirationRate)}rpm
            </div>
          </div>

          <div className="text-[9px] font-bold mb-1">BIOMETRIK UTAMA</div>
          <div className="text-[8.5px] leading-snug border-b border-dashed border-black pb-1.5 mb-1.5 space-y-0.5">
            {bioEvals.map((b) => (
              <div key={b.id} className="flex justify-between gap-1">
                <span className="truncate">{b.title}</span>
                <span className="whitespace-nowrap font-bold">
                  {b.primaryValue} {b.unit}
                </span>
              </div>
            ))}
          </div>

          <div className="text-[9px] font-bold mb-1">RINGKASAN INDEX KESEHATAN</div>
          <div className="text-[8.5px] leading-snug border-b border-dashed border-black pb-1.5 mb-1.5 space-y-0.5">
            {computeHealthSummaryIndices(organs, biometrics, patient).map((item) => (
              <div key={item.label} className="flex justify-between gap-1">
                <span className="truncate">{item.label}</span>
                <span className="whitespace-nowrap font-bold">
                  {item.percent}% {item.statusTag}
                </span>
              </div>
            ))}
          </div>

          {patient.notes && (
            <div className="text-[8px] leading-snug border-b border-dashed border-black pb-1.5 mb-1.5">
              <div className="font-bold">Keluhan:</div>
              <div>{patient.notes}</div>
            </div>
          )}

          <div className="text-center text-[8px] leading-snug pt-1">
            <div>Hasil bersifat preventif,</div>
            <div>bukan pengganti diagnosis dokter.</div>
            <div className="mt-1 font-bold">-- Terima Kasih --</div>
          </div>
        </div>

        {/* Printable formal clinical sheet (A4 PDF) */}
        <div
          className={`a4-sheet-body p-6 sm:p-8 space-y-6 ${
            viewTab === 'png' ? 'hidden print:block' : ''
          }`}
        >
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
            <div className="flex items-center gap-3.5">
              <img
                src="/assets/aistudio/file_0000000098488211a27a828fe0b367ba_2cc3bda8.png"
                alt="Logo PT. Victoria Duta Expansi"
                className="w-14 h-14 rounded-full object-contain shrink-0"
              />
              <div>
                <h2 id="report-title" className="text-2xl font-bold tracking-tight text-slate-900">
                  QUANTUM ANALYZER
                </h2>
                <p className="text-xs font-medium text-slate-700">PT. Victoria Duta Expansi</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Ringkasan Pemeriksaan 10 Organ
                </p>
              </div>
            </div>
            <div className="text-right text-xs font-mono text-slate-600">
              <div>{nowStr}</div>
            </div>
          </header>

          {/* Patient identity */}
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-b border-slate-200 text-xs">
            <div>
              <span className="text-slate-500 block">Nama Pasien</span>
              <span className="font-semibold text-slate-900">{patient.name}</span>
            </div>
            <div>
              <span className="text-slate-500 block">Usia / Kelamin</span>
              <span className="font-semibold text-slate-900">
                {patient.age} th / {patient.sex === 'L' ? 'Laki-laki' : 'Perempuan'}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">TB / BB / IMT</span>
              <span className="font-mono font-semibold text-slate-900">
                {patient.heightCm} cm / {patient.weightKg} kg ({bmi.value.toFixed(1)})
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">Nadi / Laju Napas</span>
              <span className="font-mono font-semibold text-slate-900">
                {Math.round(biometrics.heartRate)} bpm / {Math.round(biometrics.respirationRate)} rpm
              </span>
            </div>
          </section>

          {/* 5 Biometrik table */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">I. Hasil Parameter Biometrik Utama</h3>
            <table className="w-full text-xs border border-slate-200 border-collapse">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Parameter</th>
                  <th className="py-2 px-3 text-right border-b border-slate-200">Hasil</th>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Rujukan Normal</th>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {bioEvals.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-3 font-medium text-slate-900">{b.title}</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                      {b.primaryValue} {b.unit}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600">{b.normalRangeLabel}</td>
                    <td
                      className={`py-2 px-3 font-medium ${
                        b.status === 'normal'
                          ? 'text-emerald-700'
                          : b.status === 'waspada'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }`}
                    >
                      {getStatusGlyph(b.status)} {b.statusLabel}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* 10 Organ Vital table */}
          <section className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900">II. Ringkasan Evaluasi 10 Organ Vital</h3>
            <table className="w-full text-xs border border-slate-200 border-collapse">
              <thead className="bg-slate-100 text-slate-700">
                <tr>
                  <th className="py-2 px-3 text-left border-b border-slate-200">No</th>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Organ</th>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Sistem</th>
                  <th className="py-2 px-3 text-right border-b border-slate-200">Indeks</th>
                  <th className="py-2 px-3 text-left border-b border-slate-200">Status & Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {organs.map((o) => (
                  <tr key={o.id}>
                    <td className="py-1.5 px-3 font-mono text-slate-500">{String(o.order).padStart(2, '0')}</td>
                    <td className="py-1.5 px-3 font-semibold text-slate-900">{o.name}</td>
                    <td className="py-1.5 px-3 text-slate-600">{o.system}</td>
                    <td className="py-1.5 px-3 text-right font-mono tabular-nums font-semibold">{o.indexPercent}%</td>
                    <td className="py-1.5 px-3 text-slate-700">
                      <span
                        className={`font-semibold mr-1.5 ${
                          o.status === 'normal'
                            ? 'text-emerald-700'
                            : o.status === 'waspada'
                            ? 'text-amber-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {getStatusGlyph(o.status)} {o.statusLabel}
                      </span>
                      — {o.recommendation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {patient.notes && (
            <section className="text-xs text-slate-700 pt-2">
              <strong className="text-slate-900">Keluhan Kesehatan:</strong> {patient.notes}
            </section>
          )}

          <footer className="pt-4 border-t border-slate-300 text-[11px] text-slate-500 leading-relaxed">
            Laporan ini dihasilkan oleh QUANTUM ANALYZER.
          </footer>
        </div>
      </div>
    </div>
  );
}

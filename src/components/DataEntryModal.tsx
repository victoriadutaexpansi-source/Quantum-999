import { X, Save } from 'lucide-react';
import type { Biometrics, ClinicalPreset, GlucoseMode, PatientProfile } from '../types/clinical';
import { CLINICAL_PRESETS, computeBMI } from '../data/clinicalData';

interface DataEntryModalProps {
  open: boolean;
  onClose: () => void;
  patient: PatientProfile;
  biometrics: Biometrics;
  onChangePatient: (next: PatientProfile) => void;
  onChangeBiometrics: (next: Biometrics) => void;
  onApplyPreset: (preset: ClinicalPreset) => void;
  onSaveAndScan: () => void;
}

interface SliderFieldProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
}

function SliderField({ label, value, unit, min, max, step = 1, onChange }: SliderFieldProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label className="text-slate-300 font-medium">{label}</label>
        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              if (!Number.isNaN(parsed)) {
                onChange(Math.max(min, Math.min(max, parsed)));
              }
            }}
            className="w-16 px-2 py-0.5 text-right font-mono tabular-nums text-xs bg-[#050A12] border border-[#1A2942] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
          />
          <span className="font-mono text-[11px] text-slate-400 w-10">{unit}</span>
        </div>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full clinical-slider"
      />
    </div>
  );
}

export function DataEntryModal({
  open,
  onClose,
  patient,
  biometrics,
  onChangePatient,
  onChangeBiometrics,
  onApplyPreset,
  onSaveAndScan,
}: DataEntryModalProps) {
  if (!open) return null;

  const bmi = computeBMI(patient.heightCm, patient.weightKg);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-input-title"
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/70 no-print"
    >
      <div className="w-full max-w-xl h-full bg-[#0A1220] border-l border-[#1A2942] flex flex-col animate-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[#1A2942]">
          <div>
            <h2 id="modal-input-title" className="text-base font-semibold text-slate-100">
              Input Data Pasien & Nilai Pemeriksaan
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Seluruh grafik gelombang dan analisis 10 organ diperbarui secara otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup formulir"
            className="p-2 rounded-md border border-[#1A2942] text-slate-300 hover:border-cyan-500/50 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Quick Clinical Presets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-200">Preset Klinis</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {CLINICAL_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="text-left p-2.5 rounded-md bg-[#070E1A] border border-[#1A2942] hover:border-cyan-500/60 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-cyan-300">{preset.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    {preset.biometrics.systolic}/{preset.biometrics.diastolic} · SpO₂ {preset.biometrics.spo2}%
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Patient Profile */}
          <div className="space-y-3 pt-4 border-t border-[#1A2942]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Identitas Pasien</h3>
              <span className="text-xs font-mono text-slate-400 tabular-nums">
                IMT: {bmi.value.toFixed(1)} ({bmi.category})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Nama Lengkap</span>
                <input
                  type="text"
                  value={patient.name}
                  onChange={(e) => onChangePatient({ ...patient, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">No. Rekam Medis</span>
                <input
                  type="text"
                  value={patient.medicalRecordNo}
                  onChange={(e) => onChangePatient({ ...patient, medicalRecordNo: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Usia (th)</span>
                <input
                  type="number"
                  min={5}
                  max={110}
                  value={patient.age}
                  onChange={(e) => onChangePatient({ ...patient, age: Math.max(5, Math.min(110, Number(e.target.value) || 30)) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Jenis Kelamin</span>
                <select
                  value={patient.sex}
                  onChange={(e) => onChangePatient({ ...patient, sex: e.target.value as 'L' | 'P' })}
                  className="w-full px-2.5 py-2 text-sm bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                >
                  <option value="L">Laki-laki</option>
                  <option value="P">Perempuan</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Tinggi (cm)</span>
                <input
                  type="number"
                  min={100}
                  max={220}
                  value={patient.heightCm}
                  onChange={(e) => onChangePatient({ ...patient, heightCm: Math.max(100, Math.min(220, Number(e.target.value) || 165)) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Berat (kg)</span>
                <input
                  type="number"
                  min={25}
                  max={200}
                  value={patient.weightKg}
                  onChange={(e) => onChangePatient({ ...patient, weightKg: Math.max(25, Math.min(200, Number(e.target.value) || 65)) })}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
                />
              </label>
            </div>
          </div>

          {/* Tanda Vital & Oksigen */}
          <div className="space-y-3.5 pt-4 border-t border-[#1A2942]">
            <h3 className="text-xs font-semibold text-slate-200">Tanda Vital & Oksigenasi</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SliderField
                label="Tensi Sistolik"
                value={biometrics.systolic}
                unit="mmHg"
                min={70}
                max={200}
                onChange={(systolic) => onChangeBiometrics({ ...biometrics, systolic })}
              />
              <SliderField
                label="Tensi Diastolik"
                value={biometrics.diastolic}
                unit="mmHg"
                min={45}
                max={130}
                onChange={(diastolic) => onChangeBiometrics({ ...biometrics, diastolic })}
              />
              <SliderField
                label="Denyut Jantung (HR)"
                value={biometrics.heartRate}
                unit="bpm"
                min={45}
                max={140}
                onChange={(heartRate) => onChangeBiometrics({ ...biometrics, heartRate })}
              />
              <SliderField
                label="Laju Napas (RR)"
                value={biometrics.respirationRate}
                unit="rpm"
                min={8}
                max={32}
                onChange={(respirationRate) => onChangeBiometrics({ ...biometrics, respirationRate })}
              />
              <SliderField
                label="Oksigen Darah (SpO₂)"
                value={biometrics.spo2}
                unit="%"
                min={84}
                max={100}
                onChange={(spo2) => onChangeBiometrics({ ...biometrics, spo2 })}
              />
              <SliderField
                label="Indeks Perfusi (PI)"
                value={biometrics.perfusionIndex}
                unit="%"
                min={0.5}
                max={10}
                step={0.1}
                onChange={(perfusionIndex) => onChangeBiometrics({ ...biometrics, perfusionIndex })}
              />
            </div>
          </div>

          {/* Kimia Darah */}
          <div className="space-y-3.5 pt-4 border-t border-[#1A2942]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-200">Kimia Darah & Metabolik</h3>
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#050A12] border border-[#1A2942]">
                {(['puasa', 'sewaktu'] as GlucoseMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChangeBiometrics({ ...biometrics, glucoseMode: mode })}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-sm transition-colors cursor-pointer ${
                      biometrics.glucoseMode === mode
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {mode === 'puasa' ? 'Puasa' : 'Sewaktu'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SliderField
                label={biometrics.glucoseMode === 'puasa' ? 'Gula Darah Puasa' : 'Gula Darah Sewaktu'}
                value={biometrics.glucose}
                unit="mg/dL"
                min={50}
                max={280}
                onChange={(glucose) => onChangeBiometrics({ ...biometrics, glucose })}
              />
              <SliderField
                label="Asam Urat"
                value={biometrics.uricAcid}
                unit="mg/dL"
                min={2.0}
                max={12.0}
                step={0.1}
                onChange={(uricAcid) => onChangeBiometrics({ ...biometrics, uricAcid })}
              />
              <SliderField
                label="Kolesterol Total"
                value={biometrics.totalCholesterol}
                unit="mg/dL"
                min={100}
                max={340}
                onChange={(totalCholesterol) => onChangeBiometrics({ ...biometrics, totalCholesterol })}
              />
              <SliderField
                label="Kolesterol LDL"
                value={biometrics.ldl}
                unit="mg/dL"
                min={40}
                max={230}
                onChange={(ldl) => onChangeBiometrics({ ...biometrics, ldl })}
              />
              <SliderField
                label="Kolesterol HDL"
                value={biometrics.hdl}
                unit="mg/dL"
                min={20}
                max={100}
                onChange={(hdl) => onChangeBiometrics({ ...biometrics, hdl })}
              />
              <SliderField
                label="Trigliserida"
                value={biometrics.triglycerides}
                unit="mg/dL"
                min={40}
                max={380}
                onChange={(triglycerides) => onChangeBiometrics({ ...biometrics, triglycerides })}
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#1A2942]">
            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Catatan Klinis</span>
              <textarea
                rows={2}
                value={patient.notes}
                onChange={(e) => onChangePatient({ ...patient, notes: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400 resize-none"
              />
            </label>
          </div>
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-[#1A2942] bg-[#070E1A]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium rounded-md border border-[#1A2942] text-slate-300 hover:border-slate-500 transition-colors cursor-pointer"
          >
            Selesai
          </button>
          <button
            type="button"
            onClick={onSaveAndScan}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Simpan & Pindai Ulang
          </button>
        </div>
      </div>
    </div>
  );
}

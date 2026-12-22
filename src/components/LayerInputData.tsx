import { ArrowRight, User, Activity, CheckCircle2 } from 'lucide-react';
import type { Biometrics, ClinicalPreset, GlucoseMode, PatientProfile } from '../types/clinical';
import { CLINICAL_PRESETS, computeBMI } from '../data/clinicalData';

interface LayerInputDataProps {
  patient: PatientProfile;
  biometrics: Biometrics;
  onChangePatient: (next: PatientProfile) => void;
  onChangeBiometrics: (next: Biometrics) => void;
  onApplyPreset: (preset: ClinicalPreset) => void;
  onProceedToScan: () => void;
}

const COMMON_COMPLAINTS = [
  'Pusing / sakit kepala',
  'Mudah lelah',
  'Nyeri dada / berdebar',
  'Sesak napas',
  'Asam lambung / mual',
  'Nyeri sendi / pegal',
  'Sering haus / kesemutan',
  'Sulit tidur',
];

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
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label className="text-slate-300 font-medium truncate">{label}</label>
        <div className="flex items-center gap-1 shrink-0">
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
            className="w-14 px-1.5 py-0.5 text-right font-mono tabular-nums text-[11px] bg-[#050A12] border border-[#1A2942] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
          />
          <span className="font-mono text-[10px] text-slate-400 w-9">{unit}</span>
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

export function LayerInputData({
  patient,
  biometrics,
  onChangePatient,
  onChangeBiometrics,
  onApplyPreset,
  onProceedToScan,
}: LayerInputDataProps) {
  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const canProceed = patient.name.trim().length > 0;

  const toggleComplaintChip = (chip: string) => {
    const current = patient.notes.trim();
    const parts = current
      ? current
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
    const nextParts = exists
      ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase())
      : [...parts, chip];
    onChangePatient({ ...patient, notes: nextParts.join(', ') });
  };

  return (
    <div className="flex-1 min-h-0 min-w-[700px] grid grid-cols-[minmax(0,44%)_minmax(0,56%)] gap-2.5 animate-panel-in">
      {/* Left Column: Identitas Pasien & Keluhan Kesehatan */}
      <section
        aria-label="Layer 1 Input Identitas Pasien"
        className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col min-h-0"
      >
        <div className="px-4 py-3 border-b border-[#1A2942] bg-[#080F1C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-cyan-400" />
            <div>
              <h1 className="text-sm font-semibold text-slate-100 leading-tight">
                Layer 1 · Input Data Pasien
              </h1>
              <p className="text-[11px] text-slate-400">
                Lengkapi identitas dasar dan keluhan kesehatan sebelum memulai pemindaian.
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
            IMT {bmi.value.toFixed(1)} · {bmi.category}
          </span>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-4">
          {/* Nama Lengkap */}
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-200">
              Nama Lengkap <span className="text-cyan-400">*</span>
            </span>
            <input
              type="text"
              value={patient.name}
              placeholder="Masukkan nama lengkap pasien"
              onChange={(e) => onChangePatient({ ...patient, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400"
            />
          </label>

          {/* Jenis Kelamin & Usia */}
          <div className="grid grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-200 block">Jenis Kelamin</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-md bg-[#050A12] border border-[#1A2942]">
                <button
                  type="button"
                  onClick={() => onChangePatient({ ...patient, sex: 'L' })}
                  className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    patient.sex === 'L'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Laki-laki
                </button>
                <button
                  type="button"
                  onClick={() => onChangePatient({ ...patient, sex: 'P' })}
                  className={`py-2 text-xs font-semibold rounded transition-colors cursor-pointer ${
                    patient.sex === 'P'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Perempuan
                </button>
              </div>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-200">Usia (tahun)</span>
              <input
                type="number"
                min={1}
                max={120}
                value={patient.age}
                onChange={(e) =>
                  onChangePatient({
                    ...patient,
                    age: Math.max(1, Math.min(120, Number(e.target.value) || 30)),
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
          </div>

          {/* Keluhan Kesehatan */}
          <div className="space-y-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-200">Keluhan Kesehatan</span>
              <textarea
                rows={3}
                value={patient.notes}
                placeholder="Tuliskan keluhan kesehatan yang dirasakan (misal: mudah lelah, pusing, nyeri lambung, dll.)"
                onChange={(e) => onChangePatient({ ...patient, notes: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-[#050A12] border border-[#1A2942] rounded-md text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-cyan-400 resize-none leading-relaxed"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-[11px] text-slate-400 block">Pilih cepat keluhan umum:</span>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_COMPLAINTS.map((chip) => {
                  const active = patient.notes.toLowerCase().includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleComplaintChip(chip)}
                      className={`px-2.5 py-1 text-[11px] rounded border transition-colors cursor-pointer ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-medium'
                          : 'bg-[#070E1A] border-[#1A2942] text-slate-400 hover:text-slate-200 hover:border-slate-500'
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Antropometri Tambahan */}
          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[#1A2942]">
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">No. Rekam Medis</span>
              <input
                type="text"
                value={patient.medicalRecordNo}
                onChange={(e) => onChangePatient({ ...patient, medicalRecordNo: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#050A12] border border-[#1A2942] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Tinggi (cm)</span>
              <input
                type="number"
                min={100}
                max={220}
                value={patient.heightCm}
                onChange={(e) =>
                  onChangePatient({
                    ...patient,
                    heightCm: Math.max(100, Math.min(220, Number(e.target.value) || 165)),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Berat (kg)</span>
              <input
                type="number"
                min={25}
                max={200}
                value={patient.weightKg}
                onChange={(e) =>
                  onChangePatient({
                    ...patient,
                    weightKg: Math.max(25, Math.min(200, Number(e.target.value) || 65)),
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-[#050A12] border border-[#1A2942] rounded text-slate-100 focus:outline-none focus:border-cyan-400"
              />
            </label>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#1A2942] bg-[#070E1A] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
            <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${canProceed ? 'text-emerald-400' : 'text-slate-600'}`} />
            {canProceed
              ? `Siap memindai: ${patient.name}`
              : 'Isi nama pasien untuk melanjutkan'}
          </span>

          <button
            type="button"
            disabled={!canProceed}
            onClick={onProceedToScan}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Lanjut ke Pindai
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Right Column: Parameter Biometrik Klinis */}
      <section
        aria-label="Parameter Biometrik Pemeriksaan"
        className="bg-[#0A1220] border border-[#1A2942] rounded-lg overflow-hidden flex flex-col min-h-0"
      >
        <div className="px-4 py-3 border-b border-[#1A2942] bg-[#080F1C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-100 leading-tight">
                Parameter Biometrik & Nilai Lab
              </h2>
              <p className="text-[11px] text-slate-400">
                Sesuaikan tensi, gula darah, kolesterol, asam urat, dan SpO₂ atau pilih preset cepat.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1 p-0.5 rounded bg-[#050A12] border border-[#1A2942] shrink-0">
            {(['puasa', 'sewaktu'] as GlucoseMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeBiometrics({ ...biometrics, glucoseMode: mode })}
                className={`px-2 py-1 text-[10px] font-medium rounded-sm transition-colors cursor-pointer ${
                  biometrics.glucoseMode === mode
                    ? 'bg-cyan-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {mode === 'puasa' ? 'Puasa' : 'Sewaktu'}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-4">
          {/* Quick Presets */}
          <div className="grid grid-cols-3 gap-2">
            {CLINICAL_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset)}
                className="text-left p-2.5 rounded-md bg-[#070E1A] border border-[#1A2942] hover:border-cyan-500/60 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-cyan-300 truncate">{preset.label}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
                  {preset.biometrics.systolic}/{preset.biometrics.diastolic} · SpO₂ {preset.biometrics.spo2}%
                </div>
              </button>
            ))}
          </div>

          {/* Tanda Vital */}
          <div className="space-y-2.5 pt-3 border-t border-[#1A2942]">
            <h3 className="text-[11px] font-semibold text-slate-200 uppercase tracking-wider">
              Tanda Vital & Oksigenasi
            </h3>
            <div className="grid grid-cols-2 gap-x-5 gap-y-3">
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
                label="Denyut Jantung"
                value={biometrics.heartRate}
                unit="bpm"
                min={45}
                max={140}
                onChange={(heartRate) => onChangeBiometrics({ ...biometrics, heartRate })}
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
                label="Laju Napas"
                value={biometrics.respirationRate}
                unit="rpm"
                min={8}
                max={32}
                onChange={(respirationRate) => onChangeBiometrics({ ...biometrics, respirationRate })}
              />
              <SliderField
                label="Indeks Perfusi"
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
          <div className="space-y-2.5 pt-3 border-t border-[#1A2942]">
            <h3 className="text-[11px] font-semibold text-slate-200 uppercase tracking-wider">
              Kimia Darah & Profil Lipid
            </h3>
            <div className="grid grid-cols-2 gap-x-5 gap-y-3">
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
                label="LDL (Jahat)"
                value={biometrics.ldl}
                unit="mg/dL"
                min={40}
                max={230}
                onChange={(ldl) => onChangeBiometrics({ ...biometrics, ldl })}
              />
              <SliderField
                label="HDL (Baik)"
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
        </div>
      </section>
    </div>
  );
}

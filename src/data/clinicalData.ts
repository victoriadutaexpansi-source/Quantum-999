import type {
  BiometricEvaluation,
  Biometrics,
  ClinicalPreset,
  ClinicalStatus,
  ExamRecord,
  OrganEvaluation,
  OrganId,
  PatientProfile,
} from '../types/clinical';

export const CLINICAL_IMAGES = {
  bodyFull: '/assets/aistudio/file_000000008edc820786d5542314eef5c7_c4bbe117.gif',
  brain: '/src/assets/images/scan_brain_mri_1797868946292.jpg',
  heart: '/src/assets/images/scan_heart_echo_1797868948657.jpg',
  lungs: '/src/assets/images/scan_lungs_ct_1797868946604.jpg',
  liver: '/src/assets/images/scan_abdomen_usg_1797868947594.jpg',
  kidneys: '/src/assets/images/scan_kidneys_ct_1797869508212.jpg',
  stomach: '/src/assets/images/scan_stomach_ct_1797869505774.jpg',
  pancreas: '/src/assets/images/scan_pancreas_ct_1797869507558.jpg',
  intestines: '/src/assets/images/scan_intestines_ct_1797869508705.jpg',
  spleen: '/src/assets/images/scan_spleen_ct_1797869507932.jpg',
  gallbladder: '/src/assets/images/scan_gallbladder_ct_1797869509061.jpg',
} as const;

export const DEFAULT_PATIENT: PatientProfile = {
  name: 'Budi Santoso',
  age: 38,
  sex: 'L',
  heightCm: 171,
  weightKg: 70,
  medicalRecordNo: 'RM-2026-0418',
  notes: 'Pemeriksaan kesehatan berkala (Medical Check-Up tahunan).',
};

export const CLINICAL_PRESETS: ClinicalPreset[] = [
  {
    id: 'normal',
    label: 'Dewasa Sehat',
    description: 'Semua parameter vital, metabolik, dan oksigenasi berada dalam rentang rujukan optimal.',
    biometrics: {
      systolic: 118,
      diastolic: 76,
      heartRate: 72,
      respirationRate: 15,
      spo2: 98,
      perfusionIndex: 4.8,
      glucose: 89,
      glucoseMode: 'puasa',
      totalCholesterol: 178,
      ldl: 96,
      hdl: 58,
      triglycerides: 112,
      uricAcid: 5.4,
    },
  },
  {
    id: 'metabolik',
    label: 'Risiko Metabolik',
    description: 'Tekanan darah dan glukosa meningkat signifikan, disertai penurunan ringan oksigenasi & LDL tinggi.',
    biometrics: {
      systolic: 152,
      diastolic: 96,
      heartRate: 94,
      respirationRate: 21,
      spo2: 93,
      perfusionIndex: 2.3,
      glucose: 168,
      glucoseMode: 'puasa',
      totalCholesterol: 248,
      ldl: 164,
      hdl: 39,
      triglycerides: 224,
      uricAcid: 7.9,
    },
  },
  {
    id: 'observasi',
    label: 'Perlu Observasi',
    description: 'Kolesterol LDL, trigliserida, dan asam urat melewati batas atas rujukan dengan tensi perbatasan.',
    biometrics: {
      systolic: 134,
      diastolic: 85,
      heartRate: 81,
      respirationRate: 17,
      spo2: 96,
      perfusionIndex: 3.6,
      glucose: 114,
      glucoseMode: 'puasa',
      totalCholesterol: 226,
      ldl: 142,
      hdl: 46,
      triglycerides: 186,
      uricAcid: 7.8,
    },
  },
];

export const INITIAL_BIOMETRICS: Biometrics = CLINICAL_PRESETS[0].biometrics;

export function getStatusLabel(status: ClinicalStatus): string {
  if (status === 'normal') return 'Baik';
  if (status === 'waspada') return 'Sedang';
  return 'Perhatian';
}

export function getStatusGlyph(status: ClinicalStatus): string {
  if (status === 'normal') return '●';
  if (status === 'waspada') return '▲';
  return '■';
}

export function getStatusToneClasses(status: ClinicalStatus) {
  switch (status) {
    case 'normal':
      return {
        text: 'text-emerald-400',
        border: 'border-emerald-500/40',
        bgSoft: 'bg-emerald-500/10',
        bar: 'bg-emerald-400',
        hex: '#10b981',
      };
    case 'waspada':
      return {
        text: 'text-amber-400',
        border: 'border-amber-500/40',
        bgSoft: 'bg-amber-500/10',
        bar: 'bg-amber-400',
        hex: '#f59e0b',
      };
    case 'kritis':
      return {
        text: 'text-rose-400',
        border: 'border-rose-500/40',
        bgSoft: 'bg-rose-500/10',
        bar: 'bg-rose-400',
        hex: '#f43f5e',
      };
  }
}

export function worstStatus(statuses: ClinicalStatus[]): ClinicalStatus {
  if (statuses.includes('kritis')) return 'kritis';
  if (statuses.includes('waspada')) return 'waspada';
  return 'normal';
}

export function computeBMI(heightCm: number, weightKg: number): { value: number; category: string; status: ClinicalStatus } {
  const heightM = Math.max(heightCm, 100) / 100;
  const value = weightKg / (heightM * heightM);
  if (value < 18.5) return { value, category: 'Kurus', status: 'waspada' };
  if (value < 25) return { value, category: 'Normal', status: 'normal' };
  if (value < 30) return { value, category: 'Berat Lebih', status: 'waspada' };
  return { value, category: 'Obesitas', status: 'kritis' };
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function evaluateBiometrics(bio: Biometrics, patient: PatientProfile): BiometricEvaluation[] {
  const map = Math.round((bio.systolic + 2 * bio.diastolic) / 3);
  const pulsePressure = Math.max(0, bio.systolic - bio.diastolic);
  const cholRatio = bio.hdl > 0 ? bio.totalCholesterol / bio.hdl : 0;
  const estHbA1c = bio.glucoseMode === 'puasa'
    ? clamp((bio.glucose + 46.7) / 28.7, 4.4, 12.0)
    : clamp((bio.glucose * 0.84 + 46.7) / 28.7, 4.4, 12.0);

  // 1. Tensi (Tekanan Darah)
  let bpStatus: ClinicalStatus = 'normal';
  let bpInterp = 'Tekanan sistolik dan diastolik berada pada batas fisiologis yang baik untuk perfusi organ.';
  let bpRec = 'Pertahankan pola makan rendah natrium (<2.000 mg/hari), aktivitas fisik aerobik, dan pemantauan berkala.';
  if (bio.systolic >= 140 || bio.diastolic >= 90 || bio.systolic < 85 || bio.diastolic < 55) {
    bpStatus = 'kritis';
    bpInterp = bio.systolic < 85
      ? 'Tekanan darah rendah berpotensi menurunkan aliran perfusi ke otak dan ginjal.'
      : 'Tekanan darah tinggi meningkatkan beban kerja ventrikel kiri dan risiko kerusakan pembuluh darah.';
    bpRec = 'Lakukan pengukuran ulang dalam posisi duduk tenang 5 menit dan konsultasikan dengan dokter penyakit dalam/jantung.';
  } else if (bio.systolic >= 120 || bio.diastolic >= 80) {
    bpStatus = 'waspada';
    bpInterp = 'Tekanan darah berada di atas nilai optimal dan memerlukan pengendalian gaya hidup preventif.';
    bpRec = 'Kurangi asupan garam, kelola stres, jaga kualitas tidur, dan ulangi pemeriksaan tensi 2 kali seminggu.';
  }
  const bpLabel = getStatusLabel(bpStatus);

  // 2. Gula Darah
  const gluWarnLow = bio.glucoseMode === 'puasa' ? 100 : 140;
  const gluHigh = bio.glucoseMode === 'puasa' ? 126 : 200;
  let gluStatus: ClinicalStatus = 'normal';
  let gluInterp = bio.glucoseMode === 'puasa'
    ? 'Kadar glukosa puasa menunjukkan sensitivitas insulin yang stabil.'
    : 'Kadar glukosa sewaktu berada dalam batas kendali normal.';
  let gluRec = 'Pertahankan pola makan gizi seimbang kaya serat dan batasi konsumsi minuman manis.';
  if (bio.glucose >= gluHigh || bio.glucose < 65) {
    gluStatus = 'kritis';
    gluInterp = bio.glucose < 65
      ? 'Kadar gula darah terlalu rendah dan dapat memengaruhi suplai energi otak.'
      : 'Kadar gula darah melampaui ambang diagnostik risiko diabetes melitus.';
    gluRec = 'Perlu pemeriksaan konfirmasi HbA1c laboratorium dan evaluasi dokter untuk tata laksana lanjutan.';
  } else if (bio.glucose >= gluWarnLow || bio.glucose < 72) {
    gluStatus = 'waspada';
    gluInterp = 'Kadar glukosa mendekati batas atas normal sehingga sensitivitas insulin perlu diperhatikan.';
    gluRec = 'Kurangi karbohidrat sederhana, rutin berolahraga 150 menit/minggu, dan cek ulang gula darah puasa 1–3 bulan ke depan.';
  }
  const gluLabel = getStatusLabel(gluStatus);

  // 3. Kolesterol
  let cholStatus: ClinicalStatus = 'normal';
  let cholInterp = 'Komposisi kolesterol total, LDL, HDL, dan trigliserida mendukung kesehatan dinding arteri.';
  let cholRec = 'Pertahankan asupan lemak tak jenuh sehat (omega-3, alpukat, kacang-kacangan) dan aktivitas fisik teratur.';
  if (bio.totalCholesterol >= 240 || bio.ldl >= 160 || bio.triglycerides >= 200 || bio.hdl < 35) {
    cholStatus = 'kritis';
    cholInterp = 'Tingginya LDL dan/atau trigliserida meningkatkan risiko pembentukan plak aterosklerosis pada arteri koroner.';
    cholRec = 'Hindari lemak trans/gorengan berulang dan konsultasikan evaluasi profil lipid serta terapi ke dokter.';
  } else if (bio.totalCholesterol >= 200 || bio.ldl >= 130 || bio.triglycerides >= 150 || bio.hdl < 45) {
    cholStatus = 'waspada';
    cholInterp = 'Sebagian fraksi lipid berada pada ambang batas atas sehingga memerlukan modifikasi pola makan.';
    cholRec = 'Tingkatkan konsumsi serat larut (oat, sayur, buah) dan lakukan evaluasi ulang profil lipid dalam 3 bulan.';
  }
  const cholLabel = getStatusLabel(cholStatus);

  // 4. Asam Urat (gender adjusted)
  const uaMaxNormal = patient.sex === 'L' ? 7.0 : 6.0;
  const uaCrit = patient.sex === 'L' ? 8.2 : 7.2;
  let uaStatus: ClinicalStatus = 'normal';
  let uaInterp = `Kadar asam urat sesuai rujukan ${patient.sex === 'L' ? 'pria' : 'wanita'} (≤ ${uaMaxNormal.toFixed(1)} mg/dL).`;
  let uaRec = 'Jaga kecukupan cairan minimal 2 liter/hari untuk membantu ekskresi purin melalui ginjal.';
  if (bio.uricAcid >= uaCrit) {
    uaStatus = 'kritis';
    uaInterp = 'Risiko kristalisasi monosodium urat pada persendian dan peningkatan beban filtrasi ginjal.';
    uaRec = 'Batasi ketat jeroan, daging merah berlebih, kaldu kental, dan seafood bercangkang; konsultasikan ke dokter.';
  } else if (bio.uricAcid > uaMaxNormal) {
    uaStatus = 'waspada';
    uaInterp = `Kadar asam urat melewati batas atas rujukan ${patient.sex === 'L' ? 'pria' : 'wanita'}.`;
    uaRec = 'Kurangi makanan tinggi purin, tingkatkan hidrasi air putih, dan hindari minuman tinggi fruktosa.';
  }
  const uaLabel = getStatusLabel(uaStatus);

  // 5. Kadar Oksigen Darah (SpO2)
  let spo2Status: ClinicalStatus = 'normal';
  let spo2Interp = 'Hemoglobin arteri teroksigenasi dengan sangat baik untuk kebutuhan metabolik jaringan.';
  let spo2Rec = 'Pertahankan kebugaran kardiorespirasi dan sirkulasi udara ruangan yang sehat.';
  if (bio.spo2 < 92) {
    spo2Status = 'kritis';
    spo2Interp = 'Kadar oksigen darah rendah memerlukan evaluasi medis segera untuk menilai fungsi respirasi dan sirkulasi.';
    spo2Rec = 'Segera cari pertolongan medis atau pemeriksaan lanjutan bila disertai sesak napas, pusing, atau kebiruan bibir.';
  } else if (bio.spo2 <= 94) {
    spo2Status = 'waspada';
    spo2Interp = 'Saturasi oksigen berada sedikit di bawah kisaran optimal (95–100%).';
    spo2Rec = 'Pastikan posisi duduk tegak, lakukan latihan pernapasan dalam, dan pantau ulang saturasi dalam 15 menit.';
  }
  const spo2Label = getStatusLabel(spo2Status);

  return [
    {
      id: 'tensi',
      title: 'Tekanan Darah (Tensi)',
      primaryValue: `${Math.round(bio.systolic)}/${Math.round(bio.diastolic)}`,
      unit: 'mmHg',
      secondaryLine: `MAP ${map} mmHg · Pulse Pressure ${pulsePressure} mmHg`,
      status: bpStatus,
      statusLabel: bpLabel,
      interpretation: bpInterp,
      recommendation: bpRec,
      normalRangeLabel: '< 120 / < 80 mmHg',
      bars: [
        {
          label: 'Sistolik',
          value: bio.systolic,
          unit: 'mmHg',
          min: 70,
          max: 190,
          normalMin: 90,
          normalMax: 120,
          status: bio.systolic >= 140 || bio.systolic < 85 ? 'kritis' : bio.systolic >= 120 ? 'waspada' : 'normal',
          referenceText: '90–120',
        },
        {
          label: 'Diastolik',
          value: bio.diastolic,
          unit: 'mmHg',
          min: 40,
          max: 120,
          normalMin: 60,
          normalMax: 80,
          status: bio.diastolic >= 90 || bio.diastolic < 55 ? 'kritis' : bio.diastolic >= 80 ? 'waspada' : 'normal',
          referenceText: '60–80',
        },
      ],
    },
    {
      id: 'gula',
      title: 'Gula Darah',
      primaryValue: `${Math.round(bio.glucose)}`,
      unit: 'mg/dL',
      secondaryLine: `${bio.glucoseMode === 'puasa' ? 'Puasa 8–10 jam' : 'Sewaktu'} · Est. HbA1c ${estHbA1c.toFixed(1)}%`,
      status: gluStatus,
      statusLabel: gluLabel,
      interpretation: gluInterp,
      recommendation: gluRec,
      normalRangeLabel: bio.glucoseMode === 'puasa' ? '72–99 mg/dL' : '72–139 mg/dL',
      bars: [
        {
          label: bio.glucoseMode === 'puasa' ? 'Glukosa Puasa' : 'Glukosa Sewaktu',
          value: bio.glucose,
          unit: 'mg/dL',
          min: 50,
          max: 260,
          normalMin: 72,
          normalMax: gluWarnLow - 1,
          status: gluStatus,
          referenceText: bio.glucoseMode === 'puasa' ? '72–99' : '72–139',
        },
        {
          label: 'Estimasi HbA1c',
          value: Number(estHbA1c.toFixed(1)),
          unit: '%',
          min: 4,
          max: 10,
          normalMin: 4.5,
          normalMax: 5.6,
          status: estHbA1c >= 6.5 ? 'kritis' : estHbA1c >= 5.7 ? 'waspada' : 'normal',
          referenceText: '< 5.7%',
        },
      ],
    },
    {
      id: 'kolesterol',
      title: 'Profil Kolesterol',
      primaryValue: `${Math.round(bio.totalCholesterol)}`,
      unit: 'mg/dL',
      secondaryLine: `LDL ${Math.round(bio.ldl)} · HDL ${Math.round(bio.hdl)} · Rasio ${cholRatio.toFixed(1)}`,
      status: cholStatus,
      statusLabel: cholLabel,
      interpretation: cholInterp,
      recommendation: cholRec,
      normalRangeLabel: '< 200 mg/dL',
      bars: [
        {
          label: 'Total Kolesterol',
          value: bio.totalCholesterol,
          unit: 'mg/dL',
          min: 100,
          max: 320,
          normalMin: 120,
          normalMax: 199,
          status: bio.totalCholesterol >= 240 ? 'kritis' : bio.totalCholesterol >= 200 ? 'waspada' : 'normal',
          referenceText: '< 200',
        },
        {
          label: 'LDL (Jahat)',
          value: bio.ldl,
          unit: 'mg/dL',
          min: 40,
          max: 220,
          normalMin: 40,
          normalMax: 129,
          status: bio.ldl >= 160 ? 'kritis' : bio.ldl >= 130 ? 'waspada' : 'normal',
          referenceText: '< 130',
        },
        {
          label: 'HDL (Baik)',
          value: bio.hdl,
          unit: 'mg/dL',
          min: 20,
          max: 100,
          normalMin: 45,
          normalMax: 90,
          status: bio.hdl < 35 ? 'kritis' : bio.hdl < 45 ? 'waspada' : 'normal',
          referenceText: '≥ 45',
        },
        {
          label: 'Trigliserida',
          value: bio.triglycerides,
          unit: 'mg/dL',
          min: 40,
          max: 350,
          normalMin: 40,
          normalMax: 149,
          status: bio.triglycerides >= 200 ? 'kritis' : bio.triglycerides >= 150 ? 'waspada' : 'normal',
          referenceText: '< 150',
        },
      ],
    },
    {
      id: 'asam_urat',
      title: 'Asam Urat',
      primaryValue: bio.uricAcid.toFixed(1),
      unit: 'mg/dL',
      secondaryLine: `Batas ${patient.sex === 'L' ? 'Pria' : 'Wanita'}: 3.5–${uaMaxNormal.toFixed(1)} mg/dL`,
      status: uaStatus,
      statusLabel: uaLabel,
      interpretation: uaInterp,
      recommendation: uaRec,
      normalRangeLabel: `3.5–${uaMaxNormal.toFixed(1)} mg/dL`,
      bars: [
        {
          label: 'Uric Acid Serum',
          value: Number(bio.uricAcid.toFixed(1)),
          unit: 'mg/dL',
          min: 2,
          max: 12,
          normalMin: 3.5,
          normalMax: uaMaxNormal,
          status: uaStatus,
          referenceText: `3.5–${uaMaxNormal.toFixed(1)}`,
        },
      ],
    },
    {
      id: 'spo2',
      title: 'Oksigen Darah (SpO₂)',
      primaryValue: `${Math.round(bio.spo2)}`,
      unit: '%',
      secondaryLine: `Indeks Perfusi ${bio.perfusionIndex.toFixed(1)}% · Nadi ${Math.round(bio.heartRate)} bpm`,
      status: spo2Status,
      statusLabel: spo2Label,
      interpretation: spo2Interp,
      recommendation: spo2Rec,
      normalRangeLabel: '95–100%',
      bars: [
        {
          label: 'Saturasi Oksigen',
          value: bio.spo2,
          unit: '%',
          min: 84,
          max: 100,
          normalMin: 95,
          normalMax: 100,
          status: spo2Status,
          referenceText: '95–100%',
        },
        {
          label: 'Indeks Perfusi (PI)',
          value: bio.perfusionIndex,
          unit: '%',
          min: 0.5,
          max: 10,
          normalMin: 1.5,
          normalMax: 8,
          status: bio.perfusionIndex < 1.0 ? 'kritis' : bio.perfusionIndex < 2.0 ? 'waspada' : 'normal',
          referenceText: '1.5–8.0%',
        },
      ],
    },
  ];
}

export function evaluateOrgans(bio: Biometrics, patient: PatientProfile): OrganEvaluation[] {
  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const bpHigh = bio.systolic >= 140 || bio.diastolic >= 90;
  const bpElevated = bio.systolic >= 120 || bio.diastolic >= 80;
  const gluHigh = bio.glucoseMode === 'puasa' ? bio.glucose >= 126 : bio.glucose >= 200;
  const gluElevated = bio.glucoseMode === 'puasa' ? bio.glucose >= 100 : bio.glucose >= 140;
  const cholHigh = bio.totalCholesterol >= 240 || bio.ldl >= 160 || bio.triglycerides >= 200;
  const cholElevated = bio.totalCholesterol >= 200 || bio.ldl >= 130 || bio.triglycerides >= 150;
  const uaMax = patient.sex === 'L' ? 7.0 : 6.0;
  const uaHigh = bio.uricAcid >= uaMax + 1.2;
  const uaElevated = bio.uricAcid > uaMax;
  const spo2Low = bio.spo2 < 92;
  const spo2Border = bio.spo2 <= 94;

  // Derived physiological metrics strictly tied to user's biometrics
  const map = (bio.systolic + 2 * bio.diastolic) / 3;
  const cbfIndex = clamp(Math.round(92 - (bio.spo2 < 95 ? (95 - bio.spo2) * 5.2 : 0) - (bpHigh ? 9 : bpElevated ? 4 : 0)), 62, 99);
  const eegAlpha = clamp(Number((10.4 - (bio.heartRate - 70) * 0.03 - (spo2Border ? 0.9 : 0)).toFixed(1)), 7.2, 12.2);

  const efPercent = clamp(Math.round(64 - (bpHigh ? 7 : bpElevated ? 3 : 0) - (cholHigh ? 5 : 0) - (bio.heartRate > 95 ? 4 : 0)), 44, 68);
  const qtcMs = clamp(Math.round(405 + (bio.heartRate - 70) * 0.9 + (bpHigh ? 14 : 0)), 360, 480);

  const fev1 = clamp(Math.round(94 - (100 - bio.spo2) * 3.8 - (bio.respirationRate > 20 ? 7 : 0)), 60, 99);
  const pao2 = clamp(Math.round(98 - (98 - bio.spo2) * 6.5), 55, 102);

  const sgot = clamp(Math.round(21 + (bio.triglycerides > 150 ? (bio.triglycerides - 150) * 0.22 : 0) + (bmi.value > 25 ? (bmi.value - 25) * 1.4 : 0)), 14, 78);
  const sgpt = clamp(Math.round(23 + (bio.triglycerides > 150 ? (bio.triglycerides - 150) * 0.28 : 0) + (gluHigh ? 12 : 0) + (bmi.value > 25 ? (bmi.value - 25) * 1.8 : 0)), 12, 96);
  const liverFatIdx = clamp(Math.round(14 + (bio.triglycerides > 150 ? 18 : 0) + (gluElevated ? 10 : 0) + (bmi.value > 27 ? 15 : 0)), 8, 68);

  const egfr = clamp(Math.round(104 - Math.max(0, patient.age - 30) * 0.55 - (bpHigh ? 18 : bpElevated ? 6 : 0) - (uaHigh ? 14 : uaElevated ? 6 : 0) - (gluHigh ? 10 : 0)), 48, 120);
  const creatinine = clamp(Number((0.82 + (bpHigh ? 0.28 : 0.04) + (uaHigh ? 0.26 : uaElevated ? 0.1 : 0)).toFixed(2)), 0.65, 1.8);

  const gastricPh = clamp(Number((2.1 + (bio.heartRate > 90 ? -0.4 : 0) + (bmi.value > 27 ? -0.2 : 0)).toFixed(1)), 1.3, 3.2);
  const motilityCpm = clamp(Number((3.0 - (gluHigh ? 0.6 : 0) + (bio.heartRate > 90 ? 0.5 : 0)).toFixed(1)), 1.8, 4.2);

  const homaIr = clamp(Number((1.2 + (bio.glucoseMode === 'puasa' ? Math.max(0, bio.glucose - 85) * 0.045 : Math.max(0, bio.glucose - 115) * 0.025) + (bmi.value > 25 ? (bmi.value - 25) * 0.18 : 0)).toFixed(2)), 0.6, 7.2);
  const amylase = clamp(Math.round(58 + (bio.triglycerides > 200 ? 32 : bio.triglycerides > 150 ? 14 : 0)), 32, 128);

  const transitHrs = clamp(Math.round(24 + (bio.triglycerides > 180 ? 8 : 0) - (bio.heartRate > 95 ? 4 : 0)), 14, 42);
  const microbiomeIdx = clamp(Math.round(86 - (gluHigh ? 14 : gluElevated ? 6 : 0) - (cholHigh ? 10 : 0)), 52, 95);

  const spleenVol = clamp(Math.round(168 + (uaHigh ? 24 : 0) + (bmi.value > 28 ? 18 : 0)), 120, 260);
  const plateletReserve = clamp(Math.round(268 - (sgpt > 45 ? 28 : 0)), 165, 360);

  const gbWallMm = clamp(Number((2.1 + (cholHigh ? 0.9 : cholElevated ? 0.4 : 0) + (bio.triglycerides > 200 ? 0.4 : 0)).toFixed(1)), 1.4, 4.2);
  const gbEjection = clamp(Math.round(72 - (cholHigh ? 18 : cholElevated ? 8 : 0)), 36, 86);

  const statusFromChecks = (crit: boolean, warn: boolean): ClinicalStatus =>
    crit ? 'kritis' : warn ? 'waspada' : 'normal';

  const makeIndex = (status: ClinicalStatus, baseNormal: number, penaltyWarn: number, penaltyCrit: number) =>
    status === 'normal' ? baseNormal : status === 'waspada' ? baseNormal - penaltyWarn : baseNormal - penaltyCrit;

  const otakStatus = statusFromChecks(spo2Low || bio.systolic >= 160 || bio.glucose < 65, spo2Border || bpHigh);
  const jantungStatus = statusFromChecks(bpHigh && cholHigh || bio.heartRate > 110 || bio.heartRate < 50 || spo2Low, bpElevated || cholElevated || bio.heartRate > 92);
  const paruStatus = statusFromChecks(spo2Low || bio.respirationRate > 24 || bio.respirationRate < 10, spo2Border || bio.respirationRate > 20);
  const hatiStatus = statusFromChecks(sgpt > 56 || liverFatIdx > 45, sgpt > 40 || cholElevated || gluHigh);
  const ginjalStatus = statusFromChecks(egfr < 65 || creatinine > 1.35, egfr < 85 || bpHigh || uaElevated || gluHigh);
  const lambungStatus = statusFromChecks(gastricPh < 1.5, bio.heartRate > 90 || gluHigh);
  const pankreasStatus = statusFromChecks(gluHigh || homaIr >= 3.5, gluElevated || bio.triglycerides >= 180);
  const ususStatus = statusFromChecks(microbiomeIdx < 60, gluElevated || cholElevated);
  const limpaStatus = statusFromChecks(spleenVol > 235, uaHigh || sgpt > 45);
  const empeduStatus = statusFromChecks(gbWallMm >= 3.2 || gbEjection < 45, cholHigh || cholElevated);

  const organs: OrganEvaluation[] = [
    {
      id: 'otak',
      order: 1,
      name: 'Otak',
      system: 'Sistem Saraf Pusat',
      modality: 'MRI Aksial T2',
      imageUrl: CLINICAL_IMAGES.brain,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.04,
      markerX: 52.0,
      markerY: 5.5,
      calloutSide: 'right',
      status: otakStatus,
      statusLabel: getStatusLabel(otakStatus),
      indexPercent: makeIndex(otakStatus, 96, 9, 21),
      summary:
        otakStatus === 'normal'
          ? 'Perfusi serebral dan oksigenasi jaringan korteks terjaga stabil sesuai tekanan arteri rata-rata.'
          : 'Terdapat pengaruh hemodinamik atau oksigenasi yang memerlukan observasi perfusi serebral.',
      findings: [
        `Estimasi Indeks Perfusi Serebral ${cbfIndex}% (MAP ${Math.round(map)} mmHg).`,
        `Frekuensi dominan alfa EEG terkalibrasi ${eegAlpha.toFixed(1)} Hz.`,
        spo2Border || spo2Low
          ? 'Saturasi oksigen darah di bawah optimal berpotensi menurunkan kejernihan kognitif.'
          : 'Oksigenasi jaringan otak optimal dari pasokan SpO₂ saat ini.',
      ],
      recommendation:
        otakStatus === 'normal'
          ? 'Pertahankan pola tidur 7–8 jam dan hidrasi cukup untuk menjaga kestabilan aliran darah serebral.'
          : 'Kendalikan tekanan darah dan pantau saturasi oksigen. Segera evaluasi medis bila muncul nyeri kepala berat atau pusing berputar.',
      waveType: 'eeg',
      parameters: [
        { label: 'Perfusi Serebral', value: cbfIndex, unit: '%', min: 50, max: 100, normalMin: 85, normalMax: 100, status: otakStatus, referenceText: '85–100%' },
        { label: 'Gelombang Alfa', value: eegAlpha, unit: 'Hz', min: 6, max: 14, normalMin: 8.5, normalMax: 12, status: eegAlpha < 8.5 ? 'waspada' : 'normal', referenceText: '8.5–12.0 Hz' },
        { label: 'MAP Serebral', value: Math.round(map), unit: 'mmHg', min: 60, max: 130, normalMin: 70, normalMax: 100, status: map > 105 || map < 68 ? 'waspada' : 'normal', referenceText: '70–100' },
      ],
    },
    {
      id: 'jantung',
      order: 2,
      name: 'Jantung',
      system: 'Kardiovaskular',
      modality: 'CT Angiografi Koroner',
      imageUrl: CLINICAL_IMAGES.heart,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.05,
      markerX: 53.0,
      markerY: 24.5,
      calloutSide: 'right',
      status: jantungStatus,
      statusLabel: getStatusLabel(jantungStatus),
      indexPercent: makeIndex(jantungStatus, 95, 11, 24),
      summary:
        jantungStatus === 'normal'
          ? 'Irama sinus teratur dengan beban kerja ventrikel kiri dan estimasi fraksi ejeksi yang sehat.'
          : 'Beban kardiovaskular meningkat akibat tekanan darah, frekuensi nadi, atau profil lipid.',
      findings: [
        `Denyut jantung ${Math.round(bio.heartRate)} bpm dengan estimasi QTc ${qtcMs} ms.`,
        `Estimasi Fraksi Ejeksi (LVEF) ${efPercent}% (normal 55–70%).`,
        bpElevated || cholElevated
          ? 'Kombinasi tensi atau kolesterol LDL berpotensi memperberat beban dinding miokardium.'
          : 'Profil tekanan darah dan lipid mendukung patensi arteri koroner.',
      ],
      recommendation:
        jantungStatus === 'normal'
          ? 'Lanjutkan olahraga aerobik sedang 150 menit per minggu untuk menjaga elastisitas jantung.'
          : 'Lakukan evaluasi EKG 12-lead dan konsultasi dokter jantung bila muncul nyeri dada, berdebar, atau cepat lelah.',
      waveType: 'ecg',
      parameters: [
        { label: 'Detak Jantung', value: Math.round(bio.heartRate), unit: 'bpm', min: 40, max: 130, normalMin: 60, normalMax: 90, status: bio.heartRate > 100 || bio.heartRate < 55 ? 'kritis' : bio.heartRate > 90 ? 'waspada' : 'normal', referenceText: '60–90 bpm' },
        { label: 'Fraksi Ejeksi (EF)', value: efPercent, unit: '%', min: 35, max: 75, normalMin: 55, normalMax: 70, status: efPercent < 50 ? 'kritis' : efPercent < 55 ? 'waspada' : 'normal', referenceText: '55–70%' },
        { label: 'Interval QTc', value: qtcMs, unit: 'ms', min: 340, max: 500, normalMin: 360, normalMax: 440, status: qtcMs > 460 ? 'kritis' : qtcMs > 440 ? 'waspada' : 'normal', referenceText: '360–440 ms' },
      ],
    },
    {
      id: 'paru',
      order: 3,
      name: 'Paru-Paru',
      system: 'Sistem Respirasi',
      modality: 'CT Toraks 3D Bronkial',
      imageUrl: CLINICAL_IMAGES.lungs,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.04,
      markerX: 47.0,
      markerY: 23.0,
      secondaryMarker: { x: 57.0, y: 23.0 },
      calloutSide: 'left',
      status: paruStatus,
      statusLabel: getStatusLabel(paruStatus),
      indexPercent: makeIndex(paruStatus, 96, 10, 26),
      summary:
        paruStatus === 'normal'
          ? 'Ventilasi paru bilateral seimbang dengan pertukaran oksigen alveolar yang optimal.'
          : 'Terdapat penurunan saturasi oksigen atau percepatan laju pernapasan yang perlu dievaluasi.',
      findings: [
        `Saturasi Oksigen (SpO₂) ${Math.round(bio.spo2)}% dengan laju napas ${Math.round(bio.respirationRate)} kali/menit.`,
        `Estimasi kapasitas FEV₁ ${fev1}% prediksi dan tekanan parsial O₂ ${pao2} mmHg.`,
        spo2Low || spo2Border
          ? 'Pertukaran gas alveolar menunjukkan tanda penurunan ringan hingga sedang.'
          : 'Distribusi udara ke bronkus lobus kiri dan kanan berjalan efektif.',
      ],
      recommendation:
        paruStatus === 'normal'
          ? 'Hindari paparan asap rokok serta polusi udara, dan lakukan latihan pernapasan diafragma berkala.'
          : 'Lakukan pemeriksaan spirometri/auskultasi paru dan segera ke fasilitas medis jika mengalami sesak.',
      waveType: 'spirometry',
      parameters: [
        { label: 'Saturasi SpO₂', value: Math.round(bio.spo2), unit: '%', min: 85, max: 100, normalMin: 95, normalMax: 100, status: spo2Low ? 'kritis' : spo2Border ? 'waspada' : 'normal', referenceText: '95–100%' },
        { label: 'Laju Napas', value: Math.round(bio.respirationRate), unit: 'rpm', min: 8, max: 30, normalMin: 12, normalMax: 20, status: bio.respirationRate > 24 || bio.respirationRate < 10 ? 'kritis' : bio.respirationRate > 20 ? 'waspada' : 'normal', referenceText: '12–20 rpm' },
        { label: 'Estimasi FEV₁', value: fev1, unit: '%', min: 50, max: 105, normalMin: 80, normalMax: 100, status: fev1 < 75 ? 'kritis' : fev1 < 80 ? 'waspada' : 'normal', referenceText: '≥ 80%' },
      ],
    },
    {
      id: 'hati',
      order: 4,
      name: 'Hati',
      system: 'Hepatobilier',
      modality: 'CT Abdomen Vena Porta',
      imageUrl: CLINICAL_IMAGES.liver,
      imageFocusOrigin: '34% 28%',
      imageScale: 1.48,
      markerX: 48.0,
      markerY: 31.0,
      calloutSide: 'left',
      status: hatiStatus,
      statusLabel: getStatusLabel(hatiStatus),
      indexPercent: makeIndex(hatiStatus, 94, 12, 23),
      summary:
        hatiStatus === 'normal'
          ? 'Parenkim hati dan aktivitas enzim transaminase berada dalam rentang metabolik yang tenang.'
          : 'Profil trigliserida, gula darah, atau indeks massa tubuh memberi indikasi beban metabolik hati.',
      findings: [
        `Estimasi SGOT (AST) ${sgot} U/L dan SGPT (ALT) ${sgpt} U/L.`,
        `Indeks akumulasi lipid hepatik terkalibrasi ${liverFatIdx}% (target < 25%).`,
        cholElevated
          ? 'Dislipidemia berkontribusi terhadap peningkatan risiko perlemakan hati (fatty liver).'
          : 'Keseimbangan lipid darah mendukung fungsi detoksifikasi hepatosit.',
      ],
      recommendation:
        hatiStatus === 'normal'
          ? 'Pertahankan pola makan seimbang, batasi gula tambahan, dan hindari konsumsi alkohol.'
          : 'Lakukan pemeriksaan panel SGOT/SGPT & USG hati langsung, serta tingkatkan aktivitas fisik harian.',
      waveType: 'doppler',
      parameters: [
        { label: 'SGOT (AST)', value: sgot, unit: 'U/L', min: 10, max: 85, normalMin: 10, normalMax: 35, status: sgot > 50 ? 'kritis' : sgot > 35 ? 'waspada' : 'normal', referenceText: '10–35 U/L' },
        { label: 'SGPT (ALT)', value: sgpt, unit: 'U/L', min: 10, max: 95, normalMin: 10, normalMax: 40, status: sgpt > 56 ? 'kritis' : sgpt > 40 ? 'waspada' : 'normal', referenceText: '10–40 U/L' },
        { label: 'Indeks Steatosis', value: liverFatIdx, unit: '%', min: 5, max: 70, normalMin: 5, normalMax: 25, status: liverFatIdx > 40 ? 'kritis' : liverFatIdx > 25 ? 'waspada' : 'normal', referenceText: '< 25%' },
      ],
    },
    {
      id: 'ginjal',
      order: 5,
      name: 'Ginjal',
      system: 'Renal & Ekskresi',
      modality: 'CT Angiografi Renal',
      imageUrl: CLINICAL_IMAGES.kidneys,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.04,
      markerX: 48.2,
      markerY: 38.2,
      secondaryMarker: { x: 56.0, y: 38.2 },
      calloutSide: 'left',
      status: ginjalStatus,
      statusLabel: getStatusLabel(ginjalStatus),
      indexPercent: makeIndex(ginjalStatus, 94, 13, 25),
      summary:
        ginjalStatus === 'normal'
          ? 'Laju filtrasi glomerulus (eGFR) dan klirens asam urat berjalan optimal untuk menjaga keseimbangan cairan.'
          : 'Beban filtrasi ginjal meningkat akibat tekanan darah, glukosa, atau kadar asam urat tinggi.',
      findings: [
        `Estimasi eGFR ${egfr} mL/menit/1.73m² dan kreatinin ${creatinine.toFixed(2)} mg/dL.`,
        `Kadar asam urat serum ${bio.uricAcid.toFixed(1)} mg/dL (batas ${patient.sex === 'L' ? '7.0' : '6.0'}).`,
        uaElevated
          ? 'Kelebihan asam urat meningkatkan risiko pengendapan kristal di saluran kemih.'
          : 'Ekskresi purin dan elektrolit berada dalam kendali fisiologis baik.',
      ],
      recommendation:
        ginjalStatus === 'normal'
          ? 'Cukupi kebutuhan cairan harian (sekitar 2–2.5 liter) dan hindari konsumsi obat pereda nyeri berlebih.'
          : 'Evaluasi fungsi ginjal laboratorium (Ureum/Kreatinin) dan kendalikan tekanan darah serta asam urat.',
      waveType: 'renal',
      parameters: [
        { label: 'Estimasi eGFR', value: egfr, unit: 'mL/m', min: 35, max: 120, normalMin: 90, normalMax: 120, status: egfr < 65 ? 'kritis' : egfr < 90 ? 'waspada' : 'normal', referenceText: '≥ 90' },
        { label: 'Kreatinin', value: creatinine, unit: 'mg/dL', min: 0.5, max: 1.9, normalMin: 0.65, normalMax: 1.2, status: creatinine > 1.35 ? 'kritis' : creatinine > 1.2 ? 'waspada' : 'normal', referenceText: '0.65–1.20' },
        { label: 'Asam Urat', value: bio.uricAcid, unit: 'mg/dL', min: 2, max: 12, normalMin: 3.5, normalMax: uaMax, status: uaHigh ? 'kritis' : uaElevated ? 'waspada' : 'normal', referenceText: `3.5–${uaMax.toFixed(1)}` },
      ],
    },
    {
      id: 'lambung',
      order: 6,
      name: 'Lambung',
      system: 'Gaster & Pencernaan',
      modality: 'CT Volume Gastrik 3D',
      imageUrl: CLINICAL_IMAGES.stomach,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.05,
      markerX: 55.2,
      markerY: 32.5,
      calloutSide: 'right',
      status: lambungStatus,
      statusLabel: getStatusLabel(lambungStatus),
      indexPercent: makeIndex(lambungStatus, 93, 9, 19),
      summary:
        lambungStatus === 'normal'
          ? 'Keseimbangan pH mukosa dan irama motilitas lambung mendukung pencernaan mekanik secara teratur.'
          : 'Peningkatan respons simpatik atau glukosa tinggi berpotensi memengaruhi keasaman & pengosongan lambung.',
      findings: [
        `Estimasi pH luminal lambung ${gastricPh.toFixed(1)} (target basal 1.8–3.0).`,
        `Laju gelombang lambat gastrik ${motilityCpm.toFixed(1)} siklus/menit.`,
        'Tidak terdeteksi indikator gangguan perfusi dinding mukosa mayor.',
      ],
      recommendation:
        lambungStatus === 'normal'
          ? 'Jaga jadwal makan teratur dan hindari berbaring langsung dalam 2 jam setelah makan.'
          : 'Kurangi kopi pekat, makanan terlalu pedas/asam, serta kelola tingkat stres harian.',
      waveType: 'gastric',
      parameters: [
        { label: 'pH Mukosa', value: gastricPh, unit: 'pH', min: 1.0, max: 4.0, normalMin: 1.8, normalMax: 3.0, status: gastricPh < 1.5 ? 'kritis' : gastricPh < 1.8 ? 'waspada' : 'normal', referenceText: '1.8–3.0' },
        { label: 'Motilitas', value: motilityCpm, unit: 'cpm', min: 1.5, max: 4.5, normalMin: 2.5, normalMax: 3.5, status: motilityCpm < 2.3 || motilityCpm > 3.7 ? 'waspada' : 'normal', referenceText: '2.5–3.5' },
      ],
    },
    {
      id: 'pankreas',
      order: 7,
      name: 'Pankreas',
      system: 'Endokrin & Metabolik',
      modality: 'CT Duktus Pankreatikus',
      imageUrl: CLINICAL_IMAGES.pancreas,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.05,
      markerX: 52.6,
      markerY: 36.2,
      calloutSide: 'right',
      status: pankreasStatus,
      statusLabel: getStatusLabel(pankreasStatus),
      indexPercent: makeIndex(pankreasStatus, 94, 14, 27),
      summary:
        pankreasStatus === 'normal'
          ? 'Sekresi insulin endogen dan metabolisme glukosa menunjukkan sensitivitas sel beta yang baik.'
          : 'Terdapat indikasi resistensi insulin atau beban trigliserida yang memperberat kerja sel beta pankreas.',
      findings: [
        `Kadar glukosa (${bio.glucoseMode}) ${Math.round(bio.glucose)} mg/dL · Estimasi HOMA-IR ${homaIr.toFixed(2)}.`,
        `Estimasi aktivitas enzim amilase serum ${amylase} U/L.`,
        gluHigh
          ? 'Glukosa darah di atas batas diagnostik memerlukan pemantauan intensif fungsi endokrin.'
          : 'Korelasi trigliserida dan glukosa dalam rentang terkendali.',
      ],
      recommendation:
        pankreasStatus === 'normal'
          ? 'Pertahankan indeks massa tubuh ideal dan kurangi konsumsi gula rafinasi berlebih.'
          : 'Periksakan HbA1c dan insulin puasa; konsultasikan program pengaturan pola makan rendah indeks glikemik.',
      waveType: 'insulin',
      parameters: [
        { label: 'Gula Darah', value: Math.round(bio.glucose), unit: 'mg/dL', min: 50, max: 250, normalMin: 72, normalMax: bio.glucoseMode === 'puasa' ? 99 : 139, status: gluHigh ? 'kritis' : gluElevated ? 'waspada' : 'normal', referenceText: bio.glucoseMode === 'puasa' ? '72–99' : '72–139' },
        { label: 'Indeks HOMA-IR', value: homaIr, unit: 'idx', min: 0.5, max: 7, normalMin: 0.5, normalMax: 2.0, status: homaIr >= 3.5 ? 'kritis' : homaIr > 2.0 ? 'waspada' : 'normal', referenceText: '< 2.0' },
        { label: 'Est. Amilase', value: amylase, unit: 'U/L', min: 25, max: 140, normalMin: 30, normalMax: 100, status: amylase > 100 ? 'waspada' : 'normal', referenceText: '30–100 U/L' },
      ],
    },
    {
      id: 'usus',
      order: 8,
      name: 'Usus',
      system: 'Gastrointestinal',
      modality: 'CT Kolonografi 3D',
      imageUrl: CLINICAL_IMAGES.intestines,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.04,
      markerX: 52.0,
      markerY: 44.0,
      calloutSide: 'right',
      status: ususStatus,
      statusLabel: getStatusLabel(ususStatus),
      indexPercent: makeIndex(ususStatus, 92, 10, 20),
      summary:
        ususStatus === 'normal'
          ? 'Gerak peristaltik, absorpsi nutrien, dan indeks keseimbangan mikrobioma berada pada rentang baik.'
          : 'Pola metabolik (glukosa/lipid) menunjukkan perlunya dukungan serat dan kesehatan mikrobioma usus.',
      findings: [
        `Estimasi waktu transit usus ${transitHrs} jam (rentang sehat 16–36 jam).`,
        `Skor keseimbangan mikrobioma terkalibrasi ${microbiomeIdx}/100.`,
        'Tidak ditemukan tanda gangguan motilitas berat berdasarkan profil biometrik.',
      ],
      recommendation:
        ususStatus === 'normal'
          ? 'Konsumsi serat minimal 25–30 gram/hari dari sayur, buah, dan pangan fermentasi sehat.'
          : 'Perbanyak asupan prebiotik/serat larut dan kurangi makanan olahan tinggi lemak jenuh.',
      waveType: 'peristalsis',
      parameters: [
        { label: 'Waktu Transit', value: transitHrs, unit: 'jam', min: 10, max: 48, normalMin: 16, normalMax: 36, status: transitHrs > 36 || transitHrs < 15 ? 'waspada' : 'normal', referenceText: '16–36 jam' },
        { label: 'Indeks Mikrobioma', value: microbiomeIdx, unit: '/100', min: 40, max: 100, normalMin: 75, normalMax: 100, status: microbiomeIdx < 60 ? 'kritis' : microbiomeIdx < 75 ? 'waspada' : 'normal', referenceText: '≥ 75' },
      ],
    },
    {
      id: 'limpa',
      order: 9,
      name: 'Limpa',
      system: 'Limfatik & Imun',
      modality: 'CT Vaskular Lienalis',
      imageUrl: CLINICAL_IMAGES.spleen,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.06,
      markerX: 58.6,
      markerY: 31.2,
      calloutSide: 'right',
      status: limpaStatus,
      statusLabel: getStatusLabel(limpaStatus),
      indexPercent: makeIndex(limpaStatus, 95, 9, 18),
      summary:
        limpaStatus === 'normal'
          ? 'Volume limpa dan fungsi filtrasi eritrosit berada pada kondisi stabil.'
          : 'Kondisi inflamasi metabolik ringan memerlukan pemantauan cadangan hematologi.',
      findings: [
        `Estimasi volume limpa ${spleenVol} cm³ (normal 110–220 cm³).`,
        `Estimasi cadangan trombosit sirkulasi ${plateletReserve} ×10³/µL.`,
        'Arsitektur vaskular lienalis tampak homogen tanpa tanda kongesti.',
      ],
      recommendation:
        limpaStatus === 'normal'
          ? 'Pertahankan imunitas dengan pola istirahat cukup dan gizi seimbang.'
          : 'Lakukan pemeriksaan darah lengkap rutin untuk mengevaluasi status hematologi menyeluruh.',
      waveType: 'spleen',
      parameters: [
        { label: 'Volume Limpa', value: spleenVol, unit: 'cm³', min: 100, max: 280, normalMin: 110, normalMax: 220, status: spleenVol > 235 ? 'kritis' : spleenVol > 220 ? 'waspada' : 'normal', referenceText: '110–220' },
        { label: 'Cadangan Trombosit', value: plateletReserve, unit: 'K/µL', min: 120, max: 400, normalMin: 150, normalMax: 400, status: 'normal', referenceText: '150–400' },
      ],
    },
    {
      id: 'empedu',
      order: 10,
      name: 'Kandung Empedu',
      system: 'Sistem Bilier',
      modality: 'MRCP Pohon Bilier 3D',
      imageUrl: CLINICAL_IMAGES.gallbladder,
      imageFocusOrigin: '50% 50%',
      imageScale: 1.05,
      markerX: 48.8,
      markerY: 34.0,
      calloutSide: 'left',
      status: empeduStatus,
      statusLabel: getStatusLabel(empeduStatus),
      indexPercent: makeIndex(empeduStatus, 93, 12, 24),
      summary:
        empeduStatus === 'normal'
          ? 'Ketebalan dinding dan kontraktilitas pengosongan empedu baik dengan saturasi kolesterol rendah.'
          : 'Tingginya kolesterol dan trigliserida meningkatkan kejenuhan empedu serta risiko endapan batu.',
      findings: [
        `Estimasi ketebalan dinding ${gbWallMm.toFixed(1)} mm (normal < 3.0 mm).`,
        `Fraksi ejeksi empedu ${gbEjection}% (target ≥ 50%).`,
        cholElevated
          ? 'Profil lipid meningkat berkorelasi dengan indeks litogenik empedu lebih tinggi.'
          : 'Aliran bilier tampak lancar tanpa indikasi stasis.',
      ],
      recommendation:
        empeduStatus === 'normal'
          ? 'Pertahankan pola makan seimbang dengan porsi lemak sehat terkendali.'
          : 'Batasi makanan bersantan/gorengan berat dan pertimbangkan USG abdomen bila muncul nyeri perut kanan atas.',
      waveType: 'biliary',
      parameters: [
        { label: 'Ketebalan Dinding', value: gbWallMm, unit: 'mm', min: 1.0, max: 4.5, normalMin: 1.2, normalMax: 2.9, status: gbWallMm >= 3.2 ? 'kritis' : gbWallMm >= 3.0 ? 'waspada' : 'normal', referenceText: '< 3.0 mm' },
        { label: 'Fraksi Ejeksi', value: gbEjection, unit: '%', min: 30, max: 90, normalMin: 50, normalMax: 85, status: gbEjection < 45 ? 'kritis' : gbEjection < 50 ? 'waspada' : 'normal', referenceText: '≥ 50%' },
      ],
    },
  ];

  return organs;
}

export function createSeedHistory(): ExamRecord[] {
  const baselineBio = CLINICAL_PRESETS[0].biometrics;
  const olderBio: Biometrics = {
    systolic: 126,
    diastolic: 82,
    heartRate: 78,
    respirationRate: 16,
    spo2: 97,
    perfusionIndex: 4.1,
    glucose: 102,
    glucoseMode: 'puasa',
    totalCholesterol: 208,
    ldl: 132,
    hdl: 49,
    triglycerides: 158,
    uricAcid: 6.4,
  };

  const buildSummary = (bio: Biometrics) => {
    const evals = evaluateOrgans(bio, DEFAULT_PATIENT);
    const map = {} as Record<OrganId, ClinicalStatus>;
    evals.forEach((o) => {
      map[o.id] = o.status;
    });
    return {
      summaryStatus: worstStatus(evals.map((o) => o.status)),
      organSummary: map,
    };
  };

  const s1 = buildSummary(olderBio);
  const s2 = buildSummary(baselineBio);

  return [
    {
      id: 'ex-2026-11-12',
      timestamp: '2026-11-12T08:45:00+07:00',
      patient: DEFAULT_PATIENT,
      biometrics: olderBio,
      summaryStatus: s1.summaryStatus,
      organSummary: s1.organSummary,
      notes: 'Kontrol sebelum program diet rendah garam & olahraga rutin.',
    },
    {
      id: 'ex-2026-12-21',
      timestamp: '2026-12-21T08:00:00+07:00',
      patient: DEFAULT_PATIENT,
      biometrics: baselineBio,
      summaryStatus: s2.summaryStatus,
      organSummary: s2.organSummary,
      notes: 'Hasil evaluasi membaik; seluruh 10 organ vital dalam rentang normal.',
    },
  ];
}

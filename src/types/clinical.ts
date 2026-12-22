export type ClinicalStatus = 'normal' | 'waspada' | 'kritis';

export type BiologicalSex = 'L' | 'P';

export type GlucoseMode = 'puasa' | 'sewaktu';

export type OrganId =
  | 'otak'
  | 'jantung'
  | 'paru'
  | 'hati'
  | 'ginjal'
  | 'lambung'
  | 'pankreas'
  | 'usus'
  | 'limpa'
  | 'empedu';

export interface PatientProfile {
  name: string;
  age: number;
  sex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  medicalRecordNo: string;
  notes: string;
}

export interface Biometrics {
  systolic: number;       // mmHg
  diastolic: number;      // mmHg
  heartRate: number;      // BPM
  respirationRate: number;// RPM (breaths per min)
  spo2: number;           // %
  perfusionIndex: number; // %
  glucose: number;        // mg/dL
  glucoseMode: GlucoseMode;
  totalCholesterol: number;// mg/dL
  ldl: number;            // mg/dL
  hdl: number;            // mg/dL
  triglycerides: number;  // mg/dL
  uricAcid: number;       // mg/dL
}

export interface MetricRangeBar {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  normalMin: number;
  normalMax: number;
  status: ClinicalStatus;
  referenceText: string;
}

export interface BiometricEvaluation {
  id: 'tensi' | 'gula' | 'kolesterol' | 'asam_urat' | 'spo2';
  title: string;
  primaryValue: string;
  unit: string;
  secondaryLine: string;
  status: ClinicalStatus;
  statusLabel: string;
  interpretation: string;
  recommendation: string;
  normalRangeLabel: string;
  bars: MetricRangeBar[];
}

export interface OrganEvaluation {
  id: OrganId;
  order: number;
  name: string;
  system: string;
  modality: string;
  imageUrl: string;
  imageFocusOrigin: string;
  imageScale: number;
  markerX: number; // % on full-body AP cyan X-Ray image
  markerY: number; // % on full-body AP cyan X-Ray image
  secondaryMarker?: { x: number; y: number };
  calloutSide: 'left' | 'right';
  status: ClinicalStatus;
  statusLabel: string;
  indexPercent: number; // functional integrity indicator
  summary: string;
  findings: string[];
  recommendation: string;
  parameters: MetricRangeBar[];
  waveType: 'eeg' | 'ecg' | 'spirometry' | 'doppler' | 'renal' | 'gastric' | 'insulin' | 'peristalsis' | 'spleen' | 'biliary';
}

export interface ExamRecord {
  id: string;
  timestamp: string;
  patient: PatientProfile;
  biometrics: Biometrics;
  summaryStatus: ClinicalStatus;
  organSummary: Record<OrganId, ClinicalStatus>;
  notes: string;
}

export interface ClinicalPreset {
  id: 'normal' | 'metabolik' | 'observasi';
  label: string;
  description: string;
  biometrics: Biometrics;
}

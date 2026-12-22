/**
 * Web Bluetooth ESC/POS Driver for 58 mm Thermal Receipt Printers
 * Supports standard BLE thermal printers (Xprinter, Eppos, Panda, RPP02N, MPT-II,
 * PT-210, Goojprt, Zywell, etc.) with 32-column Font A receipt formatting.
 */

import type { BiometricEvaluation, Biometrics, OrganEvaluation, PatientProfile } from '../types/clinical';
import { computeBMI } from '../data/clinicalData';

export interface HealthSummaryItem {
  label: string;
  shortLabel: string;
  percent: number;
  statusTag: 'BAIK' | 'SED' | 'PRH';
  statusLabel: string;
}

export function computeHealthSummaryIndices(
  organs: OrganEvaluation[],
  biometrics: Biometrics,
  patient: PatientProfile
): HealthSummaryItem[] {
  const getIdx = (id: string) => organs.find((o) => o.id === id)?.indexPercent ?? 85;
  const toStatus = (pct: number): Pick<HealthSummaryItem, 'statusTag' | 'statusLabel'> => {
    if (pct >= 85) return { statusTag: 'BAIK', statusLabel: 'Baik' };
    if (pct >= 72) return { statusTag: 'SED', statusLabel: 'Sedang' };
    return { statusTag: 'PRH', statusLabel: 'Perhatian' };
  };

  // 1. Pencernaan & metabolisme
  const pencernaanPct = Math.round(
    (getIdx('lambung') + getIdx('usus') + getIdx('hati') + getIdx('pankreas') + getIdx('empedu')) / 5
  );

  // 2. Sendi & tulang (dipengaruhi asam urat, ginjal, dan beban IMT)
  const uaMax = patient.sex === 'L' ? 7.0 : 6.0;
  const uaPenalty =
    biometrics.uricAcid > uaMax + 1.2
      ? 24
      : biometrics.uricAcid > uaMax
      ? 12
      : 0;
  const bmi = computeBMI(patient.heightCm, patient.weightKg).value;
  const bmiPenalty = bmi >= 30 ? 8 : bmi >= 25 ? 4 : 0;
  const sendiRaw = Math.round(getIdx('ginjal') * 0.55 + 95 * 0.45 - uaPenalty - bmiPenalty);
  const sendiPct = Math.max(45, Math.min(98, sendiRaw));

  // 3. Peredaran darah
  const peredaranPct = Math.round(
    (getIdx('jantung') + getIdx('paru') + getIdx('otak') + getIdx('limpa')) / 4
  );

  return [
    {
      label: 'Pencernaan & metabolisme',
      shortLabel: 'Pencernaan & metab.',
      percent: pencernaanPct,
      ...toStatus(pencernaanPct),
    },
    {
      label: 'Sendi & tulang',
      shortLabel: 'Sendi & tulang',
      percent: sendiPct,
      ...toStatus(sendiPct),
    },
    {
      label: 'Peredaran darah',
      shortLabel: 'Peredaran darah',
      percent: peredaranPct,
      ...toStatus(peredaranPct),
    },
  ];
}

const LINE_WIDTH = 32; // Standard 58 mm thermal roll (Font A, 32 chars/line)

// Common BLE GATT thermal printer service UUIDs
const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb', // Standard BLE printer service
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC transparent UART
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Star / POS BLE thermal
  '0000ff00-0000-1000-8000-00805f9b34fb', // Generic thermal printer (Eppos/Panda)
  '0000fff0-0000-1000-8000-00805f9b34fb', // Generic BLE UART
  '0000fee7-0000-1000-8000-00805f9b34fb', // Tencent/Chinese BLE printer
  '0000ae30-0000-1000-8000-00805f9b34fb', // Portable BLE thermal printer
];

const PREFERRED_WRITE_CHAR_UUIDS = [
  '00002af1-0000-1000-8000-00805f9b34fb',
  '49535343-8841-43f4-a8d4-ecbe34729bb3',
  'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f',
  '0000ff02-0000-1000-8000-00805f9b34fb',
  '0000fff2-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
];

// Minimal local Web Bluetooth typings so TypeScript compiles cleanly without extra @types packages
interface BtCharacteristicProperties {
  write: boolean;
  writeWithoutResponse: boolean;
}
interface BtGattCharacteristic {
  uuid: string;
  properties: BtCharacteristicProperties;
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
}
interface BtGattService {
  uuid: string;
  getCharacteristics(): Promise<BtGattCharacteristic[]>;
}
interface BtGattServer {
  connected: boolean;
  connect(): Promise<BtGattServer>;
  getPrimaryServices(): Promise<BtGattService[]>;
}
interface BtDevice extends EventTarget {
  name?: string;
  gatt?: BtGattServer;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}
interface BtApi {
  requestDevice(options: {
    acceptAllDevices?: boolean;
    optionalServices?: string[];
  }): Promise<BtDevice>;
}

function getBluetoothApi(): BtApi | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { bluetooth?: BtApi };
  return nav.bluetooth ?? null;
}

export function isWebBluetoothSupported(): boolean {
  return getBluetoothApi() !== null;
}

let cachedDevice: BtDevice | null = null;
let cachedChar: BtGattCharacteristic | null = null;

function sanitizeAscii(text: string): string {
  return text
    .replace(/₂/g, '2')
    .replace(/₁/g, '1')
    .replace(/₃/g, '3')
    .replace(/²/g, '2')
    .replace(/µ/g, 'u')
    .replace(/–|—/g, '-')
    .replace(/·/g, ' ')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[^\x20-\x7E]/g, '');
}

function padTwoCol(left: string, right: string, width = LINE_WIDTH): string {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  const maxLeft = Math.max(1, width - r.length - 1);
  const trimmedLeft = l.length > maxLeft ? l.slice(0, maxLeft) : l;
  const spaces = Math.max(1, width - trimmedLeft.length - r.length);
  return trimmedLeft + ' '.repeat(spaces) + r;
}

function wrapText(text: string, width = LINE_WIDTH): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.slice(0, width);
      if (word.length > width) {
        lines.push(current);
        current = word.slice(width, width * 2);
      }
    } else if (current.length + 1 + word.length <= width) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word.slice(0, width);
    }
  }
  if (current) lines.push(current);
  return lines;
}

function encodeAscii(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    out.push(code >= 0x20 && code <= 0x7e ? code : code === 0x0a ? 0x0a : 0x20);
  }
  return out;
}

function buildEscPosReceipt(params: {
  patient: PatientProfile;
  biometrics: Biometrics;
  bioEvals: BiometricEvaluation[];
  organs: OrganEvaluation[];
}): Uint8Array {
  const { patient, biometrics, bioEvals, organs } = params;
  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  const sep = '-'.repeat(LINE_WIDTH) + '\n';
  const buf: number[] = [];

  const pushCmd = (...bytes: number[]) => buf.push(...bytes);
  const pushLine = (text = '') => buf.push(...encodeAscii(sanitizeAscii(text) + '\n'));

  // Initialize printer
  pushCmd(0x1b, 0x40); // ESC @

  // Header centered
  pushCmd(0x1b, 0x61, 0x01); // ESC a 1 (center)
  pushCmd(0x1b, 0x45, 0x01); // Bold ON
  pushCmd(0x1d, 0x21, 0x01); // Double height
  pushLine('QUANTUM ANALYZER');
  pushCmd(0x1d, 0x21, 0x00); // Normal height
  pushCmd(0x1b, 0x45, 0x00); // Bold OFF
  pushLine('PT. Victoria Duta Expansi');
  pushLine(dateStr);
  pushCmd(0x1b, 0x61, 0x00); // Left align
  pushLine(sep.trimEnd());

  // Patient info
  pushLine(`Pasien : ${patient.name}`);
  pushLine(`Usia/JK: ${patient.age} th / ${patient.sex === 'L' ? 'L' : 'P'}`);
  pushLine(`TB/BB  : ${patient.heightCm}cm / ${patient.weightKg}kg (${bmi.value.toFixed(1)})`);
  pushLine(`Nadi/RR: ${Math.round(biometrics.heartRate)}bpm / ${Math.round(biometrics.respirationRate)}rpm`);
  pushLine(sep.trimEnd());

  // Biometrik utama
  pushCmd(0x1b, 0x45, 0x01);
  pushLine('BIOMETRIK UTAMA');
  pushCmd(0x1b, 0x45, 0x00);
  for (const b of bioEvals) {
    pushLine(padTwoCol(b.title, `${b.primaryValue} ${b.unit}`));
  }
  pushLine(sep.trimEnd());

  // Ringkasan Index Kesehatan
  const healthSummaries = computeHealthSummaryIndices(organs, biometrics, patient);
  pushCmd(0x1b, 0x45, 0x01);
  pushLine('RINGKASAN INDEX KESEHATAN');
  pushCmd(0x1b, 0x45, 0x00);
  for (const item of healthSummaries) {
    pushLine(padTwoCol(item.shortLabel, `${item.percent}% ${item.statusTag}`));
  }
  pushLine(sep.trimEnd());

  // Optional complaint
  if (patient.notes?.trim()) {
    pushCmd(0x1b, 0x45, 0x01);
    pushLine('Keluhan:');
    pushCmd(0x1b, 0x45, 0x00);
    for (const ln of wrapText(patient.notes)) {
      pushLine(ln);
    }
    pushLine(sep.trimEnd());
  }

  // Footer centered
  pushCmd(0x1b, 0x61, 0x01);
  pushLine('Hasil bersifat preventif,');
  pushLine('bukan pengganti diagnosis.');
  pushCmd(0x0a);
  pushCmd(0x1b, 0x45, 0x01);
  pushLine('-- Terima Kasih --');
  pushCmd(0x1b, 0x45, 0x00);
  pushCmd(0x1b, 0x61, 0x00);

  // Feed paper & safe partial cut command (ignored by tear-bar printers)
  pushCmd(0x0a, 0x0a, 0x0a, 0x0a);
  pushCmd(0x1d, 0x56, 0x42, 0x00);

  return new Uint8Array(buf);
}

async function ensureConnectedCharacteristic(): Promise<{
  deviceName: string;
  characteristic: BtGattCharacteristic;
}> {
  if (cachedDevice?.gatt?.connected && cachedChar) {
    return {
      deviceName: cachedDevice.name || 'Printer Bluetooth 58mm',
      characteristic: cachedChar,
    };
  }

  const bt = getBluetoothApi();
  if (!bt) {
    throw new Error('Browser tidak mendukung Web Bluetooth. Gunakan Chrome/Edge.');
  }

  let device = cachedDevice;
  if (!device) {
    device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: PRINTER_SERVICE_UUIDS,
    });
    device.addEventListener('gattserverdisconnected', () => {
      cachedChar = null;
    });
    cachedDevice = device;
  }

  if (!device.gatt) {
    cachedDevice = null;
    throw new Error('Perangkat Bluetooth tidak mendukung GATT.');
  }

  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let foundPreferred: BtGattCharacteristic | null = null;
  let foundFallback: BtGattCharacteristic | null = null;

  for (const service of services) {
    let chars: BtGattCharacteristic[] = [];
    try {
      chars = await service.getCharacteristics();
    } catch {
      continue;
    }
    for (const ch of chars) {
      const canWrite = ch.properties.writeWithoutResponse || ch.properties.write;
      if (!canWrite) continue;
      if (PREFERRED_WRITE_CHAR_UUIDS.includes(ch.uuid.toLowerCase())) {
        foundPreferred = ch;
        break;
      }
      if (!foundFallback) {
        foundFallback = ch;
      }
    }
    if (foundPreferred) break;
  }

  const characteristic = foundPreferred ?? foundFallback;
  if (!characteristic) {
    cachedDevice = null;
    cachedChar = null;
    throw new Error('Karakteristik tulis ESC/POS tidak ditemukan pada printer Bluetooth.');
  }

  cachedChar = characteristic;
  return {
    deviceName: device.name || 'Printer Bluetooth 58mm',
    characteristic,
  };
}

async function writeChunked(
  characteristic: BtGattCharacteristic,
  data: Uint8Array,
  chunkSize = 20
): Promise<void> {
  for (let offset = 0; offset < data.length; offset += chunkSize) {
    const chunk = new Uint8Array(data.subarray(offset, offset + chunkSize));
    if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
      await characteristic.writeValueWithoutResponse(chunk);
    } else {
      await characteristic.writeValue(chunk);
    }
    // Small pacing delay prevents buffer overflow on low-cost 58mm thermal printers
    await new Promise((resolve) => window.setTimeout(resolve, 14));
  }
}

export async function printReceipt58mmBluetooth(params: {
  patient: PatientProfile;
  biometrics: Biometrics;
  bioEvals: BiometricEvaluation[];
  organs: OrganEvaluation[];
}): Promise<{ deviceName: string }> {
  const { deviceName, characteristic } = await ensureConnectedCharacteristic();
  const receiptBytes = buildEscPosReceipt(params);
  await writeChunked(characteristic, receiptBytes, 20);
  return { deviceName };
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Renders the exact 58 mm receipt (32 columns, matching Bluetooth ESC/POS output)
 * into a crisp PNG data URL so users can preview or download/share it as a PNG.
 */
export async function renderReceiptPngDataUrl(params: {
  patient: PatientProfile;
  biometrics: Biometrics;
  bioEvals: BiometricEvaluation[];
  organs: OrganEvaluation[];
}): Promise<string> {
  const { patient, biometrics, bioEvals, organs } = params;
  const bmi = computeBMI(patient.heightCm, patient.weightKg);
  const healthSummaries = computeHealthSummaryIndices(organs, biometrics, patient);
  const dateStr = new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  const scale = 2; // 2x crisp retina PNG
  const logicalW = 320; // 58 mm visual proportion
  const padX = 18;
  const lineH = 18;
  const sep = '-'.repeat(LINE_WIDTH);

  type DrawRow = {
    text: string;
    bold?: boolean;
    align?: 'left' | 'center';
    size?: number;
    gapAfter?: number;
  };

  const rows: DrawRow[] = [
    { text: 'QUANTUM ANALYZER', bold: true, align: 'center', size: 17, gapAfter: 2 },
    { text: 'PT. Victoria Duta Expansi', align: 'center', size: 11.5 },
    { text: dateStr, align: 'center', size: 10.5, gapAfter: 4 },
    { text: sep, align: 'center', size: 12, gapAfter: 4 },
    { text: `Pasien : ${sanitizeAscii(patient.name)}`, size: 11.5 },
    { text: `Usia/JK: ${patient.age} th / ${patient.sex === 'L' ? 'L' : 'P'}`, size: 11.5 },
    { text: `TB/BB  : ${patient.heightCm}cm / ${patient.weightKg}kg (${bmi.value.toFixed(1)})`, size: 11.5 },
    { text: `Nadi/RR: ${Math.round(biometrics.heartRate)}bpm / ${Math.round(biometrics.respirationRate)}rpm`, size: 11.5, gapAfter: 4 },
    { text: sep, align: 'center', size: 12, gapAfter: 4 },
    { text: 'BIOMETRIK UTAMA', bold: true, size: 11.5, gapAfter: 2 },
    ...bioEvals.map((b) => ({
      text: padTwoCol(b.title, `${b.primaryValue} ${b.unit}`),
      size: 11.5,
    })),
    { text: sep, align: 'center', size: 12, gapAfter: 4 },
    { text: 'RINGKASAN INDEX KESEHATAN', bold: true, size: 11.5, gapAfter: 2 },
    ...healthSummaries.map((item) => ({
      text: padTwoCol(item.shortLabel, `${item.percent}% ${item.statusTag}`),
      bold: true,
      size: 11.5,
    })),
    { text: sep, align: 'center', size: 12, gapAfter: 4 },
  ];

  if (patient.notes?.trim()) {
    rows.push({ text: 'Keluhan:', bold: true, size: 11 });
    for (const ln of wrapText(patient.notes)) {
      rows.push({ text: ln, size: 11 });
    }
    rows.push({ text: sep, align: 'center', size: 12, gapAfter: 4 });
  }

  rows.push(
    { text: 'Hasil bersifat preventif,', align: 'center', size: 10.5 },
    { text: 'bukan pengganti diagnosis.', align: 'center', size: 10.5, gapAfter: 6 },
    { text: '-- Terima Kasih --', bold: true, align: 'center', size: 11.5 }
  );

  const logo = await loadImageSafe('/assets/aistudio/file_0000000098488211a27a828fe0b367ba_2cc3bda8.png');
  const logoSize = logo ? 56 : 0;
  const topPad = 24;
  const bottomPad = 28;
  const totalTextH = rows.reduce((sum, r) => sum + lineH + (r.gapAfter ?? 0), 0);
  const logicalH = topPad + logoSize + (logo ? 10 : 0) + totalTextH + bottomPad;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * scale;
  canvas.height = logicalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia.');

  ctx.scale(scale, scale);

  // Subtle warm-white thermal paper background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, logicalW, logicalH);

  // Subtle top/bottom serrated tear accents
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 0.5, logicalW - 1, logicalH - 1);

  let y = topPad;

  if (logo) {
    ctx.drawImage(logo, (logicalW - logoSize) / 2, y, logoSize, logoSize);
    y += logoSize + 10;
  }

  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'top';

  for (const row of rows) {
    const fSize = row.size ?? 11.5;
    ctx.font = `${row.bold ? '700' : '400'} ${fSize}px "IBM Plex Mono", ui-monospace, Menlo, Consolas, monospace`;
    if (row.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(row.text, logicalW / 2, y);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(row.text, padX, y);
    }
    y += lineH + (row.gapAfter ?? 0);
  }

  return canvas.toDataURL('image/png');
}

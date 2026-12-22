/**
 * WebHID Driver for QRMA 999 (Quantum Resonance Magnetic Analyzer)
 * Reverse-engineered directly from USBPcap capture (NEW_PCA_1__2e2bc0ee.txt):
 *
 * Device Descriptor:
 *   - VID: 0x5608  (descriptor bytes 08 56 LE)
 *   - PID: 0x0808  (descriptor bytes 08 08 LE)
 *   - Class: 0x03  (HID), Interface 0
 *   - EP 0x81 IN   (Interrupt, 8 bytes, bInterval 1ms)
 *   - EP 0x02 OUT  (Interrupt, 64 bytes max, bInterval 1ms)
 *
 * IN Report (Device -> Host, 8 bytes, ~50 Hz / 20ms):
 *   - byte[0]:   0x08 (header / report ID)
 *   - byte[1]:   hand-sensor bio-impedance value (0x00..0xFF)
 *                • Unheld / baseline:  0x9A..0x9E (154..158)
 *                • Contact drop:       0x8F -> 0x48 (143 -> 72) within ~150ms
 *                • Steady grip:        0x0B..0x24 (11..36)
 *                • Release rise:       rises back above 0x70 -> 0x9A..0x9B
 *   - bytes[2..7]: constant 01 02 03 04 05 06
 *
 * OUT Report (Host -> Device, 8 bytes, ~20–60ms):
 *   - byte[0]:   0x01 (command / report ID)
 *   - byte[1]:   LED bargraph step: 0x00 (idle) or 0x80, 0xC0, 0xE0, 0xF0, 0xF8, 0xFC
 *   - byte[2]:   0x03 (mode constant)
 *   - byte[3]:   ones digit (0..9) of 00..60 scan progress counter
 *   - byte[4]:   tens digit (0..6) of 00..60 scan progress counter
 *   - byte[5]:   0x00 (idle / strobe off) or 0x80 (active / strobe on)
 *   - bytes[6..7]: 0x00 0x00
 */

export const QRMA_USB_VENDOR_ID = 0x5608;
export const QRMA_USB_PRODUCT_ID = 0x0808;

/** Hysteresis thresholds calibrated directly from the captured packets */
export const QRMA_SENSOR_BASELINE = 156; // ~0x9C
export const QRMA_GRIP_ON_THRESHOLD = 0x8f; // 143 — matches packet #1535 transition
export const QRMA_GRIP_OFF_THRESHOLD = 0x70; // 112 — release hysteresis
export const QRMA_GRIP_ON_SAMPLES = 3; // ~60ms continuous drop
export const QRMA_GRIP_OFF_SAMPLES = 10; // ~200ms continuous release

const LED_BAR_SEQUENCE = [0x80, 0xc0, 0xe0, 0xf0, 0xf8, 0xfc] as const;

// Minimal local WebHID typings so TypeScript compiles cleanly without extra @types packages
interface HidReportItem {
  reportId?: number;
}
interface HidCollectionInfo {
  outputReports?: HidReportItem[];
  inputReports?: HidReportItem[];
}
export interface QrmaHidDevice {
  vendorId: number;
  productId: number;
  productName?: string;
  opened: boolean;
  collections?: HidCollectionInfo[];
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: BufferSource): Promise<void>;
  addEventListener(type: 'inputreport', listener: (ev: QrmaHidInputReportEvent) => void): void;
  removeEventListener(type: 'inputreport', listener: (ev: QrmaHidInputReportEvent) => void): void;
}
interface QrmaHidInputReportEvent extends Event {
  reportId: number;
  data: DataView;
}
interface QrmaHidConnectionEvent extends Event {
  device: QrmaHidDevice;
}
interface QrmaHidApi {
  getDevices(): Promise<QrmaHidDevice[]>;
  requestDevice(options: { filters: Array<{ vendorId?: number; productId?: number }> }): Promise<QrmaHidDevice[]>;
  addEventListener(type: 'connect' | 'disconnect', listener: (ev: QrmaHidConnectionEvent) => void): void;
  removeEventListener(type: 'connect' | 'disconnect', listener: (ev: QrmaHidConnectionEvent) => void): void;
}

function getHidApi(): QrmaHidApi | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as unknown as { hid?: QrmaHidApi };
  return nav.hid ?? null;
}

export type QrmaConnectionStatus =
  | 'unsupported'
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export interface QrmaTelemetry {
  status: QrmaConnectionStatus;
  deviceName: string | null;
  vendorId: number | null;
  productId: number | null;
  /** Latest raw sensor byte (0..255). ~156 = open, ~11..36 = gripped */
  sensorValue: number;
  /** Normalized grip contact strength 0..100% */
  gripStrengthPct: number;
  /** True when the hand sensor is firmly held (hysteresis filtered) */
  isHoldingSensor: boolean;
  /** True when incoming packets match the captured QRMA signature `01 02 03 04 05 06` */
  signatureValid: boolean;
  /** Last error message (plain Indonesian) */
  errorMessage: string | null;
}

export type QrmaTelemetryListener = (telemetry: QrmaTelemetry) => void;

export function isWebHidSupported(): boolean {
  return getHidApi() !== null;
}

function computeGripStrength(val: number): number {
  // Open baseline ~156 -> 0%, steady grip ~16..30 -> 100%
  if (val >= 150) return 0;
  if (val <= 24) return 100;
  return Math.round(((150 - val) / (150 - 24)) * 100);
}

class QrmaUsbController {
  private device: QrmaHidDevice | null = null;
  private outReportId = 0;
  private listeners = new Set<QrmaTelemetryListener>();
  private initialized = false;
  private holdCounter = 0;
  private releaseCounter = 0;
  private strobeBit = false;
  private lastSendAt = 0;
  private writeQueue: Promise<void> = Promise.resolve();

  private telemetry: QrmaTelemetry = {
    status: isWebHidSupported() ? 'disconnected' : 'unsupported',
    deviceName: null,
    vendorId: null,
    productId: null,
    sensorValue: QRMA_SENSOR_BASELINE,
    gripStrengthPct: 0,
    isHoldingSensor: false,
    signatureValid: false,
    errorMessage: null,
  };

  private readonly handleInputReport = (ev: QrmaHidInputReportEvent) => {
    const view = ev.data;
    if (view.byteLength < 7) return;

    // Handle both WebHID layouts:
    //  A) reportId === 0, data = [0x08, sensor, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06] (8 bytes)
    //  B) reportId === 0x08, data = [sensor, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06] (7 bytes)
    let sensorByte: number;
    let tailOffset: number;

    if (ev.reportId === 0x08 && view.byteLength === 7) {
      sensorByte = view.getUint8(0);
      tailOffset = 1;
    } else if (view.byteLength >= 8) {
      sensorByte = view.getUint8(1);
      tailOffset = 2;
    } else {
      sensorByte = view.getUint8(0);
      tailOffset = 1;
    }

    const sigOk =
      view.byteLength >= tailOffset + 6 &&
      view.getUint8(tailOffset) === 0x01 &&
      view.getUint8(tailOffset + 1) === 0x02 &&
      view.getUint8(tailOffset + 2) === 0x03 &&
      view.getUint8(tailOffset + 3) === 0x04 &&
      view.getUint8(tailOffset + 4) === 0x05 &&
      view.getUint8(tailOffset + 5) === 0x06;

    // Hysteresis grip detection calibrated from NEW_PCA_1__2e2bc0ee.txt
    let holding = this.telemetry.isHoldingSensor;
    if (!holding) {
      if (sensorByte <= QRMA_GRIP_ON_THRESHOLD) {
        this.holdCounter += 1;
        this.releaseCounter = 0;
        if (this.holdCounter >= QRMA_GRIP_ON_SAMPLES) {
          holding = true;
        }
      } else {
        this.holdCounter = 0;
      }
    } else {
      if (sensorByte >= QRMA_GRIP_OFF_THRESHOLD) {
        this.releaseCounter += 1;
        this.holdCounter = 0;
        if (this.releaseCounter >= QRMA_GRIP_OFF_SAMPLES) {
          holding = false;
        }
      } else {
        this.releaseCounter = 0;
      }
    }

    const changed =
      this.telemetry.sensorValue !== sensorByte ||
      this.telemetry.isHoldingSensor !== holding ||
      this.telemetry.signatureValid !== sigOk;

    if (changed) {
      this.telemetry = {
        ...this.telemetry,
        sensorValue: sensorByte,
        gripStrengthPct: computeGripStrength(sensorByte),
        isHoldingSensor: holding,
        signatureValid: sigOk,
      };
      this.emit();
    }
  };

  private readonly handleHidConnect = (ev: QrmaHidConnectionEvent) => {
    const dev = ev.device;
    if (this.device) return;
    if (
      dev.vendorId === QRMA_USB_VENDOR_ID &&
      dev.productId === QRMA_USB_PRODUCT_ID
    ) {
      void this.openDevice(dev);
    }
  };

  private readonly handleHidDisconnect = (ev: QrmaHidConnectionEvent) => {
    if (this.device && ev.device === this.device) {
      this.cleanupDevice();
      this.telemetry = {
        ...this.telemetry,
        status: 'disconnected',
        deviceName: null,
        vendorId: null,
        productId: null,
        sensorValue: QRMA_SENSOR_BASELINE,
        gripStrengthPct: 0,
        isHoldingSensor: false,
        signatureValid: false,
        errorMessage: 'Kabel USB QRMA 999 terlepas.',
      };
      this.emit();
    }
  };

  public getTelemetry(): QrmaTelemetry {
    return this.telemetry;
  }

  public subscribe(listener: QrmaTelemetryListener): () => void {
    this.listeners.add(listener);
    listener(this.telemetry);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.telemetry);
    }
  }

  /**
   * Initializes auto-connect listeners and automatically opens any previously
   * authorized QRMA 999 USB device as soon as the app loads or cable is plugged in.
   */
  public async initAutoConnect(): Promise<void> {
    const hid = getHidApi();
    if (!hid) {
      this.telemetry = {
        ...this.telemetry,
        status: 'unsupported',
        errorMessage: 'Browser tidak mendukung WebHID. Gunakan Chrome atau Edge versi terbaru.',
      };
      this.emit();
      return;
    }

    if (!this.initialized) {
      this.initialized = true;
      hid.addEventListener('connect', this.handleHidConnect);
      hid.addEventListener('disconnect', this.handleHidDisconnect);
    }

    if (this.device?.opened) return;

    try {
      const devices = await hid.getDevices();
      const matched =
        devices.find(
          (d) => d.vendorId === QRMA_USB_VENDOR_ID && d.productId === QRMA_USB_PRODUCT_ID
        ) ?? devices[0];

      if (matched) {
        await this.openDevice(matched);
      }
    } catch {
      /* ignore silent auto-connect lookup errors */
    }
  }

  /**
   * Prompts the browser USB/HID chooser filtered to QRMA 999 (VID 0x5608, PID 0x0808).
   * If `allowAny` is true, opens an unfiltered picker for compatible clone hardware.
   */
  public async requestAndConnect(allowAny = false): Promise<boolean> {
    const hid = getHidApi();
    if (!hid) {
      this.telemetry = {
        ...this.telemetry,
        status: 'unsupported',
        errorMessage: 'Browser tidak mendukung WebHID. Gunakan Chrome atau Edge di desktop/Android.',
      };
      this.emit();
      return false;
    }

    try {
      this.telemetry = { ...this.telemetry, status: 'connecting', errorMessage: null };
      this.emit();

      const devices = await hid.requestDevice({
        filters: allowAny
          ? []
          : [{ vendorId: QRMA_USB_VENDOR_ID, productId: QRMA_USB_PRODUCT_ID }],
      });

      if (!devices || devices.length === 0) {
        this.telemetry = {
          ...this.telemetry,
          status: this.device?.opened ? 'connected' : 'disconnected',
          errorMessage: null,
        };
        this.emit();
        return false;
      }

      return await this.openDevice(devices[0]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal menghubungkan perangkat USB QRMA 999.';
      this.telemetry = {
        ...this.telemetry,
        status: 'error',
        errorMessage: msg,
      };
      this.emit();
      return false;
    }
  }

  private async openDevice(device: QrmaHidDevice): Promise<boolean> {
    try {
      if (this.device && this.device !== device) {
        await this.disconnect();
      }

      this.telemetry = { ...this.telemetry, status: 'connecting', errorMessage: null };
      this.emit();

      if (!device.opened) {
        await device.open();
      }

      // Inspect output report ID dynamically so both Report-ID-0 and Report-ID-1 firmwares work
      const outputReports = device.collections?.[0]?.outputReports ?? [];
      this.outReportId = outputReports.length > 0 ? (outputReports[0].reportId ?? 0) : 0;

      device.addEventListener('inputreport', this.handleInputReport);
      this.device = device;
      this.holdCounter = 0;
      this.releaseCounter = 0;

      this.telemetry = {
        status: 'connected',
        deviceName: device.productName || 'QRMA 999 Quantum Analyzer',
        vendorId: device.vendorId,
        productId: device.productId,
        sensorValue: QRMA_SENSOR_BASELINE,
        gripStrengthPct: 0,
        isHoldingSensor: false,
        signatureValid: false,
        errorMessage: null,
      };
      this.emit();

      // Send initial idle frame exactly like packet #27: 01 00 03 00 00 00 00 00
      void this.sendIdleFrame();
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Tidak dapat membuka antarmuka HID QRMA 999. Pastikan tidak sedang dipakai aplikasi lain.';
      this.telemetry = {
        ...this.telemetry,
        status: 'error',
        errorMessage: msg,
      };
      this.emit();
      return false;
    }
  }

  private cleanupDevice(): void {
    if (this.device) {
      try {
        this.device.removeEventListener('inputreport', this.handleInputReport);
      } catch {
        /* ignore */
      }
      this.device = null;
    }
    this.holdCounter = 0;
    this.releaseCounter = 0;
  }

  public async disconnect(): Promise<void> {
    const dev = this.device;
    if (dev?.opened) {
      try {
        await this.sendIdleFrame();
      } catch {
        /* ignore */
      }
      this.cleanupDevice();
      try {
        await dev.close();
      } catch {
        /* ignore */
      }
    } else {
      this.cleanupDevice();
    }

    this.telemetry = {
      ...this.telemetry,
      status: isWebHidSupported() ? 'disconnected' : 'unsupported',
      deviceName: null,
      vendorId: null,
      productId: null,
      sensorValue: QRMA_SENSOR_BASELINE,
      gripStrengthPct: 0,
      isHoldingSensor: false,
      signatureValid: false,
      errorMessage: null,
    };
    this.emit();
  }

  private sendRawFrame(bytes8: Uint8Array): Promise<void> {
    const dev = this.device;
    if (!dev || !dev.opened) return Promise.resolve();

    const payload = new Uint8Array(
      this.outReportId === bytes8[0] ? bytes8.subarray(1) : bytes8
    );

    this.writeQueue = this.writeQueue
      .then(async () => {
        if (dev.opened) {
          await dev.sendReport(this.outReportId, payload);
        }
      })
      .catch(() => {
        /* swallow transient HID write errors while disconnecting */
      });

    return this.writeQueue;
  }

  /** Sends idle command matching capture packet #27: 01 00 03 00 00 00 00 00 */
  public sendIdleFrame(): Promise<void> {
    this.strobeBit = false;
    return this.sendRawFrame(new Uint8Array([0x01, 0x00, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00]));
  }

  /** Sends standby grip-detected frame matching packet #1537: 01 00 03 00 00 80 00 00 */
  public sendReadyFrame(): Promise<void> {
    return this.sendRawFrame(new Uint8Array([0x01, 0x00, 0x03, 0x00, 0x00, 0x80, 0x00, 0x00]));
  }

  /**
   * Sends active 60-second scan progress frame matching capture packets:
   *   01 <ledMask> 03 <ones> <tens> <strobe> 00 00
   * Throttled to ~60ms cadence so the HID bus matches the captured PCAP rate.
   */
  public sendScanProgressFrame(elapsedMs: number): void {
    const now = performance.now();
    if (now - this.lastSendAt < 60) return;
    this.lastSendAt = now;

    const clampedSec = Math.min(60, Math.max(0, Math.floor(elapsedMs / 1000)));
    const tens = Math.floor(clampedSec / 10);
    const ones = clampedSec % 10;

    // Cycle LED bargraph mask through the 6 steps inside each 1-second slice
    const fracInSec = (elapsedMs % 1000) / 1000;
    const ledIdx = Math.min(LED_BAR_SEQUENCE.length - 1, Math.floor(fracInSec * LED_BAR_SEQUENCE.length));
    const ledMask = clampedSec >= 60 ? 0xfc : LED_BAR_SEQUENCE[ledIdx];

    this.strobeBit = !this.strobeBit;
    const activeByte = this.strobeBit ? 0x80 : 0x00;

    void this.sendRawFrame(
      new Uint8Array([0x01, ledMask, 0x03, ones, tens, activeByte, 0x00, 0x00])
    );
  }
}

export const qrmaUsb = new QrmaUsbController();

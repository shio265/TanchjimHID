export type FilterType = 'PK' | 'LSQ' | 'HSQ';
export type Protocol = 'walkplay' | 'ktmicro';
export type ErrorCode =
  | 'INVALID_CONFIG'
  | 'UNSUPPORTED_ENVIRONMENT'
  | 'INSECURE_CONTEXT'
  | 'UNSUPPORTED_DEVICE'
  | 'NOT_CONNECTED'
  | 'BUSY'
  | 'CONNECTION_FAILED'
  | 'IO_ERROR'
  | 'TIMEOUT'
  | 'PROTOCOL_ERROR'
  | 'UNSUPPORTED_OPERATION'
  | 'VERIFICATION_FAILED';

export interface PeqFilter {
  type?: FilterType;
  freq: number;
  gain: number;
  q: number;
  disabled?: boolean;
}

export interface DeviceLimits {
  maxFilters: number;
  minGain: number;
  maxGain: number;
  minQ: number;
  maxQ: number;
  minFreq: number;
  maxFreq: number;
  filterTypes: FilterType[];
  supportsManualGlobalGain: boolean;
}

export interface SupportedDevice {
  model: string;
  manufacturer: 'Tanchjim';
  protocol: Protocol;
  vendorIds: number[];
  slots: { id: number; name: string }[];
  limits: DeviceLimits;
  capabilities: {
    supportsRead: true;
    supportsEqToggle: true;
    supportsManualGlobalGain: boolean;
  };
}

export interface ConnectedDevice extends SupportedDevice {
  productId: number;
  vendorId: number;
}

export interface InputReport {
  readonly data: DataView;
  readonly reportId: number;
}

export interface HidDevice {
  readonly vendorId: number;
  readonly productId: number;
  readonly productName: string;
  readonly opened: boolean;
  open(): Promise<void>;
  close(): Promise<void>;
  sendReport(reportId: number, data: Uint8Array): Promise<void>;
  addEventListener(type: 'inputreport', listener: (event: InputReport) => void): void;
  removeEventListener(type: 'inputreport', listener: (event: InputReport) => void): void;
}

export interface HidAccess {
  requestDevice(options: { filters: Array<{ vendorId: number }> }): Promise<HidDevice[]>;
  getDevices(): Promise<HidDevice[]>;
  addEventListener?(type: 'disconnect', listener: (event: { readonly device: HidDevice }) => void): void;
  removeEventListener?(type: 'disconnect', listener: (event: { readonly device: HidDevice }) => void): void;
}

export interface ClientOptions {
  hid?: HidAccess;
  requestTimeoutMs?: number;
}

export interface WriteOptions {
  slot?: number;
  verify?: boolean;
}

export interface WriteResult {
  filtersWritten: number;
  slot: number;
  globalGainApplied: boolean;
  verified: boolean;
}

export interface DeviceConfig {
  filters: PeqFilter[];
  globalGain?: number;
}

export interface TanchjimHidClient {
  readonly connected: boolean;
  readonly device: ConnectedDevice | null;
  connect(): Promise<ConnectedDevice | null>;
  disconnect(): Promise<void>;
  getCurrentSlot(): Promise<number>;
  readConfig(): Promise<DeviceConfig & { slot: number }>;
  writeConfig(config: DeviceConfig, options?: WriteOptions): Promise<WriteResult>;
  setEqEnabled(enabled: boolean, options?: Pick<WriteOptions, 'slot'>): Promise<void>;
}

export declare class TanchjimHidError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string, options?: { cause?: unknown });
}

export declare function createClient(options?: ClientOptions): TanchjimHidClient;
export declare function getSupportedDevices(): SupportedDevice[];
export declare function isSupported(hid?: HidAccess): boolean;

import type { RemoteClient } from '../lib/remote';

export type TvProtocol = 'android-tv' | 'samsung' | 'lg-webos' | 'roku' | 'fire-tv' | 'generic';
export type TvTransport = 'wifi' | 'bluetooth';

export interface TvDevice {
  id: string;
  name: string;
  protocol: TvProtocol;
  transport: TvTransport;
  host?: string;
  port?: number;
  model?: string;
}

export interface TvPairingSession {
  sessionId: string;
}

export interface TvDriver {
  readonly id: TvProtocol;
  readonly displayName: string;
  readonly transports: readonly TvTransport[];
  discover(signal?: AbortSignal): Promise<TvDevice[]>;
  connect(device: TvDevice, signal?: AbortSignal): Promise<RemoteClient>;
  isPaired?(device: TvDevice): Promise<boolean>;
  beginPairing?(device: TvDevice): Promise<TvPairingSession>;
  completePairing?(device: TvDevice, sessionId: string, code: string): Promise<void>;
  cancelPairing?(device: TvDevice, sessionId: string): Promise<void>;
  disconnect?(): Promise<void>;
}

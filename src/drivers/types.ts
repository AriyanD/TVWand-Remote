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

export interface TvDriver {
  readonly id: TvProtocol;
  readonly displayName: string;
  readonly transports: readonly TvTransport[];
  discover(signal?: AbortSignal): Promise<TvDevice[]>;
  connect(device: TvDevice, signal?: AbortSignal): Promise<RemoteClient>;
  disconnect?(): Promise<void>;
}

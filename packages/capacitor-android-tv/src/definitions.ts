export interface AndroidTvDevice {
  name: string;
  host: string;
  port: number;
  id: string;
}

export interface AndroidTvCapabilities {
  dpad: boolean;
  volume: boolean;
  channel: boolean;
  media: boolean;
  pointer: boolean;
  text: boolean;
  power: boolean;
  voice: boolean;
  input: boolean;
  paste: boolean;
}

export interface AndroidTvDiscoveryPlugin {
  discoverRoku(options?: { timeoutMs?: number }): Promise<{ devices: Array<{ id: string; name: string; host: string }> }>;
  rokuCommand(options: { host: string; path: string }): Promise<void>;
  rokuDeviceInfo(options: { host: string }): Promise<{ xml: string }>;
  discover(options?: { timeoutMs?: number }): Promise<{ devices: AndroidTvDevice[] }>;
  isPaired(options: { host: string }): Promise<{ paired: boolean }>;
  beginPairing(options: { host: string }): Promise<{ sessionId: string; host: string; codeLength: number }>;
  completePairing(options: { sessionId: string; code: string }): Promise<{ paired: boolean; host: string }>;
  cancelPairing(options: { sessionId: string }): Promise<void>;
  connect(options: { host: string }): Promise<AndroidTvCapabilities>;
  disconnect(): Promise<void>;
  sendAction(options: { action: string }): Promise<void>;
  sendKey(options: { key: string; modifiers?: { ctrl?: boolean; shift?: boolean; alt?: boolean } }): Promise<void>;
  sendText(options: { text: string }): Promise<void>;
  addListener(eventName: 'connectionLost', listenerFunc: (event: { reason?: string }) => void): Promise<{ remove(): Promise<void> }>;
}

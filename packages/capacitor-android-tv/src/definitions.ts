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

export interface BluetoothHidDeviceInfo {
  id: string;
  name: string;
  address: string;
  bonded: boolean;
}

export interface BluetoothHidPlugin {
  getStatus(): Promise<{ supported: boolean; enabled: boolean; registered: boolean; connected: boolean; hidDeviceRoleAvailable: boolean }>;
  start(): Promise<{ started: boolean; message: string }>;
  listPairedDevices(): Promise<{ devices: BluetoothHidDeviceInfo[]; registered: boolean }>;
  connect(options: { address: string }): Promise<{ connecting: boolean; connected: boolean }>;
  disconnect(): Promise<void>;
  sendAction(options: { action: string }): Promise<void>;
  sendKey(options: { key: string; modifiers?: { ctrl?: boolean; shift?: boolean; alt?: boolean } }): Promise<void>;
  sendText(options: { text: string }): Promise<void>;
  movePointer(options: { dx: number; dy: number }): Promise<void>;
  clickPointer(options: { button: 'left' | 'right' }): Promise<void>;
  addListener(eventName: 'bluetoothReady', listenerFunc: (event: { registered: boolean }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'bluetoothConnectionChanged', listenerFunc: (event: { connected: boolean; name?: string; address?: string }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'bluetoothError', listenerFunc: (event: { message: string }) => void): Promise<{ remove(): Promise<void> }>;
}

export interface AndroidTvDiscoveryPlugin {
  discoverRoku(options?: { timeoutMs?: number }): Promise<{ devices: Array<{ id: string; name: string; host: string }> }>;
  rokuCommand(options: { host: string; path: string }): Promise<void>;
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
  startVoice(): Promise<void>;
  stopVoice(): Promise<void>;
  addListener(eventName: 'connectionLost', listenerFunc: (event: { reason?: string }) => void): Promise<{ remove(): Promise<void> }>;
}

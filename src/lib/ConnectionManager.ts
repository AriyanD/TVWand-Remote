import type { RemoteClient } from './remote';
import { NO_CAPABILITIES } from './remote';
import type { TvDevice, TvDriver, TvProtocol, TvPairingSession, TvTransport } from '../drivers/types';

export type ConnectionStatus = 'disconnected' | 'discovering' | 'connecting' | 'connected';

export interface SavedTvDevice extends TvDevice {
  savedAt: number;
  lastConnectedAt?: number;
}

export interface ConnectionSnapshot {
  status: ConnectionStatus;
  device: TvDevice | null;
  savedDevices: SavedTvDevice[];
  message: string;
}

const STORAGE_KEY = 'pulsecast.saved-tvs.v1';

/**
 * Owns discovery, driver selection, saved device metadata and the active client.
 * Pairing secrets/certificates are deliberately not persisted here; drivers must
 * use Android Keystore/iOS Keychain when native pairing is implemented.
 */
export class ConnectionManager {
  private drivers = new Map<TvProtocol, TvDriver>();
  private listeners = new Set<() => void>();
  private activeDriver: TvDriver | null = null;
  /** The TV whose link dropped most recently (cleared by any user-driven connect / disconnect). */
  private lostDevice: TvDevice | null = null;
  private lostAt = 0;
  private activeClient: RemoteClient = {
    capabilities: NO_CAPABILITIES,
    sendAction: () => undefined,
    sendKey: () => undefined,
    sendText: async () => undefined,
    movePointer: () => undefined,
    click: () => undefined,
    startVoice: async () => undefined,
    stopVoice: async () => undefined,
  };
  private snapshot: ConnectionSnapshot = {
    status: 'disconnected', device: null, savedDevices: this.readSavedDevices(),
    message: 'No device connected',
  };
  readonly remoteClient: RemoteClient;

  constructor() {
    const manager = this;
    this.remoteClient = {
      get capabilities() { return manager.activeClient.capabilities; },
      sendAction: (action) => manager.activeClient.sendAction(action),
      sendKey: (key, modifiers) => manager.activeClient.sendKey(key, modifiers),
      sendText: (value) => manager.activeClient.sendText(value),
      movePointer: (dx, dy) => manager.activeClient.movePointer(dx, dy),
      click: (button) => manager.activeClient.click(button),
      startVoice: async () => manager.activeClient.startVoice(),
      stopVoice: async () => manager.activeClient.stopVoice(),
    };
  }

  getSnapshot = (): ConnectionSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(next: Partial<ConnectionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...next };
    this.listeners.forEach((listener) => listener());
  }

  registerDriver(driver: TvDriver): void {
    this.drivers.set(driver.id, driver);
  }

  getAvailableDrivers(): Array<{ id: TvProtocol; name: string; transports: readonly string[] }> {
    return [...this.drivers.values()].map((driver) => ({
      id: driver.id, name: driver.displayName, transports: driver.transports,
    }));
  }

  async isPaired(device: TvDevice): Promise<boolean> {
    const driver = this.drivers.get(device.protocol);
    if (!driver?.isPaired) return true;
    return driver.isPaired(device);
  }

  async beginPairing(device: TvDevice): Promise<TvPairingSession> {
    const driver = this.drivers.get(device.protocol);
    if (!driver?.beginPairing) throw new Error(`${driver?.displayName ?? device.protocol} does not support pairing in this build.`);
    this.publish({ message: `Starting secure pairing with ${device.name}…` });
    return driver.beginPairing(device);
  }

  async cancelPairing(device: TvDevice, sessionId: string): Promise<void> {
    const driver = this.drivers.get(device.protocol);
    await driver?.cancelPairing?.(device, sessionId);
  }

  async completePairing(device: TvDevice, sessionId: string, code: string): Promise<void> {
    const driver = this.drivers.get(device.protocol);
    if (!driver?.completePairing) throw new Error(`${driver?.displayName ?? device.protocol} does not support pairing in this build.`);
    await driver.completePairing(device, sessionId, code);
  }

  async discover(transport?: TvTransport, signal?: AbortSignal): Promise<TvDevice[]> {
    const drivers = [...this.drivers.values()].filter((driver) => !transport || driver.transports.includes(transport));
    this.publish({ status: 'discovering', message: transport === 'bluetooth' ? 'Loading paired Bluetooth devices…' : 'Searching for TVs on your network…' });
    const results = await Promise.all(
      drivers.map((driver) => driver.discover(signal).catch(() => [] as TvDevice[])),
    );
    const devices = results.flat();
    this.publish({
      status: this.snapshot.device ? 'connected' : 'disconnected',
      message: devices.length ? `Found ${devices.length} ${transport === 'bluetooth' ? 'paired Bluetooth device(s)' : 'TV(s)'}` : transport === 'bluetooth' ? 'No paired Bluetooth TV was found' : 'No compatible TV was found',
    });
    return devices;
  }

  async connect(device: TvDevice, save = true, signal?: AbortSignal): Promise<void> {
    const driver = this.drivers.get(device.protocol);
    if (!driver) throw new Error(`${device.protocol} support is not installed in this build yet.`);
    if (!driver.transports.includes(device.transport)) {
      throw new Error(`${driver.displayName} does not support ${device.transport} in this build.`);
    }

    this.lostDevice = null;
    this.publish({ status: 'connecting', message: `Connecting to ${device.name}…` });
    try {
      const client = await driver.connect(device, signal);
      this.activeDriver = driver;
      this.activeClient = client;
      const savedDevices = save ? this.saveDevice(device) : this.snapshot.savedDevices;
      this.publish({
        status: 'connected', device, savedDevices,
        message: `Connected • ${device.transport === 'wifi' ? 'Wi-Fi' : 'Bluetooth'}`,
      });
    } catch (error) {
      this.publish({ status: 'disconnected', device: null, message: this.errorMessage(error) });
      throw error;
    }
  }

  async connectSaved(id: string): Promise<void> {
    const device = this.snapshot.savedDevices.find((item) => item.id === id);
    if (!device) throw new Error('Saved TV was not found.');
    await this.connect(device, false);
  }

  handleConnectionLost(reason?: string): void {
    // A discovery scan flips the status to 'discovering' even while a TV is connected, so key off the driver.
    if (!this.activeDriver) return;
    this.lostDevice = this.snapshot.device;
    this.lostAt = Date.now();
    this.activeDriver = null;
    this.activeClient = { capabilities: NO_CAPABILITIES, sendAction: () => undefined, sendKey: () => undefined, sendText: async () => undefined, movePointer: () => undefined, click: () => undefined, startVoice: async () => undefined, stopVoice: async () => undefined };
    this.publish({
      status: 'disconnected',
      device: null,
      message: reason ? `TV connection lost: ${reason}` : 'TV connection lost. Reconnect to continue.',
    });
  }

  /**
   * The TV whose link dropped at or after `since` (epoch ms), once. Used to restore a link that died while the
   * app was in the background, where wake locks are deliberately no longer held to save battery.
   */
  takeLostDevice(since: number): TvDevice | null {
    const device = this.lostDevice;
    if (!device || this.lostAt < since) return null;
    this.lostDevice = null;
    return device;
  }

  /** The link dropped but the driver is retrying by itself: keep the client, show progress instead of "lost". */
  handleReconnecting(message?: string): void {
    if (!this.activeDriver || this.snapshot.status !== 'connected') return;
    this.publish({ status: 'connecting', message: message ?? 'Connection dropped — reconnecting…' });
  }

  handleReconnected(): void {
    const device = this.snapshot.device;
    if (!this.activeDriver || !device || this.snapshot.status !== 'connecting') return;
    this.publish({ status: 'connected', message: `Connected • ${device.transport === 'wifi' ? 'Wi-Fi' : 'Bluetooth'}` });
  }

  async disconnect(): Promise<void> {
    this.lostDevice = null;
    try {
      await this.activeDriver?.disconnect?.();
    } finally {
      this.activeDriver = null;
      this.activeClient = { capabilities: NO_CAPABILITIES, sendAction: () => undefined, sendKey: () => undefined, sendText: async () => undefined, movePointer: () => undefined, click: () => undefined, startVoice: async () => undefined, stopVoice: async () => undefined };
      this.publish({ status: 'disconnected', device: null, message: 'Disconnected' });
    }
  }


  forget(id: string): void {
    const savedDevices = this.snapshot.savedDevices.filter((device) => device.id !== id);
    this.writeSavedDevices(savedDevices);
    this.publish({ savedDevices });
  }

  private saveDevice(device: TvDevice): SavedTvDevice[] {
    const saved: SavedTvDevice = { ...device, savedAt: Date.now(), lastConnectedAt: Date.now() };
    const next = [saved, ...this.snapshot.savedDevices.filter((item) => item.id !== device.id)];
    this.writeSavedDevices(next);
    return next;
  }

  private readSavedDevices(): SavedTvDevice[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const value: unknown = JSON.parse(raw);
      return Array.isArray(value) ? value as SavedTvDevice[] : [];
    } catch {
      return [];
    }
  }

  private writeSavedDevices(devices: SavedTvDevice[]): void {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(devices));
    } catch {
      this.publish({ message: 'Could not save TV list on this device' });
    }
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'An unexpected connection error occurred.';
  }
}

export const connectionManager = new ConnectionManager();

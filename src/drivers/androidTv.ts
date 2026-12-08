import { Capacitor } from '@capacitor/core';
import { AndroidTvDiscovery } from '@pulsecast/capacitor-android-tv';
import type { AndroidTvCapabilities } from '@pulsecast/capacitor-android-tv';
import type { TvDevice, TvDriver } from './types';
import type { RemoteClient } from '../lib/remote';
import { connectionManager } from '../lib/ConnectionManager';

let connectionLostListener: { remove(): Promise<void> } | null = null;

function requireHost(device: TvDevice): string {
  if (!device.host) throw new Error('Android TV device is missing its network address.');
  return device.host;
}

function reportSendFailure(error: unknown): void {
  // Never log certificates, pairing codes, or credential material.
  console.warn('[PulseCast] Android TV command could not be sent.', error);
}

export const androidTvDriver: TvDriver = {
  id: 'android-tv',
  displayName: 'Android TV / Google TV',
  transports: ['wifi'],
  async discover(signal?: AbortSignal): Promise<TvDevice[]> {
    if (Capacitor.getPlatform() !== 'android' || signal?.aborted) return [];
    const result = await AndroidTvDiscovery.discover({ timeoutMs: 6500 });
    if (signal?.aborted) return [];
    return result.devices.map((device) => ({
      id: device.id,
      name: device.name,
      protocol: 'android-tv',
      transport: 'wifi',
      host: device.host,
      port: device.port,
    }));
  },
  async isPaired(device: TvDevice): Promise<boolean> {
    const result = await AndroidTvDiscovery.isPaired({ host: requireHost(device) });
    return result.paired;
  },
  async beginPairing(device: TvDevice) {
    const result = await AndroidTvDiscovery.beginPairing({ host: requireHost(device) });
    return { sessionId: result.sessionId };
  },
  async completePairing(_device: TvDevice, sessionId: string, code: string): Promise<void> {
    await AndroidTvDiscovery.completePairing({ sessionId, code });
  },
  async cancelPairing(_device: TvDevice, sessionId: string): Promise<void> {
    await AndroidTvDiscovery.cancelPairing({ sessionId });
  },
  async connect(device: TvDevice): Promise<RemoteClient> {
    await connectionLostListener?.remove();
    connectionLostListener = await AndroidTvDiscovery.addListener('connectionLost', (event) => {
      const reason = typeof event?.reason === 'string' ? event.reason : undefined;
      const listener = connectionLostListener;
      connectionLostListener = null;
      void listener?.remove();
      connectionManager.handleConnectionLost(reason);
    });
    let capabilities: AndroidTvCapabilities;
    try {
      capabilities = await AndroidTvDiscovery.connect({ host: requireHost(device) });
    } catch (error) {
      await connectionLostListener?.remove();
      connectionLostListener = null;
      throw error;
    }
    return {
      capabilities,
      sendAction: (action) => { void AndroidTvDiscovery.sendAction({ action }).catch(reportSendFailure); },
      sendKey: (key, modifiers) => { void AndroidTvDiscovery.sendKey({ key, modifiers }).catch(reportSendFailure); },
      sendText: (text) => { void AndroidTvDiscovery.sendText({ text }).catch(reportSendFailure); },
      // Remote v2 has no mouse/pointer movement command. Do not emulate it as D-pad input.
      movePointer: () => undefined,
      click: () => undefined,
      startVoice: () => { void AndroidTvDiscovery.startVoice().catch(reportSendFailure); },
      stopVoice: () => { void AndroidTvDiscovery.stopVoice().catch(reportSendFailure); },
    };
  },
  async disconnect(): Promise<void> {
    await connectionLostListener?.remove();
    connectionLostListener = null;
    await AndroidTvDiscovery.disconnect();
  },
};

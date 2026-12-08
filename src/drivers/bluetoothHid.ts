import { Capacitor } from '@capacitor/core';
import { BluetoothHidRemote } from '@pulsecast/capacitor-android-tv';
import type { TvDevice, TvDriver } from './types';
import type { RemoteAction, RemoteClient } from '../lib/remote';

const capabilities = {
  dpad: true, volume: true, channel: true, media: true, pointer: true,
  text: true, power: true, voice: false, input: true, paste: false,
};

function requireAddress(device: TvDevice): string {
  if (!device.host) throw new Error('The paired Bluetooth device is missing its address.');
  return device.host;
}

const waitForConnection = async (address: string): Promise<void> => {
  let subscription: { remove(): Promise<void> } | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    await new Promise<void>(async (resolve, reject) => {
      subscription = await BluetoothHidRemote.addListener('bluetoothConnectionChanged', (event) => {
        if (event.address?.toUpperCase() !== address.toUpperCase()) return;
        if (event.connected) resolve();
        else reject(new Error('Bluetooth connection to the TV was not established.'));
      });
      timeout = setTimeout(() => reject(new Error('Timed out waiting for the TV to finish the Bluetooth HID connection.')), 15000);
      try {
        const result = await BluetoothHidRemote.connect({ address });
        if (result.connected) resolve();
      } catch (error) {
        reject(error);
      }
    });
  } finally {
    if (timeout) clearTimeout(timeout);
    await subscription?.remove();
  }
};

export const bluetoothHidDriver: TvDriver = {
  id: 'generic',
  displayName: 'Bluetooth HID keyboard / remote',
  transports: ['bluetooth'],
  async discover(signal?: AbortSignal): Promise<TvDevice[]> {
    if (Capacitor.getPlatform() !== 'android' || signal?.aborted) return [];
    let result: Awaited<ReturnType<typeof BluetoothHidRemote.listPairedDevices>>;
    try {
      result = await BluetoothHidRemote.listPairedDevices();
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/turned off|disabled|not available/i.test(message)) return [];
      throw error;
    }
    if (signal?.aborted) return [];
    return result.devices.map((device) => ({
      id: device.id,
      name: device.name,
      protocol: 'generic',
      transport: 'bluetooth',
      host: device.address,
      model: 'Bluetooth HID host',
    }));
  },
  async connect(device: TvDevice): Promise<RemoteClient> {
    await waitForConnection(requireAddress(device));
    return {
      capabilities,
      sendAction: (action: RemoteAction) => { void BluetoothHidRemote.sendAction({ action }).catch((error) => console.warn('[PulseCast] Bluetooth HID action failed.', error)); },
      sendKey: (key: string, modifiers) => { void BluetoothHidRemote.sendKey({ key, modifiers }).catch((error) => console.warn('[PulseCast] Bluetooth HID key failed.', error)); },
      sendText: (text: string) => { void BluetoothHidRemote.sendText({ text }).catch((error) => console.warn('[PulseCast] Bluetooth HID text failed.', error)); },
      movePointer: (dx: number, dy: number) => { void BluetoothHidRemote.movePointer({ dx: Math.round(dx), dy: Math.round(dy) }).catch((error) => console.warn('[PulseCast] Bluetooth HID pointer movement failed.', error)); },
      click: (button: 'left' | 'right') => { void BluetoothHidRemote.clickPointer({ button }).catch((error) => console.warn('[PulseCast] Bluetooth HID pointer click failed.', error)); },
      startVoice: async () => { throw new Error('Bluetooth HID does not transmit microphone audio.'); },
      stopVoice: async () => undefined,
    };
  },
  async disconnect(): Promise<void> {
    await BluetoothHidRemote.disconnect();
  },
};

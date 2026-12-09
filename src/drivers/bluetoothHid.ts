import { Capacitor } from '@capacitor/core';
import { BluetoothHidRemote } from '@pulsecast/capacitor-android-tv';
import type { BluetoothConnectionEvent } from '@pulsecast/capacitor-android-tv';
import { connectionManager } from '../lib/ConnectionManager';
import type { TvDevice, TvDriver } from './types';
import type { RemoteAction, RemoteClient } from '../lib/remote';

const capabilities = {
  dpad: true, volume: true, channel: true, media: true, pointer: true,
  text: true, power: true, voice: false, input: false, paste: false,
};

/** The native plugin retries a dropped link for ~35 s, so give the first attempt room to finish too. */
const CONNECT_TIMEOUT_MS = 25000;
/** Pointer deltas are batched into one native call per frame instead of one bridge call per touch event. */
const POINTER_FLUSH_MS = 16;

type Listener = { remove(): Promise<void> };

function requireAddress(device: TvDevice): string {
  if (!device.host) throw new Error('The paired Bluetooth device is missing its address.');
  return device.host;
}

const sameDevice = (a?: string, b?: string): boolean => !!a && !!b && a.toUpperCase() === b.toUpperCase();

function lostMessage(event: BluetoothConnectionEvent): string {
  switch (event.reason) {
    case 'unplugged': return 'The TV removed the Bluetooth pairing. Pair this phone again from the TV Bluetooth settings.';
    case 'profile_lost': return 'Android closed the Bluetooth HID service. Enable Bluetooth remote mode again.';
    case 'permission_revoked': return 'Bluetooth permission was revoked.';
    default: return 'Could not re-establish the Bluetooth link to the TV.';
  }
}

/**
 * Opens (or reuses) the HID profile, asks Android to connect and waits for the *connected* state.
 * The native side reports transitional CONNECTING/DISCONNECTING states and retries failed attempts on its own,
 * so only an explicit give-up / unplug counts as failure here; everything else waits for the timeout.
 */
async function connectAndWait(address: string): Promise<void> {
  // Saved devices skip the "Enable Bluetooth remote mode" button, so make sure the profile is registered first.
  await BluetoothHidRemote.start({ discoverable: false });

  let subscription: Listener | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    let succeed!: () => void;
    let fail!: (error: Error) => void;
    const connected = new Promise<void>((resolve, reject) => { succeed = resolve; fail = reject; });
    connected.catch(() => undefined); // the await below reports it; this only avoids an early unhandled rejection

    subscription = await BluetoothHidRemote.addListener('bluetoothConnectionChanged', (event) => {
      if (!sameDevice(event.address, address)) return;
      if (event.connected) succeed();
      else if (event.gaveUp || event.reason === 'unplugged') fail(new Error(lostMessage(event)));
    });
    timeout = setTimeout(() => fail(new Error('Timed out waiting for the TV to finish the Bluetooth HID connection.')), CONNECT_TIMEOUT_MS);

    const result = await BluetoothHidRemote.connect({ address });
    if (result.connected) succeed();
    await connected;
  } finally {
    if (timeout) clearTimeout(timeout);
    await subscription?.remove();
  }
}

let watcher: Listener | null = null;

const stopWatching = async (): Promise<void> => {
  const current = watcher;
  watcher = null;
  await current?.remove();
};

/** Keeps the UI honest after the initial connect: reflects drops, native auto-reconnects and unpairing. */
const startWatching = async (address: string): Promise<void> => {
  await stopWatching();
  watcher = await BluetoothHidRemote.addListener('bluetoothConnectionChanged', (event) => {
    if (event.address && !sameDevice(event.address, address)) return;
    if (event.connected) {
      connectionManager.handleReconnected();
    } else if (event.gaveUp || event.reason === 'unplugged' || event.reason === 'profile_lost' || event.reason === 'permission_revoked') {
      void stopWatching();
      connectionManager.handleConnectionLost(lostMessage(event));
    } else if (event.state === 'disconnected' && event.reconnecting) {
      connectionManager.handleReconnecting('Bluetooth link dropped — reconnecting…');
    }
  });
};

const reportFailure = (what: string) => (error: unknown): void => {
  console.warn(`[PulseCast] Bluetooth HID ${what} failed.`, error);
  const code = (error as { code?: string } | null)?.code;
  if (code === 'HID_NOT_CONNECTED' && connectionManager.getSnapshot().status === 'connected') {
    // The native link is gone but we never got the event; stop showing a connected TV that ignores every tap.
    connectionManager.handleConnectionLost('The Bluetooth link to the TV dropped. Reconnect to continue.');
  }
};

let pendingDx = 0;
let pendingDy = 0;
let pointerTimer: ReturnType<typeof setTimeout> | undefined;

function flushPointer(): void {
  if (pointerTimer !== undefined) { clearTimeout(pointerTimer); pointerTimer = undefined; }
  // Whole units go out now; the fractional remainder stays so slow, small drags are not rounded away.
  const dx = Math.trunc(pendingDx);
  const dy = Math.trunc(pendingDy);
  pendingDx -= dx;
  pendingDy -= dy;
  if (!dx && !dy) return;
  void BluetoothHidRemote.movePointer({ dx, dy }).catch(reportFailure('pointer movement'));
}

function resetPointer(): void {
  if (pointerTimer !== undefined) { clearTimeout(pointerTimer); pointerTimer = undefined; }
  pendingDx = 0;
  pendingDy = 0;
}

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
    const address = requireAddress(device);
    resetPointer();
    await stopWatching();
    await connectAndWait(address);
    await startWatching(address);
    // Close the gap between "connected" and the watcher existing: a link that already dropped must not look connected.
    const status = await BluetoothHidRemote.getStatus();
    if (!status.connected) {
      await stopWatching();
      throw new Error('The TV dropped the Bluetooth connection right after connecting. Try again.');
    }
    return {
      capabilities,
      sendAction: (action: RemoteAction) => { void BluetoothHidRemote.sendAction({ action }).catch(reportFailure('action')); },
      sendKey: (key: string, modifiers) => { void BluetoothHidRemote.sendKey({ key, modifiers }).catch(reportFailure('key')); },
      sendText: (text: string) => { void BluetoothHidRemote.sendText({ text }).catch(reportFailure('text')); },
      movePointer: (dx: number, dy: number) => {
        pendingDx += dx;
        pendingDy += dy;
        if (pointerTimer === undefined) pointerTimer = setTimeout(flushPointer, POINTER_FLUSH_MS);
      },
      click: (button: 'left' | 'right') => {
        flushPointer(); // keep the click on the position the finger actually reached
        void BluetoothHidRemote.clickPointer({ button }).catch(reportFailure('pointer click'));
      },
      startVoice: async () => { throw new Error('Bluetooth HID does not transmit microphone audio.'); },
      stopVoice: async () => undefined,
    };
  },
  async disconnect(): Promise<void> {
    resetPointer();
    await stopWatching();
    await BluetoothHidRemote.disconnect();
  },
};

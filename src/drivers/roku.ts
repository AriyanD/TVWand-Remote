import { Capacitor } from '@capacitor/core';
import { AndroidTvDiscovery } from '@pulsecast/capacitor-android-tv';
import type { TvDevice, TvDriver } from './types';
import type { RemoteAction, RemoteCapabilities, RemoteClient } from '../lib/remote';

const ROKU_BASE_CAPABILITIES: RemoteCapabilities = {
  dpad: true,
  volume: true,
  channel: true,
  media: true,
  pointer: false,
  text: true,
  power: false,
  voice: false,
  input: false,
  paste: false,
};

const ACTION_KEYS: Partial<Record<RemoteAction, string>> = {
  power: 'PowerOff',
  voice: 'Search',
  back: 'Back',
  forward: 'Fwd',
  home: 'Home',
  menu: 'Info',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  ok: 'Select',
  volume_up: 'VolumeUp',
  volume_down: 'VolumeDown',
  mute: 'VolumeMute',
  play_pause: 'Play',
  rewind: 'Rev',
  fast_forward: 'Fwd',
  channel_up: 'ChannelUp',
  channel_down: 'ChannelDown',
};

function xmlValue(xml: string, tag: string): string {
  const match = xml.match(new RegExp('<' + tag + '>(.*?)</' + tag + '>', 'i'));
  return match?.[1]?.trim() ?? '';
}

function xmlFlag(xml: string, tag: string): boolean {
  return xmlValue(xml, tag).toLowerCase() === 'true';
}

function reportFailure(error: unknown): void {
  console.warn('[PulseCast] Roku ECP command failed.', error);
}

function keyPath(key: string): string {
  const special: Record<string, string> = {
    Backspace: 'Backspace',
    Enter: 'Enter',
    Space: 'Lit_%20',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
  };
  if (special[key]) return `/keypress/${special[key]}`;
  if (!key) return '';
  return `/keypress/Lit_${encodeURIComponent(key)}`;
}

async function send(host: string, key: string): Promise<void> {
  const path = keyPath(key);
  if (!path) return;
  await AndroidTvDiscovery.rokuCommand({ host, path });
}

export const rokuDriver: TvDriver = {
  id: 'roku',
  displayName: 'Roku',
  transports: ['wifi'],
  async discover(signal?: AbortSignal): Promise<TvDevice[]> {
    if (Capacitor.getPlatform() !== 'android' || signal?.aborted) return [];
    const result = await AndroidTvDiscovery.discoverRoku({ timeoutMs: 4500 });
    if (signal?.aborted) return [];
    return result.devices.map((device) => ({
      id: device.id,
      name: device.name,
      protocol: 'roku',
      transport: 'wifi',
      host: device.host,
      port: 8060,
    }));
  },
  async connect(device: TvDevice): Promise<RemoteClient> {
    if (!device.host) throw new Error('Roku device is missing its network address.');
    const host = device.host;
    // Read model-specific capabilities instead of assuming every Roku is a Roku TV.
    const { xml } = await AndroidTvDiscovery.rokuDeviceInfo({ host });
    const modelName = xmlValue(xml, 'model-name');
    const isTv = /\\btv\\b/i.test(modelName);
    const capabilities: RemoteCapabilities = {
      ...ROKU_BASE_CAPABILITIES,
      volume: xmlFlag(xml, 'supports-audio-volume-control') || isTv,
      power: xmlFlag(xml, 'supports-tv-power-control') || isTv,
      channel: isTv,
      voice: xmlFlag(xml, 'voice-search-enabled'),
    };
    return {
      capabilities,
      sendAction: (action) => {
        const key = ACTION_KEYS[action];
        if (key) void send(host, key).catch(reportFailure);
      },
      sendKey: (key) => { void send(host, key).catch(reportFailure); },
      sendText: (value) => {
        void (async () => {
          for (const character of value) await send(host, character);
        })().catch(reportFailure);
      },
      movePointer: () => undefined,
      click: () => undefined,
    };
  },
};

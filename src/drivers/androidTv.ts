import { Capacitor } from '@capacitor/core';
import { AndroidTvDiscovery } from '@pulsecast/capacitor-android-tv';
import type { TvDevice, TvDriver } from './types';
import { NO_CAPABILITIES } from '../lib/remote';

export const androidTvDriver: TvDriver = {
  id: 'android-tv',
  displayName: 'Android TV / Google TV',
  transports: ['wifi'],
  async discover(signal?: AbortSignal): Promise<TvDevice[]> {
    if (Capacitor.getPlatform() !== 'android') return [];
    if (signal?.aborted) return [];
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
  async connect(_device: TvDevice): Promise<never> {
    throw new Error(
      'Android TV was discovered, but secure pairing and the Remote v2 control channel are not enabled in this build yet.',
    );
  },
};

export { NO_CAPABILITIES };

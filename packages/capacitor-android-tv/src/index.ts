import { registerPlugin } from '@capacitor/core';
import type { AndroidTvDiscoveryPlugin } from './definitions';

export const AndroidTvDiscovery = registerPlugin<AndroidTvDiscoveryPlugin>('AndroidTvRemote');
export type { AndroidTvDevice, AndroidTvDiscoveryPlugin } from './definitions';

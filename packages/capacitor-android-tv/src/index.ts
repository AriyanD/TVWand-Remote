import { registerPlugin } from '@capacitor/core';
import type { AndroidTvDiscoveryPlugin, BluetoothHidPlugin } from './definitions';

export const AndroidTvDiscovery = registerPlugin<AndroidTvDiscoveryPlugin>('AndroidTvRemote');
export const BluetoothHidRemote = registerPlugin<BluetoothHidPlugin>('BluetoothHidRemote');
export type { AndroidTvCapabilities, BluetoothConnectionEvent, AndroidTvDevice, AndroidTvDiscoveryPlugin, BluetoothHidDeviceInfo, BluetoothHidPlugin } from './definitions';

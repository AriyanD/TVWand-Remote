import { Capacitor } from '@capacitor/core';
import { connectionManager } from '../lib/ConnectionManager';
import { androidTvDriver } from './androidTv';

if (Capacitor.getPlatform() === 'android') {
  connectionManager.registerDriver(androidTvDriver);
}

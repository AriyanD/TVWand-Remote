import { Capacitor } from '@capacitor/core';
import { connectionManager } from '../lib/ConnectionManager';
import { androidTvDriver } from './androidTv';
import { rokuDriver } from './roku';

if (Capacitor.getPlatform() === 'android') {
  connectionManager.registerDriver(androidTvDriver);
  connectionManager.registerDriver(rokuDriver);
}

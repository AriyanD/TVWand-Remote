export interface AppSettings {
  /** Reconnect to the most recently used saved TV when the app opens. */
  autoConnectLastDevice: boolean;
  /** Keep the keyboard compact until the user touches it. */
  compactKeyboardWhenIdle: boolean;
  trackpadSensitivity: number;
  trackpadAcceleration: number;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoConnectLastDevice: true,
  compactKeyboardWhenIdle: true,
  trackpadSensitivity: 2.4,
  trackpadAcceleration: 1.35,
};

const STORAGE_KEY = 'pulsecast.appSettings.v1';

export function loadAppSettings(): AppSettings {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_APP_SETTINGS };
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return { ...DEFAULT_APP_SETTINGS };
    const value = JSON.parse(stored) as Partial<AppSettings>;
    return {
      autoConnectLastDevice: typeof value.autoConnectLastDevice === 'boolean'
        ? value.autoConnectLastDevice
        : DEFAULT_APP_SETTINGS.autoConnectLastDevice,
      compactKeyboardWhenIdle: typeof value.compactKeyboardWhenIdle === 'boolean'
        ? value.compactKeyboardWhenIdle
        : DEFAULT_APP_SETTINGS.compactKeyboardWhenIdle,
      trackpadSensitivity: typeof value.trackpadSensitivity === 'number' && Number.isFinite(value.trackpadSensitivity)
        ? Math.min(4, Math.max(1, value.trackpadSensitivity))
        : DEFAULT_APP_SETTINGS.trackpadSensitivity,
      trackpadAcceleration: typeof value.trackpadAcceleration === 'number' && Number.isFinite(value.trackpadAcceleration)
        ? Math.min(2, Math.max(0, value.trackpadAcceleration))
        : DEFAULT_APP_SETTINGS.trackpadAcceleration,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    }
  } catch {
    // Settings remain available for the current session when storage is unavailable.
  }
}

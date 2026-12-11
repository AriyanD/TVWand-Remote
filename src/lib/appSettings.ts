export interface AppSettings {
  /** Reconnect to the most recently used saved TV when the app opens. */
  autoConnectLastDevice: boolean;
  /** Keep the keyboard compact until the user touches it. */
  compactKeyboardWhenIdle: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  autoConnectLastDevice: true,
  compactKeyboardWhenIdle: true,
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

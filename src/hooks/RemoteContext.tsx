import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';

import { tap } from '../lib/haptics';
import { ACTION_LABELS } from '../lib/remote';
import type { KeyModifiers, RemoteAction, RemoteClient, RemoteCapabilities } from '../lib/remote';
import { connectionManager } from '../lib/ConnectionManager';
import { loadAppSettings, saveAppSettings } from '../lib/appSettings';
import type { AppSettings } from '../lib/appSettings';
import type { ConnectionSnapshot } from '../lib/ConnectionManager';

interface Actions {
  capabilities: RemoteCapabilities;
  unsupported: (title: string, message: string) => void;
  action: (action: RemoteAction) => void;
  key: (key: string, label?: string, modifiers?: KeyModifiers) => void;
  click: (button: 'left' | 'right') => void;
  startVoice: () => Promise<void>;
  stopVoice: () => Promise<void>;
  move: (dx: number, dy: number) => void;
  sendText: (text: string) => Promise<void>;
}

interface FeedbackState { text: string; visible: boolean }

const ActionsContext = createContext<Actions | null>(null);
const FeedbackContext = createContext<FeedbackState>({ text: 'Ready', visible: false });
interface AppSettingsContextValue { settings: AppSettings; updateSettings: (patch: Partial<AppSettings>) => void }
const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);
const ConnectionContext = createContext<ConnectionSnapshot>(connectionManager.getSnapshot());
const FEEDBACK_MS = 2800;

interface UnsupportedDialogState { title: string; message: string }

function capabilityFallback(capability: keyof RemoteCapabilities): string {
  switch (capability) {
    case 'pointer': return 'Use the on-screen D-pad and OK button to navigate instead.';
    case 'voice': return 'Use the microphone button on your physical TV remote.';
    case 'input': return 'Use the Input or Source button on your physical TV remote.';
    case 'volume': return 'Use the volume buttons on your physical TV remote.';
    case 'channel': return 'Use the channel buttons on your physical TV remote.';
    case 'media': return 'Use the playback controls on your physical TV remote.';
    case 'power': return 'Use the physical TV remote or the TV power button.';
    case 'text': return 'Use the TV on-screen keyboard or a keyboard paired directly with the TV.';
    case 'paste': return 'Use the on-screen keyboard to enter the text manually.';
    case 'dpad': return 'Use the physical TV remote for navigation on this device.';
  }
}

const ACTION_CAPABILITY: Record<RemoteAction, keyof RemoteCapabilities> = {
  power: 'power', back: 'dpad', forward: 'dpad', home: 'dpad', menu: 'dpad',
  input: 'input', voice: 'voice', up: 'dpad', down: 'dpad', left: 'dpad',
  right: 'dpad', ok: 'dpad', volume_up: 'volume', volume_down: 'volume',
  mute: 'volume', play_pause: 'media', rewind: 'media', fast_forward: 'media',
  channel_up: 'channel', channel_down: 'channel',
};

export function RemoteProvider({ client, children }: { client?: RemoteClient; children: ReactNode }) {
  const [feedback, setFeedback] = useState<FeedbackState>({ text: 'Ready', visible: false });
  const [unsupportedDialog, setUnsupportedDialog] = useState<UnsupportedDialogState | null>(null);
  const [connection, setConnection] = useState(connectionManager.getSnapshot());
  const [appSettings, setAppSettings] = useState<AppSettings>(loadAppSettings);
  const timer = useRef<number>();

  useEffect(() => connectionManager.subscribe(() => setConnection(connectionManager.getSnapshot())), []);
  useEffect(() => saveAppSettings(appSettings), [appSettings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setAppSettings((current) => ({ ...current, ...patch }));
  }, []);
  const appSettingsContext = useMemo(() => ({ settings: appSettings, updateSettings }), [appSettings, updateSettings]);

  const autoConnectAttempted = useRef(false);
  const autoConnectInFlight = useRef(false);
  const autoConnectNeedsPermissionRetry = useRef(false);
  const attemptAutoConnect = useCallback(() => {
    if (Capacitor.getPlatform() !== 'android' || !appSettings.autoConnectLastDevice) return;
    if (autoConnectAttempted.current || autoConnectInFlight.current) return;
    const snapshot = connectionManager.getSnapshot();
    if (snapshot.status !== 'disconnected') return;
    const lastDevice = [...snapshot.savedDevices]
      .sort((a, b) => (b.lastConnectedAt ?? b.savedAt) - (a.lastConnectedAt ?? a.savedAt))[0];
    if (!lastDevice) return;

    autoConnectAttempted.current = true;
    autoConnectInFlight.current = true;
    void connectionManager.connectSaved(lastDevice.id).catch((error) => {
      // Retry only after the app returns to the foreground (for example after granting Bluetooth permission).
      autoConnectAttempted.current = false;
      autoConnectNeedsPermissionRetry.current = true;
      console.info('[PulseCast] Automatic reconnect to the last TV did not complete:', error);
    }).finally(() => {
      autoConnectInFlight.current = false;
    });
  }, [appSettings.autoConnectLastDevice]);

  useEffect(() => {
    attemptAutoConnect();
    if (Capacitor.getPlatform() !== 'android' || !appSettings.autoConnectLastDevice) return;
    const retryAfterReturningToApp = () => {
      if (document.visibilityState === 'hidden' || !autoConnectNeedsPermissionRetry.current) return;
      if (connectionManager.getSnapshot().status !== 'disconnected') return;
      autoConnectNeedsPermissionRetry.current = false;
      autoConnectAttempted.current = false;
      attemptAutoConnect();
    };
    window.addEventListener('focus', retryAfterReturningToApp);
    document.addEventListener('visibilitychange', retryAfterReturningToApp);
    return () => {
      window.removeEventListener('focus', retryAfterReturningToApp);
      document.removeEventListener('visibilitychange', retryAfterReturningToApp);
    };
  }, [attemptAutoConnect, appSettings.autoConnectLastDevice]);

  // The connection service no longer keeps the CPU awake in the background (battery), so a link can die while the
  // phone sleeps. Restore it once when the app comes back instead of leaving the user on "connection lost".
  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android' || !appSettings.autoConnectLastDevice) return;
    let hiddenAt = document.visibilityState === 'hidden' ? Date.now() : 0;
    let resumedAt = 0;
    const restore = () => {
      if (!hiddenAt || document.visibilityState !== 'visible' || autoConnectInFlight.current) return;
      if (connectionManager.getSnapshot().status !== 'disconnected') return;
      const lost = connectionManager.takeLostDevice(hiddenAt);
      if (!lost) return;
      autoConnectInFlight.current = true;
      void connectionManager.connect(lost, false).catch((error) => {
        console.info('[PulseCast] Could not restore the TV connection after returning to the app:', error);
      }).finally(() => { autoConnectInFlight.current = false; });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      resumedAt = Date.now();
      restore();
    };
    // The "connection lost" event can arrive just after the app is visible again.
    const unsubscribe = connectionManager.subscribe(() => { if (Date.now() - resumedAt < 5000) restore(); });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [appSettings.autoConnectLastDevice]);

  const show = useCallback((text: string) => {
    setFeedback({ text, visible: true });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback((state) => ({ ...state, visible: false })), FEEDBACK_MS);
  }, []);

  const activeClient = client ?? connectionManager.remoteClient;
  const isConnectionReady = client !== undefined || (connection.status === 'connected' && connection.device !== null);
  const requireConnection = (): boolean => {
    if (isConnectionReady) return true;
    setUnsupportedDialog({
      title: 'No TV connected',
      message: 'Connect to a TV first, then use the remote controls. Open the connection button at the top to select or reconnect a device.',
    });
    return false;
  };
  const supports = (capability: keyof RemoteCapabilities): boolean => activeClient.capabilities[capability];

  const actions = useMemo<Actions>(() => ({
    capabilities: activeClient.capabilities,
    unsupported: (title, message) => {
      if (!requireConnection()) return;
      setUnsupportedDialog({ title, message });
    },
    action: (action) => {
      if (!requireConnection()) return;
      const capability = ACTION_CAPABILITY[action];
      if (!supports(capability)) {
        setUnsupportedDialog({ title: `${ACTION_LABELS[action]} unavailable`, message: capabilityFallback(capability) });
        return;
      }
      activeClient.sendAction(action);
      tap();
      show(ACTION_LABELS[action]);
    },
    key: (key, label, modifiers) => {
      if (!requireConnection()) return;
      if (!supports('text')) { setUnsupportedDialog({ title: 'Text input unavailable', message: capabilityFallback('text') }); return; }
      activeClient.sendKey(key, modifiers);
      tap();
      show(`Key: ${modifiers?.ctrl ? 'Ctrl+' : ''}${label ?? key}`);
    },
    startVoice: async () => {
      if (!requireConnection()) return;
      if (!supports('voice')) { setUnsupportedDialog({ title: 'Voice search unavailable', message: 'This TV connection cannot stream microphone audio. Connect using Android TV Remote v2 on a supported Android TV / Google TV device.' }); return; }
      try { await activeClient.startVoice(); show('Listening… release the microphone button to finish'); }
      catch (error) { setUnsupportedDialog({ title: 'Could not start voice search', message: error instanceof Error ? error.message : 'Check microphone permission and try again.' }); }
    },
    stopVoice: async () => { if (requireConnection() && supports('voice')) { try { await activeClient.stopVoice(); } catch { show('Voice session ended'); } } },
    click: (button) => {
      if (!requireConnection()) return;
      if (!supports('pointer')) { setUnsupportedDialog({ title: 'Pointer control unavailable', message: capabilityFallback('pointer') }); return; }
      activeClient.click(button);
      tap();
      show(button === 'left' ? 'Left Click' : 'Right Click');
    },
    move: (dx, dy) => {
      if (isConnectionReady && supports('pointer')) activeClient.movePointer(dx, dy);
    },
    sendText: async (value) => {
      if (!requireConnection()) throw new Error('No TV is connected.');
      if (!supports('text')) { setUnsupportedDialog({ title: 'Text input unavailable', message: capabilityFallback('text') }); throw new Error('Text input is not supported by this connection.'); }
      if (!value) return;
      try {
        await activeClient.sendText(value);
        tap();
        show(`Sent ${value.length} characters`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not send text to the TV.';
        show(message);
        throw error;
      }
    },
  }), [activeClient, client, connection.status, connection.device, show]);

  return (
    <AppSettingsContext.Provider value={appSettingsContext}>
    <ActionsContext.Provider value={actions}>
      <ConnectionContext.Provider value={connection}>
        <FeedbackContext.Provider value={feedback}>
          {children}
          {unsupportedDialog && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 px-6" role="presentation" onClick={() => setUnsupportedDialog(null)}>
              <section onClick={(event) => event.stopPropagation()} role="alertdialog" aria-modal="true" aria-labelledby="unsupported-title" aria-describedby="unsupported-message" className="w-full max-w-sm rounded-2xl border border-light-outline-variant bg-light-surface p-5 shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface-container">
                <h2 id="unsupported-title" className="font-label text-title-lg text-light-on-surface dark:text-dark-on-surface">{unsupportedDialog.title}</h2>
                <p id="unsupported-message" className="mt-2 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">{unsupportedDialog.message}</p>
                <button type="button" autoFocus onClick={() => setUnsupportedDialog(null)} className="mt-5 min-h-11 w-full rounded-xl bg-light-primary px-4 font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">Got it</button>
              </section>
            </div>
          )}
        </FeedbackContext.Provider>
      </ConnectionContext.Provider>
    </ActionsContext.Provider>
    </AppSettingsContext.Provider>
  );
}

export function useRemote(): Actions {
  const context = useContext(ActionsContext);
  if (!context) throw new Error('useRemote must be used inside <RemoteProvider>');
  return context;
}

export function useFeedback(): FeedbackState {
  return useContext(FeedbackContext);
}

export function useConnection(): ConnectionSnapshot {
  return useContext(ConnectionContext);
}

export function useAppSettings(): AppSettingsContextValue {
  const context = useContext(AppSettingsContext);
  if (!context) throw new Error('useAppSettings must be used inside <RemoteProvider>');
  return context;
}

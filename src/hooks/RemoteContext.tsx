import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { tap } from '../lib/haptics';
import { ACTION_LABELS } from '../lib/remote';
import type { KeyModifiers, RemoteAction, RemoteClient, RemoteCapabilities } from '../lib/remote';
import { connectionManager } from '../lib/ConnectionManager';
import type { ConnectionSnapshot } from '../lib/ConnectionManager';

interface Actions {
  action: (action: RemoteAction) => void;
  key: (key: string, label?: string, modifiers?: KeyModifiers) => void;
  click: (button: 'left' | 'right') => void;
  move: (dx: number, dy: number) => void;
  pasteClipboard: () => Promise<void>;
}

interface FeedbackState { text: string; visible: boolean }

const ActionsContext = createContext<Actions | null>(null);
const FeedbackContext = createContext<FeedbackState>({ text: 'Ready', visible: false });
const ConnectionContext = createContext<ConnectionSnapshot>(connectionManager.getSnapshot());
const FEEDBACK_MS = 2800;

const ACTION_CAPABILITY: Record<RemoteAction, keyof RemoteCapabilities> = {
  power: 'power', back: 'dpad', forward: 'dpad', home: 'dpad', menu: 'dpad',
  input: 'input', voice: 'voice', up: 'dpad', down: 'dpad', left: 'dpad',
  right: 'dpad', ok: 'dpad', volume_up: 'volume', volume_down: 'volume',
  mute: 'volume', play_pause: 'media', rewind: 'media', fast_forward: 'media',
  channel_up: 'channel', channel_down: 'channel',
};

export function RemoteProvider({ client, children }: { client?: RemoteClient; children: ReactNode }) {
  const [feedback, setFeedback] = useState<FeedbackState>({ text: 'Ready', visible: false });
  const [connection, setConnection] = useState(connectionManager.getSnapshot());
  const timer = useRef<number>();

  useEffect(() => connectionManager.subscribe(() => setConnection(connectionManager.getSnapshot())), []);

  const show = useCallback((text: string) => {
    setFeedback({ text, visible: true });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback((state) => ({ ...state, visible: false })), FEEDBACK_MS);
  }, []);

  const activeClient = client ?? connectionManager.remoteClient;
  const supports = (capability: keyof RemoteCapabilities): boolean => activeClient.capabilities[capability];

  const actions = useMemo<Actions>(() => ({
    action: (action) => {
      const capability = ACTION_CAPABILITY[action];
      if (!supports(capability)) {
        show(`${ACTION_LABELS[action]} is not supported by this TV`);
        return;
      }
      activeClient.sendAction(action);
      tap();
      show(connection.status === 'demo' ? `Demo • ${ACTION_LABELS[action]}` : ACTION_LABELS[action]);
    },
    key: (key, label, modifiers) => {
      if (!supports('text')) { show('Text input is not supported by this TV'); return; }
      activeClient.sendKey(key, modifiers);
      tap();
      show(`Key: ${modifiers?.ctrl ? 'Ctrl+' : ''}${label ?? key}`);
    },
    click: (button) => {
      if (!supports('pointer')) { show('Pointer control is not supported by this TV'); return; }
      activeClient.click(button);
      tap();
      show(button === 'left' ? 'Left Click' : 'Right Click');
    },
    move: (dx, dy) => {
      if (supports('pointer')) activeClient.movePointer(dx, dy);
    },
    pasteClipboard: async () => {
      if (!supports('paste') || !supports('text')) { show('Text paste is not supported by this TV'); return; }
      try {
        const value = await navigator.clipboard.readText();
        if (value) activeClient.sendText(value);
        show(value ? 'Sent text to TV' : 'Clipboard is empty');
      } catch {
        show('Clipboard unavailable');
      }
      tap();
    },
  }), [activeClient, connection.status, show]);

  return (
    <ActionsContext.Provider value={actions}>
      <ConnectionContext.Provider value={connection}>
        <FeedbackContext.Provider value={feedback}>{children}</FeedbackContext.Provider>
      </ConnectionContext.Provider>
    </ActionsContext.Provider>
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

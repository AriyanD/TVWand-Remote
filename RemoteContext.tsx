import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { tap } from '../lib/haptics';
import { ACTION_LABELS, mockRemoteClient } from '../lib/remote';
import type { KeyModifiers, RemoteAction, RemoteClient } from '../lib/remote';

interface Actions {
  action: (action: RemoteAction) => void;
  key: (key: string, label?: string, modifiers?: KeyModifiers) => void;
  click: (button: 'left' | 'right') => void;
  move: (dx: number, dy: number) => void;
  pasteClipboard: () => Promise<void>;
}

interface FeedbackState {
  text: string;
  visible: boolean;
}

const ActionsContext = createContext<Actions | null>(null);
const FeedbackContext = createContext<FeedbackState>({ text: 'Ready', visible: false });

const FEEDBACK_MS = 1100;

export function RemoteProvider({
  client = mockRemoteClient,
  children,
}: {
  client?: RemoteClient;
  children: ReactNode;
}) {
  const [feedback, setFeedback] = useState<FeedbackState>({ text: 'Ready', visible: false });
  const timer = useRef<number>();

  const show = useCallback((text: string) => {
    setFeedback({ text, visible: true });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setFeedback((s) => ({ ...s, visible: false })), FEEDBACK_MS);
  }, []);

  const actions = useMemo<Actions>(
    () => ({
      action: (a) => {
        client.sendAction(a);
        tap();
        show(ACTION_LABELS[a]);
      },
      key: (k, label, modifiers) => {
        client.sendKey(k, modifiers);
        tap();
        show(`Key: ${modifiers?.ctrl ? 'Ctrl+' : ''}${label ?? k}`);
      },
      click: (button) => {
        client.click(button);
        tap();
        show(button === 'left' ? 'Left Click' : 'Right Click');
      },
      move: (dx, dy) => client.movePointer(dx, dy),
      pasteClipboard: async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (text) client.sendText(text);
          show(text ? 'Pasted to TV' : 'Clipboard is empty');
        } catch {
          show('Clipboard unavailable');
        }
        tap();
      },
    }),
    [client, show],
  );

  return (
    <ActionsContext.Provider value={actions}>
      <FeedbackContext.Provider value={feedback}>{children}</FeedbackContext.Provider>
    </ActionsContext.Provider>
  );
}

export function useRemote(): Actions {
  const ctx = useContext(ActionsContext);
  if (!ctx) throw new Error('useRemote must be used inside <RemoteProvider>');
  return ctx;
}

export function useFeedback(): FeedbackState {
  return useContext(FeedbackContext);
}

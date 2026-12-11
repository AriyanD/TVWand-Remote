import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { useHoldRepeat } from '../hooks/useHoldRepeat';
import { useConnection, useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import { LAYOUTS, LAYOUT_ORDER, SYMBOL_ROWS } from '../lib/layouts';
import type { LayoutId } from '../lib/layouts';
import { Icon } from './Icon';

type KeyVariant = 'key' | 'modifier' | 'active' | 'primary';

const KEY_BASE =
  'remote-keyboard-key aspect-square flex h-10 min-w-0 items-center justify-center rounded-sm transition-all duration-150 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';

const KEY_VARIANTS: Record<KeyVariant, string> = {
  key: 'bg-light-surface-container-highest text-light-on-surface dark:bg-dark-surface-container-highest dark:text-dark-on-surface',
  modifier:
    'border border-light-outline-variant bg-light-surface-container-high text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant',
  active: 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary',
  primary: 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary',
};

interface KeyProps {
  label: string;
  onPress: () => void;
  variant?: KeyVariant;
  grow?: number;
  repeat?: boolean;
  disabled?: boolean;
  children?: ReactNode;
  requiresText?: boolean;
}

function Key({ label, onPress, variant = 'key', grow = 1, repeat = false, disabled = false, children, requiresText = false }: KeyProps) {
  const remote = useRemote();
  const unavailable = requiresText && !remote.capabilities.text;
  const [pressed, setPressed] = useState(false);
  const pressedTimer = useRef<number>();
  const trigger = () => {
    setPressed(true);
    window.clearTimeout(pressedTimer.current);
    pressedTimer.current = window.setTimeout(() => setPressed(false), 180);
    if (unavailable) {
      remote.unsupported('Keyboard input unavailable', 'This TV connection does not accept text from the app keyboard. Use the TV on-screen keyboard or pair a keyboard directly with the TV.');
      return;
    }
    onPress();
  };
  const handlers = useHoldRepeat(trigger, repeat);

  useEffect(() => () => window.clearTimeout(pressedTimer.current), []);

  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      style={{ flex: `${grow} 1 0%` }}
      className={cx(
        KEY_BASE,
        KEY_VARIANTS[variant],
        pressed && 'scale-[0.97] ring-2 ring-accent/70 brightness-110',
        (disabled || unavailable) && 'opacity-40 grayscale cursor-not-allowed',
      )}
      {...handlers}
    >
      {children ?? <span className="font-label text-label-lg">{label}</span>}
    </button>
  );
}

const Row = ({ children, indent = false }: { children: ReactNode; indent?: boolean }) => (
  <div className={cx('flex gap-gutter-xs', indent && 'px-[5%]')}>{children}</div>
);

interface KeyboardProps { compactWhenIdle?: boolean; expanded?: boolean; onActivate?: () => void }

export function Keyboard({ compactWhenIdle = false, expanded = false, onActivate }: KeyboardProps = {}) {
  const compact = compactWhenIdle && !expanded;
  const remote = useRemote();
  const connection = useConnection();
  const connected = connection.status === 'connected';
  const [layoutId, setLayoutId] = useState<LayoutId>('en');
  const [shift, setShift] = useState(true);
  const [ctrl, setCtrl] = useState(false);
  const [symbols, setSymbols] = useState(false);
  const [textDraft, setTextDraft] = useState('');
  const [sendingText, setSendingText] = useState(false);

  const layout = LAYOUTS[layoutId];
  const rows = symbols ? SYMBOL_ROWS : layout.rows;
  const useCase = !symbols && layout.hasCase;

  const send = (key: string, label?: string) => {
    remote.key(key, label, ctrl ? { ctrl: true } : undefined);
    if (ctrl) setCtrl(false);
  };

  const renderChar = (ch: string) => {
    const shown = useCase ? (shift ? ch.toUpperCase() : ch.toLowerCase()) : ch;
    return <Key key={ch} label={shown} requiresText onPress={() => send(shown)} />;
  };

  const submitText = async () => {
    const value = textDraft;
    if (!value.length || sendingText) return;
    setSendingText(true);
    try {
      await remote.sendText(value);
      setTextDraft('');
    } catch {
      // The remote context displays the native transport error.
    } finally {
      setSendingText(false);
    }
  };

  const cycleLayout = () => {
    const next = LAYOUT_ORDER[(LAYOUT_ORDER.indexOf(layoutId) + 1) % LAYOUT_ORDER.length];
    setLayoutId(next);
    setSymbols(false);
  };

  return (
    <footer
      aria-label="Keyboard"
      onPointerDownCapture={onActivate}
      onFocusCapture={onActivate}
      className={cx('remote-keyboard flex shrink-0 flex-col gap-1 rounded-lg border border-light-outline-variant bg-light-surface-container p-1.5 dark:border-dark-outline-variant dark:bg-dark-surface-container', compact ? 'remote-keyboard-compact' : 'remote-keyboard-expanded')}
    >
      <div className="flex min-w-0 items-stretch gap-1.5">
        <textarea
          aria-label="Text to send to TV"
          value={textDraft}
          onChange={(event) => setTextDraft(event.target.value.slice(0, 512))}
          placeholder={!connected ? 'Connect to a TV to send text…' : remote.capabilities.text ? 'Paste text here to send to TV…' : 'Text input unavailable'}
          disabled={(connected && !remote.capabilities.text) || sendingText}
          rows={compact ? 1 : 2}
          maxLength={512}
          className="keyboard-paste-field min-h-10 min-w-0 flex-1 resize-none rounded-md border border-light-outline-variant bg-light-surface-container-highest px-2 py-1.5 font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant/60 focus:border-accent focus:outline-none disabled:opacity-40 dark:border-dark-outline-variant dark:bg-dark-surface-container-highest dark:text-dark-on-surface"
        />
        <button
          type="button"
          onClick={() => void submitText()}
          disabled={(connected && !remote.capabilities.text) || !textDraft.length || sendingText}
          className="min-w-[58px] rounded-md bg-light-primary px-2 font-label text-label-sm text-light-on-primary disabled:cursor-not-allowed disabled:opacity-40 dark:bg-dark-primary dark:text-dark-on-primary"
          aria-label="Send text to TV"
        >
          {sendingText ? '…' : 'Send'}
        </button>
      </div>
      <Row>{layout.numbers.map(renderChar)}</Row>
      <Row>{rows[0].map(renderChar)}</Row>
      <Row indent={rows[1].length <= 9}>{rows[1].map(renderChar)}</Row>
      <Row>
        <Key
          label="Shift"
          variant={shift && useCase ? 'active' : 'modifier'}
          grow={1.4}
          disabled={!useCase}
          onPress={() => setShift((s) => !s)}
        >
          <Icon name="shift" size={18} />
        </Key>
        {rows[2].map(renderChar)}
        <Key label="Backspace" requiresText variant="modifier" grow={1.4} repeat onPress={() => send('Backspace', 'Backspace')}>
          <Icon name="backspace" size={18} />
        </Key>
      </Row>
      <Row>
        <Key label="Ctrl" variant={ctrl ? 'active' : 'modifier'} grow={1.1} onPress={() => setCtrl((c) => !c)}>
          <span className="font-label text-label-sm">CTRL</span>
        </Key>
        <Key label={symbols ? 'Letters' : 'Symbols'} variant="modifier" grow={1.1} onPress={() => setSymbols((s) => !s)}>
          <span className="font-label text-label-sm">{symbols ? 'ABC' : '?123'}</span>
        </Key>
        <Key label={`Switch language (${layoutId.toUpperCase()})`} variant="modifier" grow={1.1} onPress={cycleLayout}>
          <Icon name="language" size={18} />
        </Key>
        <Key label="Space" requiresText grow={3} onPress={() => send(' ', 'Space')}>
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">SPACE</span>
        </Key>
        <Key label="," requiresText onPress={() => send(',')} />
        <Key label="." requiresText onPress={() => send('.')} />
        <Key label="Enter" requiresText variant="primary" grow={1.5} onPress={() => send('Enter', 'Enter')}>
          <Icon name="keyboard_return" size={20} />
        </Key>
      </Row>
    </footer>
  );
}

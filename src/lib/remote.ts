/**
 * Transport-agnostic remote API.
 * The UI only talks to `RemoteClient`; later you can implement it for
 * Android TV (Remote v2), Samsung/LG WebSocket, Roku ECP, ADB, etc.
 */
export type RemoteAction =
  | 'power'
  | 'back'
  | 'forward'
  | 'home'
  | 'menu'
  | 'input'
  | 'voice'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'ok'
  | 'volume_up'
  | 'volume_down'
  | 'mute'
  | 'play_pause'
  | 'rewind'
  | 'fast_forward'
  | 'channel_up'
  | 'channel_down';

export interface KeyModifiers {
  ctrl?: boolean;
}

export interface RemoteClient {
  sendAction(action: RemoteAction): void;
  /** A single character, or 'Backspace' | 'Enter' | 'Space'. */
  sendKey(key: string, modifiers?: KeyModifiers): void;
  sendText(text: string): void;
  movePointer(dx: number, dy: number): void;
  click(button: 'left' | 'right'): void;
}

export const ACTION_LABELS: Record<RemoteAction, string> = {
  power: 'TV: Power',
  back: 'TV: Back',
  forward: 'TV: Forward',
  home: 'TV: Home',
  menu: 'TV: Menu',
  input: 'TV: Input',
  voice: 'Voice search',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  ok: 'OK',
  volume_up: 'Volume +',
  volume_down: 'Volume -',
  mute: 'Mute',
  play_pause: 'Play / Pause',
  rewind: 'Rewind',
  fast_forward: 'Fast forward',
  channel_up: 'Channel +',
  channel_down: 'Channel -',
};

/** Placeholder client: just logs. Replace with a real implementation later. */
export const mockRemoteClient: RemoteClient = {
  sendAction: (a) => console.debug('[remote] action', a),
  sendKey: (k, m) => console.debug('[remote] key', k, m),
  sendText: (t) => console.debug('[remote] text', t),
  movePointer: () => undefined,
  click: (b) => console.debug('[remote] click', b),
};

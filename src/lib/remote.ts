/**
 * Transport-agnostic TV remote contract.
 * UI components depend only on this API; protocol-specific code lives in src/drivers.
 */
export type RemoteAction =
  | 'power' | 'back' | 'forward' | 'home' | 'menu' | 'input' | 'voice'
  | 'up' | 'down' | 'left' | 'right' | 'ok'
  | 'volume_up' | 'volume_down' | 'mute'
  | 'play_pause' | 'rewind' | 'fast_forward'
  | 'channel_up' | 'channel_down';

export interface KeyModifiers {
  ctrl?: boolean;
  shift?: boolean;
  alt?: boolean;
}

export interface RemoteCapabilities {
  dpad: boolean;
  volume: boolean;
  channel: boolean;
  media: boolean;
  pointer: boolean;
  text: boolean;
  power: boolean;
  voice: boolean;
  input: boolean;
  paste: boolean;
}

export const NO_CAPABILITIES: RemoteCapabilities = {
  dpad: false, volume: false, channel: false, media: false, pointer: false,
  text: false, power: false, voice: false, input: false, paste: false,
};

export interface RemoteClient {
  readonly capabilities: RemoteCapabilities;
  sendAction(action: RemoteAction): void;
  /** A single character, or 'Backspace' | 'Enter' | 'Space'. */
  sendKey(key: string, modifiers?: KeyModifiers): void;
  sendText(text: string): Promise<void>;
  movePointer(dx: number, dy: number): void;
  click(button: 'left' | 'right'): void;
  startVoice(): Promise<void>;
  stopVoice(): Promise<void>;
}

export const ACTION_LABELS: Record<RemoteAction, string> = {
  power: 'TV: Power', back: 'TV: Back', forward: 'TV: Forward', home: 'TV: Home',
  menu: 'TV: Menu', input: 'TV: Input', voice: 'Voice search',
  up: 'Up', down: 'Down', left: 'Left', right: 'Right', ok: 'OK',
  volume_up: 'Volume +', volume_down: 'Volume -', mute: 'Mute',
  play_pause: 'Play / Pause', rewind: 'Rewind', fast_forward: 'Fast forward',
  channel_up: 'Channel +', channel_down: 'Channel -',
};

const DEMO_CAPABILITIES: RemoteCapabilities = {
  dpad: true, volume: true, channel: true, media: true, pointer: true,
  text: true, power: true, voice: true, input: true, paste: true,
};

/** Explicit demo client. It never claims to control a physical TV. */
export const mockRemoteClient: RemoteClient = {
  capabilities: DEMO_CAPABILITIES,
  sendAction: (action) => console.debug('[PulseCast demo] action', action),
  sendKey: (key, modifiers) => console.debug('[PulseCast demo] key', key, modifiers),
  sendText: async (value) => { console.debug('[PulseCast demo] text', value); },
  movePointer: (dx, dy) => console.debug('[PulseCast demo] pointer', { dx, dy }),
  click: (button) => console.debug('[PulseCast demo] click', button),
  startVoice: async () => { console.debug('[PulseCast demo] voice start'); },
  stopVoice: async () => { console.debug('[PulseCast demo] voice stop'); },
};

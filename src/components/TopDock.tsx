import { useRef } from 'react';
import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';
import { Icon } from './Icon';

/** Navigation and TV-system shortcuts. Voice is shown only when this connection can stream phone audio. */
export function TopDock() {
  const remote = useRemote();
  const voiceHeld = useRef(false);
  const voiceReady = useRef(false);
  const voiceStart = useRef<Promise<void> | null>(null);

  const handleVoiceDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (voiceHeld.current) return;
    voiceHeld.current = true;
    voiceReady.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    const pending = remote.startVoice();
    voiceStart.current = pending;
    void pending.finally(() => {
      voiceReady.current = true;
      if (!voiceHeld.current) {
        voiceReady.current = false;
        voiceStart.current = null;
        void remote.stopVoice();
      }
    });
  };

  const handleVoiceRelease = () => {
    if (!voiceHeld.current) return;
    voiceHeld.current = false;
    if (voiceReady.current) {
      voiceReady.current = false;
      voiceStart.current = null;
      void remote.stopVoice();
    }
  };

  return (
    <nav
      aria-label="TV quick controls"
      className={`grid ${remote.capabilities.voice ? "grid-cols-5" : "grid-cols-4"} items-center gap-1 rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container`}
    >
      <IconButton icon="arrow_back" label="Back" capability="dpad" onPress={() => remote.action('back')} className="h-10 w-full" />
      <IconButton icon="home" label="Home" capability="dpad" onPress={() => remote.action('home')} className="h-10 w-full" />
      <IconButton icon="menu" label="Menu" capability="dpad" onPress={() => remote.action('menu')} className="h-10 w-full" />
      <IconButton icon="input" label="Input source" capability="input" onPress={() => remote.action('input')} className="h-10 w-full" />
      {remote.capabilities.voice ? (
        <button
          type="button"
          aria-label="Hold to speak"
          title="Hold to speak"
          onPointerDown={handleVoiceDown}
          onPointerUp={handleVoiceRelease}
          onPointerCancel={handleVoiceRelease}
          onLostPointerCapture={handleVoiceRelease}
          onContextMenu={(event) => event.preventDefault()}
          className="flex h-10 w-full items-center justify-center rounded-md border border-light-outline-variant bg-light-primary text-light-on-primary transition-transform active:scale-95 dark:border-dark-outline-variant dark:bg-dark-primary dark:text-dark-on-primary"
        >
          <Icon name="mic" size={20} />
        </button>
      ) : null}
    </nav>
  );
}

import { useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';
import { Icon } from './Icon';
import { DonateDialog } from './DonateDialog';

/** Navigation and TV-system shortcuts. Voice is shown only when this connection can stream phone audio. */
export function TopDock() {
  const remote = useRemote();
  const [donateOpen, setDonateOpen] = useState(false);
  const voiceHeld = useRef(false);
  const voiceReady = useRef(false);

  const handleVoiceDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (voiceHeld.current) return;
    voiceHeld.current = true;
    voiceReady.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    const pending = remote.startVoice();
    void pending.finally(() => {
      voiceReady.current = true;
      if (!voiceHeld.current) {
        voiceReady.current = false;
        void remote.stopVoice();
      }
    });
  };

  const handleVoiceRelease = () => {
    if (!voiceHeld.current) return;
    voiceHeld.current = false;
    if (voiceReady.current) {
      voiceReady.current = false;
      void remote.stopVoice();
    }
  };

  return (
    <>
      <nav
        aria-label="TV quick controls"
        className={`remote-top-dock grid ${remote.capabilities.voice ? 'grid-cols-6' : 'grid-cols-5'} items-center gap-1 rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container`}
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
        <button
          type="button"
          aria-label="Donate"
          title="Donate"
          onClick={() => setDonateOpen(true)}
          className="flex h-10 w-full items-center justify-center gap-1 rounded-md border border-pink-500/30 bg-pink-500/10 px-1 text-pink-600 transition-colors hover:bg-pink-500/20 active:scale-95 dark:text-pink-300"
        >
          <Icon name="favorite" size={15} />
          <span className="font-label text-[10px] leading-none">Donate</span>
        </button>
      </nav>
      <DonateDialog open={donateOpen} onClose={() => setDonateOpen(false)} />
    </>
  );
}

import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';
import { Icon } from './Icon';

/** Navigation and TV-system shortcuts. Voice is shown only when this connection can stream phone audio. */
export function TopDock() {
  const remote = useRemote();

  return (
    <nav
      aria-label="TV quick controls"
      className="grid grid-cols-5 items-center gap-1 rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container"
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
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            void remote.startVoice();
          }}
          onPointerUp={() => { void remote.stopVoice(); }}
          onPointerCancel={() => { void remote.stopVoice(); }}
          onLostPointerCapture={() => { void remote.stopVoice(); }}
          onContextMenu={(event) => event.preventDefault()}
          className="flex h-10 w-full items-center justify-center rounded-md border border-light-outline-variant bg-light-primary text-light-on-primary transition-transform active:scale-95 dark:border-dark-outline-variant dark:bg-dark-primary dark:text-dark-on-primary"
        >
          <Icon name="mic" size={20} />
        </button>
      ) : (
        <div className="flex h-10 w-full items-center justify-center rounded-md border border-light-outline-variant bg-light-surface-container-high text-light-on-surface-variant opacity-35 dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-on-surface-variant" aria-label="Voice unavailable on this connection" title="Voice requires Android TV Remote v2">
          <Icon name="mic-off" size={20} />
        </div>
      )}
    </nav>
  );
}

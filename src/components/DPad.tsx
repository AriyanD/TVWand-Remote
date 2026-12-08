import { useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import type { RemoteAction } from '../lib/remote';
import { IconButton } from './IconButton';
import { Icon } from './Icon';

const VOICE_FALLBACK = 'Voice search is not available through the current TV connection. Use the microphone button on your physical TV remote to start voice search.';

const ARROW_CELL =
  'flex items-center justify-center rounded-full text-light-on-surface transition-transform duration-key-press ease-key-press active:scale-90 active:bg-light-surface-container-highest focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent dark:text-dark-on-surface dark:active:bg-dark-surface-container-highest';

/** Navigation pad with compact, adjacent volume and channel rockers. */
export function DPad() {
  const remote = useRemote();

  const arrow = (action: RemoteAction, icon: string, label: string, position: string) => (
    <IconButton
      icon={icon}
      iconSize={22}
      label={label}
      repeat
      capability="dpad"
      onPress={() => remote.action(action)}
      className={cx(
        ARROW_CELL,
        '!rounded-full !border-0 !bg-transparent hover:!bg-transparent',
        position,
      )}
    />
  );

  return (
    <section
      aria-label="Navigation, volume and channel controls"
      className="grid w-full grid-cols-[48px_minmax(112px,1.3fr)_minmax(96px,1.2fr)] items-center gap-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container p-1.5 dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <IconButton icon="menu" iconSize={18} label="Menu" capability="dpad" onPress={() => remote.action('menu')} className="h-8 w-full" />
        <IconButton icon="input" iconSize={18} label="Input source" capability="input" onPress={() => remote.action('input')} className="h-8 w-full" />
        <button
          type="button"
          aria-label="Hold to speak"
          title={remote.capabilities.voice ? 'Hold to speak' : VOICE_FALLBACK}
          onPointerDown={(event) => { if (!remote.capabilities.voice) { remote.unsupported('Voice search unavailable', VOICE_FALLBACK); return; } event.currentTarget.setPointerCapture(event.pointerId); void remote.startVoice(); }}
          onPointerUp={() => { void remote.stopVoice(); }}
          onPointerCancel={() => { void remote.stopVoice(); }}
          onLostPointerCapture={() => { void remote.stopVoice(); }}
          onContextMenu={(event) => event.preventDefault()}
          className={cx("flex h-8 w-full items-center justify-center rounded-lg bg-light-primary text-light-on-primary active:scale-95 dark:bg-dark-primary dark:text-dark-on-primary", !remote.capabilities.voice && "cursor-not-allowed opacity-40 grayscale")}
        >
          <Icon name="mic" size={18} />
        </button>
      </div>

      <div className="grid h-[112px] w-[112px] max-w-full grid-cols-3 grid-rows-3 justify-self-center rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
        {arrow('up', 'keyboard_arrow_up', 'Up', 'col-start-2 row-start-1')}
        {arrow('left', 'keyboard_arrow_left', 'Left', 'col-start-1 row-start-2')}
        <IconButton
          label="OK"
          capability="dpad"
          variant="filled"
          onPress={() => remote.action('ok')}
          className="col-start-2 row-start-2 !rounded-full"
        >
          <span className="font-label text-label-lg">OK</span>
        </IconButton>
        {arrow('right', 'keyboard_arrow_right', 'Right', 'col-start-3 row-start-2')}
        {arrow('down', 'keyboard_arrow_down', 'Down', 'col-start-2 row-start-3')}
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-1">
        <div className="flex min-w-0 flex-col gap-1">
          <IconButton icon="volume_up" iconSize={18} label="Volume up" capability="volume" repeat onPress={() => remote.action('volume_up')} className="h-8 w-full" />
          <IconButton icon="volume_off" iconSize={16} label="Mute" capability="volume" onPress={() => remote.action('mute')} className="h-8 w-full" />
          <IconButton icon="volume_down" iconSize={18} label="Volume down" capability="volume" repeat onPress={() => remote.action('volume_down')} className="h-8 w-full" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <IconButton icon="keyboard_arrow_up" iconSize={20} label="Channel up" capability="channel" repeat onPress={() => remote.action('channel_up')} className="h-8 w-full" />
          <div className="flex h-8 items-center justify-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">CH</div>
          <IconButton icon="keyboard_arrow_down" iconSize={20} label="Channel down" capability="channel" repeat onPress={() => remote.action('channel_down')} className="h-8 w-full" />
        </div>
      </div>
    </section>
  );
}

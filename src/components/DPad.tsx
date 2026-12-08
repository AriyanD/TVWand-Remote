import { useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import type { RemoteAction } from '../lib/remote';
import { IconButton } from './IconButton';

const ARROW_CELL =
  'flex items-center justify-center rounded-full text-light-on-surface transition-transform duration-key-press ease-key-press active:scale-90 active:bg-light-surface-container-highest focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent dark:text-dark-on-surface dark:active:bg-dark-surface-container-highest';

/** Navigation pad with compact, adjacent volume and channel rockers. */
export function DPad() {
  const remote = useRemote();

  const arrow = (action: RemoteAction, icon: string, label: string, position: string) => (
    <IconButton
      icon={icon}
      iconSize={24}
      label={label}
      repeat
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
      className="grid w-full grid-cols-[minmax(54px,0.72fr)_minmax(112px,1.3fr)_minmax(108px,1.2fr)] items-center gap-2 rounded-lg border border-light-outline-variant bg-light-surface-container p-2 dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        <IconButton icon="menu" iconSize={18} label="Menu" onPress={() => remote.action('menu')} className="h-8 w-full" />
        <IconButton icon="input" iconSize={18} label="Input source" onPress={() => remote.action('input')} className="h-8 w-full" />
        <IconButton icon="mic" iconSize={18} label="Voice search" variant="accent" onPress={() => remote.action('voice')} className="h-8 w-full" />
      </div>

      <div className="grid h-[124px] w-[124px] max-w-full grid-cols-3 grid-rows-3 justify-self-center rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
        {arrow('up', 'keyboard_arrow_up', 'Up', 'col-start-2 row-start-1')}
        {arrow('left', 'keyboard_arrow_left', 'Left', 'col-start-1 row-start-2')}
        <IconButton
          label="OK"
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
          <IconButton icon="volume_up" iconSize={18} label="Volume up" repeat onPress={() => remote.action('volume_up')} className="h-8 w-full" />
          <IconButton icon="volume_off" iconSize={16} label="Mute" onPress={() => remote.action('mute')} className="h-8 w-full" />
          <IconButton icon="volume_down" iconSize={18} label="Volume down" repeat onPress={() => remote.action('volume_down')} className="h-8 w-full" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <IconButton icon="keyboard_arrow_up" iconSize={20} label="Channel up" repeat onPress={() => remote.action('channel_up')} className="h-8 w-full" />
          <div className="flex h-8 items-center justify-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">CH</div>
          <IconButton icon="keyboard_arrow_down" iconSize={20} label="Channel down" repeat onPress={() => remote.action('channel_down')} className="h-8 w-full" />
        </div>
      </div>
    </section>
  );
}

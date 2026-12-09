import { useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import type { RemoteAction } from '../lib/remote';
import { IconButton } from './IconButton';

const ARROW_CELL =
  'flex items-center justify-center rounded-full text-light-on-surface transition-transform duration-key-press ease-key-press active:scale-90 active:bg-light-surface-container-highest focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent dark:text-dark-on-surface dark:active:bg-dark-surface-container-highest';

/** Centered navigation pad with dedicated volume/channel rockers and a separate mute key. */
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
      className={cx(ARROW_CELL, '!rounded-full !border-0 !bg-transparent hover:!bg-transparent', position)}
    />
  );

  return (
    <section
      aria-label="Navigation, volume and channel controls"
      className="grid w-full grid-cols-[minmax(42px,.72fr)_minmax(62px,1fr)_minmax(136px,2.2fr)_minmax(62px,1fr)] items-center gap-1 rounded-lg border border-light-outline-variant bg-light-surface-container p-1.5 dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <IconButton
        icon="volume_off"
        iconSize={20}
        label="Mute"
        capability="volume"
        onPress={() => remote.action('mute')}
        className="aspect-square w-full max-w-[58px] justify-self-center"
      />

      <div className="flex min-w-0 flex-col gap-1.5">
        <IconButton icon="volume_up" iconSize={20} label="Volume up" capability="volume" repeat onPress={() => remote.action('volume_up')} className="h-[68px] w-full" />
        <IconButton icon="volume_down" iconSize={20} label="Volume down" capability="volume" repeat onPress={() => remote.action('volume_down')} className="h-[68px] w-full" />
      </div>

      <div className="grid aspect-square w-full max-w-[176px] grid-cols-3 grid-rows-3 justify-self-center rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
        {arrow('up', 'keyboard_arrow_up', 'Up', 'col-start-2 row-start-1')}
        {arrow('left', 'keyboard_arrow_left', 'Left', 'col-start-1 row-start-2')}
        <IconButton label="OK" capability="dpad" variant="filled" onPress={() => remote.action('ok')} className="col-start-2 row-start-2 !rounded-full">
          <span className="font-label text-label-lg">OK</span>
        </IconButton>
        {arrow('right', 'keyboard_arrow_right', 'Right', 'col-start-3 row-start-2')}
        {arrow('down', 'keyboard_arrow_down', 'Down', 'col-start-2 row-start-3')}
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <IconButton icon="keyboard_arrow_up" iconSize={22} label="Channel up" capability="channel" repeat onPress={() => remote.action('channel_up')} className="h-[68px] w-full" />
        <IconButton icon="keyboard_arrow_down" iconSize={22} label="Channel down" capability="channel" repeat onPress={() => remote.action('channel_down')} className="h-[68px] w-full" />
      </div>
    </section>
  );
}

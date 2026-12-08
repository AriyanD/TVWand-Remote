import { useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import type { RemoteAction } from '../lib/remote';
import { IconButton } from './IconButton';

const ARROW_CELL =
  'flex items-center justify-center rounded-full text-light-on-surface transition-transform duration-key-press ease-key-press active:scale-90 active:bg-light-surface-container-highest focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent dark:text-dark-on-surface dark:active:bg-dark-surface-container-highest';

/**
 * NEW (not in the Stitch design): navigation pad + OK, Menu / Input / Voice
 * on the left and a channel rocker on the right. Fills the empty area
 * above the media row.
 */
export function DPad() {
  const remote = useRemote();

  const arrow = (action: RemoteAction, icon: string, label: string, position: string) => (
    <IconButton
      icon={icon}
      iconSize={26}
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
      aria-label="Navigation"
      className="grid w-full grid-cols-[1fr_auto_1fr] items-center gap-gutter-md rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      {/* Left: Menu / Input / Voice */}
      <div className="flex flex-col gap-gutter-sm">
        <IconButton icon="menu" label="Menu" onPress={() => remote.action('menu')} className="h-10 w-full" />
        <IconButton icon="input" label="Input source" onPress={() => remote.action('input')} className="h-10 w-full" />
        <IconButton
          icon="mic"
          label="Voice search"
          variant="accent"
          onPress={() => remote.action('voice')}
          className="h-10 w-full"
        />
      </div>

      {/* Center: D-pad */}
      <div className="grid h-[144px] w-[144px] grid-cols-3 grid-rows-3 rounded-full border border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high">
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

      {/* Right: channel rocker */}
      <div className="flex flex-col gap-gutter-sm">
        <IconButton
          icon="keyboard_arrow_up"
          label="Channel up"
          repeat
          onPress={() => remote.action('channel_up')}
          className="h-10 w-full"
        />
        <div className="flex h-10 items-center justify-center font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
          CH
        </div>
        <IconButton
          icon="keyboard_arrow_down"
          label="Channel down"
          repeat
          onPress={() => remote.action('channel_down')}
          className="h-10 w-full"
        />
      </div>
    </section>
  );
}

import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Power, volume, mute, transport (rewind / play-pause / fast-forward). */
export function MediaControls() {
  const remote = useRemote();
  const btn = 'h-11 w-full';

  return (
    <section
      aria-label="TV media and volume controls"
      className="grid grid-cols-7 gap-gutter-xs rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <IconButton icon="power_settings_new" label="Power" variant="danger" onPress={() => remote.action('power')} className={btn} />
      <IconButton icon="volume_down" label="Volume down" repeat onPress={() => remote.action('volume_down')} className={btn} />
      <IconButton icon="volume_off" label="Mute" onPress={() => remote.action('mute')} className={btn} />
      <IconButton icon="volume_up" label="Volume up" repeat onPress={() => remote.action('volume_up')} className={btn} />
      <IconButton icon="fast_rewind" label="Rewind" onPress={() => remote.action('rewind')} className={btn} />
      <IconButton icon="play_arrow" label="Play or pause" variant="accent" onPress={() => remote.action('play_pause')} className={btn} />
      <IconButton icon="fast_forward" label="Fast forward" onPress={() => remote.action('fast_forward')} className={btn} />
    </section>
  );
}

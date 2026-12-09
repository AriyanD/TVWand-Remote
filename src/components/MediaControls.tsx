import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Power and media transport controls; volume now sits beside the channel rocker. */
export function MediaControls() {
  const remote = useRemote();
  const btn = 'remote-media-control h-9 w-full';

  return (
    <section
      aria-label="TV power and media controls"
      className="remote-media-controls grid grid-cols-4 gap-gutter-xs rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <IconButton icon="power_settings_new" label="Power" capability="power" variant="danger" onPress={() => remote.action('power')} className={btn} />
      <IconButton icon="fast_rewind" label="Rewind" capability="media" onPress={() => remote.action('rewind')} className={btn} />
      <IconButton icon="play_arrow" label="Play or pause" capability="media" variant="accent" onPress={() => remote.action('play_pause')} className={btn} />
      <IconButton icon="fast_forward" label="Fast forward" capability="media" onPress={() => remote.action('fast_forward')} className={btn} />
    </section>
  );
}

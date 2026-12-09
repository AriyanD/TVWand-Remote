import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Back, Forward and Home quick controls. */
export function TopDock() {
  const remote = useRemote();

  return (
    <nav
      aria-label="TV quick controls"
      className="grid grid-cols-3 items-center gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container"
    >
      <IconButton icon="arrow_back" label="Back" capability="dpad" onPress={() => remote.action('back')} className="h-10 w-10" />
      <IconButton
        icon="arrow_forward"
        label="Forward"
        capability="dpad"
        onPress={() => remote.action('forward')}
        className="h-10 w-10"
      />
      <IconButton icon="home" label="Home" capability="dpad" onPress={() => remote.action('home')} className="h-10 w-10" />

    </nav>
  );
}

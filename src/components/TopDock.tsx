import { useRemote } from '../hooks/RemoteContext';
import { IconButton } from './IconButton';

/** Back, Forward, Home and Paste Clipboard. */
export function TopDock() {
  const remote = useRemote();

  return (
    <nav
      aria-label="TV quick controls"
      className="grid grid-cols-[auto_auto_auto_1fr] items-center gap-gutter-sm rounded-lg border border-light-outline-variant bg-light-surface-container p-gutter-sm dark:border-dark-outline-variant dark:bg-dark-surface-container"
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
      <IconButton
        icon="content_paste"
        iconSize={18}
        label="Paste Clipboard"
        capability="paste"
        variant="secondary"
        onPress={() => void remote.pasteClipboard()}
        className="h-10 gap-gutter-xs px-gutter-md"
      >
        <span className="font-label text-label-lg">Paste Clipboard</span>
      </IconButton>
    </nav>
  );
}

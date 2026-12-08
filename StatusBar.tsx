import { cx } from '../lib/cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';

interface StatusBarProps {
  tvName?: string;
  connectionLabel?: string;
  connected?: boolean;
  onOpenSettings?: () => void;
}

/** Connection status strip (TV name + state) with the cast/settings button. */
export function StatusBar({
  tvName = 'Living Room TV',
  connectionLabel = 'Connected • Wi-Fi',
  connected = true,
  onOpenSettings = () => undefined,
}: StatusBarProps) {
  return (
    <div className="flex items-center justify-between px-gutter-xs">
      <div className="flex items-center gap-gutter-sm">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-light-outline-variant bg-light-surface-container-high text-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-primary">
          <Icon name="tv" size={16} />
        </span>
        <div className="flex flex-col">
          <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">
            {tvName}
          </span>
          <div className="flex items-center gap-gutter-xs">
            <span
              className={cx(
                'h-2 w-2 rounded-full',
                connected ? 'bg-success' : 'bg-light-outline dark:bg-dark-outline',
              )}
            />
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {connectionLabel}
            </span>
          </div>
        </div>
      </div>

      <IconButton
        icon="cast_connected"
        iconSize={18}
        label="TV connection settings"
        onPress={onOpenSettings}
        className="h-10 w-10"
      />
    </div>
  );
}

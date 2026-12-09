import { useState } from 'react';
import { cx } from '../lib/cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { DonateDialog } from './DonateDialog';

interface StatusBarProps {
  tvName?: string;
  connectionLabel?: string;
  connected?: boolean;
  onOpenSettings?: () => void;
}

export function StatusBar({
  tvName = 'Demo mode',
  connectionLabel = 'Not connected to a TV',
  connected = false,
  onOpenSettings = () => undefined,
}: StatusBarProps) {
  const [donateOpen, setDonateOpen] = useState(false);

  return (
    <>
      <div className="remote-status-bar flex items-center justify-between px-gutter-xs">
        <div className="flex items-center gap-gutter-sm">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-light-outline-variant bg-light-surface-container-high text-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-primary">
            <Icon name="tv" size={16} />
          </span>
          <div className="flex flex-col">
            <span className="font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">{tvName}</span>
            <div className="flex items-center gap-gutter-xs">
              <span className={cx('h-2 w-2 rounded-full', connected ? 'bg-success' : 'bg-light-outline dark:bg-dark-outline')} />
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{connectionLabel}</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Donate"
            title="Donate"
            onClick={() => setDonateOpen(true)}
            className="flex h-10 min-w-[78px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-pink-500/30 bg-pink-500/10 px-3 text-pink-600 transition-colors hover:bg-pink-500/20 active:scale-95 dark:text-pink-300"
          >
            <Icon name="favorite" size={15} />
            <span className="font-label text-[10px] leading-none">Donate</span>
          </button>
          <IconButton icon="cast_connected" iconSize={18} label="TV connection settings" onPress={onOpenSettings} className="h-10 w-10 shrink-0" />
        </div>
      </div>
      <DonateDialog open={donateOpen} onClose={() => setDonateOpen(false)} />
    </>
  );
}

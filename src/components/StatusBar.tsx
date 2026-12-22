import { useState } from 'react';
import { cx } from '../lib/cx';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { DonateDialog } from './DonateDialog';
import { UpdateDialog } from './UpdateDialog';

interface StatusBarProps {
  tvName?: string;
  connectionLabel?: string;
  connected?: boolean;
  linkState?: 'connected' | 'connecting' | 'disconnected';
  onOpenConnection?: () => void;
  onOpenSettings?: () => void;
}

export function StatusBar({
  tvName = 'Demo mode',
  connectionLabel = 'Not connected to a TV',
  connected = false,
  linkState = 'disconnected',
  onOpenConnection = () => undefined,
  onOpenSettings = () => undefined,
}: StatusBarProps) {
  const [donateOpen, setDonateOpen] = useState(false);
  const [updateOpen, setUpdateOpen] = useState(false);

  return (
    <>
      <div className="remote-status-bar flex items-center justify-between px-gutter-xs">
        <div className="flex min-w-0 items-center gap-gutter-sm">
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-light-outline-variant bg-light-surface-container-high text-light-primary dark:border-dark-outline-variant dark:bg-dark-surface-container-high dark:text-dark-primary">
            <Icon name="tv" size={16} />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-headline text-title-sm text-light-on-surface dark:text-dark-on-surface">{tvName}</span>
            <div className="flex items-center gap-gutter-xs">
              <span className={cx('h-2 w-2 shrink-0 rounded-full', connected ? 'bg-success' : 'bg-light-outline dark:bg-dark-outline')} />
              <span className="truncate font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{connectionLabel}</span>
            </div>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5">
          <button type="button" aria-label="Donate" title="Donate" onClick={() => setDonateOpen(true)} className="flex h-10 min-w-[68px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-pink-500/30 bg-pink-500/10 px-2 text-pink-600 transition-colors hover:bg-pink-500/20 active:scale-95 dark:text-pink-300">
            <Icon name="favorite" size={15} /><span className="font-label text-[10px] leading-none">Donate</span>
          </button>
          <button type="button" aria-label="Check for updates" title="Check for updates" onClick={() => setUpdateOpen(true)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-light-primary/30 bg-light-primary/10 text-light-primary transition-colors hover:bg-light-primary/20 active:scale-95 dark:border-dark-primary/30 dark:bg-dark-primary/10 dark:text-dark-primary">
            <Icon name="download" size={18} />
          </button>
          <button
            type="button"
            aria-label={`Connect to a TV (${linkState})`}
            title="Connect to a TV"
            onClick={onOpenConnection}
            className={cx(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition-colors active:scale-95',
              linkState === 'connected' && 'border-green-500 bg-green-500/15 text-green-500',
              linkState === 'connecting' && 'conn-blink border-amber-500 bg-amber-500/15 text-amber-500',
              linkState === 'disconnected' && 'conn-blink border-red-500 bg-red-500/15 text-red-500',
            )}
          >
            <Icon name="connected_tv" size={20} />
          </button>
          <IconButton icon="settings" iconSize={18} label="App settings" onPress={onOpenSettings} className="h-10 w-10 shrink-0" />
        </div>
      </div>
      <DonateDialog open={donateOpen} onClose={() => setDonateOpen(false)} />
      <UpdateDialog open={updateOpen} onClose={() => setUpdateOpen(false)} />
    </>
  );
}

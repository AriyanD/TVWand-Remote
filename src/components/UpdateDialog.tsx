import { useCallback, useEffect, useState } from 'react';
import { Icon } from './Icon';

interface UpdateDialogProps {
  open: boolean;
  onClose: () => void;
}

interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  content_type: string;
}

interface ReleaseInfo {
  tag_name: string;
  name: string;
  html_url: string;
  prerelease: boolean;
  published_at: string;
  body: string;
  assets: ReleaseAsset[];
}

type CheckState = 'idle' | 'checking' | 'ready' | 'error';

const CURRENT_VERSION = '0.1.0';
const RELEASES_URL = 'https://api.github.com/repos/AriyanD/Remote/releases?per_page=10';

function versionParts(value: string): number[] {
  return value.replace(/^v/i, '').split('-')[0].split('.').map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

export function UpdateDialog({ open, onClose }: UpdateDialogProps) {
  const [state, setState] = useState<CheckState>('idle');
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [checkedAt, setCheckedAt] = useState('');

  const checkForUpdates = useCallback(async () => {
    setState('checking');
    try {
      const response = await fetch(RELEASES_URL, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(response.status === 404 ? 'The GitHub repository or its releases are private. In-app update downloads need a public release feed or a separate authenticated update service.' : response.status === 403 ? 'GitHub rate limit reached. Try again in a little while.' : 'Could not reach the update service.');
      const releases = await response.json() as ReleaseInfo[];
      const latest = releases.find((item) => !item.tag_name.includes('-') || item.prerelease) ?? null;
      if (!latest || !latest.assets?.some((asset) => asset.name.toLowerCase().endsWith('.apk'))) {
        throw new Error('No installable APK release was found yet.');
      }
      setRelease(latest);
      setCheckedAt(new Date().toLocaleString());
      setState('ready');
    } catch (error) {
      setState('error');
      setRelease(null);
      setCheckedAt(error instanceof Error ? error.message : 'Update check failed.');
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void checkForUpdates();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, checkForUpdates]);

  if (!open) return null;

  const apk = release?.assets.find((asset) => asset.name.toLowerCase().endsWith('.apk'));
  const updateAvailable = release ? compareVersions(release.tag_name, CURRENT_VERSION) > 0 : false;

  return (
    <div className="fixed inset-0 z-[70] flex items-start justify-center bg-black/70 p-0 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="update-title" className="max-h-[100dvh] w-full max-w-[540px] overflow-y-auto rounded-b-2xl rounded-t-none border border-t-0 border-light-outline-variant bg-light-surface shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-light-outline-variant bg-light-surface/95 p-4 backdrop-blur dark:border-dark-outline-variant dark:bg-dark-surface/95">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-light-primary/10 text-light-primary dark:bg-dark-primary/10 dark:text-dark-primary"><Icon name="system_update_alt" size={20} /></span>
            <div>
              <h2 id="update-title" className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">Software updates</h2>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Keep PulseCast Remote up to date.</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close update dialog" className="flex h-9 w-9 items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"><Icon name="close" size={21} /></button>
        </header>

        <div className="flex flex-col gap-4 p-4">
          <div className="rounded-xl border border-light-outline-variant bg-light-surface-container/70 p-4 dark:border-dark-outline-variant dark:bg-dark-surface-container/70">
            <div className="flex items-center justify-between gap-3">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Installed version</span>
              <span className="font-mono text-label-md text-light-on-surface dark:text-dark-on-surface">v{CURRENT_VERSION}</span>
            </div>
            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">Latest release</span>
              <span className="font-mono text-label-md text-light-on-surface dark:text-dark-on-surface">{release?.tag_name ?? 'Not checked'}</span>
            </div>
            {release?.prerelease && <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">This is a preview release and may contain unfinished changes.</p>}
          </div>

          {state === 'checking' && <p className="flex items-center justify-center gap-2 py-3 font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"><Icon name="progress_activity" size={18} /> Checking GitHub for updates…</p>}
          {state === 'error' && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 font-body text-body-sm leading-5 text-light-on-surface dark:text-dark-on-surface">{checkedAt}</p>}
          {state === 'ready' && (updateAvailable
            ? <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-center"><Icon name="new_releases" size={28} className="text-success" /><h3 className="mt-2 font-label text-title-md text-light-on-surface dark:text-dark-on-surface">An update is available</h3><p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Download {release?.tag_name} and install the APK to update the app.</p></div>
            : <div className="rounded-xl border border-success/30 bg-success/10 p-4 text-center"><Icon name="check_circle" size={28} className="text-success" /><h3 className="mt-2 font-label text-title-md text-light-on-surface dark:text-dark-on-surface">You’re up to date</h3><p className="mt-1 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No newer release than v{CURRENT_VERSION} was found.</p></div>
          )}

          {state === 'ready' && release && <p className="text-center font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Published {new Date(release.published_at).toLocaleDateString()} · <a href={release.html_url} target="_blank" rel="noopener noreferrer" className="text-light-primary underline dark:text-dark-primary">Release notes</a>{checkedAt ? ` · Checked ${checkedAt}` : ''}</p>}

          <div className="flex">
            {updateAvailable && apk ? (
              <a href={apk.browser_download_url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-light-primary px-4 font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary"><Icon name="download" size={18} /> Download APK</a>
            ) : (
              <button type="button" onClick={() => void checkForUpdates()} disabled={state === 'checking'} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-light-primary px-4 font-label text-label-md text-light-on-primary disabled:opacity-50 dark:bg-dark-primary dark:text-dark-on-primary"><Icon name={state === 'checking' ? 'progress_activity' : 'download'} size={18} /> {state === 'checking' ? 'Checking…' : 'Check for updates'}</button>
            )}
          </div>
          <p className="text-center font-body text-body-xs leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">After downloading, open the APK and approve the Android installation prompt. Android may ask you to allow installs from this source. Your current app is not replaced until you confirm installation.</p>
        </div>
      </section>
    </div>
  );
}

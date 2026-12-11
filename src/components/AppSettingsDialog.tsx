import { createPortal } from 'react-dom';

import type { AppSettings } from '../lib/appSettings';
import { Icon } from './Icon';

interface AppSettingsDialogProps {
  open: boolean;
  settings: AppSettings;
  onChange: (patch: Partial<AppSettings>) => void;
  onClose: () => void;
}

function SettingSwitch({ checked, label, onChange }: { checked: boolean; label: string; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${checked ? 'border-light-primary bg-light-primary dark:border-dark-primary dark:bg-dark-primary' : 'border-light-outline-variant bg-light-surface-container-high dark:border-dark-outline-variant dark:bg-dark-surface-container-high'}`}
    >
      <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[23px]' : 'translate-x-1'}`} />
    </button>
  );
}

function SettingRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-light-outline-variant bg-light-surface-container/50 p-4 dark:border-dark-outline-variant dark:bg-dark-surface-container/50">
      <div className="min-w-0">
        <p className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{title}</p>
        <p className="mt-1 font-body text-body-sm leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">{description}</p>
      </div>
      <SettingSwitch checked={checked} label={title} onChange={onChange} />
    </div>
  );
}

export function AppSettingsDialog({ open, settings, onChange, onClose }: AppSettingsDialogProps) {
  if (!open) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[85] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-settings-title"
        className="w-full max-w-md overflow-hidden rounded-2xl border border-light-outline-variant bg-light-surface p-4 shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface"
      >
        <header className="mb-4 flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-primary/10 text-light-primary dark:bg-dark-primary/10 dark:text-dark-primary">
              <Icon name="settings" size={20} />
            </span>
            <div>
              <h2 id="app-settings-title" className="font-label text-title-md text-light-on-surface dark:text-dark-on-surface">Settings</h2>
              <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Saved on this phone</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close settings" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container">
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className="flex flex-col gap-3">
          <SettingRow
            title="Automatically connect to the last TV"
            description="When PulseCast opens, it tries to reconnect to the most recently used saved device. First-time pairing is still done manually."
            checked={settings.autoConnectLastDevice}
            onChange={(autoConnectLastDevice) => onChange({ autoConnectLastDevice })}
          />
          <SettingRow
            title="Compact keyboard while idle"
            description="The keyboard stays shorter until you touch it. Touching the trackpad returns it to compact mode and gives the trackpad more room."
            checked={settings.compactKeyboardWhenIdle}
            onChange={(compactKeyboardWhenIdle) => onChange({ compactKeyboardWhenIdle })}
          />
        </div>

        <button type="button" onClick={onClose} className="mt-4 flex min-h-11 w-full items-center justify-center rounded-xl bg-light-primary font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">Done</button>
      </section>
    </div>,
    document.body,
  );
}

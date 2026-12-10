import type { MotionSettings } from '../lib/motionPointer';
import { Icon } from './Icon';

interface MotionSettingsDialogProps {
  open: boolean;
  settings: MotionSettings;
  onChange: (settings: MotionSettings) => void;
  onCalibrate: () => void;
  onClose: () => void;
}

const presets: Array<{ label: string; description: string; values: Pick<MotionSettings, 'sensitivity' | 'deadZone' | 'smoothing'> }> = [
  { label: 'Precise', description: 'Slower movement with stronger filtering.', values: { sensitivity: 0.85, deadZone: 0.9, smoothing: 0.35 } },
  { label: 'Balanced', description: 'A practical starting point for most phones.', values: { sensitivity: 1.6, deadZone: 0.5, smoothing: 0.6 } },
  { label: 'Fast', description: 'Moves farther with smaller phone movements.', values: { sensitivity: 2.8, deadZone: 0.25, smoothing: 0.78 } },
];

export function MotionSettingsDialog({ open, settings, onChange, onCalibrate, onClose }: MotionSettingsDialogProps) {
  if (!open) return null;
  const update = (patch: Partial<MotionSettings>) => onChange({ ...settings, ...patch });

  return (
    <div className="absolute inset-0 z-30 flex items-start justify-center overflow-y-auto rounded-lg bg-black/70 p-2 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="motion-settings-title" className="my-1 w-full max-w-md rounded-xl border border-light-outline-variant bg-light-surface p-3 shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface">
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-light-primary/10 text-light-primary dark:bg-dark-primary/10 dark:text-dark-primary"><Icon name="tune" size={18} /></span><div><h2 id="motion-settings-title" className="font-label text-title-md text-light-on-surface dark:text-dark-on-surface">Motion mouse settings</h2><p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Adjust how this phone moves the TV pointer.</p></div></div>
          <button type="button" onClick={onClose} aria-label="Close settings" className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"><Icon name="close" size={18} /></button>
        </header>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {presets.map((preset) => <button key={preset.label} type="button" onClick={() => update(preset.values)} className={`rounded-lg border px-2 py-2 text-left ${settings.sensitivity === preset.values.sensitivity && settings.deadZone === preset.values.deadZone ? 'border-light-primary bg-light-primary/10 dark:border-dark-primary dark:bg-dark-primary/10' : 'border-light-outline-variant dark:border-dark-outline-variant'}`}><span className="block font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">{preset.label}</span><span className="mt-1 block font-body text-[10px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">{preset.description}</span></button>)}
        </div>

        <div className="mt-4 space-y-4">
          <label className="block"><span className="flex justify-between font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"><span>Sensitivity</span><span>×{settings.sensitivity.toFixed(2)}</span></span><input aria-label="Motion sensitivity" type="range" min="0.25" max="4" step="0.05" value={settings.sensitivity} onChange={(event) => update({ sensitivity: Number(event.target.value) })} className="mt-2 w-full accent-current" /><span className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">How far the pointer travels when you tilt or rotate the phone.</span></label>
          <label className="block"><span className="flex justify-between font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"><span>Shake filter</span><span>{settings.deadZone.toFixed(1)}°/s</span></span><input aria-label="Shake filter" type="range" min="0" max="3" step="0.1" value={settings.deadZone} onChange={(event) => update({ deadZone: Number(event.target.value) })} className="mt-2 w-full accent-current" /><span className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Increase this to ignore small hand tremors; lower it for finer movement.</span></label>
          <label className="block"><span className="flex justify-between font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"><span>Stability</span><span>{Math.round(settings.smoothing * 100)}%</span></span><input aria-label="Pointer stability" type="range" min="0.1" max="0.9" step="0.05" value={settings.smoothing} onChange={(event) => update({ smoothing: Number(event.target.value) })} className="mt-2 w-full accent-current" /><span className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">Higher values respond faster; lower values smooth movement more.</span></label>
        </div>

        <div className="mt-4 rounded-lg border border-light-outline-variant p-3 dark:border-dark-outline-variant">
          <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">Phone holding direction</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => update({ axisMode: 'portrait' })} aria-pressed={settings.axisMode === 'portrait'} className={`min-h-10 rounded-lg border font-label text-label-sm ${settings.axisMode === 'portrait' ? 'border-light-primary bg-light-primary/10 text-light-primary dark:border-dark-primary dark:text-dark-primary' : 'border-light-outline-variant text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface'}`}>Portrait</button>
            <button type="button" onClick={() => update({ axisMode: 'landscape' })} aria-pressed={settings.axisMode === 'landscape'} className={`min-h-10 rounded-lg border font-label text-label-sm ${settings.axisMode === 'landscape' ? 'border-light-primary bg-light-primary/10 text-light-primary dark:border-dark-primary dark:text-dark-primary' : 'border-light-outline-variant text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface'}`}>Landscape</button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-light-surface-container px-2 font-body text-body-sm text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface"><input type="checkbox" checked={settings.invertX} onChange={(event) => update({ invertX: event.target.checked })} /> Reverse horizontal</label>
            <label className="flex min-h-10 items-center gap-2 rounded-lg bg-light-surface-container px-2 font-body text-body-sm text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface"><input type="checkbox" checked={settings.invertY} onChange={(event) => update({ invertY: event.target.checked })} /> Reverse vertical</label>
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
          <p className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">Recalibrate this phone</p>
          <p className="mt-1 font-body text-body-xs leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant">Hold the phone in your normal pointing position, keep it completely still, then tap recalibrate. The sensor will learn its resting bias again.</p>
          <button type="button" onClick={onCalibrate} className="mt-2 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 font-label text-label-sm text-light-on-surface dark:text-dark-on-surface"><Icon name="center_focus_strong" size={17} /> Recalibrate sensor</button>
        </div>
        <button type="button" onClick={onClose} className="mt-3 min-h-10 w-full rounded-lg bg-light-primary font-label text-label-md text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">Done</button>
      </section>
    </div>
  );
}

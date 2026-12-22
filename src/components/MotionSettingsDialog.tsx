import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { DEFAULT_MOTION_SETTINGS } from '../lib/motionPointer';
import type { AimMode, HorizontalSource, MotionDiagnostics, MotionSettings } from '../lib/motionPointer';
import { Icon } from './Icon';

interface MotionSettingsDialogProps {
  open: boolean;
  settings: MotionSettings;
  onChange: (settings: MotionSettings) => void;
  onCalibrate: () => void;
  motionActive?: boolean;
  calibrationStatus?: 'idle' | 'calibrating' | 'complete' | 'failed';
  onClose: () => void;
  /** Live sensor numbers (null while Motion mouse is off). */
  readSensors?: () => MotionDiagnostics | null;
  /** Pointer movement since the last call, in the same units sent to the TV. */
  readMotion?: () => { dx: number; dy: number } | null;
  /** Stop / resume sending pointer movement to the TV while testing locally. */
  setTvOutput?: (enabled: boolean) => void;
}

type Tab = 'direction' | 'feel' | 'sensor';
type Preset = Pick<MotionSettings, 'sensitivity' | 'deadZone' | 'smoothing' | 'horizontalDeadZone' | 'horizontalSmoothing' | 'precision'>;

const presets: Array<{ label: string; description: string; values: Preset }> = [
  { label: 'Precise', description: 'Slower movement with stronger filtering.', values: { sensitivity: 0.85, deadZone: 0.9, smoothing: 0.35, horizontalDeadZone: 0.9, horizontalSmoothing: 0.35, precision: 0.6 } },
  { label: 'Balanced', description: 'A practical starting point for most phones.', values: { sensitivity: 1.6, deadZone: 0.5, smoothing: 0.6, horizontalDeadZone: 0.5, horizontalSmoothing: 0.6, precision: 0.3 } },
  { label: 'Fast', description: 'Moves farther with smaller phone movements.', values: { sensitivity: 2.8, deadZone: 0.25, smoothing: 0.78, horizontalDeadZone: 0.25, horizontalSmoothing: 0.78, precision: 0 } },
];

const aimOptions: Array<{ value: AimMode; label: string; hint: string }> = [
  { value: 'auto', label: 'Auto', hint: 'Follows how the phone is tilted (recommended).' },
  { value: 'top', label: 'Top edge', hint: 'Phone flat or tilted like a remote, top edge toward the TV.' },
  { value: 'back', label: 'Back', hint: 'Phone upright, back of the phone toward the TV.' },
  { value: 'side', label: 'Side edge', hint: 'Phone held sideways, right edge toward the TV.' },
  { value: 'classic', label: 'Classic', hint: 'The previous gravity-based mapping.' },
];

const sourceOptions: Array<{ value: HorizontalSource; label: string; hint: string }> = [
  { value: 'auto', label: 'Auto', hint: 'Uses whichever motion is stronger.' },
  { value: 'phone', label: 'Wrist', hint: 'Follows the phone itself; forearm twist is ignored.' },
  { value: 'world', label: 'Arm turn', hint: 'Follows turning left/right in the room.' },
];

const tabs: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'direction', label: 'Direction', icon: 'explore' },
  { id: 'feel', label: 'Feel', icon: 'tune' },
  { id: 'sensor', label: 'Sensor', icon: 'center_focus_strong' },
];

const card = 'rounded-xl border border-light-outline-variant bg-light-surface-container/40 p-3 dark:border-dark-outline-variant dark:bg-dark-surface-container/40';
const heading = 'font-label text-label-md text-light-on-surface dark:text-dark-on-surface';
const hintText = 'font-body text-body-xs leading-5 text-light-on-surface-variant dark:text-dark-on-surface-variant';

export function MotionSettingsDialog(props: MotionSettingsDialogProps) {
  if (!props.open) return null;
  return createPortal(<DialogBody {...props} />, document.body);
}

function DialogBody({ settings, onChange, onCalibrate, motionActive = false, calibrationStatus = 'idle', onClose, readSensors, readMotion, setTvOutput }: MotionSettingsDialogProps) {
  const [tab, setTab] = useState<Tab>('direction');
  const [tvOutput, setTvOutputState] = useState(true);
  const update = (patch: Partial<MotionSettings>) => onChange({ ...settings, ...patch });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Never leave TV pointer output muted behind when the dialog closes.
  useEffect(() => () => setTvOutput?.(true), [setTvOutput]);
  const toggleTv = (enabled: boolean) => { setTvOutputState(enabled); setTvOutput?.(enabled); };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 backdrop-blur-sm"
      style={{ padding: 'max(0.5rem, env(safe-area-inset-top)) max(0.5rem, env(safe-area-inset-right)) max(0.5rem, env(safe-area-inset-bottom)) max(0.5rem, env(safe-area-inset-left))' }}
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby="motion-settings-title" className="flex h-full max-h-[920px] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-light-outline-variant bg-light-surface shadow-2xl dark:border-dark-outline-variant dark:bg-dark-surface">
        <header className="flex shrink-0 items-center justify-between gap-2 px-3 pb-2 pt-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-primary/10 text-light-primary dark:bg-dark-primary/10 dark:text-dark-primary"><Icon name="tune" size={19} /></span>
            <div className="min-w-0"><h2 id="motion-settings-title" className="truncate font-label text-title-md text-light-on-surface dark:text-dark-on-surface">Motion mouse settings</h2><p className={hintText}>Move the phone and watch the test pad while you adjust.</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close settings" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container"><Icon name="close" size={20} /></button>
        </header>

        <div className="shrink-0 px-3">
          <TestPad readMotion={readMotion} readSensors={readSensors} />
          {setTvOutput && (
            <label className="mt-2 flex min-h-10 items-center justify-between gap-3 rounded-lg px-1 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
              <span>Also move the TV pointer<span className={'block ' + hintText}>Turn off to test settings on the phone only.</span></span>
              <Switch checked={tvOutput} onChange={toggleTv} label="Also move the TV pointer" />
            </label>
          )}
        </div>

        <nav className="mt-1 grid shrink-0 grid-cols-3 gap-1 border-b border-light-outline-variant px-3 pb-2 dark:border-dark-outline-variant" role="tablist">
          {tabs.map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)} className={'flex min-h-11 items-center justify-center gap-1.5 rounded-lg font-label text-label-md ' + (tab === item.id ? 'bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container')}>
              <Icon name={item.icon} size={17} />{item.label}
            </button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          {tab === 'direction' && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className={card}>
                <p className={heading}>Phone holding direction</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-3">
                  {aimOptions.map((option) => <ChoiceButton key={option.value} active={settings.aimMode === option.value} onClick={() => update({ aimMode: option.value })}>{option.label}</ChoiceButton>)}
                </div>
                <p className={'mt-2 ' + hintText}>{aimOptions.find((option) => option.value === settings.aimMode)?.hint}</p>
              </div>

              <div className={card}>
                <p className={heading}>Fix wrong directions</p>
                <p className={'mt-1 ' + hintText}>Move the phone left / right / up / down and watch the test pad. If it goes the wrong way, change these until it matches.</p>
                <div className="mt-2 space-y-1">
                  <ToggleRow label="Swap left/right with up/down" hint="Use when moving sideways moves the pointer up/down." checked={settings.swapAxes} onChange={(swapAxes) => update({ swapAxes })} />
                  <ToggleRow label="Reverse horizontal" hint="Left becomes right." checked={settings.invertX} onChange={(invertX) => update({ invertX })} />
                  <ToggleRow label="Reverse vertical" hint="Up becomes down." checked={settings.invertY} onChange={(invertY) => update({ invertY })} />
                </div>
                <SliderRow label="Direction trim" display={settings.aimRotation.toFixed(0) + '°'} min={-45} max={45} step={1} value={settings.aimRotation} onChange={(aimRotation) => update({ aimRotation })} hint="Rotates the pointer direction slightly if diagonal movement feels tilted." />
              </div>

              <div className={card + ' md:col-span-2'}>
                <p className={heading}>Sideways motion source</p>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {sourceOptions.map((option) => <ChoiceButton key={option.value} active={settings.horizontalSource === option.value} onClick={() => update({ horizontalSource: option.value })}>{option.label}</ChoiceButton>)}
                </div>
                <p className={'mt-2 ' + hintText}>{sourceOptions.find((option) => option.value === settings.horizontalSource)?.hint} This is the phone's own sideways channel; it is applied before the axes are swapped.</p>
              </div>
            </div>
          )}

          {tab === 'feel' && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {presets.map((preset) => {
                  const active = settings.sensitivity === preset.values.sensitivity && settings.deadZone === preset.values.deadZone;
                  return (
                    <button key={preset.label} type="button" onClick={() => update(preset.values)} className={'min-h-16 rounded-xl border px-2 py-2 text-left ' + (active ? 'border-light-primary bg-light-primary/10 dark:border-dark-primary dark:bg-dark-primary/10' : 'border-light-outline-variant dark:border-dark-outline-variant')}>
                      <span className="block font-label text-label-md text-light-on-surface dark:text-dark-on-surface">{preset.label}</span>
                      <span className="mt-0.5 block font-body text-[11px] leading-4 text-light-on-surface-variant dark:text-dark-on-surface-variant">{preset.description}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className={card}>
                  <p className={heading}>Speed</p>
                  <SliderRow label="Sensitivity" display={'×' + settings.sensitivity.toFixed(2)} min={0.25} max={4} step={0.05} value={settings.sensitivity} onChange={(sensitivity) => update({ sensitivity })} hint="How far the pointer travels when you tilt or rotate the phone." />
                  <SliderRow label="Acceleration" display={settings.acceleration === 0 ? 'Off' : Math.round(settings.acceleration * 100) + '%'} min={0} max={1.5} step={0.05} value={settings.acceleration} onChange={(acceleration) => update({ acceleration })} hint="Fast flicks travel farther than slow movements. Off = perfectly linear." />
                  <SliderRow label="Horizontal strength" display={'×' + settings.horizontalScale.toFixed(2)} min={0.25} max={3} step={0.05} value={settings.horizontalScale} onChange={(horizontalScale) => update({ horizontalScale })} />
                  <SliderRow label="Vertical strength" display={'×' + settings.verticalScale.toFixed(2)} min={0.25} max={3} step={0.05} value={settings.verticalScale} onChange={(verticalScale) => update({ verticalScale })} />
                </div>
                <div className={card}>
                  <p className={heading}>Steadiness</p>
                  <div className="mt-2">
                    <ToggleRow label="Hold to move" hint="Pointer moves only while you hold the pad. A quick tap clicks." checked={settings.holdToMove} onChange={(holdToMove) => update({ holdToMove })} />
                  </div>
                  <SliderRow label="Precision assist" display={settings.precision === 0 ? 'Off' : Math.round(settings.precision * 100) + '%'} min={0} max={1} step={0.05} value={settings.precision} onChange={(precision) => update({ precision })} hint="Slows and steadies small movements for aiming at small targets." />
                  <SliderRow label="Shake filter" display={settings.deadZone.toFixed(1) + '°/s'} min={0} max={3} step={0.1} value={settings.deadZone} onChange={(deadZone) => update({ deadZone })} hint="Ignores small hand tremors (up / down)." />
                  <SliderRow label="Stability" display={Math.round(settings.smoothing * 100) + '%'} min={0.1} max={0.9} step={0.05} value={settings.smoothing} onChange={(smoothing) => update({ smoothing })} hint="Higher responds faster; lower smooths more (up / down)." />
                  <SliderRow label="Horizontal shake filter" display={settings.horizontalDeadZone.toFixed(1) + '°/s'} min={0} max={3} step={0.1} value={settings.horizontalDeadZone} onChange={(horizontalDeadZone) => update({ horizontalDeadZone })} />
                  <SliderRow label="Horizontal stability" display={Math.round(settings.horizontalSmoothing * 100) + '%'} min={0.1} max={0.9} step={0.05} value={settings.horizontalSmoothing} onChange={(horizontalSmoothing) => update({ horizontalSmoothing })} />
                </div>
              </div>
              <button type="button" onClick={() => onChange({ ...DEFAULT_MOTION_SETTINGS })} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-light-outline-variant font-label text-label-md text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface"><Icon name="restart_alt" size={18} /> Reset all motion settings</button>
            </div>
          )}

          {tab === 'sensor' && (
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                <p className={heading}>Recalibrate this phone</p>
                <p className={'mt-1 ' + hintText}>
                  {!motionActive
                    ? 'Enable Motion mouse first. Keep the phone still in your normal pointing position when calibration starts.'
                    : calibrationStatus === 'calibrating'
                      ? 'Calibration is sampling the gyroscope bias. Keep the phone completely still until it completes.'
                      : calibrationStatus === 'complete'
                        ? 'Calibration complete. The new stationary bias is active; you can repeat this whenever pointer drift returns.'
                        : calibrationStatus === 'failed'
                          ? 'No stable sensor readings arrived. Keep the phone completely still and try calibrating again.'
                          : 'Hold the phone in your normal pointing position and keep it completely still while the sensor learns its resting bias.'}
                </p>
                <button
                  type="button"
                  disabled={!motionActive || calibrationStatus === 'calibrating'}
                  onClick={onCalibrate}
                  className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 font-label text-label-md text-light-on-surface disabled:cursor-not-allowed disabled:opacity-45 dark:text-dark-on-surface"
                >
                  <Icon name={calibrationStatus === 'complete' ? 'check_circle' : calibrationStatus === 'failed' ? 'refresh' : 'center_focus_strong'} size={18} />
                  {calibrationStatus === 'calibrating' ? 'Calibrating…' : calibrationStatus === 'complete' ? 'Calibrated · recalibrate again' : calibrationStatus === 'failed' ? 'Try calibration again' : 'Recalibrate sensor'}
                </button>
                <p role="status" aria-live="polite" className={'mt-2 ' + hintText}>
                  {!motionActive ? 'Motion mouse is off.' : calibrationStatus === 'calibrating' ? 'Waiting for stable sensor samples…' : calibrationStatus === 'complete' ? 'Sensor calibration finished successfully.' : calibrationStatus === 'failed' ? 'Calibration timed out after 6 seconds.' : 'Ready to calibrate.'}
                </p>
              </div>
              <div className={card}>
                <p className={heading}>Live sensor values</p>
                {readSensors ? <SensorReadout read={readSensors} /> : <p className={'mt-2 ' + hintText}>Not available.</p>}
              </div>
            </div>
          )}
        </div>

        <footer className="shrink-0 border-t border-light-outline-variant p-3 dark:border-dark-outline-variant">
          <button type="button" onClick={onClose} className="min-h-12 w-full rounded-xl bg-light-primary font-label text-label-lg text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary">Done</button>
        </footer>
      </section>
    </div>
  );
}

const PREVIEW_UNITS_PER_WIDTH = 1600;
const PREVIEW_RECENTER_MS = 1400;

function TestPad({ readMotion, readSensors }: { readMotion?: () => { dx: number; dy: number } | null; readSensors?: () => MotionDiagnostics | null }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const pos = useRef<{ x: number; y: number } | null>(null);
  const lastMove = useRef(0);
  const [active, setActive] = useState(false);
  const [info, setInfo] = useState('');

  const place = useCallback(() => {
    const box = boxRef.current;
    const dot = dotRef.current;
    if (!box || !dot || !pos.current) return;
    dot.style.transform = 'translate(' + (pos.current.x - 10) + 'px,' + (pos.current.y - 10) + 'px)';
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const box = boxRef.current;
      if (!box) return;
      const w = box.clientWidth;
      const h = box.clientHeight;
      if (!pos.current) pos.current = { x: w / 2, y: h / 2 };
      const motion = readMotion?.() ?? null;
      setActive((previous) => previous === (motion !== null) ? previous : motion !== null);
      const now = performance.now();
      if (motion && (motion.dx !== 0 || motion.dy !== 0)) {
        const k = w / PREVIEW_UNITS_PER_WIDTH;
        pos.current.x = Math.min(w, Math.max(0, pos.current.x + motion.dx * k));
        pos.current.y = Math.min(h, Math.max(0, pos.current.y + motion.dy * k));
        lastMove.current = now;
      } else if (now - lastMove.current > PREVIEW_RECENTER_MS) {
        pos.current.x += (w / 2 - pos.current.x) * 0.12;
        pos.current.y += (h / 2 - pos.current.y) * 0.12;
      }
      place();
      const d = readSensors?.();
      setInfo(d ? '→ ' + d.horizontal.toFixed(0).padStart(4) + '   ↑ ' + d.vertical.toFixed(0).padStart(4) + ' °/s   ' + d.aim : '');
    }, 33);
    return () => window.clearInterval(timer);
  }, [readMotion, readSensors, place]);

  return (
    <div ref={boxRef} className="relative h-32 w-full overflow-hidden rounded-xl border border-light-outline-variant bg-light-surface-container dark:border-dark-outline-variant dark:bg-dark-surface-container sm:h-40" aria-label="Pointer test pad">
      <div className="absolute inset-x-0 top-1/2 h-px bg-light-outline-variant/70 dark:bg-dark-outline-variant/70" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-light-outline-variant/70 dark:bg-dark-outline-variant/70" />
      <span className="absolute left-1/2 top-1 -translate-x-1/2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">↑ up</span>
      <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">↓ down</span>
      <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">← left</span>
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">right →</span>
      <div ref={dotRef} className="absolute left-0 top-0 h-5 w-5 rounded-full bg-light-primary shadow-lg ring-4 ring-light-primary/25 dark:bg-dark-primary dark:ring-dark-primary/25" style={{ transform: 'translate(-100px,-100px)' }} />
      {!active && <div className="absolute inset-0 flex items-center justify-center bg-light-surface/80 px-4 text-center font-body text-body-sm text-light-on-surface dark:bg-dark-surface/80 dark:text-dark-on-surface">Turn on Motion mouse, then move the phone to test.</div>}
      {active && info && <span className="absolute bottom-1 right-2 font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">{info}</span>}
    </div>
  );
}

function SensorReadout({ read }: { read: () => MotionDiagnostics | null }) {
  const [data, setData] = useState<MotionDiagnostics | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setData(read()), 150);
    return () => window.clearInterval(timer);
  }, [read]);
  if (!data) return <p className={'mt-2 ' + hintText}>Turn on Motion mouse to see live sensor values.</p>;
  const f = (n: number) => n.toFixed(0).padStart(4, ' ');
  return (
    <pre className="mt-2 overflow-x-auto rounded-lg bg-light-surface-container p-2 font-mono text-[12px] leading-5 text-light-on-surface dark:bg-dark-surface-container dark:text-dark-on-surface">
{ 'gyro X/Y/Z  ' + f(data.gyro[0]) + ' ' + f(data.gyro[1]) + ' ' + f(data.gyro[2]) + ' °/s\n' +
  'tilt        ' + f(data.tilt) + '°   aim: ' + data.aim + '\n' +
  'pointer →/↑ ' + f(data.horizontal) + ' ' + f(data.vertical) + ' °/s' }
    </pre>
  );
}

function SliderRow({ label, display, min, max, step, value, onChange, hint }: { label: string; display: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void; hint?: string }) {
  const nudge = (direction: 1 | -1) => {
    const next = Math.round((value + direction * step) / step) * step;
    onChange(Math.min(max, Math.max(min, Number(next.toFixed(4)))));
  };
  const stepButton = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-light-outline-variant font-label text-title-md text-light-on-surface active:scale-95 dark:border-dark-outline-variant dark:text-dark-on-surface';
  return (
    <div className="mt-3">
      <div className="flex justify-between font-label text-label-md text-light-on-surface dark:text-dark-on-surface"><span>{label}</span><span>{display}</span></div>
      <div className="mt-1 flex items-center gap-2">
        <button type="button" aria-label={'Decrease ' + label} onClick={() => nudge(-1)} className={stepButton}>−</button>
        <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-10 w-full accent-current" />
        <button type="button" aria-label={'Increase ' + label} onClick={() => nudge(1)} className={stepButton}>+</button>
      </div>
      {hint && <p className={hintText}>{hint}</p>}
    </div>
  );
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={(event) => { event.preventDefault(); onChange(!checked); }} className={'relative h-7 w-12 shrink-0 rounded-full transition-colors ' + (checked ? 'bg-light-primary dark:bg-dark-primary' : 'bg-light-outline-variant dark:bg-dark-outline-variant')}>
      <span className={'absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ' + (checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-light-surface-container px-3 py-1.5 dark:bg-dark-surface-container">
      <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">{label}<span className={'block ' + hintText}>{hint}</span></span>
      <Switch checked={checked} onChange={onChange} label={label} />
    </label>
  );
}

function ChoiceButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} className={'min-h-11 rounded-lg border px-1 font-label text-label-md ' + (active ? 'border-light-primary bg-light-primary/10 text-light-primary dark:border-dark-primary dark:text-dark-primary' : 'border-light-outline-variant text-light-on-surface dark:border-dark-outline-variant dark:text-dark-on-surface')}>{children}</button>
  );
}

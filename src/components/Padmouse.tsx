import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { useAppSettings, useFeedback, useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import { MotionPointer, detectGravitySign, loadMotionSettings, saveMotionSettings } from '../lib/motionPointer';
import type { MotionSettings } from '../lib/motionPointer';
import { Icon } from './Icon';
import { MotionSettingsDialog } from './MotionSettingsDialog';

const DOT_SPACING = 12;
const BASE_RADIUS = 1.05;
const MAX_RADIUS = 3.3;
const EFFECT_RADIUS = 42;
const BASE_COLOR = { r: 156, g: 163, b: 175, a: 0.3 };
const ACTIVE_COLOR = { r: 249, g: 115, b: 22, a: 0.95 };
const TAP_MAX_MS = 220;
const TAP_MAX_DISTANCE = 6;
const SWIPE_STEP_PX = 28;
const TRAIL_LIFETIME_MS = 680;
// A 3x/4x canvas multiplies fill cost for no visible gain on a decorative dot lattice.
const MAX_CANVAS_DPR = 2;
// Below this a dot is visually identical to the resting state, so the animation may stop.
const IDLE_INTENSITY = 0.004;
const POINTER_FALLBACK = 'The current TV connection does not support mouse-pointer movement or trackpad clicks. For a mouse, connect over Bluetooth; over Wi-Fi use the on-screen D-pad and OK button.';

interface Dot {
  x: number;
  y: number;
  intensity: number;
}

function FeedbackPill() {
  const { text, visible } = useFeedback();
  return (
    <div
      className={cx(
        'pointer-events-none absolute bottom-11 left-1/2 -translate-x-1/2 rounded-full bg-light-primary px-gutter-sm py-gutter-xs text-light-on-primary transition-opacity duration-300 dark:bg-dark-primary dark:text-dark-on-primary',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <span className="font-label text-label-sm">{text}</span>
    </div>
  );
}

type CalibrationStatus = 'idle' | 'calibrating' | 'complete' | 'failed';

export function Padmouse({ onUse }: { onUse?: () => void } = {}) {
  const remote = useRemote();
  const { settings: appSettings } = useAppSettings();
  const pointerSupported = remote.capabilities.pointer;
  const dpadSwipeMode = !pointerSupported && remote.capabilities.dpad;
  const padActive = pointerSupported || dpadSwipeMode;
  const [motionMode, setMotionMode] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trail = useRef<Array<{ x: number; y: number; time: number }>>([]);
  // Set by the canvas effect: restarts the render loop, which otherwise sleeps while nothing is animating.
  const wakeRender = useRef<() => void>(() => undefined);
  const gesture = useRef({ down: false, lastX: 0, lastY: 0, lastMoveAt: 0, startX: 0, startY: 0, startT: 0, moved: 0, accumX: 0, accumY: 0, swiped: false });

  // Integrate gyro angular velocity through the dedicated air-mouse engine.
  const remoteRef = useRef(remote);
  remoteRef.current = remote;
  const motionRef = useRef<MotionPointer | null>(null);
  const [motionSettings, setMotionSettings] = useState<MotionSettings>(loadMotionSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calibrationStatus, setCalibrationStatus] = useState<CalibrationStatus>('idle');
  const calibrationPending = useRef(false);
  const calibrationTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    motionRef.current?.setSettings(motionSettings);
    saveMotionSettings(motionSettings);
  }, [motionSettings]);

  useEffect(() => {
    if (!motionMode || !pointerSupported) return;
    const pointer = new MotionPointer((dx, dy) => remoteRef.current.move(dx, dy), { gravitySign: detectGravitySign() }, motionSettings);
    motionRef.current = pointer;
    let gyroSeen = false;
    const onMotion = (event: DeviceMotionEvent) => {
      if (pointer.handle(event)) gyroSeen = true;
      if (calibrationPending.current && pointer.isReady()) {
        calibrationPending.current = false;
        window.clearTimeout(calibrationTimer.current);
        calibrationTimer.current = undefined;
        setCalibrationStatus('complete');
      }
    };
    window.addEventListener('devicemotion', onMotion);
    const watchdog = window.setTimeout(() => {
      if (gyroSeen) return;
      setMotionMode(false);
      calibrationPending.current = false;
      window.clearTimeout(calibrationTimer.current);
      calibrationTimer.current = undefined;
      setCalibrationStatus('idle');
      remoteRef.current.unsupported('Gyroscope unavailable', 'This phone did not report gyroscope data, so Motion mouse cannot work. Use the touch trackpad instead.');
    }, 1500);
    return () => {
      window.clearTimeout(watchdog);
      window.removeEventListener('devicemotion', onMotion);
      calibrationPending.current = false;
      window.clearTimeout(calibrationTimer.current);
      calibrationTimer.current = undefined;
      motionRef.current = null;
    };
    // Settings are passed at sensor start and applied live through setSettings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [motionMode, pointerSupported]);

  const readMotionSensors = useCallback(() => motionRef.current?.diagnostics() ?? null, []);
  const readMotion = useCallback(() => motionRef.current?.takeMotion() ?? null, []);
  const setTvOutput = useCallback((enabled: boolean) => motionRef.current?.setMuted(!enabled), []);
  const updateMotionSettings = (next: MotionSettings) => setMotionSettings(next);
  const recalibrateMotion = () => {
    if (!motionMode || !motionRef.current) {
      remote.unsupported('Enable Motion mouse first', 'Turn on Motion mouse, hold the phone still in your normal pointing position, then open settings and recalibrate.');
      return;
    }
    calibrationPending.current = true;
    setCalibrationStatus('calibrating');
    window.clearTimeout(calibrationTimer.current);
    calibrationTimer.current = window.setTimeout(() => {
      if (!calibrationPending.current) return;
      calibrationPending.current = false;
      calibrationTimer.current = undefined;
      setCalibrationStatus('failed');
    }, 6000);
    motionRef.current.calibrate();
  };

  const toggleMotionMode = async () => {
    if (motionMode) {
      calibrationPending.current = false;
      window.clearTimeout(calibrationTimer.current);
      calibrationTimer.current = undefined;
      setCalibrationStatus('idle');
      setMotionMode(false);
      return;
    }
    if (!pointerSupported) {
      remote.unsupported('Motion mouse unavailable', POINTER_FALLBACK);
      return;
    }
    const motionConstructor = (window as Window & {
      DeviceMotionEvent?: typeof DeviceMotionEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
    }).DeviceMotionEvent;
    if (!motionConstructor) {
      remote.unsupported('Motion sensors unavailable', 'This phone or WebView does not expose motion sensors. Use the touch trackpad instead.');
      return;
    }
    try {
      if (motionConstructor.requestPermission) {
        const permission = await motionConstructor.requestPermission();
        if (permission !== 'granted') {
          remote.unsupported('Motion permission denied', 'Allow motion sensor access in the system prompt, then enable Motion mouse again.');
          return;
        }
      }
      setMotionMode(true);
    } catch {
      remote.unsupported('Motion mouse unavailable', 'The phone did not allow access to its motion sensors. Use the touch trackpad instead.');
    }
  };

  useEffect(() => {
    const surface = surfaceRef.current;
    const canvas = canvasRef.current;
    if (!surface || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let dots: Dot[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;

    const buildGrid = () => {
      const rect = surface.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const pad = 8;
      const innerW = Math.max(1, width - pad * 2);
      const innerH = Math.max(1, height - pad * 2);
      const cols = Math.max(2, Math.round(innerW / DOT_SPACING) + 1);
      const rows = Math.max(2, Math.round(innerH / DOT_SPACING) + 1);
      const stepX = innerW / (cols - 1);
      const stepY = innerH / (rows - 1);

      dots = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          dots.push({ x: pad + c * stepX, y: pad + r * stepY, intensity: 0 });
        }
      }
    };

    const render = () => {
      raf = 0;
      ctx.clearRect(0, 0, width, height);
      const now = performance.now();
      const activeTrail = trail.current.filter((point) => now - point.time < TRAIL_LIFETIME_MS);
      trail.current = activeTrail;
      let animating = activeTrail.length > 0;
      const lit: Dot[] = [];
      // All resting dots share one colour: draw them as a single path instead of ~1700 separate fills.
      ctx.beginPath();
      for (const dot of dots) {
        let target = 0;
        for (const point of activeTrail) {
          const age = now - point.time;
          const dist = Math.hypot(dot.x - point.x, dot.y - point.y);
          if (dist < EFFECT_RADIUS) {
            const spatial = 1 - dist / EFFECT_RADIUS;
            const temporal = 1 - age / TRAIL_LIFETIME_MS;
            target = Math.max(target, spatial * spatial * temporal * temporal);
          }
        }
        dot.intensity += (target - dot.intensity) * 0.24;
        if (target === 0 && dot.intensity < IDLE_INTENSITY) dot.intensity = 0;
        if (dot.intensity === 0) {
          ctx.moveTo(dot.x + BASE_RADIUS, dot.y);
          ctx.arc(dot.x, dot.y, BASE_RADIUS, 0, Math.PI * 2);
        } else {
          animating = true;
          lit.push(dot);
        }
      }
      ctx.fillStyle = `rgba(${BASE_COLOR.r}, ${BASE_COLOR.g}, ${BASE_COLOR.b}, ${BASE_COLOR.a.toFixed(3)})`;
      ctx.fill();
      for (const dot of lit) {
        const k = dot.intensity;
        const radius = BASE_RADIUS + (MAX_RADIUS - BASE_RADIUS) * k;
        const r = Math.round(BASE_COLOR.r + (ACTIVE_COLOR.r - BASE_COLOR.r) * k);
        const g = Math.round(BASE_COLOR.g + (ACTIVE_COLOR.g - BASE_COLOR.g) * k);
        const b = Math.round(BASE_COLOR.b + (ACTIVE_COLOR.b - BASE_COLOR.b) * k);
        const a = (BASE_COLOR.a + (ACTIVE_COLOR.a - BASE_COLOR.a) * k).toFixed(3);
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${a})`;
        ctx.fill();
      }
      // Draw the exact last contact coordinate on top of the decorative dot lattice.
      // The marker and pointer deltas both use the same CSS-pixel coordinate space.
      const contact = activeTrail[activeTrail.length - 1];
      if (contact) {
        const opacity = Math.max(0, 1 - (now - contact.time) / TRAIL_LIFETIME_MS);
        ctx.beginPath();
        ctx.arc(contact.x, contact.y, 3, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 247, 237, ${opacity})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(contact.x, contact.y, 7, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(249, 115, 22, ${opacity})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
      // On-demand loop: keep drawing only while something is still animating, then sleep until the next touch.
      if (animating) schedule();
    };

    // Request at most one frame; called again by track() on touch and after a resize.
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(render);
    };
    wakeRender.current = schedule;

    const observer = new ResizeObserver(() => { buildGrid(); schedule(); });
    observer.observe(surface);
    buildGrid();
    schedule();

    return () => {
      wakeRender.current = () => undefined;
      cancelAnimationFrame(raf);
      raf = 0;
      observer.disconnect();
    };
  }, []);

  const track = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const now = performance.now();
    const points = trail.current;
    const previous = points[points.length - 1];
    if (!previous || Math.hypot(x - previous.x, y - previous.y) >= 2.5) {
      points.push({ x, y, time: now });
      if (points.length > 180) points.splice(0, points.length - 180);
    }
    wakeRender.current();
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!padActive) { remote.unsupported('Trackpad unavailable', POINTER_FALLBACK); return; }
    // Pointer capture keeps reporting relative movement even when the finger leaves the pad.
    // Do not clamp these deltas to the visual edge: captured movement remains continuous.
    e.currentTarget.setPointerCapture(e.pointerId);
    onUse?.();
    if (!motionMode) track(e);
    else if (motionSettings.holdToMove) motionRef.current?.engage(TAP_MAX_MS);
    else motionRef.current?.freeze();
    gesture.current = {
      down: true,
      lastX: e.clientX,
      lastY: e.clientY,
      lastMoveAt: performance.now(),
      startX: e.clientX,
      startY: e.clientY,
      startT: performance.now(),
      moved: 0,
      accumX: 0,
      accumY: 0,
      swiped: false,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!padActive || motionMode || (e.target as HTMLElement).closest('button')) return;
    track(e);
    const g = gesture.current;
    if (!g.down) return;
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    const now = performance.now();
    const elapsed = Math.max(8, Math.min(80, now - g.lastMoveAt));
    g.lastMoveAt = now;
    g.moved = Math.max(g.moved, Math.hypot(e.clientX - g.startX, e.clientY - g.startY));
    if (dpadSwipeMode) {
      g.accumX += dx;
      g.accumY += dy;
      if (Math.abs(g.accumX) >= SWIPE_STEP_PX || Math.abs(g.accumY) >= SWIPE_STEP_PX) {
        if (Math.abs(g.accumX) >= Math.abs(g.accumY)) {
          remote.action(g.accumX > 0 ? 'right' : 'left');
          g.accumX = 0;
          g.accumY = 0;
        } else {
          remote.action(g.accumY > 0 ? 'down' : 'up');
          g.accumX = 0;
          g.accumY = 0;
        }
        g.swiped = true;
      }
      return;
    }
    if (dx || dy) {
      // Fast swipes gain extra reach; slow movements keep the base gain for accurate placement.
      const speed = Math.hypot(dx, dy) / elapsed; // CSS pixels per millisecond
      const t = Math.min(1, speed / 1.1);
      const eased = t * t * (3 - 2 * t);
      const gain = appSettings.trackpadSensitivity * (1 + appSettings.trackpadAcceleration * eased);
      const rect = e.currentTarget.getBoundingClientRect();
      const padAspect = rect.width / Math.max(1, rect.height);
      const tvAspect = 16 / 9;
      // Compensate for a tall/narrow phone pad so a full-width swipe covers a comparable
      // fraction of a widescreen TV as a full-height swipe does (and vice versa).
      const horizontalFit = padAspect < tvAspect ? Math.min(1.6, tvAspect / padAspect) : 1;
      const verticalFit = padAspect > tvAspect ? Math.min(1.6, padAspect / tvAspect) : 1;
      remote.move(dx * gain * horizontalFit, dy * gain * verticalFit);
    }
  };

  const endGesture = (cancelled: boolean) => {
    if (!padActive) return;
    const g = gesture.current;
    if (g.down && !cancelled) {
      if (motionMode) {
        // In air-mouse mode the pad is a click surface only: finger contact never moves the cursor.
        if (!motionSettings.holdToMove || performance.now() - gesture.current.startT < TAP_MAX_MS) remote.click('left');
      } else {
        const isTap = performance.now() - g.startT < TAP_MAX_MS && g.moved < TAP_MAX_DISTANCE && !g.swiped;
        if (isTap) {
          if (dpadSwipeMode) remote.action('ok');
          else remote.click('left');
        }
      }
    }
    if (g.down && motionMode) {
      motionRef.current?.disengage();
      if (!motionSettings.holdToMove) motionRef.current?.release();
    }
    g.down = false;
  };

  return (
    <section
      aria-label={dpadSwipeMode ? 'Trackpad D-pad navigation' : 'Trackpad'}
      className={cx('relative h-full min-h-0 w-full overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low', !padActive && 'opacity-50')}
    >
      <div
        ref={surfaceRef}
        className="absolute inset-0 cursor-crosshair touch-none overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => endGesture(false)}
        onPointerCancel={() => endGesture(true)}
      >
        <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
        <div className="pointer-events-none absolute left-3 top-2 flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container px-gutter-sm py-gutter-xs opacity-85 dark:border-dark-outline-variant dark:bg-dark-surface-container">
          <Icon name="touch_app" size={14} className="text-light-primary dark:text-dark-primary" />
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">{dpadSwipeMode ? 'Trackpad · D-pad' : 'Trackpad'}</span>
        </div>
        <FeedbackPill />
        <div className="absolute right-3 top-2 z-10 flex items-center gap-1.5">
          <button
            type="button"
            aria-pressed={motionMode}
            onClick={() => { void toggleMotionMode(); }}
            className={cx(
              'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 font-label text-label-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
              motionMode
                ? 'border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary'
                : 'border-light-outline-variant bg-light-surface-container text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant',
            )}
          >
            <Icon name="screen_rotation" size={15} />
            {motionMode ? (motionSettings.holdToMove ? 'Hold to aim' : 'Aim · tap to click') : 'Motion mouse'}
          </button>
          <button type="button" aria-label="Motion mouse settings" title="Motion mouse settings" onClick={() => setSettingsOpen(true)} className="flex h-8 w-8 items-center justify-center rounded-full border border-light-outline-variant bg-light-surface-container text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant">
            <Icon name="tune" size={16} />
          </button>
        </div>
      </div>

      <MotionSettingsDialog open={settingsOpen} settings={motionSettings} onChange={updateMotionSettings} onCalibrate={recalibrateMotion} motionActive={motionMode} calibrationStatus={calibrationStatus} readSensors={readMotionSensors} readMotion={readMotion} setTvOutput={setTvOutput} onClose={() => setSettingsOpen(false)} />

      <div className="absolute inset-x-0 bottom-0 z-10 grid h-8 grid-cols-2 divide-x divide-light-outline-variant/70 border-t border-light-outline-variant/70 bg-light-surface-container/85 dark:divide-dark-outline-variant/70 dark:border-dark-outline-variant/70 dark:bg-dark-surface-container/85">
          {(['left', 'right'] as const).map((side) => (
            <button
              key={side}
              type="button"
              // Freeze the air mouse while a button is pressed so the click lands where you aimed.
              onPointerDown={() => motionRef.current?.freeze()}
              onPointerUp={() => motionRef.current?.release()}
              onPointerCancel={() => motionRef.current?.release()}
              onPointerLeave={(e) => { if (e.buttons) motionRef.current?.release(); }}
              onClick={() => {
                if (pointerSupported) remote.click(side);
                else if (dpadSwipeMode) remote.action(side === 'left' ? 'ok' : 'back');
                else remote.unsupported('Trackpad unavailable', POINTER_FALLBACK);
              }}
              className={cx("font-label text-label-sm text-light-on-surface-variant transition-colors duration-key-press hover:bg-light-surface-container active:bg-light-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container dark:active:bg-dark-surface-container-high", !padActive && "cursor-not-allowed")}
            >
              {dpadSwipeMode ? (side === 'left' ? 'OK' : 'Back') : (side === 'left' ? 'Left Click' : 'Right Click')}
            </button>
          ))}
        </div>
    </section>
  );
}

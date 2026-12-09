import { useEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';

import { useFeedback, useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import { Icon } from './Icon';

const DOT_SPACING = 12;
const BASE_RADIUS = 1.05;
const MAX_RADIUS = 3.3;
const EFFECT_RADIUS = 42;
const BASE_COLOR = { r: 156, g: 163, b: 175, a: 0.3 };
const ACTIVE_COLOR = { r: 249, g: 115, b: 22, a: 0.95 };
const SENSITIVITY = 1.6;
const TAP_MAX_MS = 220;
const TAP_MAX_DISTANCE = 6;
const TRAIL_LIFETIME_MS = 680;
const POINTER_FALLBACK = 'The current TV connection does not support mouse-pointer movement or trackpad clicks. Use the on-screen D-pad and OK button to navigate the TV instead.';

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

export function Padmouse() {
  const remote = useRemote();
  const pointerSupported = remote.capabilities.pointer;
  const [motionMode, setMotionMode] = useState(false);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trail = useRef<Array<{ x: number; y: number; time: number }>>([]);
  const gesture = useRef({ down: false, lastX: 0, lastY: 0, startX: 0, startY: 0, startT: 0, moved: 0 });

  // Use absolute phone orientation changes rather than angular velocity. This makes
  // aiming the phone at the TV feel like a handheld air-mouse and avoids time-based jumps.
  useEffect(() => {
    if (!motionMode || !pointerSupported) return;
    let lastBeta: number | null = null;
    let lastGamma: number | null = null;
    let smoothX = 0;
    let smoothY = 0;
    const wrapAngle = (value: number) => ((value + 180) % 360 + 360) % 360 - 180;
    const onOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta === null || event.gamma === null) return;
      const beta = event.beta;
      const gamma = event.gamma;
      if (lastBeta === null || lastGamma === null) {
        lastBeta = beta;
        lastGamma = gamma;
        return;
      }

      let deltaX = wrapAngle(gamma - lastGamma);
      let deltaY = wrapAngle(beta - lastBeta);
      lastBeta = beta;
      lastGamma = gamma;

      // Filter sensor jitter, apply a small dead zone, and cap per-event movement.
      if (Math.abs(deltaX) < 0.12) deltaX = 0;
      if (Math.abs(deltaY) < 0.12) deltaY = 0;
      smoothX = smoothX * 0.25 + deltaX * 0.75;
      smoothY = smoothY * 0.25 + deltaY * 0.75;
      const dx = Math.max(-26, Math.min(26, smoothX * 5.2));
      const dy = Math.max(-22, Math.min(22, smoothY * 5.2));
      if (Math.abs(dx) > 0.18 || Math.abs(dy) > 0.18) remote.move(dx, dy);
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, [motionMode, pointerSupported, remote]);

  const toggleMotionMode = async () => {
    if (motionMode) {
      setMotionMode(false);
      return;
    }
    if (!pointerSupported) {
      remote.unsupported('Motion mouse unavailable', POINTER_FALLBACK);
      return;
    }
    const orientationConstructor = (window as Window & {
      DeviceOrientationEvent?: typeof DeviceOrientationEvent & { requestPermission?: () => Promise<'granted' | 'denied'> };
    }).DeviceOrientationEvent;
    if (!orientationConstructor) {
      remote.unsupported('Motion sensors unavailable', 'This phone or WebView does not expose device-orientation events. Use the touch trackpad instead.');
      return;
    }
    try {
      if (orientationConstructor.requestPermission) {
        const permission = await orientationConstructor.requestPermission();
        if (permission !== 'granted') {
          remote.unsupported('Motion permission denied', 'Allow motion sensor access in the system prompt, then enable Motion mouse again.');
          return;
        }
      }
      setMotionMode(true);
    } catch {
      remote.unsupported('Motion mouse unavailable', 'The phone did not allow access to its orientation sensors. Use the touch trackpad instead.');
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
      const dpr = window.devicePixelRatio || 1;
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
      ctx.clearRect(0, 0, width, height);
      const now = performance.now();
      const activeTrail = trail.current.filter((point) => now - point.time < TRAIL_LIFETIME_MS);
      trail.current = activeTrail;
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
      raf = requestAnimationFrame(render);
    };

    const observer = new ResizeObserver(buildGrid);
    observer.observe(surface);
    buildGrid();
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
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
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!pointerSupported) { remote.unsupported('Trackpad unavailable', POINTER_FALLBACK); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!motionMode) track(e);
    gesture.current = {
      down: true,
      lastX: e.clientX,
      lastY: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      startT: performance.now(),
      moved: 0,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerSupported || motionMode || (e.target as HTMLElement).closest('button')) return;
    track(e);
    const g = gesture.current;
    if (!g.down) return;
    const dx = e.clientX - g.lastX;
    const dy = e.clientY - g.lastY;
    g.lastX = e.clientX;
    g.lastY = e.clientY;
    g.moved = Math.max(g.moved, Math.hypot(e.clientX - g.startX, e.clientY - g.startY));
    if (dx || dy) remote.move(dx * SENSITIVITY, dy * SENSITIVITY);
  };

  const endGesture = (cancelled: boolean) => {
    if (!pointerSupported) return;
    const g = gesture.current;
    if (g.down && !cancelled) {
      if (motionMode) {
        // In air-mouse mode the pad is a click surface only: finger contact never moves the cursor.
        remote.click('left');
      } else {
        const isTap = performance.now() - g.startT < TAP_MAX_MS && g.moved < TAP_MAX_DISTANCE;
        if (isTap) remote.click('left');
      }
    }
    g.down = false;
  };

  return (
    <section
      aria-label="Trackpad"
      className={cx('relative h-full w-full aspect-video overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low', !pointerSupported && 'opacity-50')}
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
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Trackpad · 16:9</span>
        </div>
        <FeedbackPill />
        <button
          type="button"
          aria-pressed={motionMode}
          onClick={() => { void toggleMotionMode(); }}
          className={cx(
            'absolute right-3 top-2 z-10 inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 font-label text-label-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent',
            motionMode
              ? 'border-light-primary bg-light-primary text-light-on-primary dark:border-dark-primary dark:bg-dark-primary dark:text-dark-on-primary'
              : 'border-light-outline-variant bg-light-surface-container text-light-on-surface-variant dark:border-dark-outline-variant dark:bg-dark-surface-container dark:text-dark-on-surface-variant',
          )}
        >
          <Icon name="screen_rotation" size={15} />
          {motionMode ? 'Aim · tap to click' : 'Motion mouse'}
        </button>
      </div>

      {!motionMode && (
        <div className="absolute inset-x-0 bottom-0 z-10 grid h-8 grid-cols-2 divide-x divide-light-outline-variant/70 border-t border-light-outline-variant/70 bg-light-surface-container/85 dark:divide-dark-outline-variant/70 dark:border-dark-outline-variant/70 dark:bg-dark-surface-container/85">
          {(['left', 'right'] as const).map((side) => (
            <button
              key={side}
              type="button"
              onClick={() => pointerSupported ? remote.click(side) : remote.unsupported('Trackpad unavailable', POINTER_FALLBACK)}
              className={cx("font-label text-label-sm text-light-on-surface-variant transition-colors duration-key-press hover:bg-light-surface-container active:bg-light-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container dark:active:bg-dark-surface-container-high", !pointerSupported && "cursor-not-allowed")}
            >
              {side === 'left' ? 'Left Click' : 'Right Click'}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

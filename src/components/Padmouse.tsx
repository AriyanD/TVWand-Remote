import { useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';

import { useFeedback, useRemote } from '../hooks/RemoteContext';
import { cx } from '../lib/cx';
import { Icon } from './Icon';

const DOT_SPACING = 18;
const BASE_RADIUS = 1.6;
const MAX_RADIUS = 5.2;
const EFFECT_RADIUS = 64;
const BASE_COLOR = { r: 156, g: 163, b: 175, a: 0.3 };
const ACTIVE_COLOR = { r: 168, g: 85, b: 247, a: 1.0 };
const SENSITIVITY = 1.6;
const TAP_MAX_MS = 220;
const TAP_MAX_DISTANCE = 6;
const POINTER_FADE_MS = 1100;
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
        'pointer-events-none absolute right-3 top-3 rounded-full bg-light-primary px-gutter-sm py-gutter-xs text-light-on-primary transition-opacity duration-300 dark:bg-dark-primary dark:text-dark-on-primary',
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
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointer = useRef({ x: -999, y: -999, active: false });
  const fadeTimer = useRef<number>();
  const gesture = useRef({ down: false, lastX: 0, lastY: 0, startX: 0, startY: 0, startT: 0, moved: 0 });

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
      const p = pointer.current;
      for (const dot of dots) {
        let target = 0;
        if (p.active) {
          const dist = Math.hypot(dot.x - p.x, dot.y - p.y);
          if (dist < EFFECT_RADIUS) {
            const t = 1 - dist / EFFECT_RADIUS;
            target = t * t;
          }
        }
        dot.intensity += (target - dot.intensity) * 0.22;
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
      window.clearTimeout(fadeTimer.current);
      observer.disconnect();
    };
  }, []);

  const keepPointerVisible = () => {
    window.clearTimeout(fadeTimer.current);
    pointer.current.active = true;
  };

  const track = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointer.current.x = e.clientX - rect.left;
    pointer.current.y = e.clientY - rect.top;
    keepPointerVisible();
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointerSupported) { remote.unsupported('Trackpad unavailable', POINTER_FALLBACK); return; }
    e.currentTarget.setPointerCapture(e.pointerId);
    track(e);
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
    if (!pointerSupported) return;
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

  const endGesture = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!pointerSupported) return;
    const g = gesture.current;
    if (g.down && !cancelled) {
      const isTap = performance.now() - g.startT < TAP_MAX_MS && g.moved < TAP_MAX_DISTANCE;
      if (isTap) remote.click('left');
    }
    g.down = false;
    if (cancelled) pointer.current.active = false;
    if (e.pointerType === 'mouse') keepPointerVisible();
  };

  const onPointerLeave = () => {
    window.clearTimeout(fadeTimer.current);
    fadeTimer.current = window.setTimeout(() => {
      pointer.current.active = false;
    }, POINTER_FADE_MS);
  };

  return (
    <section
      aria-label="Trackpad"
      className={cx('relative flex h-full min-h-0 w-full flex-col overflow-hidden rounded-lg border border-light-outline-variant bg-light-surface-container-low dark:border-dark-outline-variant dark:bg-dark-surface-container-low', !pointerSupported && 'opacity-50')}
    >
      <div
        ref={surfaceRef}
        className="relative min-h-0 flex-1 cursor-crosshair touch-none overflow-hidden"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endGesture(e, false)}
        onPointerCancel={(e) => endGesture(e, true)}
        onPointerLeave={onPointerLeave}
      >
        <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" />
        <div className="pointer-events-none absolute left-3 top-2 flex items-center gap-gutter-xs rounded-full border border-light-outline-variant bg-light-surface-container px-gutter-sm py-gutter-xs opacity-85 dark:border-dark-outline-variant dark:bg-dark-surface-container">
          <Icon name="touch_app" size={14} className="text-light-primary dark:text-dark-primary" />
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">Padmouse</span>
        </div>
        <FeedbackPill />
      </div>

      <div className="grid shrink-0 grid-cols-2 divide-x divide-light-outline-variant border-t border-light-outline-variant dark:divide-dark-outline-variant dark:border-dark-outline-variant">
        {(['left', 'right'] as const).map((side) => (
          <button
            key={side}
            type="button"
            onClick={() => pointerSupported ? remote.click(side) : remote.unsupported('Trackpad unavailable', POINTER_FALLBACK)}
            className={cx("h-8 font-label text-label-sm text-light-on-surface-variant transition-colors duration-key-press hover:bg-light-surface-container active:bg-light-surface-container-high focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container dark:active:bg-dark-surface-container-high", !pointerSupported && "cursor-not-allowed")}
          >
            {side === 'left' ? 'Left Click' : 'Right Click'}
          </button>
        ))}
      </div>
    </section>
  );
}

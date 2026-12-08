import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent, MouseEvent } from 'react';

const INITIAL_DELAY_MS = 380;
const REPEAT_INTERVAL_MS = 110;

/**
 * Returns button handlers. With `enabled`, holding the button repeats the action
 * (volume, D-pad, backspace…). Without it, it's a plain click.
 */
export function useHoldRepeat(onTrigger: () => void, enabled: boolean) {
  const latest = useRef(onTrigger);
  latest.current = onTrigger;
  const timers = useRef<{ timeout?: number; interval?: number }>({});

  const stop = useCallback(() => {
    window.clearTimeout(timers.current.timeout);
    window.clearInterval(timers.current.interval);
  }, []);

  useEffect(() => stop, [stop]);

  if (!enabled) {
    return { onClick: () => latest.current() };
  }

  return {
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      latest.current();
      stop();
      timers.current.timeout = window.setTimeout(() => {
        timers.current.interval = window.setInterval(() => latest.current(), REPEAT_INTERVAL_MS);
      }, INITIAL_DELAY_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // detail === 0 → keyboard-activated click (Enter / Space) for accessibility
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      if (e.detail === 0) latest.current();
    },
    onContextMenu: (e: MouseEvent<HTMLButtonElement>) => e.preventDefault(),
  };
}

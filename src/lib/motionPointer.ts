/**
 * Gyroscope-based air-mouse engine.
 *
 * The phone is treated as a laser pointer. Its angular velocity (device frame) is turned into
 * "pointer moves right" / "pointer moves up" rates like this:
 *
 *   tip velocity = w x p          (p = the axis of the phone that points at the TV)
 *   vertical     = tip . vHat     (vHat = gravity projected onto the plane perpendicular to p)
 *   horizontal   = tip . rHat     (rHat = p x vHat, i.e. "right" as seen along p)
 *
 * Because vHat comes from gravity, the mapping is automatically corrected for roll, and because
 * the horizontal axis is derived from the pointing axis (and not only from gravity) a wrist
 * swing keeps its full strength when the phone is tilted. The previous engine used the gravity
 * projected yaw only (w . up), which loses cos(tilt) of the wrist motion and leaks forearm twist
 * into the horizontal axis -- that is why left/right felt weak and unreliable while up/down was fine.
 *
 * The old behaviour is still available as aimMode = 'classic'.
 */
export type AimMode = 'auto' | 'top' | 'back' | 'side' | 'classic';
export type HorizontalSource = 'auto' | 'phone' | 'world';

export interface MotionSettings {
  sensitivity: number;
  deadZone: number;
  smoothing: number;
  invertX: boolean;
  invertY: boolean;
  /** Which part of the phone points at the TV. 'auto' follows the way the phone is tilted. */
  aimMode: AimMode;
  /** Where horizontal movement is read from: phone axes (wrist swing), gravity yaw (whole-arm turn) or the stronger of both. */
  horizontalSource: HorizontalSource;
  /** Extra multiplier applied to the horizontal axis only. */
  horizontalScale: number;
  /** Tremor filter (deg/s) for the horizontal axis only. */
  horizontalDeadZone: number;
  /** Responsiveness of the horizontal axis only (higher = faster, lower = smoother). */
  horizontalSmoothing: number;
  /** Exchange the pointer's horizontal and vertical axes (fixes left/right moving up/down). */
  swapAxes: boolean;
  /** Fine rotation of the pointer direction in degrees, applied after swapping (-45..45). */
  aimRotation: number;
  /** Extra multiplier applied to the vertical axis only. */
  verticalScale: number;
  /** 0 = linear pointer speed, 1 = default curve, above 1 = stronger acceleration. */
  acceleration: number;
  /** 0 = off. Slows and steadies the pointer during small movements (0..1). */
  precision: number;
  /** Move the pointer only while a finger is held on the pad. */
  holdToMove: boolean;
}

export const DEFAULT_MOTION_SETTINGS: MotionSettings = {
  sensitivity: 1.6,
  deadZone: 0.5,
  smoothing: 0.6,
  invertX: false,
  invertY: false,
  aimMode: 'auto',
  horizontalSource: 'auto',
  horizontalScale: 1,
  horizontalDeadZone: 0.5,
  horizontalSmoothing: 0.6,
  swapAxes: false,
  aimRotation: 0,
  verticalScale: 1,
  acceleration: 1,
  precision: 0.3,
  holdToMove: false,
};

export interface MotionDiagnostics {
  /** Bias-corrected angular velocity of the phone axes X, Y, Z in deg/s. */
  gyro: [number, number, number];
  /** Angle between the phone's screen normal and the vertical, in degrees (0 = flat, 90 = upright). */
  tilt: number;
  /** Final pointer rates after swap / rotation / reversing, deg/s (right / up positive). */
  horizontal: number;
  vertical: number;
  /** The aim mode that is actually used right now (auto resolves to top / back). */
  aim: 'top' | 'back' | 'side' | 'classic';
}

const SETTINGS_KEY = 'pulsecast.motionSettings';
const WARMUP_SAMPLES = 24;
const WARMUP_MOTION = 12;
const WARMUP_TIMEOUT_MS = 2500;
const BIAS_STILL_THRESHOLD = 2.5;
const GRAVITY_SMOOTHING = 0.08;
const MIN_GRAVITY = 4;
const MIN_FRAME = 0.2;
const AUTO_TOP_FULL = 0.55;
const AUTO_BACK_FULL = 0.3;
const MAX_DT = 0.05;
const MIN_DT = 0.001;
const ACCEL_REF_SPEED = 120;
const PRECISION_LOW = 3;
const PRECISION_HIGH = 40;
const CLICK_COOLDOWN_MS = 140;
const CLICK_UNDO_MS = 90;

type Vec3 = [number, number, number];
type Frame = 'top' | 'back' | 'side';

const POINT_AXIS: Record<Frame, Vec3> = {
  top: [0, 1, 0],
  back: [0, 0, -1],
  side: [1, 0, 0],
};

export interface MotionPointerOptions {
  gravitySign: 1 | -1;
}

export class MotionPointer {
  private gravity: Vec3 | null = null;
  private up: Vec3 = [0, 0, 1];
  private bias: Vec3 = [0, 0, 0];
  private warmCount = 0;
  private warmStart = 0;
  private ready = false;
  private lastT: number | null = null;
  private smoothH = 0;
  private smoothV = 0;
  private holding = false;
  private engagedFrom = Infinity;
  private cooldownUntil = 0;
  private history: Array<{ t: number; dx: number; dy: number }> = [];
  private frames: Partial<Record<Frame, Vec3>> = {};
  private settings: MotionSettings;
  private muted = false;
  private tap = { dx: 0, dy: 0 };
  private diag: MotionDiagnostics = { gyro: [0, 0, 0], tilt: 0, horizontal: 0, vertical: 0, aim: 'top' };

  constructor(
    private readonly emit: (dx: number, dy: number) => void,
    private readonly options: MotionPointerOptions,
    settings: MotionSettings = DEFAULT_MOTION_SETTINGS,
  ) {
    this.settings = { ...settings };
  }

  setSettings(settings: MotionSettings): void {
    this.settings = { ...settings };
  }

  /** True once the gyro has completed its stationary-bias warm-up. */
  isReady(): boolean {
    return this.ready;
  }

  diagnostics(): MotionDiagnostics {
    return this.diag;
  }

  /** Keep processing sensors and diagnostics, but suppress movement sent to the TV. */
  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /** Motion accumulated since the last read, in the same units sent to the TV. */
  takeMotion(): { dx: number; dy: number } {
    const motion = this.tap;
    this.tap = { dx: 0, dy: 0 };
    return motion;
  }

  /** Re-learn the stationary gyro bias. Keep the phone still until calibration completes. */
  calibrate(): void {
    this.bias = [0, 0, 0];
    this.warmCount = 0;
    this.ready = false;
    this.lastT = null;
    this.gravity = null;
    this.up = [0, 0, 1];
    this.frames = {};
    this.smoothH = 0;
    this.smoothV = 0;
    this.history = [];
    this.tap = { dx: 0, dy: 0 };
    this.cooldownUntil = performance.now() + 250;
  }

  /** Hold-to-move: allow movement after `delayMs`, so a quick tap never moves the pointer. */
  engage(delayMs: number, now = performance.now()): void {
    this.engagedFrom = now + delayMs;
  }

  disengage(): void {
    this.engagedFrom = Infinity;
  }

  freeze(now = performance.now()): void {
    this.holding = true;
    let sx = 0;
    let sy = 0;
    for (const item of this.history) {
      if (now - item.t <= CLICK_UNDO_MS) { sx += item.dx; sy += item.dy; }
    }
    this.history = [];
    this.smoothH = 0;
    this.smoothV = 0;
    if ((sx || sy) && !this.muted) this.emit(-sx, -sy);
  }

  release(now = performance.now()): void {
    this.holding = false;
    this.cooldownUntil = now + CLICK_COOLDOWN_MS;
  }

  handle(event: DeviceMotionEvent): boolean {
    const rate = event.rotationRate;
    if (!rate || rate.alpha == null || rate.beta == null || rate.gamma == null) return false;

    const t = Number.isFinite(event.timeStamp) && event.timeStamp > 0 ? event.timeStamp : performance.now();
    const prevT = this.lastT;
    this.lastT = t;
    this.updateGravity(event.accelerationIncludingGravity);

    // Device-frame angular velocity: beta=X, gamma=Y, alpha=Z (degrees/second).
    const w: Vec3 = [rate.beta, rate.gamma, rate.alpha];
    if (!this.ready) {
      // Learn the resting bias, but only while the phone really is still. If the user is waving the
      // phone around when the mode is switched on, start over (up to a timeout) instead of baking
      // that motion into the bias -- a wrong Z bias shows up as a constant sideways drift.
      if (this.warmCount === 0) this.warmStart = t;
      const motion = Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]);
      if (this.warmCount > 3 && motion > WARMUP_MOTION && t - this.warmStart < WARMUP_TIMEOUT_MS) {
        this.warmCount = 0;
        this.bias = [...w];
        return true;
      }
      this.warmCount += 1;
      const k = this.warmCount === 1 ? 1 : 0.18;
      for (let i = 0; i < 3; i++) this.bias[i] += (w[i] - this.bias[i]) * k;
      if (this.warmCount >= WARMUP_SAMPLES) this.ready = true;
      return true;
    }
    const residual = Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]);
    if (residual < BIAS_STILL_THRESHOLD) {
      for (let i = 0; i < 3; i++) this.bias[i] += (w[i] - this.bias[i]) * 0.025;
    }
    if (prevT === null) return true;

    const dt = Math.min(MAX_DT, Math.max(MIN_DT, (t - prevT) / 1000));
    const c: Vec3 = [w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]];
    const mapped = this.mapAxes(c);
    const s = this.settings;
    let h = s.swapAxes ? mapped.v : mapped.h;
    let v = s.swapAxes ? mapped.h : mapped.v;
    if (s.aimRotation) {
      const angle = (s.aimRotation * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      [h, v] = [h * cos - v * sin, h * sin + v * cos];
    }
    this.diag = {
      gyro: c,
      tilt: (Math.acos(Math.min(1, Math.abs(this.up[2]))) * 180) / Math.PI,
      horizontal: s.invertX ? -h : h,
      vertical: s.invertY ? -v : v,
      aim: mapped.aim,
    };


    const filteredH = softDeadZone(h, s.horizontalDeadZone);
    const filteredV = softDeadZone(v, s.deadZone);
    const smoothH = Math.min(0.95, Math.max(0.05, s.horizontalSmoothing));
    const smoothV = Math.min(0.95, Math.max(0.05, s.smoothing));
    const precision = clamp(s.precision, 0, 1);
    const slowness = (rateNow: number) => precision * (1 - smoothStep(PRECISION_LOW, PRECISION_HIGH, rateNow));
    const steady = 1 - 0.6 * slowness(Math.hypot(filteredH, filteredV));
    this.smoothH = this.smoothH * (1 - smoothH * steady) + filteredH * smoothH * steady;
    this.smoothV = this.smoothV * (1 - smoothV * steady) + filteredV * smoothV * steady;

    if (this.holding || t < this.cooldownUntil) return true;

    const speed = Math.hypot(this.smoothH, this.smoothV);
    const x = Math.min(1, speed / ACCEL_REF_SPEED);
    // acceleration = 1 preserves the original 0.6x..1.6x curve; 0 is perfectly linear.
    const accel = clamp(s.acceleration, 0, 1.5);
    const gain = (1 - 0.4 * accel + accel * (x * x * (3 - 2 * x))) * (1 - 0.6 * slowness(speed));
    const scale = 12 * s.sensitivity * gain * dt;
    const dx = (s.invertX ? -1 : 1) * this.smoothH * scale * s.horizontalScale;
    const dy = (s.invertY ? 1 : -1) * this.smoothV * scale * s.verticalScale;
    if (dx === 0 && dy === 0) return true;

    const send = !this.muted && (!s.holdToMove || t >= this.engagedFrom);
    // Only movement that reached the TV may be undone by freeze().
    if (send) this.history.push({ t, dx, dy });
    while (this.history.length && t - this.history[0].t > 250) this.history.shift();
    this.tap.dx += dx;
    this.tap.dy += dy;
    if (send) this.emit(dx, dy);
    return true;
  }

  /** Turn the bias-corrected gyro vector into pointer rates (h: right+, v: up+). */
  private mapAxes(w: Vec3): { h: number; v: number; aim: MotionDiagnostics['aim'] } {
    const up = this.up;
    const yaw = dot(w, up);
    const mode = this.settings.aimMode;

    // Legacy mapping: yaw follows gravity, pitch is the phone's X axis.
    const classic = { h: -yaw, v: w[0] - up[0] * yaw };
    if (mode === 'classic') return { ...classic, aim: 'classic' };

    let ray: { h: number; v: number } | null = null;
    let aim: MotionDiagnostics['aim'] = 'top';
    if (mode === 'auto') {
      // Flat-ish phone: the top edge is the pointer. Upright phone: the back is the pointer.
      const top = this.aim(w, 'top');
      const back = this.aim(w, 'back');
      // Signed on purpose: with the screen facing down the two models move in opposite directions, so never blend there.
      const k = smoothStep(AUTO_BACK_FULL, AUTO_TOP_FULL, up[2]);
      if (top && back) ray = { h: back.h + (top.h - back.h) * k, v: back.v + (top.v - back.v) * k };
      else ray = top ?? back;
      aim = k >= 0.5 ? 'top' : 'back';
    } else {
      ray = this.aim(w, mode);
      aim = mode;
    }
    if (!ray) return { ...classic, aim: 'classic' };

    const world = -yaw;
    let h: number;
    switch (this.settings.horizontalSource) {
      case 'world': h = world; break;
      case 'phone': h = ray.h; break;
      default: {
        // Follow whichever of the two is moving more, with a smooth cross-fade so there is no jump.
        const a = world * world;
        const b = ray.h * ray.h;
        const m = a + b > 1e-9 ? a / (a + b) : 0.5;
        h = world * m + ray.h * (1 - m);
      }
    }
    return { h, v: ray.v, aim };
  }

  /** Pointer rates when `frame` is the axis of the phone that points at the TV. */
  private aim(w: Vec3, frame: Frame): { h: number; v: number } | null {
    const p = POINT_AXIS[frame];
    const d = dot(this.up, p);
    const perp: Vec3 = [this.up[0] - d * p[0], this.up[1] - d * p[1], this.up[2] - d * p[2]];
    const n = Math.hypot(perp[0], perp[1], perp[2]);
    // When the pointing axis is (almost) vertical, gravity says nothing about roll: keep the last good frame.
    if (n >= MIN_FRAME) this.frames[frame] = [perp[0] / n, perp[1] / n, perp[2] / n];
    const vHat = this.frames[frame];
    if (!vHat) return null;
    const rHat = cross(p, vHat);
    const tip = cross(w, p);
    return { h: dot(tip, rHat), v: dot(tip, vHat) };
  }

  private updateGravity(accel: DeviceMotionEventAcceleration | null): void {
    if (!accel || accel.x == null || accel.y == null || accel.z == null) return;
    const g: Vec3 = [accel.x, accel.y, accel.z];
    if (!this.gravity) this.gravity = g;
    else for (let i = 0; i < 3; i++) this.gravity[i] += (g[i] - this.gravity[i]) * GRAVITY_SMOOTHING;
    const magnitude = Math.hypot(this.gravity[0], this.gravity[1], this.gravity[2]);
    if (magnitude < MIN_GRAVITY) return;
    const sign = this.options.gravitySign / magnitude;
    this.up = [this.gravity[0] * sign, this.gravity[1] * sign, this.gravity[2] * sign];
  }
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function smoothStep(edge0: number, edge1: number, value: number): number {
  const x = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return x * x * (3 - 2 * x);
}

function softDeadZone(value: number, deadZone: number): number {
  const magnitude = Math.abs(value) - deadZone;
  return magnitude <= 0 ? 0 : Math.sign(value) * magnitude;
}

export function detectGravitySign(): 1 | -1 {
  const ctor = (window as unknown as { DeviceMotionEvent?: { requestPermission?: unknown } }).DeviceMotionEvent;
  return typeof ctor?.requestPermission === 'function' ? -1 : 1;
}

const AIM_MODES: AimMode[] = ['auto', 'top', 'back', 'side', 'classic'];
const HORIZONTAL_SOURCES: HorizontalSource[] = ['auto', 'phone', 'world'];

export function loadMotionSettings(): MotionSettings {
  try {
    const stored = window.localStorage.getItem(SETTINGS_KEY);
    if (!stored) return { ...DEFAULT_MOTION_SETTINGS };
    const value = JSON.parse(stored) as Partial<MotionSettings>;
    const d = DEFAULT_MOTION_SETTINGS;
    const finite = (input: unknown, fallback: number) => (typeof input === 'number' && Number.isFinite(input) ? input : fallback);
    return {
      sensitivity: clamp(Number(value.sensitivity) || d.sensitivity, 0.25, 4),
      deadZone: clamp(finite(value.deadZone, d.deadZone), 0, 3),
      smoothing: clamp(Number(value.smoothing) || d.smoothing, 0.05, 0.95),
      invertX: Boolean(value.invertX),
      invertY: Boolean(value.invertY),
      // Settings saved by older versions have no aimMode (they used axisMode) and simply get the new default.
      aimMode: AIM_MODES.includes(value.aimMode as AimMode) ? (value.aimMode as AimMode) : d.aimMode,
      horizontalSource: HORIZONTAL_SOURCES.includes(value.horizontalSource as HorizontalSource) ? (value.horizontalSource as HorizontalSource) : d.horizontalSource,
      horizontalScale: clamp(Number(value.horizontalScale) || d.horizontalScale, 0.25, 3),
      horizontalDeadZone: clamp(finite(value.horizontalDeadZone, finite(value.deadZone, d.horizontalDeadZone)), 0, 3),
      horizontalSmoothing: clamp(Number(value.horizontalSmoothing) || finite(value.smoothing, d.horizontalSmoothing), 0.05, 0.95),
      swapAxes: Boolean(value.swapAxes),
      aimRotation: clamp(finite(value.aimRotation, d.aimRotation), -45, 45),
      verticalScale: clamp(Number(value.verticalScale) || d.verticalScale, 0.25, 3),
      acceleration: clamp(finite(value.acceleration, d.acceleration), 0, 1.5),
      precision: clamp(finite(value.precision, d.precision), 0, 1),
      holdToMove: Boolean(value.holdToMove),
    };
  } catch {
    return { ...DEFAULT_MOTION_SETTINGS };
  }
}

export function saveMotionSettings(settings: MotionSettings): void {
  try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

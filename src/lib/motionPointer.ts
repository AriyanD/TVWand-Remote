/**
 * Gyroscope-based air-mouse engine.
 * Rotation is integrated over event time, with gravity-projected yaw and a configurable
 * pitch axis. Settings are persisted by the UI and can be changed without restarting sensors.
 */
export interface MotionSettings {
  sensitivity: number;
  deadZone: number;
  smoothing: number;
  invertX: boolean;
  invertY: boolean;
  axisMode: 'portrait' | 'landscape';
}

export const DEFAULT_MOTION_SETTINGS: MotionSettings = {
  sensitivity: 1.6,
  deadZone: 0.5,
  smoothing: 0.6,
  invertX: false,
  invertY: false,
  axisMode: 'portrait',
};

const SETTINGS_KEY = 'pulsecast.motionSettings';
const WARMUP_SAMPLES = 24;
const BIAS_STILL_THRESHOLD = 2.5;
const GRAVITY_SMOOTHING = 0.08;
const MIN_GRAVITY = 4;
const MAX_DT = 0.05;
const MIN_DT = 0.001;
const ACCEL_REF_SPEED = 120;
const GAIN_SLOW = 0.6;
const GAIN_FAST = 1.6;
const CLICK_COOLDOWN_MS = 140;
const CLICK_UNDO_MS = 90;

type Vec3 = [number, number, number];

export interface MotionPointerOptions {
  gravitySign: 1 | -1;
}

export class MotionPointer {
  private gravity: Vec3 | null = null;
  private up: Vec3 = [0, 0, 1];
  private bias: Vec3 = [0, 0, 0];
  private samples = 0;
  private lastT: number | null = null;
  private smoothYaw = 0;
  private smoothPitch = 0;
  private holding = false;
  private cooldownUntil = 0;
  private history: Array<{ t: number; dx: number; dy: number }> = [];
  private settings: MotionSettings;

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

  /** Re-learn the stationary gyro bias. Keep the phone still until calibration completes. */
  calibrate(): void {
    this.bias = [0, 0, 0];
    this.samples = 0;
    this.lastT = null;
    this.gravity = null;
    this.up = [0, 0, 1];
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    this.history = [];
    this.cooldownUntil = performance.now() + 250;
  }

  freeze(now = performance.now()): void {
    this.holding = true;
    let sx = 0;
    let sy = 0;
    for (const item of this.history) {
      if (now - item.t <= CLICK_UNDO_MS) { sx += item.dx; sy += item.dy; }
    }
    this.history = [];
    this.smoothYaw = 0;
    this.smoothPitch = 0;
    if (sx || sy) this.emit(-sx, -sy);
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
    this.samples += 1;
    const residual = Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]);
    if (this.samples <= WARMUP_SAMPLES || residual < BIAS_STILL_THRESHOLD) {
      const k = this.samples <= WARMUP_SAMPLES ? 0.18 : 0.025;
      for (let i = 0; i < 3; i++) this.bias[i] += (w[i] - this.bias[i]) * k;
    }
    if (this.samples <= WARMUP_SAMPLES || prevT === null) return true;

    const dt = Math.min(MAX_DT, Math.max(MIN_DT, (t - prevT) / 1000));
    const wx = w[0] - this.bias[0];
    const wy = w[1] - this.bias[1];
    const wz = w[2] - this.bias[2];

    // Horizontal pointer movement comes from yaw around the gravity axis.
    // Vertical pointer movement comes from pitch around the phone's screen-right axis.
    // Project that screen axis onto the plane perpendicular to gravity so the two
    // controls stay independent regardless of how the phone is tilted.
    const horizontal = wx * this.up[0] + wy * this.up[1] + wz * this.up[2];
    const screenRight: Vec3 = this.settings.axisMode === 'landscape'
      ? [0, 1, 0]
      : [1, 0, 0];
    const rightDotUp = screenRight[0] * this.up[0] + screenRight[1] * this.up[1] + screenRight[2] * this.up[2];
    let rightX = screenRight[0] - this.up[0] * rightDotUp;
    let rightY = screenRight[1] - this.up[1] * rightDotUp;
    let rightZ = screenRight[2] - this.up[2] * rightDotUp;
    let rightLength = Math.hypot(rightX, rightY, rightZ);

    // If the selected screen axis is almost parallel to gravity (phone held sideways),
    // use the other device axis as a stable fallback.
    if (rightLength < 0.2) {
      const fallback: Vec3 = this.settings.axisMode === 'landscape'
        ? [1, 0, 0]
        : [0, 1, 0];
      const fallbackDot = fallback[0] * this.up[0] + fallback[1] * this.up[1] + fallback[2] * this.up[2];
      rightX = fallback[0] - this.up[0] * fallbackDot;
      rightY = fallback[1] - this.up[1] * fallbackDot;
      rightZ = fallback[2] - this.up[2] * fallbackDot;
      rightLength = Math.hypot(rightX, rightY, rightZ);
    }

    if (rightLength > 0) {
      rightX /= rightLength;
      rightY /= rightLength;
      rightZ /= rightLength;
    }
    const vertical = wx * rightX + wy * rightY + wz * rightZ;

    horizontal = softDeadZone(horizontal, this.settings.deadZone);
    vertical = softDeadZone(vertical, this.settings.deadZone);
    const smoothing = Math.min(0.95, Math.max(0.05, this.settings.smoothing));
    this.smoothYaw = this.smoothYaw * (1 - smoothing) + horizontal * smoothing;
    this.smoothPitch = this.smoothPitch * (1 - smoothing) + vertical * smoothing;

    if (this.holding || t < this.cooldownUntil) return true;

    const speed = Math.hypot(this.smoothYaw, this.smoothPitch);
    const x = Math.min(1, speed / ACCEL_REF_SPEED);
    const gain = GAIN_SLOW + (GAIN_FAST - GAIN_SLOW) * (x * x * (3 - 2 * x));
    const scale = 12 * this.settings.sensitivity * gain * dt;
    const dx = (this.settings.invertX ? 1 : -1) * this.smoothYaw * scale;
    const dy = (this.settings.invertY ? 1 : -1) * this.smoothPitch * scale;
    if (dx === 0 && dy === 0) return true;

    this.history.push({ t, dx, dy });
    while (this.history.length && t - this.history[0].t > 250) this.history.shift();
    this.emit(dx, dy);
    return true;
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

function softDeadZone(value: number, deadZone: number): number {
  const magnitude = Math.abs(value) - deadZone;
  return magnitude <= 0 ? 0 : Math.sign(value) * magnitude;
}

export function detectGravitySign(): 1 | -1 {
  const ctor = (window as unknown as { DeviceMotionEvent?: { requestPermission?: unknown } }).DeviceMotionEvent;
  return typeof ctor?.requestPermission === 'function' ? -1 : 1;
}

export function loadMotionSettings(): MotionSettings {
  try {
    const stored = window.localStorage.getItem(SETTINGS_KEY);
    if (!stored) return { ...DEFAULT_MOTION_SETTINGS };
    const value = JSON.parse(stored) as Partial<MotionSettings>;
    return {
      sensitivity: clamp(Number(value.sensitivity) || DEFAULT_MOTION_SETTINGS.sensitivity, 0.25, 4),
      deadZone: clamp(Number.isFinite(value.deadZone) ? Number(value.deadZone) : DEFAULT_MOTION_SETTINGS.deadZone, 0, 3),
      smoothing: clamp(Number(value.smoothing) || DEFAULT_MOTION_SETTINGS.smoothing, 0.05, 0.95),
      invertX: Boolean(value.invertX),
      invertY: Boolean(value.invertY),
      axisMode: value.axisMode === 'landscape' ? 'landscape' : 'portrait',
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

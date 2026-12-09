/**
 * Gyro "air mouse" engine.
 *
 * Uses gyroscope angular velocity and gravity projection instead of differencing Euler angles:
 * yaw is projected onto world-up, pitch follows the phone's X axis, and roll is ignored.
 * Time integration makes pointer speed independent of sensor event rate.
 */
export const COUNTS_PER_DEGREE = 12;
const INVERT_X = false;
const INVERT_Y = false;
const WARMUP_SAMPLES = 20;
const BIAS_STILL_THRESHOLD = 2.5;
const DEAD_ZONE = 0.5;
const SMOOTHING = 0.6;
const GRAVITY_SMOOTHING = 0.08;
const MIN_GRAVITY = 4;
const MAX_DT = 0.05;
const MIN_DT = 0.001;
const ACCEL_REF_SPEED = 120;
const GAIN_SLOW = 0.6;
const GAIN_FAST = 1.6;
const CLICK_COOLDOWN_MS = 120;
const CLICK_UNDO_MS = 80;

type Vec3 = [number, number, number];

export interface MotionPointerOptions {
  /** +1 on Android / Chrome, -1 on iOS Safari. */
  gravitySign: 1 | -1;
}

export class MotionPointer {
  multiplier = 1;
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

  constructor(
    private readonly emit: (dx: number, dy: number) => void,
    private readonly options: MotionPointerOptions,
  ) {}

  /** Freeze the cursor on touch and roll back the small shake immediately before it. */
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

  /** Keep the cursor frozen briefly after release while the phone settles. */
  release(now = performance.now()): void {
    this.holding = false;
    this.cooldownUntil = now + CLICK_COOLDOWN_MS;
  }

  /** Feed a devicemotion event. Returns false if gyroscope data is unavailable. */
  handle(event: DeviceMotionEvent): boolean {
    const rate = event.rotationRate;
    if (!rate || rate.alpha == null || rate.beta == null || rate.gamma == null) return false;

    const t = Number.isFinite(event.timeStamp) && event.timeStamp > 0 ? event.timeStamp : performance.now();
    const prevT = this.lastT;
    this.lastT = t;
    this.updateGravity(event.accelerationIncludingGravity);

    // Device frame: X=right edge, Y=top edge, Z=out of screen; beta=X, gamma=Y, alpha=Z.
    const w: Vec3 = [rate.beta, rate.gamma, rate.alpha];

    this.samples += 1;
    const residual = Math.hypot(w[0] - this.bias[0], w[1] - this.bias[1], w[2] - this.bias[2]);
    if (this.samples <= WARMUP_SAMPLES || residual < BIAS_STILL_THRESHOLD) {
      const k = this.samples <= WARMUP_SAMPLES ? 0.2 : 0.03;
      for (let i = 0; i < 3; i++) this.bias[i] += (w[i] - this.bias[i]) * k;
    }
    if (this.samples <= WARMUP_SAMPLES || prevT === null) return true;

    const dt = Math.min(MAX_DT, Math.max(MIN_DT, (t - prevT) / 1000));
    const wx = w[0] - this.bias[0];
    const wy = w[1] - this.bias[1];
    const wz = w[2] - this.bias[2];

    const yawRate = softDeadZone(wx * this.up[0] + wy * this.up[1] + wz * this.up[2]);
    const pitchRate = softDeadZone(wx);
    this.smoothYaw = this.smoothYaw * (1 - SMOOTHING) + yawRate * SMOOTHING;
    this.smoothPitch = this.smoothPitch * (1 - SMOOTHING) + pitchRate * SMOOTHING;

    if (this.holding || t < this.cooldownUntil) return true;

    const speed = Math.hypot(this.smoothYaw, this.smoothPitch);
    const x = Math.min(1, speed / ACCEL_REF_SPEED);
    const gain = GAIN_SLOW + (GAIN_FAST - GAIN_SLOW) * (x * x * (3 - 2 * x));
    const scale = COUNTS_PER_DEGREE * this.multiplier * gain * dt;
    const dx = (INVERT_X ? 1 : -1) * this.smoothYaw * scale;
    const dy = (INVERT_Y ? 1 : -1) * this.smoothPitch * scale;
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
    const mag = Math.hypot(this.gravity[0], this.gravity[1], this.gravity[2]);
    if (mag < MIN_GRAVITY) return;
    const s = this.options.gravitySign / mag;
    this.up = [this.gravity[0] * s, this.gravity[1] * s, this.gravity[2] * s];
  }
}

function softDeadZone(value: number): number {
  const magnitude = Math.abs(value) - DEAD_ZONE;
  return magnitude <= 0 ? 0 : Math.sign(value) * magnitude;
}

/** iOS Safari exposes accelerationIncludingGravity with the opposite sign. */
export function detectGravitySign(): 1 | -1 {
  const ctor = (window as unknown as { DeviceMotionEvent?: { requestPermission?: unknown } }).DeviceMotionEvent;
  return typeof ctor?.requestPermission === 'function' ? -1 : 1;
}

const SCALE_KEY = 'pulsecast.motionScale';
export const MOTION_SCALES = [0.5, 0.75, 1, 1.5, 2, 3] as const;

export function loadMotionScale(): number {
  try {
    const stored = Number(window.localStorage.getItem(SCALE_KEY));
    return (MOTION_SCALES as readonly number[]).includes(stored) ? stored : 1;
  } catch {
    return 1;
  }
}

export function saveMotionScale(value: number): void {
  try { window.localStorage.setItem(SCALE_KEY, String(value)); } catch { /* storage unavailable */ }
}

/**
 * Synthetic check of the motion mouse axis mapping (no phone needed).
 * Run with:  npx tsx scripts/motion-sim.ts
 */
import { DEFAULT_MOTION_SETTINGS, MotionPointer } from '../src/lib/motionPointer';
import type { MotionSettings } from '../src/lib/motionPointer';

type V = [number, number, number];
type M = [V, V, V]; // rows

const mul = (a: M, b: M): M => a.map((_, i) => [0, 1, 2].map((j) => a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j])) as M;
const rotX = (a: number): M => [[1, 0, 0], [0, Math.cos(a), -Math.sin(a)], [0, Math.sin(a), Math.cos(a)]];
const rodrigues = (w: V, dt: number): M => {
  const ang = Math.hypot(...w) * dt;
  if (ang < 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const [x, y, z] = w.map((c) => c / Math.hypot(...w));
  const c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
  return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
};
const toDevice = (R: M, v: V): V => [0, 1, 2].map((j) => R[0][j] * v[0] + R[1][j] * v[1] + R[2][j] * v[2]) as V; // R^T v

type Motion = (R: M) => V; // device-frame angular velocity (deg/s)

function run(tiltDeg: number, motion: Motion, settings: Partial<MotionSettings>, seconds = 1) {
  let dx = 0, dy = 0;
  const p = new MotionPointer((x, y) => { dx += x; dy += y; }, { gravitySign: 1 }, { ...DEFAULT_MOTION_SETTINGS, ...settings });
  let R = rotX((tiltDeg * Math.PI) / 180);
  const dt = 1 / 60;
  let t = 1000;
  const feed = (w: V) => {
    const g = toDevice(R, [0, 0, 9.81]);
    p.handle({ rotationRate: { alpha: w[2], beta: w[0], gamma: w[1] }, accelerationIncludingGravity: { x: g[0], y: g[1], z: g[2] }, timeStamp: (t += dt * 1000) } as unknown as DeviceMotionEvent);
  };
  for (let i = 0; i < 60; i++) feed([0, 0, 0]); // still: warm-up
  dx = dy = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const w = motion(R);
    feed(w);
    R = mul(R, rodrigues(w, (dt * Math.PI) / 180)); // w is deg/s
  }
  return { dx: Math.round(dx), dy: Math.round(dy) };
}

const worldYawLeft: Motion = (R) => toDevice(R, [0, 0, 40]); // turn whole phone left about the vertical, 40 deg/s
const wristLeft: Motion = () => [0, 0, 40]; // wrist swing about the phone's Z axis (left)
const twistAboutLongAxis: Motion = () => [0, 40, 0]; // forearm twist, should not move the pointer sideways
const pitchUp: Motion = () => [40, 0, 0]; // raise the top edge

const modes: Array<[string, Partial<MotionSettings>]> = [
  ['classic (old)', { aimMode: 'classic' }],
  ['auto (new)', { aimMode: 'auto' }],
];
const tilts = [0, 30, 45, 60, 90];
const cases: Array<[string, Motion]> = [['turn left (about vertical)', worldYawLeft], ['wrist swing left (phone Z)', wristLeft], ['forearm twist (phone Y)', twistAboutLongAxis], ['pitch up (phone X)', pitchUp]];

for (const [name, motion] of cases) {
  console.log('\n' + name + '  -> expected: left = negative dx, up = negative dy');
  for (const [label, s] of modes) {
    console.log('  ' + label.padEnd(14) + ' ' + tilts.map((tilt) => { const r = run(tilt, motion, s); return tilt + '°: dx=' + String(r.dx).padStart(5) + ' dy=' + String(r.dy).padStart(5); }).join(' | '));
  }
}


// ---- direction fixes: swap / reverse / trim -------------------------------------------------
console.log('\nDirection fixes (flat phone, 40°/s):  wrist swing left  |  pitch up');
const fixes: Array<[string, Partial<MotionSettings>]> = [
  ['default', {}],
  ['swapAxes', { swapAxes: true }],
  ['swapAxes + reverse H', { swapAxes: true, invertX: true }],
  ['swapAxes + reverse V', { swapAxes: true, invertY: true }],
  ['trim +30°', { aimRotation: 30 }],
  ['vertical ×2', { verticalScale: 2 }],
  ['acceleration off', { acceleration: 0 }],
];
for (const [label, s] of fixes) {
  const a = run(0, wristLeft, s);
  const b = run(0, pitchUp, s);
  console.log(\`  \${label.padEnd(22)} left: dx=\${String(a.dx).padStart(5)} dy=\${String(a.dy).padStart(5)} | up: dx=\${String(b.dx).padStart(5)} dy=\${String(b.dy).padStart(5)}\`);
}

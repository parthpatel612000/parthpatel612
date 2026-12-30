// Kill Web, first person: the player's drone. Two flight modes on one body: Assist turns where you point and holds itself up,
// Acro is raw rates, thrust and gravity. Close, fast flying builds Flow, which charges the burst and feeds the boost.
import { THREE, V3, clamp, damp, lerp, smooth, wrap, hyp, D2R } from '../kit.js';

export const FRAMES = {
  sparrow: { name: 'Sparrow', note: 'The all-rounder', speed: 1, turn: 1, hull: 100, cell: 1, color: 0xff7a2f },
  whippet: { name: 'Whippet', note: 'Fast in a line, light on armor', speed: 1.16, turn: 0.94, hull: 75, cell: 1, color: 0x35c2ff },
  midge: { name: 'Midge', note: 'Tiny and very quick to turn', speed: 0.94, turn: 1.25, hull: 80, cell: 1.1, color: 0xb6f04a },
  mule: { name: 'Mule', note: 'Heavy shell, deep battery', speed: 0.92, turn: 0.88, hull: 150, cell: 1.25, color: 0xffd23f },
};
// what each upgrade level fits: motors (speed and turning), battery cells, shell, and the pulse that does the hitting
export const FIT = [{ motor: 0, cell: 0, shell: 0, pulse: 0 }, { motor: 1, cell: 2, shell: 1, pulse: 1 }, { motor: 3, cell: 3, shell: 3, pulse: 3 }];
const R = 0.42, UP = V3(0, 1, 0), X = V3(1, 0, 0), Z = V3(0, 0, 1);

export class Drone {
  constructor(world, frame, up = {}) {
    this.w = world; this.f = frame; this.up = up; this.p = V3(); this.v = V3(); this.q = new THREE.Quaternion(); this.fwd = V3(0, 0, -1); this.right = V3(1, 0, 0); this.upv = V3(0, 1, 0); this.maxHull = frame.hull * (1 + 0.2 * (up.shell || 0)); this.maxE = 100 * frame.cell * (1 + 0.2 * (up.cell || 0)); this.reset(V3(), 0);
  }
  reset(p, yaw, sp = 0) { this.p.copy(p); this.yaw = yaw; this.pitch = 0; this.roll = 0; this.yr = this.pr = 0; this.om = V3(); this.sp = this.speed = sp; this.pose(); this.v.copy(this.fwd).multiplyScalar(sp); this.hull = this.maxHull; this.e = this.maxE; this.flow = this.flow || 0; this.inv = 1.6; this.dead = 0; this.hurt = 0; this.near = 9; this.prox = 0; this.wash = 0; this.boostOn = 0; this.thr = 0.3; this.dist = 9; this.combo = 0; this.comboT = 0; }
  pose() { const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw); this.q.setFromAxisAngle(UP, this.yaw).multiply(_a.setFromAxisAngle(X, this.pitch)).multiply(_a.setFromAxisAngle(Z, this.roll)); this.axes(); return cy + sy; }
  axes() { this.fwd.set(0, 0, -1).applyQuaternion(this.q); this.right.set(1, 0, 0).applyQuaternion(this.q); this.upv.set(0, 1, 0).applyQuaternion(this.q); }
  // inp: sx sy (steer), th (throttle), st (strafe), boost, brake, acro
  step(dt, inp, ev) {
    if (this.dead > 0) { this.dead -= dt; return; } const F = this.f, w = this.w; this.inv = Math.max(0, this.inv - dt); this.hurt = Math.max(0, this.hurt - dt); this.calm = (this.calm || 0) + dt; if (this.calm > 4.5) this.hull = Math.max(this.hull, Math.min(this.maxHull * (this.mend || 1), this.hull + this.maxHull * 0.09 * dt)); const p0y = this.p.y, tn = F.turn * (1 + 0.07 * (this.up.motor || 0)), sf = F.speed * (1 + 0.05 * (this.up.motor || 0));
    const can = inp.boost && this.e > 1 && !this.dry; if (this.e <= 1) this.dry = true; else if (this.e > this.maxE * 0.25) this.dry = false; this.boostOn = damp(this.boostOn, can ? 1 : 0, can ? 7 : 4, dt); if (can) this.e = Math.max(0, this.e - 21 * dt); else this.e = Math.min(this.maxE, this.e + (11 + this.flow * 0.05) * dt);
    if (inp.acro) this.acro(dt, inp, tn, sf); else {
      const k = 9 * tn, slow = lerp(1, 0.78, this.boostOn); this.yr = damp(this.yr, -inp.sx * 2.55 * tn * slow, k, dt); this.pr = damp(this.pr, inp.sy * 2.05 * tn * slow, k, dt); this.yaw += this.yr * dt; this.pitch = clamp(this.pitch + this.pr * dt, -1.42, 1.42); if (Math.abs(inp.sy) < 0.05) this.pitch = damp(this.pitch, 0, 0.28, dt);
      this.roll = damp(this.roll, -inp.sx * 0.98 - inp.st * 0.42, 6.5, dt); this.pose();
      const cruise = 25, want = (inp.brake ? 0 : inp.th > 0 ? lerp(cruise, 39, inp.th) : lerp(cruise, 7, -inp.th)) * sf + this.boostOn * 25 * sf; this.sp = damp(this.sp, want, inp.brake ? 3.4 : want > this.sp ? 1.7 + this.boostOn * 1.6 : 1.25, dt);
      _v.copy(this.fwd).multiplyScalar(this.sp).addScaledVector(this.right, inp.st * 13 * sf); if (inp.brake) _v.addScaledVector(UP, inp.sy * 7); const g = 3.7 * tn; this.v.x = damp(this.v.x, _v.x, g, dt); this.v.y = damp(this.v.y, _v.y, g, dt); this.v.z = damp(this.v.z, _v.z, g, dt); if (this.sp < 13) this.v.y -= (13 - this.sp) * 0.16 * dt; this.thr = damp(this.thr, clamp((this.sp / 40) + Math.abs(inp.sx) * 0.2 + this.boostOn * 0.4, 0.2, 1.3), 5, dt);
    }
    if (w.wind) this.v.addScaledVector(w.wind(this.p, _w), dt); this.p.addScaledVector(this.v, dt); const s = this.speed = this.v.length();
    // propwash: the shake of flying back through your own air, on hard turns and drops
    this.wash = damp(this.wash, clamp(hyp(this.yr, this.pr) * 0.09 * (s / 40) + (this.v.y < -14 ? 0.3 : 0) + this.boostOn * 0.25, 0, 0.8), 5, dt); this.collide(dt, ev, p0y); this.flowStep(dt, ev); if (w.ceil && this.p.y > w.ceil) { this.p.y = w.ceil; this.v.y = Math.min(0, this.v.y); }
  }
  acro(dt, inp, tn, sf) {
    const rate = 11.5 * tn, k = 14; this.om.x = damp(this.om.x, inp.sy * rate * 0.72, k, dt); this.om.z = damp(this.om.z, -inp.sx * rate * 0.85, k, dt); this.om.y = damp(this.om.y, -inp.st * rate * 0.36, k, dt);
    this.q.multiply(_a.setFromEuler(_e.set(this.om.x * dt, this.om.y * dt, this.om.z * dt))).normalize(); this.axes(); this.thr = damp(this.thr, clamp((inp.th + 1) / 2, 0, 1) + this.boostOn * 0.55, 16, dt);
    // the camera is tilted up from the props, so thrust points up and forward of the view
    const tilt = 32 * D2R; _v.copy(this.upv).multiplyScalar(Math.cos(tilt)).addScaledVector(this.fwd, Math.sin(tilt)).multiplyScalar(this.thr * 47 * sf); this.v.addScaledVector(_v, dt); this.v.y -= 15.5 * dt; const d = this.v.length(); this.v.multiplyScalar(Math.exp(-(0.24 + d * 0.0075) * dt)); this.sp = Math.max(0, this.v.dot(this.fwd)); this.yaw = Math.atan2(-this.fwd.x, -this.fwd.z); this.pitch = Math.asin(clamp(this.fwd.y, -1, 1)); this.roll = Math.atan2(-this.right.y, this.upv.y); this.yr = this.om.y; this.pr = this.om.x;
  }
  collide(dt, ev) {
    const w = this.w, p = this.p; let best = 9; for (let i = 0; i < 2; i++) { const s = w.S.near(p.x, p.y, p.z); if (!s) break; best = Math.min(best, w.S.d); if (w.S.d >= R) break; const nx = w.S.nx, ny = w.S.ny, nz = w.S.nz; if (s.vx || s.vz) { this.v.x -= s.vx; this.v.y -= s.vy; this.v.z -= s.vz; } this.touch(nx, ny, nz, R - w.S.d, ev, s); if (s.vx || s.vz) { this.v.x += s.vx; this.v.y += s.vy; this.v.z += s.vz; } }
    const h = w.floor(p.x, p.z), hy = p.y - h; if (hy < 14) best = Math.min(best, Math.max(0, hy)); if (hy < R) { const e = 0.8, nx = w.floor(p.x - e, p.z) - w.floor(p.x + e, p.z), nz = w.floor(p.x, p.z - e) - w.floor(p.x, p.z + e), l = hyp(nx, 2 * e, nz); this.touch(nx / l, 2 * e / l, nz / l, (R - hy) * (2 * e / l), ev, null); if (p.y < h + 0.05 && 2 * e / l > 0.5) p.y = h + 0.05; } if (w.walls) for (const [a, b] of SIDE) { if (w.floor(p.x + a * 1.1, p.z + b * 1.1) > p.y) best = Math.min(best, 0.7); else if (w.floor(p.x + a * 2.5, p.z + b * 2.5) > p.y) best = Math.min(best, 1.9); } this.dist = best;
  }
  touch(nx, ny, nz, push, ev, solid) {
    this.p.x += nx * push; this.p.y += ny * push; this.p.z += nz * push; const vn = this.v.x * nx + this.v.y * ny + this.v.z * nz; if (vn >= 0) return; const hit = -vn; this.v.x -= nx * vn * 1.35; this.v.y -= ny * vn * 1.35; this.v.z -= nz * vn * 1.35; this.sp = Math.max(4, this.sp - hit * 0.7); if (this.inv > 0 || hit < 2.5) return;
    // glance off and lose some shell; square on at speed is a crash
    if (hit > 21) this.damage(hit * 1.9, ev, 'crash'); else this.damage(hit * 0.95, ev, 'scrape'); this.inv = Math.max(this.inv, 0.25); if (solid && solid.tag && solid.tag.bump) solid.tag.bump(hit);
  }
  damage(a, ev, why) { if (this.safe || this.dead > 0 || (this.inv > 0 && why !== 'crash')) return; this.hull -= a; this.calm = 0; this.hurt = Math.min(1, 0.25 + a / 40); this.combo = 0; if (ev) ev('hurt', { a, why }); if (this.hull <= 0) { this.hull = 0; this.dead = 1.7; this.flow = Math.max(0, this.flow - 40); if (ev) ev('dead', { why }); } }
  flowStep(dt, ev) {
    const s = this.speed, d = this.dist, on = s > 17 && d < 3.4 ? (3.4 - d) / 3 : 0; this.prox = damp(this.prox, on, 10, dt); if (on) { this.flow = Math.min(100, this.flow + on * s * 0.34 * dt * (1 + this.combo * 0.12)); this.comboT = 1.6; this.near = Math.min(this.near, d); }
    // a gap: something close on both sides at once
    this.gapT = Math.max(0, (this.gapT || 0) - dt); if (d > 3.2) this.open = true; if (s > 16 && !this.gapT && d < 2.6 && this.open !== false) { const S = this.w.S, p = this.p, r = this.right; S.near(p.x + r.x * 1.7, p.y + r.y * 1.7, p.z + r.z * 1.7); const a = S.d; S.near(p.x - r.x * 1.7, p.y - r.y * 1.7, p.z - r.z * 1.7); if (a < 0.9 && S.d < 0.9) { this.gapT = 1.3; this.open = false; this.combo = Math.min(9, this.combo + 1); this.comboT = 2.6; this.flow = Math.min(100, this.flow + 9); if (ev) ev('gap', { n: this.combo }); } } if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; this.near = 9; } }
  }
  // the picture: a wide lens that bends with speed and shakes in dirty air
  camera(cam, t, calm = 1) { const s = this.wash * calm + this.hurt * 0.5 * calm; cam.position.copy(this.p).addScaledVector(this.upv, 0.06); cam.quaternion.copy(this.q).multiply(_a.setFromEuler(_e.set((Math.sin(t * 71) + Math.sin(t * 113) * 0.6) * 0.0042 * s, Math.sin(t * 89) * 0.003 * s, (Math.sin(t * 97) + Math.sin(t * 61)) * 0.0062 * s))); const f = 80 + smooth(18, 62, this.speed || 0) * 13 + this.boostOn * 5; if (Math.abs(cam.fov - f) > 0.02) { cam.fov = lerp(cam.fov, f, 0.12); cam.updateProjectionMatrix(); } }
}
const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]], _a = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'XYZ'), _v = V3(), _w = V3();
export { wrap };

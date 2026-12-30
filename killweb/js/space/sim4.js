// S4 Lifeline: time the transfer burn, close on a spinning freighter, match its spin, dock, then stop the spin. Pure logic.
import { rng, clamp, damp } from './data.js';

export const R1 = 1.14, R2 = 1.46, MU4 = 0.0507;
const W1 = Math.sqrt(MU4 / (R1 * R1 * R1)), W2 = Math.sqrt(MU4 / (R2 * R2 * R2)), AT = (R1 + R2) / 2, TT = Math.PI * Math.sqrt(AT * AT * AT / MU4), LEAD = Math.PI - W2 * TT, WARP = 3.3;
const hyp = Math.hypot;

export class RescueSim {
  constructor({ pace = 1, mk = 1, seed = 1 } = {}) {
    const k = pace - 1, R = this.rand = rng(seed); this.pace = pace; this.mk = mk;
    const w = mk >= 3 ? 1.25 : 1;
    this.c = { air: [195, 172, 154, 139, 126][k] + (mk >= 2 ? 20 : 0), win: [0.95, 0.75, 0.6, 0.48, 0.38][k], spin: [9, 13, 17, 21, 25][k], tolL: [1.7, 1.5, 1.3, 1.15, 1][k] * w, tolV: [2.4, 2.1, 1.8, 1.6, 1.4][k] * w, tolR: [4.5, 4, 3.5, 3, 2.6][k] * w, rocks: [5, 8, 11, 14, 17][k], vent: [99, 15, 12, 10, 8.5][k], ventF: [0, 1.5, 1.9, 2.3, 2.7][k], strain: [0.52, 0.58, 0.64, 0.7, 0.76][k] };
    this.t = 0; this.phase = 'wait'; this.pt = 0; this.outcome = null; this.events = []; this.score = 0; this.air = this.c.air; this.airMax = this.c.air; this.hull = 4; this.fuel = 100; this.hits = 0;
    this.mod = {}; this.th1 = -1.35; this.th2 = this.th1 + LEAD + (W1 - W2) * (12 + R() * 4); this.tries = 0;
    this.objectives = [
      { id: 'reach', label: 'Reach the Marigold', state: 'open', prog: '' }, { id: 'dock', label: 'Dock and stop the spin', state: 'open', prog: '' },
      { id: 'air', label: 'More than 30 s of air to spare', bonus: true, state: 'open' }, { id: 'clean', label: 'No collisions', bonus: true, state: 'open' }];
  }
  obj(id) { return this.objectives.find((o) => o.id === id); }
  ev(kind, text, cat) { this.events.push({ t: this.t, kind, text, cat }); }
  go(p) { this.phase = p; this.pt = 0; this.ev('phase', p); }
  end(win, reason) { if (this.outcome) return; if (win && this.air > 30) this.obj('air').state = 'done'; this.outcome = { win, reason, t: this.t }; for (const o of this.objectives) if (o.state === 'open') o.state = win ? (o.id === 'air' ? 'failed' : 'done') : 'failed'; if (win) this.score += Math.round(this.air * 8 + this.hull * 60 + this.fuel * 2); this.ev('end', win ? 'Mission complete' : reason, win ? 'good' : 'bad'); }
  // seconds from the perfect moment to burn (negative = already past it)
  get early() { return ((this.th2 - this.th1) - LEAD) / (W1 - W2); }
  get miss() { return Math.abs((this.th2 - this.th1) - LEAD) * R2 * 6371; }
  // input: x, y translate, z forward(+1)/back(-1), roll -1..1, tap, main, alt
  step(dt, inp) {
    if (this.outcome) return; this.t += dt; this.pt += dt; for (const k in this.mod) if (this.mod[k] > 0) this.mod[k] -= dt;
    if (this.mod.auto > 0) inp = Object.assign({}, inp, bot4(this));
    if (this.phase !== 'crew') { this.air -= dt; if (this.air <= 0) { this.air = 0; this.end(false, 'the crew ran out of air'); return; } if (this.air < 30 && !this.lowAir) { this.lowAir = true; this.ev('air', 'Thirty seconds of air', 'bad'); } }
    this[this.phase + 'Step'](dt, inp);
  }
  waitStep(dt, inp) {
    this.th1 += W1 * dt; this.th2 += W2 * dt; const e = this.early;
    if (inp.tap && this.pt > 0.6) { const q = 1 - Math.abs(e) / (this.c.win * 3); this.q = clamp(q, 0, 1); this.burnE = e; this.b1 = this.th1; this.u = 0; if (q <= 0) { this.bad = true; this.ev('burn', e > 0 ? 'Burned early' : 'Burned late', 'warn'); } else { this.bad = false; this.score += Math.round(300 * this.q); this.ev('burn', Math.abs(e) < this.c.win ? 'Perfect burn' : 'Good burn', 'good'); } this.go('coast'); return; }
    if (e < -5) { this.again('Window missed. Waiting one more orbit'); }
  }
  again(why) { this.tries++; this.air -= 22; this.ev('again', why, 'bad'); this.th2 = this.th1 + LEAD + (W1 - W2) * (9 + this.rand() * 3); this.go('wait'); }
  coastStep(dt) {
    this.u += dt * WARP / TT; this.th2 += W2 * dt * WARP; const u = Math.min(1, this.u); let E = u * Math.PI; const e = (R2 - R1) / (R1 + R2); for (let i = 0; i < 6; i++) E -= (E - e * Math.sin(E) - u * Math.PI) / (1 - e * Math.cos(E)); const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)); this.cr = AT * (1 - e * Math.cos(E)); this.th1 = this.b1 + nu;
    if (this.u >= 1) { if (this.bad) { this.again('Passed too far away. Circling back'); return; } this.startApproach(); }
  }
  startApproach() {
    const R = this.rand, c = this.c, a = R() * 6.283, d = 9 + R() * 7; this.obj('reach').state = 'done';
    this.p = { x: Math.cos(a) * d, y: Math.sin(a) * d, z: 1150 + (1 - this.q) * 420, vx: (R() - 0.5) * 1.6, vy: (R() - 0.5) * 1.6, vz: -76, roll: 0, om: 0 }; this.wroll = 0; this.spin = c.spin * (R() < 0.5 ? -1 : 1); this.inv = 0; this.ventT = c.vent; this.vent = null; this.z0 = this.p.z;
    this.rocks = Array.from({ length: c.rocks }, (_, i) => { const an = R() * 6.283, rr = 1 + R() * 11; return { x: Math.cos(an) * rr, y: Math.sin(an) * rr, z: 44 + 210 * (i + 0.5) / c.rocks, r: 1.5 + R() * 1.9, vx: (R() - 0.5) * 0.7, vy: (R() - 0.5) * 0.7, a: R() * 6, s: (R() - 0.5) * 1.6 }; });
    this.go('dock');
  }
  dockStep(dt, inp) {
    const p = this.p, c = this.c, pw = this.fuel > 0 ? 1 : 0.4, ix = clamp(inp.x || 0, -1, 1), iy = clamp(inp.y || 0, -1, 1), iz = clamp(inp.z || 0, -1, 1), ir = clamp(inp.roll || 0, -1, 1); this.inv = Math.max(0, this.inv - dt);
    p.vx += ix * 3.1 * pw * dt; p.vy += iy * 3.1 * pw * dt; p.vz -= iz * 3.4 * pw * dt; p.om += ir * 13 * pw * dt; if (!ix) p.vx *= Math.exp(-0.30 * dt); if (!iy) p.vy *= Math.exp(-0.30 * dt); if (p.vz < -14 && iz > 0) p.vz += iz * 3.4 * pw * dt; this.brake = inp.main && p.vz < -5 ? 1 : 0; if (this.brake) p.vz = Math.min(-5, p.vz + 15 * dt); p.vz = Math.min(5, p.vz); p.om = clamp(p.om, -45, 45);
    this.fuel = Math.max(0, this.fuel - (Math.abs(ix) + Math.abs(iy) + Math.abs(iz) + Math.abs(ir)) * 0.95 * dt); this.jets = [ix, iy, iz, ir];
    if (p.z < 260 && p.vz < -22 && !this.fastSaid) { this.fastSaid = true; this.ev('fast', 'Too fast for the wreckage field. Brake', 'bad'); } this.ventT -= dt; if (this.mod.still > 0) { this.vent = null; this.ventT = Math.max(this.ventT, 1.5); } if (this.ventT <= 0 && p.z < 130) { const a = this.rand() * 6.283; this.vent = { t: -0.9, a }; this.ventT = c.vent * (0.8 + 0.4 * this.rand()); this.ev('vent', 'Marigold is venting', 'warn'); }
    if (this.vent) { const v = this.vent; v.t += dt; if (v.t > 0 && v.t < 1.1) { p.vx += Math.cos(v.a) * c.ventF * dt; p.vy += Math.sin(v.a) * c.ventF * dt; } if (v.t > 1.3) this.vent = null; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.roll += p.om * dt; this.wroll += this.spin * dt; const L = hyp(p.x, p.y); if (L > 26) { p.x *= 26 / L; p.y *= 26 / L; p.vx *= 0.5; p.vy *= 0.5; } if (p.z > this.z0 + 20) { p.z = this.z0 + 20; p.vz = Math.min(0, p.vz); }
    // drifting wreckage is fixed in space, so it turns past the window as the ship rolls
    const cr = Math.cos(p.roll * Math.PI / 180), sr = Math.sin(p.roll * Math.PI / 180), X = p.x * cr - p.y * sr, Y = p.x * sr + p.y * cr; this.X = X; this.Y = Y;
    for (const r of this.rocks) { if (r.gone) continue; if (!(this.mod.hold > 0)) { r.x += r.vx * dt; r.y += r.vy * dt; } r.a += r.s * dt; const q = hyp(r.x, r.y); if (q > 14) { r.vx -= r.x * 0.02 * dt; r.vy -= r.y * 0.02 * dt; } if (this.inv <= 0 && Math.abs(p.z - r.z) < Math.max(2.4 + r.r * 0.5, -p.vz * dt)) { const d = hyp(X - r.x, Y - r.y); if (d < r.r + 2.1) { this.bump('Hit drifting wreckage'); r.vx += (r.x - X) / d * 2; r.vy += (r.y - Y) / d * 2; p.vz *= 0.4; if (this.outcome) return; } } }
    this.dRate = p.om - this.spin; this.lat = L; this.okL = L < c.tolL; this.okR = Math.abs(this.dRate) < c.tolR; this.okV = -p.vz < c.tolV;
    if (p.z <= 0) { if (this.okL && this.okR && this.okV) { p.z = 0; this.lock = { L, v: -p.vz, r: this.dRate }; this.score += Math.round(400 * (1 - L / c.tolL * 0.5)); this.ev('docked', `Docked at ${(-p.vz).toFixed(1)} m/s`, 'good'); this.s = { w: this.spin, load: 0, ok: 0, kick: 3.5, slip: 0 }; p.roll = this.wroll; this.go('spin'); }
      else { if (p.vz < -20) this.hull -= 1; const why = !this.okL ? 'Off center' : !this.okR ? 'Spin not matched' : 'Too fast'; p.z = 0.2; p.vz = 3.2; p.vx *= -0.4; p.vy *= -0.4; this.bump(`${why}: bounced off the port`); } }
  }
  bump(why) { this.hits++; this.hull--; this.inv = 1.8; this.air = Math.max(1, this.air - 6); this.obj('clean').state = 'failed'; this.ev('bump', why, 'bad'); if (this.hull <= 0) this.end(false, 'the Halcyon was too damaged to continue'); }
  // hold to thrust against the spin; the joint can only take so much at once
  spinStep(dt, inp) {
    const s = this.s, c = this.c, dir = inp.main ? 1 : inp.alt ? -1 : 0, sg = Math.sign(this.spin); s.fire = damp(s.fire || 0, dir, 9, dt);
    s.w -= sg * s.fire * 2.7 * (this.mod.push > 0 ? 1.5 : 1) * dt; s.load = Math.max(0, s.load + (Math.abs(s.fire) > 0.3 ? c.strain * Math.abs(s.fire) : -0.95) * dt); this.fuel = Math.max(0, this.fuel - Math.abs(dir) * 0.8 * dt);
    if (s.load > 1) { s.load = 0.45; s.w += sg * 2; s.slip = 1; this.bump('Docking ring slipped'); if (this.outcome) return; } s.slip = Math.max(0, s.slip - dt);
    if (this.mod.still > 0) s.kick = Math.max(s.kick, 1); s.kick -= dt; if (s.kick <= 0) { s.kick = 3.6 + this.rand() * 2.4; const f = (this.rand() - 0.35) * [2, 2.6, 3.2, 3.8, 4.4][this.pace - 1]; if (Math.abs(s.w) > 3) { s.w += sg * f; this.ev('kick', 'Marigold is still venting', 'info'); } }
    this.wroll += s.w * dt; this.p.roll = this.wroll; this.obj('dock').prog = `${Math.abs(s.w).toFixed(1)}°/s`;
    if (Math.abs(s.w) < 1.1) { s.ok += dt; if (s.ok > 0.9) { this.obj('dock').state = 'done'; this.obj('dock').prog = ''; s.w = 0; this.ev('stable', 'Spin stopped. Hatch open', 'good'); this.go('crew'); } } else s.ok = 0;
  }
  crewStep() { const n = Math.min(4, Math.floor(this.pt / 1.15)); if (n > (this.aboard || 0)) { this.aboard = n; this.ev('crew', `${n} of 4 aboard`, 'good'); } if (this.pt > 6.2) this.end(true, 'Objectives complete'); }
}

export function bot4(s, o = {}) {
  const i = { x: 0, y: 0, z: 0, roll: 0, tap: false, main: false, alt: false };
  if (s.phase === 'wait') i.tap = s.early < (o.early || 0.02);
  else if (s.phase === 'dock') {
    const p = s.p, c = s.c; let gx = 0, gy = 0; const cr = Math.cos(p.roll * Math.PI / 180), sr = Math.sin(p.roll * Math.PI / 180);
    for (const r of s.rocks) { if (r.gone) continue; const dz = p.z - r.z; if (dz > -2 && dz < 34) { const rx = r.x * cr + r.y * sr, ry = -r.x * sr + r.y * cr, dx = p.x - rx, dy = p.y - ry, d = hyp(dx, dy) || 0.1, m = r.r + 5.2; if (d < m) { gx += dx / d * (m - d) * 1.6; gy += dy / d * (m - d) * 1.6; } } }
    const near = p.z < 40, tx = gx, ty = gy; const wx = clamp((tx - p.x) * 0.55, -3.4, 3.4) , wy = clamp((ty - p.y) * 0.55, -3.4, 3.4); i.x = clamp((wx - p.vx) * 2.2, -1, 1); i.y = clamp((wy - p.vy) * 2.2, -1, 1); if (Math.abs(i.x) < 0.12) i.x = 0; if (Math.abs(i.y) < 0.12) i.y = 0;
    const L = hyp(p.x, p.y); if (p.vz < -9 && p.vz * p.vz - 64 > 2 * 13 * (p.z - 250)) { i.main = true; } let v = near ? 0.35 * c.tolV + p.z * 0.14 : p.z > 300 ? 99 : 9; if (near && (L > c.tolL * 1.6 || Math.abs(p.om - s.spin) > c.tolR)) v = p.z > 7 ? v * 0.7 : -0.2; i.z = v > 50 ? 0 : clamp((v + p.vz) * 1.6, -1, 1); if (p.z < 95) i.roll = clamp((s.spin - p.om) * 0.6, -1, 1); if (Math.abs(i.roll) < 0.1) i.roll = 0;
  } else if (s.phase === 'spin') { const q = s.s, w = q.w * Math.sign(s.spin); if (q.load < 0.45) s._f = true; if (q.load > (o.load || 0.8)) s._f = false; if (Math.abs(w) > 0.8 && s._f) { if (w > 0) i.main = true; else i.alt = true; } }
  return i;
}

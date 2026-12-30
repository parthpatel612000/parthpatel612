// S3 Clean Sweep: a salvage tug, a magnetic tether and a lot of drifting junk around a crewed station. Pure logic.
// Plane coordinates in metres: x across the orbit, z along it. The station sits at the middle.
import { rng, clamp, damp } from './data.js';

export const AR = 640, KILN = { x: -205, z: 150, r: 50 }, TUG_R = 11;
// the station as a few circles, for collisions
export const HULL = [[-96, 0, 15], [-64, 0, 15], [-32, 0, 16], [0, 0, 18], [32, 0, 16], [64, 0, 15], [96, 0, 15], [0, -34, 13], [0, -62, 12], [0, 30, 13], [0, 56, 12], [-26, -58, 9], [26, -58, 9]];
export const JUNK = {
  panel: { name: 'Solar panel', m: 0.5, r: 12, val: 1 }, sat: { name: 'Dead satellite', m: 1, r: 11, val: 1 }, tank: { name: 'Spent tank', m: 1.3, r: 11, val: 1 }, fairing: { name: 'Fairing half', m: 1.1, r: 15, val: 1 }, stage: { name: 'Rocket stage', m: 3, r: 21, val: 3 },
};
const KIND = ['panel', 'sat', 'tank', 'fairing', 'sat', 'panel'];
const hyp = Math.hypot;

export class SweepSim {
  constructor({ pace = 1, mk = 1, seed = 1 } = {}) {
    const k = pace - 1; this.rand = rng(seed); this.pace = pace; this.mk = mk;
    this.c = { target: [11, 13, 15, 17, 19][k], first: [26, 22, 19, 16, 14][k], every: [27, 23, 19.5, 17, 15][k], speed: [15, 17.5, 20, 22.5, 25][k], hit: [10, 10.5, 11, 11.5, 12][k], showers: [[58, 128, 198], [54, 116, 178], [48, 102, 156, 212], [44, 92, 140, 188], [40, 82, 124, 166, 208]][k], dens: [48, 60, 74, 88, 100][k], stageAt: [92, 84, 76, 68, 60][k] };
    this.t = 0; this.phase = 'run'; this.outcome = null; this.events = []; this.score = 0;
    this.F = 68 * (mk >= 3 ? 1.2 : 1); this.grab = 78 * (mk >= 2 ? 1.35 : 1); this.recharge = 5.5 * (mk >= 3 ? 0.7 : 1);
    this.tug = { x: 60, z: 130, vx: 0, vz: 0, a: 0, thr: 0, boost: 1, boosting: false, hp: 4, inv: 0, regen: 0 }; this.tow = null; this.cand = null;
    this.junk = []; this.frags = []; this.id = 0; this.station = 100; this.ton = 0; this.count = 0; this.nextT = this.c.first; this.sh = 0; this.shower = null; this.combo = 0; this.comboT = 0; this.stageDone = false; this.saves = 0; this.mod = {}; this.pilot = {};
    for (let i = 0; i < 5; i++) this.spawnFree(i < 3);
    this.objectives = [
      { id: 'ton', label: 'Recycle debris', state: 'open', prog: `0/${this.c.target}` }, { id: 'stn', label: 'Keep Hearth Station safe', state: 'open', prog: '100%' },
      { id: 'hp', label: 'Station above 75%', bonus: true, state: 'open' }, { id: 'stage', label: 'Recycle the rocket stage', bonus: true, state: 'open' }];
  }
  obj(id) { return this.objectives.find((o) => o.id === id); }
  ev(kind, text, cat, x, z) { this.events.push({ t: this.t, kind, text, cat, x, z }); }
  end(win, reason) { if (this.outcome) return; this.outcome = { win, reason, t: this.t }; for (const o of this.objectives) if (o.state === 'open') o.state = win ? (o.id === 'stage' ? 'failed' : 'done') : 'failed'; this.ev('end', win ? 'Mission complete' : reason, win ? 'good' : 'bad'); }
  add(kind, x, z, vx, vz, o) { const J = JUNK[kind], R = this.rand; const j = Object.assign({ id: this.id++, kind, m: J.m, r: J.r, val: J.val, x, z, vx, vz, ry: R() * 6.28, spin: (R() - 0.5) * 1.1, tilt: R() * 6.28, threat: false, born: this.t }, o); this.junk.push(j); return j; }
  spawnFree(near) {
    const R = this.rand; let x, z, n = 0; do { const a = R() * 6.283, d = near ? 150 + R() * 120 : 230 + R() * 270; x = Math.cos(a) * d; z = Math.sin(a) * d * 0.8; n++; } while (n < 20 && (hyp(x - KILN.x, z - KILN.z) < 100 || hyp(x, z) < 130 || hyp(x - this.tug.x, z - this.tug.z) < 60));
    const a = R() * 6.283, v = 1.5 + R() * 4; return this.add(KIND[Math.floor(R() * KIND.length)], x, z, Math.cos(a) * v, Math.sin(a) * v);
  }
  spawnThreat(kind) {
    const R = this.rand, a = R() * 6.283, x = Math.cos(a) * AR, z = Math.sin(a) * AR * 0.86, tx = (R() - 0.5) * 130, tz = (R() - 0.5) * 50, d = hyp(tx - x, tz - z), v = this.c.speed * (0.9 + 0.2 * R()) * (kind === 'stage' ? 0.62 : 1);
    const j = this.add(kind || KIND[Math.floor(R() * KIND.length)], x, z, (tx - x) / d * v, (tz - z) / d * v, { threat: true }); this.ev('threat', `${JUNK[j.kind].name} on a collision course`, 'warn', x, z); return j;
  }
  eta(j) { const v2 = j.vx * j.vx + j.vz * j.vz; if (v2 < 1) return null; const t = -(j.x * j.vx + j.z * j.vz) / v2; if (t < 0) return null; for (let s = 0; s <= t + 8; s += 0.5) { const x = j.x + j.vx * s, z = j.z + j.vz * s; for (const h of HULL) if (hyp(x - h[0], z - h[1]) < h[2] + j.r * 0.8) return s; } return null; }
  // input: x, y (-1..1, y up on screen = -z), main pressed (tap) grabs or releases, alt held boosts
  step(dt, inp) {
    if (this.outcome) return; this.t += dt; for (const k in this.mod) if (this.mod[k] > 0) this.mod[k] -= dt; if (this.mod.auto > 0) inp = Object.assign({}, inp, bot3(this, this.pilot)); const st0 = this.station, n = 2; for (let i = 0; i < n; i++) this.sub(dt / n, inp); this.logic(dt, inp); if (this.mod.shield > 0 && this.station < st0) { this.station = st0; this.obj('stn').prog = `${Math.ceil(st0)}%`; }
  }
  sub(dt, inp) {
    const T = this.tug; let ix = clamp(inp.x || 0, -1, 1), iz = -clamp(inp.y || 0, -1, 1); const l = hyp(ix, iz); if (l > 1) { ix /= l; iz /= l; }
    T.boosting = !!inp.alt && T.boost > 0 && l > 0.15; const F = this.F * (T.boosting ? 1.85 : 1) * (this.mod.push > 0 ? 1.6 : 1), M = this.tow ? 1 + this.tow.m * 0.6 : 1; T.thr = damp(T.thr, Math.min(1, l) * (T.boosting ? 1.6 : 1), 10, dt);
    T.vx += (ix * F / M - T.vx * 0.62) * dt; T.vz += (iz * F / M - T.vz * 0.62) * dt;
    if (l > 0.1) { const want = Math.atan2(iz, ix); T.a += Math.atan2(Math.sin(want - T.a), Math.cos(want - T.a)) * (1 - Math.exp(-7 * dt)); }
    if (this.tow) { const j = this.tow, dx = j.x - T.x, dz = j.z - T.z, d = hyp(dx, dz) || 1; this.rope = damp(this.rope, 34 + j.r * 0.6, 1.4, dt); if (d > this.rope) { const nx = dx / d, nz = dz / d, rv = (j.vx - T.vx) * nx + (j.vz - T.vz) * nz, f = (d - this.rope) * 15 + rv * 5; const f2 = Math.max(0, f); j.vx -= nx * f2 / j.m * dt; j.vz -= nz * f2 / j.m * dt; T.vx += nx * f2 * 0.42 * dt; T.vz += nz * f2 * 0.42 * dt; } j.vx *= Math.exp(-0.35 * dt); j.vz *= Math.exp(-0.35 * dt); }
    T.x += T.vx * dt; T.z += T.vz * dt; const R = hyp(T.x, T.z / 0.86); if (R > AR - 30) { const k = (R - (AR - 30)) * 2.2; T.vx -= T.x / R * k * dt * 4; T.vz -= T.z / R * k * dt * 4; }
    for (const h of HULL) { const dx = T.x - h[0], dz = T.z - h[1], d = hyp(dx, dz), m = h[2] + TUG_R; if (d < m && d > 0) { const nx = dx / d, nz = dz / d, vn = T.vx * nx + T.vz * nz; T.x = h[0] + nx * m; T.z = h[1] + nz * m; if (vn < 0) { T.vx -= nx * vn * 1.5; T.vz -= nz * vn * 1.5; } } }
    for (const j of this.junk) { const k = j.threat ? (this.mod.slow > 0 ? 0.42 : 1) : this.mod.hold > 0 && j !== this.tow && !j.haul ? 0 : 1; j.x += j.vx * dt * k; j.z += j.vz * dt * k; j.ry += j.spin * dt; if (j.haul) { j.haul += dt; const u = Math.min(1, j.haul / 5), q = u * u * (3 - 2 * u); j.x = j.hx + (KILN.x - j.hx) * q; j.z = j.hz + (KILN.z - j.hz) * q; j.vx = j.vz = 0; j.towed = this.t; } }
  }
  logic(dt, inp) {
    const T = this.tug, c = this.c, R = this.rand; T.inv = Math.max(0, T.inv - dt); T.boost = this.mod.push > 0 ? 1 : clamp(T.boost + (T.boosting ? -dt / 2.4 : dt / this.recharge), 0, 1); if (T.hp < 4) { T.regen += dt; if (T.regen > 16) { T.regen = 0; T.hp++; this.ev('shield', 'Shield recharged', 'good'); } } else T.regen = 0;
    this.comboT -= dt; if (this.comboT <= 0) this.combo = 0;
    // tether: nearest piece in reach, threats first
    let best = null, bs = 1e9; for (const j of this.junk) { if (j.eaten || j.haul) continue; const d = hyp(j.x - T.x, j.z - T.z) - j.r; if (d < this.grab * (this.mod.reach > 0 ? 1.6 : 1)) { const s = d - (j.threat ? 26 : 0); if (s < bs) { bs = s; best = j; } } } this.cand = this.tow ? null : best;
    if (inp.tap) { if (this.tow) { this.ev('release', '', 'info', this.tow.x, this.tow.z); this.tow = null; } else if (best) { this.tow = best; this.rope = Math.max(30, hyp(best.x - T.x, best.z - T.z)); if (best.threat) { best.threat = false; this.saves++; this.score += 40; this.ev('save', 'Collision averted', 'good', best.x, best.z); } this.ev('grab', JUNK[best.kind].name, 'info', best.x, best.z); } else this.ev('nograb', 'Nothing in tether range', 'info'); }
    for (const j of this.junk) {
      if (j.eaten) { j.eaten += dt; const k = 1 - Math.exp(-4 * dt); j.x += (KILN.x - j.x) * k; j.z += (KILN.z - j.z) * k; j.vx = j.vz = 0; j.spin = 9; continue; }
      if (hyp(j.x - KILN.x, j.z - KILN.z) < KILN.r - 6 && (j === this.tow || this.t - (j.towed || -99) < 6)) { j.eaten = 0.01; if (this.tow === j) this.tow = null; this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 16; this.ton += j.val; this.count++; this.station = Math.min(100, this.station + 2 * j.val); const pts = j.val * 100 + (this.combo - 1) * 25; this.score += pts; if (j.kind === 'stage') { this.stageDone = true; this.obj('stage').state = 'done'; } this.ev('eat', this.combo > 1 ? `Recycled ×${this.combo}` : 'Recycled', 'good', KILN.x, KILN.z); }
      if (j === this.tow) j.towed = this.t;
      for (const h of HULL) { const dx = j.x - h[0], dz = j.z - h[1], d = hyp(dx, dz), m = h[2] + j.r * 0.8; if (d < m && d > 0) { const nx = dx / d, nz = dz / d, vn = j.vx * nx + j.vz * nz; if (vn < 0) { const sp = -vn; j.vx -= nx * vn * 1.5; j.vz -= nz * vn * 1.5; if (sp > 7 && this.t - (j.hitT || -9) > 1.5) { j.hitT = this.t; const wasThreat = j.threat; j.threat = false; const own = j === this.tow || this.t - (j.towed || -99) < 8, dm = c.hit * clamp(sp / c.speed, 0.25, 1.2) * (0.75 + 0.25 * j.m) * (own ? 0.15 : wasThreat ? 1 : 0.4); this.station -= dm; this.ev('hit', `Hearth hit by a ${JUNK[j.kind].name.toLowerCase()}`, 'bad', h[0] + nx * h[2], h[1] + nz * h[2]); } } j.x = h[0] + nx * m; j.z = h[1] + nz * m; } }
      if (j !== this.tow && T.inv <= 0) { const dx = T.x - j.x, dz = T.z - j.z, d = hyp(dx, dz), m = j.r * 0.8 + TUG_R * 0.8; if (d < m && d > 0) { const nx = dx / d, nz = dz / d, rv = (T.vx - j.vx) * nx + (T.vz - j.vz) * nz; if (rv < 0) { T.vx -= nx * rv * 0.9; T.vz -= nz * rv * 0.9; j.vx += nx * rv * 0.5; j.vz += nz * rv * 0.5; if (rv < -62) this.hurt('Hard contact'); } } }
      if (hyp(j.x, j.z) > AR + 90) { if (j === this.tow) continue; j.gone = true; }
    }
    this.junk = this.junk.filter((j) => !j.gone && !(j.eaten > 0.9));
    // supply of drifting pieces, threats, the big stage, showers
    const free = this.junk.filter((j) => !j.threat && !j.eaten && j !== this.tow).length; if (free < 4) { this.fr = (this.fr || 0) + dt; if (this.fr > 3.5) { this.fr = 0; this.spawnFree(false); } }
    this.nextT -= dt; if (this.nextT <= 0) { this.nextT = c.every * (0.8 + 0.4 * R()); this.spawnThreat(); }
    if (!this.stageOut && this.t > c.stageAt) { this.stageOut = true; const j = this.spawnThreat('stage'); this.ev('big', 'Spent rocket stage inbound. Worth three', 'warn', j.x, j.z); }
    if (!this.shower && this.sh < c.showers.length && this.t > c.showers[this.sh] - 7) { const a = R() * 6.283; this.shower = { warn: 7, a, t: 0, d: 6.5, sp: 0 }; this.sh++; this.ev('showerwarn', 'Debris shower inbound. Put the station between you and it', 'warn'); }
    if (this.shower) this.showerStep(dt);
    for (const f of this.frags) { f.x += f.vx * dt; f.z += f.vz * dt; f.life -= dt; for (const h of HULL) if (hyp(f.x - h[0], f.z - h[1]) < h[2] + 2) { f.life = 0; this.station -= 0.10; this.ev('spark', '', 'info', f.x, f.z); break; } if (f.life > 0 && hyp(f.x - KILN.x, f.z - KILN.z) < 40) f.life = 0; if (f.life > 0 && T.inv <= 0 && hyp(f.x - T.x, f.z - T.z) < TUG_R + 1.5) { f.life = 0; this.hurt('Hit by debris'); } }
    this.frags = this.frags.filter((f) => f.life > 0);
    this.station = clamp(this.station, 0, 100); this.obj('ton').prog = `${this.ton}/${c.target}`; this.obj('stn').prog = `${Math.ceil(this.station)}%`; if (this.station <= 75 && this.obj('hp').state === 'open') this.obj('hp').state = 'failed';
    if (this.station <= 0) this.end(false, 'Hearth Station had to be evacuated'); else if (T.hp <= 0) this.end(false, 'the Magpie was disabled'); else if (this.ton >= c.target) this.end(true, 'Objectives complete');
  }
  hurt(why) { const T = this.tug; if (T.inv > 0) return; T.hp--; T.inv = 1.6; T.regen = 0; this.ev('hurt', why, 'bad', T.x, T.z); if (this.tow && T.hp <= 1) this.tow = null; }
  showerStep(dt) {
    const s = this.shower, R = this.rand; if (s.warn > 0) { s.warn -= dt; if (s.warn <= 0) this.ev('shower', 'Debris shower', 'bad'); return; } s.t += dt; if (s.t > s.d) { if (!this.frags.length) { this.shower = null; this.ev('showerend', 'Shower passed', 'good'); } return; }
    s.sp += dt * this.c.dens / s.d; const dx = Math.cos(s.a), dz = Math.sin(s.a); while (s.sp > 1) { s.sp--; const off = (R() - 0.5) * 620, v = 165 + R() * 70; this.frags.push({ x: -dx * 560 - dz * off, z: -dz * 560 + dx * off, vx: dx * v + (R() - 0.5) * 12, vz: dz * v + (R() - 0.5) * 12, life: 7.5, s: 0.6 + R() * 1.1 }); }
  }
}

export function bot3(s, mem) {
  const T = s.tug, i = { x: 0, y: 0, tap: false, alt: false }; const goto = (x, z, slow) => { const dx = x - T.x - T.vx * 0.55, dz = z - T.z - T.vz * 0.55, d = hyp(dx, dz) || 1, k = Math.min(1, d / (slow || 40)); let ux = dx / d, uz = dz / d; if (Math.abs(T.x) < 135 && Math.abs(T.z) < 95 || true) { const px = T.x + ux * 46, pz = T.z + uz * 46; for (const h of HULL) { const qx = px - h[0], qz = pz - h[1], q = hyp(qx, qz); if (q < h[2] + 34) { const w = (h[2] + 34 - q) / 34 * 1.5; ux += qx / (q || 1) * w - uz * w * 0.5; uz += qz / (q || 1) * w + ux * w * 0.5; } } } const m = hyp(ux, uz) || 1; i.x = ux / m * k; i.y = -uz / m * k; i.alt = d > 170 && T.boost > 0.3; };
  if (s.shower && (s.shower.warn < 3.5 || s.frags.length)) { const a = s.shower.a; goto(Math.cos(a) * 72, Math.sin(a) * 88 + 0.01, 30); const c = hyp(Math.cos(a) * 72 - T.x, Math.sin(a) * 88 - T.z) < 70; if (c || !s.tow) return i; return i; }
  if (s.tow && s.tow.kind !== 'stage') { const danger = s.junk.some((j) => { if (!j.threat || j.eaten) return false; const e = s.eta(j); return e != null && e < hyp(j.x + j.vx * 3 - T.x, j.z + j.vz * 3 - T.z) / 75 + 3.5; }); if (danger) { i.tap = true; return i; } }
  if (s.tow) { goto(KILN.x + (T.x > KILN.x ? -18 : 18), KILN.z, 26); return i; }
  const L = s.junk.filter((j) => !j.eaten); let b = null, bs = 1e9; for (const j of L) { const e = j.threat ? s.eta(j) : null, d = hyp(j.x - T.x, j.z - T.z); const sc = j.threat && e != null ? -1000 + e * 10 : d + hyp(j.x - KILN.x, j.z - KILN.z) * 0.5 + j.m * 20; if (sc < bs) { bs = sc; b = j; } } if (b) { const d = hyp(b.x - T.x, b.z - T.z), lead = Math.min(6, d / 70); goto(b.x + b.vx * lead, b.z + b.vz * lead, 30); if (s.cand === b) i.tap = true; } return i;
}

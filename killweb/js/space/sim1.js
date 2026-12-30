// S1 Liftoff: ascent through the gates, stage separation, the orbit burn and the booster landing. Pure logic, no drawing.
import { rng, clamp, damp, D2R } from './data.js';

const G = 9.8, HS = 7500, BURN = 72;
const RT = 1.28;                                // target orbit radius (planet radii, drawn high so it reads on screen)
const MU = 0.0148, SBURN = 0.0054;

// nominal tilt against altitude: straight up, then a slow lean out over the sea
const leanAt = (h) => (h < 500 ? 0 : 66 * D2R * (1 - Math.exp(-(h - 500) / 15500)));
function nominal(qref) {
  const pts = []; let x = 0, y = 0, vx = 0, vy = 0, thr = 1, fuel = 1, th = 0; const dt = 0.05;
  for (let t = 0; t < 90 && fuel > 0.08; t += dt) {
    const v = Math.hypot(vx, vy), q = Math.exp(-y / HS) * v * v / qref;
    thr = damp(thr, q > 0.86 ? 0.62 : 1, 3, dt); th = damp(th, leanAt(y), 1.6, dt);
    const a = (19 + 17 * (1 - fuel)) * thr;
    vx += a * Math.sin(th) * dt; vy += (a * Math.cos(th) - G) * dt; x += vx * dt; y += vy * dt; fuel -= thr * dt / BURN;
    pts.push({ t, x, y, vx, vy, th });
  }
  return pts;
}

export class LiftoffSim {
  constructor({ pace = 1, mk = 1, seed = 1 } = {}) {
    const k = pace - 1, R = this.rand = rng(seed); this.pace = pace; this.mk = mk;
    this.c = {
      qref: 75000 * (1 - 0.035 * k) * (mk >= 2 ? 1.15 : 1), gust: [0, 3, 5, 7, 9][k], gustN: [0, 2, 3, 3, 4][k], miss: [5, 4, 4, 3, 3][k], gateR: [1.35, 1.2, 1.05, 0.92, 0.82][k],
      sweep: [1.7, 1.5, 1.3, 1.15, 1][k], tol: [0.05, 0.042, 0.034, 0.028, 0.023][k], land: { x: [150, 230, 310, 350, 390][k], fuel: [17.5, 16.5, 15.6, 14.8, 14][k] * (mk >= 3 ? 1.25 : 1), wind: [0, 1, 2, 3, 4.2][k], deck: [0, 0, 6, 9, 12][k], vy: [11, 10, 9, 8.5, 8][k] },
    };
    this.t = 0; this.phase = 'count'; this.pt = 0; this.outcome = null; this.events = []; this.score = 0;
    this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.th = 0; this.om = 0; this.thr = 0; this.fuel = 1; this.hull = 100; this.q = 0; this.stress = 0; this.aoa = 0;
    const N = this.path = nominal(this.c.qref);
    const at = (t) => N[Math.min(N.length - 1, Math.round(t / 0.05))];
    this.gates = [7, 11.5, 16, 20.5, 25, 29.5, 34.5, 39.5, 45, 51, 57, 63].map((t, i) => { const p = at(t), v = Math.hypot(p.vx, p.vy); return { i, x: p.x, y: p.y, dx: p.vx / v, dy: p.vy / v, r: clamp(v * 0.36, 42, 520) * this.c.gateR, state: 0, off: 0 }; });
    this.gi = 0; this.missed = 0; this.passed = 0; this.mod = {};
    // weather balloons and loose panels drifting beside the corridor: fly the middle, or clear them with a system
    this.strays = Array.from({ length: [2, 3, 4, 5, 6][k] }, (_, i) => { const g = this.gates[2 + Math.min(9, Math.floor(i * 9 / [2, 3, 4, 5, 6][k] + R()))], s = R() < 0.5 ? -1 : 1, o = (0.5 + R() * 0.45) * g.r; return { id: i, x: g.x + s * o * g.dy, y: g.y - s * o * g.dx + (R() - 0.5) * g.r * 0.4, r: g.r * 0.2, kind: g.y < 26000 ? 'balloon' : 'panel', a: R() * 6, gone: false }; });
    this.gusts = Array.from({ length: this.c.gustN }, (_, i) => ({ t: 14 + i * (46 / Math.max(1, this.c.gustN)) + R() * 6, d: 2.4, s: R() < 0.5 ? -1 : 1 })); this.gust = 0;
    this.objectives = [
      { id: 'asc', label: 'Fly the ascent corridor', state: 'open', prog: '0/12' }, { id: 'orb', label: 'Put the relay in orbit', state: 'open', prog: '' },
      { id: 'land', label: 'Land the booster on the barge', bonus: true, state: 'open' }, { id: 'gate', label: 'Miss no gates', bonus: true, state: 'open' }];
  }
  obj(id) { return this.objectives.find((o) => o.id === id); }
  ev(kind, text, cat) { this.events.push({ t: this.t, kind, text, cat }); }
  go(phase) { this.phase = phase; this.pt = 0; this.ev('phase', phase); }
  end(win, reason) { if (this.outcome) return; this.outcome = { win, reason, t: this.t }; for (const o of this.objectives) if (o.state === 'open') o.state = win && !o.bonus ? 'done' : 'failed'; this.ev('end', win ? 'Mission complete' : reason, win ? 'good' : 'bad'); }

  // input: x -1..1 steer, main (held), alt (held), tap (pressed this step)
  step(dt, inp) {
    if (this.outcome && this.phase !== 'done') return;
    this.t += dt; this.pt += dt; for (const k in this.mod) if (this.mod[k] > 0) this.mod[k] -= dt;
    if (this.mod.auto > 0) inp = Object.assign({}, inp, bot1(this));
    this[this.phase + 'Step'](dt, inp);
  }
  countStep() { if (this.pt >= 3.2) { this.go('ascent'); this.thr = 1; } else this.thr = clamp((this.pt - 1.6) / 1.4, 0, 1); }
  doneStep() {}
  ascentStep(dt, inp) {
    const c = this.c;
    this.thr = damp(this.thr, inp.main ? 0.58 : 1, 4, dt);
    const rate = (this.y < 60 ? 0.25 : 1) * 17 * D2R;
    this.om = damp(this.om, clamp(inp.x, -1, 1) * rate, 7, dt); this.th = clamp(this.th + this.om * dt, -80 * D2R, 95 * D2R);
    this.gust = 0; for (const g of this.gusts) { const u = (this.pt - g.t) / g.d; if (u > 0 && u < 1) this.gust = this.mod.calm > 0 ? 0 : g.s * Math.sin(u * Math.PI) * c.gust; if (!g.said && u > -0.35) { g.said = 1; this.ev('gust', g.s > 0 ? 'Wind shear from the west' : 'Wind shear from the east', 'warn'); } }
    const v = Math.hypot(this.vx, this.vy), a = (19 + 17 * (1 - this.fuel)) * this.thr;
    this.vx += (a * Math.sin(this.th) + this.gust) * dt; this.vy += (a * Math.cos(this.th) - G) * dt;
    if (this.y <= 0 && this.vy < 0) { this.vy = 0; this.y = 0; }
    this.x += this.vx * dt; this.y += this.vy * dt; this.fuel -= this.thr * dt / BURN;
    this.q = Math.exp(-this.y / HS) * v * v / c.qref;
    this.aoa = v > 50 ? Math.atan2(Math.sin(this.th - Math.atan2(this.vx, this.vy)), Math.cos(this.th - Math.atan2(this.vx, this.vy))) : 0;
    const al = this.aoa / (14 * D2R); this.stress = this.q * (1 + 0.38 * al * al) * (this.mod.ease > 0 ? 0.7 : 1);
    if (this.stress > 1) { this.hull -= (this.stress - 1) * 30 * dt; if (!this.hot) { this.hot = true; this.ev('stress', 'Airframe stress high', 'warn'); } } else if (this.stress < 0.9) this.hot = false;
    if (this.hull <= 0) { this.hull = 0; this.end(false, 'the airframe was overstressed and the launch was called off'); return; }
    if (this.y < 5 && this.pt > 6) { this.end(false, 'the rocket settled back on the pad'); return; }
    if (this.y > 200 && (this.th > 88 * D2R || this.vy < -5)) { this.end(false, 'the rocket turned over and the launch was called off'); return; }
    for (const s of this.strays) { if (s.gone || this.y < s.y) continue; s.gone = true; if (Math.abs(this.x - s.x) < s.r) { this.hull -= 16; s.hit = true; this.ev('bump', s.kind === 'balloon' ? 'Hit a weather balloon' : 'Hit a loose panel', 'bad'); if (this.hull <= 0) { this.hull = 0; this.end(false, 'the airframe was damaged and the launch was called off'); return; } } }
    // gates: scored where the rocket crosses each gate's plane
    const g = this.gates[this.gi];
    if (g) {
      const s = (this.x - g.x) * g.dx + (this.y - g.y) * g.dy;
      if (s >= 0) {
        const off = Math.abs((this.x - g.x) * g.dy - (this.y - g.y) * g.dx) / (g.r * (this.mod.wide > 0 ? 1.35 : 1)); g.off = off; this.gi++;
        if (off <= 1) { g.state = 1; this.passed++; this.score += off < 0.35 ? 100 : 60; this.ev('gate', off < 0.35 ? 'Dead center' : 'Gate', 'good'); }
        else { g.state = -1; this.missed++; this.obj('gate').state = 'failed'; this.ev('miss', `Gate missed (${this.missed} of ${c.miss} allowed)`, 'bad'); if (this.missed > c.miss) { this.end(false, 'the rocket left the ascent corridor and the launch was called off'); return; } }
        this.obj('asc').prog = `${this.passed}/12`;
      }
    }
    if (this.fuel <= 0.08) { this.thr = 0; if (this.gi < this.gates.length) { for (let i = this.gi; i < this.gates.length; i++) this.gates[i].state = -2; if (this.missed === 0) this.gi = this.gates.length; } this.obj('asc').state = 'done'; if (this.obj('gate').state === 'open' && this.passed >= 12) this.obj('gate').state = 'done'; else if (this.passed < 12) this.obj('gate').state = 'failed'; this.go('sep'); }
  }
  get marker() { const u = (this.pt / this.c.sweep) % 2; return u < 1 ? u : 2 - u; }
  sepStep(dt, inp) {
    this.vy -= G * dt; this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.sepT == null && ((inp.tap && this.pt > 0.45) || this.pt > this.c.sweep * 6)) {
      this.sepQ = inp.tap ? clamp(1 - Math.abs(this.marker - 0.5) * 2, 0, 1) : 0.1; this.sepT = this.pt; this.sepM = this.marker; this.score += Math.round(150 * this.sepQ);
      this.ev('sep', this.sepQ > 0.74 ? 'Clean separation' : 'Separation', this.sepQ > 0.74 ? 'good' : 'warn');
    }
    if (this.sepT != null && this.pt - this.sepT > 3) this.startOrbit();
  }
  startOrbit() {
    // on a rising arc whose high point touches the target orbit
    const ap = RT, pe = 0.55, a = (ap + pe) / 2, e = (ap - pe) / (ap + pe), r = 1.06, h = Math.sqrt(MU * a * (1 - e * e)), v2 = MU * (2 / r - 1 / a), vt = h / r, vr = Math.sqrt(Math.max(0, v2 - vt * vt));
    this.o = { x: 0, y: r, vx: vt, vy: vr, dv: 0, max: (0.0242) * (1.45 + 0.45 * (this.sepQ || 0)), ok: 0, burn: 0 };
    this.elements(); this.go('orbit');
  }
  elements() {
    const o = this.o, r = Math.hypot(o.x, o.y), v2 = o.vx * o.vx + o.vy * o.vy, en = v2 / 2 - MU / r, h = o.x * o.vy - o.y * o.vx;
    o.a = -MU / (2 * en); o.e = Math.sqrt(Math.max(0, 1 + 2 * en * h * h / (MU * MU))); o.ap = o.a * (1 + o.e); o.pe = o.a * (1 - o.e); o.r = r;
    const rv = o.x * o.vx + o.y * o.vy, ex = ((v2 - MU / r) * o.x - rv * o.vx) / MU, ey = ((v2 - MU / r) * o.y - rv * o.vy) / MU; o.w = Math.atan2(ey, ex);
    // time to the high point
    const n = Math.sqrt(MU / Math.pow(Math.abs(o.a), 3)); if (o.e < 0.004) { o.tAp = 0; return; }
    const cE = clamp((1 - r / o.a) / o.e, -1, 1); let E = Math.acos(cE); if (rv < 0) E = -E; const M = E - o.e * Math.sin(E); o.tAp = (Math.PI - M) / n; if (o.tAp > Math.PI * 2 / n * 0.98) o.tAp = 0;
  }
  orbitStep(dt, inp) {
    const o = this.o, n = 4, d = dt / n, dir = inp.main ? 1 : inp.alt ? -1 : 0, tol = this.c.tol * (this.fine ? 1.5 : 1); o.burn = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.hypot(o.x, o.y), g = -MU / (r * r * r), v = Math.hypot(o.vx, o.vy); let ax = g * o.x, ay = g * o.y;
      if (dir && o.dv < o.max) { ax += dir * SBURN * o.vx / v; ay += dir * SBURN * o.vy / v; o.dv += SBURN * d; o.burn = dir; }
      o.vx += ax * d; o.vy += ay * d; o.x += o.vx * d; o.y += o.vy * d;
    }
    this.elements();
    const good = Math.abs(o.ap - RT) < tol * 1.5 && Math.abs(o.pe - RT) < tol * 1.5; o.good = good;
    if (good && !o.burn) { o.ok += dt; if (o.ok > 0.7) return this.orbitDone(true); } else o.ok = 0;
    if (o.r < 1.004) { this.end(false, 'the relay fell back before reaching orbit'); return; }
    if (o.dv >= o.max && !this.dry) { this.dry = this.pt; this.ev('dry', 'Upper stage propellant spent', 'warn'); }
    if (this.dry && this.pt - this.dry > 1.2) { if (o.pe > 1.075) return this.orbitDone(false); if (this.pt - this.dry > 4) this.end(false, 'the upper stage ran dry below a stable orbit'); return; }
    if (this.pt > 95) { if (o.pe > 1.075) this.orbitDone(false); else this.end(false, 'the relay never reached a stable orbit'); }
  }
  orbitDone(precise) {
    const err = Math.max(Math.abs(this.o.ap - RT), Math.abs(this.o.pe - RT)); this.orbitErr = err; this.score += Math.round(precise ? 400 + 300 * clamp(1 - err / (this.c.tol * 1.5), 0, 1) : 200);
    this.obj('orb').state = 'done'; this.ev('orbit', precise ? 'Orbit confirmed' : 'Stable orbit, off target', 'good'); this.go('deploy');
  }
  deployStep(dt) {
    const o = this.o, r = Math.hypot(o.x, o.y), g = -MU / (r * r * r); o.vx += g * o.x * dt; o.vy += g * o.y * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.burn = 0; this.elements();
    if (this.pt > 5.2) this.startLand();
  }
  startLand() {
    const c = this.c.land, s = this.rand() < 0.5 ? -1 : 1;
    this.l = { x: s * c.x * (0.75 + 0.5 * this.rand()), y: 2600, vx: -s * (6 + 6 * this.rand()), vy: -165, th: 0, om: 0, thr: 0, fuel: c.fuel, max: c.fuel, legs: 0, deck: 0, deckV: 0, wind: 0, ws: this.rand() < 0.5 ? -1 : 1, down: null }; this.go('land');
  }
  landStep(dt, inp) {
    const L = this.l, c = this.c.land;
    if (L.down) { L.down.t += dt; if (L.down.t > 3.4) { this.phase = 'done'; this.end(true, 'Objectives complete'); } return; }
    L.wind = (this.mod.calm > 0 ? 0 : 1) * L.ws * c.wind * (0.65 + 0.35 * Math.sin(this.pt * 0.9)) * clamp(L.y / 260, 0.35, 1); const dk = c.deck * Math.sin(this.pt * 0.32); L.deckV = (dk - L.deck) / dt; L.deck = dk;
    L.thr = L.fuel > 0 && inp.main ? Math.min(1, L.thr + dt / 0.28) : Math.max(0, L.thr - dt / 0.18); L.fuel = Math.max(0, L.fuel - L.thr * dt);
    L.om = damp(L.om, clamp(inp.x, -1, 1) * 26 * D2R, 7, dt); L.th += L.om * dt; if (!inp.x) L.th = damp(L.th, 0, 0.55, dt); L.th = clamp(L.th, -34 * D2R, 34 * D2R);
    const v = Math.hypot(L.vx, L.vy), fin = 0.00042 * v * v;                       // grid fins steer while falling fast
    L.vx += (L.thr * 27 * Math.sin(L.th) + fin * Math.sin(L.th) + L.wind * 0.55 - L.vx * 0.045) * dt;
    L.vy += (L.thr * 27 * Math.cos(L.th) - G + G * Math.pow(Math.min(1.2, Math.max(0, -L.vy) / 172), 2)) * dt;
    L.x += L.vx * dt; L.y += L.vy * dt; if (L.y < 420) L.legs = Math.min(1, L.legs + dt / 1.1);
    if (L.y > 3400) L.vy = Math.min(L.vy, 0);
    if (L.y <= 0) {
      const soft = this.soft ? 1 : 0, dx = L.x - L.deck, on = Math.abs(dx) < 27 + 8 * soft, ok = on && -L.vy < c.vy + 4 * soft && Math.abs(L.vx - L.deckV) < 6 && Math.abs(L.th) < 11 * D2R; L.y = 0;
      const why = !on ? 'missed the barge' : -L.vy >= c.vy + 4 * soft ? `touched down at ${Math.round(-L.vy)} m/s` : Math.abs(L.th) >= 11 * D2R ? 'came in tilted' : 'slid off the deck';
      L.down = { t: 0, ok, vy: -L.vy, dx, why }; this.obj('land').state = ok ? 'done' : 'failed';
      if (ok) this.score += Math.round(300 + 200 * clamp(1 - Math.abs(dx) / 27, 0, 1) + 200 * clamp(1 + L.vy / c.vy, 0, 1));
      this.ev(ok ? 'landed' : 'splash', ok ? `Booster landed at ${(-L.vy).toFixed(1)} m/s` : `Booster lost: ${why}`, ok ? 'good' : 'bad'); L.vx = ok ? L.deckV : L.vx * 0.2; L.vy = 0;
    }
  }
}
export { RT, MU, SBURN, leanAt };

// the tilt that brings the rocket back through the middle of the next gate; the flight director needle shows it
export function guide1(s) {
  const g = s.gates[s.gi]; let want = leanAt(s.y); if (!g) return want;
  const v = Math.hypot(s.vx, s.vy) + 1, off = (s.x - g.x) * g.dy - (s.y - g.y) * g.dx, vo = s.vx * g.dy - s.vy * g.dx, lim = 0.32 - 0.22 * clamp(s.q, 0, 1);
  return want + clamp(-(off / g.r) * 0.16 - (vo / v) * 1.1, -lim, lim);
}

// a competent autopilot, used for tests and the attract view
export function bot1(s) {
  const i = { x: 0, main: false, alt: false, tap: false };
  if (s.phase === 'ascent') {
    const want = guide1(s);
    i.x = clamp((want - s.th) * 7 - s.om * 1.2, -1, 1); i.main = s.stress > 0.88;
  } else if (s.phase === 'sep') i.tap = Math.abs(s.marker - 0.5) < 0.06;
  else if (s.phase === 'orbit') { const o = s.o, need = 0.0242, tb = need / SBURN; if (o.pe < RT - 0.004 && o.ap < RT + s.c.tol * 1.2 && (o.tAp < tb / 2 || s.on)) { i.main = true; s.on = true; } else if (o.ap > RT + s.c.tol * 1.2) i.alt = o.tAp > 1; }
  else if (s.phase === 'land') { const L = s.l, dx = L.x - L.deck, h = L.y, stop = L.vy * L.vy / (2 * (27 * 0.94 - G)); const wv = clamp(-dx * 0.16, -22, 22); const sp = Math.hypot(L.vx, L.vy), auth = L.thr * 27 + 0.00042 * sp * sp + 2.5, al = (wv + L.deckV * 0.8 - L.vx) * 0.75 - L.wind * 0.55, lim = h < 40 ? 0.13 : 0.45; i.x = clamp((clamp(al / auth, -lim, lim) - L.th) * 8 - L.om * 1.4, -1, 1); const vt = -Math.max(5, Math.sqrt(2 * 14.2 * Math.max(0, h - 3))); i.main = stop > h - 14 || L.vy < vt; if (L.vy > -4) i.main = false; }
  return i;
}

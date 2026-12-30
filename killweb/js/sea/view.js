// Kill Web, Sea tab: on the bridge. Reads the helm, points the guns, runs the camera and the scope, and passes everything to the mission.
import { App } from '../app.js';
import { HandsRules } from '../hands/data.js';
import { KitView, COL, THREE, V3, TAU, D2R, AIR, clamp, damp, lerp } from '../hands/kitview.js';
import { wrap, hyp, smooth } from '../kit.js';
import { Craft, VESSELS, FIT } from './craft.js';
import { Arms, Fx, inside } from './arms.js';
import { Fleet } from './foes.js';
import { MAKE } from './missions.js';
import { STYLES } from './music.js';

const STEP = 1 / 60, RM = Math.random, _v = V3(), _u = V3(), $ = (id) => document.getElementById(id);
const GOAL = new Set([COL.amber, COL.green, COL.teal]);
const slot = (name, max, re) => ({ name, max, n: max, re, t: 0, cd: 0 });

export class View extends KitView {
  constructor(run) { super(run); this.styles = STYLES; this.parts = [900, 2000, 600, 1200]; this.cam = new THREE.PerspectiveCamera(58, 1.7, 0.4, 9000); }
  open(s) {
    const def = this.run.def, M = MAKE[def.id], w = (this.w = M.world(this)); s.add(w.group); this.fx = new Fx(this); this.arms = new Arms(this, w); this.fleet = new Fleet(this, w); w.build({ x: w.spawn.x, z: w.spawn.z }); this.d = null; this.pg = null; this.tgt = null; this.mk = null; this.to = V3(); this.ax = this.ay = 0; this.kick = 0; this.sonar = { t: 9, n: [] }; this.map = null; this.mapT = -9;
    this.board(def.sys, w.spawn); this.m = new M.make(this, def, w, this.d);
  }
  // take command of a vessel
  board(id, at) {
    if (this.d) { this.w.group.remove(this.d.m.g); this.w.hulls = this.w.hulls.filter((q) => q !== this.d); } const up = FIT[HandsRules.mk(App.profile, id) - 1], d = (this.d = new Craft(this, id, up)), st = up.stores; this.w.hulls.push(d); d.mend = this.level < 3 ? 1 : 0.65; d.reset(at.x, at.z, at.yaw || 0, at.y || 0); if (d.kind !== 'sub') d.y = d.p.y = this.w.sea.h(at.x, at.z);
    this.cy = d.yaw; this.cp = d.kind === 'sub' ? 0 : -0.1; this.cam0 = null; this.power = 1 + 0.2 * up.guns; this.am = d.kind === 'ship' ? { dart: slot('Darts', 6 + st, 3.4), can: slot('Charges', 4 + st, 3.2) } : d.kind === 'sub' ? { fish: slot('Torpedoes', 4 + st, 3.6), lure: slot('Noisemakers', 3 + st, 9) } : {}; this.fc = 0;
  }
  swap(id, at) { this.board(id, at); if (this.run.started) { this.pads(); this.engine(false); this.engine(true); this.run.setKeys(this.run.touch ? [] : this.controls()); } }
  start() { this.d.inv = 3; this.io.mouse.x = this.io.mouse.y = 0; this.io.settle(); if (this.d.kind === 'sub') this.run.coach(`Speed makes noise. ${this.run.kb('Q', 'PING')} shows what is out there, and tells it where you are.`, 12); }
  facts() { const m = this.m, L = [['Score', String(m.score)], ['Machines sunk', String(m.kills)], ['Vessels lost', String(m.lost)]]; if (m.saved != null) L.push(['People safe', `${m.saved} of 12`]); else if (m.calls != null) L.push(['Alarms raised', String(m.calls)]); else if (m.sh) L.push(['Ships through', `${m.live().length} of 4`]); else if (m.f) L.push(['Ferry hull', `${Math.round(100 * m.f.hp / m.f.max)}%`]); else L.push(['Vessel', this.d.F.name]); return L; }
  // ---------------------------------------------------------------- the helm
  controls() {
    const k = this.d ? this.d.kind : VESSELS[this.run.def.sys].kind; if (this.run.touch) return k === 'sub' ? [['', 'Left thumb: turn, rise and dive'], ['', 'Drag on the right to look and steer']] : [['', 'Left thumb: steer and throttle'], ['', 'Drag on the right to look around']];
    return k === 'sub' ? [['Mouse', 'steer, aim'], ['Click', 'torpedo'], ['W S', 'speed'], ['Space', 'rise'], ['C', 'dive'], ['Shift', 'boost'], ['Q', 'ping'], ['E', 'noisemaker'], ['V', 'first person']] : [['Mouse', 'look, aim'], ['Click', 'gun'], ['W S', 'speed'], ['A D', 'rudder'], ['Shift', 'boost']].concat(k === 'ship' ? [['E', 'homing dart'], ['Q', 'depth charges']] : [], [['V', 'first person']]);
  }
  pads() {
    const k = this.d.kind, F = { id: 'fire', label: 'FIRE', big: true }, B = { id: 'boost', label: 'BOOST' }; const el = $('sKit'); el.className = 'kpad sea';
    this.io.layout(el, { sticks: ['L'], look: true, buttons: k === 'sub' ? [F, B, { id: 'slow', label: 'SLOW' }, { id: 'ping', label: 'PING' }, { id: 'second', label: 'NOISE' }] : k === 'ship' ? [F, B, { id: 'special', label: 'DROP' }, { id: 'second', label: 'DART' }] : [F, B] });
  }
  read() {
    const I = this.io, inv = this.set.invert ? -1 : 1, d = this.d, sub = d.kind === 'sub', h = STEP; I.poll({ 0: 'boost', 1: 'slow', 2: 'special', 3: 'ping', 4: 'slow', 5: 'special', 6: 'second', 7: 'fire', 8: 'quick', 9: 'menu', 12: 'rise', 13: 'sinkk' });
    const ax = I.pad ? I.padAxes : { lx: 0, ly: 0, rx: 0, ry: 0 }; let th = I.axis(['s', 'ArrowDown'], ['w', 'ArrowUp']) + (sub ? 0 : ax.ly), rud = I.axis(['a', 'ArrowLeft'], ['d', 'ArrowRight']) + ax.lx, up = I.axis(['c', 'sinkk'], [' ', 'rise']) + (sub ? ax.ly : 0), yr = 0; this.useMouse = I.last === 'mouse' || (I.last === 'keys' && !I.touch && !I.pad);
    if (this.useMouse) { const g = I.ease(h), dz = 0.17, mx = clamp(I.mouse.x, -1, 1), my = clamp(I.mouse.y, -1, 1) * g; yr = Math.abs(mx) < dz ? 0 : g * Math.sign(mx) * Math.pow((Math.abs(mx) - dz) / (1 - dz), 1.5) * (sub ? 1.5 : 2.3); this.cp = damp(this.cp, (sub ? 0 : -0.1) + my * inv * (sub ? 0.72 : 0.42), 6, h); }
    if (I.last === 'pad') { if (sub) th += I.down('slow') ? -0.7 : 0.15; yr = ax.rx * 2.1; this.cp = clamp(this.cp + ax.ry * inv * 1.4 * h, -0.7, 0.6); }
    if (I.touch) { th += sub ? (I.down('slow') ? -0.7 : 0.15) : I.stick.L.y; rud += I.stick.L.x; if (sub) up += I.stick.L.y; if (I.drag.x || I.drag.y) { this.cy = wrap(this.cy - I.drag.x * 0.0062); this.cp = clamp(this.cp - I.drag.y * 0.0045 * inv, -0.7, 0.6); this.dragT = 0; } this.dragT = (this.dragT || 0) + h; if (!sub && this.dragT > 1.4) this.cy = wrap(this.cy + wrap(d.yaw - this.cy) * 0.6 * h); }
    this.cy = wrap(this.cy - yr * h + (sub ? 0 : d.r * h)); if (sub && rud) this.cy = wrap(this.cy + wrap(d.yaw - this.cy) * 3 * h); if (!sub && this.useMouse && Math.abs(I.mouse.x) < 0.17 && !I.down('mouse0')) { this.idle = (this.idle || 0) + h; if (this.idle > 1.6 && !this.tgt) this.cy = wrap(this.cy + wrap(d.yaw - this.cy) * 0.55 * h); } else this.idle = 0; if (!sub) this.cp = clamp(this.cp, -0.62, 0.36);
    return { th: clamp(th, -1, 1), rud: clamp(rud, -1, 1), up: clamp(up, -1, 1), ay: this.cy, ap: this.cp, boost: I.down('Shift', 'boost'), fire: I.down('mouse0', 'f', 'fire') || I.tap('mouse0', 'f', 'fire'), second: I.tap('e', 'mouse2', 'second'), special: I.tap('q', 'special'), ping: I.tap('q', 'ping') };
  }
  // the command node can take the helm for a few seconds, and the tests sail every mission this way
  pilot() {
    const h = STEP, d = this.d, w = this.w, b = this.m.bot(d) || {}, sub = d.kind === 'sub', at = b.at && b.at.alive !== false ? b.at : null; let yaw = b.yaw == null ? d.yaw : b.yaw, ap = b.ap || 0; this.useMouse = false;
    if (!sub) {
      const q = 60, f = (a) => w.sea.depth(d.p.x - Math.sin(a) * q, d.p.z - Math.cos(a) * q); if (f(yaw) < 5) for (const s of [0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9]) if (f(yaw + s) > 7) { yaw += s; break; }
      for (const o of w.hulls) if (o !== d && o.p.distanceTo(d.p) < o.L * 0.5 + 40) { const a = Math.atan2(-(o.p.x - d.p.x), -(o.p.z - d.p.z)), k = wrap(yaw - a); if (Math.abs(k) < 1) yaw = a + (k >= 0 ? 1 : -1) * 1.25; }
    } else {
      for (const a of [26, 48]) { const x = d.p.x - Math.sin(d.yaw) * a, z = d.p.z - Math.cos(d.yaw) * a; if (w.S.near(x, d.p.y, z) && w.S.d < 7) { const k = wrap(Math.atan2(-w.S.nx, -w.S.nz) - d.yaw); yaw = d.yaw + Math.sign(k || 1) * 0.9; } const f = w.ground(x, z) + 9; if (d.p.y < f) ap = Math.max(ap, 0.35); if (w.lidY && d.p.y > w.lidY(x, z) - 8 && !b.up) ap = Math.min(ap, -0.25); }
      for (const e of w.foes) if (e.kind === 'urchin' && e.alive && e.p.distanceTo(d.p) < 34) { const a = Math.atan2(-(e.p.x - d.p.x), -(e.p.z - d.p.z)), k = wrap(yaw - a); if (Math.abs(k) < 0.9 && Math.abs(e.p.y - d.p.y) < 12) yaw = a + (k >= 0 ? 1 : -1) * 1.0; }
    }
    const look = !sub && at ? Math.atan2(-(at.p.x - d.p.x), -(at.p.z - d.p.z)) : yaw; this.cy = wrap(this.cy + clamp(wrap(look - this.cy), -2.4 * h, 2.4 * h)); this.cp = damp(this.cp, sub ? ap : -0.12, 4, h); this.botAt = at; const rud = sub ? 0 : clamp(-wrap(yaw - d.yaw) * 1.6, -1, 1), eel = this.arms.L.some((s) => s.k === 'eel' && s.p.distanceTo(d.p) < 70);
    return { th: b.slow && d.u > 9 ? -1 : b.th == null ? 0.4 : b.th, rud, up: b.up || 0, ay: this.cy, ap: sub ? ap : this.cp, boost: !!b.boost, fire: !!b.fire && (!!this.tgt || !at), second: (b.dart && !!this.tgt && this.time % 0.7 < h) || (b.lure && eel && this.time % 1.5 < h), special: !!b.charge && this.time % 0.9 < h, ping: !!b.ping || (sub && !b.ping && this.time % 11 < h && this.run.def.id === 'n4') };
  }
  // ---------------------------------------------------------------- one step
  // which way the cursor points, and what it is on
  sight() {
    const M = this.useMouse, d = this.d, sub = d.kind === 'sub', c = this.cam, cone = (M ? 0.085 : 0.3) * (this.mod.mark > 0 ? 1.3 : 1); this.ax = damp(this.ax, M ? this.io.mouse.x : 0, 30, STEP); this.ay = damp(this.ay, M ? this.io.mouse.y : 0, 30, STEP); const r = V3(this.ax, this.ay, 0.5).unproject(c).sub(c.position).normalize(); let b = null, bs = 1;
    if (d.alive) for (const e of this.w.foes) {
      if (!e.alive || e.ghost || e.immune || (e.deep && !sub) || (e.kind === 'barge' && e.guns.some((q) => q.alive))) continue; _u.copy(e.p); _u.y += (e.H || 3) * 0.3; _u.sub(c.position); const l = _u.length(), far = e.p.distanceTo(d.p); if (far > (sub ? 230 : 330) || (sub && e.sub && !(e.seen > 0) && far > 80)) continue;
      const an = Math.acos(clamp(_u.dot(r) / l, -1, 1)) - (e.L * 0.35) / l, s = an / cone + far / 1400 - (!M && this.botAt === e ? 0.6 : 0) - (this.tgt === e ? 0.12 : 0); if (an < cone && s < bs) { bs = s; b = e; }
    }
    this.tgt = b; const to = this.to; if (b) { to.copy(b.p); to.y += b.round ? 0 : (b.H || 3) * 0.35; if (b.v && !sub) to.addScaledVector(b.v, d.p.distanceTo(b.p) / 112); return r; }
    if (!sub && r.y < -0.01) { to.copy(c.position).addScaledVector(r, Math.min(420, -c.position.y / r.y)); const l = hyp(to.x - d.p.x, to.z - d.p.z); if (l > 300) to.set(d.p.x + (to.x - d.p.x) * 300 / l, 0, d.p.z + (to.z - d.p.z) * 300 / l); } else to.copy(c.position).addScaledVector(r, 260); return r;
  }
  step(h, inp) {
    const d = this.d, m = this.m, w = this.w, mod = this.mod; this.time += h; this.inp = inp; w.sea.step(h); if (mod.free > 0) { d.e = d.maxE; d.dry = false; } const was = d.dead > 0; d.step(h, inp); if (mod.mute > 0) { d.noise = 0.04; d.spike = 0; } if (was && d.dead <= 0 && !m.over) m.died();
    const r = this.sight(); if (this.d.alive && !m.over) this.weapons(h, inp, r); if (!m.over) { m.t += h; m.step(h, inp); } this.fleet.step(h); this.arms.step(h); if (mod.mark > 0) for (const e of w.foes) if (e.alive) e.seen = Math.max(e.seen || 0, 0.5);
    const s = this.sonar; if (s.t < 4) { s.t += h; const R = s.t * 130; for (const e of w.foes) if (e.alive && !e.part && e.kind !== 'levi' && !s.n.includes(e.id) && e.p.distanceTo(s.p) < Math.min(R, s.R)) { s.n.push(e.id); e.seen = s.hold; if (e.sub || e.kind === 'ear') { const q = this.fx.pan(e.p); this.snd.tone(1320, 0.5, { gain: 0.09 * q[1], pan: q[0], echo: true }); } } }
  }
  weapons(h, inp, r) {
    const d = this.d, A = this.am, a = this.arms, S = this.snd; this.fc -= h; for (const k in A) { const s = A[k]; s.cd = Math.max(0, s.cd - h); if (s.n < s.max) { s.t += h; if (s.t >= s.re) { s.t = 0; s.n++; if (k !== 'lure' && S.ok('load', 200)) S.tone(420, 0.06, { type: 'triangle', gain: 0.05 }); } } }
    if (d.kind === 'sub') {
      if (inp.fire && this.fc <= 0) { if (A.fish.n > 0) { A.fish.n--; this.fc = 0.75; d.spike = Math.min(1, d.spike + 0.34); this.tube = -(this.tube || 1); const p = d.at(1.1 * this.tube, -0.9, -17.5, V3()), dir = this.tgt ? V3().copy(this.tgt.p).sub(p).normalize().lerp(d.fwd, 0.5).normalize() : V3(-Math.sin(d.yaw) * Math.cos(d.pit), Math.sin(d.pit), -Math.cos(d.yaw) * Math.cos(d.pit)); a.fish(p, dir, this.tgt, { dmg: 62 * this.power, home: 1.25 }); S.noise(0.7, { gain: 0.24, f: 900, f2: 160, echo: true }); S.tone(130, 0.5, { gain: 0.14, f2: 60 }); } else if (S.ok('dry', 500)) S.bad(); }
      if (inp.second) { if (A.lure.n > 0) { A.lure.n--; a.lure(d.at(0, 2, 12, V3()), V3(-d.fwd.x * 4, 3, -d.fwd.z * 4)); S.noise(0.8, { gain: 0.2, type: 'highpass', f: 1500, echo: true }); } else S.bad(); } if (inp.ping && this.time - (this.pT || -9) > 3.4) { this.pT = this.time; d.spike = Math.min(1.1, d.spike + 0.75); this.ping(d.p, 330, 8, false); } return;
    }
    d.aim(this.to, h); if (inp.fire && this.fc <= 0) {
      const lt = d.kind === 'foil'; this.fc = lt ? 0.14 : 0.17; const t = d.m.turret, p = d.at(t.position.x, t.position.y + (lt ? 0.6 : 1), t.position.z, V3()); _u.set(-Math.sin(d.yaw + d.ty), 0, -Math.cos(d.yaw + d.ty)); p.addScaledVector(_u, d.m.muzzle); a.shell(p, this.to, { dmg: (lt ? 6 : 10) * this.power, spread: 1.4 }); this.P.glow.add(p.x, p.y, p.z, d.v.x, 0, d.v.z, { s0: lt ? 1.6 : 2.6, s1: 0.4, life: 0.07, c: [5, 3.4, 1.4], a: 0.9 });
      if (RM() < 0.5) this.P.smoke.add(p.x, p.y, p.z, _u.x * 5 + d.v.x, 1.5, _u.z * 5 + d.v.z, { s0: 0.6, s1: 3, life: 0.7, c: [0.85, 0.85, 0.85], a: 0.28 }); if (S.ok('gun', 60)) { S.noise(0.16, { gain: lt ? 0.13 : 0.2, f: 1700, f2: 260 }); S.tone(lt ? 190 : 130, 0.12, { type: 'square', gain: 0.07, f2: 50 }); } this.kick = 0.05;
    }
    if (A.dart && inp.second && A.dart.cd <= 0) { let t = this.tgt; if (!t) { let bs = 0.6; for (const e of this.w.foes) if (e.alive && !e.deep && !e.immune && !e.ghost && e.kind !== 'urchin' && e.p.distanceTo(d.p) < 330) { const an = Math.acos(clamp(_v.copy(e.p).sub(this.cam.position).normalize().dot(r), -1, 1)); if (an < bs) { bs = an; t = e; } } } if (A.dart.n > 0) { A.dart.n--; A.dart.cd = 0.28; const p = d.at(0, 5.4, 11.4, V3()), v = V3(r.x, 0, r.z).normalize().multiplyScalar(0.7); v.y = 0.9; a.dart(p, v.normalize(), t); S.noise(0.6, { gain: 0.24, f: 2400, f2: 500 }); } else S.bad(); }
    // charges are thrown onto a hunter the sonar has marked; with nothing marked they roll off the stern
    this.mk = null; if (A.can) { let bd = 118; for (const e of this.w.foes) if (e.alive && e.sub && (e.seen > 0 || e.p.distanceTo(d.p) < 45)) { const l = hyp(e.p.x - d.p.x, e.p.z - d.p.z); if (l < bd) { bd = l; this.mk = e; } } }
    if (A.can && inp.special) { if (A.can.n > 0) { A.can.n--; const f = d.fwd, q = d.right, e = this.mk; for (const s of [-1, 1]) { const p = d.at(s * 2.2, 3.4, 19, V3()); if (e) { const T = 1.15 + hyp(e.p.x - p.x, e.p.z - p.z) / 78, tx = e.p.x + e.v.x * (T + 0.9) + q.x * s * 6, tz = e.p.z + e.v.z * (T + 0.9) + q.z * s * 6; a.can(p, V3((tx - p.x) / T, (0 - p.y) / T + 7 * T, (tz - p.z) / T)); } else a.can(p, V3(-f.x * 5 + q.x * s * 8 + d.v.x * 0.7, 9, -f.z * 5 + q.z * s * 8 + d.v.z * 0.7)); } S.noise(0.3, { gain: 0.14, f: 500 }); S.tone(170, 0.16, { type: 'square', gain: 0.05, f2: 90 }); } else S.bad(); }
  }
  // a ring of sound that shows what it touches
  ping(p, R, hold, auto) { this.sonar = { t: 0, p: p.clone(), R, hold, n: [] }; this.pg = { t: 0, R }; AIR.uPing.value.set(p.x, p.y, p.z, 0.01); this.snd.tone(1180, 1.5, { gain: auto ? 0.07 : 0.17, f2: 1120, echo: true }); this.snd.tone(1770, 0.7, { gain: auto ? 0.02 : 0.05, echo: true }); if (!auto && this.d.kind === 'sub') this.fx.ring(p, 60, '#8ff0ff', 1.1); }
  heardBy(e) { this.banner('Heard', 'A Lamprey is turning toward you', 'bad', 2.4); const q = this.fx.pan(e.p); this.snd.tone(240, 0.9, { type: 'sawtooth', gain: 0.1, f2: 320, pan: q[0], echo: true }); }
  alarm(e) { if (this.m.alarm) this.m.alarm(e); }
  fishAway(e, t) { const s = this.snd; if (t === this.d && s.ok('eel', 900)) { this.banner('Torpedo in the water', this.d.kind === 'sub' ? 'Drop a noisemaker and turn' : 'Turn hard', 'bad', 2); s.tone(880, 0.16, { type: 'square', gain: 0.07 }); s.tone(880, 0.16, { type: 'square', gain: 0.07, delay: 0.24 }); } if (this.m.fishAway) this.m.fishAway(e, t); }
  strike(e, dmg, at, quiet = false) {
    if (!e.alive) return; const s = this.snd; if (e.immune) { this.fx.spark(at, 5, '#cfe8ff'); if (s.ok('clink', 120)) s.tone(1900, 0.05, { type: 'triangle', gain: 0.05 }); return; } if (e.kind === 'barge' && !quiet && e.guns.some((q) => q.alive)) dmg *= 0.45; e.hp -= dmg; e.flash = 0.1; e.angry = 5; e.seen = Math.max(e.seen || 0, 3); this.fx.spark(at, 5); this.hitT = 0.12; if (s.ok('tick', 45)) s.tone(1500, 0.04, { type: 'square', gain: 0.03 }); if (e.path && !(e.hunt > 0)) e.aw = 1.2;
    if (e.hp <= 0) { if (e.part) { e.alive = false; this.fx.boom(at, 2.6); } else this.fleet.kill(e); if (!quiet) { this.m.kill(e); s.chime(3); } if (e.kind === 'barge') for (const q of e.guns) if (q.alive) this.fleet.kill(q); }
  }
  wardHit(q, dmg) { if (!q.alive) return; q.hp -= dmg; q.flash = 0.2; if (q.hp <= 0) { q.hp = 0; q.alive = false; this.fx.boom(V3(q.p.x, q.p.y + 5, q.p.z), 3.2); this.banner(`${q.name} is going down`, '', 'bad', 4); this.snd.bad(); } else if (q.hp < q.max * 0.35 && !q.warn) { q.warn = 1; this.banner(`${q.name} is badly hit`, '', 'bad', 2.4); this.snd.bad(); } }
  felt(k, o) { const s = this.snd; if (k === 'hurt') { if (s.ok('hurt', 110)) { s.noise(0.2, { gain: clamp(o.a / 50, 0.08, 0.34), f: 900, f2: 160 }); s.tone(90, 0.18, { type: 'square', gain: 0.08, f2: 44 }); } } else { this.fx.boom(this.d.p, 3); this.banner(this.d.F.name + ' is lost', this.m.free ? '' : this.m.spare > 0 ? `${this.m.spare} more in reserve` : 'That was the last one', 'bad', 3); } }
  engine(on) { const s = this.snd; if (!on) { s.stopLoops(); this.hum = this.wash = null; return; } this.hum = s.loop('hum', this.d.kind === 'sub' ? { osc: [['sine', 0, 0.6], ['triangle', 5, 0.3, 2.01]], cut: 300, q: 1 } : { osc: [['sawtooth', 0, 0.4], ['sawtooth', 9, 0.35, 1.01], ['square', -5, 0.15, 0.5]], cut: 340, q: 1.2 }); this.wash = s.loop('wash', { noise: 0.9, cut: 700, q: 0.4 }); }
  // ---------------------------------------------------------------- the camera hangs behind and above, and never breaks the surface by accident
  canFirst() { return true; }
  firstName() { return { ship: 'On the bridge', foil: 'In the wheelhouse', sub: 'From the sail' }[this.d.kind]; }
  // first person: the view leans with the deck, and you look past your own bow
  bridge(dt) {
    const d = this.d, c = this.cam, w = this.w, yaw = this.cy, pit = clamp(this.cp + (d.kind === 'sub' ? 0 : 0.02), -0.85, 0.6), a = wrap(yaw - d.yaw), back = clamp(Math.abs(a) / Math.PI, 0, 1), at = { ship: [Math.sin(a) * -2.6, 9.5, lerp(-9.3, 1.6, smooth(0.3, 0.75, back))], foil: [Math.sin(a) * -1.5, 5.2, lerp(-6.1, 1.2, smooth(0.3, 0.75, back))], sub: [0, 6.1, lerp(-5.4, 0.9, smooth(0.3, 0.75, back))] }[d.kind]; d.at(at[0], at[1], at[2], _u); const h = w.sea.h(_u.x, _u.z); if (d.kind !== 'sub') _u.y = Math.max(_u.y, h + 1.4); else if (w.lidY) { const l = w.lidY(_u.x, _u.z) - 1; if (_u.y > l && l < 0) _u.y = l; }
    c.position.copy(_u); c.up.set(0, 1, 0); _v.set(_u.x - Math.sin(yaw) * Math.cos(pit) * 60, _u.y + Math.sin(pit) * 60, _u.z - Math.cos(yaw) * Math.cos(pit) * 60); c.lookAt(_v); const lean = this.calm || this.set.lens === false ? 0.2 : 0.8; if (d.kind !== 'sub') { c.rotateZ((d.rol * Math.cos(a) + d.pit * Math.sin(a)) * lean); c.rotateX((d.pit * Math.cos(a) - d.rol * Math.sin(a)) * lean * 0.6); } this.cam0 = null;
  }
  eye(dt) {
    if (this.run.first && !(this.d.dead > 0)) { this.bridge(dt); const c = this.cam, d = this.d, k = (this.calm || this.set.lens === false ? 0.2 : 1) * (d.shake + this.kick); if (k > 0.002) { const t = this.time * 60; c.rotateX(Math.sin(t * 0.71) * 0.012 * k); c.rotateY(Math.sin(t * 0.93) * 0.012 * k); } this.kick = Math.max(0, this.kick - dt * 0.6); const f = 64 + d.boostK * 8; if (Math.abs(c.fov - f) > 0.05) { c.fov = lerp(c.fov, f, 0.12); c.updateProjectionMatrix(); } c.updateMatrixWorld(); return; }
    const d = this.d, F = d.F, c = this.cam, w = this.w, sub = d.kind === 'sub', yaw = this.cy, pit = clamp(this.cp - (sub ? 0.05 : 0.02), -0.8, 0.5), dist = F.dist * (1 + d.boostK * 0.1), dx = -Math.sin(yaw) * Math.cos(pit), dy = Math.sin(pit), dz = -Math.cos(yaw) * Math.cos(pit); if (!this.cam0) this.cam0 = { p: d.p.clone(), y: d.p.y }; const o = this.cam0;
    o.p.x = damp(o.p.x, d.p.x, 11, dt); o.p.z = damp(o.p.z, d.p.z, 11, dt); o.y = damp(o.y, d.p.y, sub ? 9 : 2.4, dt); _u.set(lerp(o.p.x, d.p.x, 0.75), o.y + F.up, lerp(o.p.z, d.p.z, 0.75)); _v.copy(_u).addScaledVector(V3(dx, dy, dz), -dist);
    if (sub) { const h = w.sea.h(_v.x, _v.z); if (d.p.y < -6) _v.y = Math.min(_v.y, h - 2.2); else if (_v.y > h - 2.4 && _v.y < h + 1.6) _v.y = h + 1.6; const f = w.ground(_v.x, _v.z) + 2; if (_v.y < f) _v.y = f; if (w.lidY) { const l = w.lidY(_v.x, _v.z) - 1.6; if (_v.y > l && l < 0) _v.y = l; } for (let i = 0; i < 2; i++) if (w.S.near(_v.x, _v.y, _v.z) && w.S.d < 1.6) { const k = 1.6 - w.S.d; _v.x += w.S.nx * k; _v.y += w.S.ny * k; _v.z += w.S.nz * k; } } else { const h = w.sea.h(_v.x, _v.z) + 2.4, f = w.ground(_v.x, _v.z) + 4; if (_v.y < Math.max(h, f)) _v.y = Math.max(h, f); }
    for (const q of w.hulls) if (q.prof) for (let i = 0; i < 6 && inside(q, _v, 5); i++) _v.lerp(d.p, 0.22);
    c.position.copy(_v); c.up.set(0, 1, 0); _v.set(_u.x + dx * 60, _u.y + dy * 60, _u.z + dz * 60); if (d.dead > 0) _v.copy(d.p); c.lookAt(_v); if (!sub) c.rotateZ(clamp(d.rol * 0.22, -0.1, 0.1)); const k = (this.calm || this.set.lens === false ? 0.2 : 1) * (d.shake + this.kick); if (k > 0.002) { const t = this.time * 60; c.rotateX(Math.sin(t * 0.71) * 0.014 * k); c.rotateY(Math.sin(t * 0.93) * 0.014 * k); c.rotateZ(Math.sin(t * 0.57) * 0.02 * k); }
    this.kick = Math.max(0, this.kick - dt * 0.6); const f = 57 + d.boostK * 7; if (Math.abs(c.fov - f) > 0.05) { c.fov = lerp(c.fov, f, 0.12); c.updateProjectionMatrix(); } c.updateMatrixWorld();
  }
  frame(dt, real) {
    if (!this.w || !this.r) return; const run = this.run, d = this.d, w = this.w, c = this.cam, u = this.post.u, on = run.started, live = on && !run.paused, k = on ? dt : real; if (live) { this.slow = Math.max(0, this.slow - real); this.hitT = Math.max(0, this.hitT - real); }
    if (!on) { w.sea.step(real); if (d.kind !== 'sub') d.y = d.p.y = w.sea.h(d.p.x, d.p.z); d.pose(real); this.cy = d.yaw + Math.sin(performance.now() / 2600) * 0.5 + 0.5; for (const q of w.wards) { this.fleet.bob(q, real, 0.85); this.fleet.place(q); } } else if (!this.was) this.cy = d.yaw; this.was = on; this.eye(k);
    w.update(k, d.p); w.sky.dir.copy(w.sea.isUnder ? w.wet : w.air); w.sky.follow(_v.copy(d.p).setY(d.kind === 'sub' ? d.p.y : 0), w.sky.span * 0.45, _u.set(-Math.sin(this.cy), 0, -Math.cos(this.cy))); w.sky.mesh.position.copy(c.position); const px = this.post.H / (2 * Math.tan(c.fov * D2R / 2)); if (this.pg) { this.pg.t += k; const R = this.pg.t * 130; AIR.uPing.value.w = R; if (R > this.pg.R + 90) { this.pg = null; AIR.uPing.value.w = -1; } }
    w.sea.view(c, px, this.r, w.sky.sun); if (d.m.spot) d.m.spot.visible = w.sea.isUnder; this.P.smoke.update(k, px); this.P.glow.update(k, px); this.fx.update(k); this.fade = Math.max(0, this.fade - real * 1.4); u.uFade.value = on ? this.fade : 0; u.uExp.value = this.expo * (w.sea.isUnder ? w.post.uexp || 1 : 1); u.uVig.value = 0.32; u.uGrain.value = 0.022; this.post.render(this.scene, c, this.time % 97);
    if (this.hum && live && !this.sim.outcome) { const s = Math.abs(d.u), a = d.alive ? 1 : 0, U = w.sea.isUnder; this.hum.set(d.kind === 'sub' ? 40 + s * 2.4 : 34 + s * 1.7 + d.boostK * 16, a * (d.kind === 'sub' ? 0.1 + 0.05 * d.noise : 0.07 + d.boostK * 0.05), 240 + s * 14 + d.boostK * 260); this.wash.set(0, U ? 0.035 + s * 0.002 : 0.045 + clamp(s / 40, 0, 1) * 0.12 + w.sea.amp * 0.016, U ? 170 : 560 + s * 22 + Math.sin(this.time * 0.8) * 130); this.music.set(this.m.heat + (d.hull < d.maxHull * 0.3 ? 0.08 : 0)); }
    this.govern(real); if (on) this.over(live ? real : 0);
  }
  // ---------------------------------------------------------------- the display
  org() { if (this.run.first) return { x: this.W / 2, y: this.H / 2, R: Math.min(this.W * 0.25, this.H * 0.42) }; const q = this.proj(this.d.p); return { x: q.x, y: q.y, R: Math.min(this.W * 0.2, this.H * 0.36) }; }
  over(real) {
    const run = this.run, g = run.ov, W = this.W, H = this.H, d = this.d, m = this.m, T = run.touch, L = m.marks(); for (const q of L) { if (q.sub && q.sub === this.mk) q.note = T ? 'DROP' : 'Q  drop charges'; this.marker(q); } this.drawPops(real);
    if (d.alive) {
      const ax = (this.ax * 0.5 + 0.5) * W, ay = (0.5 - this.ay * 0.5) * H, e = this.tgt, col = this.hitT > 0 ? COL.amber : e ? '#ff9c92' : '#fff'; this.stroke(col, 1.8, (q) => { q.arc(ax, ay, 11, 0.35, Math.PI - 0.35); q.moveTo(ax + 11 * Math.cos(-0.35), ay + 11 * Math.sin(-0.35)); q.arc(ax, ay, 11, -0.35, -Math.PI + 0.35, true); q.moveTo(ax - 20, ay); q.lineTo(ax - 14, ay); q.moveTo(ax + 14, ay); q.lineTo(ax + 20, ay); q.moveTo(ax, ay - 2); q.lineTo(ax, ay + 2); });
      if (e) { const q = this.proj({ x: e.p.x, y: e.p.y + (e.round ? 0 : (e.H || 3) * 0.3), z: e.p.z }); this.bracket(q, clamp(Math.max(e.B, e.L * 0.4) / e.p.distanceTo(this.cam.position) * H * 0.5, 13, 90) + 5, e.max > 1 ? e.hp / e.max : null, `${e.name || (e.k && e.k.name) || ''}  ${Math.round(e.p.distanceTo(d.p))} m`); }
    }
    if (!T) this.scope(96, H - 96, 74, L); else if ($('sCoach').hidden) { const o = $('sObj'); this.scope(o.offsetLeft + 44, o.offsetTop + o.offsetHeight + 52, 40, L); }
    if (d.hull < d.maxHull * 0.3 && d.alive && this.time % 0.9 < 0.55) this.text('HULL FAILING', W / 2, H * 0.71, { size: 17, weight: 700, align: 'center', col: COL.red }); g.globalAlpha = 1;
  }
  // the scope: a small chart around the vessel, redrawn from the sea floor twice a second
  scope(x, y, r, marks) {
    const g = this.run.ov, d = this.d, R = 340; if (this.time - this.mapT > 0.5 || !this.map) { this.mapT = this.time; const n = 44, c = this.map || (this.map = document.createElement('canvas')); c.width = c.height = n; const q = c.getContext('2d'), im = q.createImageData(n, n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = d.p.x + (i / (n - 1) - 0.5) * 2 * R, Z = d.p.z + (j / (n - 1) - 0.5) * 2 * R, z = d.kind === 'sub' ? d.p.y - this.w.ground(X, Z) + 4 : this.w.sea.depth(X, Z); im.data.set(z < 0 ? [106, 112, 100, 235] : z < 5 ? [44, 86, 98, 215] : z < 14 ? [24, 56, 70, 205] : [11, 24, 33, 205], (j * n + i) * 4); } q.putImageData(im, 0, 0); this.mapP = [d.p.x, d.p.z]; }
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip(); g.translate(x, y); g.rotate(this.cy); const s = r / R; g.imageSmoothingEnabled = true; g.drawImage(this.map, (this.mapP[0] - d.p.x) * s - r, (this.mapP[1] - d.p.z) * s - r, r * 2, r * 2); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r * 0.5, 0, TAU); g.stroke(); const S = this.sonar; if (S.t < 3) { g.strokeStyle = `rgba(127,243,228,${1 - S.t / 3})`; g.lineWidth = 2; g.beginPath(); g.arc((S.p.x - d.p.x) * s, (S.p.z - d.p.z) * s, S.t * 130 * s, 0, TAU); g.stroke(); }
    const dot = (p, col, z, sq) => { let X = (p.x - d.p.x) * s, Y = (p.z - d.p.z) * s; const l = hyp(X, Y); if (l > r - 5) { X *= (r - 5) / l; Y *= (r - 5) / l; } for (const [c, k] of [[COL.ink, z + 1.2], [col, z]]) { g.fillStyle = c; g.beginPath(); if (sq) g.rect(X - k, Y - k, k * 2, k * 2); else g.arc(X, Y, k, 0, TAU); g.fill(); } };
    for (const e of this.w.foes) { if (!e.alive || e.ghost || e.part) continue; const far = e.p.distanceTo(d.p); if ((e.sub && !(e.seen > 0) && !(e.hunt > 0) && far > 70) || (e.kind === 'urchin' && d.kind === 'sub' && !(e.seen > 0) && far > 90)) continue; dot(e.p, e.sub ? '#d9a6ff' : e.kind === 'urchin' ? COL.amber : COL.red, e.L > 40 ? 5 : e.kind === 'urchin' ? 1.8 : 3); }
    for (const q of this.w.wards) if (q.alive) dot(q.p, COL.green, 3.4, true); for (const q of marks) if (!q.soft && GOAL.has(q.col)) dot(q.p, q.col, 2.6); g.restore();
    g.strokeStyle = COL.ink; g.lineWidth = 4; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 1.4; g.stroke(); g.save(); g.translate(x, y); g.rotate(this.cy - d.yaw); for (const [c, k] of [[COL.ink, 1.35], [COL.blue, 1]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -8.5 * k); g.lineTo(4.4 * k, 5.5 * k); g.lineTo(0, 3.4 * k); g.lineTo(-4.4 * k, 5.5 * k); g.fill(); } g.restore(); const a = this.cy - Math.PI / 2; this.text('N', x + Math.cos(a) * (r + 9), y + Math.sin(a) * (r + 9) + 4, { size: 11, align: 'center', col: COL.amber });
  }
  readouts() {
    const run = this.run, d = this.d, m = this.m, t = run.touch, A = this.am, sub = d.kind === 'sub', L = [{ k: 'h', l: 'Hull', bar: 1 }, { k: 'e', l: 'Boost', bar: 1 }, { k: 's', l: 'Knots' }]; if (sub) L.push({ k: 'y', l: 'Depth' }, { k: 'n', l: 'Noise', bar: 1 }); for (const k in A) L.push({ k, l: A[k].name }); if (!m.free && !t) L.push({ k: 'x', l: 'Reserve' });
    run.gauges('sea' + d.kind + (t ? 1 : 0) + (m.free ? 1 : 0), L); const h = 100 * d.hull / d.maxHull, b = 100 * d.e / d.maxE; run.g('h', `${Math.ceil(h)}%`, h < 30 ? COL.red : h < 60 ? COL.amber : '', h); run.g('e', `${Math.round(b)}%`, d.dry ? COL.red : '', b); run.g('s', String(Math.round(Math.abs(d.u) * 1.94)));
    if (sub) { run.g('y', `${Math.max(0, Math.round(-d.p.y))} m`); const n = clamp(d.noise / 1.2, 0, 1) * 100; run.g('n', n > 65 ? 'Loud' : n > 32 ? 'Fair' : 'Quiet', n > 65 ? COL.red : n > 32 ? COL.amber : COL.teal, n); } for (const k in A) run.g(k, `${A[k].n}/${A[k].max}`, A[k].n ? '' : COL.red); run.g('x', String(Math.max(0, m.spare)), m.spare > 0 ? '' : COL.amber);
  }
}

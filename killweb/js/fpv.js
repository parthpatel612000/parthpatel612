// Kill Web: the first-person view. In a command mission, look out through any system you have in the field: a tower's mast camera, the nose of an
// aircraft, the turret of the laser truck, or an interceptor on its way. You keep command from there: pick a track, engage, drive or fly, switch system.
import { THREE } from './world.js';
import { COL, FILL, affOf, isAir, trackName, unitStatus } from './overlay.js';
import { Orbit } from './orbit-ui.js';

const KW = window.KW, $ = (id) => document.getElementById(id), D2R = Math.PI / 180, TAU = Math.PI * 2, hyp = Math.hypot;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (n) => { n = (n * 2654435761) >>> 0; n ^= n >>> 15; n = Math.imul(n, 2246822519) >>> 0; n ^= n >>> 13; return (n >>> 0) / 4294967296; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// where each system looks from: height in meters, the name of the camera, and how far down it rests
const EYE = { menace: [7, 'Roof camera'], sentry: [16, 'Mast camera'], nest: [3.4, 'Nest camera'], rrpad: [3.6, 'Pad camera'], tubes: [3.8, 'Launcher camera'], bcl: [4.2, 'Launcher camera'], pulsar: [6, 'Mast camera'], team: [1.9, 'Helmet camera'], truck: [2.7, 'Dash camera'], sunbird: [4.8, 'Turret camera'],
  ghost: [0, 'Nose camera', -9], altius: [0, 'Nose camera', -11], bolt: [0, 'Nose camera', -8], omen: [0, 'Belly camera', -14], thunder: [0, 'Nose camera', -8], fury: [0, 'Nose camera', -5] };
const ORDER = ['sentry', 'ghost', 'fury', 'thunder', 'omen', 'altius', 'bolt', 'sunbird', 'nest', 'rrpad', 'bcl', 'tubes', 'pulsar', 'team', 'truck', 'menace'];
const PTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], BLUE = '#d7efff';

export class Fpv {
  constructor(m) { this.m = m; this.on = false; this.last = null; this.ir = null; this.fov = this.fovG = 60; this.grove = null; }
  get sim() { return this.m.sim; } get W() { return this.m.world; } get ui() { return this.m.ui; }
  // ---------------------------------------------------------------- which system
  list() { return this.sim.ents.filter((e) => e.alive && e.side === 'f' && EYE[e.type]).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.id - b.id); }
  unit() { return this.id != null ? this.sim.byId(this.id) : null; }
  // the picked one, the last one, or the one with the best seat for the worst threat
  best() {
    const L = this.list(), s = this.ui.sel != null ? this.sim.byId(this.ui.sel) : null; if (s && L.includes(s)) return s; const l = this.last != null ? L.find((e) => e.id === this.last) : null; if (l) return l;
    const t = this.threats()[0]; if (t) return L.slice().sort((a, b) => this.km(a, t) - this.km(b, t))[0]; return L.find((e) => e.band) || L.find((e) => e.type === 'sentry') || L[0];
  }
  threats() { const s = this.sim; return s.tracks().filter((e) => affOf(e) === 'h').sort((a, b) => s.threatScore(b) - s.threatScore(a)); }
  at(e) { const k = e.side !== 'f' && e.trk && !(e.trk.n > 0) ? e.trk : null; return k ? [k.ex, k.ey] : [e.x, e.y]; }
  km(a, b) { const p = this.at(a), q = this.at(b); return hyp(p[0] - q[0], p[1] - q[1]); }
  sel() { const e = this.ui.sel != null ? this.sim.byId(this.ui.sel) : null; return e && e.alive && e.side !== 'f' && e.trk && e.trk.det ? e : null; }

  enter(id) {
    const m = this.m, W = this.W, e = id != null ? this.sim.byId(id) : this.best(); if (!W || !W.ready || !m.started || !e || !e.alive || !EYE[e.type]) return false; if (this.ui.mode) m.setMode(null);
    if (!this.on) { const v = W.view; this.back = { dist: v.dist, yaw: v.yaw, pitch: v.pitch }; if (v.mode === 'map') W.setMode('3d'); v.mapK = 0; if (this.ir == null) this.ir = !!W.night; }
    this.on = true; this.id = this.last = e.id; this.shot = null; this.gone = 0; this.y = null; this.cut = 0.28; W.goal = null; this.ui.follow = null; const s = this.ui.sel != null ? this.sim.byId(this.ui.sel) : null; if (s && s.side === 'f') this.ui.sel = null;
    const t = this.sel() || this.threats()[0], p = t && this.at(t); this.yaw = p ? Math.atan2(p[1] - e.y, p[0] - e.x) : e.vmax && e.hdg != null ? e.hdg : this.yaw != null && this.on2 ? this.yaw : -Math.PI / 2; this.pitch = (EYE[e.type][2] != null ? EYE[e.type][2] : 2) * D2R; this.lock = !!this.sel(); this.free = 0; this.fovG = 60; this.on2 = true; this.go = this.come = false; W.hide = e.id; W.eye = (dt, cam) => this.camera(dt, cam); W.heat(this.ir);
    $('hud').classList.add('fpv'); this.tog(); if (!this.grove) this.grove = new Grove(W); this.grove.clear(); this.render(true); return true;
  }
  off(view = '3d') {
    if (!this.on) return; const m = this.m, W = this.W, e = this.shot || this.unit(); this.on = false; this.shot = null; if (W) { W.eye = null; W.hide = null; W.heat(false); const v = W.view, b = this.back || {}; if (e) { v.tx = W.wx(e.x); v.tz = W.wz(e.y); W.clampTarget(); } v.yaw = this.yaw + Math.PI / 2; v.pitch = 0.3; v.dist = 2600; W.camera.fov = 38; v.mode = view; W.goal = { dist: clamp(b.dist || 22000, 9000, 30000), pitch: view === 'map' ? Math.PI / 2 - 0.001 : b.pitch || 0.44, yaw: view === 'map' ? 0 : v.yaw }; if (view === 'map') W.goal.dist = 36000; }
    if (this.grove) this.grove.clear(); $('hud').classList.remove('fpv'); const bar = $('mFpv'); if (bar) { bar.hidden = true; bar._sig = null; } this.tog(); m.updateSafe();
  }
  // the mission is over or left: forget everything that belonged to it
  reset() { this.on = false; this.shot = null; this.last = null; this.id = null; this.on2 = false; this.ir = null; this.grove = null; if (this.W) this.W.heat(false); const h = $('hud'); if (h) h.classList.remove('fpv'); }
  tog() { const v = this.on ? 'fpv' : this.W && this.W.view.mode === 'map' ? 'map' : '3d'; for (const [id, k] of [['v3d', '3d'], ['vmap', 'map'], ['vfpv', 'fpv']]) { const b = $(id); if (b) b.setAttribute('aria-pressed', String(k === v)); } }
  step(d) { const L = this.list(); if (!L.length) return; const i = L.findIndex((e) => e.id === this.id); this.enter(L[(i + d + L.length) % L.length].id); this.m.app.audio.ui(); }

  // ---------------------------------------------------------------- riding along with something you fired
  rides() { return this.sim.shots.filter((s) => s.side === 'f' && !s.dead && s.W.kind !== 'area').sort((a, b) => b.id - a.id); }
  ride(s) {
    if (!s) { const L = this.rides(); if (!L.length) { this.m.toast('Nothing in flight to ride with'); return; } const i = this.shot ? L.indexOf(this.shot) : -1; s = L[(i + 1) % L.length]; }
    if (!this.on && !this.enter()) return; this.shot = s; this.y = null; this.cut = 0.22; this.gone = 0; this.lock = false; this.free = 0; this.yaw = s.hdg || 0; this.pitch = 0.05; this.fov = 78; this.fovG = 70; this.W.hide = s; this.m.app.audio.ui(); this.render(true);
  }
  // how fast the clock runs while you are in here: calm enough to look around, quick over the empty part of a ride
  tempo(v) { if (!this.on) return v; if (this.shot) return clamp(this.left() / 3.2, 1, 5); const e = this.unit(); return Math.min(v, this.m.hot ? 1.8 : this.go ? 2 : e && e.vmax ? 3 : 6); }
  left() { const s = this.shot, t = s && s.tgt != null ? this.sim.byId(s.tgt) : null; if (!s) return 0; return t ? hyp(t.x - s.x, t.y - s.y) / Math.max(1e-4, s.spd) : 9; }

  // ---------------------------------------------------------------- looking, driving, firing
  look(dx, dy) { const k = this.fov * D2R / Math.max(200, this.m.overlay.h); this.yaw -= dx * k; this.pitch = clamp(this.pitch + dy * k, -1.35, 1.3); this.lock = false; this.free = 4; }
  zoom(f) { this.fovG = clamp(this.fovG * f, 7, 75); }
  keys(K, dt) {
    const k = this.fov / 58, x = (K.d || K.arrowright ? 1 : 0) - (K.a || K.arrowleft ? 1 : 0), e = this.unit(), moves = e && e.vmax && !this.shot, y = (K.arrowup || (!moves && K.w) ? 1 : 0) - (K.arrowdown || (!moves && K.s) ? 1 : 0);
    if (x) { this.yaw += x * 1.25 * k * dt; this.lock = false; this.free = 2; } if (y) { this.pitch = clamp(this.pitch + y * 0.8 * k * dt, -1.35, 1.3); this.lock = false; this.free = 2; }
    this.go = !!(moves && K.w); if (this.go) { this.lock = false; this.free = 1; this.goT = (this.goT || 0) - dt; if (this.goT <= 0) { this.goT = 0.3; this.drive(); } } else this.goT = 0; if (moves && K.s && !this.held) { this.held = true; const err = this.sim.cmdMove(e, e.x, e.y); this.m.toast(err || 'Holding here'); } if (!K.s) this.held = false;
  }
  // go where the camera points
  drive() { const e = this.unit(); if (!e) return; if (!e.vmax) { this.m.toast(`${e.name} does not move`); return; } const R = clamp(e.vmax * 110, 0.8, 9), err = this.sim.cmdMove(e, e.x + Math.cos(this.yaw) * R, e.y + Math.sin(this.yaw) * R); this.come = !err; if (err && !(this.errT > 0)) { this.errT = 2.5; this.m.toast(err); this.m.app.audio.error(); } }
  // the selected track, or whatever is nearest the middle of the picture
  aim() {
    const s = this.sel(); if (s) return s; const W = this.W, cx = W.sizeW / 2, cy = W.sizeH / 2, R = W.sizeH * 0.3; let b = null, d0 = R; for (const r of W.recs) { const a = affOf(r.e); if (r.e.side === 'f' || !r.on || a === 'n') continue; const d = hyp(r.sx - cx, r.sy - cy) * (a === 'h' ? 0.7 : 1); if (d < d0) { d0 = d; b = r.e; } } return b;
  }
  fire() {
    const m = this.m, sim = this.sim, e = this.aim(); if (!e) { m.toast('Put a track in the middle of the picture, or press Tab'); m.app.audio.error(); return; } if (this.ui.sel !== e.id) { this.ui.sel = e.id; this.lock = true; }
    const n = sim.nid, mine = affOf(e) === 'n' ? null : sim.options(e).find((o) => o.ok && o.u.id === this.id); if (mine) { const err = sim.cmdPair(mine.u, mine.w, e); if (err) { m.app.audio.error(); m.toast(err); return; } m.app.audio.confirm(); } else m.quickEngage(e);
    const s = sim.shots.filter((q) => q.side === 'f' && !q.dead && q.id >= n && q.W.kind !== 'area')[0]; if (s && (mine || !this.unit() || this.shot)) this.ride(s); else if (s) this.hint = 6; m.renderHud(true);
  }
  thermal() { this.ir = !this.ir; this.W.heat(this.ir); this.m.app.audio.ui(); this.render(true); }
  key(e, down) {
    if (!this.on || !down) return false; const k = e.key.toLowerCase(), m = this.m;
    if (k === 'q') this.step(-1); else if (k === 'e') this.step(1); else if (k === 'v' || k === 'escape') this.leave(); else if (k === 'r' || k === 'enter') this.fire(); else if (k === 'g') this.ride(); else if (k === 't') this.thermal(); else if (k === '+' || k === '=') this.zoom(0.7); else if (k === '-' || k === '_') this.zoom(1.4); else if (k === 'c' || k === 'h' || k === 'f') { this.lock = !!this.sel(); if (!this.lock) this.free = 0; } else if (k === 'z' || k === 'x') return true; else return false;
    e.preventDefault(); m.renderHud(true); return true;
  }
  // one step back: from a ride to the system it came from, from a system to the battlefield
  leave() { if (this.shot) { const id = this.id; this.shot = null; if (!this.enter(id) && !this.enter()) this.off(); } else this.off(); this.m.app.audio.ui(); }

  // ---------------------------------------------------------------- the camera
  camera(dt, cam) {
    const W = this.W, sim = this.sim, s = this.shot, al = this.m.alpha == null ? 1 : this.m.alpha; this.T = (this.T || 0) + dt; this.errT = Math.max(0, (this.errT || 0) - dt); this.cut = Math.max(0, (this.cut || 0) - dt); this.free = Math.max(0, (this.free || 0) - dt); this.fov = damp(this.fov, this.fovG, 7, dt); let x, y, h, roll = 0, shake = 0;
    if (s) {
      if (s.dead && !this.gone) { const t = s.tgt != null ? sim.byId(s.tgt) : null; this.gone = 1.15; this.word = t && !t.alive ? 'SPLASH' : t ? 'MISSED' : 'SIGNAL ENDED'; }
      if (!s.dead) { x = s._px != null ? lerp(s._px, s.x, al) : s.x; y = s._py != null ? lerp(s._py, s.y, al) : s.y; h = W.surfaceAt(x, y) + W.shotAlt(s, sim); this.pos = [x, y, h]; } else [x, y, h] = this.pos || [s.x, s.y, 200];
      const t = s.tgt != null ? sim.byId(s.tgt) : null, q = t && t.alive ? this.at(t) : null, th = q ? W.surfaceAt(...q) + W.altOf(t) : h; const d = q ? hyp(q[0] - x, q[1] - y) * 1000 : 1; if (!this.free) { this.yaw += wrap((q && d > 30 ? Math.atan2(q[1] - y, q[0] - x) : s.hdg || 0) - this.yaw) * (1 - Math.exp(-5 * dt)); this.pitch = damp(this.pitch, q ? clamp(Math.atan2(th - h, Math.max(d, 60)), -1.1, 0.9) : 0, 5, dt); } shake = 0.0045; roll = Math.sin(this.T * 1.7) * 0.05; this.range = q ? hyp(d, th - h) : null;
    } else {
      const e = this.unit(); if (!e || !e.alive) { if (!this.gone) { this.gone = 1.3; this.word = 'SIGNAL LOST'; } [x, y, h] = this.pos || [0, 0, 100]; } else {
        x = e._px != null ? lerp(e._px, e.x, al) : e.x; y = e._py != null ? lerp(e._py, e.y, al) : e.y; const air = e.band > 0, up = EYE[e.type][0], h0 = air ? W.surfaceAt(x, y) + W.altOf(e) : W.meshAt(x, y) + up; this.y = this.y == null || !air ? h0 : damp(this.y, h0, 1.6, dt); h = Math.max(this.y, W.meshAt(x, y) + (air ? 25 : 1.6)); this.pos = [x, y, h];
        const o = W.objs.get(e.id); if (air && o) { roll = -o.bank * 0.7; shake = 0.0011; } else if (e.vmax && e.mv && e.mv.mode === 'goto') { h += Math.abs(Math.sin(this.T * (e.type === 'team' ? 5.2 : 3.1))) * (e.type === 'team' ? 0.12 : 0.05); } else roll = Math.sin(this.T * 0.7) * 0.0016;
        // turn with the vehicle, but keep the picture steady while the player looks around, and after "go where I look" until the vehicle has come round to that spot
        if (this.come) { const v = e.mv || {}, q = [v.tx - e.x, v.ty - e.y]; this.come = v.mode === 'goto' && hyp(...q) > 0.25 && Math.abs(wrap(Math.atan2(q[1], q[0]) - e.hdg)) > 0.12; }
        if (e.vmax && e.hdg != null) { const d = this.hd == null || this.hid !== e.id ? 0 : wrap(e.hdg - this.hd); if (!this.go && !this.lock && !this.free && !this.come) this.yaw += d; this.hd = e.hdg; this.hid = e.id; if (air && !this.lock && !this.free && !this.go && !this.come && !(this.m.keys.a || this.m.keys.d)) { this.yaw += wrap(e.hdg - this.yaw) * (1 - Math.exp(-0.9 * dt)); this.pitch = damp(this.pitch, (EYE[e.type][2] || 0) * D2R, 0.9, dt); } }
        const burn = e.burn && e.burn[0] && !this.lock && !this.free ? sim.byId(e.burn[0].id) : null, t = this.lock ? this.sel() : burn && burn.alive ? burn : null; if (t) { const q = this.at(t), d = hyp(q[0] - x, q[1] - y) * 1000, th = W.surfaceAt(...q) + W.altOf(t); this.yaw += wrap(Math.atan2(q[1] - y, q[0] - x) - this.yaw) * (1 - Math.exp(-5 * dt)); this.pitch = damp(this.pitch, clamp(Math.atan2(th - h, Math.max(1, d)), -1.3, 1.2), 5, dt); }
      }
    }
    if (this.gone > 0) { this.gone -= dt; if (this.gone <= 0) { this.gone = 0; const back = this.id; this.shot = null; if (!(this.sim.byId(back) || {}).alive || !this.enter(back)) { const n = this.near(x, y); if (!n || !this.enter(n.id)) { this.off(); return; } } return this.camera(0, cam); } }
    const wx = W.wx(x), wz = W.wz(y), cp = Math.cos(this.pitch), n = (f) => Math.sin(this.T * f) + Math.sin(this.T * f * 1.63) * 0.6; cam.fov = clamp(this.fov * (W.sizeW / W.sizeH < 1 ? 1.25 : 1), 6, 95); cam.near = h - W.meshAt(x, y) > 60 ? 8 : 0.7; cam.far = 190000; cam.position.set(wx, h, wz); cam.up.set(0, 1, 0); cam.lookAt(wx + Math.cos(this.yaw) * cp * 100, h + Math.sin(this.pitch) * 100, wz + Math.sin(this.yaw) * cp * 100); if (this.m.calm) { roll *= 0.3; shake = 0; } cam.rotateZ(roll + n(31) * shake * 0.5); cam.rotateX(n(37) * shake * 0.6); this.roll = roll; this.alt = h - W.surfaceAt(x, y);
    if (this.grove) this.grove.update(x, y, this.alt);
  }
  near(x, y) { return this.list().sort((a, b) => hyp(a.x - x, a.y - y) - hyp(b.x - x, b.y - y))[0]; }

  // ---------------------------------------------------------------- the picture on top: boxes, bearings and the state of the feed
  draw(ov, dt) {
    const g = ov.g, W = this.W, sim = this.sim, w = ov.w, h = ov.h, sm = h < 520, top = sm ? 44 : 52, e = this.unit(), s = this.shot, sel = this.sel(); ov.t += dt; g.setTransform(ov.dpr, 0, 0, ov.dpr, 0, 0); g.clearRect(0, 0, w, h); ov._clear = false; ov.hits = []; const t = this.T || 0, me = this.pos || [0, 0, 0], cx = w / 2, cy = h / 2;
    this.lens(g, w, h); const km = (x, y) => hyp(x - me[0], y - me[1]), txt = (q, x, y, col, size = 11.5, al = 'left', mono) => { g.font = mono ? `500 ${size}px "IBM Plex Mono", monospace` : `600 ${size}px "Barlow Semi Condensed", sans-serif`; g.textAlign = al; g.lineWidth = 3; g.strokeStyle = 'rgba(6,8,10,0.8)'; g.strokeText(q, x, y); g.fillStyle = col; g.fillText(q, x, y); };
    const off = (r) => { let dx = r.sx - cx, dy = r.sy - cy; if (!(r.sz < 1)) { dx = -dx; dy = Math.abs(dy) + h * 0.4; } return [dx, dy]; };
    // sites
    for (const q of sim.sites) { const p = W.projectKm(q.x, q.y, 34); if (!p.on || p.x < 0 || p.x > w) continue; const y0 = clamp(p.y, top + 24, h - 40); ov.shield(p.x, y0, q.alive ? COL.f : '#8692a0'); ov.hits.push({ kind: 'ent', id: q.id, x: p.x, y: y0, r: 13, pri: 1 }); txt(`${q.name.toUpperCase()} ${q.alive ? Math.round(100 * Math.max(0, q.hp) / q.maxHp) + '%' : 'LOST'}`, p.x + 13, y0 + 1, BLUE); txt(`${km(q.x, q.y).toFixed(1)} km`, p.x + 13, y0 + 13, '#a9c6d8', 9.5, 'left', true); }
    // what has been fired
    for (const r of W.shotRecs || []) { if (r.s === s || !r.on) continue; const f = r.s.side === 'f', c = f ? '255,226,170' : '255,120,104', L = (r.s.trail || []).slice(-7).map(([x, y]) => W.projectKm(x, y, r.alt * 0.92)).concat([{ x: r.sx, y: r.sy, on: true }]); for (let i = 1; i < L.length; i++) if (L[i - 1].on && L[i].on) { g.strokeStyle = `rgba(${c},${(0.1 + 0.55 * i / L.length).toFixed(2)})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(L[i - 1].x, L[i - 1].y); g.lineTo(L[i].x, L[i].y); g.stroke(); } g.fillStyle = `rgb(${c})`; g.beginPath(); g.arc(r.sx, r.sy, 2.4, 0, TAU); g.fill(); if (!f && km(r.x, r.y) < 7) txt('INBOUND', r.sx + 8, r.sy + 4, '#ffb3ab', 10.5); }
    Orbit.beams(ov, sim, s ? null : this.id, [cx + w * 0.05, h + 24]);
    // systems on your side
    const boxes = [], room = (x, y, bw, bh) => { const b = { x, y, w: bw, h: bh }; if (boxes.some((q) => b.x < q.x + q.w + 3 && b.x + b.w + 3 > q.x && b.y < q.y + q.h + 2 && b.y + b.h + 2 > q.y)) return false; boxes.push(b); return true; };
    const recs = W.recs.filter((r) => r.e.T.kind !== 'site' && !(r.e.id === this.id && !s)), dist = (r) => km(r.x, r.y);
    // tracks: boxes on screen, arrows at the edge for the ones behind you
    const arrows = [], T = recs.filter((r) => r.e.side !== 'f').sort((a, b) => (b.e === sel) - (a.e === sel) || (affOf(b.e) === 'h') - (affOf(a.e) === 'h') || dist(a) - dist(b)); let edge = 0, named = 0;
    for (const r of T) {
      const a = affOf(r.e), q = r.e, me2 = q === sel, y0 = r.sy - (isAir(q) ? 0 : 5), on = r.on && r.sx > 6 && r.sx < w - 6 && y0 > top && y0 < h - 8, d = dist(r), R = clamp(r.rpx * 0.62, me2 ? 14 : 10, 70); if (on) {
        ov.hits.push({ kind: 'ent', id: q.id, x: r.sx, y: y0, r: Math.max(R + 5, 15), pri: 4 }); g.strokeStyle = COL[a]; g.lineWidth = me2 ? 2 : 1.4; if (me2) ov.brackets(r.sx, y0, R + 4, COL.amber); g.globalAlpha = q.trk && q.trk.unc > 0.12 ? 0.55 : 1; if (a === 'u') { g.setLineDash([4, 3]); g.strokeRect(r.sx - R, y0 - R, R * 2, R * 2); g.setLineDash([]); } else if (a === 'n') { g.beginPath(); g.arc(r.sx, y0, R, 0, TAU); g.stroke(); } else g.strokeRect(r.sx - R, y0 - R, R * 2, R * 2);
        const n = a === 'u' ? `UNKNOWN ${Math.round((q.trk.id || 0) * 100)}%` : (me2 ? trackName(q) : q.T.name).toUpperCase(), sub = `${d.toFixed(1)} km${me2 && isAir(q) ? `  ${Math.round(W.altOf(q) / 10) * 10} m` : ''}`; g.font = '600 11.5px "Barlow Semi Condensed", sans-serif'; const tw = Math.max(g.measureText(n).width, 44); for (const [lx, ly] of [[r.sx + R + 6, y0 - 4], [r.sx - R - 6 - tw, y0 - 4], [r.sx - tw / 2, y0 - R - 20]]) if ((me2 || named < 9) && room(lx, ly - 9, tw, 24)) { named++; txt(n, lx, ly + 1, a === 'h' ? '#ffd6d1' : a === 'u' ? '#fff0c2' : '#d9f2d9'); txt(sub, lx, ly + 13, me2 ? '#ffe2b5' : '#b9c4cc', 9.5, 'left', true); break; } g.globalAlpha = 1; if (me2 && sim.committed(q) > 0.05) txt('ENGAGED', r.sx, y0 + R + 17, '#ffe2b5', 11, 'center'); continue;
      }
      if (a === 'n' || (!me2 && edge >= 5)) continue; const [dx, dy] = off(r), l = hyp(dx, dy) || 1, mx = w / 2 - 34, my = h / 2 - (sm ? 60 : 92), k = Math.min(mx / Math.abs(dx / l || 1e-6), my / Math.abs(dy / l || 1e-6)), x = cx + dx / l * k, y = cy + dy / l * k, an = Math.atan2(dy, dx), col = me2 ? COL.amber : COL[a]; if (arrows.some((z) => hyp(z[0] - x, z[1] - y) < 26)) continue; arrows.push([x, y]); edge++; g.fillStyle = col; g.beginPath(); g.moveTo(x + Math.cos(an) * 11, y + Math.sin(an) * 11); g.lineTo(x + Math.cos(an + 2.45) * 9, y + Math.sin(an + 2.45) * 9); g.lineTo(x + Math.cos(an - 2.45) * 9, y + Math.sin(an - 2.45) * 9); g.closePath(); g.fill(); txt(`${d.toFixed(1)} km`, x - Math.cos(an) * 16, y - Math.sin(an) * 14 + 4, '#e8edf1', 10, dx > 0 ? 'right' : 'left', true); ov.hits.push({ kind: 'ent', id: q.id, x, y, r: 20, pri: 3 });
    }
    let fr = 0; for (const r of recs.filter((q) => q.e.side === 'f').sort((a, b) => dist(a) - dist(b))) { if (!r.on || r.sx < 0 || r.sx > w || r.sy < top || r.sy > h) continue; const y0 = r.sy - (isAir(r.e) ? clamp(r.rpx * 0.5, 7, 30) : clamp(r.rpx * 0.6, 12, 44)); g.strokeStyle = COL.f; g.fillStyle = FILL.f; g.lineWidth = 1.5; g.beginPath(); g.moveTo(r.sx - 6, y0 - 6); g.lineTo(r.sx, y0); g.lineTo(r.sx + 6, y0 - 6); g.stroke(); ov.hits.push({ kind: 'ent', id: r.e.id, x: r.sx, y: y0 - 4, r: 13, pri: 2 }); g.font = '600 11px "Barlow Semi Condensed", sans-serif'; const tw = g.measureText(r.e.name).width; if (fr < 7 && room(r.sx - tw / 2, y0 - 20, tw, 12)) { fr++; txt(r.e.name, r.sx, y0 - 10, BLUE, 11, 'center'); } }
    this.frame(g, w, h, top, t, e, s, sel, sm); ov.drawFloats(); this.noise(g, w, h, dt, e);
  }
  frame(g, w, h, top, t, e, s, sel, sm) {
    const cx = w / 2, cy = h / 2, W = this.W, air = s || (e && e.band > 0); g.save(); g.shadowColor = 'rgba(0,0,0,0.75)'; g.shadowBlur = 3; g.strokeStyle = 'rgba(232,237,241,0.85)'; g.fillStyle = '#e8edf1'; g.lineWidth = 1.4;
    // the middle: a cross for a camera, a closing ring for a ride
    if (s) { const R = this.range == null ? 40 : clamp(this.range / 24, 20, 74); g.strokeStyle = COL.amber; g.beginPath(); for (const a of [0, 1, 2, 3]) { g.moveTo(cx + Math.cos(a * Math.PI / 2 + 0.4) * R, cy + Math.sin(a * Math.PI / 2 + 0.4) * R); g.arc(cx, cy, R, a * Math.PI / 2 + 0.4, a * Math.PI / 2 + 1.17); } g.stroke(); }
    g.strokeStyle = 'rgba(232,237,241,0.9)'; g.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + a * 5, cy + b * 5); g.lineTo(cx + a * 14, cy + b * 14); } g.stroke();
    // corners of the feed
    const m = sm ? 10 : 16, L = sm ? 14 : 22, y1 = h - (sm ? 58 : 78), y0 = top + (sm ? 30 : 38); g.strokeStyle = 'rgba(232,237,241,0.5)'; g.beginPath(); for (const [x, y, a, b] of [[m, y0, 1, 1], [w - m, y0, -1, 1], [m, y1, 1, -1], [w - m, y1, -1, -1]]) { g.moveTo(x + a * L, y); g.lineTo(x, y); g.lineTo(x, y + b * L); } g.stroke();
    // horizon, for anything that flies
    if (air) { const f = W.focal || 600, yh = cy + Math.tan(this.pitch) * f; if (yh > y0 && yh < y1) { g.translate(cx, yh); g.rotate(this.roll || 0); g.strokeStyle = 'rgba(232,237,241,0.42)'; g.beginPath(); g.moveTo(-w * 0.2, 0); g.lineTo(-46, 0); g.moveTo(46, 0); g.lineTo(w * 0.2, 0); g.stroke(); g.setTransform(this.m.overlay.dpr, 0, 0, this.m.overlay.dpr, 0, 0); } }
    // bearings along the top
    const bw = Math.min(sm ? 250 : 430, w * 0.42), by = top + (sm ? 8 : 12), deg = ((this.yaw / D2R + 90) % 360 + 360) % 360, span = Math.max(50, this.fov * W.sizeW / W.sizeH), px = bw / span, X = (a) => { const d = wrap((a - deg) * D2R) / D2R; return Math.abs(d) < span / 2 ? cx + d * px : null; }; g.font = '600 11px "Barlow Semi Condensed", sans-serif'; g.textAlign = 'center'; g.lineWidth = 1; for (let a = 0; a < 360; a += 5) { const x = X(a); if (x == null) continue; const big = a % 45 === 0; g.globalAlpha = 1 - Math.pow(Math.abs(x - cx) / (bw / 2), 3); g.strokeStyle = '#e8edf1'; g.beginPath(); g.moveTo(x, by); g.lineTo(x, by + (big ? 8 : a % 15 === 0 ? 6 : 3)); g.stroke(); if (big) { g.fillStyle = '#e8edf1'; g.fillText(PTS[a / 45], x, by + 19); } } g.globalAlpha = 1;
    const me = this.pos || [0, 0], br = (x, y) => (Math.atan2(y - me[1], x - me[0]) / D2R + 90 + 360) % 360; for (const q of this.sim.sites) { const x = X(br(q.x, q.y)); if (x != null) { g.fillStyle = COL.f; g.fillRect(x - 2, by - 6, 4, 5); } } for (const q of this.sim.tracks()) { const a = affOf(q); if (a === 'n') continue; const p = this.at(q), x = X(br(...p)); if (x != null) { g.fillStyle = q === sel ? COL.amber : COL[a]; g.beginPath(); g.moveTo(x - 4, by - 7); g.lineTo(x + 4, by - 7); g.lineTo(x, by - 1); g.fill(); } } g.fillStyle = COL.amber; g.beginPath(); g.moveTo(cx - 4, by + 26); g.lineTo(cx + 4, by + 26); g.lineTo(cx, by + 21); g.fill(); if (!sm) { g.font = '600 12px "IBM Plex Mono", monospace'; g.fillText(String(Math.round(deg) % 360).padStart(3, '0'), cx, by + 39); }
    // who is looking, and through what
    const x0 = m + 8, yT = y0 + 20; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `700 ${sm ? 14 : 18}px "Barlow Semi Condensed", sans-serif`; const nm = s ? (s.W.name || 'Interceptor') : e ? e.name : ''; g.fillText(nm.toUpperCase(), x0, yT); g.font = `500 ${sm ? 9.5 : 11}px "IBM Plex Mono", monospace`; g.fillStyle = '#c3ccd3'; g.fillText(s ? 'Seeker camera' : e ? EYE[e.type][1] + (this.ir ? ' · thermal' : '') : '', x0, yT + (sm ? 13 : 17)); if (Math.sin(t * 4) > -0.2) { g.fillStyle = '#ff6b5e'; g.beginPath(); g.arc(w - m - 14, yT - 5, 4, 0, TAU); g.fill(); } g.fillStyle = '#e8edf1'; g.textAlign = 'right'; g.fillText(`LIVE  ${(60 / this.fov).toFixed(1)}x`, w - m - 24, yT - 1);
    // speed and height beside the middle
    if (air && !(sm && s)) { const v = s ? s.spd * 3600 : e.vmax * 3600 * (e.mv && e.mv.mode === 'orbit' ? 0.8 : 1), gx = Math.min(270, w * 0.23); g.font = `600 ${sm ? 13 : 16}px "IBM Plex Mono", monospace`; g.textAlign = 'right'; g.fillText(String(Math.round(v)), cx - gx, cy + 5); g.textAlign = 'left'; g.fillText(String(Math.round((this.alt || 0) / 5) * 5), cx + gx, cy + 5); g.font = '600 10px "Barlow Semi Condensed", sans-serif'; g.fillStyle = '#b9c4cc'; g.fillText('m', cx + gx, cy + 18); g.textAlign = 'right'; g.fillText('km/h', cx - gx, cy + 18); }
    if (s && this.range != null) { g.textAlign = 'center'; g.fillStyle = '#ffe2b5'; g.font = `700 ${sm ? 15 : 20}px "IBM Plex Mono", monospace`; g.fillText(this.range > 995 ? (this.range / 1000).toFixed(1) + ' km' : Math.round(this.range / 5) * 5 + ' m', cx, cy + (sm ? 74 : 104)); }
    g.restore();
  }
  // static: when you switch, when the mesh drops out, and when the camera is gone
  lens(g, w, h) {
    if (!this.pat) { const c = document.createElement('canvas'); c.width = 4; c.height = 4; const q = c.getContext('2d'); q.fillStyle = 'rgba(0,0,0,0.075)'; q.fillRect(0, 0, 4, 1); this.pat = g.createPattern(c, 'repeat'); } g.fillStyle = this.pat; g.fillRect(0, 0, w, h);
    if (!this.vig || this.vig.w !== w || this.vig.h !== h) { const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, hyp(w, h) * 0.56); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.42)'); this.vig = { w, h, v }; } g.fillStyle = this.vig.v; g.fillRect(0, 0, w, h);
  }
  noise(g, w, h, dt, e) {
    const lost = !this.shot && e && e.alive && !e.inMesh, k = this.gone > 0 ? 1 : this.cut > 0 ? this.cut / 0.28 * 0.8 : lost ? 0.22 : 0; if (!k) return; const n = Math.round((this.m.calm ? 10 : 46) * k); for (let i = 0; i < n; i++) { const y = Math.random() * h, H = 1 + Math.random() * (k > 0.6 ? 26 : 7); g.fillStyle = `rgba(${Math.random() < 0.5 ? '210,220,226' : '14,18,22'},${(0.08 + Math.random() * 0.34 * k).toFixed(2)})`; g.fillRect(0, y, w, H); }
    if (this.gone > 0) { g.fillStyle = 'rgba(8,11,14,0.4)'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = this.word === 'SPLASH' ? '#8edb8e' : '#ffd6d1'; g.font = '700 34px "Barlow Semi Condensed", sans-serif'; g.fillText(this.word, w / 2, h / 2 + 10); } else if (lost) { g.textAlign = 'center'; g.fillStyle = '#ffcf85'; g.font = '700 15px "Barlow Semi Condensed", sans-serif'; g.fillText('OFF THE MESH: WEAK SIGNAL', w / 2, h * 0.3); }
  }
  // ---------------------------------------------------------------- the bar at the bottom
  render(now) {
    const el = $('mFpv'); if (!el) return; el.hidden = !this.on; if (!this.on) return; const m = this.m, sim = this.sim, e = this.unit(), s = this.shot, L = this.list(), t = this.aim(), a = t ? affOf(t) : null, all = t && a !== 'n' ? sim.options(t) : [], opts = all.filter((o) => o.ok), mine = opts.find((o) => o.u.id === this.id), n = this.rides().length, b = (c, txt, k, o = {}) => `<button class="btn ${o.pri ? 'primary' : ''}" type="button" data-cmd="${c}" ${o.dis ? 'disabled' : ''} ${o.on != null ? `aria-pressed="${o.on}"` : ''}>${txt}${m.coarse || !k ? '' : `<kbd>${k}</kbd>`}</button>`;
    const fire = !t ? 'No track in view' : a === 'n' ? 'Civilian' : mine ? `Engage ${esc(trackName(t))}` : opts.length ? `Send ${esc(opts[0].u.name)}` : a === 'u' && sim.roe === 'tight' ? 'Send a scout' : (all.find((o) => o.u.id === this.id) || all[0] || { why: 'Out of reach' }).why, html = `<button class="btn ic" type="button" data-cmd="fpvprev" aria-label="Previous system">${m.coarse ? '\u2039' : '<kbd>Q</kbd>'}</button><span class="fv"><b>${esc(s ? s.W.name || 'Interceptor' : e ? e.name : '')}</b><small>${esc(s ? 'Riding along' : e ? unitStatus(sim, e) : '')}</small></span><button class="btn ic" type="button" data-cmd="fpvnext" aria-label="Next system">${m.coarse ? '\u203a' : '<kbd>E</kbd>'}</button>`
      + b('fpvfire', fire, 'R', { pri: t && a !== 'n' && (opts.length || a === 'u'), dis: !t || a === 'n' || (!opts.length && a !== 'u') }) + (e && e.vmax && !s ? b('fpvgo', 'Go there', 'W') : '') + b('fpvride', n ? `Ride along <i>${n}</i>` : 'Ride along', 'G', { dis: !n }) + b('fpvir', 'Thermal', 'T', { on: !!this.ir }) + b('fpvoff', s ? 'Back' : 'Exit', 'V');
    if (now || el._sig !== html) { el._sig = html; el.innerHTML = html; } void L;
  }
  cmd(c) { if (c === 'fpv') { const s = this.ui.sel != null ? this.sim.byId(this.ui.sel) : null; if (!this.enter(s && s.side === 'f' ? s.id : null)) this.m.toast('No system to look through'); else this.m.app.audio.confirm(); } else if (c === 'fpvprev') this.step(-1); else if (c === 'fpvnext') this.step(1); else if (c === 'fpvfire') this.fire(); else if (c === 'fpvride') this.ride(); else if (c === 'fpvir') this.thermal(); else if (c === 'fpvgo') { this.drive(); this.m.app.audio.confirm(); } else if (c === 'fpvoff') this.leave(); }
}

// ---------------------------------------------------------------- trees and hedges around the camera, planted where the ground map is dark green
class Grove {
  constructor(W) {
    this.W = W; this.N = W.low ? 2200 : 5200; this.F = W.low ? 5000 : 13000; const G = [], tri = (geo, col, y, sx = 1, sy = 1) => { const p = geo.index ? geo.toNonIndexed() : geo, a = p.attributes.position, c = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { const k = 0.72 + 0.42 * clamp((a.getY(i) * sy + y) / 1.1, 0, 1); c[i * 3] = col[0] * k; c[i * 3 + 1] = col[1] * k; c[i * 3 + 2] = col[2] * k; a.setXYZ(i, a.getX(i) * sx, a.getY(i) * sy + y, a.getZ(i) * sx); } p.setAttribute('color', new THREE.BufferAttribute(c, 3)); p.deleteAttribute('uv'); p.computeVertexNormals(); return p; };
    const join = (L) => { const n = L.reduce((a, g) => a + g.attributes.position.count, 0), o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const f = new Float32Array(n * 3); let i = 0; for (const g of L) { f.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(f, 3)); } return o; }, bark = [0.55, 0.42, 0.32], leaf = [1, 1, 1];
    G.push(join([tri(new THREE.CylinderGeometry(0.02, 0.03, 0.25, 5), bark, 0.12), tri(new THREE.ConeGeometry(0.2, 0.5, 7), leaf, 0.42), tri(new THREE.ConeGeometry(0.155, 0.42, 7), leaf, 0.64), tri(new THREE.ConeGeometry(0.1, 0.34, 7), leaf, 0.85)]), join([tri(new THREE.CylinderGeometry(0.025, 0.04, 0.4, 5), bark, 0.2), tri(new THREE.IcosahedronGeometry(0.3, 1), leaf, 0.64, 1, 1.1), tri(new THREE.IcosahedronGeometry(0.2, 0), leaf, 0.5, 1.25, 0.9)]));
    G.push(tri(new THREE.ConeGeometry(0.2, 0.95, 5, 1, true), leaf, 0.5), tri(new THREE.IcosahedronGeometry(0.34, 0), leaf, 0.55, 1, 1.1)); { const b = [], blade = (a, l) => { const c = Math.cos(a), q = Math.sin(a), k = 0.09; b.push(-q * k, 0, c * k, q * k, 0, -c * k, c * l, 1, q * l, q * k, 0, -c * k, -q * k, 0, c * k, c * l, 1, q * l); }; for (let i = 0; i < 5; i++) blade(i * 1.26 + 0.3, 0.34 + (i % 2) * 0.2); const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(b, 3)); t.computeVertexNormals(); const q = tri(t, leaf, 0), n = q.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); G.push(q); }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), grass = new THREE.MeshLambertMaterial({ vertexColors: true }); this.mesh = G.map((g, i) => { const q = new THREE.InstancedMesh(g, i === 4 ? grass : mat, i === 4 ? 2600 : i > 1 ? this.F : this.N); q.count = 0; q.frustumCulled = false; W.scene.add(q); return q; });
    // a small copy of the ground map, to ask what grows where
    try { const im = W.tmat.map.image, w = this.w = W.low ? 1024 : 2048, h = this.h = Math.round(w * im.height / im.width), c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d', { willReadFrequently: true }); q.drawImage(im, 0, 0, w, h); this.px = q.getImageData(0, 0, w, h).data; } catch (e) { this.px = null; }
  }
  color(x, y) { const T = this.W.T, i = Math.floor((x - T.X0) / (T.X1 - T.X0) * this.w), j = Math.floor((y - T.Y0) / (T.Y1 - T.Y0) * this.h); if (i < 0 || j < 0 || i >= this.w || j >= this.h) return null; const k = (j * this.w + i) * 4, p = this.px; return [p[k], p[k + 1], p[k + 2]]; }
  clear() { this.key = null; for (const m of this.mesh) m.count = 0; }
  update(x, y, alt) {
    if (!this.px) return; const near = alt < 60, R = near ? 0.95 : alt < 900 ? 2.6 : 0, c = near ? 0.0125 : 0.0225, k = near ? 'n' : R ? 'f' : ''; if (!R) { if (this.key) this.clear(); return; } if (this.key === k && hyp(x - this.x, y - this.y) < R * (near ? 0.16 : 0.24)) return; this.key = k; this.x = x; this.y = y;
    const W = this.W, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color(), n = [0, 0, 0, 0, 0], i0 = Math.floor(x / c), j0 = Math.floor(y / c), I = Math.ceil(R / c), L = [];
    for (let j = -I; j <= I; j++) for (let i = -I; i <= I; i++) { const a = i0 + i, b = j0 + j, r = hyp(i, j) * c; if (r > R || (near && r < 0.012)) continue; const h = hash(a * 73856 + b * 19349 + 11), X = (a + 0.5 + (h - 0.5) * 0.9) * c, Z = (b + 0.5 + (hash(a * 31 + b * 77 + 5) - 0.5) * 0.9) * c, o = this.color(X, Z); if (!o || o[2] > o[1] || o[1] < o[0]) continue; const lum = o[0] * 0.3 + o[1] * 0.59 + o[2] * 0.11, wood = lum < 66; if (h > (wood ? (near ? 0.62 : 0.82) : 0.006)) continue; L.push([r, X, Z, o, wood, h]); }
    const max = near ? this.N : this.F; if (L.length > max) L.sort((a, b) => a[0] - b[0]);
    for (const [r, X, Z, o, wood, h] of L.slice(0, max)) { const g = W.meshAt(X, Z); if (g < 1.5) continue; const v = hash(Math.round(X * 9000) + Math.round(Z * 7000)), kind = (v < 0.55 ? 0 : 1) + (near ? 0 : 2), H = (kind & 1 ? 9 : 12.5) * (0.65 + v * 0.75) * (wood ? 1 : 0.7) * (near ? 1 : 1.25) * clamp((R - r) / (R * 0.12), 0.25, 1); if (n[kind] >= max) continue; q.setFromAxisAngle(Y, v * 40); s.set(H * (near ? 1.05 : 1.35), H, H * (near ? 1.05 : 1.35)); p.set(W.wx(X), g - 0.4, W.wz(Z)); m.compose(p, q, s); this.mesh[kind].setMatrixAt(n[kind], m); const f = 1.9 + h * 0.9; col.setRGB(Math.min(1, o[0] / 255 * f), Math.min(1, o[1] / 255 * f), Math.min(1, o[2] / 255 * f), THREE.SRGBColorSpace); this.mesh[kind].setColorAt(n[kind], col); n[kind]++; }
    if (near && alt < 25) { const d = 0.0017, a0 = Math.floor(x / d), b0 = Math.floor(y / d), K = Math.ceil(0.062 / d); for (let j = -K; j <= K; j++) for (let i = -K; i <= K; i++) { const u = hash((a0 + i) * 9277 + (b0 + j) * 26699 + 3), r = hyp(i, j) * d; if (u > 0.6 || r > 0.062 || n[4] >= 2600) continue; const X = (a0 + i + u) * d, Z = (b0 + j + hash(u * 1e6)) * d, o = this.color(X, Z); if (!o || o[2] > o[1]) continue; const g = W.meshAt(X, Z); if (g < 1) continue; const H = (0.28 + u * 0.75) * clamp((0.062 - r) / 0.02, 0.2, 1); q.setFromAxisAngle(Y, u * 60); s.set(H, H, H); p.set(W.wx(X), g - 0.03, W.wz(Z)); m.compose(p, q, s); this.mesh[4].setMatrixAt(n[4], m); const f = 1.15 + u * 0.7; col.setRGB(Math.min(1, o[0] / 255 * f), Math.min(1, o[1] / 255 * f), Math.min(1, o[2] / 255 * f), THREE.SRGBColorSpace); this.mesh[4].setColorAt(n[4], col); n[4]++; } }
    this.mesh.forEach((M, i) => { M.count = n[i]; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; });
  }
}

// Kill Web, Land tab: the first-person missions. The drone's camera is the picture; this file reads the sticks, aims, fires and draws the display.
import { App } from '../app.js';
import { HandsRules } from '../hands/data.js';
import { KitView, COL, THREE, V3, TAU, D2R, clamp, damp, lerp } from '../hands/kitview.js';
import { Drone, FRAMES, FIT } from './drone.js';
import { Combat, Fx } from './foes.js';
import { MAKE } from './missions.js';
import { STYLES } from './music.js';

const STEP = 1 / 60, _v = V3();
const curve = (v) => Math.sign(v) * Math.pow(Math.min(1, Math.abs(v)), 1.35);

export class View extends KitView {
  constructor(run) { super(run); this.styles = STYLES; this.parts = [700, 1600, 700, 1400]; this.cam = new THREE.PerspectiveCamera(82, 1.7, 0.12, 2600); this.aimP = { x: 0, y: 0 }; }
  open(s) {
    const M = MAKE[this.run.def.id], w = (this.w = M.world(this)), up = FIT[this.run.mk - 1]; s.add(w.group); this.fx = new Fx(s, this.P, this.snd, this.low); this.fx.cam = this.cam; w.build(w.spawn.p); w.sky.sun.castShadow = true;
    const d = (this.d = new Drone(w, FRAMES[HandsRules.frame(App.profile)], up)); d.power = 1 + 0.25 * up.pulse; d.mend = this.level < 3 ? 1 : 0.6; d.reset(w.spawn.p, w.spawn.yaw, 0);
    this.combat = new Combat(w, this.fx, (k, a, b) => this.heard(k, a, b), this.level); this.tgt = null; this.waited = false; this.kx = this.ky = 0; this.aimP.x = this.aimP.y = 0; this.m = new M.make(this, this.run.def, w, d);
  }
  start() { this.d.inv = 2; this.run.coach(`Fly close to walls and trees to build Flow. At 60 you can set off a burst with ${this.run.kb('E', 'BURST')}.`, 12); }
  facts() { const m = this.m, L = [['Score', String(m.score)], ['Machines downed', String(m.kills)], [m.free ? 'Crashes' : 'Drones lost', String(m.lost)], ['Gaps flown', String(m.gaps)]]; if (m.miss != null) L[1] = ['Gates missed', String(m.miss)]; if (m.burn != null) L[1] = ['Burned', `${Math.round(m.burn)}%`]; return L; }
  // ---------------------------------------------------------------- controls
  controls() {
    const a = this.set.fly === 'acro'; if (this.run.touch) return a ? [['', 'Left stick: throttle and yaw'], ['', 'Right stick: pitch and roll']] : [['', 'Left thumb steers'], ['', 'FIRE, BOOST, BRAKE and BURST on the right']];
    return a ? [['W S', 'throttle'], ['A D', 'yaw'], ['Mouse', 'pitch and roll'], ['Click', 'fire'], ['Space', 'boost'], ['E', 'burst']] : [['Mouse', 'steer'], ['Click', 'fire'], ['Space', 'boost'], ['W S', 'speed'], ['A D', 'slide'], ['Shift', 'brake'], ['E', 'burst']];
  }
  pads() {
    const el = document.getElementById('sKit'), a = this.set.fly === 'acro', B = [{ id: 'burst', label: 'BURST' }, { id: 'boost', label: 'BOOST' }, { id: 'brake', label: 'BRAKE' }, { id: 'fire', label: 'FIRE', big: true }]; el.className = 'kpad' + (a ? ' duo' : '');
    this.io.layout(el, a ? { sticks: ['L', 'R'], buttons: B.filter((b) => b.id !== 'brake') } : { sticks: ['L'], buttons: B });
  }
  read() {
    const I = this.io, inv = this.set.invert ? -1 : 1, acro = this.set.fly === 'acro'; I.poll({ 0: 'boost', 1: 'brake', 2: 'burst', 3: 'burst', 4: 'brake', 5: 'fire', 6: 'brake', 7: 'fire', 8: 'quick', 9: 'menu', 12: 'quick' });
    const ax = I.pad ? I.padAxes : { lx: 0, ly: 0, rx: 0, ry: 0 }, kx = I.axis(['ArrowLeft'], ['ArrowRight']), ky = I.axis(['ArrowDown'], ['ArrowUp']);
    this.useMouse = I.last === 'mouse' || (I.mouse.moved && I.last === 'keys' && !kx && !ky); this.kx = damp(this.kx, kx, 9, STEP); this.ky = damp(this.ky, ky, 9, STEP); let sx = this.kx, sy = this.ky;
    if (this.useMouse) { const dz = 0.05, f = (v) => (Math.abs(v) < dz ? 0 : curve((Math.abs(v) - dz) / (1 - dz) * Math.sign(v))), g = I.ease(STEP); sx += f(clamp(I.mouse.x * 1.35, -1, 1)) * g; sy += f(clamp(I.mouse.y * 1.25, -1, 1)) * inv * g; }
    if (I.last === 'pad') { sx += curve(ax.rx); sy += curve(ax.ry) * inv; } let th = I.axis(['s'], ['w']) + ax.ly, st = I.axis(['a'], ['d']) + ax.lx;
    if (I.touch) { if (acro) { sx += curve(I.stick.R.x); sy += curve(I.stick.R.y) * inv; th += I.stick.L.y; st += I.stick.L.x; } else { sx += curve(I.stick.L.x); sy += curve(I.stick.L.y) * inv; } }
    return { sx: clamp(sx, -1, 1), sy: clamp(sy, -1, 1), th: clamp(th, -1, 1), st: clamp(st, -1, 1), boost: I.down(' ', 'boost'), brake: I.down('Shift', 'brake'), fire: I.down('mouse0', 'f', 'fire') || I.tap('mouse0', 'f', 'fire'), burst: I.tap('e', 'mouse2', 'burst'), acro };
  }
  // the command node can take the controls for a few seconds, and the tests fly every mission this way
  pilot() {
    const d = this.d, b = this.m.bot(d) || { to: V3().copy(d.p).addScaledVector(d.fwd, 30) }, S = this.w.S, look = V3().copy(d.p).addScaledVector(d.v, 0.42), to = V3().copy(b.to).sub(d.p), l = to.length(); this.useMouse = false; to.divideScalar(l || 1); if (b.keep && l < b.keep) to.multiplyScalar(-0.2).addScaledVector(d.right, 0.8);
    if (!b.free) { if (S.near(look.x, look.y, look.z) && S.d < 2.6) { const k = (2.6 - S.d) * 0.55; to.x += S.nx * k; to.y += S.ny * k; to.z += S.nz * k; } const f = this.w.floor(look.x, look.z); if (look.y < f + 2) to.y += (f + 2 - look.y) * 0.4; } to.normalize();
    const an = wrapA(d.yaw - Math.atan2(-to.x, -to.z)), el = Math.asin(clamp(to.y, -1, 1)) - d.pitch, sx = clamp(an * 2.6 + d.yr * 0.16, -1, 1), sy = clamp(el * 2.6 - d.pr * 0.16, -1, 1), off = Math.abs(an) + Math.abs(el);
    return { sx, sy, st: b.st || 0, th: b.th != null ? b.th : b.slow && d.speed > b.slow ? -1 : off > 0.7 ? -0.5 : 0.35, boost: !!b.boost && Math.abs(an) < 0.15, brake: !!b.brake, fire: !!b.fire && (!!this.tgt || !!b.force), burst: !!b.burst && d.flow >= 60, acro: false };
  }
  // ---------------------------------------------------------------- one step
  // where the player is aiming: the cursor with a mouse, close to the middle of the picture otherwise
  aim(inp) { const o = this.aimP, m = this.useMouse, k = m ? 40 : 10; o.x = damp(o.x, m ? this.io.mouse.x : inp.sx * 0.16, k, STEP); o.y = damp(o.y, m ? this.io.mouse.y : inp.sy * 0.16, k, STEP); const w = this.warp(o.x, o.y); return V3(w[0], w[1], 0.5).unproject(this.cam).sub(this.cam.position).normalize(); }
  // screen position to the picture before the lens bends it, and back
  warp(x, y) { const k = this.post.u.uWarp.value, a = this.W / this.H, s = 1 + k * ((x * x * a * a + y * y) / (a * a + 1) - 1); return [x * s, y * s]; }
  bend(x, y) { x = clamp(x, -6, 6); y = clamp(y, -6, 6); const k = this.post.u.uWarp.value, a = this.W / this.H; let px = x, py = y; for (let i = 0; i < 4; i++) { const s = Math.max(0.3, 1 + k * (Math.min(3, (px * px * a * a + py * py) / (a * a + 1)) - 1)); px = x / s; py = y / s; } return [px, py]; }
  step(h, inp) {
    const d = this.d, m = this.m, s = this.snd, C = this.combat, mod = this.mod; this.time += h; this.inp = inp; const aim = this.aim(inp); C.quiet = mod.hush || 0; if (mod.free > 0) { d.e = d.maxE; d.dry = false; }
    d.step(h, inp, (k, o) => this.felt(k, o)); if (d.dead > 0) this.waited = true; else if (this.waited) { this.waited = false; if (!m.over) { m.died(); if (!m.over) m.respawn(); } }
    this.tgt = d.dead > 0 ? null : C.lock(d, aim, (inp.acro ? 0.16 : this.touch || !this.useMouse ? 0.24 : 0.12) * (mod.mark > 0 ? 1.7 : 1));
    if (inp.fire && d.dead <= 0 && !m.over && !m.noGun && C.fire(d, aim, this.tgt) && s.ok('pew', 60)) { s.tone(1500, 0.09, { type: 'square', gain: 0.035, f2: 420 }); s.noise(0.05, { gain: 0.05, type: 'highpass', f: 3000 }); }
    if (inp.burst && d.dead <= 0 && !m.over) { if (d.flow >= 60) { d.flow -= 60; const n = C.burst(d); s.tone(90, 0.7, { type: 'sawtooth', gain: 0.16, f2: 900 }); s.noise(0.6, { gain: 0.2, f: 400, f2: 5000 }); this.slow = 0.4; if (n) m.add(30 * n); } else { s.bad(); this.run.toast('Not enough Flow. Fly close to things to build it', 'bad', 1.8); } }
    if (!m.over) { m.t += h; m.step(h, inp); } C.step(h, d);
  }
  // things the drone feels
  felt(k, o) {
    const s = this.snd; if (k === 'gap') { this.m.gap(o.n); this.banner(o.n > 1 ? `Gap x${o.n}` : 'Gap', '', 'gap'); s.chime(2 + o.n); }
    else if (k === 'hurt') { if (s.ok('hurt', 90)) { s.noise(0.16, { gain: clamp(o.a / 60, 0.1, 0.4), type: 'bandpass', f: 1500, q: 0.6 }); s.tone(120, 0.14, { type: 'square', gain: 0.08, f2: 60 }); } if (o.why !== 'shot') this.fx.spark(this.d.p, 6); }
    else if (k === 'dead') { this.fx.boom(this.d.p, 0.8); s.noise(1.4, { gain: 0.35, type: 'highpass', f: 1200 }); this.banner('Signal lost', this.m.free ? '' : this.m.spare > 0 ? `${this.m.spare} spare ${this.m.spare === 1 ? 'drone' : 'drones'} left` : 'That was the last one', 'bad', 1.9); }
  }
  // things the opponents do
  heard(k, a, b) {
    const s = this.snd; if (k === 'kill') { this.m.kill(a); s.chime(4); } else if (k === 'hit') { if (s.ok('tick', 40)) s.tone(2100, 0.03, { type: 'square', gain: 0.03 }); this.hitT = 0.12; this.m.hit(a); }
    else if (k === 'foeShot') { const q = this.fx.pan(a.p); if (s.ok('foe', 50)) s.tone(620, 0.16, { type: 'sawtooth', gain: 0.07 * q[1], f2: 180, pan: q[0] }); } else if (k === 'struck') this.d.damage(a.dmg, (x, o) => this.felt(x, o), 'shot'); else if (k === 'goalHit') this.m.goalHit(a, b);
  }
  engine(on) {
    if (!on) { this.snd.stopLoops(); this.hum = this.air = null; return; } const s = this.snd;
    this.hum = s.loop('hum', { osc: [['sawtooth', 0, 0.32], ['sawtooth', 9, 0.28, 1.006], ['square', -7, 0.1, 1.5], ['sawtooth', 5, 0.16, 2.01]], cut: 1500, q: 1.1 }); this.air = s.loop('air', { noise: 0.8, cut: 700, type: 'bandpass', q: 0.6 });
  }
  // ---------------------------------------------------------------- one picture
  frame(dt, real) {
    if (!this.w || !this.r) return; const run = this.run, d = this.d, w = this.w, c = this.cam, u = this.post.u, on = run.started, live = on && !run.paused, k = on ? dt : real, lens = this.set.lens !== false, L = on && lens; if (live) { this.slow = Math.max(0, this.slow - real); this.hitT = Math.max(0, this.hitT - real); }
    if (!on) { const t = performance.now() / 1000; d.pose(); c.fov = 78; c.updateProjectionMatrix(); d.camera(c, t, 0); c.rotateY(Math.sin(t * 0.3) * 0.1); } else if (d.dead > 0) { c.position.y -= 1.2 * dt; c.rotateZ(dt * 0.5); } else d.camera(c, this.time, this.calm || !lens ? 0.25 : 1);
    c.updateMatrixWorld(); w.update(k, d.p, c.position); w.sky.follow(d.p, w.sky.span * 0.62, d.fwd); w.sky.mesh.position.copy(c.position); const px = this.post.H / (2 * Math.tan(c.fov * D2R / 2)); this.P.smoke.update(k, px); this.P.glow.update(k, px); this.fx.update(k); if (d.dead > 0 && live && Math.random() < 0.4) this.fx.puff(d.p, [0.2, 0.2, 0.2], 1.3);
    u.uWarp.value = L ? 0.115 : 0; u.uChroma.value = L ? 0.0035 + d.boostOn * 0.004 : 0; u.uVig.value = L ? 0.5 : 0.25; u.uGrain.value = L ? 0.05 : 0.02; u.uRain.value = L ? w.rain || 0 : 0; u.uExp.value = this.expo; this.fade = Math.max(0, this.fade - real * 1.6); u.uFade.value = on ? this.fade : 0;
    u.uStat.value = on ? clamp((d.dead > 0 ? 0.35 + (1.7 - d.dead) * 0.5 : 0) + d.hurt * 0.32 + (d.hull < d.maxHull * 0.25 ? 0.05 + 0.05 * Math.sin(this.time * 9) : 0), 0, 1) * (this.calm ? 0.3 : 1) : 0; this.post.render(this.scene, c, this.time % 97);
    if (this.hum && live && !this.sim.outcome) { const s = d.speed || 0, a = d.dead > 0 ? 0 : 1; this.hum.set(95 + d.thr * 165 + s * 1.3 + d.wash * 26 + d.boostOn * 60, a * (0.035 + 0.05 * clamp(d.thr, 0, 1.2)), 900 + d.thr * 1500 + d.boostOn * 1200); this.air.set(0, a * clamp(s / 62, 0, 1) ** 1.6 * 0.2 + d.prox * 0.17, 420 + s * 24 + d.prox * 900); this.music.set(this.m.heat + (d.hull < d.maxHull * 0.3 ? 0.1 : 0)); }
    this.govern(real); if (on) this.over(live ? real : 0);
  }
  // the marks: every target when a scout has the picture, otherwise what the mission points at
  marks() { const L = this.m.marks(); if (this.mod.mark > 0) for (const e of this.combat.foes) if (e.alive && !L.some((q) => q.foe === e || q.p.distanceToSquared(e.p) < 9)) L.push({ p: e.p, text: '', col: COL.red }); return L; }
  over(real) {
    const run = this.run, g = run.ov, W = this.W, H = this.H, d = this.d, cx = W / 2, cy = H / 2, sm = H < 520 ? 0.82 : 1; for (const q of this.marks()) this.marker(q); this.drawPops(real); this.drawTip(real); if (d.dead > 0) return;
    // horizon
    const hp = d.pitch * H * 0.55; if (Math.abs(hp) < H * 0.4) { g.save(); g.translate(cx, cy); g.rotate(d.roll); g.globalAlpha = 0.45; g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); for (const s of [-1, 1]) { g.moveTo(s * 86 * sm, hp); g.lineTo(s * 146 * sm, hp); g.lineTo(s * 146 * sm, hp + 7); } g.stroke(); g.restore(); g.globalAlpha = 1; }
    // the sight, a line back to the middle when the mouse is steering, and brackets on what it has found
    const ax = (this.aimP.x * 0.5 + 0.5) * W, ay = (0.5 - this.aimP.y * 0.5) * H, hot = this.hitT > 0, col = hot ? COL.amber : this.tgt ? '#ff9c92' : '#fff'; this.stroke(col, 1.8, (q) => { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = hot ? 4 : 7, b = hot ? 13 : 17; q.moveTo(ax + x * a, ay + y * a); q.lineTo(ax + x * b, ay + y * b); } });
    if (this.useMouse) { g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 1.2; g.beginPath(); g.arc(cx, cy, 4.5, 0, TAU); g.moveTo(cx, cy); g.lineTo(lerp(cx, ax, 0.86), lerp(cy, ay, 0.86)); g.stroke(); }
    const e = this.tgt; if (e) this.bracket(this.proj(e.p), clamp(e.r / e.p.distanceTo(d.p) * H * 0.62, 12, 90) + 6, e.max > 1 ? e.hp / e.max : null);
    if (d.prox > 0.12) { g.globalAlpha = d.prox; this.text(`${d.near.toFixed(1)} m`, cx, cy + 86 * sm, { size: 15, align: 'center', col: '#ffcf85', mono: true }); g.globalAlpha = 1; } if (d.hull < d.maxHull * 0.3 && this.time % 0.8 < 0.5) this.text('HULL LOW', cx, H * 0.73, { size: 17, weight: 700, align: 'center', col: COL.red });
  }
  readouts() {
    const run = this.run, d = this.d, m = this.m, t = run.touch, L = [{ k: 'h', l: 'Hull', bar: 1 }, { k: 'e', l: 'Battery', bar: 1 }, { k: 'f', l: 'Flow', bar: 1, mark: 60 }, { k: 's', l: 'km/h' }]; if (!t) L.push({ k: 'a', l: 'Altitude' }); if (!m.free) L.push({ k: 'x', l: 'Spares' });
    run.gauges('fp' + (t ? 1 : 0) + (m.free ? 1 : 0), L); const h = 100 * d.hull / d.maxHull, b = 100 * d.e / d.maxE, f = d.flow; run.g('h', `${Math.ceil(h)}%`, h < 30 ? COL.red : h < 60 ? COL.amber : '', h); run.g('e', `${Math.round(b)}%`, d.dry ? COL.red : '', b); run.g('f', f >= 60 ? `${Math.round(f)} ${t ? '' : 'E'}` : String(Math.round(f)), f >= 60 ? COL.amber : '', f);
    run.g('s', String(Math.round((d.speed || 0) * 3.6))); run.g('a', `${Math.max(0, Math.round(d.p.y - this.w.floor(d.p.x, d.p.z)))} m`); run.g('x', String(Math.max(0, m.spare)), m.spare > 0 ? '' : COL.red);
  }
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

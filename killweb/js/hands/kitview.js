// Kill Web: what the first-person and sea missions share. The picture, sound, controls, the marks drawn over the picture,
// and the simulation wrapper that reports goals to the mission runner.
import { App } from '../app.js';
import { THREE, V3, TAU, D2R, clamp, damp, lerp, Input, Sound, Music, Particles, Post, AIR } from '../kit.js';

const $ = (id) => document.getElementById(id);
export const COL = { fg: '#e8edf1', dim: '#a7b1ba', amber: '#ffb547', red: '#ff6b5e', blue: '#6cc6ff', green: '#8edb8e', teal: '#7ff3e4', ink: 'rgba(8,11,14,0.78)' };
const DISPLAY = '"Barlow Semi Condensed", sans-serif', MONO = '"IBM Plex Mono", monospace';
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), _u = V3();
export const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// one set of controls and one sound engine for the whole session
let INPUT = null, SOUND = null, MUSIC = null;
export const kitInput = () => INPUT || (INPUT = new Input($('run'), 'button, .panel, .brief, .topbar'));
const kitSound = () => { if (!SOUND) { SOUND = new Sound(); MUSIC = new Music(SOUND); } App.audio.start(); SOUND.attach(App.audio); return SOUND; };

// the simulation as the runner and the support systems see it
class KitSim {
  constructor(view, { pace, mk }) {
    const d = view.run.def, row = (label, i, bonus) => ({ id: (bonus ? 'b' : 'g') + i, label, state: 'open', prog: '', bonus });
    this.view = view; this.pace = pace; this.mk = mk; this.t = 0; this.events = []; this.outcome = null; this.mod = {}; this.stats = { kills: 0, lost: 0 };
    this.objectives = d.goals.map((l, i) => row(l, i, false)).concat(d.bonus(pace).map((l, i) => row(l, i, true)));
  }
  get m() { return this.view.m; }
  get score() { return this.view.m ? this.view.m.score : 0; }
  set score(v) { if (this.view.m) this.view.m.score = v; }
  ev(kind, text, cat) { this.events.push({ t: this.t, kind, text, cat }); }
  step(h, inp) {
    for (const k in this.mod) if (this.mod[k] > 0) this.mod[k] -= h; this.view.step(h, inp); const m = this.view.m; this.t = m.t; this.stats.kills = m.kills || 0; this.stats.lost = m.lost;
    if ((this.n = (this.n || 0) + 1) % 6 === 0 || this.outcome) this.sync();
  }
  // the mission answers [done, progress, failed] for each goal, in the order the briefing lists them
  sync() {
    const L = this.view.m.objs(), o = this.outcome;
    this.objectives.forEach((q, i) => { const [done, prog, failed] = L[i] || []; q.prog = prog == null ? '' : String(prog); q.state = q.bonus ? (failed ? 'failed' : o ? (o.win && done ? 'done' : 'failed') : 'open') : done ? 'done' : o ? 'failed' : 'open'; });
  }
}

export class KitView {
  constructor(run) {
    const view = this; this.run = run; this.io = kitInput(); this.snd = kitSound(); this.music = MUSIC; this.Sim = class extends KitSim { constructor(o) { super(view, o); } };
    this.level = run.pace; this.low = run.low; this.calm = reduced(); this.time = 0; this.slow = 0; this.hitT = 0; this.pops = []; this.fade = 1; this.scale = this.low ? 0.8 : 1; this.fps = 60; this.expo = 1; this.stale = false; this.tips = []; this.tipT = 0;
    // the runner's sound cues: engines and music live here
    this.sfx = { start() {}, engine: () => { view.engine(false); view.music.set(0.2); }, pause: (on) => view.pause(on), stop() {} };
  }
  get touch() { return this.io.touch; }
  get sim() { return this.run.sim; }
  get mod() { return this.run.sim.mod; }
  get W() { return this.run.w; }
  get H() { return this.run.h; }
  get set() { return App.settings; }
  // ---------------------------------------------------------------- picture
  async load(progress) { progress(0.1); await nap(30); if (this.gone) return; this.gl(); progress(0.35); await nap(30); if (this.gone) return; this.build(); progress(1); await nap(10); }
  gl() {
    const run = this.run, small = Math.min(innerWidth, innerHeight) < 520, r = (this.r = new THREE.WebGLRenderer({ canvas: run.canvas, antialias: false, powerPreference: 'high-performance' }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; this.maxD = small ? 1.6 : this.low ? 1 : 1.5;
    this.post = new Post(r, { low: this.low && !small }); if (this.low) this.post.u.uBloom.value = 0.6; this.resize();
  }
  resize() { if (!this.post) return; const w = this.W, h = this.H, d = Math.min(this.maxD, devicePixelRatio || 1) * this.scale; this.r.setPixelRatio(1); this.r.setSize(Math.round(w * d), Math.round(h * d), false); this.post.size(w, h, d); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  // the scene, then whatever the mission puts in it. Called again if the pace changes during the briefing
  build() {
    this.clear(); this.stale = false; this.level = this.run.pace; const s = (this.scene = new THREE.Scene()), n = this.parts; this.P = { smoke: new Particles(this.low ? n[0] : n[1]), glow: new Particles(this.low ? n[2] : n[3], { add: true, soft: false }) }; s.add(this.P.smoke.mesh, this.P.glow.mesh); this.pops = []; this.slow = 0; this.fade = 1; this.time = 0; this.open(s);
    const u = this.post.u, p = this.w.post || {}; u.uSat.value = p.sat || 1; u.uTint.value.setRGB(...(p.tint || [1, 1, 1])); u.uLift.value.setRGB(...(p.lift || [0, 0, 0])); u.uRain.value = 0; this.expo = p.exp || 1; this.r.compile(s, this.cam);
  }
  clear() { if (this.w) this.w.dispose(); if (this.P) for (const k in this.P) this.P[k].mesh.geometry.dispose(); this.scene = this.w = this.m = null; }
  reset() { this.stale = this.level !== this.run.pace; if (this.m) { this.sim.sync(); } this.run.step(0); }
  dispose() {
    this.gone = true; this.io.listen(false); const el = $('sKit'); if (el) { el.innerHTML = ''; el.hidden = true; } this.snd.stopLoops(); this.music.stop(); this.snd.hush(false); this.clear(); if (this.post && this.post.dispose) this.post.dispose();
    if (this.r) { this.r.dispose(); try { this.r.forceContextLoss(); } catch (e) { /* already gone */ } this.r = null; }
  }
  // drop the resolution when the frame rate sags, and give a little back when there is room
  govern(real) {
    this.fps += (1 / Math.max(real, 0.001) - this.fps) * 0.04; if (!this.run.started || this.run.paused || this.set.quality !== 'auto' || this.frozen) return; this.gt = (this.gt || 0) + real; if (this.gt < 2.5) return; this.gt = 0;
    if (this.fps < 41 && this.scale > 0.5) { this.scale = Math.max(0.5, this.scale - 0.12); this.resize(); if (this.scale < 0.65) this.post.u.uBloom.value = 0; } else if (this.fps > 57 && this.scale < (this.low ? 0.9 : 1) && !this.raised) { this.scale = Math.min(1, this.scale + 0.06); this.raised = true; this.resize(); }
  }
  // ---------------------------------------------------------------- the mission's life
  rate() { return this.slow > 0 ? 0.32 : 1; }
  begin() { this.io.listen(true); this.snd.hush(false); if (this.set.music) this.music.play(this.styles[this.w.style] || Object.values(this.styles)[0]); this.pads(); this.engine(true); this.fade = 0.65; this.run.setKeys(this.run.touch ? [] : this.controls()); this.start(); this.m.intro(); }
  // pausing from the runner's menu
  pause(on) { if (on) { this.io.listen(false); this.snd.hush(true); this.music.set(0.1); } else { this.snd.hush(false); this.io.listen(true); this.pads(); if (this.set.music && !this.music.on) this.music.play(this.styles[this.w.style] || Object.values(this.styles)[0]); else if (!this.set.music) this.music.stop(); } }
  finish(o) { const s = this.sim; if (s.outcome) return; s.outcome = { win: o.win, reason: o.why, note: o.why, t: o.t }; s.sync(); this.slow = 0.6; this.d.safe = true; if (o.win) this.snd.good(); else this.snd.bad(); }
  // the player's controls, or the autopilot's while the command node (or a test) has them
  input() { const I = this.io, a = this.bot || this.mod.auto > 0, inp = a ? this.pilot() : this.read(); if (I.tap('menu')) this.run.pauseMenu(); if (I.tap('quick')) this.run.quick(); return inp; }
  event() {} quiet() { return false; } stepped() { this.io.end(); }
  // ---------------------------------------------------------------- words on screen
  banner(a, b = '', kind = '', secs = 3) { if (kind === 'gap') { this.tips = [a, 0]; return; } this.run.banner(a.toUpperCase(), b, kind, secs); if (kind) this.sim.ev('say', a, kind === 'bad' ? 'warn' : kind); }
  pop(p, text) { this.pops.push({ p: p.clone(), text, t: 0 }); if (this.pops.length > 14) this.pops.shift(); }
  // the mission's own meters, in the corner: power yards, the ferry, air, the water tank
  hud() {
    const m = this.m, run = this.run; if (!m) return; run.side(m.bars.length ? `<div class="panel kbars">${m.bars.map((b) => { const v = clamp(b.v, 0, 1), c = b.v <= 0 && !b.up ? COL.red : b.col || (b.v < 0.35 && !b.up ? COL.red : COL.green); return `<div class="kr"><span${b.v <= 0 && !b.up ? ` style="color:${COL.red}"` : ''}>${b.label}</span><div class="bar"><i style="width:${(v * 100).toFixed(0)}%;background:${c}"></i></div></div>`; }).join('')}</div>` : '');
    const c = m.clock || ''; run.mid(c ? 'clk' + c + (m.clockHot ? 1 : 0) : 'none', c ? `<div class="cue ${m.clockHot ? 'hot' : ''}">${c}</div>` : ''); run.step(m.stepNo ? m.stepNo() : 0); this.readouts();
  }
  // ---------------------------------------------------------------- drawing over the picture
  text(s, x, y, { size = 13, col = COL.fg, align = 'left', weight = 600, mono = false } = {}) { const g = this.run.ov; g.font = `${weight} ${size}px ${mono ? MONO : DISPLAY}`; g.textAlign = align; g.textBaseline = 'alphabetic'; g.lineWidth = size > 20 ? 4.5 : 3; g.lineJoin = 'round'; g.strokeStyle = COL.ink; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  meter(x, y, w, h, v, col) { const g = this.run.ov; g.fillStyle = COL.ink; g.fillRect(x - 1.5, y - 1.5, w + 3, h + 3); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x, y, w, h); g.fillStyle = col; g.fillRect(x, y, w * clamp(v, 0, 1), h); }
  // two passes, dark then colored, so lines read on snow and on night
  stroke(col, w, f) { const g = this.run.ov; for (const [c, k] of [[COL.ink, w + 2.6], [col, w]]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); f(g); g.stroke(); } }
  proj(p) { _u.set(p.x, p.y, p.z).applyMatrix4(this.cam.matrixWorldInverse); const f = _u.z < -0.1; _u.applyMatrix4(this.cam.projectionMatrix); const [x, y] = f ? this.bend(_u.x, _u.y) : [-_u.x * 9, -_u.y * 9]; return { x: (x * 0.5 + 0.5) * this.W, y: (0.5 - y * 0.5) * this.H, f, on: f && Math.abs(x) < 0.97 && Math.abs(y) < 0.94 }; }
  bend(x, y) { return [x, y]; }
  pt(p) { return this.proj(p); }
  org() { return { x: this.W / 2, y: this.H / 2, R: Math.min(this.W * 0.25, this.H * 0.5) }; }
  // brackets round whatever the sight has found
  bracket(p, r, hp, name) {
    const c = COL.red, k = 0.45; this.stroke(c, 2, (g) => { for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.moveTo(p.x + x * r, p.y + y * r * k); g.lineTo(p.x + x * r, p.y + y * r); g.lineTo(p.x + x * r * k, p.y + y * r); } });
    if (hp != null) this.meter(p.x - r, p.y + r + 6, r * 2, 3.5, hp, c); if (name) this.text(name, p.x, p.y - r - 7, { size: 12, align: 'center' });
  }
  // a diamond over something in view, or an arrow at the edge toward something that is not. The runner draws the labels
  marker(q) {
    const g = this.run.ov, p = this.proj(q.p), d = q.p.distanceTo(this.d.p), col = q.col || COL.fg;
    if (p.on) {
      if (q.ring) { const r = q.ring / q.p.distanceTo(this.cam.position) * this.H * 0.9; this.stroke(col, 2.4, (c) => c.ellipse(p.x, p.y, r, r * 0.32, 0, 0, TAU)); return; }
      if (q.quiet && d > (q.far || 90)) return; if (this.tgt && this.tgt.p && q.p.distanceTo(this.tgt.p) < 4) return; const s = q.gate ? 8 : 6; g.beginPath(); g.moveTo(p.x, p.y - s); g.lineTo(p.x + s, p.y); g.lineTo(p.x, p.y + s); g.lineTo(p.x - s, p.y); g.closePath(); g.lineWidth = 3; g.strokeStyle = COL.ink; g.stroke(); g.fillStyle = col; g.fill();
      if (q.meter > 0.02) { g.lineWidth = 5; g.strokeStyle = COL.ink; g.beginPath(); g.arc(p.x, p.y - 22, 8, 0, TAU); g.stroke(); g.lineWidth = 2.6; g.strokeStyle = q.meter > 0.7 ? COL.red : COL.amber; g.beginPath(); g.arc(p.x, p.y - 22, 8, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, q.meter)); g.stroke(); }
      if (d > (q.gate ? 16 : 12) && (q.text || !q.soft)) this.text(`${q.text ? q.text + '  ' : ''}${Math.round(d)} m`, p.x + s + 6, p.y + 4.5, { size: 12.5, col }); if (q.note) this.text(q.note, p.x + s + 6, p.y + 20, { size: 12.5, col: COL.amber }); return;
    }
    if (q.quiet || q.soft || q.ring) return; this.run.edge(p, col, `${Math.round(d)} m`);
  }
  drawPops(real) { const g = this.run.ov; for (const p of this.pops) { p.t += real; if (p.t > 1) continue; const q = this.proj(p.p); if (!q.f) continue; g.globalAlpha = 1 - p.t; this.text(p.text, q.x, q.y - 12 - p.t * 30, { size: 15, align: 'center', col: '#ffcf85', mono: true }); g.globalAlpha = 1; } this.pops = this.pops.filter((p) => p.t < 1); }
  // short notes under the sight: gaps flown, places gained
  drawTip(real) { const t = this.tips; if (!t.length) return; t[1] += real; if (t[1] > 1.1) { this.tips = []; return; } this.run.ov.globalAlpha = Math.min(1, t[1] * 9, (1.1 - t[1]) * 4); this.text(t[0].toUpperCase(), this.W / 2, this.H * 0.66, { size: 22, weight: 700, align: 'center', col: '#ffcf85' }); this.run.ov.globalAlpha = 1; }
}
export { THREE, V3, TAU, D2R, AIR, clamp, damp, lerp };

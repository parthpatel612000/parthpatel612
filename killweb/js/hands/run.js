// Kill Web: a mission you fly or sail yourself, in progress. Loop, keys, touch, HUD, briefing, pause and debrief, the same for first person, sea and space.
import { App, Rules, esc, fmtN, LOGO } from '../app.js';
import { DOMAINS, MISSION, PACE, HandsRules, clamp, fmtT } from './data.js';
import { SpaceAudio } from '../space/audio.js';
import { SupportUI } from './support-ui.js';

const $ = (id) => document.getElementById(id);
const CHECK = '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="#8edb8e" stroke-width="1.8"><path d="M2 6.5 L5 9 L10 3"/></svg>';
const RING = (c) => `<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.6" fill="none" stroke="${c}" stroke-width="1.6"/></svg>`;
const CROSS = '<svg width="13" height="13" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="#ff8a7e" stroke-width="1.8"><path d="M2.5 2.5 L9.5 9.5 M9.5 2.5 L2.5 9.5"/></svg>';
const STEP = 1 / 60;
// each mission brings a view: its simulation, its picture and its controls
const VIEWS = { fp: () => import('../fp/view.js'), sea: () => import('../sea/view.js'), s1: () => import('../space/view1.js'), s2: () => import('../space/view2.js'), s3: () => import('../space/view3.js'), s4: () => import('../space/view4.js') };
// what the systems do when they are called in, for each kind of mission
const EFFECTS = { fp: () => import('../fp/effects.js'), sea: () => import('../sea/effects.js'), space: () => import('../space/effects.js') };
const nap = (ms) => new Promise((r) => setTimeout(r, ms));

export class Run {
  constructor() {
    this.app = App; this.keys = new Set(); this.stick = { x: 0, y: 0, id: null }; this.held = {}; this.taps = {}; this.space = new SpaceAudio(App.audio); this.sfx = this.space;
    window.addEventListener('keydown', (e) => this.onKey(e, true)); window.addEventListener('keyup', (e) => this.onKey(e, false)); window.addEventListener('blur', () => { this.keys.clear(); this.held = {}; });
    window.addEventListener('resize', () => this.resize()); document.addEventListener('visibilitychange', () => { if (document.hidden && this.running && this.started && !this.paused && !this.sim.outcome) this.pauseMenu(); });
    $('sHud').addEventListener('click', (e) => { const b = e.target.closest('[data-sc]'); if (b && !b.disabled) this.cmd(b.dataset.sc, b.dataset); });
  }
  get p() { return App.profile; }
  // ---------------------------------------------------------------- lifecycle
  async start(id, pace) {
    this.stop(); const def = this.def = MISSION[id]; this.pace = pace || HandsRules.rec(this.p, def.dom).pace; this.token = (this.token || 0) + 1; const tk = this.token;
    this.kit = def.dom !== 'space'; App.show('run'); if (this.kit) { App.audio.music(false); App.musicOn = null; } else if (App.settings.music) { App.audio.music(true, 'mission'); App.musicOn = 'mission'; } App.audio.ambient(false);
    this.coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); this.touch = this.coarse;
    const q = App.settings.quality; this.low = q === 'low' || (q === 'auto' && (Math.min(window.innerWidth, window.innerHeight) < 500 || (navigator.hardwareConcurrency || 8) <= 4)); const phone = q !== 'low' && Math.min(window.innerWidth, window.innerHeight) < 500; this.maxDpr = phone ? 2 : this.low ? 1 : 1.75; this.aa = !this.low || phone; this.calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 0 : 1;
    const old = $('sgl'), cv = document.createElement('canvas'); cv.className = 'gl'; cv.id = 'sgl'; old.replaceWith(cv); this.canvas = cv; this.ov = $('sov').getContext('2d');
    this.mk = HandsRules.mk(this.p, HandsRules.craft(this.p, def)); this.fpv = false; this.started = this.starting = false; this.paused = true; this.ended = null; this.acc = 0; this.evI = 0; this.log = []; this.stats = {}; this.keys.clear(); this.held = {}; this.taps = {};
    this.buildHud(); this.brief(); this.resize();
    try { const [m, fx] = await Promise.all([VIEWS[this.kit ? def.dom : id](), EFFECTS[def.dom]()]); if (tk !== this.token) return; this.effects = fx; this.view = new m.View(this); this.sfx = this.view.sfx || this.space; this.newSim(); this.briefGoals(); await this.view.load((f) => { const b = $('sLoadBar'); if (b) b.style.width = Math.round(5 + f * 95) + '%'; }); if (tk !== this.token) { this.view.dispose(); return; } }
    catch (e) { console.error(e); const b = $('sGo'); if (b) { b.textContent = 'Could not load. Back'; b.disabled = false; b.onclick = () => this.exit(); } return; }
    this.resize(); this.view.reset(); this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame((t) => this.frame(t));
    const go = $('sGo'); if (go) { go.disabled = false; go.textContent = 'BEGIN'; go.focus({ preventScroll: true }); } const w = $('sLoad'); if (w) w.hidden = true;
  }
  newSim() { const S = this.view.Sim; this.sim = new S({ pace: this.pace, mk: this.mk, seed: (Math.random() * 1e9) >>> 0 }); this.evI = 0; SupportUI.make(this); }
  // a place built for one pace level is built again if the player changed it during the briefing
  async begin() {
    if (!this.running || this.started || this.starting) return; if (this.view.stale) { this.starting = true; const g = $('sGo'), tk = this.token; if (g) { g.disabled = true; g.textContent = 'LOADING'; } await nap(40); if (tk !== this.token || !this.view) return; this.view.build(); this.starting = false; }
    const b = $('sBrief'); if (b) b.remove(); $('sHud').classList.remove('pre'); this.started = true; this.paused = false; App.audio.confirm(); this.sfx.start(this.def.id); this.view.begin(); this.renderTop();
  }
  stop() { this.running = false; cancelAnimationFrame(this.raf); this.sfx.stop(); if (this.view) { try { this.view.dispose(); } catch (e) { console.warn(e); } this.view = null; } }
  exit() { this.stop(); App.go(DOMAINS[this.def.dom].tab); }
  resize() { const r = $('run').getBoundingClientRect(), W = this.w = Math.round(r.width || innerWidth), H = this.h = Math.round(r.height || innerHeight), d = Math.min(2, window.devicePixelRatio || 1), o = $('sov'); if (!o) return; o.width = W * d; o.height = H * d; this.dpr = d; if (this.view && this.view.resize) this.view.resize(W, H); }
  // ---------------------------------------------------------------- loop
  frame(now) {
    if (!this.running) return; this.raf = requestAnimationFrame((t) => this.frame(t)); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.tick(dt);
  }
  tick(dt) {
    const sim = this.sim, V = this.view, live = this.started && !this.paused;
    const rate = (this.tray ? 0.08 : 1) * (V.rate ? V.rate() : 1); if (live) { this.acc += dt * rate; let n = 0; while (this.acc >= STEP && n < 6) { const inp = V.input(this.read()); this.inp = inp; sim.step(STEP, inp); this.support.step(STEP); if (V.stepped) V.stepped(STEP, inp); this.taps = {}; this.acc -= STEP; n++; } if (n >= 6) this.acc = 0; this.pump(); }
    const g = this.ov; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.w, this.h); V.frame(live ? dt * rate : 0, dt); if (live) SupportUI.draw(this, dt);
    if (this.started) { this.hudT = (this.hudT || 0) - dt; if (this.hudT <= 0) { this.hudT = 0.1; this.renderHud(); SupportUI.tick(this); } }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('sBanner').hidden = true; } if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('sToast').hidden = true; } if (this.coachT > 0 && live) { this.coachT -= dt; if (this.coachT <= 0) $('sCoach').hidden = true; }
    if (sim.outcome && this.started) { if (this.tray) { this.tray = false; $('sTray').hidden = true; } if (this.ended == null) { this.ended = 0; const o = sim.outcome; this.banner(o.win ? 'MISSION COMPLETE' : 'MISSION FAILED', o.win ? o.note || '' : o.reason[0].toUpperCase() + o.reason.slice(1), o.win ? 'good' : 'bad', 9); this.sfx.engine(0); } this.ended += dt; if (this.ended > (sim.outcome.win ? 2.6 : 3.4)) this.finish(); }
  }
  pump() { const ev = this.sim.events; while (this.evI < ev.length) { const e = ev[this.evI++]; if (e.text && ['good', 'bad', 'warn'].includes(e.cat) && !this.view.quiet(e)) this.log.push(e); this.view.event(e); } }
  // ---------------------------------------------------------------- input
  onKey(e, down) {
    if (App.screen !== 'run' || !$('modal').hidden) return; const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.metaKey || e.ctrlKey || e.altKey) return;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    if (!down) { this.keys.delete(k); return; } if (e.repeat) return;
    if (!this.started) { if (k === 'Enter' || k === ' ') { e.preventDefault(); this.begin(); } else if (k === 'Escape') this.exit(); return; }
    if (k === 'Tab') e.preventDefault(); if (!this.paused && SupportUI.key(this, k)) return;
    if (k === 'Escape' || k === 'p') { this.pauseMenu(); return; } if (k === 'v') { this.lens(); return; } if (this.kit) return; this.keys.add(k); this.taps[k] = true; if (this.view.key) this.view.key(k);
  }
  read() { const K = this.keys, h = (a) => a.some((k) => K.has(k)) || a.some((k) => this.held[k]), t = (a) => a.some((k) => this.taps[k]); const x = (h(['ArrowRight', 'd', 'right']) ? 1 : 0) - (h(['ArrowLeft', 'a', 'left']) ? 1 : 0) + this.stick.x, y = (h(['ArrowUp', 'w', 'up']) ? 1 : 0) - (h(['ArrowDown', 's', 'down']) ? 1 : 0) + this.stick.y; return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), h, t }; }
  // touch controls: a stick or two arrows on the left, action buttons on the right. b: [id, label, big]
  setPad(kind, btns = []) {
    const sig = kind + JSON.stringify(btns); if (this.padSig === sig) return; this.padSig = sig; this.held = {}; this.stick.x = this.stick.y = 0; this.stick.id = null; const el = $('sPad'); el.hidden = !this.touch; const A = (d) => `<svg width="26" height="26" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
    el.innerHTML = (kind === 'stick' ? '<div class="st" id="sStick"><i></i></div>' : kind === 'lr' ? `<div class="lr"><button type="button" class="pb" data-h="left" aria-label="Steer left">${A('M16 6 L9 13 L16 20')}</button><button type="button" class="pb" data-h="right" aria-label="Steer right">${A('M10 6 L17 13 L10 20')}</button></div>` : '<span></span>') + `<div class="ab ${btns.length === 4 ? 'four' : ''}">${btns.map(([id, lab, big, cls]) => `<button type="button" class="pb ${big ? 'big' : ''} ${cls || ''}" data-h="${id}">${lab}</button>`).join('')}</div>`;
    el.querySelectorAll('[data-h]').forEach((b) => { const id = b.dataset.h, on = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } this.held[id] = true; this.taps[id] = true; b.classList.add('on'); if (this.view && this.view.key) this.view.key(id); }, off = (e) => { e.preventDefault(); this.held[id] = false; b.classList.remove('on'); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off); b.addEventListener('contextmenu', (e) => e.preventDefault()); });
    const s = $('sStick'); if (s) { const kn = s.querySelector('i'), mv = (e) => { const r = s.getBoundingClientRect(), R = r.width / 2; let dx = (e.clientX - r.left - R) / (R * 0.72), dy = (e.clientY - r.top - R) / (R * 0.72); const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } const dz = Math.hypot(dx, dy) < 0.14 ? 0 : 1; this.stick.x = dx * dz; this.stick.y = -dy * dz; kn.style.transform = `translate(${dx * R * 0.5}px, ${dy * R * 0.5}px)`; }, end = (e) => { if (e.pointerId !== this.stick.id) return; this.stick.id = null; this.stick.x = this.stick.y = 0; kn.style.transform = ''; }; s.addEventListener('pointerdown', (e) => { e.preventDefault(); this.stick.id = e.pointerId; try { s.setPointerCapture(e.pointerId); } catch (er) { /* fine */ } mv(e); }); s.addEventListener('pointermove', (e) => { if (e.pointerId === this.stick.id) mv(e); }); s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end); }
  }
  // first person: from the bridge, the nose or the cockpit, wherever the mission has one
  lens(on = !this.fpv) { const V = this.view, ok = V && V.canFirst && V.canFirst(); if (!ok) { if (this.started && V && V.firstNote) this.toast(V.firstNote); return; } this.fpv = !!on; App.audio.ui(); this.syncLens(); if (V.lens) V.lens(this.fpv); this.toast(this.fpv ? V.firstName ? V.firstName() : 'First person' : 'Outside view', '', 1.3); }
  syncLens() { const b = $('sFpv'), V = this.view; if (!b) return; const ok = !!(V && V.canFirst && V.canFirst()); if (b.hidden === ok) b.hidden = !ok; const p = String(!!(ok && this.fpv)); if (b.getAttribute('aria-pressed') !== p) b.setAttribute('aria-pressed', p); }
  get first() { const V = this.view; return !!(this.fpv && this.started && V && V.canFirst && V.canFirst()); }
  // call in whatever the display is suggesting
  quick() { SupportUI.key(this, 'x'); }
  setKeys(list) { const el = $('sKeys'); el.hidden = this.touch || !list.length; const h = this.keyHtml(list); if (el._h !== h) { el._h = h; el.innerHTML = h; } }
  // ---------------------------------------------------------------- HUD
  buildHud() {
    const d = this.def, fs = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); const hud = $('sHud'); hud.className = `hud sp-hud pre ${d.dom}`; this.padSig = null;
    hud.innerHTML = `<div class="kpad" id="sKit" hidden></div><div class="topbar"><div class="brand">${LOGO}<div class="bt"><span class="t1">${d.code} · ${esc(d.name.toUpperCase())}</span><span class="t2">${esc(d.place)}</span></div><span class="bm">${d.code}</span></div>
      <div class="sp-steps" id="sSteps">${d.steps.map((s, i) => `<span data-i="${i}">${esc(s)}</span>`).join('')}</div>
      <div class="clock"><span class="t" id="sClock">T+00:00</span><button class="icon-btn" type="button" data-sc="pause" aria-label="Pause"><svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true" fill="currentColor"><path d="M1 1 H3.6 V11 H1 Z M6.4 1 H9 V11 H6.4 Z"/></svg></button></div>
      <div class="tright"><button class="icon-btn" type="button" data-sc="fpv" id="sFpv" aria-pressed="false" aria-label="First-person view" title="First person (V)" hidden><svg width="16" height="12" viewBox="0 0 16 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M1 6 C3.4 2.4 5.6 1 8 1 C10.4 1 12.6 2.4 15 6 C12.6 9.6 10.4 11 8 11 C5.6 11 3.4 9.6 1 6 Z"/><circle cx="8" cy="6" r="2.1"/></svg></button>${fs ? '<button class="icon-btn" type="button" data-sc="full" aria-label="Full screen" title="Full screen"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 5 V1 H5 M9 1 H13 V5 M13 9 V13 H9 M5 13 H1 V9"/></svg></button>' : ''}<button class="icon-btn" type="button" data-sc="menu" aria-label="Menu"><svg width="14" height="12" viewBox="0 0 14 12" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 2 H13 M1 6 H13 M1 10 H13"/></svg></button></div></div>
      ${SupportUI.html()}<section class="panel objp sp-obj" id="sObj" aria-label="Objectives"></section><div class="sp-side" id="sSide"></div>
      <div class="cstack sp-stack"><div class="banner" id="sBanner" hidden></div><div class="toast" id="sToast" hidden></div></div>
      <div class="sp-low"><div class="sp-mid" id="sMid"></div><div class="sp-g panel" id="sG" hidden></div><div class="sp-keys" id="sKeys" hidden></div></div>
      <section class="panel coach sp-coach" id="sCoach" hidden></section><div class="sp-pad" id="sPad" hidden></div>`;
    this.bannerT = this.toastT = this.coachT = 0; this.gSig = null; this.midSig = null; this.stepI = -1;
  }
  brief() {
    const d = this.def, D = DOMAINS[d.dom]; $('sHud').insertAdjacentHTML('beforeend', `<div class="brief sp-brief" id="sBrief"><div class="brief-in"><div class="bhead"><span class="lbl" style="color:var(--amber)">${esc(D.kind.toUpperCase())} MISSION ${d.n} OF ${D.missions.length}</span><h2>${esc(d.name.toUpperCase())}</h2><span class="bsum">${esc(d.sum)}</span></div>
      <div class="objs" id="sBObj"></div><div class="sp-how" id="sHow" hidden></div><div class="bfoot"><div class="pace" id="sPace"><span class="lbl">PACE</span><div class="seg" role="radiogroup" aria-label="Pace level">${PACE.map((q) => `<button type="button" class="pl l${q.lv}" data-sc="pace" data-v="${q.lv}" role="radio" title="${esc(q.name)}">${q.lv}</button>`).join('')}</div><span class="pn" id="sPaceN"></span></div><div class="go"><div class="bar" id="sLoad"><i id="sLoadBar" style="width:5%;background:var(--amber)"></i></div><button class="btn primary big" type="button" id="sGo" disabled>LOADING</button></div></div><button class="btn xs sp-back" type="button" data-sc="exit">Back to ${D.tab[0].toUpperCase() + D.tab.slice(1)}</button></div></div>`);
    $('sGo').onclick = () => this.begin(); this.renderPace(); this.briefGoals();
  }
  // the goals, and how to fly it, in the briefing
  briefGoals() {
    const el = $('sBObj'), L = this.sim && this.view ? this.sim.objectives : this.def.goals.map((label) => ({ label })); if (!el) return;
    el.innerHTML = L.map((o) => `<div class="obj">${RING(o.bonus ? '#8692a0' : '#6cc6ff')}<span>${esc(o.label)}</span>${o.bonus ? '<span class="tagb">BONUS</span>' : ''}</div>`).join('');
    const h = $('sHow'), k = this.view && this.view.controls ? this.view.controls() : null; h.hidden = !k; if (k) h.innerHTML = this.keyHtml(k);
  }
  keyHtml(list) { return list.map(([k, t]) => `<span>${k ? k.split(' ').map((q) => `<kbd>${esc(q)}</kbd>`).join('') : ''}${esc(t)}</span>`).join(''); }
  renderPace() { const q = PACE[this.pace - 1], won = HandsRules.best(this.p, this.def.id); document.querySelectorAll('#sPace [data-v]').forEach((b) => { b.setAttribute('aria-checked', String(+b.dataset.v === this.pace)); b.classList.toggle('won', +b.dataset.v <= won); }); $('sPaceN').innerHTML = `<b>${esc(q.name.toUpperCase())}</b>${q.reward > 1 ? ` <span>+${Math.round((q.reward - 1) * 100)}%</span>` : ''}`; }
  cmd(c, d) {
    if (this.started && !this.paused && SupportUI.cmd(this, c, d)) return;
    if (c === 'pause' || c === 'menu') { if (this.started) this.pauseMenu(); else App.audio.ui(); } else if (c === 'full') this.full(); else if (c === 'fpv') { if (this.started && !this.paused) this.lens(); } else if (c === 'exit') { App.audio.ui(); this.exit(); } else if (c === 'coach') { $('sCoach').hidden = true; this.coachT = 0; App.audio.ui(); }
    else if (c === 'pace') { this.pace = +d.v; HandsRules.rec(this.p, this.def.dom).pace = this.pace; App.save(); App.audio.ui(); this.renderPace(); if (!this.started && this.running) { this.newSim(); this.view.reset(); this.briefGoals(); } } else if (this.view && this.view.cmd) this.view.cmd(c, d);
  }
  full() { const d = document, el = d.documentElement; try { if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else { const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (r && r.catch) r.catch(() => {}); } } catch (e) { /* refused */ } App.audio.ui(); }
  step(i) { if (this.stepI === i) return; this.stepI = i; document.querySelectorAll('#sSteps span').forEach((s, k) => { s.className = k < i ? 'done' : k === i ? 'now' : ''; }); }
  renderTop() { const c = $('sClock'); if (c) c.textContent = 'T+' + fmtT(this.sim.t); }
  renderHud() {
    this.renderTop(); this.syncLens(); const h = '<div class="oh"><span class="lbl">OBJECTIVES</span><span class="pchip l' + this.pace + '">PACE ' + this.pace + '</span></div>' + this.sim.objectives.map((o) => `<div class="o ${o.bonus ? 'bo' : ''}">${o.state === 'done' ? CHECK : o.state === 'failed' ? CROSS : RING(o.bonus ? '#8692a0' : '#6cc6ff')}<span class="t" ${o.state === 'failed' ? 'style="color:var(--fg3)"' : ''}>${esc(o.label)}</span>${o.bonus ? '<span class="tagb">BONUS</span>' : `<span class="v">${esc(o.prog || '')}</span>`}</div>`).join(''); const el = $('sObj'); if (el._h !== h) { el._h = h; el.innerHTML = h; } if (this.view.hud) this.view.hud();
  }
  // gauges: [{k, l, bar, wide}] once per phase, then values through g()
  gauges(sig, list) { if (this.gSig === sig) return; this.gSig = sig; const el = $('sG'); el.hidden = !list.length; el.innerHTML = list.map((q) => `<div class="gg ${q.bar ? 'b' : ''}" data-g="${q.k}"><span class="k">${esc(q.l)}</span><span class="v"></span>${q.bar ? `<div class="bar">${q.mark != null ? `<b style="left:${q.mark}%"></b>` : ''}<i></i></div>` : ''}</div>`).join(''); this.G = {}; el.querySelectorAll('[data-g]').forEach((n) => { this.G[n.dataset.g] = { v: n.querySelector('.v'), i: n.querySelector('i') }; }); }
  g(k, text, col, pct) { const n = this.G && this.G[k]; if (!n) return; if (n.t !== text) { n.t = text; n.v.textContent = text; } if (n.c !== col) { n.c = col; n.v.style.color = col || ''; if (n.i) n.i.style.background = col || ''; } if (n.i && pct != null) { const w = clamp(pct, 0, 100).toFixed(1); if (n.w !== w) { n.w = w; n.i.style.width = w + '%'; } } }
  mid(sig, html) { if (this.midSig === sig) return $('sMid'); this.midSig = sig; $('sMid').style.visibility = ''; $('sMid').innerHTML = html; return $('sMid'); }
  side(html) { const s = $('sSide'); if (s._h !== html) { s._h = html; s.innerHTML = html; } }
  banner(t, sub, kind = '', secs = 4) { const b = $('sBanner'); if (!b) return; b.className = 'banner ' + kind; b.innerHTML = `<span class="bt">${esc(t)}</span>${sub ? `<span class="bs">${esc(sub)}</span>` : ''}`; b.hidden = false; this.bannerT = secs; }
  toast(t, kind, secs = 2.4) { const b = $('sToast'); if (!b) return; b.className = 'toast ' + (kind || ''); b.textContent = t; b.hidden = false; this.toastT = secs; }
  coach(html, secs = 9) { const c = $('sCoach'); c.innerHTML = `<p>${html}</p><button class="btn xs" type="button" data-sc="coach">OK</button>`; c.hidden = false; this.coachT = secs; }
  kb(k, t) { return this.touch ? `<b>${esc(t)}</b>` : `<kbd>${esc(k)}</kbd>`; }
  // ---------------------------------------------------------------- overlay helpers
  label(x, y, text, { col = '#e8edf1', bg = 'rgba(11,15,19,0.82)', line = null, align = 'left', size = 11.5, sub = null, mono = false } = {}) { const g = this.ov; g.font = `600 ${size}px ${mono ? '"IBM Plex Mono", monospace' : '"Barlow Semi Condensed", sans-serif'}`; const w = g.measureText(text).width; g.font = '500 10.5px "IBM Plex Mono", monospace'; const w2 = sub ? g.measureText(sub).width + 7 : 0, W = w + w2 + 12, H = size + 8; if (align === 'center') x -= W / 2; else if (align === 'right') x -= W; x = clamp(x, 4, this.w - W - 4); y = clamp(y, 52, this.h - H - 4); g.fillStyle = bg; g.beginPath(); if (g.roundRect) g.roundRect(x, y, W, H, 2); else g.rect(x, y, W, H); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 1; g.stroke(); } g.textBaseline = 'middle'; g.fillStyle = col; g.font = `600 ${size}px ${mono ? '"IBM Plex Mono", monospace' : '"Barlow Semi Condensed", sans-serif'}`; g.fillText(text, x + 6, y + H / 2 + 0.5); if (sub) { g.fillStyle = 'rgba(200,210,218,0.85)'; g.font = '500 10.5px "IBM Plex Mono", monospace'; g.fillText(sub, x + 6 + w + 7, y + H / 2 + 0.5); } return W; }
  // an arrow at the screen edge toward something out of view
  edge(p, col, text) { const cx = this.w / 2, cy = this.h / 2, dx = p.x - cx, dy = p.y - cy, a = Math.atan2(dy, dx), mx = this.w / 2 - 46, my = this.h / 2 - 78, k = Math.min(mx / Math.abs(Math.cos(a) || 1e-6), my / Math.abs(Math.sin(a) || 1e-6)), y = cy + Math.sin(a) * k + 14, g = this.ov; let x = cx + Math.cos(a) * k; if (this.touch && y > this.h - 150) x = clamp(x, 180, this.w - 240); g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(13, 0); g.lineTo(-7, -9); g.lineTo(-3, 0); g.lineTo(-7, 9); g.closePath(); g.fill(); g.restore(); if (text) { const c = Math.cos(a), s = Math.sin(a), side = Math.abs(c) > 0.55; this.label(side ? x - Math.sign(c) * 13 : x, side ? y - 9 : y - Math.sign(s) * 24 - 9, text, { align: !side ? 'center' : c > 0 ? 'right' : 'left', col }); } }
  // ---------------------------------------------------------------- pause and end
  pauseMenu() {
    if (this.paused || !this.started || this.ended != null) return; this.paused = true; this.sfx.pause(true); const k = this.view.controls ? this.view.controls() : null, back = () => { this.paused = false; this.sfx.pause(false); this.last = performance.now(); this.keys.clear(); }; App.onModalClose = back;
    App.modal(`<h3>Paused</h3><p class="dim">${this.def.code} · ${esc(this.def.name)} · T+${fmtT(this.sim.t)}</p>${k ? `<div class="sp-how">${this.keyHtml(k)}</div>` : ''}<div style="display:flex;flex-direction:column;gap:8px"><button class="btn primary big" type="button" data-close>Resume</button><button class="btn big" type="button" id="spSet">Settings</button><button class="btn big" type="button" id="spRe">Restart mission</button><button class="btn big danger" type="button" id="spQuit">Leave mission</button></div>`, (dl, close) => {
      dl.querySelector('#spSet').onclick = () => { App.onModalClose = null; close(); App.settingsDlg(true); App.onModalClose = back; };
      dl.querySelector('#spRe').onclick = () => { App.onModalClose = null; close(); App.audio.confirm(); this.start(this.def.id, this.pace).then(() => this.begin()); };
      dl.querySelector('#spQuit').onclick = () => { App.onModalClose = null; close(); App.audio.ui(); this.exit(); };
    });
  }
  finish() {
    if (!this.running) return; const rep = HandsRules.finish(this.p, this.def, this.sim, this.pace); App.save(); const facts = this.view.facts ? this.view.facts() : []; const sim = this.sim, log = this.log; let shot = null; try { shot = this.canvasShot(); } catch (e) { /* no picture */ } this.stop(); this.debrief(rep, sim, facts, log, shot);
  }
  canvasShot() { if (this.view.frame) this.view.frame(0, 0); const c = document.createElement('canvas'), k = Math.min(1, 1100 / this.canvas.width); c.width = Math.max(1, this.canvas.width * k); c.height = Math.max(1, this.canvas.height * k); c.getContext('2d').drawImage(this.canvas, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.82); }
  debrief(rep, sim, facts, log, shot) {
    const p = this.p, d = this.def, need = Rules.xpToNext(p.level); App.show('debrief'); $('dbBack').style.backgroundImage = shot ? `url(${shot})` : 'none';
    $('dbT1').textContent = `DEBRIEF · ${d.code} ${d.name.toUpperCase()}`; $('dbT2').textContent = `${d.place} · mission time T+${fmtT(sim.t)}`; $('dbNav').innerHTML = '';
    const D = DOMAINS[d.dom], next = rep.win ? HandsRules.nextUp(p, d.dom) : null, up = rep.win && rep.pace < PACE.length;
    $('dbGrid').innerHTML = `<div class="db-hero"><span class="res" style="color:${rep.win ? 'var(--n)' : 'var(--h)'}">${rep.win ? 'MISSION COMPLETE' : 'MISSION FAILED'}${rep.all ? ` · ALL ${D.kind.toUpperCase()} MISSIONS COMPLETE` : ''}${rep.replay && !rep.newLevel ? ' · REPLAY' : ''} · PACE ${rep.pace} ${esc(rep.paceName.toUpperCase())}${rep.newLevel && rep.best0 ? ' · NEW LEVEL' : ''}</span><h2>${esc(rep.win ? d.win || rep.note + '.' : rep.reason[0].toUpperCase() + rep.reason.slice(1) + '.')}</h2></div>
      <section class="panel card" style="grid-column:span 4"><span class="lbl">OBJECTIVES · ${sim.objectives.filter((o) => o.state === 'done').length} OF ${sim.objectives.length}</span><div class="objs">${sim.objectives.map((o) => `<div class="obj">${o.state === 'done' ? CHECK : CROSS}<span style="flex:1;${o.state === 'done' ? '' : 'color:#c3ccd3'}">${esc(o.label)}</span>${o.bonus ? '<span class="tagb">BONUS</span>' : ''}</div>`).join('')}</div></section>
      <section class="panel card" style="grid-column:span 4"><span class="lbl">REWARDS</span><div class="statgrid" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div class="reward"><span class="v">+${fmtN(rep.xp)}</span><span class="k lbl" style="font-size:9.5px">XP</span></div><div class="reward"><span class="v">+${fmtN(rep.credits)}</span><span class="lbl" style="font-size:9.5px">CREDITS</span></div><div class="reward"><span class="v">+${rep.sp + rep.ups}</span><span class="lbl" style="font-size:9.5px">SKILL POINTS</span></div></div>
        <div style="display:flex;flex-direction:column;gap:5px"><div style="display:flex;justify-content:space-between"><span class="lbl" style="color:${rep.ups ? 'var(--amber)' : 'var(--label)'}">${rep.ups ? `LEVEL UP · ${rep.lvl0} TO ${p.level}` : 'LEVEL ' + p.level}</span><span class="mono dim" style="font-size:11px">${fmtN(p.xp)} / ${fmtN(need)} XP</span></div><div class="bar"><i style="width:${Math.min(100, 100 * p.xp / need)}%;background:var(--amber)"></i></div></div></section>
      <section class="panel card" style="grid-column:span 4"><span class="lbl">${d.dom === 'sea' ? 'SHIP\'S LOG' : 'FLIGHT RECORD'}</span><div class="statgrid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 8px">${facts.map(([k, v]) => `<div class="stat"><span class="v">${esc(v)}</span><span class="k">${esc(k.toUpperCase())}</span></div>`).join('')}</div></section>
      ${shot ? `<section class="panel card" style="grid-column:span 6"><span class="lbl">LAST FRAME</span><img class="sp-shot" src="${shot}" alt="The final view of the mission"></section>` : ''}
      <section class="panel card" style="grid-column:span ${shot ? 6 : 12}"><span class="lbl">TIMELINE</span><div class="tl">${pick(log).map((e) => `<div><span class="mono dim" style="font-size:11px;padding-top:1px">${fmtT(e.t)}</span><span style="color:${{ good: '#c6efc6', bad: '#ffb3ab', warn: '#ffe2b5' }[e.cat] || '#dfe5ea'}">${esc(e.text)}</span></div>`).join('') || '<span class="dim">Quiet mission.</span>'}</div></section>
      <div class="db-actions"><button class="btn big" type="button" data-go="hangar">Hangar</button><button class="btn big" type="button" id="spTab">${D.tab[0].toUpperCase() + D.tab.slice(1)} missions</button><button class="btn ${rep.win ? '' : 'primary'} big" type="button" id="spAgain">${rep.win ? 'Play it again' : 'Retry mission'}</button>${up ? `<button class="btn big" type="button" id="spUp">Replay at pace ${rep.pace + 1}</button>` : ''}${next ? `<button class="btn primary big" type="button" id="spNext">Next: ${MISSION[next].code} ${esc(MISSION[next].name)}</button>` : ''}</div>`;
    const go = (f) => () => { App.audio.confirm(); $('dbBack').style.backgroundImage = 'url(assets/keyart.jpg)'; f(); }; $('spTab').onclick = go(() => App.go(D.tab)); $('spAgain').onclick = go(() => this.start(d.id, this.pace)); if (up) $('spUp').onclick = go(() => { HandsRules.rec(p, d.dom).pace = rep.pace + 1; App.save(); this.start(d.id, rep.pace + 1); }); if (next) $('spNext').onclick = go(() => this.start(next, this.pace));
    if (rep.win) App.audio.win(); else App.audio.lose();
  }
}
const pick = (log) => { const seen = new Map(), out = []; for (const e of log) { const k = e.text.replace(/[\d.]+/g, '#'); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n <= 2) out.push(e); } return out.length > 11 ? out.slice(0, 5).concat(out.slice(-6)) : out; };

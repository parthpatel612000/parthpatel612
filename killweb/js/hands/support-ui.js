// Kill Web: the systems button, the tray, the quick suggestion and the drawn effects of whatever is called in.
import { App, ICONS, PICON, icon, esc } from '../app.js';
import { Support, SPEC, GROUPS } from './support.js';
import { HandsRules, clamp } from './data.js';

const $ = (id) => document.getElementById(id), KW = window.KW, TAU = Math.PI * 2;
const pips = (n, m) => Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
const COL = { sense: '#6cc6ff', act: '#ffcf85', guard: '#ffcf85', laser: '#7ff3e4', ew: '#c9b6ff', motor: '#ffb547', cmd: '#e8edf1', crew: '#a6f0a6', sat: '#7ff3e4', rocket: '#ffb547', tug: '#ffcf85', ship: '#a6f0a6' };
const paths = {}; const pathOf = (id) => paths[id] || (paths[id] = new Path2D(ICONS[PICON[id]] || ICONS.quad));
const nameOf = (id) => (KW.PRODUCT[id] || { name: id }).name;

export const SupportUI = {
  // space missions can call in everything. On land and at sea it is the systems the player has left switched on, and never the space craft
  ids(run) { const p = App.profile; return run.def.dom === 'space' ? Object.keys(SPEC) : ['menace'].concat(KW.FIELD.filter((id) => SPEC[id] && KW.sysOn(p, id))); },
  make(run) { const p = App.profile; run.support = new Support(run.def.id, run.sim, { effects: run.effects, ids: this.ids(run), mk: (id) => HandsRules.mk(p, id), name: nameOf, seed: (Math.random() * 1e9) >>> 0 }); run.tray = false; this.sig = this.sSig = this.cSig = null; },
  html() { return '<div class="sp-sys" id="sSys"><button type="button" class="sysb" data-sc="tray" aria-expanded="false" aria-controls="sTray"><b>SYSTEMS</b><span class="pips" id="sPips"></span><kbd>Tab</kbd></button><button type="button" class="sysq" id="sSug" data-sc="quick" hidden></button><span class="sysc" id="sChips"></span></div><section class="panel sp-tray" id="sTray" hidden aria-label="Systems"></section>'; },
  tick(run) {
    const u = run.support; if (!u) return; const el = $('sPips'); if (!el) return; const n = Math.floor(u.pts + 1e-6), sig = n + '|' + Math.round((u.pts - n) * 10); if (this.sig !== sig) { this.sig = sig; el.innerHTML = pips(n, u.max); el.style.setProperty('--n', n < u.max ? (u.pts - n).toFixed(1) : 0); }
    // one suggestion, when something would clearly help and can be called now
    const b = u.best(1)[0], sg = $('sSug'), show = b && b.ready && b.want >= 0.5 && !run.tray, s2 = show ? b.id + b.text : ''; if (this.sSig !== s2) { this.sSig = s2; sg.hidden = !show; if (show) { sg.dataset.v = b.id; sg.innerHTML = `${icon(b.id, 26, 17, '#ffe2b5')}<span><b>${esc(b.name)}</b> ${esc(b.text)}</span><kbd>X</kbd>`; } }
    const L = u.chips(), cs = L.map((c) => c.id + Math.ceil(c.t)).join(); if (this.cSig !== cs) { this.cSig = cs; $('sChips').innerHTML = L.map((c) => `<span class="chip">${icon(c.id, 20, 13, '#c6f7ef')}${esc(nameOf(c.id))} <b>${Math.ceil(c.t)}</b></span>`).join(''); }
    if (run.tray) this.paint(run);
  },
  open(run, on) {
    if (!run.started || run.sim.outcome || run.paused) return; run.tray = on == null ? !run.tray : on; const t = $('sTray'); t.hidden = !run.tray; run.keys.clear(); run.held = {}; run.stick.x = run.stick.y = 0; this.paintSig = null; document.querySelector('#sSys .sysb').setAttribute('aria-expanded', String(run.tray)); App.audio.ui(); this.sSig = null; if (run.tray) { this.paint(run); t.scrollTop = 0; }
  },
  paint(run) {
    const u = run.support, all = Object.fromEntries(u.ids.map((id) => [id, u.card(id)])), best = u.best(4); if (!this.picks || this.paintSig == null) this.picks = best.filter((b) => b.want >= 0.3).map((b) => b.id);
    const sig = Object.values(all).map((c) => [c.ready, c.why || '', c.short, Math.ceil(c.wait)].join()).join('|') + this.picks.join(); if (this.paintSig === sig) return; this.paintSig = sig;
    const card = (id, i) => { const c = all[id], off = c.why || c.wait > 0; return `<button type="button" class="sc ${c.ready ? '' : 'no'}" data-sc="call" data-v="${id}">${icon(id, 34, 22, c.ready ? '#e8edf1' : '#7f8a93')}<span class="sn">${i != null ? `<kbd>${i + 1}</kbd>` : ''}${esc(c.name)}<span class="pips">${pips(c.cost, c.cost)}</span></span><span class="sx">${esc(c.why ? c.why : c.wait > 0 ? `Ready in ${Math.ceil(c.wait)} s` : c.text)}</span></button>`; };
    const t = $('sTray'), top = t.scrollTop; t.innerHTML = `<div class="th"><span class="lbl">${run.def.dom === 'space' ? 'EVERY SYSTEM' : 'YOUR SYSTEMS'}, ON CALL</span><span class="pips big">${pips(Math.floor(u.pts + 1e-6), u.max)}</span><span class="dim">Time slows while this is open</span><button type="button" class="btn xs" data-sc="tray">Close</button></div>${this.picks.length ? `<span class="lbl g">BEST RIGHT NOW</span><div class="sgrid best">${this.picks.map((id, i) => card(id, i)).join('')}</div>` : ''}${GROUPS.map(([n, L]) => [n, L.filter((id) => all[id])]).filter((q) => q[1].length).map(([n, L]) => `<span class="lbl g">${n}</span><div class="sgrid">${L.map((id) => card(id)).join('')}</div>`).join('')}`; t.scrollTop = top;
  },
  call(run, id) {
    const r = run.support.use(id); if (r.err) { App.audio.error(); run.toast(r.err, 'bad'); return; } App.audio.confirm(); if (['act', 'guard', 'rocket', 'tug', 'ship'].includes(r.role)) App.audio.launch(0.6); run.toast(`${r.name}: ${r.text}`, 'good', 2.8); if (run.tray) this.open(run, false); this.cSig = null;
  },
  cmd(run, c, d) { if (c === 'tray') this.open(run); else if (c === 'call' || c === 'quick') this.call(run, d.v); else return false; return true; },
  key(run, k) {
    if (k === 'Tab') { this.open(run); return true; } if (k === 'x') { const b = $('sSug'); if (run.tray) this.open(run, false); else if (b && !b.hidden) this.call(run, b.dataset.v); return true; }
    if (!run.tray) return false; if (k === 'Escape') { this.open(run, false); return true; } if (k >= '1' && k <= '4') { const id = this.picks[+k - 1]; if (id) this.call(run, id); return true; } return true;
  },
  // ---------------------------------------------------------------- drawn effects. Each view says where things are on screen
  draw(run, dt) {
    const u = run.support, V = run.view, g = run.ov; if (!u || !V.pt || !run.started) return; const t = (this.t = (this.t || 0) + dt), W = run.w, H = run.h;
    const helpers = u.run_.filter((q) => q.kind !== 'auto'), base = V.org ? V.org() : { x: W / 2, y: H * 0.8 }; g.save();
    // escorts and laser ships hold station beside whatever they protect
    const spot = (i, n) => { const a = t * 0.35 + i * TAU / Math.max(1, n), R = base.R || 96; return { x: base.x + Math.cos(a) * R, y: base.y + Math.sin(a) * R * 0.55 }; };
    helpers.forEach((q, i) => {
      const o = (q.at = spot(i, helpers.length)), c = COL[SPEC[q.id][0]], k = Math.min(1, q.t, q.d - q.t + 0.2); g.globalAlpha = clamp(k, 0, 1);
      g.save(); g.translate(o.x, o.y); g.fillStyle = 'rgba(8,12,16,0.72)'; g.beginPath(); g.arc(0, 0, 21, 0, TAU); g.fill(); g.strokeStyle = c + '66'; g.lineWidth = 2; g.stroke(); g.strokeStyle = c; g.beginPath(); g.arc(0, 0, 21, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(q.t / q.d, 0, 1)); g.stroke(); g.scale(0.78, 0.78); g.translate(-20, -13); g.lineWidth = 1.9; g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; g.stroke(pathOf(q.id)); g.restore(); g.globalAlpha = 1;
      if (q.beam) { const p = V.pt(q.beam.o && q.beam.o.x != null ? q.beam.o : q.beam.p); if (p && p.on !== false) { this.beam(g, o, p, clamp(q.beam.t / q.beam.d, 0, 1), t); if (App.audio.ok('beam', 200)) App.audio.tone(1500 + Math.random() * 240, 0.26, { type: 'sawtooth', gain: 0.018, f2: 1150, attack: 0.03 }); } }
    });
    for (const f of u.fx) {
      const c = COL[f.role] || '#fff'; if (f.kind === 'wave') { const k = f.t / 0.9; if (k > 1) continue; g.strokeStyle = c; g.globalAlpha = (1 - k) * 0.75; g.lineWidth = 3 * (1 - k) + 0.6; for (const m of [1, 0.72]) { g.beginPath(); g.ellipse(base.x, base.y, 30 + Math.max(W, H) * 0.5 * k * m, (30 + Math.max(W, H) * 0.5 * k * m) * 0.62, 0, 0, TAU); g.stroke(); } g.globalAlpha = 1; continue; }
      const p = V.pt(f.p); if (!p || p.on === false) continue; const fast = f.role === 'act' || f.role === 'tug', T = fast ? 0.26 : 0;
      if (f.t < T) { const k = f.t / T, sx = base.x + (p.x > base.x ? 1 : -1) * W * 0.32, sy = H + 30, mx = (sx + p.x) / 2, my = Math.min(sy, p.y) - 60, q = (v) => [(1 - v) * (1 - v) * sx + 2 * (1 - v) * v * mx + v * v * p.x, (1 - v) * (1 - v) * sy + 2 * (1 - v) * v * my + v * v * p.y]; g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = q(Math.max(0, k - i * 0.05)), b = q(Math.max(0, k - (i + 1) * 0.05)); g.strokeStyle = c; g.globalAlpha = 1 - i / 9; g.lineWidth = 4 - i * 0.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); } g.globalAlpha = 1; continue; }
      const k = clamp((f.t - T) / 0.75, 0, 1), good = f.tone === 'good', cc = good ? '#a6f0a6' : c, R = 10 + 34 * Math.sqrt(k); if (k < 0.35) { const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, 30); gr.addColorStop(0, `rgba(255,255,255,${0.95 * (1 - k / 0.35)})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(p.x - 30, p.y - 30, 60, 60); }
      g.globalAlpha = 1 - k; g.strokeStyle = cc; g.lineWidth = 2.4 * (1 - k) + 0.5; g.beginPath(); g.arc(p.x, p.y, R, 0, TAU); g.stroke(); if (!good) for (let i = 0; i < 7; i++) { const a = i * 0.9 + (f.p.x || 0), r0 = R * 0.9, r1 = R * 1.35; g.beginPath(); g.moveTo(p.x + Math.cos(a) * r0, p.y + Math.sin(a) * r0); g.lineTo(p.x + Math.cos(a) * r1, p.y + Math.sin(a) * r1); g.stroke(); } g.globalAlpha = 1;
    }
    g.restore();
  },
  beam(g, a, b, k, t) { g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const fl = (0.75 + 0.25 * Math.sin(t * 63)) * clamp(k * 3, 0, 1); for (const [w, c, al] of [[13, '64,224,208', 0.16], [6, '120,245,230', 0.4], [2, '240,255,252', 0.95]]) { g.strokeStyle = `rgba(${c},${al * fl})`; g.lineWidth = w; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } const R = 24, q = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, R); q.addColorStop(0, `rgba(255,255,255,${0.95 * fl})`); q.addColorStop(0.3, `rgba(160,255,240,${0.6 * fl})`); q.addColorStop(1, 'rgba(60,200,190,0)'); g.fillStyle = q; g.fillRect(b.x - R, b.y - R, R * 2, R * 2); g.restore(); },
};

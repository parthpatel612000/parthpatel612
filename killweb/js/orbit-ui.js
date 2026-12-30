// Kill Web: how the lasers, satellites, rocket and ships look and are called in a campaign mission. The rules live in orbit.js.
import { World } from './world.js';
import { Overlay } from './overlay.js';
import './orbit-art.js';

const KW = window.KW, C = KW.ORBIT_CALLS, TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot;
const secs = (t) => (t > 99 ? `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}` : `${Math.ceil(t)}`);

// ---------------------------------------------------------------- the bottom bar
export const Orbit = {
  cost(sim, v) { if (!C[v]) return 0; const up = sim.orbitUp(v); return up && v === 'swift' && up.mv.mode !== 'exit' ? 0 : C[v].cost; },
  // adds the new systems to the bar; on a narrow screen the bar shows one group at a time
  dock(m, items) {
    const sim = m.sim, ui = m.ui, fd = sim.pace.fd || 1, el = document.getElementById('mDock'), L = [];
    for (const k of KW.ORBIT_IDS) {
      const c = C[k], up = sim.orbitUp(k), it = { c: c.pick ? 'mode' : 'orb', v: k, n: c.n, cost: c.cost, cd: sim.orbitWait(k) / fd, orb: true };
      if (k === 'sunbird') { const n = sim.ents.filter((e) => e.alive && e.type === 'sunbird').length, max = 3 + (sim.mkBonus('sunbird').max || 0); if (n >= max) it.off = 'ALL OUT'; }
      else if (k === 'swift' && up) { if (up.mv.mode === 'exit') it.on = 'LEAVING'; else { it.retask = true; it.cost = 0; it.cd = 0; } }
      else if (up) { it.on = up.left != null ? `ON ${secs(up.left)}` : 'ON'; it.cd = 0; }
      else if (k === 'magpie' && !(it.cd > 0.5)) { if (!sim.wrecks.length) it.off = 'NO WRECKS'; }
      L.push(it);
    }
    const w = el ? el.clientWidth : 1200, both = w >= 1180; ui.dset = ui.dset || 'field'; m.dockBoth = both;
    if (both) { L[0].sep = true; items.push(...L); return ''; }
    const live = L.some((i) => i.on || i.retask); if (ui.dset === 'space') items.splice(0, items.length, ...L);
    return `<div class="dtabs" role="group" aria-label="Systems shown"><button type="button" class="dt" data-cmd="dset" data-v="field" aria-pressed="${ui.dset === 'field'}">FIELD</button><button type="button" class="dt${live ? ' live' : ''}" data-cmd="dset" data-v="space" aria-pressed="${ui.dset === 'space'}">SPACE</button></div>`;
  },
  cmd(m, c, d, say) {
    if (c === 'dset') { m.ui.dset = d.v; if (m.ui.mode) m.setMode(null); m.app.audio.ui(); const el = document.getElementById('mDock'); if (el) el.scrollLeft = 0; return; }
    const need = C[d.v].cost - m.sim.supply; if (need > 0 && !(m.sim.orbitWait(d.v) > 0)) { m.app.audio.error(); m.toast(`Need ${Math.ceil(need)} more supply`); return; }
    say(m.sim.cmdOrbit(d.v));
  },
};

// ---------------------------------------------------------------- 3D: altitude, the rocket's tilt, engine flames, turrets that track
const alt0 = World.prototype.altOf, sync0 = World.prototype.sync;
World.prototype.altOf = function (e) { return e.alt != null ? e.alt : alt0.call(this, e); };
World.prototype.sync = function (sim, alpha, dt, ui) {
  sync0.call(this, sim, alpha, dt, ui); if (!this.ready || !sim.sats) return; const t = performance.now() / 1000;
  for (const r of this.recs) {
    const e = r.e; if (e.side !== 'f' || !C[e.type]) continue; const o = this.objs.get(e.id); if (!o || !o.g.visible) continue;
    if (!o.fl) { o.fl = []; o.g.traverse((n) => { if (n.name === 'flame') o.fl.push(n); if (n.name === 'turret') o.tur = n; }); }
    if (e.type === 'gannet') { o.g.rotation.z = e.tilt || 0; o.g.rotation.x = 0; }
    const f = e.type === 'gannet' ? e.flame || 0 : e.type === 'halcyon' ? (e.on ? 0.25 : 0.9) : e.type === 'magpie' ? 0.7 : 0.85;
    for (const n of o.fl) { n.visible = f > 0.02; n.scale.set(f * (0.85 + 0.25 * Math.sin(t * 47 + r.x)), 1, 1); }
    if (e.type === 'halo') o.g.rotation.y = t * 0.15; if (e.type === 'lantern') { o.g.rotation.x = 0.25; }
    if (o.tur) { const b = e.burn && e.burn[0] && sim.byId(e.burn[0].id); if (b) { const want = -Math.atan2(b.y - e.y, b.x - e.x) - o.g.rotation.y; o.tur.rotation.y += Math.atan2(Math.sin(want - o.tur.rotation.y), Math.cos(want - o.tur.rotation.y)) * Math.min(1, dt * 6); } }
  }
};

// ---------------------------------------------------------------- the drawn layer: coverage, links, beams, wrecks, placement
const draw0 = Overlay.prototype.draw;
Overlay.prototype.draw = function (sim, ui, dt) {
  draw0.call(this, sim, ui, dt); const W = this.world; if (!W.ready || !sim || !sim.sats) return;
  const g = this.g, by = this.byId, t = this.t; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  const ring = (x, y, r, col, w, dash, fill) => { this.ring(x, y, r); if (fill) { g.fillStyle = fill; g.fill(); } g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.stroke(); g.setLineDash([]); };
  // wrecks worth collecting
  if (sim.wrecks.length) { g.strokeStyle = 'rgba(255,207,133,0.8)'; g.lineWidth = 1.3; for (const w of sim.wrecks) { const p = W.projectKm(w.x, w.y, 4); if (!p.on) continue; g.beginPath(); g.moveTo(p.x - 3, p.y - 2.4); g.lineTo(p.x + 3, p.y + 2.4); g.moveTo(p.x + 3, p.y - 2.4); g.lineTo(p.x - 3, p.y + 2.4); g.stroke(); } }
  for (const r of W.recs) {
    const e = r.e; if (e.side !== 'f') continue;
    if (e.type === 'lantern') {
      const near = clamp(Math.min(e.age, (e.left || 0)) / 1.5, 0, 1); ring(e.x, e.y, e.T.r, `rgba(127,243,228,${0.75 * near})`, 1.5, null, `rgba(95,211,197,${0.07 * near})`);
      if (r.on) { const a = [W.projectKm(e.x - e.T.r, e.y, 0), W.projectKm(e.x + e.T.r, e.y, 0)]; if (a[0].on && a[1].on) { const gr = g.createLinearGradient(0, r.sy, 0, (a[0].y + a[1].y) / 2); gr.addColorStop(0, `rgba(127,243,228,${0.22 * near})`); gr.addColorStop(1, 'rgba(127,243,228,0.02)'); g.fillStyle = gr; g.beginPath(); g.moveTo(r.sx, r.sy); g.lineTo(a[0].x, a[0].y); g.lineTo(a[1].x, a[1].y); g.closePath(); g.fill(); } }
      const k = (t * 0.45) % 1; ring(e.x, e.y, e.T.r * k, `rgba(127,243,228,${0.35 * (1 - k) * near})`, 1);
    } else if (e.type === 'halo' && r.on) {
      g.strokeStyle = 'rgba(127,243,228,0.32)'; g.lineWidth = 1; g.setLineDash([2, 6]); g.lineDashOffset = -t * 14; g.beginPath();
      for (const q of W.recs) if (q.e.side === 'f' && q.e !== e && q.on && q.e.T.kind !== 'site' && q.e.T.kind !== 'sat') { g.moveTo(r.sx, r.sy); g.lineTo(q.sx, q.sy); } g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    } else if (e.type === 'gannet') {
      if (!e.down) { const k = 0.5 + 0.5 * Math.sin(t * 5); ring(e.at[0], e.at[1], 0.5, `rgba(255,181,71,${0.5 + 0.5 * k})`, 1.8); ring(e.at[0], e.at[1], e.T.r, 'rgba(255,181,71,0.4)', 1, [5, 5]); }
      else if (e.left > 0) ring(e.x, e.y, e.T.r, 'rgba(255,207,133,0.7)', 1.4, [5, 5], 'rgba(255,181,71,0.05)');
    } else if (e.type === 'halcyon' && (e.on || !e.bye)) {
      ring(e.x, e.y, e.T.r, `rgba(142,219,142,${e.on ? 0.75 : 0.35})`, 1.5, e.on ? null : [5, 5], e.on ? 'rgba(142,219,142,0.06)' : null);
    } else if (e.type === 'magpie' && e.tgt && !e.bye) { const p = W.projectKm(e.tgt.x, e.tgt.y, 4); if (p.on && r.on && e.hold > 0) { g.strokeStyle = 'rgba(255,207,133,0.85)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(r.sx, r.sy); g.lineTo(p.x, p.y); g.stroke(); } }
    if (e.mendT != null && sim.t - e.mendT < 0.6 && r.on) { const k = (t * 0.9 + e.id * 0.37) % 1; g.fillStyle = `rgba(166,240,166,${1 - k})`; const x = r.sx + Math.sin(e.id * 7 + t) * 6, y = r.sy - 8 - k * 16; g.fillRect(x - 3.5, y - 1, 7, 2); g.fillRect(x - 1, y - 3.5, 2, 7); }
  }
  // laser beams: a wide glow, a bright core and a flare where it lands
  let hot = 0; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const r of W.recs) {
    const u = r.e; if (!u.burn || !u.burn.length || u.beaming == null || sim.t - u.beaming > 0.6) continue;
    for (const b of u.burn) {
      const q = by.get(b.id); if (!q || (!q.on && !r.on)) continue; hot++; const fl = 0.75 + 0.25 * Math.sin(t * 61 + u.id), x0 = r.sx, y0 = r.sy - (u.band ? 0 : 5);
      for (const [w, c, a] of [[9, '64,224,208', 0.16], [4, '120,245,230', 0.4], [1.5, '240,255,252', 0.95]]) { g.strokeStyle = `rgba(${c},${a * fl})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(q.sx, q.sy); g.stroke(); }
      const R = 15 + 5 * fl, gr = g.createRadialGradient(q.sx, q.sy, 0, q.sx, q.sy, R); gr.addColorStop(0, `rgba(255,255,255,${0.95 * fl})`); gr.addColorStop(0.25, 'rgba(160,255,240,0.6)'); gr.addColorStop(1, 'rgba(60,200,190,0)'); g.fillStyle = gr; g.fillRect(q.sx - R, q.sy - R, R * 2, R * 2);
    }
  }
  g.restore();
  const A = window.__app && window.__app.audio; if (hot && A && W.fxSpeed > 0 && A.ok('beam', 210)) A.tone(1500 + Math.random() * 240, 0.24, { type: 'sawtooth', gain: 0.013, f2: 1180, attack: 0.03 });
  // where the armed system would go
  const c = ui.mode && C[ui.mode] && ui.cursorKm; if (c) { const [x, y] = c, R = { sunbird: 5, swift: 4.5, lantern: 7, gannet: 5, halcyon: 4.5 }[ui.mode] || 3; ring(x, y, R, 'rgba(255,181,71,0.85)', 1.4, [6, 5], 'rgba(255,181,71,0.05)'); ring(x, y, 0.25, 'rgba(255,181,71,0.95)', 1.6); }
};

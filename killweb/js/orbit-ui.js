// Kill Web: how the Sunbird laser looks in a campaign mission, and what the bottom bar offers for the systems you brought. The rules live in orbit.js.
import { World } from './world.js';
import { Overlay } from './overlay.js';
import './orbit-art.js';

const KW = window.KW;

export const Orbit = {
  // leaves out what the player switched off, adds the laser
  dock(m, items) {
    const sim = m.sim, off = (id) => !KW.sysOn(sim.prof, id), drop = { build: off('sentry'), rockets: off('srm'), bolt: off('bolt') }; items.splice(0, items.length, ...items.filter((i) => !drop[i.v]));
    if (!off('sunbird')) items.push({ c: 'mode', v: 'sunbird', n: KW.LASER.n, cost: KW.LASER.cost, off: sim.laserCount() >= sim.laserMax() ? 'ALL OUT' : '' });
  },
};

// the turret turns toward whatever it is burning
const sync0 = World.prototype.sync;
World.prototype.sync = function (sim, alpha, dt, ui) {
  sync0.call(this, sim, alpha, dt, ui); if (!this.ready) return;
  for (const r of this.recs) {
    const e = r.e; if (e.type !== 'sunbird') continue; const o = this.objs.get(e.id); if (!o || !o.g.visible) continue; if (o.tur === undefined) { o.tur = null; o.g.traverse((n) => { if (n.name === 'turret') o.tur = n; }); }
    const b = e.burn && e.burn[0] && sim.byId(e.burn[0].id); if (o.tur && b) { const want = -Math.atan2(b.y - e.y, b.x - e.x) - o.g.rotation.y; o.tur.rotation.y += Math.atan2(Math.sin(want - o.tur.rotation.y), Math.cos(want - o.tur.rotation.y)) * Math.min(1, dt * 6); }
  }
};

// beams: a wide glow, a bright core and a flare where they land
Overlay.prototype.beam = function (x0, y0, x1, y1, fl) {
  const g = this.g; for (const [w, c, a] of [[9, '64,224,208', 0.16], [4, '120,245,230', 0.4], [1.5, '240,255,252', 0.95]]) { g.strokeStyle = `rgba(${c},${a * fl})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  const R = 15 + 5 * fl, gr = g.createRadialGradient(x1, y1, 0, x1, y1, R); gr.addColorStop(0, `rgba(255,255,255,${0.95 * fl})`); gr.addColorStop(0.25, 'rgba(160,255,240,0.6)'); gr.addColorStop(1, 'rgba(60,200,190,0)'); g.fillStyle = gr; g.fillRect(x1 - R, y1 - R, R * 2, R * 2);
};
const hum = (W) => { const A = window.__app && window.__app.audio; if (A && W.fxSpeed > 0 && A.ok('beam', 210)) A.tone(1500 + Math.random() * 240, 0.24, { type: 'sawtooth', gain: 0.013, f2: 1180, attack: 0.03 }); };
// the same beams for the first-person view; from the truck itself they start below the lens
Orbit.beams = (ov, sim, own, at) => {
  const W = ov.world, g = ov.g; let hot = 0; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const r of W.recs) { const u = r.e; if (!u.burn || !u.burn.length || u.beaming == null || sim.t - u.beaming > 0.6) continue; for (const b of u.burn) { const q = W.recs.find((z) => z.e.id === b.id); if (!q || !q.on || (u.id !== own && !r.on)) continue; hot++; ov.beam(...(u.id === own ? at : [r.sx, r.sy - 5]), q.sx, q.sy, 0.75 + 0.25 * Math.sin(ov.t * 61 + u.id)); } }
  g.restore(); if (hot) hum(W);
};
const draw0 = Overlay.prototype.draw;
Overlay.prototype.draw = function (sim, ui, dt) {
  draw0.call(this, sim, ui, dt); const W = this.world; if (!W.ready || !sim) return; const g = this.g, by = this.byId, t = this.t; let hot = 0; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const r of W.recs) {
    const u = r.e; if (!u.burn || !u.burn.length || u.beaming == null || sim.t - u.beaming > 0.6) continue;
    for (const b of u.burn) {
      const q = by.get(b.id); if (!q || (!q.on && !r.on)) continue; hot++; const fl = 0.75 + 0.25 * Math.sin(t * 61 + u.id), x0 = r.sx, y0 = r.sy - 5;
      this.beam(x0, y0, q.sx, q.sy, fl);
    }
  }
  g.restore(); if (hot) hum(W);
  if (ui.mode === 'sunbird' && ui.cursorKm) for (const [R, w, d, f] of [[5, 1.4, [6, 5], 'rgba(255,181,71,0.05)'], [0.25, 1.6, [], null]]) { this.ring(ui.cursorKm[0], ui.cursorKm[1], R); if (f) { g.fillStyle = f; g.fill(); } g.strokeStyle = 'rgba(255,181,71,0.9)'; g.lineWidth = w; g.setLineDash(d); g.stroke(); g.setLineDash([]); }
};

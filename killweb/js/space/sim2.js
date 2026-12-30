// S2 Constellation: a relay mesh over a turning crowd of satellites. Messages find their own way; the player shapes the network.
import { rng, clamp, onPlanet, D2R } from './data.js';

export const LOW = 1.36, HIGH = 2.05, EL = 9 * D2R;
export const STATIONS = [
  { id: 'kes', name: 'Kestrel Coast', lat: 17.5, lon: -18.8, at: 0 }, { id: 'ine', name: 'Port Ines', lat: 6.3, lon: 24, at: 0 }, { id: 'hal', name: 'Halden Reach', lat: 38.8, lon: 8.7, at: 0 },
  { id: 'sud', name: 'Suda Flats', lat: -25.4, lon: -6.8, at: 32 }, { id: 'mar', name: 'Marrow Bay', lat: -2.9, lon: 55.7, at: 62 },
  { id: 'sah', name: 'Sahel Point', lat: -35, lon: 35.2, at: 92 }, { id: 'ver', name: 'Cape Verrin', lat: -45.5, lon: -22.8, at: 122 },
];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// each lane is a great circle through two points on the ground, so what it covers is easy to see
const lane = (id, name, a, b) => { const u = norm(onPlanet(a[0], a[1])), n = norm(cross(u, norm(onPlanet(b[0], b[1])))), w = cross(n, u); return { id, name, u, w, n, r: LOW }; };
export const LANES = [lane('A', 'North lane', [31, -14], [6, 50]), lane('B', 'South lane', [2, -30], [-32, 30]), lane('C', 'Polar lane', [48, 6], [-42, -14])];
export const SLOTS = [-28, 2, 32, 62].map((lon, i) => ({ id: 'H' + (i + 1), lon, p: onPlanet(0, lon, HIGH) }));
export const COST = { lantern: 45, halo: 60, reboot: 8 };
const clear = (a, b) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = dot(d, d); const t = clamp(-dot(a, d) / l2, 0, 1); const q = [a[0] + d[0] * t, a[1] + d[1] * t, a[2] + d[2] * t]; return dot(q, q) > 1.03 * 1.03; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export class MeshSim {
  constructor({ pace = 1, mk = 1, seed = 1 } = {}) {
    const k = pace - 1; this.rand = rng(seed); this.pace = pace; this.mk = mk;
    this.c = { target: [150, 180, 210, 240, 270][k], drops: [18, 16, 15, 14, 13][k], pat: [21, 19, 17.5, 16, 15][k], rate0: [0.4, 0.48, 0.56, 0.64, 0.72][k], rate1: [1.15, 1.4, 1.65, 1.85, 2.05][k], glitchEvery: [19, 16, 13.5, 11.5, 10][k], glitchT: [7.5, 6.5, 5.8, 5.2, 4.6][k],
      flareEvery: [2.6, 2.1, 1.7, 1.4, 1.15][k], flareT: [5, 4.4, 3.8, 3.3, 2.9][k], income: 0.62, storms: pace >= 3 ? [78, 150] : [88, 165], stormLen: [18, 20, 22, 24, 26][k], off: [22, 26, 30, 34, 38][k], start: 125 };
    this.range = { low: 1.46 * (mk >= 2 ? 1.15 : 1), mix: 2.15 * (mk >= 2 ? 1.1 : 1), high: 2.6 };
    this.proc = { lantern: 0.8 * (mk >= 3 ? 0.7 : 1), halo: 1.55 * (mk >= 3 ? 0.7 : 1), ground: 0.32 };
    this.t = 0; this.supply = this.c.start; this.outcome = null; this.events = []; this.score = 0; this.phase = 'run';
    this.nodes = []; this.msgs = []; this.launches = []; this.fill = { A: 0, B: 0, C: 0 }; this.used = {}; this.nid = 0; this.mid = 0;
    this.delivered = 0; this.dropped = 0; this.msgT = 2.5; this.glT = 26; this.flT = 0; this.linkT = 0; this.links = []; this.laneA = { A: 0.2, B: 1.1, C: 2.2 }; this.storm = null; this.stormI = 0; this.stormLoss = 0; this.saves = 0; this.lost = 0; this.upT = 0; this.upN = 0; this.mod = {};
    for (const s of STATIONS) if (s.at <= 0) this.addStation(s);
    this.objectives = [
      { id: 'msg', label: 'Deliver messages', state: 'open', prog: `0/${this.c.target}` }, { id: 'drop', label: 'Keep losses low', state: 'open', prog: `0/${this.c.drops}` },
      { id: 'few', label: 'Lose 4 messages or fewer', bonus: true, state: 'open' }, { id: 'storm', label: 'No satellite lost to a storm', bonus: true, state: 'open' }];
  }
  obj(id) { return this.objectives.find((o) => o.id === id); }
  ev(kind, text, cat, node) { this.events.push({ t: this.t, kind, text, cat, node: node ? node.id : null }); }
  end(win, reason) { if (this.outcome) return; this.outcome = { win, reason, t: this.t }; if (win) { for (const o of this.objectives) if (o.state === 'open') o.state = 'done'; } else for (const o of this.objectives) if (o.state === 'open') o.state = 'failed'; this.ev('end', win ? 'Mission complete' : reason, win ? 'good' : 'bad'); }
  addStation(s) { this.nodes.push({ id: this.nid++, type: 'ground', name: s.name, sid: s.id, p: onPlanet(s.lat, s.lon, 1.004), q: [], busy: 0, on: true, born: this.t, linked: false, wait: 0 }); this.ev('station', `${s.name} is online`, 'good'); }
  sats() { return this.nodes.filter((n) => n.type !== 'ground'); }
  canLantern(l) { return this.fill[l] < 3 && !this.launches.some((x) => x.lane === l); }
  // orders from the player; each returns an error string or null
  deployLantern(l) { if (!this.canLantern(l)) return this.fill[l] >= 3 ? 'That lane is full.' : 'A string is already on its way there.'; if (this.supply < COST.lantern) return `Need ${Math.ceil(COST.lantern - this.supply)} more supply.`; this.supply -= COST.lantern; this.launches.push({ kind: 'lantern', lane: l, t: 0, d: 3.2 }); this.ev('launch', `Gannet away: three Lanterns for the ${LANES.find((q) => q.id === l).name.toLowerCase()}`, 'info'); return null; }
  deployHalo(i) { const s = SLOTS[i]; if (!s || this.used[s.id]) return 'That slot is taken.'; if (this.supply < COST.halo) return `Need ${Math.ceil(COST.halo - this.supply)} more supply.`; this.supply -= COST.halo; this.used[s.id] = true; this.launches.push({ kind: 'halo', slot: i, t: 0, d: 4 }); this.ev('launch', 'Gannet away: Halo for high orbit', 'info'); return null; }
  tapSat(id) {
    const n = this.nodes.find((q) => q.id === id); if (!n || n.type === 'ground') return 'Nothing to do there.';
    if (n.threat) { const k = n.threat.kind, f = k === 'flare'; n.threat = null; this.saves++; this.score += 15; this.supply += 2; if (k === 'debris') { n.safe = 1.8; this.ev('safe', `${n.name} moved out of the way`, 'good', n); } else if (f) { n.safe = 3.5; this.ev('safe', `${n.name} in safe mode`, 'good', n); } else this.ev('fix', `${n.name} rebooted in time`, 'good', n); return null; }
    if (n.off > 0) { if (this.supply < COST.reboot) return `Need ${Math.ceil(COST.reboot - this.supply)} more supply to reboot.`; this.supply -= COST.reboot; n.off = 0; n.on = true; this.ev('fix', `${n.name} back online`, 'good', n); return null; }
    return `${n.name} is healthy.`;
  }
  lanePos(L, a) { const c = Math.cos(a) * L.r, s = Math.sin(a) * L.r; return [L.u[0] * c + L.w[0] * s, L.u[1] * c + L.w[1] * s, L.u[2] * c + L.w[2] * s]; }
  step(dt) {
    if (this.outcome) return;
    this.t += dt; for (const k in this.mod) if (this.mod[k] > 0) this.mod[k] -= dt; this.supply = Math.min(400, this.supply + this.c.income * dt);
    for (const s of STATIONS) if (s.at > 0 && !s['_' + this.nid0] && this.t >= s.at && !this.nodes.some((n) => n.sid === s.id)) this.addStation(s);
    // launches arrive and lanes re-space themselves evenly
    for (const l of this.launches) { l.t += dt; if (l.t >= l.d) { l.done = true;
      if (l.kind === 'lantern') { this.fill[l.lane]++; for (let i = 0; i < 3; i++) { const num = this.sats().filter((n) => n.type === 'lantern').length + 1; this.nodes.push({ id: this.nid++, type: 'lantern', name: 'Lantern ' + num, lane: l.lane, k: 0, a: this.laneA[l.lane] + i * Math.PI * 2 / 3, p: [0, 0, 0], q: [], busy: 0, on: true, born: this.t }); } this.respace(l.lane); }
      else { const s = SLOTS[l.slot]; this.nodes.push({ id: this.nid++, type: 'halo', name: 'Halo ' + (this.sats().filter((n) => n.type === 'halo').length + 1), slot: l.slot, p: s.p.slice(), q: [], busy: 0, on: true, born: this.t }); }
      this.ev('arrive', l.kind === 'halo' ? 'Halo on station' : 'Lantern string on station', 'good'); this.linkT = 0; } }
    this.launches = this.launches.filter((l) => !l.done);
    for (const l of LANES) this.laneA[l.id] += dt * 0.075;
    for (const n of this.nodes) {
      if (n.type === 'lantern') { const want = this.laneA[n.lane] + n.k; const d = Math.atan2(Math.sin(want - n.a), Math.cos(want - n.a)); n.a += clamp(d, -dt * 0.9, dt * 0.9); n.p = this.lanePos(LANES.find((q) => q.id === n.lane), n.a); }
      if (n.safe > 0) n.safe -= dt;
      if (n.threat) { n.threat.t -= dt * (this.mod.slow > 0 ? 0.3 : 1); if (n.threat.t <= 0) { const f = n.threat.kind === 'flare'; n.threat = null; n.off = this.c.off; this.lost++; if (f) { this.stormLoss++; this.obj('storm').state = 'failed'; } this.ev('off', `${n.name} went dark`, 'bad', n); } }
      if (n.off > 0) { n.off -= dt; if (n.off <= 0) { n.off = 0; this.ev('back', `${n.name} recovered`, 'info', n); } }
      n.on = n.type === 'ground' || (!(n.off > 0) && !(n.safe > 0)); if (n.busy > 0) n.busy -= dt;
    }
    this.hazards(dt);
    this.linkT -= dt; if (this.linkT <= 0) { this.linkT = 0.2; this.relink(); }
    this.traffic(dt);
    const T = this.c.target; this.obj('msg').prog = `${this.delivered}/${T}`; this.obj('drop').prog = `${this.dropped}/${this.c.drops}`;
    if (this.dropped > 4 && this.obj('few').state === 'open') this.obj('few').state = 'failed';
    if (this.dropped >= this.c.drops) this.end(false, 'too many messages were lost'); else if (this.delivered >= T) this.end(true, 'Objectives complete');
  }
  respace(id) { const L = this.nodes.filter((n) => n.lane === id).sort((a, b) => a.a - b.a); const base = this.laneA[id]; const free = L.map((_, i) => i * Math.PI * 2 / L.length); for (const n of L) { let bi = 0, bd = 9; free.forEach((f, i) => { if (f == null) return; const d = Math.abs(Math.atan2(Math.sin(base + f - n.a), Math.cos(base + f - n.a))); if (d < bd) { bd = d; bi = i; } }); n.k = free[bi]; free[bi] = null; } }
  hazards(dt) {
    const c = this.c, R = this.rand; const ok = () => this.mod.block > 0 ? [] : this.sats().filter((n) => n.on && !n.threat && this.t - n.born > 6);
    if (!this.storm && this.stormI < c.storms.length && this.t > c.storms[this.stormI] - 9) { this.storm = { warn: 9, t: 0, d: c.stormLen, n: this.stormI + 1 }; this.stormI++; this.ev('stormwarn', 'Solar storm inbound', 'warn'); }
    if (this.storm) { const s = this.storm; if (s.warn > 0) { s.warn -= dt; if (s.warn <= 0) { this.ev('storm', 'Storm front: tap any satellite that flares', 'bad'); this.flT = 0.6; } } else { s.t += dt; this.flT -= dt; if (this.flT <= 0) { this.flT = c.flareEvery; const L = ok(); if (L.length) { const n = L[Math.floor(R() * L.length)]; n.threat = { kind: 'flare', t: c.flareT, d: c.flareT }; this.ev('flare', `${n.name} is flaring`, 'warn', n); } } if (s.t >= s.d) { this.storm = null; this.ev('stormend', 'The storm has passed', 'good'); this.supply += 25; } } }
    else { this.glT -= dt; if (this.glT <= 0) { this.glT = c.glitchEvery * (0.75 + 0.5 * R()); const L = ok(); if (L.length > 2) { const n = L[Math.floor(R() * L.length)]; const db = R() < 0.4; n.threat = { kind: db ? 'debris' : 'glitch', t: c.glitchT, d: c.glitchT, a: R() * 6.28 }; this.ev('glitch', db ? `Debris heading for ${n.name}` : `${n.name} is glitching`, 'warn', n); } } }
  }
  relink() {
    const N = this.nodes, links = []; for (const n of N) { n.adj = []; }
    for (let i = 0; i < N.length; i++) { const a = N[i]; if (!a.on) continue; for (let j = i + 1; j < N.length; j++) { const b = N[j]; if (!b.on || (a.type === 'ground' && b.type === 'ground')) continue; const d = dist(a.p, b.p); let ok;
      if (a.type === 'ground' || b.type === 'ground') { const g = a.type === 'ground' ? a : b, s = a.type === 'ground' ? b : a; const up = norm(g.p), v = [s.p[0] - g.p[0], s.p[1] - g.p[1], s.p[2] - g.p[2]]; ok = dot(up, v) / d > Math.sin(EL); }
      else { const hi = (a.type === 'halo') + (b.type === 'halo'); ok = d < (hi === 0 ? this.range.low : hi === 1 ? this.range.mix : this.range.high) && clear(a.p, b.p); }
      if (ok) links.push({ a, b, d }); } }
    // satellites carry four sat-to-sat lasers, nearest first; ground dishes hold their best three
    links.sort((x, y) => x.d - y.d); const cnt = new Map(), keep = []; const inc = (n, k) => { const c = cnt.get(n) || { s: 0, g: 0 }; c[k]++; cnt.set(n, c); }; const get = (n) => cnt.get(n) || { s: 0, g: 0 };
    for (const l of links) { const g = l.a.type === 'ground' ? l.a : l.b.type === 'ground' ? l.b : null; if (g) { if (get(g).g >= 3) continue; inc(g, 'g'); } else { if (get(l.a).s >= 4 || get(l.b).s >= 4) continue; inc(l.a, 's'); inc(l.b, 's'); } keep.push(l); l.a.adj.push([l.b, l.d]); l.b.adj.push([l.a, l.d]); }
    this.links = keep;
    // routing: shortest path to every ground station, with a cost for busy nodes
    const G = N.filter((n) => n.type === 'ground'); for (const n of N) n.next = {};
    for (const g of G) { const D = new Map([[g, 0]]), done = new Set(); for (;;) { let u = null, du = 1e9; for (const [n, d] of D) if (!done.has(n) && d < du) { u = n; du = d; } if (!u) break; done.add(u); if (u !== g && u.type === 'ground') continue; for (const [v, d] of u.adj) { const nd = du + d + 0.15 + (u.type === 'ground' ? 0 : u.q.length * this.proc[u.type] * 1.1); if (nd < (D.has(v) ? D.get(v) : 1e9)) { D.set(v, nd); v.next[g.id] = u; } } } }
    let up = 0; for (const g of G) { g.linked = G.some((h) => h !== g && g.next[h.id]); if (g.linked) up++; } this.upN += up; this.upT += G.length;
  }
  uptime() { return this.upT ? this.upN / this.upT : 1; }
  traffic(dt) {
    const c = this.c, R = this.rand, G = this.nodes.filter((n) => n.type === 'ground');
    this.msgT -= dt; if (this.msgT <= 0) { const rate = c.rate0 + (c.rate1 - c.rate0) * clamp(this.t / 170, 0, 1); this.msgT = -Math.log(1 - R() * 0.95) / rate; const a = G[Math.floor(R() * G.length)]; let b = a; while (b === a) b = G[Math.floor(R() * G.length)]; const urgent = R() < 0.1; const m = { id: this.mid++, from: a, to: b, at: a, prev: null, nx: null, u: 0, life: c.pat * (urgent ? 0.6 : 1), max: c.pat * (urgent ? 0.6 : 1), urgent, state: 'wait' }; this.msgs.push(m); a.q.push(m); }
    const SP = this.mod.fast > 0 ? 3 : 1.5;
    for (const m of this.msgs) {
      m.life -= dt;
      if (m.state === 'fly') { m.u += dt * SP / Math.max(0.15, dist(m.at.p, m.nx.p)); if (m.u >= 1) { const n = m.nx; m.prev = m.at; m.nx = null; m.u = 0; m.state = 'wait'; if (n === m.to) { m.state = 'done'; this.delivered++; this.score += m.urgent ? 20 : 10; this.supply += m.urgent ? 5 : 1; this.lastDel = m; this.ev(m.urgent ? 'urgent' : 'msg', m.urgent ? 'Priority message delivered' : 'Delivered', 'good', n); } else { m.at = n; n.q.push(m); } } }
      if (m.life <= 0 && m.state === 'wait') { m.state = 'lost'; this.dropped++; const i = m.at.q.indexOf(m); if (i >= 0) m.at.q.splice(i, 1); this.ev('drop', `Message from ${m.from.name} lost`, 'bad', m.at); }
    }
    for (const n of this.nodes) { if (!n.on || n.busy > 0 || !n.q.length) continue; const i = n.q.findIndex((m) => n.next && n.next[m.to.id] && n.next[m.to.id].on); if (i < 0) continue; const m = n.q.splice(i, 1)[0]; m.nx = n.next[m.to.id]; m.at = n; m.u = 0; m.state = 'fly'; n.busy = this.proc[n.type] * (this.mod.fast > 0 ? 0.5 : 1); }
    this.msgs = this.msgs.filter((m) => m.state !== 'done' && m.state !== 'lost');
  }
}

export function bot2(s, mem, react = 1.2, skill = 1) {
  mem.t = (mem.t || 0) - 1; if (mem.t > 0) return; mem.t = 10;
  for (const n of s.sats()) if (n.threat && n.threat.d - n.threat.t > react && s.rand() < skill) { s.tapSat(n.id); return; }
  const plan = ['h1', 'A', 'A', 'B', 'B', 'h2', 'C', 'C', 'A', 'h0', 'B', 'h3', 'C']; mem.i = mem.i || 0;
  const q = plan[mem.i]; if (!q) { const d = s.sats().find((n) => n.off > 6); if (d && s.supply > 60) s.tapSat(d.id); return; }
  if (q[0] === 'h') { if (s.supply >= COST.halo + 3) { s.deployHalo(+q[1]); mem.i++; } } else if (s.supply >= COST.lantern + 3 && s.canLantern(q)) { s.deployLantern(q); mem.i++; }
}

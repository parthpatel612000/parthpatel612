// Kill Web: the systems you can call in while you fly or sail. What each one does depends on the mission: see the effects files
// in fp, sea and space. Pure logic, no drawing.
import { clamp, rng } from './data.js';

// id: [role, strength, points, cooldown in seconds]
export const SPEC = {
  menace: ['cmd', 8, 3, 45], sentry: ['sense', 12, 1, 26], wisp: ['sense', 8, 1, 18], ghost: ['sense', 10, 1, 22], eagleeye: ['crew', 1, 2, 34], omen: ['sense', 16, 2, 36],
  anvil: ['act', 1, 1, 10], roadrunner: ['act', 2, 1, 20], bolt: ['act', 1, 1, 12], altius: ['guard', 12, 2, 34], barracuda: ['act', 3, 2, 26], fury: ['guard', 18, 3, 46], thunder: ['act', 5, 3, 40],
  srm: ['motor', 9, 1, 30], pulsar: ['ew', 12, 2, 34], sunbird: ['laser', 12, 2, 34], swift: ['laser', 16, 3, 42], lantern: ['sat', 1, 2, 42], halo: ['sat', 2, 3, 60], gannet: ['rocket', 1, 2, 50], magpie: ['tug', 1, 2, 38], halcyon: ['ship', 1, 3, 60],
};
export const GROUPS = [['SENSE', ['sentry', 'wisp', 'ghost', 'omen', 'lantern', 'halo']], ['ACT', ['anvil', 'bolt', 'roadrunner', 'altius', 'barracuda', 'fury', 'thunder']], ['LASERS AND EW', ['sunbird', 'swift', 'pulsar']], ['SHIPS AND SUPPORT', ['menace', 'eagleeye', 'srm', 'gannet', 'magpie', 'halcyon']]];

// effects: { EFFECTS: {mission: {role: {text, ok, want, run}}}, work(support, helper) }. ids: which systems can be called in this mission
export class Support {
  constructor(mission, sim, { effects, ids = Object.keys(SPEC), mk = () => 1, name = (id) => id, seed = 7 }) {
    this.m = mission; this.sim = sim; this.E = effects.EFFECTS[mission]; this.beat = effects.work; this.ids = ids; this.mk = mk; this.name = name; this.rand = rng(seed); this.max = 6; this.pts = 3; this.cd = {}; this.fx = []; this.run_ = []; this.t = 0; this.used = {}; this.count = 0; this.src = null; this.live = [];
    this.rate = 1 / [9, 10, 11, 12, 13][clamp((sim.pace || 1) - 1, 0, 4)];
  }
  role(id) { return SPEC[id][0]; }
  // timed effects and counts both grow with the upgrade level
  power(id) { const [r, n] = SPEC[id], k = this.mk(id) - 1; if (r === 'act') return n + (n > 1 ? k : k > 1 ? 1 : 0); if (r === 'sat') return n; return n * (1 + 0.2 * k); }
  wait(id) { return Math.max(0, this.cd[id] || 0); }
  card(id) { const [r, , cost] = SPEC[id], e = this.E[r], n = this.power(id), ok = e.ok(this.sim, n), w = this.wait(id); return { id, name: this.name(id), text: e.text(n, this.sim), cost, wait: w, why: ok === true ? null : ok || 'Not now', short: this.pts < cost, ready: ok === true && !(w > 0) && this.pts >= cost, want: ok === true ? e.want(this.sim) : 0 }; }
  // the most useful things to call right now, one of each kind
  best(k = 4) { return this.ids.map((id) => this.card(id)).filter((c) => c.why == null && !(c.wait > 0)).map((c) => [c.want - (c.short ? 0.35 : 0) - c.cost * 0.03, c]).sort((a, b) => b[0] - a[0]).map((q) => q[1]).filter((c, i, L) => L.findIndex((q) => SPEC[q.id][0] === SPEC[c.id][0]) === i).slice(0, k); }
  use(id) {
    const c = this.card(id); if (this.sim.outcome) return { err: 'The mission is over.' }; if (c.wait > 0) return { err: `${c.name} is ready in ${Math.ceil(c.wait)} s` }; if (c.why) return { err: c.why }; if (c.short) return { err: `Needs ${c.cost} support points` };
    this.pts -= c.cost; const [r, , , cd] = SPEC[id]; this.cd[id] = cd * (1 - 0.12 * (this.mk(id) - 1)); this.src = id; this.used[id] = (this.used[id] || 0) + 1; this.count++; const m = this.sim.mod, m0 = Object.assign({}, m), text = this.E[r].run(this, this.sim, this.power(id)); this.sim.score += 5; for (const k in m) if (k !== 'auto' && m[k] > (m0[k] || 0) + 0.01) this.live = this.live.filter((q) => q.k !== k).concat({ id, k, d: m[k] });
    if (r !== 'act') this.fx.push({ kind: 'wave', id, t: 0, role: r }); return { text, name: c.name, role: r };
  }
  timer(kind, n) { this.run_ = this.run_.filter((q) => !(q.kind === kind && q.id === this.src)); this.run_.push({ kind, id: this.src, t: n, d: n, tick: 0.35 }); }
  hit(p, tone = 'pop') { this.fx.push({ kind: 'hit', id: this.src, p: at(p), r: p.r || 0, t: 0, tone, role: SPEC[this.src][0] }); if (this.fx.length > 40) this.fx.shift(); }
  active() { return this.run_; }
  // everything still ticking, for the chips at the side of the screen
  chips() { const m = this.sim.mod, L = this.run_.map((q) => ({ id: q.id, t: q.kind === 'auto' ? m.auto : q.t, d: q.d })); this.live = this.live.filter((q) => m[q.k] > 0); for (const q of this.live) if (!L.some((c) => c.id === q.id)) L.push({ id: q.id, t: m[q.k], d: q.d }); return L; }
  step(dt) {
    this.t += dt; const s = this.sim; if (s.outcome) return; this.pts = Math.min(this.max, this.pts + this.rate * dt); for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] -= dt; for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < 1.1);
    for (const q of this.run_) { q.t -= dt; q.tick -= dt; if (q.beam) { q.beam.t -= dt; if (q.beam.t <= 0) q.beam = null; } if (q.kind === 'auto' || q.tick > 0) continue; this.src = q.id; q.tick = q.kind === 'laser' ? 0.55 : 1.1; this.beat(this, q); }
    this.run_ = this.run_.filter((q) => q.t > 0 && !(q.kind === 'auto' && !(s.mod.auto > 0)));
  }
  // point a laser ship's beam at something, in the picture
  aim(q, p, T = 0.5) { if (q.kind === 'laser') q.beam = { p: at(p), o: p, t: T, d: T }; }
}
const at = (p) => (Array.isArray(p.p) ? p.p.slice() : p.p ? { x: p.p.x, y: p.p.y, z: p.p.z } : { x: p.x, y: p.y, z: p.z });

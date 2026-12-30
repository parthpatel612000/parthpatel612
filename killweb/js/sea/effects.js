// Kill Web, Sea tab: what each system does when it is called in from the bridge. On the surface they deal with the boats and drones around you;
// under water they listen, hide you or drop a charge; in a rescue they find and fetch people. Pure logic, no drawing.
import { clamp } from '../hands/data.js';

const sec = (n) => `${Math.round(n)}\u00a0s`, up = (n) => (n === 1 ? 'the nearest machine' : `the nearest ${n} machines`);
const foes = (s) => (s.m ? s.view.w.foes.filter((e) => e.alive && !e.part && !e.ghost && e.kind !== 'levi' && e.kind !== 'ear' && !(e.kind === 'barge' && e.guns.some((g) => g.alive))) : []);
const near = (s, R = 1e9, L = foes(s)) => { const p = s.view.d.p; return L.map((e) => [e.p.distanceTo(p), e]).filter((q) => q[0] < R).sort((a, b) => a[0] - b[0]).map((q) => q[1]); };
const some = (s) => foes(s).length > 0 || 'No machines about', low = (s) => (s.m ? 1 - s.view.d.hull / s.view.d.maxHull : 0), press = (s) => clamp(near(s, 260).filter((e) => e.kind !== 'urchin').length * 0.14 + low(s) * 0.3, 0, 0.9);
const strike = (u, s, e, a) => { s.view.strike(e, a, e.p); u.hit(e.p); }, dry = (s) => (s.view.d.kind === 'sub' ? 'Lasers do not carry under water' : some(s)), wards = (s) => s.view.w.wards.filter((q) => q.alive);
const slots = (s) => Object.values(s.view.am || {}), empty = (s) => { const A = slots(s); return A.length ? 1 - A.reduce((a, q) => a + q.n / q.max, 0) / A.length : 0; };
const BASE = {
  sense: { text: (n) => `Shows everything around you, above and below, for ${sec(n)}`, ok: () => true, want: (s) => (foes(s).some((e) => e.sub && !(e.seen > 0)) ? 0.6 : 0.2), run: (u, s, n) => { s.mod.mark = n; return 'The whole picture'; } },
  act: { text: (n) => `Hits ${up(n)} hard`, ok: some, want: press, run: (u, s, n) => { const L = near(s).slice(0, n); for (const e of L) strike(u, s, e, 95); return L.length > 1 ? `${L.length} machines hit` : 'Target hit'; } },
  guard: { text: (n) => `Flies cover for ${sec(n)} and hits what comes close`, ok: some, want: (s) => press(s) * 0.9, run: (u, s, n) => { u.timer('guard', n); return 'Overhead'; } },
  laser: { text: (n) => `Burns shots and small machines out of the air for ${sec(n)}`, ok: dry, want: press, run: (u, s, n) => { u.timer('laser', n); return 'Laser covering you'; } },
  ew: { text: (n) => `Machines hold their fire for ${sec(n)}`, ok: some, want: (s) => clamp(press(s) + low(s) * 0.3, 0, 0.95), run: (u, s, n) => { s.mod.hush = n; return 'They have lost you'; } },
  motor: { text: (n) => `Refills the stores, and the boost stays full for ${sec(n)}`, ok: () => true, want: (s) => clamp(empty(s) * 0.8, 0.05, 0.75), run: (u, s, n) => { for (const q of slots(s)) q.n = q.max; s.mod.free = n; return 'Stores and boost full'; } },
  cmd: { text: (n) => `Takes the helm for ${sec(n)}`, ok: () => true, want: () => 0.25, run: (u, s, n) => { s.mod.auto = n; u.timer('auto', n); return 'Autopilot engaged'; } },
  crew: { text: () => 'Repairs your hull, and the ships you are guarding', ok: (s) => low(s) > 0.02 || wards(s).some((q) => q.hp < q.max * 0.97) || 'Nothing is damaged', want: (s) => clamp(Math.max(low(s), ...wards(s).map((q) => 1 - q.hp / q.max)) * 1.25 - 0.1, 0.05, 0.95), run: (u, s, n) => { const d = s.view.d; d.hull = Math.min(d.maxHull, d.hull + d.maxHull * 0.45 * n); for (const q of wards(s)) { q.hp = Math.min(q.max, q.hp + q.max * 0.2 * n); u.hit({ x: q.p.x, y: q.p.y + 8, z: q.p.z }, 'good'); } return 'Repairs done'; } },
};
const mute = { text: (n) => `Covers your noise for ${sec(n)}: nothing can hear you`, ok: () => true, want: (s) => (s.m ? clamp(s.view.d.noise * 0.5 + (foes(s).some((e) => e.hunt > 0 || e.aw > 0.4) ? 0.4 : 0), 0, 0.95) : 0), run: (u, s, n) => { s.mod.mute = n; s.mod.hush = n; return 'You have gone quiet'; } };
const DEEP = Object.assign({}, BASE, { ew: mute, sense: Object.assign({}, BASE.sense, { text: (n) => `Finds every hunter and mine for ${sec(n)}` }) });
const ICE = Object.assign({}, DEEP, {
  laser: { text: (n) => `Opens the ice above you: air for ${sec(n)}`, ok: () => true, want: (s) => clamp((55 - s.m.air) / 45, 0, 0.95), run: (u, s, n) => { s.mod.air = n; return 'Air is coming in'; } },
  crew: { text: () => 'Repairs the hull, and brings 40% more air', ok: () => true, want: (s) => clamp(Math.max(low(s), 0.8 - s.m.air / 100), 0, 0.95), run: (u, s, n) => { const d = s.view.d; d.hull = Math.min(d.maxHull, d.hull + d.maxHull * 0.45 * n); s.m.air = Math.min(100, s.m.air + 40); return 'Hull patched, air topped up'; } },
});
const people = (s) => (s.m ? s.m.ppl.filter((q) => !q.up && !q.gone) : []), swim = (s) => people(s).length > 0 || 'Everyone is out of the water';
const RESCUE = Object.assign({}, BASE, {
  sense: { text: () => 'Keeps an eye on everyone in the water: 25 s more for each', ok: swim, want: (s) => clamp(people(s).filter((q) => q.life < 70).length * 0.4 + 0.1, 0, 0.9), run: (u, s) => { for (const q of people(s)) { q.life += 25; u.hit(q.p, 'good'); } return 'They know you are coming'; } },
  crew: { text: () => 'A boat team brings in the nearest people', ok: swim, want: () => 0.7, run: (u, s) => { const q = near(s, 1e9, people(s))[0]; u.hit(q.p, 'good'); s.m.fetch(q); return q.n > 1 ? 'Two more safe' : 'One more safe'; } },
  laser: { text: (n) => `Burns up falling wreckage and gnats for ${sec(n)}`, ok: () => true, want: (s) => clamp(0.2 + s.m.fall.length * 0.15 + press(s) * 0.5, 0, 0.8), run: (u, s, n) => { u.timer('laser', n); return 'Laser covering you'; } },
});
const open = (s) => (s.m ? s.view.w.foes.filter((e) => e.part && e.alive && !e.immune) : []), any = (s) => open(s).length + foes(s).length > 0 || 'Wait for a vent to open';
const GIANT = Object.assign({}, BASE, { act: { text: (n) => `Hits an open vent or tank, or ${up(n)}`, ok: any, want: (s) => (open(s).length ? 0.6 : press(s)), run: (u, s, n) => { const O = near(s, 1e9, open(s))[0]; if (O) { strike(u, s, O, 34 * n); return 'Direct hit'; } const L = near(s).slice(0, n); for (const e of L) strike(u, s, e, 95); return L.length > 1 ? `${L.length} machines hit` : 'Target hit'; } } });
export const EFFECTS = { n1: BASE, n2: DEEP, n3: BASE, n4: ICE, n5: RESCUE, n6: GIANT };

// one beat of an escort or a laser
export function work(u, q) {
  const s = u.sim, v = s.view, p = v.d.p, by = (a, b) => a.p.distanceTo(p) - b.p.distanceTo(p); if (q.kind === 'laser') {
    const w = u.m === 'n5' ? s.m.fall.filter((f) => f.t > 0.4 && !f.end)[0] : null; if (w) { u.aim(q, w.o.position.clone(), 0.4); u.hit(w.o.position); w.o.visible = false; w.end = true; return; }
    const t = v.arms.L.filter((o) => o.k === 'orb' && !o.dead && o.p.distanceTo(p) < 130).sort(by)[0]; if (t) { t.dead = 1; u.aim(q, t.p.clone(), 0.3); u.hit(t.p); return; }
    const e = near(s, 230).find((o) => !o.deep); if (e) { u.aim(q, e.p, 0.5); v.strike(e, 15, e.p); } return;
  }
  const e = near(s, 240).find((o) => u.m !== 'n2' || o.kind === 'urchin' || o.hunt > 0); if (e) strike(u, s, e, 48);
}

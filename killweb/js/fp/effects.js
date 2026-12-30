// Kill Web, first person: what each system does when it is called in from the drone. Most of them deal with the machines around you;
// in the race they help you fly and over the forest they carry water. Pure logic, no drawing.
import { clamp } from '../hands/data.js';

const sec = (n) => `${Math.round(n)}\u00a0s`, up = (n, w) => (n === 1 ? `the nearest ${w}` : `the nearest ${n} ${w}s`);
const foes = (s) => (s.m ? s.view.combat.foes.filter((e) => e.alive) : []);
const near = (s, R = 1e9) => { const p = s.view.d.p; return foes(s).map((e) => [e.p.distanceTo(p), e]).filter((q) => q[0] < R).sort((a, b) => a[0] - b[0]).map((q) => q[1]); };
const some = (s) => foes(s).length > 0 || 'No machines about', low = (s) => (s.m ? 1 - s.view.d.hull / s.view.d.maxHull : 0), press = (s) => clamp(near(s, 80).length * 0.13 + low(s) * 0.3, 0, 0.9);
const strike = (u, s, e, a) => { s.view.combat.hurt(e, a, e.p); u.hit(e.p); };
// the parts every mission shares
const motor = { text: (n) => `Full battery, and it stays full for ${sec(n)}`, ok: () => true, want: (s) => (s.m ? clamp(0.75 - s.view.d.e / s.view.d.maxE, 0.05, 0.7) : 0), run: (u, s, n) => { s.mod.free = n; return 'Battery full'; } };
const cmd = { text: (n) => `Flies the drone for you for ${sec(n)}`, ok: () => true, want: () => 0.25, run: (u, s, n) => { s.mod.auto = n; u.timer('auto', n); return 'Autopilot engaged'; } };
const crew = { text: (n) => `Repairs the shell${n > 1.3 ? ' completely' : ''}, and readies a spare drone`, ok: (s) => (s.m ? !s.m.free || low(s) > 0.02 || 'The drone is undamaged' : 'Not now'), want: (s) => clamp(low(s) * 1.25 - 0.1, 0.05, 0.95), run: (u, s, n) => { const d = s.view.d; d.hull = Math.min(d.maxHull, d.hull + d.maxHull * 0.5 * n); if (!s.m.free) s.m.spare++; return s.m.free ? 'Shell repaired' : 'Shell repaired, one more spare'; } };
const FIGHT = {
  sense: { text: (n) => `Marks every machine and steadies your aim for ${sec(n)}`, ok: some, want: (s) => (foes(s).length > 2 ? 0.45 : 0.15), run: (u, s, n) => { s.mod.mark = n; return 'Every machine marked'; } },
  act: { text: (n) => `Takes out ${up(n, 'machine')}`, ok: some, want: press, run: (u, s, n) => { const L = near(s).slice(0, n); for (const e of L) strike(u, s, e, 11); return L.length > 1 ? `${L.length} machines hit` : 'Target hit'; } },
  guard: { text: (n) => `Flies with you for ${sec(n)} and takes out what comes close`, ok: some, want: (s) => press(s) * 0.9, run: (u, s, n) => { u.timer('guard', n); return 'On your wing'; } },
  laser: { text: (n) => `Burns shots out of the air, then the machines, for ${sec(n)}`, ok: some, want: press, run: (u, s, n) => { u.timer('laser', n); return 'Laser covering you'; } },
  ew: { text: (n) => `Machines hold their fire for ${sec(n)}`, ok: some, want: (s) => clamp(press(s) + low(s) * 0.3, 0, 0.95), run: (u, s, n) => { s.mod.hush = n; return 'They have lost you'; } },
  motor, cmd, crew,
};
// a race has rules: help with the line and the battery, nothing against the other pilots
const pull = (k, add) => ({ text: (n) => `Flies ahead and pulls you along: free boost for ${sec(add + n * k)}`, ok: () => true, want: (s) => (s.m && s.view.d.e < 45 ? 0.6 : 0.3), run: (u, s, n) => { s.mod.free = add + n * k; return 'Tuck in behind'; } });
const RACE = {
  sense: { text: (n) => `Forgiving gates: half again as wide for ${sec(n)}`, ok: () => true, want: () => 0.35, run: (u, s, n) => { s.mod.wide = n; return 'Gates widened'; } },
  act: pull(1.6, 2.4), guard: pull(0.55, 0), laser: { text: (n) => `Lights the racing line for ${sec(n)}`, ok: () => true, want: () => 0.2, run: (u, s, n) => { s.mod.line = n; return 'Follow the light'; } },
  ew: { text: () => 'Jamming another pilot is against the rules', ok: () => 'Not allowed in a race', want: () => 0, run: () => '' }, motor, cmd, crew,
};
const fires = (s) => { if (!s.m) return []; const p = s.view.d.p; return s.m.fires.filter((q) => !q.out).sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p)); }, burning = (s) => fires(s).length > 0 || 'The fires are out', calm = (what) => ({ text: (n) => `${what} for ${sec(n)}`, ok: burning, want: (s) => clamp(s.m.burn / 90, 0.1, 0.8), run: (u, s, n) => { s.mod.calm = n; return 'The fire is holding'; } });
const FIRE = {
  sense: { text: (n) => `Finds every fire and every hiker for ${sec(n)}`, ok: () => true, want: (s) => (s.m && s.m.camps.some((c) => !c.done) ? 0.45 : 0.1), run: (u, s, n) => { s.mod.mark = n; return 'Fires and hikers marked'; } },
  act: { text: (n) => `Drops water on ${up(n, 'fire')}`, ok: burning, want: (s) => clamp(0.35 + s.m.burn / 160, 0, 0.9), run: (u, s, n) => { const L = fires(s).slice(0, n); for (const q of L) { s.m.douse(q, 0.6); u.hit(q.p, 'good'); } return `Water on ${L.length} ${L.length === 1 ? 'fire' : 'fires'}`; } },
  guard: { text: (n) => `Carries water to the nearest fire for ${sec(n)}`, ok: burning, want: (s) => clamp(0.3 + s.m.burn / 160, 0, 0.85), run: (u, s, n) => { u.timer('guard', n); return 'Water runs started'; } },
  laser: calm('Cuts a firebreak: nothing spreads'), ew: { text: () => 'There is nothing to jam here', ok: () => 'Nothing to jam here', want: () => 0, run: () => '' },
  motor: { text: () => 'Fills the water tank and the battery', ok: (s) => (s.m ? s.m.tank < 95 || 'The tank is full' : 'Not now'), want: (s) => (s.m.tank < 15 && fires(s).length ? 0.75 : 0.1), run: (u, s) => { s.m.tank = 100; s.view.d.e = s.view.d.maxE; return 'Tank and battery full'; } }, cmd,
  crew: { text: () => 'A ground team walks out the nearest hikers', ok: (s) => (s.m ? s.m.camps.some((c) => !c.done) || 'Everyone is found' : 'Not now'), want: () => 0.6, run: (u, s) => { const p = s.view.d.p, c = s.m.camps.filter((q) => !q.done).sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p))[0]; u.hit(c.p, 'good'); s.m.found(c, 'The ground team has them'); return 'Hikers on their way out'; } },
};
// the first mission is a line of gates and then a fight, so the systems help with whichever one you are in
const part = (a, b) => { const e = (s) => (s.m && s.m.stage > 0 ? b : a); return { text: (n, s) => e(s).text(n, s), ok: (s, n) => e(s).ok(s, n), want: (s) => e(s).want(s), run: (u, s, n) => e(s).run(u, s, n) }; };
const FIRST = Object.fromEntries(Object.keys(FIGHT).map((r) => [r, part(r === 'ew' ? FIGHT.ew : RACE[r], FIGHT[r])]));
export const EFFECTS = { f1: FIRST, f2: RACE, f3: FIGHT, f4: FIRE, f5: FIGHT, f6: FIGHT };

// one beat of an escort or a laser
export function work(u, q) {
  const s = u.sim, C = s.view.combat, p = s.view.d.p; if (u.m === 'f4') { const f = fires(s)[0]; if (f) { s.m.douse(f, 0.17); u.hit(f.p, 'good'); } return; }
  if (q.kind === 'laser') { const t = C.shots.filter((o) => !o.mine && o.life > 0 && o.p.distanceTo(p) < 70).sort((a, b) => a.p.distanceTo(p) - b.p.distanceTo(p))[0]; if (t) { t.life = 0; u.aim(q, t.p.clone(), 0.3); u.hit(t.p); return; } const e = near(s, 95)[0]; if (e) { u.aim(q, e.p, 0.5); C.hurt(e, 2.2, e.p); } return; }
  const e = near(s, 80)[0]; if (e) strike(u, s, e, 8);
}

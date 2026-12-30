// Kill Web, Space tab: the whole arsenal on call. Every system in the hangar has a job in every space mission.
// In orbit they work on debris, weather, glitches, fuel and air: nothing here is ever aimed at a satellite or a crew. Pure logic, no drawing.
import { clamp, rng } from './data.js';
import { KILN } from './sim3.js';
import { SLOTS, LANES } from './sim2.js';
import { RT, MU } from './sim1.js';

const hyp = Math.hypot;
// id: [role, strength, points, cooldown in seconds]
export const SPEC = {
  menace: ['cmd', 8, 3, 45], sentry: ['sense', 12, 1, 26], wisp: ['sense', 8, 1, 18], ghost: ['sense', 10, 1, 22], eagleeye: ['crew', 1, 2, 34], omen: ['sense', 16, 2, 36],
  anvil: ['act', 1, 1, 10], roadrunner: ['act', 2, 1, 20], bolt: ['act', 1, 1, 12], altius: ['guard', 12, 2, 34], barracuda: ['act', 3, 2, 26], fury: ['guard', 18, 3, 46], thunder: ['act', 5, 3, 40],
  srm: ['motor', 9, 1, 30], pulsar: ['ew', 12, 2, 34], sunbird: ['laser', 12, 2, 34], swift: ['laser', 16, 3, 42], lantern: ['sat', 1, 2, 42], halo: ['sat', 2, 3, 60], gannet: ['rocket', 1, 2, 50], magpie: ['tug', 1, 2, 38], halcyon: ['ship', 1, 3, 60],
};
export const GROUPS = [['SENSE', ['sentry', 'wisp', 'ghost', 'omen', 'lantern', 'halo']], ['ACT', ['anvil', 'bolt', 'roadrunner', 'altius', 'barracuda', 'fury', 'thunder']], ['LASERS AND EW', ['sunbird', 'swift', 'pulsar']], ['SHIPS AND SUPPORT', ['menace', 'eagleeye', 'srm', 'gannet', 'magpie', 'halcyon']]];
const s1 = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, sec = (n) => `${Math.round(n)}\u00a0s`;

// ---------------------------------------------------------------- what each role does, mission by mission
// text(n): the card line. ok(s): true, or why it can't help right now. want(s): 0..1, how much it would help. run(sup, s, n): does it, returns the callout
const lift = {
  strays: (s) => s.strays.filter((q) => !q.gone && q.y > s.y),
  up: (s) => s.phase === 'ascent' || s.phase === 'count', fly: (s) => ['count', 'ascent', 'sep', 'orbit', 'land'].includes(s.phase),
};
const E1 = {
  sense: { text: (n) => `Reads the wind: no gusts for ${sec(n)}`, ok: (s) => lift.up(s) || s.phase === 'land' || 'No air up here', want: (s) => (s.gusts.some((g) => g.t - s.pt < 6 && g.t + g.d > s.pt) && s.phase === 'ascent' ? 0.7 : s.phase === 'land' && s.c.land.wind > 1.5 ? 0.6 : 0.1), run: (u, s, n) => { s.mod.calm = n; return 'Wind solved'; } },
  act: { text: (n) => `Clears the next ${n === 1 ? 'stray' : n + ' strays'} from the corridor`, ok: (s) => (lift.up(s) ? lift.strays(s).length > 0 || 'Corridor is clear' : 'Only during the ascent'), want: (s) => clamp(lift.strays(s).filter((q) => q.y - s.y < 14000).length * 0.45, 0, 0.85), run: (u, s, n) => { const L = lift.strays(s).sort((a, b) => a.y - b.y).slice(0, n); for (const q of L) { q.gone = true; q.cleared = true; u.hit(q); } return `${s1(L.length, 'stray')} cleared`; } },
  guard: { text: (n) => `Escort: clears strays for ${sec(n)}, forgives one gate`, ok: (s) => lift.up(s) || 'Only during the ascent', want: (s) => (s.missed >= s.c.miss - 1 ? 0.9 : 0.3), run: (u, s, n) => { s.c.miss++; u.timer('guard', n); return 'Escort alongside'; } },
  laser: { text: (n) => `Burns strays and marks wider gates for ${sec(n)}`, ok: (s) => lift.up(s) || 'Only during the ascent', want: (s) => (lift.strays(s).length ? 0.5 : 0.25), run: (u, s, n) => { s.mod.wide = n; u.timer('laser', n); return 'Laser on the corridor'; } },
  ew: { text: (n) => `Steadies guidance: 30% less stress for ${sec(n)}`, ok: (s) => lift.up(s) || 'Only during the ascent', want: (s) => clamp((s.stress - 0.75) * 2.4, 0, 0.95), run: (u, s, n) => { s.mod.ease = n; return 'Guidance steady'; } },
  motor: { text: () => 'Boosters: more fuel for this phase', ok: (s) => lift.fly(s) || 'Not needed now', want: (s) => (s.phase === 'land' ? clamp(1 - s.l.fuel / 7, 0, 0.9) : s.phase === 'orbit' ? clamp(s.o.dv / s.o.max - 0.5, 0, 0.8) : 0.1), run: (u, s, n) => { const k = n / 9; if (s.phase === 'land') { s.l.fuel += 2.6 * k; return '+2.6 s of landing fuel'; } if (s.phase === 'orbit') { s.o.max += 0.0036 * k; s.dry = 0; return 'Upper stage topped up'; } s.fuel = Math.min(1, s.fuel + 0.07 * k); return '+7% fuel'; } },
  cmd: { text: (n) => `Flies the rocket for you for ${sec(n)}`, ok: (s) => (lift.fly(s) && s.phase !== 'count') || 'Nothing to fly', want: (s) => (s.phase === 'orbit' ? 0.55 : 0.35), run: (u, s, n) => { s.mod.auto = s.phase === 'orbit' ? 40 : n; u.timer('auto', s.mod.auto); return 'Autopilot engaged'; } },
  crew: { text: (n) => `Patches the airframe: +${Math.round(30 * n)} hull`, ok: (s) => (s.phase === 'ascent' ? s.hull < 100 || 'Hull is at 100%' : 'Only during the ascent'), want: (s) => clamp((75 - s.hull) / 60, 0, 1), run: (u, s, n) => { s.hull = Math.min(100, s.hull + 30 * n); return 'Hull patched'; } },
  sat: { text: (n) => (n > 1 ? 'Tracks every meter: wider gates for 20 s, easier orbit' : 'Tracks you: wider gates for 12 s, easier orbit'), ok: (s) => lift.up(s) || (s.phase === 'orbit' && !s.fine) || 'Already tracking', want: (s) => (s.phase === 'orbit' ? 0.6 : s.missed ? 0.5 : 0.2), run: (u, s, n) => { if (s.phase === 'orbit') s.fine = true; else s.mod.wide = n > 1 ? 20 : 12; return 'Tracking locked'; } },
  rocket: { text: () => 'Reserve tank: more fuel and less stress', ok: (s) => lift.fly(s) || 'Not needed now', want: (s) => (s.phase === 'land' ? clamp(1 - s.l.fuel / 8, 0, 0.8) : 0.15), run: (u, s) => { if (s.phase === 'land') s.l.fuel += 3.4; else if (s.phase === 'orbit') { s.o.max += 0.005; s.dry = 0; } else { s.fuel = Math.min(1, s.fuel + 0.09); s.mod.ease = 8; } return 'Reserve tank open'; } },
  tug: { text: () => 'Tows two strays away, or cushions the landing', ok: (s) => (s.phase === 'land' ? !s.soft || 'Already on the barge' : lift.up(s) ? lift.strays(s).length > 0 || 'Corridor is clear' : 'Not needed now'), want: (s) => (s.phase === 'land' ? 0.75 : 0.2), run: (u, s) => { if (s.phase === 'land') { s.soft = true; return 'Magpie will catch the legs'; } const L = lift.strays(s).slice(0, 2); for (const q of L) { q.gone = q.cleared = true; u.hit(q); } return 'Strays towed clear'; } },
  ship: { text: () => 'Flies alongside: +45 hull, forgives a gate', ok: (s) => lift.up(s) || 'Only during the ascent', want: (s) => (s.hull < 50 || s.missed >= s.c.miss ? 0.95 : 0.15), run: (u, s) => { s.hull = Math.min(100, s.hull + 45); s.c.miss++; return 'Halcyon alongside'; } },
};
const thr = (s) => s.sats().filter((n) => n.threat), dark = (s) => s.sats().filter((n) => n.off > 0);
const fix = (u, s, n) => { const f = n.threat.kind === 'flare'; n.threat = null; s.saves++; s.score += 10; if (f) n.safe = 1.5; u.hit({ p: n.p }); s.ev('safe', `${n.name} covered`, 'good', n); }, wake = (u, s, n) => { n.off = 0; n.on = true; u.hit({ p: n.p }, 'good'); s.ev('fix', `${n.name} back online`, 'good', n); };
const E2 = {
  sense: { text: (n) => `Early warning: threats run at a third speed for ${sec(n)}`, ok: () => true, want: (s) => (thr(s).length > 1 ? 0.6 : 0.15), run: (u, s, n) => { s.mod.slow = n; return 'Early warning up'; } },
  act: { text: (n) => `Clears ${n === 1 ? 'one threat' : `up to ${n} threats`} from the mesh`, ok: (s) => thr(s).length > 0 || 'No threats right now', want: (s) => clamp(thr(s).length * 0.45, 0, 0.9), run: (u, s, n) => { const L = thr(s).sort((a, b) => a.threat.t - b.threat.t).slice(0, n); for (const q of L) fix(u, s, q); return `${s1(L.length, 'threat')} cleared`; } },
  guard: { text: (n) => `Covers the whole mesh for ${sec(n)}`, ok: () => true, want: (s) => (s.storm ? 0.75 : 0.25), run: (u, s, n) => { u.timer('guard', n); return 'On patrol'; } },
  laser: { text: (n) => `Clears debris and doubles link speed for ${sec(n)}`, ok: () => true, want: (s) => clamp(s.msgs.length / 26, 0.15, 0.7), run: (u, s, n) => { s.mod.fast = n; u.timer('laser', n); return 'Laser links boosted'; } },
  ew: { text: (n) => `Blocks new glitches and flares for ${sec(n)}`, ok: () => true, want: (s) => (s.storm && !(s.storm.warn > 0) ? 0.85 : 0.2), run: (u, s, n) => { s.mod.block = n; return 'Noise filtered out'; } },
  motor: { text: () => 'Cheaper launches: +35 supply', ok: () => true, want: (s) => clamp((40 - s.supply) / 60, 0, 0.6), run: (u, s, n) => { s.supply += 35 * n / 9; return '+35 supply'; } },
  cmd: { text: () => 'Reroutes traffic: every waiting message gets 10 s more', ok: (s) => s.msgs.length > 0 || 'No traffic waiting', want: (s) => clamp(s.msgs.filter((m) => m.life < 6).length * 0.3, 0, 0.9), run: (u, s, n) => { for (const m of s.msgs) m.life += 10; s.mod.fast = Math.max(s.mod.fast || 0, n); return 'Traffic rerouted'; } },
  crew: { text: (n) => `Restarts ${n > 1.3 ? 'three' : 'two'} dark satellites for free`, ok: (s) => dark(s).length > 0 || 'Every satellite is up', want: (s) => clamp(dark(s).length * 0.5, 0, 0.95), run: (u, s, n) => { const L = dark(s).slice(0, n > 1.3 ? 3 : 2); for (const q of L) wake(u, s, q); return `${s1(L.length, 'satellite')} restarted`; } },
  sat: { text: (n) => (n > 1 ? 'Sends one free Halo to an open slot' : 'Sends one free Lantern string'), ok: (s, n) => (n > 1 ? SLOTS.some((q) => !s.used[q.id]) || 'Every Halo slot is taken' : LANES.some((l) => s.canLantern(l.id)) || 'Every lane is full'), want: (s) => (s.sats().length < 9 ? 0.8 : 0.35), run: (u, s, n) => { const k = s.supply; s.supply = 999; let e; if (n > 1) e = s.deployHalo([1, 2, 0, 3].find((i) => !s.used[SLOTS[i].id])); else { const L = LANES.filter((l) => s.canLantern(l.id)).sort((a, b) => s.fill[a.id] - s.fill[b.id])[0]; e = s.deployLantern(L.id); } s.supply = k; return e || (n > 1 ? 'Halo on its way, free' : 'Lantern string on its way, free'); } },
  rocket: { text: () => 'Cargo run: +60 supply', ok: () => true, want: (s) => clamp((60 - s.supply) / 70, 0, 0.75), run: (u, s) => { s.supply += 60; return '+60 supply'; } },
  tug: { text: () => 'Recovers one dark satellite, +20 supply', ok: () => true, want: (s) => (dark(s).length ? 0.7 : 0.15), run: (u, s) => { const d = dark(s)[0]; if (d) wake(u, s, d); s.supply += 20; return d ? `${d.name} recovered` : '+20 supply'; } },
  ship: { text: () => 'Restores every satellite and clears every threat', ok: (s) => thr(s).length + dark(s).length > 0 || 'The mesh is healthy', want: (s) => clamp((thr(s).length + dark(s).length * 1.4) * 0.28, 0, 1), run: (u, s) => { const a = thr(s), b = dark(s); for (const n of a) fix(u, s, n); for (const n of b) wake(u, s, n); return 'The whole mesh is restored'; } },
};
const incoming = (s) => s.junk.filter((j) => j.threat && !j.eaten).map((j) => [s.eta(j) == null ? 40 : s.eta(j), j]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
const push = (u, s, j) => { const d = hyp(j.x, j.z) || 1, sx = j.x / d, sz = j.z / d, v = hyp(j.vx, j.vz) * 0.55, k = j.x * j.vz - j.z * j.vx > 0 ? 1 : -1; j.vx = sx * v * 0.75 - sz * k * v; j.vz = sz * v * 0.75 + sx * k * v; j.threat = false; j.spin *= 2; s.saves++; s.score += 25; u.hit(j); s.ev('save', 'Pushed clear', 'good', j.x, j.z); };
const near = (s, R) => s.frags.filter((f) => f.life > 0 && hyp(f.x, f.z) < R);
const E3 = {
  sense: { text: (n) => `Early track: incoming pieces at half speed for ${sec(n)}`, ok: () => true, want: (s) => clamp(incoming(s).length * 0.35, 0.05, 0.75), run: (u, s, n) => { s.mod.slow = n; return 'Early track'; } },
  act: { text: (n) => `Pushes ${n === 1 ? 'one incoming piece' : `up to ${n} incoming pieces`} off course`, ok: (s) => incoming(s).length > 0 || s.frags.length > 0 || 'Nothing is incoming', want: (s) => clamp(incoming(s).length * 0.5 + (s.frags.length ? 0.2 : 0), 0, 0.95), run: (u, s, n) => { const L = incoming(s).slice(0, n); for (const j of L) push(u, s, j); let k = 0; for (const f of s.frags.slice().sort((a, b) => hyp(a.x, a.z) - hyp(b.x, b.z)).slice(0, n * 7)) { f.life = 0; k++; if (k % 3 === 0) u.hit({ x: f.x, z: f.z }); } return L.length ? `${s1(L.length, 'piece')} pushed clear` : 'Fragments cleared'; } },
  guard: { text: (n) => `Guards the station for ${sec(n)}`, ok: () => true, want: (s) => (s.shower ? 0.8 : incoming(s).length ? 0.5 : 0.1), run: (u, s, n) => { u.timer('guard', n); return 'Guarding Hearth'; } },
  laser: { text: (n) => `Burns fragments and breaks up incoming pieces for ${sec(n)}`, ok: () => true, want: (s) => (s.shower ? 0.9 : incoming(s).length ? 0.55 : 0.1), run: (u, s, n) => { u.timer('laser', n); return 'Laser on station'; } },
  ew: { text: (n) => `Magnetic hold: loose junk stops drifting for ${sec(n)}`, ok: () => true, want: () => 0.3, run: (u, s, n) => { s.mod.hold = n; return 'Junk held in place'; } },
  motor: { text: (n) => `Endless boost and 60% more thrust for ${sec(n)}`, ok: () => true, want: (s) => (s.tow && s.tow.m > 1 ? 0.6 : 0.25), run: (u, s, n) => { s.mod.push = n; return 'Full thrust'; } },
  cmd: { text: (n) => `Flies the tug for you for ${sec(n + 4)}`, ok: () => true, want: () => 0.25, run: (u, s, n) => { s.pilot = {}; s.mod.auto = n + 4; u.timer('auto', n + 4); return 'Autopilot engaged'; } },
  crew: { text: (n) => `Repairs the station: +${Math.round(12 * n)}%`, ok: (s) => s.station < 99.5 || 'Hearth is undamaged', want: (s) => clamp((82 - s.station) / 45, 0, 0.95), run: (u, s, n) => { s.station = Math.min(100, s.station + 12 * n); u.hit({ x: 0, z: 0 }, 'good'); return 'Station repaired'; } },
  sat: { text: (n) => `Longer tether reach for ${sec(n > 1 ? 24 : 15)}`, ok: () => true, want: () => 0.25, run: (u, s, n) => { s.mod.reach = n > 1 ? 24 : 15; return 'Tether range up 60%'; } },
  rocket: { text: () => 'Refuels the tug: full shields and boost', ok: (s) => s.tug.hp < 4 || s.tug.boost < 0.95 || 'The tug is full', want: (s) => clamp((4 - s.tug.hp) * 0.33, 0, 0.95), run: (u, s) => { s.tug.hp = 4; s.tug.boost = 1; s.tug.regen = 0; u.hit({ x: s.tug.x, z: s.tug.z }, 'good'); return 'Tug refueled'; } },
  tug: { text: () => 'A second Magpie hauls one piece to the Kiln', ok: (s) => s.junk.some((j) => !j.threat && !j.eaten && !j.haul && j !== s.tow && j.kind !== 'stage') || 'No loose piece nearby', want: () => 0.6, run: (u, s) => { const j = s.junk.filter((q) => !q.threat && !q.eaten && !q.haul && q !== s.tow && q.kind !== 'stage').sort((a, b) => hyp(a.x - KILN.x, a.z - KILN.z) - hyp(b.x - KILN.x, b.z - KILN.z))[0]; j.haul = 0.01; j.hx = j.x; j.hz = j.z; return 'Second Magpie hauling'; } },
  ship: { text: () => 'Shields the station for 9 s and repairs 20%', ok: () => true, want: (s) => (s.shower && s.station < 60 ? 0.95 : s.station < 50 ? 0.9 : 0.15), run: (u, s) => { s.station = Math.min(100, s.station + 20); s.mod.shield = 9; u.hit({ x: 0, z: 0 }, 'good'); return 'Halcyon is shielding Hearth'; } },
};
const ahead = (s, d = 130) => (s.phase === 'dock' && s.p ? s.rocks.filter((r) => !r.gone && s.p.z - r.z > 3 && s.p.z - r.z < d).sort((a, b) => b.z - a.z) : []);
const E4 = {
  sense: { text: (n) => `Widens the burn window, or freezes wreckage for ${sec(n)}`, ok: (s) => (s.phase === 'wait' ? !s.wideWin || 'Window already widened' : s.phase === 'dock' || 'Not needed now'), want: (s) => (s.phase === 'wait' ? 0.7 : ahead(s).length ? 0.35 : 0.05), run: (u, s, n) => { if (s.phase === 'wait') { s.wideWin = true; s.c.win *= 1.6; return 'Burn window 60% wider'; } s.mod.hold = n; return 'Wreckage holding still'; } },
  act: { text: (n) => `Clears the next ${n === 1 ? 'piece' : n + ' pieces'} of wreckage`, ok: (s) => (s.phase === 'dock' ? ahead(s, 260).length > 0 || 'The way is clear' : 'No wreckage here'), want: (s) => clamp(ahead(s, 60).length * 0.4, 0, 0.9), run: (u, s, n) => { const L = ahead(s, 260).slice(0, n); for (const r of L) { r.gone = true; u.hit(r); } return `${s1(L.length, 'piece')} cleared`; } },
  guard: { text: (n) => `Flies ahead and clears wreckage for ${sec(n)}`, ok: (s) => s.phase === 'dock' || 'Only on the approach', want: (s) => clamp(ahead(s).length * 0.16, 0, 0.7), run: (u, s, n) => { u.timer('guard', n); return 'Flying ahead'; } },
  laser: { text: (n) => `Burns a path through the wreckage for ${sec(n)}`, ok: (s) => (s.phase === 'dock' ? ahead(s, 260).length > 0 || 'The way is clear' : 'No wreckage here'), want: (s) => clamp(ahead(s).length * 0.18, 0, 0.8), run: (u, s, n) => { u.timer('laser', n); return 'Laser ahead'; } },
  ew: { text: (n) => `Calms the Marigold: no venting for ${sec(n)}`, ok: (s) => s.phase === 'dock' || s.phase === 'spin' || 'Not close enough yet', want: (s) => (s.phase === 'spin' ? 0.7 : s.phase === 'dock' && s.p.z < 60 ? 0.55 : 0.1), run: (u, s, n) => { s.mod.still = n; return 'Vents held shut'; } },
  motor: { text: () => '+35 fuel, and more thrust against the spin', ok: (s) => s.phase === 'dock' || s.phase === 'spin' || 'Not needed now', want: (s) => (s.phase === 'spin' ? 0.6 : clamp((40 - s.fuel) / 50, 0, 0.8)), run: (u, s, n) => { s.fuel = Math.min(100, s.fuel + 35); s.mod.push = n; return 'Thrusters topped up'; } },
  cmd: { text: (n) => `Flies the ship for you for ${sec(n)}`, ok: (s) => ['wait', 'dock', 'spin'].includes(s.phase) || 'Nothing to fly', want: (s) => (s.phase === 'dock' && s.p.z < 90 ? 0.45 : 0.25), run: (u, s, n) => { s.mod.auto = n; u.timer('auto', n); return 'Autopilot engaged'; } },
  crew: { text: (n) => `Repairs the ship: +${n > 1.3 ? 2 : 1} hull`, ok: (s) => s.hull < 4 || 'Hull is full', want: (s) => clamp((4 - s.hull) * 0.36, 0, 0.95), run: (u, s, n) => { s.hull = Math.min(4, s.hull + (n > 1.3 ? 2 : 1)); return 'Hull repaired'; } },
  sat: { text: (n) => `Doctor on the line: +${n > 1 ? 16 : 11} s of air`, ok: (s) => s.phase !== 'crew' || 'They are aboard', want: (s) => clamp((60 - s.air) / 60, 0, 0.9), run: (u, s, n) => { s.air += n > 1 ? 16 : 11; return `+${n > 1 ? 16 : 11} s of air`; } },
  rocket: { text: () => 'Sends air tanks: +20 s of air', ok: (s) => s.phase !== 'crew' || 'They are aboard', want: (s) => clamp((75 - s.air) / 60, 0, 0.95), run: (u, s) => { s.air += 20; return '+20 s of air'; } },
  tug: { text: () => 'Grabs the Marigold: a third less spin', ok: (s) => (s.phase === 'dock' || s.phase === 'spin' ? !s.tugged || 'Magpie already has it' : 'Not close enough yet'), want: (s) => (s.phase === 'spin' ? 0.75 : s.phase === 'dock' && s.p.z < 160 ? 0.6 : 0.1), run: (u, s) => { s.tugged = true; if (s.phase === 'spin') s.s.w *= 0.65; s.spin *= 0.65; return 'Magpie is braking the spin'; } },
  ship: { text: () => 'Backup docking ring: +35% tolerance, +1 hull', ok: (s) => (['wait', 'coast', 'dock'].includes(s.phase) ? !s.ring || 'Ring already fitted' : 'Already docked'), want: (s) => (s.phase === 'dock' ? 0.6 : 0.2), run: (u, s) => { s.ring = true; s.c.tolL *= 1.35; s.c.tolV *= 1.35; s.c.tolR *= 1.35; s.hull = Math.min(4, s.hull + 1); return 'Backup ring ready'; } },
};
export const EFFECTS = { s1: E1, s2: E2, s3: E3, s4: E4 };

// ---------------------------------------------------------------- the pool of support points and the timed helpers
export class Support {
  constructor(mission, sim, { mk = () => 1, name = (id) => id, seed = 7 } = {}) {
    this.m = mission; this.sim = sim; this.mk = mk; this.name = name; this.rand = rng(seed); this.max = 6; this.pts = 3; this.cd = {}; this.fx = []; this.run_ = []; this.t = 0; this.used = {}; this.count = 0; this.src = null; this.live = [];
    this.rate = 1 / [9, 10, 11, 12, 13][clamp((sim.pace || 1) - 1, 0, 4)];
  }
  role(id) { return SPEC[id][0]; }
  // timed effects and counts both grow with the upgrade level
  power(id) { const [r, n] = SPEC[id], k = this.mk(id) - 1; if (r === 'act') return n + (n > 1 ? k : k > 1 ? 1 : 0); if (r === 'sat') return n; return n * (1 + 0.2 * k); }
  wait(id) { return Math.max(0, this.cd[id] || 0); }
  card(id) { const [r, , cost] = SPEC[id], e = EFFECTS[this.m][r], n = this.power(id), ok = e.ok(this.sim, n), w = this.wait(id); return { id, name: this.name(id), text: e.text(n), cost, wait: w, why: ok === true ? null : ok || 'Not now', short: this.pts < cost, ready: ok === true && !(w > 0) && this.pts >= cost, want: ok === true ? e.want(this.sim) : 0 }; }
  // the most useful things to call right now
  best(k = 4) { return Object.keys(SPEC).map((id) => this.card(id)).filter((c) => c.why == null && !(c.wait > 0)).map((c) => [c.want - (c.short ? 0.35 : 0) - c.cost * 0.03, c]).sort((a, b) => b[0] - a[0]).slice(0, k).map((q) => q[1]); }
  use(id) {
    const c = this.card(id); if (this.sim.outcome) return { err: 'The mission is over.' }; if (c.wait > 0) return { err: `${c.name} is ready in ${Math.ceil(c.wait)} s` }; if (c.why) return { err: c.why }; if (c.short) return { err: `Needs ${c.cost} support points` };
    this.pts -= c.cost; const [r, , , cd] = SPEC[id]; this.cd[id] = cd * (1 - 0.12 * (this.mk(id) - 1)); this.src = id; this.used[id] = (this.used[id] || 0) + 1; this.count++; const m = this.sim.mod, m0 = Object.assign({}, m), text = EFFECTS[this.m][r].run(this, this.sim, this.power(id)); this.sim.score += 5; for (const k in m) if (k !== 'auto' && m[k] > (m0[k] || 0) + 0.01) this.live = this.live.filter((q) => q.k !== k).concat({ id, k, d: m[k] });
    if (r !== 'act') this.fx.push({ kind: 'wave', id, t: 0, role: r }); return { text, name: c.name, role: r };
  }
  timer(kind, n) { this.run_ = this.run_.filter((q) => !(q.kind === kind && q.id === this.src)); this.run_.push({ kind, id: this.src, t: n, d: n, tick: 0.35 }); }
  hit(p, tone = 'pop') { this.fx.push({ kind: 'hit', id: this.src, p: p.p ? p.p.slice() : { x: p.x, y: p.y, z: p.z }, r: p.r || 0, t: 0, tone, role: SPEC[this.src][0] }); if (this.fx.length > 40) this.fx.shift(); }
  active() { return this.run_; }
  // everything still ticking, for the chips at the side of the screen
  chips() { const m = this.sim.mod, L = this.run_.map((q) => ({ id: q.id, t: q.kind === 'auto' ? m.auto : q.t, d: q.d })); this.live = this.live.filter((q) => m[q.k] > 0); for (const q of this.live) if (!L.some((c) => c.id === q.id)) L.push({ id: q.id, t: m[q.k], d: q.d }); return L; }
  step(dt) {
    this.t += dt; const s = this.sim; if (s.outcome) return; this.pts = Math.min(this.max, this.pts + this.rate * dt); for (const k in this.cd) if (this.cd[k] > 0) this.cd[k] -= dt; for (const f of this.fx) f.t += dt; this.fx = this.fx.filter((f) => f.t < 1.1);
    for (const q of this.run_) { q.t -= dt; q.tick -= dt; if (q.beam) { q.beam.t -= dt; if (q.beam.t <= 0) q.beam = null; } if (q.kind === 'auto' || q.tick > 0) continue; this.src = q.id; q.tick = q.kind === 'laser' ? 0.55 : 1.1; this.work(q); }
    this.run_ = this.run_.filter((q) => q.t > 0 && !(q.kind === 'auto' && !(s.mod.auto > 0)));
  }
  // one beat of a laser or an escort: pick the most pressing thing in this mission and deal with it
  work(q) {
    const s = this.sim, laser = q.kind === 'laser', aim = (p, T = 0.5) => { if (laser) q.beam = { p: p.p ? p.p.slice() : { x: p.x, y: p.y, z: p.z }, o: p, t: T, d: T }; };
    if (this.m === 's1') { const v = Math.max(200, s.vy), t = s.strays.filter((o) => !o.gone && o.y > s.y && o.y - s.y < v * 7).sort((a, b) => a.y - b.y)[0]; if (t) { t.gone = t.cleared = true; aim(t, 0.6); this.hit(t); } }
    else if (this.m === 's2') { const L = thr(s).filter((n) => !laser || n.threat.kind !== 'flare').sort((a, b) => a.threat.t - b.threat.t)[0]; if (L) { aim({ p: L.p }, 0.6); fix(this, s, L); } }
    else if (this.m === 's3') {
      if (laser) { const F = near(s, 190).sort((a, b) => hyp(a.x, a.z) - hyp(b.x, b.z)).slice(0, 7); if (F.length) { for (const f of F) f.life = 0; aim(F[0], 0.45); this.hit({ x: F[0].x, z: F[0].z }); s.score += 3; return; } const j = incoming(s)[0]; if (j) { const e = s.eta(j); if (e != null && e < 16) { aim(j, 0.55); j.heat = (j.heat || 0) + 1; j.vx *= 0.86; j.vz *= 0.86; if (j.heat >= 4) { j.gone = true; j.threat = false; s.saves++; s.score += 25; this.hit(j); s.ev('save', 'Broken up', 'good', j.x, j.z); } } } return; }
      const j = incoming(s)[0], e = j && s.eta(j); if (j && e != null && e < 9) { push(this, s, j); return; } const F = near(s, 230).slice(0, 9); if (F.length) { for (const f of F) f.life = 0; this.hit({ x: F[0].x, z: F[0].z }); }
    } else { const r = ahead(s, laser ? 170 : 90)[0]; if (r) { r.heat = (r.heat || 0) + 1; aim(r, 0.5); if (r.heat >= 2 || !laser) { r.gone = true; this.hit(r); s.score += 5; } } }
  }
}

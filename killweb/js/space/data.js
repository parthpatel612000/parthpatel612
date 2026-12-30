// Kill Web, Space tab: the four missions, the new systems and the campaign rules that tie them to the commander.
// Civil space work: launches, relay networks, debris recovery and crew rescue. The campaign's systems can be called in too (support.js);
// up here they only ever work on debris, weather, glitches, fuel and air.
export const ORBIT = { u: [0.8150063, 0.0436499, -0.5778057], w: [-0.5227455, -0.3748367, -0.7656596], n: [-0.2500037, 0.9260627, -0.2826765], a: 84, b: 34 };
export const D2R = Math.PI / 180;
// latitude and longitude in degrees to a point on the unit planet (y is north)
export const onPlanet = (lat, lon, r = 1) => { const a = lat * D2R, o = lon * D2R; return [Math.cos(a) * Math.cos(o) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(o) * r]; };

export const PACE = [
  { lv: 1, name: 'Cadet', reward: 1, blurb: 'Wide margins. Learn the controls.' },
  { lv: 2, name: 'Pilot', reward: 1.2, blurb: 'Tighter gates and quicker events.' },
  { lv: 3, name: 'Flight lead', reward: 1.4, blurb: 'The missions as designed.' },
  { lv: 4, name: 'Commander', reward: 1.6, blurb: 'Little slack anywhere.' },
  { lv: 5, name: 'Legend', reward: 1.8, blurb: 'Everything at once.' },
];

export const SYSTEMS = [
  { id: 'gannet', name: 'Gannet', kind: 'Reusable rocket', mission: 's1', icon: 'M20 1 C23 4 24 7 24 11 V20 L27 25 H13 L16 20 V11 C16 7 17 4 20 1 Z M16 14 H24 M18 25 V26 M22 25 V26',
    text: 'Two stages. The booster flies itself home to a barge off Port of Merrow, if you can land it.',
    mk: [{ cost: 220, name: 'Stiffened airframe', text: '+15% stress limit in the ascent' }, { cost: 420, name: 'Landing reserve', text: '+25% booster landing fuel' }] },
  { id: 'lantern', name: 'Lantern', kind: 'Relay satellite', mission: 's2', icon: 'M15 9 H25 V17 H15 Z M2 10 H13 V16 H2 Z M27 10 H38 V16 H27 Z M13 13 H15 M25 13 H27 M20 17 V20 M16 23 Q20 18 24 23',
    text: 'Small laser-linked relays flown in strings of three. Lose one and the mesh routes around it.',
    mk: [{ cost: 220, name: 'Wider lasers', text: '+15% link range' }, { cost: 420, name: 'Fast switch', text: '30% faster message handling' }] },
  { id: 'magpie', name: 'Magpie', kind: 'Salvage tug', mission: 's3', icon: 'M14 8 H26 L29 13 L26 18 H14 L11 13 Z M29 11 L36 7 L38 10 M29 15 L36 19 L38 16 M14 8 L10 3 M14 18 L10 23 M20 8 V18',
    text: 'Collects shiny things. A magnetic tether tows dead satellites to the Kiln recycler.',
    mk: [{ cost: 220, name: 'Long tether', text: '+35% grab range' }, { cost: 420, name: 'Second thruster pack', text: '+20% thrust, faster boost recharge' }] },
  { id: 'halcyon', name: 'Halcyon', kind: 'Rescue spaceship', mission: 's4', icon: 'M35 13 L27 7 H14 L9 9 V17 L14 19 H27 Z M27 7 V19 M9 10 L3 6 V20 L9 16 M18 10 H23 M18 16 H23',
    text: 'Crew ship with a powered docking ring. It can match the spin of a tumbling ship and stop it.',
    mk: [{ cost: 220, name: 'Oxygen shuttle', text: '+20 seconds of air for the crew' }, { cost: 420, name: 'Wide docking ring', text: '+25% docking tolerance' }] },
];
export const SYSTEM = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));

export const MISSIONS = [
  { id: 's1', n: 1, name: 'Liftoff', place: 'Merrow Launch Complex', sys: 'gannet', reward: { xp: 320, credits: 200, sp: 1 },
    sum: 'Fly a Gannet rocket through the ascent corridor, put a relay in orbit, then bring the booster home.',
    steps: ['Ascent', 'Staging', 'Orbit burn', 'Booster landing'], win: 'The first Lantern is in orbit.' },
  { id: 's2', n: 2, name: 'Constellation', place: 'Relay shell, 2,300 km', sys: 'lantern', reward: { xp: 360, credits: 220, sp: 1 },
    sum: 'Build a relay mesh that keeps messages moving while satellites glitch and a solar storm rolls through.',
    steps: ['Build the mesh', 'Ride out the storm'], win: 'The mesh holds. Every station is talking.' },
  { id: 's3', n: 3, name: 'Clean Sweep', place: 'Hearth Station, 420 km', sys: 'magpie', reward: { xp: 380, credits: 240, sp: 1 },
    sum: 'Tow dead satellites to the recycler and keep drifting junk off the station while debris showers pass.',
    steps: ['Recover debris', 'Protect Hearth'], win: 'The orbit is clear and Hearth is safe.' },
  { id: 's4', n: 4, name: 'Lifeline', place: 'High orbit, 2,700 km', sys: 'halcyon', reward: { xp: 440, credits: 280, sp: 1 },
    sum: 'Four crew are stranded on the spinning freighter Marigold. Catch it, match its spin, dock and bring them home.',
    steps: ['Transfer', 'Approach and dock', 'Stop the spin'], win: 'All four crew are aboard. Coming home.' },
];
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

const KW = () => (typeof window !== 'undefined' ? window.KW : null);
export const SpaceRules = {
  // the space record lives inside the commander's save, so credits, levels and skill points are shared
  rec(p) { const s = p.space || (p.space = { done: {}, pace: 1, seen: false }); s.done = s.done || {}; const kw = KW(); if (kw && kw.orbitSave) kw.orbitSave(p); s.pace = Math.max(1, Math.min(5, s.pace || 1)); return s; },
  won(p, id) { const d = this.rec(p).done[id]; return !!(d && d.best === 'win'); },
  wins(p) { return MISSIONS.filter((m) => this.won(p, m.id)).length; },
  nextUp(p) { const m = MISSIONS.find((q) => !this.won(p, q.id)); return m ? m.id : null; },
  // upgrade levels are the hangar's: one level per system, used in both games
  mk(p, sys) { return Math.max(1, Math.min(3, (p.mk && p.mk[sys]) || 1)); },
  finish(p, def, sim, pace) {
    const S = this.rec(p), out = sim.outcome || { win: false, reason: 'mission abandoned', t: sim.t }, win = !!out.win;
    const d0 = S.done[def.id], replay = this.won(p, def.id), best0 = (d0 && d0.best === 'win' && d0.pace) || 0;
    const bonus = sim.objectives.filter((o) => o.bonus), bonusMet = win ? bonus.filter((o) => o.state === 'done').length : 0;
    const PQ = PACE[pace - 1] || PACE[0], newLevel = win && pace > best0;
    let xp, credits = 0, sp = 0;
    if (win) { xp = def.reward.xp + 60 * bonusMet; credits = Math.round(def.reward.credits * 1.5) + 60 * bonusMet; sp = (replay ? 0 : def.reward.sp) + Math.max(0, pace - Math.max(1, best0)); }
    else xp = Math.round(def.reward.xp * 0.25);
    if (replay && win && !newLevel) { xp = Math.round(xp * 0.5); credits = Math.round(credits * 0.5); }
    xp = Math.round(xp * PQ.reward); credits = Math.round(credits * PQ.reward);
    const lvl0 = p.level; let ups = 0; const kw = KW();
    p.xp += xp; p.credits += credits; p.sp += sp;
    if (kw) while (p.level < kw.MAX_LEVEL && p.xp >= kw.xpToNext(p.level)) { p.xp -= kw.xpToNext(p.level); p.level++; p.sp++; ups++; }
    p.stats.missions++; p.stats.time += sim.t;
    const rec = d0 || { best: null, bonus: 0, bonusMax: bonus.length, plays: 0, time: null, pace: 0, score: 0 };
    rec.plays++; rec.bonusMax = bonus.length;
    if (win) { rec.best = 'win'; rec.bonus = Math.max(rec.bonus, bonusMet); rec.time = rec.time ? Math.min(rec.time, sim.t) : sim.t; rec.pace = Math.max(rec.pace || 1, pace); rec.score = Math.max(rec.score || 0, Math.round(sim.score || 0)); }
    else if (!rec.best) rec.best = 'lose';
    S.done[def.id] = rec;
    return { win, reason: out.reason, xp, credits, sp, ups, lvl0, replay, newLevel, best0, pace, paceName: PQ.name, bonusMet, bonusMax: bonus.length, all: win && !replay && this.wins(p) === MISSIONS.length };
  },
};
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

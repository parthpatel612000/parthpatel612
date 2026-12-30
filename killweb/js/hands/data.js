// Kill Web: every mission you fly or sail yourself, and the one set of rules that pays for them.
// First-person missions sit in the Land tab, the rest in Sea and Space. All of them share the commander's level, credits, skill points and hangar.
import { MISSIONS as SPACE } from '../space/data.js';

const KW = typeof window !== 'undefined' && window.KW ? window.KW : globalThis.KW;
export const PACE = KW.PACE;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const pad = (n) => String(n).padStart(2, '0');
export const fmtT = (t) => { t = Math.max(0, Math.floor(t)); return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`; };
const clock = (t) => { t = Math.round(t); return `${Math.floor(t / 60)}:${pad(t % 60)}`; };

// the clock is kinder at the lower pace levels
export const LK = [1.25, 1.1, 1, 0.94, 0.88];
export const parOf = (def, lv) => (def.par || 0) * LK[lv - 1];
const under = (sec) => (lv) => `Finish in under ${clock(sec * LK[lv - 1])}`;
const bonus = (...L) => (lv) => L.map((q) => (typeof q === 'function' ? q(lv) : q));

// goals: what has to be done. bonus(pace): two extras that pay more. The missions report on them in this order
const FP = [
  { id: 'f1', n: 1, name: 'First Pack', place: 'Merrow cement works', reward: { xp: 280, credits: 180, sp: 1 }, par: 75, pin: [0.765, 0.69],
    sum: 'Learn the drone. Fourteen gates through a dead factory, up a conveyor and down a cooling tower, then six target drones.',
    steps: ['Fly the line', 'Targets'], goals: ['Fly the line of 14 gates', 'Knock out 6 target drones'], bonus: bonus(under(75), 'Lose no drones') },
  { id: 'f2', n: 2, name: 'Red Line', place: 'Tarn slot canyon', reward: { xp: 320, credits: 200, sp: 1 }, pin: [0.735, 0.4],
    sum: 'Two laps between sandstone walls against five other pilots. Gates top up the battery, so boost out of every corner.',
    steps: ['Lap 1', 'Lap 2'], goals: ['Finish in the top three'], bonus: bonus('Finish first', 'Miss no gates') },
  { id: 'f3', n: 3, name: 'Night Shift', place: 'Port of Merrow', reward: { xp: 380, credits: 240, sp: 1 }, pin: [0.945, 0.742, 1],
    sum: 'Vanta drones are coming in off the water for the port\'s power yards. Four waves, in the rain, between the container stacks.',
    steps: ['Wave 1', 'Wave 2', 'Wave 3', 'Wave 4'], goals: ['Keep a power yard running', 'Beat 4 waves'], bonus: bonus('Keep all 3 yards running', 'Lose 1 drone at most') },
  { id: 'f4', n: 4, name: 'Firebreak', place: 'Calder forest', reward: { xp: 360, credits: 230, sp: 1 }, pin: [0.585, 0.605],
    sum: 'Skim the lake to fill the tank and drop the water on nine fires. Three groups of hikers are somewhere under the smoke.',
    steps: ['Fight the fire', 'Find the hikers'], goals: ['Put out 9 fires', 'Find 3 groups of hikers'], bonus: bonus('Keep the burn under 45%', 'Lose no drones') },
  { id: 'f5', n: 5, name: 'Runaway', place: 'Haven line', reward: { xp: 400, credits: 260, sp: 1 }, pin: [0.885, 0.63, 1],
    sum: 'An empty freight train, with six locks holding its brakes off. Chase it through tunnels and over trestles before the track ends.',
    steps: ['Break the locks', 'Stop the train'], goals: ['Break 6 brake locks', 'Stop the train in time'], bonus: bonus((lv) => `Stop it with ${(2600 - 180 * lv).toLocaleString('en-US')} m to spare`, 'Lose 1 drone at most') },
  { id: 'f6', n: 6, name: 'Inside Run', place: 'Above Ridgeback', reward: { xp: 480, credits: 320, sp: 1 }, par: 150, pin: [0.255, 0.235],
    sum: 'A Vanta carrier above the clouds, with nobody aboard. Break its emitters, fly in through the nose, take out the core and get out through the tail.',
    steps: ['Emitters', 'The way in', 'The core', 'The way out'], goals: ['Break 4 emitters', 'Fly in and break the core', 'Get out through the tail'], bonus: bonus(under(150), 'Lose no drones') },
];
const SEA = [
  { id: 'n1', n: 1, name: 'Harbor Run', place: 'Merrow Harbor', sys: 'petrel', at: [0.6, 0.235], reward: { xp: 340, credits: 210, sp: 1 },
    sum: 'The ferry Primrose has a narrow way out to sea. Keep the black boats off her, clear the mines and move what is sitting in the channel mouth.',
    steps: ['Escort the ferry', 'Open the channel'], goals: ['Bring the Primrose out to sea', 'Sink the gun barge'], bonus: bonus('Keep the ferry above 70%', 'Lose no vessel') },
  { id: 'n2', n: 2, name: 'Silent Strait', place: 'The Cut', sys: 'narwhal', at: [0.335, 0.36], reward: { xp: 380, credits: 240, sp: 1 },
    sum: 'Three listening posts on the bottom of a drowned canyon. Speed makes noise, noise brings hunters, and there are mines on chains between the pillars.',
    steps: ['Listening posts', 'The way out'], goals: ['Sink 3 listening posts', 'Leave by the south end'], bonus: bonus('Raise no alarm', 'Lose no vessel') },
  { id: 'n3', n: 3, name: 'Storm Escort', place: 'Westerly Deep', sys: 'petrel', at: [0.155, 0.6], reward: { xp: 420, credits: 270, sp: 1 },
    sum: 'Four freighters in a full storm at night. Boats on the surface, gnats in the rain and something below. Bring them through to dawn.',
    steps: ['Hold until dawn'], goals: ['Get a freighter to dawn'], bonus: bonus('Bring all 4 through', 'Lose no vessel') },
  { id: 'n4', n: 4, name: 'Under the Ice', place: 'Hollow Sound', sys: 'narwhal', at: [0.795, 0.315], reward: { xp: 420, credits: 270, sp: 1 }, par: 270,
    sum: 'Three hunters under the ice sheet, and only five gaps to breathe through. Ping to find them, but a ping tells them where you are too.',
    steps: ['The pack', 'The Hagfish'], goals: ['Sink 3 hunters', 'Sink the Hagfish'], bonus: bonus(under(270), 'Lose no vessel') },
  { id: 'n5', n: 5, name: 'Mayday', place: 'Calder 7 rig', sys: 'skua', at: [0.79, 0.565], reward: { xp: 400, credits: 260, sp: 1 },
    sum: 'A rig is burning in a rising sea and twelve people are in the water. The Skua has six seats, so make every run count.',
    steps: ['Bring them in'], goals: ['Bring in at least 7 of 12 people'], bonus: bonus('Bring in all 12', 'Lose no boat') },
  { id: 'n6', n: 6, name: 'Leviathan', place: 'The Set', sys: 'petrel', at: [0.52, 0.8], reward: { xp: 520, credits: 360, sp: 1 }, par: 300,
    sum: 'The machine that has been building the black boats is 130 meters long. Fight it on the surface in the Petrel, then follow it down in the Narwhal.',
    steps: ['On the surface', 'In the trench', 'The mouth'], goals: ['Break 4 vents on the surface', 'Break 3 tanks in the trench', 'Break its mouth'], bonus: bonus(under(300), 'Lose no vessel') },
];
const tag = (L, dom, letter, o) => L.map((m) => Object.assign(m, { dom, code: letter + m.n }, o));
// key: where the record sits in the save. tab: the tab the mission belongs to
export const DOMAINS = {
  fp: { key: 'fp', tab: 'land', name: 'First person', kind: 'First-person', missions: tag(FP, 'fp', 'F') },
  sea: { key: 'sea', tab: 'sea', name: 'Sea', kind: 'Sea', missions: tag(SEA, 'sea', 'N') },
  space: { key: 'space', tab: 'space', name: 'Space', kind: 'Space', missions: tag(SPACE, 'space', 'S') },
};
export const MISSIONS = FP.concat(SEA, SPACE);
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const FRAMES = ['sparrow', 'whippet', 'midge', 'mule'], VESSELS = ['petrel', 'narwhal', 'skua'];

export const HandsRules = {
  // each kind of mission keeps its record inside the commander's save, with its own pace level
  rec(p, dom) { const k = DOMAINS[dom].key, s = p[k] || (p[k] = {}); s.done = s.done || {}; s.pace = clamp(s.pace || 1, 1, PACE.length); if (dom === 'space' && KW.orbitSave) KW.orbitSave(p); return s; },
  of(p, id) { return this.rec(p, MISSION[id].dom).done[id]; },
  won(p, id) { const d = this.of(p, id); return !!(d && d.best === 'win'); },
  best(p, id) { const d = this.of(p, id); return (d && d.best === 'win' && (d.pace || 1)) || 0; },
  wins(p, dom) { return DOMAINS[dom].missions.filter((m) => this.won(p, m.id)).length; },
  nextUp(p, dom) { const m = DOMAINS[dom].missions.find((q) => !this.won(p, q.id)); return m ? m.id : null; },
  // the drone picked in the hangar
  frame(p) { return FRAMES.includes(p.frame) ? p.frame : FRAMES[0]; },
  // what you fly or sail in this mission
  craft(p, def) { return def.dom === 'fp' ? this.frame(p) : def.sys; },
  mk(p, id) { return clamp((p.mk && p.mk[id]) || 1, 1, 3); },
  finish(p, def, sim, pace) {
    const S = this.rec(p, def.dom), out = sim.outcome || { win: false, reason: 'mission abandoned', t: sim.t }, win = !!out.win;
    const d0 = S.done[def.id], replay = this.won(p, def.id), best0 = this.best(p, def.id);
    const extra = sim.objectives.filter((o) => o.bonus), bonusMet = win ? extra.filter((o) => o.state === 'done').length : 0;
    const PQ = PACE[pace - 1] || PACE[0], newLevel = win && pace > best0;
    let xp, credits = 0, sp = 0;
    if (win) { xp = def.reward.xp + 60 * bonusMet; credits = Math.round(def.reward.credits * 1.5) + 60 * bonusMet; sp = (replay ? 0 : def.reward.sp) + Math.max(0, pace - Math.max(1, best0)); }
    else xp = Math.round(def.reward.xp * 0.25);
    if (replay && win && !newLevel) { xp = Math.round(xp * 0.5); credits = Math.round(credits * 0.5); }
    xp = Math.round(xp * PQ.reward); credits = Math.round(credits * PQ.reward);
    const lvl0 = p.level; let ups = 0;
    p.xp += xp; p.credits += credits; p.sp += sp;
    while (p.level < KW.MAX_LEVEL && p.xp >= KW.xpToNext(p.level)) { p.xp -= KW.xpToNext(p.level); p.level++; p.sp++; ups++; }
    p.stats.missions++; p.stats.time += sim.t;
    const rec = d0 || { best: null, bonus: 0, bonusMax: extra.length, plays: 0, time: null, pace: 0, score: 0 };
    rec.plays++; rec.bonusMax = extra.length;
    if (win) { rec.best = 'win'; rec.bonus = Math.max(rec.bonus, bonusMet); rec.time = rec.time ? Math.min(rec.time, sim.t) : sim.t; rec.pace = Math.max(rec.pace || 1, pace); rec.score = Math.max(rec.score || 0, Math.round(sim.score || 0)); }
    else if (!rec.best) rec.best = 'lose';
    S.done[def.id] = rec;
    // the service record of whatever you flew
    const cr = this.craft(p, def), sv = p.service[cr] || (p.service[cr] = { sorties: 0, defeated: 0, lost: 0 }), st = sim.stats || {}; sv.sorties++; sv.defeated += st.kills || 0; sv.lost += st.lost || 0;
    return { win, reason: out.reason, note: out.note, xp, credits, sp, ups, lvl0, replay, newLevel, best0, pace, paceName: PQ.name, bonusMet, bonusMax: extra.length, all: win && !replay && this.wins(p, def.dom) === DOMAINS[def.dom].missions.length };
  },
};

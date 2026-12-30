// Kill Web, Space tab: the four missions and the craft made for them. The rules that pay for them are in hands/data.js.
// Civil space work: launches, relay networks, debris recovery and crew rescue. The campaign's systems can be called in too (support.js);
// up here they only ever work on debris, weather, glitches, fuel and air.
export const ORBIT = { u: [0.8150063, 0.0436499, -0.5778057], w: [-0.5227455, -0.3748367, -0.7656596], n: [-0.2500037, 0.9260627, -0.2826765], a: 84, b: 34 };
export const D2R = Math.PI / 180;
// latitude and longitude in degrees to a point on the unit planet (y is north)
export const onPlanet = (lat, lon, r = 1) => { const a = lat * D2R, o = lon * D2R; return [Math.cos(a) * Math.cos(o) * r, Math.sin(a) * r, -Math.cos(a) * Math.sin(o) * r]; };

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
    steps: ['Ascent', 'Staging', 'Orbit burn', 'Booster landing'], goals: ['Fly the ascent corridor', 'Put the relay in orbit'], win: 'The first Lantern is in orbit.' },
  { id: 's2', n: 2, name: 'Constellation', place: 'Relay shell, 2,300 km', sys: 'lantern', reward: { xp: 360, credits: 220, sp: 1 },
    sum: 'Build a relay mesh that keeps messages moving while satellites glitch and a solar storm rolls through.',
    steps: ['Build the mesh', 'Ride out the storm'], goals: ['Deliver messages across the mesh', 'Keep losses low'], win: 'The mesh holds. Every station is talking.' },
  { id: 's3', n: 3, name: 'Clean Sweep', place: 'Hearth Station, 420 km', sys: 'magpie', reward: { xp: 380, credits: 240, sp: 1 },
    sum: 'Tow dead satellites to the recycler and keep drifting junk off the station while debris showers pass.',
    steps: ['Recover debris', 'Protect Hearth'], goals: ['Recycle debris', 'Keep Hearth Station safe'], win: 'The orbit is clear and Hearth is safe.' },
  { id: 's4', n: 4, name: 'Lifeline', place: 'High orbit, 2,700 km', sys: 'halcyon', reward: { xp: 440, credits: 280, sp: 1 },
    sum: 'Four crew are stranded on the spinning freighter Marigold. Catch it, match its spin, dock and bring them home.',
    steps: ['Transfer', 'Approach and dock', 'Stop the spin'], goals: ['Reach the Marigold', 'Dock and stop the spin'], win: 'All four crew are aboard. Coming home.' },
];
export const MISSION = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

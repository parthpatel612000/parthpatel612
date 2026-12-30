/* Kill Web: lasers, satellites, the rocket and the ships, as campaign systems. Extends the data tables and the simulation.
   DOM-free like sim.js, so it runs headless in Node. Every value here is a game value made up for balance. */
(function (KW) {
  'use strict';
  const { UT, WT, PRODUCTS, PRODUCT } = KW;
  const S = KW.Sim.prototype, hyp = Math.hypot, TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
  const dist = (a, b) => hyp(a.x - b.x, a.y - b.y);

  // ---------------------------------------------------------------- units
  Object.assign(UT, {
    sunbird: { kind: 'tower', product: 'sunbird', code: 'LSR', label: 'Sunbird laser', band: 0, hp: 130, cls: 'site', build: 12, energy: 100, beam: { r: 5, dps: 5, drain: 13, regen: 0.8, n: 1 } },
    swift: { kind: 'air', product: 'swift', code: 'SWF', label: 'Swift laser ship', band: 2, hp: 170, cls: 'jet', speed: 720, energy: 130, mesh: 6,
      sens: { gnd: 3, air: [9, 11, 10], id: 5, idRate: 0.5, ir: true }, beam: { r: 4.5, dps: 6, drain: 10, regen: 2.4, n: 1 }, station: 260 },
    lantern: { kind: 'sat', product: 'lantern', code: 'SAT', label: 'Lantern satellite', band: 3, hp: 999, cls: 'sat', mesh: 7, r: 7, life: 80,
      sens: { gnd: 7, air: [7, 7, 7], id: 7, idRate: 0.75, ir: true } },
    halo: { kind: 'sat', product: 'halo', code: 'SAT', label: 'Halo satellite', band: 3, hp: 999, cls: 'sat', life: 90 },
    gannet: { kind: 'sat', product: 'gannet', code: 'RKT', label: 'Gannet cargo rocket', band: 3, hp: 999, cls: 'sat', r: 5 },
    magpie: { kind: 'sat', product: 'magpie', code: 'TUG', label: 'Magpie salvage tug', band: 3, hp: 999, cls: 'sat' },
    halcyon: { kind: 'sat', product: 'halcyon', code: 'SHP', label: 'Halcyon ship', band: 3, hp: 999, cls: 'sat', mesh: 8, r: 4.5, life: 55, energy: 100, beam: { r: 4.5, dps: 5.5, drain: 0, regen: 50, n: 2 },
      sens: { gnd: 4, air: [6, 6, 4], id: 4, idRate: 0.5, ir: true } },
  });
  WT.beam = { name: 'Laser', kind: 'beam', speed: 3.6e6, range: 5, dmg: 1, pk: { fpv: 0.95, uas: 0.9, cm: 0.6 }, bands: [1, 2] };

  // what the bottom bar calls in. cd: seconds before it can be called again
  const CALLS = KW.ORBIT_CALLS = {
    sunbird: { n: 'Sunbird', cost: 40, cd: 0, pick: 'Pick a spot inside the mesh' },
    swift: { n: 'Swift', cost: 55, cd: 130, pick: 'Pick a patrol point' },
    lantern: { n: 'Lantern', cost: 30, cd: 55, pick: 'Pick an area to watch' },
    halo: { n: 'Halo', cost: 40, cd: 160 },
    gannet: { n: 'Gannet', cost: 0, cd: 150, pick: 'Pick a landing point' },
    magpie: { n: 'Magpie', cost: 10, cd: 70 },
    halcyon: { n: 'Halcyon', cost: 70, cd: 220, pick: 'Pick where the ship should hover' },
  };
  KW.ORBIT_HINTS = Object.fromEntries(Object.entries(CALLS).filter(([, c]) => c.pick).map(([k, c]) => [k, c.pick]));

  // ---------------------------------------------------------------- hangar entries. mk text covers both games, because the same craft fly in both
  const add = (p) => { const P = Object.assign({ cat: 'Space', unit: null, slot: 0, unlock: 'm1', src: [] }, p); PRODUCTS.push(P); PRODUCT[P.id] = P; };
  add({ id: 'sunbird', beam: true, name: 'Sunbird', model: 'Laser turret', art: 'laser', icon: 'laser', cost: [440, 840],
    desc: 'A truck-mounted laser that burns down small drones one at a time. It never runs out of rounds, only charge. In space it clears loose debris.',
    real: 'Several armies have tested truck-mounted lasers against small drones.', stats: [['HULL', '130'], ['REACH', '5 km'], ['TARGETS', 'Drones'], ['ROUNDS', 'Charge'], ['LIMIT', '3 at once']],
    mk: [{ dmg: 0.3, text: 'Campaign: +30% burn rate. Space: +20% beam time' }, { dmg: 0.6, energy: 50, max: 1, text: 'Campaign: +60% burn rate, +50 charge, one more turret. Space: +40% beam time' }] });
  add({ id: 'swift', beam: true, name: 'Swift', model: 'Laser escort ship', art: 'swift', icon: 'swift', cost: [480, 900],
    desc: 'A small, quick ship with a laser turret. Give it a patrol point and it burns down drones around it until its station time runs out.',
    real: 'No real craft is a match. It borrows from small winged spaceplanes.', stats: [['HULL', '170'], ['SPEED', '720 km/h'], ['REACH', '4.5 km'], ['RADAR', '11 km'], ['STATION', '4 min']],
    mk: [{ dmg: 0.25, text: 'Campaign: +25% burn rate. Space: +20% beam time' }, { dmg: 0.5, energy: 50, station: 80, speed: 0.15, text: 'Campaign: +50% burn rate, longer patrols. Space: +40% beam time' }] });
  add({ id: 'lantern', name: 'Lantern', model: 'Low-orbit relay satellite', art: 'lantern', icon: 'sat', cost: [440, 840],
    desc: 'Passes over a point you pick. Everything under it is seen, identified and on the mesh, day or night.',
    real: 'Low-orbit relay networks with laser links are in service today.', stats: [['COVERS', '7 km'], ['STAYS', '80 s'], ['MESH', 'Always on'], ['NIGHT', 'Full sight']],
    mk: [{ life: 40, text: 'Campaign: stays 40 s longer. Constellation: +15% link range' }, { life: 40, r: 2, text: 'Campaign: covers 2 km more. Constellation: 30% faster messages' }] });
  add({ id: 'halo', name: 'Halo', model: 'High-orbit satellite', art: 'halo', icon: 'halo', cost: [440, 840],
    desc: 'Links every unit on the map at once. Hostile jamming stops working and tracks identify faster while it is up.',
    real: 'High-orbit communications satellites have been in service since the 1960s.', stats: [['COVERS', 'Whole map'], ['STAYS', '90 s'], ['JAMMING', 'Ignored'], ['ID SPEED', '+60%']],
    mk: [{ life: 45, text: 'Campaign: stays 45 s longer. Space: +20% effect' }, { life: 45, cd: 0.35, text: 'Campaign: back 35% sooner. Space: +40% effect' }] });
  add({ id: 'gannet', name: 'Gannet', model: 'Reusable cargo rocket', art: 'gannet', icon: 'rocket', cost: [440, 840],
    desc: 'Launches from base and lands on its tail where you point. It brings supply and reloads every launcher around it. No cost, only a wait.',
    real: 'Reusable boosters land themselves today. Cargo delivery by rocket is still being studied.', stats: [['SUPPLY', '+45'], ['RELOADS', '5 km'], ['FLIGHT', '16 s'], ['COST', 'Free']],
    mk: [{ sup: 30, text: 'Campaign: +30 supply. Liftoff: +15% stress limit' }, { sup: 30, cd: 0.35, text: 'Campaign: back 35% sooner. Liftoff: +25% landing fuel' }] });
  add({ id: 'magpie', name: 'Magpie', model: 'Salvage tug', art: 'magpie', icon: 'tug', cost: [440, 840],
    desc: 'Collects wrecks. Send it after a raid and it turns every wreck on the map into supply.',
    real: 'Robotic tugs have docked with satellites in orbit. Debris removal is being demonstrated.', stats: [['PAYS', 'By wreck'], ['STAYS', '60 s'], ['COST', '10'], ['RANGE', 'Whole map']],
    mk: [{ salv: 0.4, text: 'Campaign: +40% supply per wreck. Clean Sweep: +35% grab range' }, { salv: 0.8, cd: 0.3, text: 'Campaign: +80% per wreck, back sooner. Clean Sweep: more thrust and boost' }] });
  add({ id: 'halcyon', beam: true, name: 'Halcyon', model: 'Rescue ship', art: 'halcyon', icon: 'ship', cost: [440, 840],
    desc: 'Comes down from orbit and hovers over a point. It repairs everything below it and its two lasers keep small drones off.',
    real: 'No real craft is a match. Crewed capsules and spaceplanes are the closest things flying.', stats: [['REPAIRS', '4.5 km'], ['LASERS', '2'], ['STAYS', '55 s'], ['ARRIVES', '6 s']],
    mk: [{ rep: 0.5, text: 'Campaign: +50% repair. Lifeline: +20 s of air' }, { rep: 0.5, life: 30, cd: 0.25, text: 'Campaign: stays 30 s longer, back sooner. Lifeline: wider docking ring' }] });
  KW.ORBIT_IDS = Object.keys(CALLS);

  // ---------------------------------------------------------------- icons (40 x 26 box)
  KW.ORBIT_ICONS = {
    laser: 'M6 23 H34 M11 23 L14 15 H26 L29 23 M15 15 L17 8 H25 V15 M25 10 L38 3 M25 12 L31 9',
    swift: 'M37 13 L25 9 L16 4 L18 10 L5 9 L3 13 L5 17 L18 16 L16 22 L25 17 Z M25 9 V17',
    sat: 'M15 9 H25 V17 H15 Z M2 10 H13 V16 H2 Z M27 10 H38 V16 H27 Z M13 13 H15 M25 13 H27 M20 17 V20 M16 23 Q20 18 24 23',
    halo: 'M16 9 H24 V17 H16 Z M4 11 H14 V15 H4 Z M26 11 H36 V15 H26 Z M9 5 Q20 -1 31 5 M9 21 Q20 27 31 21 M20 5 V9',
    rocket: 'M20 1 C23 4 24 7 24 11 V20 L27 25 H13 L16 20 V11 C16 7 17 4 20 1 Z M16 14 H24 M18 25 V26 M22 25 V26',
    tug: 'M14 8 H26 L29 13 L26 18 H14 L11 13 Z M29 11 L36 7 L38 10 M29 15 L36 19 L38 16 M14 8 L10 3 M14 18 L10 23 M20 8 V18',
    ship: 'M35 13 L27 7 H14 L9 9 V17 L14 19 H27 Z M27 7 V19 M9 10 L3 6 V20 L9 16 M18 10 H23 M18 16 H23',
  };
  KW.ORBIT_PICON = Object.fromEntries(PRODUCTS.filter((P) => P.cat === 'Space').map((P) => [P.id, P.icon]));

  // one craft, one upgrade level: earlier saves kept a separate level for the Space tab
  KW.orbitSave = (p) => {
    if (!p) return p; p.mk = p.mk || {}; const old = p.space && p.space.mk;
    if (old) { for (const k of Object.keys(old)) p.mk[k] = Math.max(p.mk[k] || 1, old[k] || 1); delete p.space.mk; }
    return p;
  };

  // ---------------------------------------------------------------- setup, costs, templates
  const setup0 = S.setup, step0 = S.step, unit0 = S.unitStep, ai0 = S.aiStep, ew0 = S.ewAt, cost0 = S.costOf, wst0 = S.wstat, wpn0 = S.weaponsOf, fire0 = S.fire, com0 = S.committed, kill0 = S.kill, sense0 = S.senseStep, tpl0 = S.unitTemplate, name0 = S.nameFor;
  S.setup = function (lo) { this.sats = []; this.wrecks = []; this.ocd = {}; this.haloT = 0; this.orbitUsed = {}; setup0.call(this, lo); };
  S.costOf = function (k) { return CALLS[k] ? CALLS[k].cost : cost0.call(this, k); };
  S.nameFor = function (type) { if (!CALLS[type]) return name0.call(this, type); const n = (this.counters[type] = (this.counters[type] || 0) + 1); return CALLS[type].n.toUpperCase() + (type === 'sunbird' ? '-' + n : ''); };
  S.unitTemplate = function (type) {
    const T = tpl0.call(this, type); if (!CALLS[type]) return T;
    const mk = this.mkBonus(type); if (mk.life && T.life) T.life += mk.life;
    if (mk.r) { T.r += mk.r; if (type === 'lantern') { T.mesh += mk.r; T.sens.gnd += mk.r; T.sens.id += mk.r; T.sens.air = T.sens.air.map((v) => v + mk.r); } }
    return T;
  };
  S.wstat = function (k, u) { const w = wst0.call(this, k, u); if (k === 'beam' && u && u.T.beam) { w.range = u.T.beam.r; w.dmg *= u.T.beam.dps * (1 + 0.05 * this.modelLv(u.prod)); } return w; };
  S.weaponsOf = function (u) { if (u.T && u.T.beam && u.T.kind !== 'sat') return u.alive && !u.building ? [{ key: 'beam', n: Math.floor(u.energy / 22) }] : []; return wpn0.call(this, u); };
  S.fire = function (u, w, e) {
    if (w !== 'beam') return fire0.call(this, u, w, e);
    u.burn = [{ id: e.id, man: true }]; this.stats.launches++; this.ev('info', u.name, `Laser on track ${e.trk.no}.`, { kind: 'beam' }); return null;
  };
  S.committed = function (e) { let c = com0.call(this, e); for (const u of this.ents) if (u.alive && u.burn && u.burn.some((b) => b.id === e.id)) c = 1 - (1 - c) * (e.hp > 60 ? 0.6 : 0.08); return c; };
  S.ewAt = function (x, y) { return this.haloT > 0 ? 0 : ew0.call(this, x, y); };
  S.senseStep = function (dt) { if (!(this.haloT > 0)) return sense0.call(this, dt); const m = this.mods, k = m.idRate; m.idRate = k * 1.6; sense0.call(this, dt); m.idRate = k; };
  // craft in orbit are out of reach of anything on the map
  S.aiStep = function (e, dt) { const L = this.sats; if (!L.length) return ai0.call(this, e, dt); for (const s of L) s.alive = false; try { ai0.call(this, e, dt); } finally { for (const s of L) s.alive = !s.gone; } };
  S.kill = function (e, src) { const h = e.side === 'h' && e.alive; kill0.call(this, e, src); if (h) { this.wrecks.push({ x: e.x, y: e.y, v: e.T.value || 5, t: this.t }); if (this.wrecks.length > 60) this.wrecks.shift(); } };

  // same rules as the ground mesh, with satellites as extra roots that are always connected
  S.meshStep = function () {
    const nodes = [], halo = this.haloT > 0, roots = [];
    for (const u of this.ents) {
      if (!u.alive || u.side !== 'f') continue; u.connected = false;
      if (u.T.mesh && !u.building) { u.meshR = u.T.mesh * this.mods.meshR * (1 - 0.5 * this.ewAt(u.x, u.y)); if (u.T.kind === 'sat') { u.meshR = u.T.mesh; u.connected = true; roots.push(u); } else nodes.push(u); }
    }
    const m = this.menace; if (m && m.alive) { m.connected = true; roots.push(m); }
    if (halo && m && m.alive) for (const n of nodes) { n.connected = true; if (n !== m) roots.push(n); }
    const q = roots.slice(); while (q.length) { const a = q.pop(); for (const b of nodes) if (!b.connected && dist(a, b) <= Math.max(a.meshR, a.T.kind === 'sat' ? 0 : b.meshR)) { b.connected = true; q.push(b); } }
    const hubs = nodes.concat(roots.filter((r) => r.T.kind === 'sat'));
    for (const u of this.ents) {
      if (!u.alive || u.side !== 'f') continue; const was = u.inMesh;
      if (u.T.kind === 'site' || u.T.kind === 'sat' || u.isTruck || u.type === 'fury' || (halo && m && m.alive)) { u.inMesh = true; if (!was && this.t > 2 && u.T.kind !== 'site' && u.T.kind !== 'sat') this.ev('info', u.name, 'Back on the mesh.'); continue; }
      let ok = u.connected; if (!ok) for (const n of hubs) if (n.connected && dist(n, u) <= n.meshR) { ok = true; break; } u.inMesh = ok;
      if (was && !ok && this.t > 2) this.ev('warn', u.name, 'Link lost. Holding last task.'); else if (!was && ok && this.t > 2) this.ev('info', u.name, 'Back on the mesh.');
    }
  };

  // ---------------------------------------------------------------- lasers
  const burnable = (sim, u, e, R, man) => e && e.alive && e.side === 'h' && WT.beam.bands.includes(e.band) && WT.beam.pk[e.cls] > 0 && sim.canEngage(e) && (man || !e.hold) && e.trk.det && dist(u, e) <= R;
  S.beamStep = function (u, dt) {
    const B = u.T.beam, st = this.wstat('beam', u); u.burn = (u.burn || []).filter((b) => burnable(this, u, this.byId(b.id), st.range, b.man));
    const auto = this.autonomy !== 'manual' || u.T.kind === 'sat';
    if (auto && u.inMesh && u.burn.length < B.n && u.energy > (u.burn.length ? 4 : 20)) {
      const c = []; for (const e of this.ents) if (burnable(this, u, e, st.range) && !u.burn.some((b) => b.id === e.id)) {
        const taken = this.ents.some((q) => q !== u && q.alive && q.burn && q.burn.some((b) => b.id === e.id)); if (taken && e.hp < 60) continue;
        c.push([dist(u, e) + (taken ? 3 : 0) - (e.cls === 'cm' ? 2 : 0), e]);
      }
      c.sort((a, b) => a[0] - b[0]); for (const [, e] of c) { if (u.burn.length >= B.n) break; u.burn.push({ id: e.id }); }
    }
    if (u.burn.length && u.energy > 0) {
      u.energy = Math.max(0, u.energy - B.drain * dt); u.beaming = this.t;
      for (const b of u.burn) { const e = this.byId(b.id); if (!e) continue; this.damage(e, st.dmg * dt * (e.cls === 'cm' ? 0.8 : 1), { side: 'f', prod: u.prod, w: 'beam', W: WT.beam, type: u.type }); if (!e.alive) { this.stats.intercepts++; this.fxAdd('pop', e.x, e.y, { side: 'f', r: 0.18, dur: 7, band: e.band }); } }
      if (u.energy <= 0) { u.burn = []; if (!u.dryT || this.t - u.dryT > 40) { u.dryT = this.t; this.ev('info', u.name, 'Laser recharging.'); } }
    } else u.energy = Math.min(u.maxEnergy, u.energy + B.regen * dt * this.pace.fd);
  };

  // ---------------------------------------------------------------- each craft
  S.unitStep = function (e, dt) {
    if (e.type === 'sunbird' && e.building) { e.building -= dt * this.pace.fd; if (e.building <= 0) { e.building = 0; this.ev('good', e.name, 'Laser online.'); } return; }
    if (e.T.kind === 'sat') return this.satStep(e, dt);
    unit0.call(this, e, dt);
    if (!e.alive) return;
    if (e.type === 'swift') {
      if (e.mv.mode === 'orbit') { e.station -= dt; if (e.station <= 0) { e.mv = { mode: 'exit', tx: -1.5, ty: this.H * 0.7 }; this.ev('info', e.name, 'Station time up. Heading home.'); } }
      if (e.mv.mode === 'rtb' && this.menace && dist(e, this.menace) < 1.2) { e.alive = false; e.gone = true; return; }
    }
    if (e.T.beam) this.beamStep(e, dt);
  };
  const leave = (e) => { e.alive = false; e.gone = true; };
  S.satStep = function (e, dt) {
    e.age = (e.age || 0) + dt; const px = e.x, py = e.y;
    if (e.type === 'lantern') { const u = e.age / e.T.life; e.x = e.at[0] + e.dir[0] * (u - 0.5) * 5; e.y = e.at[1] + e.dir[1] * (u - 0.5) * 5; e.alt = 5200; e.left = e.T.life - e.age; if (u >= 1) { leave(e); this.ev('info', e.name, 'Pass over. Coverage ended.'); } }
    else if (e.type === 'halo') { e.alt = 8200; e.left = this.haloT; if (this.haloT <= 0) { leave(e); this.ev('info', e.name, 'Below the horizon. Map-wide link ended.'); this.meshStep(); } }
    else if (e.type === 'gannet') this.gannetStep(e, dt);
    else if (e.type === 'magpie') this.magpieStep(e, dt);
    else if (e.type === 'halcyon') {
      const L = e.T.life, a = e.age; e.left = Math.max(0, L + 6 - a); e.alt = a < 6 ? lerp(6500, 760, ease(a / 6)) : a > L + 6 ? lerp(760, 7000, ((a - L - 6) / 5) ** 2) : 760 + Math.sin(a * 0.5) * 25; e.on = a >= 6 && a < L + 6;
      if (a > L + 11) return leave(e);
      if (e.on) {
        const mk = this.mkBonus('halcyon'), k = 0.022 * (1 + (mk.rep || 0)) * dt;
        for (const f of this.ents) if (f.alive && f.side === 'f' && f.T.kind !== 'sat' && !f.building && f.hp < f.maxHp && dist(f, e) <= e.T.r) { const h = Math.min(f.maxHp - f.hp, f.maxHp * k); f.hp += h; f.mendT = this.t; e.fixed = (e.fixed || 0) + h; }
        this.beamStep(e, dt);
      } else if (a >= L + 6 && !e.bye) { e.bye = true; e.burn = []; this.ev('info', e.name, 'Climbing back to orbit.'); }
    }
    if (dt > 0) { e.vx = (e.x - px) / dt; e.vy = (e.y - py) / dt; }
  };
  // up from base, over the top, down on its tail; then it works as a supply point before lifting off again
  const FLY = 16, STAY = 26;
  S.gannetStep = function (e, dt) {
    const a = e.age, u = a / FLY;
    if (u < 1) {
      const k = ease(clamp((u - 0.12) / 0.7, 0, 1)); e.x = lerp(e.from[0], e.at[0], k); e.y = lerp(e.from[1], e.at[1], k);
      e.alt = u < 0.5 ? 4600 * ease(u / 0.5) : 4600 * (1 - ease((u - 0.5) / 0.5)); e.tilt = u < 0.12 || u > 0.82 ? Math.PI / 2 : lerp(Math.PI / 2, 0.25, Math.sin(clamp((u - 0.12) / 0.7, 0, 1) * Math.PI)); e.hdg = Math.atan2(e.at[1] - e.from[1], e.at[0] - e.from[0]); e.flame = u < 0.45 ? 1 : u > 0.76 ? 0.8 : 0;
      return;
    }
    e.x = e.at[0]; e.y = e.at[1]; e.tilt = Math.PI / 2;
    if (!e.down) {
      e.down = true; e.flame = 0; const s = 45 + (this.mkBonus('gannet').sup || 0); this.supply = Math.min(999, this.supply + s); this.fxAdd('fizzle', e.x, e.y, { r: 0.5, dur: 6 }); this.ev('good', e.name, `Landed. +${s} supply, reloading everything within ${e.T.r} km.`); e.tick = 0;
    }
    const b = a - FLY; e.left = Math.max(0, STAY - b);
    if (b < STAY) {
      e.alt = 0; if ((e.tick -= dt) <= 0) {
        e.tick = 6; let n = 0; for (const f of this.ents) { if (!f.alive || f.side !== 'f' || f.T.kind === 'sat' || dist(f, e) > e.T.r) continue;
          if (f.stock != null && f.stock < f.maxStock) { f.stock++; n++; } if (f.maxAmmo) for (const k in f.maxAmmo) if (f.ammo[k] < f.maxAmmo[k]) { f.ammo[k]++; n++; } if (f.maxEnergy && f.energy < f.maxEnergy) { f.energy = Math.min(f.maxEnergy, f.energy + 30); n++; } }
        if (n) this.fxAdd('fizzle', e.x, e.y, { r: 0.2, dur: 3 });
      }
    } else { const k = (b - STAY) / 7; e.flame = 1; e.alt = 5200 * k * k; if (k >= 1) leave(e); }
  };
  S.magpieStep = function (e, dt) {
    e.alt = e.alt == null ? 5200 : e.alt; const life = 60; e.left = Math.max(0, life - e.age);
    const t = e.tgt && this.wrecks.includes(e.tgt) ? e.tgt : null; const out = e.age > life || (!t && !this.wrecks.length);
    if (out) { e.alt += 1400 * dt; e.bye = true; if (e.alt > 6000) { leave(e); this.ev('good', e.name, e.got ? `Salvage run done: ${e.n} wrecks, +${Math.round(e.got)} supply.` : 'Nothing left to collect.'); } return; }
    if (!t) { let b = null, bd = 1e9; for (const w of this.wrecks) { const d = hyp(w.x - e.x, w.y - e.y); if (d < bd) { bd = d; b = w; } } e.tgt = b; e.hold = 0; return; }
    const d = hyp(t.x - e.x, t.y - e.y), v = 0.42 * dt; e.hdg = d > 0.05 ? Math.atan2(t.y - e.y, t.x - e.x) : e.hdg; const low = clamp(d / 2.5, 0, 1); e.alt += (lerp(170, 1100, low) - e.alt) * (1 - Math.exp(-dt * 1.4));
    if (d > v) { e.x += (t.x - e.x) / d * v; e.y += (t.y - e.y) / d * v; return; }
    e.x = t.x; e.y = t.y; e.hold += dt; if (e.hold < 1.6) return;
    const s = Math.max(3, t.v * 0.4) * (1 + (this.mkBonus('magpie').salv || 0)); this.supply = Math.min(999, this.supply + s); e.got = (e.got || 0) + s; e.n = (e.n || 0) + 1; this.wrecks.splice(this.wrecks.indexOf(t), 1); this.fxAdd('fizzle', t.x, t.y, { r: 0.12, dur: 4 }); e.tgt = null;
  };

  S.step = function (dt) {
    if (this.outcome) return; const f = dt * this.pace.fd; for (const k in this.ocd) if (this.ocd[k] > 0) this.ocd[k] -= f;
    if (this.haloT > 0) this.haloT -= dt;
    step0.call(this, dt);
    if (this.sats.length) this.sats = this.sats.filter((s) => !s.gone);
    if (this.wrecks.length && this.t - this.wrecks[0].t > 420) this.wrecks.shift();
  };

  // ---------------------------------------------------------------- orders. Each returns an error string, or null when it is done
  S.orbitWait = function (k) { return Math.max(0, this.ocd[k] || 0); };
  S.orbitUp = function (k) { return k === 'sunbird' ? null : this.ents.find((e) => e.alive && !e.gone && e.type === k) || null; };
  S.cmdOrbit = function (k, x, y) {
    const C = CALLS[k]; if (!C) return 'Not available.'; const mk = this.mkBonus(k), P = C.n;
    if (this.orbitWait(k) > 0) return `${P} ready in ${Math.ceil(this.ocd[k] / this.pace.fd)} s.`;
    const up = this.orbitUp(k);
    if (up && k === 'swift' && up.mv.mode !== 'exit') { const e = this.cmdMove(up, x, y); if (!e) up.cap = [x, y]; return e; }
    if (up) return `${P} is already here.`;
    if (this.supply < C.cost) return `Needs ${C.cost} supply.`;
    if (C.pick) { if (x == null) return 'Pick a point.'; x = clamp(x, 0.4, this.W - 0.4); y = clamp(y, 0.4, this.H - 0.4); }
    const base = this.menace && this.menace.alive ? this.menace : this.sites.find((s) => s.alive); let e;
    if (k === 'sunbird') {
      const L = this.ents.filter((q) => q.alive && q.type === 'sunbird'), max = 3 + (mk.max || 0); if (L.length >= max) return `${max} Sunbirds are already out.`; if (this.terrain.sea(x, y)) return 'It needs dry land.';
      if (L.some((q) => hyp(q.x - x, q.y - y) < 0.7)) return 'Too close to another Sunbird.'; if (!this.ents.some((n) => n.alive && n.side === 'f' && n.connected && n.meshR && hyp(n.x - x, n.y - y) <= n.meshR)) return 'That spot is outside the mesh.';
      e = this.addUnit('sunbird', x, y, { building: UT.sunbird.build }); this.stats.built++; this.ev('info', e.name, 'Setting up.');
    } else if (k === 'swift') { e = this.addUnit('swift', -0.8, this.H * 0.7); e.station = e.T.station; e.mv = { mode: 'goto', tx: x, ty: y, r: 1.8 }; e.cap = [x, y]; this.ev('info', e.name, 'On the way.', { kind: 'launch' }); }
    else if (k === 'magpie') { if (!this.wrecks.length) return 'No wrecks to collect yet.'; e = this.addUnit('magpie', base ? base.x : x || 20, base ? base.y : y || 13); this.ev('info', e.name, `Collecting ${this.wrecks.length} wreck${this.wrecks.length > 1 ? 's' : ''}.`, { kind: 'launch' }); }
    else if (k === 'halo') { this.haloT = UT.halo.life + (mk.life || 0); e = this.addUnit('halo', this.W * 0.5, this.H * 0.42); this.ev('good', e.name, 'Overhead. Every unit is linked and jamming is ignored.'); }
    else if (k === 'lantern') { const a = this.rand() * TAU; e = this.addUnit('lantern', x, y); e.at = [x, y]; e.dir = [Math.cos(a), Math.sin(a)]; e.hdg = a; e.x = x - e.dir[0] * 2.5; e.y = y - e.dir[1] * 2.5; this.ev('good', e.name, 'Passing over. Coverage is live.'); }
    else if (k === 'gannet') { if (!base) return 'No launch site left.'; if (this.terrain.sea(x, y)) return 'It needs dry land to land on.'; e = this.addUnit('gannet', base.x + 0.5, base.y + 0.4); e.from = [e.x, e.y]; e.at = [x, y]; e.alt = 0; e.tilt = Math.PI / 2; this.ev('info', e.name, 'Liftoff.', { kind: 'launch' }); }
    else if (k === 'halcyon') { e = this.addUnit('halcyon', x, y); e.at = [x, y]; e.alt = 6500; e.hdg = -0.6; e.energy = e.maxEnergy; this.ev('good', e.name, 'Coming down.', { kind: 'launch' }); }
    this.supply -= C.cost; this.ocd[k] = C.cd * (1 - (mk.cd || 0)); this.orbitUsed[k] = (this.orbitUsed[k] || 0) + 1;
    if (e && e.T.kind === 'sat') { e.inMesh = true; e.connected = true; this.sats.push(e); }
    this.meshStep(); return null;
  };
  // one line for the asset list and cards
  KW.orbitStatus = (sim, e) => {
    const s = (v) => `${Math.max(0, Math.ceil(v || 0))} s`;
    switch (e.type) {
      case 'sunbird': return e.burn && e.burn.length ? `Burning · ${Math.round(e.energy)}%` : `Charge ${Math.round(100 * e.energy / e.maxEnergy)}%`;
      case 'swift': return `${e.burn && e.burn.length ? 'Burning' : 'Laser ' + Math.round(100 * e.energy / e.maxEnergy) + '%'} · ${s(e.station)}`;
      case 'lantern': return `Watching · ${s(e.left)}`; case 'halo': return `Linking the map · ${s(e.left)}`;
      case 'gannet': return e.down ? `Reloading units · ${s(e.left)}` : 'In flight'; case 'magpie': return e.bye ? 'Leaving' : `Salvaging · +${Math.round(e.got || 0)}`;
      case 'halcyon': return e.on ? `Repairing · ${s(e.left)}` : e.bye ? 'Leaving' : 'Coming down'; default: return '';
    }
  };
})(typeof window !== 'undefined' ? window.KW : globalThis.KW);

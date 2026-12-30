/* Kill Web: the Sunbird laser for the campaign, the space craft that fly in the Space tab, and the choice of which campaign systems deploy.
   Extends the data tables and the simulation. DOM-free like sim.js, so it runs headless in Node. Every value is a game value made up for balance. */
(function (KW) {
  'use strict';
  const { UT, WT, PRODUCTS, PRODUCT } = KW;
  const S = KW.Sim.prototype, hyp = Math.hypot, dist = (a, b) => hyp(a.x - b.x, a.y - b.y);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------------------------------------------------------------- the laser: a truck on the ground, a campaign system like any other
  UT.sunbird = { kind: 'tower', product: 'sunbird', code: 'LSR', label: 'Sunbird laser', band: 0, hp: 130, cls: 'site', build: 12, energy: 100, beam: { r: 5, dps: 5, drain: 13, regen: 0.8, n: 1 } };
  WT.beam = { name: 'Laser', kind: 'beam', speed: 3.6e6, range: 5, dmg: 1, pk: { fpv: 0.95, uas: 0.9, cm: 0.6 }, bands: [1, 2] };
  const LASER = KW.LASER = { n: 'Sunbird', cost: 40, max: 3, pick: 'Pick a spot inside the mesh' };

  // ---------------------------------------------------------------- hangar entries
  const add = (p) => { const P = Object.assign({ unit: null, slot: 0, unlock: 'm1', src: [] }, p); PRODUCTS.push(P); PRODUCT[P.id] = P; };
  add({ id: 'sunbird', cat: 'Act', beam: true, name: 'Sunbird', model: 'Laser truck', art: 'laser', icon: 'laser', cost: [440, 840],
    desc: 'A truck-mounted laser that burns down small drones one at a time. It never runs out of rounds, only charge. In space missions it clears loose debris.',
    real: 'Several armies have tested truck-mounted lasers against small drones.', stats: [['HULL', '130'], ['REACH', '5 km'], ['TARGETS', 'Drones'], ['ROUNDS', 'Charge'], ['LIMIT', '3 at once']],
    mk: [{ dmg: 0.3, text: '+30% burn rate, +20% beam time in space' }, { dmg: 0.6, energy: 50, max: 1, text: '+60% burn rate, +50 charge, one more truck, +40% beam time in space' }] });
  // these six fly in the Space tab only
  const space = (p) => add(Object.assign({ cat: 'Space', cost: [440, 840] }, p));
  space({ id: 'swift', name: 'Swift', model: 'Laser escort ship', art: 'swift', icon: 'swift', desc: 'A small, quick ship with a laser turret. It flies beside whatever you are protecting and burns debris out of the way.', real: 'No real craft is a match. It borrows from small winged spaceplanes.', stats: [['ROLE', 'Escort'], ['BEAM TIME', '16 s'], ['POINTS', '3'], ['BACK IN', '42 s']], mk: [{ text: '+20% beam time, back sooner' }, { text: '+40% beam time, back sooner still' }] });
  space({ id: 'lantern', name: 'Lantern', model: 'Low-orbit relay satellite', art: 'lantern', icon: 'sat', desc: 'Small laser-linked relays flown in strings of three. Lose one and the mesh routes around it.', real: 'Low-orbit relay networks with laser links are in service today.', stats: [['ROLE', 'Relay'], ['FLIES IN', 'Threes'], ['POINTS', '2'], ['BACK IN', '42 s']], mk: [{ text: 'Constellation: +15% link range' }, { text: 'Constellation: 30% faster messages' }] });
  space({ id: 'halo', name: 'Halo', model: 'High-orbit satellite', art: 'halo', icon: 'halo', desc: 'One satellite that sees half the planet. Wide cover for the mesh, and steady tracking for everything else.', real: 'High-orbit communications satellites have been in service since the 1960s.', stats: [['ROLE', 'Wide relay'], ['ORBIT', 'High'], ['POINTS', '3'], ['BACK IN', '60 s']], mk: [{ text: 'Back 12% sooner' }, { text: 'Back 24% sooner' }] });
  space({ id: 'gannet', name: 'Gannet', model: 'Reusable cargo rocket', art: 'gannet', icon: 'rocket', desc: 'Two stages. The booster flies itself home to a barge off Port of Merrow, if you can land it.', real: 'Reusable boosters land themselves today. Cargo delivery by rocket is still being studied.', stats: [['ROLE', 'Launch, cargo'], ['STAGES', '2'], ['POINTS', '2'], ['BACK IN', '50 s']], mk: [{ text: 'Liftoff: +15% stress limit' }, { text: 'Liftoff: +25% landing fuel' }] });
  space({ id: 'magpie', name: 'Magpie', model: 'Salvage tug', art: 'magpie', icon: 'tug', desc: 'Collects shiny things. A magnetic tether tows dead satellites to the Kiln recycler.', real: 'Robotic tugs have docked with satellites in orbit. Debris removal is being demonstrated.', stats: [['ROLE', 'Salvage'], ['TETHER', '78 m'], ['POINTS', '2'], ['BACK IN', '38 s']], mk: [{ text: 'Clean Sweep: +35% grab range' }, { text: 'Clean Sweep: +20% thrust, faster boost recharge' }] });
  space({ id: 'halcyon', name: 'Halcyon', model: 'Rescue ship', art: 'halcyon', icon: 'ship', desc: 'Crew ship with a powered docking ring. It can match the spin of a tumbling ship and stop it.', real: 'No real craft is a match. Crewed capsules and spaceplanes are the closest things flying.', stats: [['ROLE', 'Rescue'], ['CREW', '4 seats'], ['POINTS', '3'], ['BACK IN', '60 s']], mk: [{ text: 'Lifeline: +20 s of air for the crew' }, { text: 'Lifeline: +25% docking tolerance' }] });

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
  KW.ORBIT_PICON = Object.fromEntries(PRODUCTS.filter((P) => P.icon).map((P) => [P.id, P.icon]));

  // one craft, one upgrade level: earlier saves kept a separate level for the Space tab
  KW.orbitSave = (p) => {
    if (!p) return p; p.mk = p.mk || {}; const old = p.space && p.space.mk;
    if (old) { for (const k of Object.keys(old)) p.mk[k] = Math.max(p.mk[k] || 1, old[k] || 1); delete p.space.mk; }
    return p;
  };

  // ---------------------------------------------------------------- which campaign systems deploy. The save keeps the ones switched off, so new systems start switched on
  KW.FIELD = PRODUCTS.filter((P) => P.cat !== 'Space' && P.id !== 'menace').map((P) => P.id);
  KW.sysOn = (p, id) => !(p && p.sysOff && p.sysOff.includes(id));
  KW.sysCount = (p) => KW.FIELD.filter((id) => KW.sysOn(p, id)).length;
  KW.setSys = (p, ids, on) => { const off = new Set((p.sysOff || []).filter((id) => KW.FIELD.includes(id))); for (const id of ids) { if (on) off.delete(id); else off.add(id); } p.sysOff = [...off]; };
  const gone = (sim, id) => (KW.sysOn(sim.prof, id) ? null : `${PRODUCT[id].name} was left out of this mission.`);

  // ---------------------------------------------------------------- the simulation
  const setup0 = S.setup, unit0 = S.unitStep, cost0 = S.costOf, wst0 = S.wstat, wpn0 = S.weaponsOf, fire0 = S.fire, com0 = S.committed, name0 = S.nameFor, build0 = S.cmdBuild, rkt0 = S.cmdRockets, bolt0 = S.cmdBolt;
  S.setup = function (lo) { setup0.call(this, lo); if (!KW.sysOn(this.prof, 'bolt')) for (const u of this.ents) if (u.type === 'team') { u.stock = u.maxStock = 0; u.T.regen = 0; } };
  S.cmdBuild = function (pad) { return gone(this, 'sentry') || build0.call(this, pad); };
  S.cmdRockets = function (x, y) { return gone(this, 'srm') || rkt0.call(this, x, y); };
  S.cmdBolt = function (u, x, y) { return gone(this, 'bolt') || bolt0.call(this, u, x, y); };
  S.costOf = function (k) { return k === 'sunbird' ? LASER.cost : cost0.call(this, k); };
  S.nameFor = function (type) { return type === 'sunbird' ? 'SUNBIRD-' + (this.counters[type] = (this.counters[type] || 0) + 1) : name0.call(this, type); };
  S.wstat = function (k, u) { const w = wst0.call(this, k, u); if (k === 'beam' && u && u.T.beam) { w.range = u.T.beam.r; w.dmg *= u.T.beam.dps * (1 + 0.05 * this.modelLv(u.prod)); } return w; };
  S.weaponsOf = function (u) { return u.T && u.T.beam ? (u.alive && !u.building ? [{ key: 'beam', n: Math.floor(u.energy / 22) }] : []) : wpn0.call(this, u); };
  S.fire = function (u, w, e) { if (w !== 'beam') return fire0.call(this, u, w, e); u.burn = [{ id: e.id, man: true }]; this.stats.launches++; this.ev('info', u.name, `Laser on track ${e.trk.no}.`, { kind: 'beam' }); return null; };
  S.committed = function (e) { let c = com0.call(this, e); for (const u of this.ents) if (u.alive && u.burn && u.burn.some((b) => b.id === e.id)) c = 1 - (1 - c) * (e.hp > 60 ? 0.6 : 0.08); return c; };

  const burnable = (sim, u, e, R, man) => e && e.alive && e.side === 'h' && WT.beam.bands.includes(e.band) && WT.beam.pk[e.cls] > 0 && sim.canEngage(e) && (man || !e.hold) && e.trk.det && dist(u, e) <= R;
  S.beamStep = function (u, dt) {
    const B = u.T.beam, st = this.wstat('beam', u); u.burn = (u.burn || []).filter((b) => burnable(this, u, this.byId(b.id), st.range, b.man));
    if (this.autonomy !== 'manual' && u.inMesh && u.burn.length < B.n && u.energy > (u.burn.length ? 4 : 20)) {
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
  S.unitStep = function (e, dt) {
    if (e.type === 'sunbird' && e.building) { e.building -= dt * this.pace.fd; if (e.building <= 0) { e.building = 0; this.ev('good', e.name, 'Laser online.'); } return; }
    unit0.call(this, e, dt); if (e.alive && e.T.beam) this.beamStep(e, dt);
  };
  S.laserMax = function () { return LASER.max + (this.mkBonus('sunbird').max || 0); };
  S.laserCount = function () { return this.ents.filter((e) => e.alive && e.type === 'sunbird').length; };
  // returns an error string, or null when it is done
  S.cmdLaser = function (x, y) {
    const no = gone(this, 'sunbird'); if (no) return no; if (this.supply < LASER.cost) return `Needs ${LASER.cost} supply.`; const L = this.ents.filter((q) => q.alive && q.type === 'sunbird'), max = this.laserMax();
    x = clamp(x, 0.4, this.W - 0.4); y = clamp(y, 0.4, this.H - 0.4); if (L.length >= max) return `${max} Sunbirds are already out.`; if (this.terrain.sea(x, y)) return 'It needs dry land.'; if (L.some((q) => hyp(q.x - x, q.y - y) < 0.7)) return 'Too close to another Sunbird.';
    if (!this.ents.some((n) => n.alive && n.side === 'f' && n.connected && n.meshR && hyp(n.x - x, n.y - y) <= n.meshR)) return 'That spot is outside the mesh.';
    const e = this.addUnit('sunbird', x, y, { building: UT.sunbird.build }); this.stats.built++; this.supply -= LASER.cost; this.ev('info', e.name, 'Setting up.'); this.meshStep(); return null;
  };
  KW.laserStatus = (sim, e) => (e.building ? `Setting up · ${Math.ceil(e.building)} s` : e.burn && e.burn.length ? `Burning · ${Math.round(e.energy)}%` : `Charge ${Math.round(100 * e.energy / e.maxEnergy)}%`);
})(typeof window !== 'undefined' ? window.KW : globalThis.KW);

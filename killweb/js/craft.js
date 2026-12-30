/* Kill Web: what you fly and sail yourself, as hangar entries. Four first-person drones for the Land tab and three vessels for the Sea tab.
   They never deploy in the command missions. DOM-free like sim.js. Every value is a game value made up for balance. */
(function (KW) {
  'use strict';
  const add = (o) => { const P = Object.assign({ unit: null, slot: 0, unlock: 'm1', src: [], cost: [440, 840] }, o); KW.PRODUCTS.push(P); KW.PRODUCT[P.id] = P; };
  const QUAD = 'Small racing and filming drones are built this way: four motors, a carbon frame and a camera at the front.';
  const drone = (o) => add(Object.assign({ cat: 'Drone', model: 'First-person drone', art: 'fp', icon: 'fpv', real: QUAD, mk: [{ text: '+40% battery, +20% shell, +25% firepower, +5% speed' }, { text: '+60% battery and shell, +75% firepower, +15% speed' }] }, o));
  const dstat = (sp, boost, turn, hull, cell) => [['TOP SPEED', `${sp} km/h`], ['BOOST', `${boost} km/h`], ['TURNING', turn], ['SHELL', String(hull)], ['BATTERY', `${cell}%`]];
  drone({ id: 'sparrow', name: 'Sparrow', desc: 'The all-rounder. Quick enough for the race, tough enough for the port. Start here.', stats: dstat(140, 230, 'Good', 100, 100) });
  drone({ id: 'whippet', name: 'Whippet', desc: 'The fastest in a straight line, with a light shell. Made for the canyon.', stats: dstat(163, 267, 'Fair', 75, 100) });
  drone({ id: 'midge', name: 'Midge', desc: 'Tiny, and turns on the spot. The one to take indoors.', stats: dstat(132, 216, 'Best', 80, 110) });
  drone({ id: 'mule', name: 'Mule', desc: 'A heavy shell and a deep battery. Slow to turn and hard to stop.', stats: dstat(129, 212, 'Slow', 150, 125) });
  const vessel = (o) => add(Object.assign({ cat: 'Vessel', art: 'sea' }, o));
  const MK = [{ text: '+40% hull, +20% damage, +6% speed, one more of each store' }, { text: '+60% hull and damage, +18% speed, three more of each store' }];
  vessel({ id: 'petrel', name: 'Petrel', model: 'Patrol ship', icon: 'patrol', desc: 'A small warship with a deck gun, homing darts for boats and drones, and depth charges for what hides below. The darts and charges reload by themselves.',
    real: 'Navies and coast guards use small patrol ships like this to escort others and watch over harbors.', stats: [['SPEED', '33 kn'], ['BOOST', '52 kn'], ['HULL', '100'], ['DARTS', '6'], ['CHARGES', '4']], mk: MK });
  vessel({ id: 'narwhal', name: 'Narwhal', model: 'Submarine', icon: 'sub', desc: 'Small, quiet and hard to find as long as you go slowly. Torpedoes, a sonar ping that shows what is around you, and noisemakers to throw hunters off.',
    real: 'Submarines do hide by going slowly. Active sonar shows a target and gives away whoever used it.', stats: [['SPEED', '24 kn'], ['BOOST', '41 kn'], ['HULL', '100'], ['TORPEDOES', '4'], ['NOISEMAKERS', '3']], mk: MK });
  vessel({ id: 'skua', name: 'Skua', model: 'Hydrofoil', icon: 'foil', desc: 'Lifts out of the water on its foils and leaves everything behind. A light gun and room for six people.',
    real: 'Hydrofoils carry ferry passengers today. The hull rises clear of the water, so there is less drag.', stats: [['SPEED', '52 kn'], ['BOOST', '80 kn'], ['HULL', '80'], ['GUN', 'Light'], ['SEATS', '6']], mk: MK });

  // icons in the same 40 x 26 box as the rest
  Object.assign(KW.ORBIT_ICONS, {
    fpv: 'M17 8 H23 V18 H17 Z M17 10 L12 7 M23 10 L28 7 M17 16 L12 19 M23 16 L28 19 M10 6 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M30 6 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M10 20 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M30 20 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M20 8 V4',
    patrol: 'M2 16 H38 L33 23 H7 Z M12 16 V10 H23 V16 M17 10 V4 M14 6 H20 M27 16 V13 H31 M31 14 L36 12',
    sub: 'M4 15 C4 11 9 9 13 9 H28 C34 9 38 12 38 15 C38 18 34 21 28 21 H13 C9 21 4 19 4 15 Z M18 9 V4 H24 V9 M21 4 V1 M4 15 L1 10 M4 15 L1 20',
    foil: 'M2 9 H31 L38 6 L33 15 H8 Z M11 9 V5 H21 V9 M12 15 L9 22 M29 15 L32 22 M5 22 H14 M27 22 H36 M1 25 H39',
  });
  for (const P of KW.PRODUCTS) if (P.icon) KW.ORBIT_PICON[P.id] = P.icon;
})(typeof window !== 'undefined' ? window.KW : globalThis.KW);

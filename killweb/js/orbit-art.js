// Kill Web: 3D models for the lasers, satellites, rocket and ships in the campaign and the hangar. Generic shapes of this game's own design,
// 1 unit = 1 m, nose along +x, y up, like the other battlefield models.
import { THREE, ART, ART_FOR } from './world.js';

const PI = Math.PI;
const S = (color, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.12 }, o));
const X = { white: S(0xe4e7e7, { roughness: 0.48 }), dark: S(0x2c3238, { metalness: 0.3 }), grey: S(0x8b949b), gold: S(0xc99a3c, { roughness: 0.38, metalness: 0.5 }), solar: S(0x16306a, { roughness: 0.3, metalness: 0.35, emissive: 0x0a1836 }),
  amber: S(0xf0a22a), teal: S(0x2f9d94), glass: S(0x0f2433, { roughness: 0.12, metalness: 0.5 }), olive: S(0x5d6448, { roughness: 0.85 }), oliveD: S(0x3f4433, { roughness: 0.85 }), rubber: S(0x1c1e20, { roughness: 0.95 }), bell: S(0x4a4d52, { roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide }),
  lens: new THREE.MeshBasicMaterial({ color: 0x7ff3e4, toneMapped: false }), fire: new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), fire2: new THREE.MeshBasicMaterial({ color: 0xff8a3c, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }) };
const at = (geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); return o; };
const box = (w, h, d, m, ...p) => at(new THREE.BoxGeometry(w, h, d), m, ...p);
const cyl = (a, b, h, m, x, y, z, rx, ry, rz, n = 20, open = false) => at(new THREE.CylinderGeometry(a, b, h, n, 1, open), m, x, y, z, rx, ry, rz);
const ball = (r, m, x, y, z) => at(new THREE.SphereGeometry(r, 16, 12), m, x, y, z);
const group = (...c) => { const g = new THREE.Group(); for (const o of c) g.add(o); return g; };
const plate = (pts, h, m) => { const s = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }); g.rotateX(-PI / 2); return new THREE.Mesh(g, m); };
const flame = (r, len) => { const f = group(cyl(r, r * 0.1, len, X.fire, 0, 0, 0, 0, 0, -PI / 2, 14, true), cyl(r * 1.7, r * 0.2, len * 1.5, X.fire2, -len * 0.2, 0, 0, 0, 0, -PI / 2, 14, true)); f.name = 'flame'; return f; };

Object.assign(ART, {
  laser() {
    const g = group(box(7.6, 0.9, 2.7, X.oliveD, 0, 1.25, 0), box(2.1, 1.9, 2.6, X.olive, 2.9, 2.5, 0), box(1.5, 0.7, 2.3, X.glass, 3.35, 2.85, 0), box(4.6, 1.5, 2.6, X.olive, -1.1, 2.3, 0), box(1.0, 1.0, 2.2, X.dark, -3.2, 2.6, 0));
    for (const x of [-2.7, -1.0, 2.7]) for (const z of [-1.35, 1.35]) g.add(cyl(0.72, 0.72, 0.5, X.rubber, x, 0.72, z, PI / 2, 0, 0, 14));
    const t = group(cyl(1.0, 1.2, 0.5, X.dark, 0, 0.2, 0), box(1.6, 1.4, 1.9, X.white, 0, 1.1, 0), cyl(0.62, 0.62, 1.1, X.dark, 1.1, 1.2, 0, 0, 0, PI / 2), cyl(0.5, 0.5, 0.12, X.lens, 1.7, 1.2, 0, 0, 0, PI / 2), box(0.5, 0.5, 0.5, X.grey, 0.5, 2.0, 0.6), cyl(0.16, 0.16, 0.1, X.lens, 0.8, 2.0, 0.6, 0, 0, PI / 2)); t.position.set(-0.9, 3.05, 0); t.rotation.y = 0.5; t.rotation.z = 0.12; t.name = 'turret'; g.add(t);
    return { g, span: 8, px: 17, ground: true };
  },
  swift() {
    const g = group(cyl(0.16, 1.15, 5.2, X.white, 6.4, 0, 0, 0, 0, -PI / 2), cyl(1.15, 1.3, 6.4, X.white, 0.6, 0, 0, 0, 0, -PI / 2), cyl(1.3, 0.9, 2.6, X.dark, -3.9, 0, 0, 0, 0, -PI / 2), ball(0.95, X.glass, 4.0, 0.62, 0));
    const w = plate([[3.4, 0.6], [-2.2, 5.6], [-4.3, 5.8], [-4.0, 0.6]], 0.24, X.white), w2 = plate([[3.4, -0.6], [-2.2, -5.6], [-4.3, -5.8], [-4.0, -0.6]], 0.24, X.white); w.position.y = w2.position.y = -0.3; g.add(w, w2, box(1.7, 0.3, 11.2, X.amber, -3.4, -0.14, 0));
    for (const s of [-1, 1]) { const f = box(2.2, 2.2, 0.2, X.dark, -3.9, 1.1, s * 4.6); f.rotation.x = s * 0.35; g.add(f, cyl(0.62, 0.72, 1.4, X.bell, -5.2, 0, s * 0.85, 0, 0, -PI / 2, 14, true)); }
    g.add(group(ball(0.62, X.dark, 1.4, -1.2, 0), cyl(0.2, 0.24, 1.0, X.grey, 2.0, -1.3, 0, 0, 0, PI / 2), cyl(0.2, 0.2, 0.08, X.lens, 2.55, -1.3, 0, 0, 0, PI / 2)));
    const f = flame(0.62, 5); f.position.set(-8.2, 0, 0); g.add(f); return { g, span: 11.6, px: 44 };
  },
  lantern() {
    const g = group(box(2.4, 1.6, 1.7, X.gold), box(2.5, 0.16, 1.8, X.white, 0, 0.86, 0), box(2.5, 0.16, 1.8, X.dark, 0, -0.86, 0), at(new THREE.SphereGeometry(1.5, 24, 10, 0, PI * 2, 0, PI * 0.36), X.white, 0, -2.0, 0, 0, 0, 0), ball(0.24, X.lens, 0, -1.6, 0));
    for (const s of [-1, 1]) { g.add(box(0.12, 0.12, 1.4, X.grey, 0, 0, s * 1.5)); for (let i = 0; i < 3; i++) g.add(box(2.3, 0.08, 2.5, X.solar, 0, 0, s * (3.5 + i * 2.7))); }
    return { g, span: 19, px: 46 };
  },
  halo() {
    const g = group(box(2.8, 3.2, 2.4, X.gold), box(3.0, 0.2, 2.6, X.white, 0, 1.7, 0), at(new THREE.TorusGeometry(4.4, 0.16, 8, 48), X.white, 0, -0.6, 0, PI / 2, 0, 0), at(new THREE.SphereGeometry(3.0, 24, 10, 0, PI * 2, 0, PI * 0.3), X.white, 0, -4.0, 0), ball(0.4, X.lens, 0, -3.3, 0));
    for (const a of [0, 1, 2]) { const q = a * PI * 2 / 3; g.add(box(3.2, 0.12, 0.12, X.grey, Math.cos(q) * 2.8, -0.6, Math.sin(q) * 2.8, 0, -q, 0)); }
    for (const s of [-1, 1]) { g.add(box(0.16, 0.16, 3.4, X.grey, 0, 0.4, s * 2.8)); for (let i = 0; i < 4; i++) g.add(box(3.6, 0.1, 3.2, X.solar, 0, 0.4, s * (6.2 + i * 3.4))); }
    return { g, span: 36, px: 58 };
  },
  gannet() {
    const g = group(cyl(1.9, 1.9, 24, X.white, 0, 0, 0, 0, 0, -PI / 2, 24), cyl(1.95, 2.05, 3, X.dark, -13, 0, 0, 0, 0, -PI / 2, 24), cyl(1.93, 1.93, 2.4, X.amber, 8, 0, 0, 0, 0, -PI / 2, 24), cyl(0.1, 1.9, 6, X.white, 15, 0, 0, 0, 0, -PI / 2, 24), cyl(1.0, 1.5, 1.8, X.bell, -15, 0, 0, 0, 0, -PI / 2, 18, true));
    for (let i = 0; i < 4; i++) { const p = new THREE.Group(); p.rotation.x = i * PI / 2 + PI / 4; p.add(box(8.2, 0.4, 1.1, X.dark, -13.6, 3.6, 0, 0, 0, 0.98), box(1.5, 1.7, 0.2, X.grey, 11, 2.3, 0)); g.add(p); }
    const f = flame(1.4, 16); f.position.set(-24, 0, 0); g.add(f); const q = group(g); g.position.x = 16.8; return { g: q, span: 34, px: 46 };
  },
  magpie() {
    const g = group(cyl(3.0, 3.3, 7.6, X.white, 0, 0, 0, 0, PI / 8, -PI / 2, 8), cyl(3.36, 3.36, 1.1, X.amber, -2.2, 0, 0, 0, PI / 8, -PI / 2, 8), cyl(2.0, 3.0, 1.6, X.dark, 4.5, 0, 0, 0, PI / 8, -PI / 2, 8), ball(1.5, X.glass, 4.9, 0.9, 0));
    for (const s of [-1, 1]) g.add(cyl(1.0, 1.0, 4.4, X.grey, -1.6, 0.2, s * 4.6, 0, 0, -PI / 2), cyl(0.7, 1.1, 1.4, X.bell, -4.4, 0.2, s * 4.6, 0, 0, -PI / 2, 14, true), box(0.7, 0.6, 2.4, X.dark, -1.2, 0.2, s * 3.3), box(6.4, 0.5, 0.5, X.dark, 6.6, -1.6, s * 1.9, 0, s * 0.2, -0.24), box(2.4, 0.5, 0.5, X.amber, 9.8, -2.9, s * 1.2, 0, s * -0.7, -0.5));
    const f = flame(0.9, 5); f.position.set(-8.4, 0.2, 4.6); g.add(f); const f2 = flame(0.9, 5); f2.position.set(-8.4, 0.2, -4.6); g.add(f2); return { g, span: 13, px: 44 };
  },
  halcyon() {
    const g = group(cyl(4.4, 4.4, 22, X.white, 0, 0, 0, 0, 0, -PI / 2, 28), cyl(4.5, 4.5, 2.2, X.amber, -6, 0, 0, 0, 0, -PI / 2, 28), cyl(1.6, 4.4, 9, X.white, 15.4, 0, 0, 0, 0, -PI / 2, 28), cyl(1.9, 1.9, 1.2, X.dark, 20.2, 0, 0, 0, 0, -PI / 2, 24), cyl(4.5, 3.8, 4, X.dark, -13, 0, 0, 0, 0, -PI / 2, 28), box(6, 1.7, 5.2, X.glass, 12, 2.5, 0, 0, 0, -0.2), box(18, 1.6, 6.4, X.grey, -1, -4.4, 0));
    for (const s of [-1, 1]) {
      const w = plate([[5, s * 3.6], [-6, s * 16], [-13, s * 16.4], [-12, s * 3.6]], 0.6, X.white); w.position.y = -1; g.add(w, box(4.4, 0.7, 6, X.teal, -9.5, -0.6, s * 12.6), cyl(2.3, 2.7, 9, X.grey, -9, 0.2, s * 6.8, 0, 0, -PI / 2, 20), cyl(1.7, 2.6, 2.6, X.bell, -14.6, 0.2, s * 6.8, 0, 0, -PI / 2, 18, true), cyl(1.2, 1.2, 0.7, X.dark, 5, -5.5, s * 2, 0, 0, 0, 16), ball(0.8, X.lens, 5, -6.0, s * 2));
      const f = flame(1.9, 7); f.position.set(-19.6, 0.2, s * 6.8); g.add(f);
    }
    g.add(cyl(2.2, 1.4, 3.2, X.fire2, -5, -6.6, 0, 0, 0, 0, 16, true)); return { g, span: 34, px: 92 };
  },
});
Object.assign(ART_FOR, { sunbird: 'laser', swift: 'swift', lantern: 'lantern', halo: 'halo', gannet: 'gannet', magpie: 'magpie', halcyon: 'halcyon' });

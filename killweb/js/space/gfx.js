// Kill Web, Space tab: the 3D view. A ray-traced planet with air glow, clouds and city lights, a star field, the sun,
// and a foreground scene for ships. Everything drawn here is generated: the maps come from this project's own noise painter.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { ORBIT, D2R, clamp, lerp, smooth, rng } from './data.js';
export { THREE };

const V = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const radial = (stops, s = 128) => { const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); for (const [t, k] of stops) r.addColorStop(t, k); g.fillStyle = r; g.fillRect(0, 0, s, s); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };

const PLANET_FS = /* glsl */`
precision highp float;
varying vec2 vP;
uniform vec3 uCam, uR, uU, uF, uSun, uOu, uOw, uOn; uniform vec2 uTan, uOs; uniform float uPx, uStrip, uDetail, uDim, uLights, uHaze;
uniform sampler2D uDay, uMask, uODay, uOMask;
const float H = 0.0030; const vec3 BETA = vec3(0.040, 0.105, 0.265);
float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec2 gUV(vec3 n){ return vec2(atan(-n.z, n.x) * 0.15915494 + 0.5, asin(clamp(n.y, -1., 1.)) * 0.31830989 + 0.5); }
vec2 sUV(vec3 n){ return vec2(atan(dot(n, uOw), dot(n, uOu)) / uOs.x + 0.5, asin(clamp(dot(n, uOn), -1., 1.)) / uOs.y + 0.5); }
float sW(vec2 s){ return uStrip * smoothstep(0.5, 0.47, abs(s.x - 0.5)) * smoothstep(0.5, 0.42, abs(s.y - 0.5)); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0., 1.); }
void main(){
  vec3 rd = normalize(uF + uR * vP.x * uTan.x + uU * vP.y * uTan.y);
  float b = dot(uCam, rd), cc = dot(uCam, uCam), pm2 = cc - b * b, pm = sqrt(max(pm2, 0.));
  float lim = sqrt(max(cc - 1., 0.)), cover = b < 0. ? clamp((1. - pm) / (uPx * lim) + 0.5, 0., 1.) : 0.;
  float t = -b - sqrt(max(1. - pm2, 0.)); vec3 N = normalize(uCam + rd * t);
  vec2 g = gUV(N), gx = dFdx(g), gy = dFdy(g); gx.x -= floor(gx.x + 0.5); gy.x -= floor(gy.x + 0.5);
  vec2 s = sUV(N), sx = dFdx(s), sy = dFdy(s); sx.x -= floor(sx.x + 0.5); sy.x -= floor(sy.x + 0.5);
  float ch = 22.9; vec3 surf = vec3(0.);
  if (cover > 0.) {
    float mu = dot(N, uSun), w = sW(s);
    vec3 day = textureGrad(uDay, g, gx, gy).rgb, m = textureGrad(uMask, g, gx, gy).rgb;
    vec3 T = normalize(uSun - N * mu + 1e-5), N2 = normalize(N + T * (uDetail > 0. ? 0.0016 : 0.0042));
    float c2 = textureGrad(uMask, gUV(N2), gx, gy).r;
    if (w > 0.001) { vec3 d2 = textureGrad(uODay, s, sx, sy).rgb, m2 = textureGrad(uOMask, s, sx, sy).rgb; float c3 = textureGrad(uOMask, sUV(N2), sx, sy).r; day = mix(day, d2, w); m = mix(m, m2, w); c2 = mix(c2, c3, w); }
    float c = m.r;
    if (uDetail > 0.) { float n = vn(N * 620.) * 0.55 + vn(N * 1500.) * 0.3 + vn(N * 3300.) * 0.15; c = clamp(c + (n - 0.5) * 0.85 * smoothstep(0.02, 0.3, c) * (1.1 - c), 0., 1.); day *= mix(1., 0.66 + 0.68 * n, 1. - m.g * 0.8); c2 = clamp(c2 + (n - 0.5) * 0.2, 0., 1.); }
    float lit = pow(max(mu, 0.), 0.85) * 2.3; vec3 sunC = mix(vec3(1.0, 0.44, 0.16), vec3(1.0, 0.97, 0.93), smoothstep(-0.02, 0.34, mu)); vec3 L = lit * sunC + vec3(0.010, 0.014, 0.024);
    vec3 ground = day * L * (1. - 0.5 * c2 * smoothstep(0., 0.2, mu));
    vec3 hv = normalize(uSun - rd); float nh = max(dot(N, hv), 0.), wet = m.g * (1. - c) * smoothstep(0.0, 0.12, mu);
    ground += sunC * wet * (pow(nh, 220.) * 0.85 + pow(nh, 30.) * 0.10); float fr = pow(1. - max(dot(N, -rd), 0.), 5.); ground += vec3(0.10, 0.20, 0.34) * fr * wet * lit * 0.5;
    float relief = clamp(1. + (c - c2) * 1.5, 0.55, 1.3); vec3 cloud = vec3(0.80, 0.83, 0.87) * L * relief;
    surf = mix(ground, cloud, c * 0.96);
    float nl = smoothstep(0.05, -0.12, mu) * uLights; surf += vec3(1.0, 0.60, 0.24) * (m.b * m.b * 2.6 + m.b * 0.5) * nl * (1. - 0.75 * c);
    float od = ch / ((ch - 1.) * max(dot(N, -rd), 0.) + 1.); vec3 att = exp(-od * BETA * uHaze); vec3 airC = mix(vec3(1.0, 0.42, 0.18), vec3(1.0), smoothstep(-0.08, 0.25, mu));
    surf = surf * att + (1. - att) * airC * smoothstep(-0.16, 0.42, mu) * 1.05;
  }
  // the thin bright line of air above the edge
  vec3 limb = vec3(0.); float la = 0.;
  if (b < 0. && pm < 1.05) {
    vec3 Tp = normalize(uCam - rd * b); float mu = dot(Tp, uSun), hh = max(pm - 1., 0.); float od = 2. * ch * exp(-hh / H); vec3 inn = 1. - exp(-od * BETA * 0.62);
    vec3 airC = mix(vec3(1.0, 0.36, 0.12), vec3(1.0), smoothstep(-0.10, 0.22, mu)); limb = inn * airC * smoothstep(-0.20, 0.34, mu) * 1.25;
    limb += vec3(0.10, 0.42, 0.20) * exp(-pow((hh - 0.0125) / 0.0030, 2.)) * 0.045 * smoothstep(0.15, -0.2, mu);
    la = clamp(max(limb.r, max(limb.g, limb.b)) * 1.1, 0., 1.);
  }
  vec3 col = mix(limb, surf, cover); float a = mix(la, 1., cover);
  col = aces(col * 0.80) * uDim; col = mix(col * 12.92, 1.055 * pow(max(col, 0.0031308), vec3(1. / 2.4)) - 0.055, step(0.0031308, col));
  gl_FragColor = vec4(col, a);
}`;

export class SpaceView {
  constructor(canvas, { low = false, maxDpr = 1.5, renderer = null, aa = !low } = {}) {
    this.low = low; this.own = !renderer;
    const r = this.renderer = renderer || new THREE.WebGLRenderer({ canvas, antialias: aa, powerPreference: 'high-performance', alpha: false });
    if (this.own) { r.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr)); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.outputColorSpace = THREE.SRGBColorSpace; }
    this.bg = new THREE.Scene(); this.scene = new THREE.Scene(); this.bgCam = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
    this.camera = new THREE.PerspectiveCamera(45, 1, 0.5, 9000);
    this.sun = new THREE.Vector3(1, 0.2, 0.4).normalize();         // in the planet's frame
    this.frame = { mode: 'globe', phi: 0, alt: 0.066 };            // globe: scene units are planet radii. orbit: metres, at angle phi along the detailed track
    this.w = 1; this.h = 1; this.dim = 1; this.M = new THREE.Matrix4(); this.tmpQ = new THREE.Quaternion(); this.ready = false; this.t = 0;
    this.texSoft = radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.42)'], [1, 'rgba(255,255,255,0)']]);
    this.texGlow = radial([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,246,225,0.95)'], [0.3, 'rgba(255,214,150,0.35)'], [1, 'rgba(255,170,90,0)']]);
    this.buildSky(); this.buildLights();
  }
  async load(progress = () => {}, strip = false) {
    const L = new THREE.TextureLoader(), an = this.renderer.capabilities.getMaxAnisotropy(), s = this.low ? '_s' : ''; let n = 0; const files = [['day' + s, 1], ['mask' + s, 0]]; if (strip) files.push(['orbit_day', 1], ['orbit_mask', 0]);
    const T = await Promise.all(files.map(([f, srgb]) => new Promise((res, rej) => L.load(`assets/space/${f}.jpg`, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.min(an, this.low ? 4 : 12); if (!f.startsWith('orbit')) t.wrapS = THREE.RepeatWrapping; progress(++n / files.length); res(t); }, undefined, () => rej(new Error('The planet maps did not load.'))))));
    const u = this.pm.uniforms; this.tex = (this.tex || []).concat(T); u.uDay.value = T[0]; u.uMask.value = T[1]; if (strip) { u.uODay.value = T[2]; u.uOMask.value = T[3]; u.uStrip.value = 1; } this.ready = true;
  }
  buildSky() {
    // stars: a scatter plus a dense band
    const R = rng(77), n = this.low ? 2200 : 4200, p = new Float32Array(n * 3), c = new Float32Array(n * 3), z = new Float32Array(n), ax = new THREE.Vector3(0.45, 0.72, -0.52).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax), v = new THREE.Vector3();
    for (let i = 0; i < n; i++) { const band = i > n * 0.42; if (band) { const a = R() * 6.2832, b = (R() + R() + R() - 1.5) * 0.30; v.set(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)).applyQuaternion(q); } else { const y = R() * 2 - 1, a = R() * 6.2832, k = Math.sqrt(1 - y * y); v.set(Math.cos(a) * k, y, Math.sin(a) * k); }
      p.set([v.x * 100, v.y * 100, v.z * 100], i * 3); const m = Math.pow(R(), band ? 5.5 : 3.6), tint = R(); const br = 0.30 + 0.70 * m; c.set([br * (tint > 0.75 ? 1 : 0.86), br * 0.92, br * (tint < 0.4 ? 1 : 0.84)], i * 3); z[i] = 1.5 + 2.2 * m; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('sz', new THREE.BufferAttribute(z, 1));
    this.starMat = new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 }, uA: { value: 1 } }, vertexShader: 'attribute float sz; attribute vec3 color; varying vec3 vC; uniform float uK; void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = sz * uK; }', fragmentShader: 'varying vec3 vC; uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * uA * smoothstep(0.5, 0.2, d), 1.0); }', blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.stars.renderOrder = 0; this.bg.add(this.stars);
    const blank = new THREE.DataTexture(new Uint8Array([8, 16, 28, 255]), 1, 1); blank.needsUpdate = true;
    this.pm = new THREE.ShaderMaterial({ uniforms: { uCam: { value: new THREE.Vector3(0, 0, 3) }, uR: { value: new THREE.Vector3(1, 0, 0) }, uU: { value: new THREE.Vector3(0, 1, 0) }, uF: { value: new THREE.Vector3(0, 0, -1) }, uSun: { value: this.sun }, uTan: { value: new THREE.Vector2(1, 1) }, uPx: { value: 0.001 }, uStrip: { value: 0 }, uDetail: { value: 0 }, uDim: { value: 1 }, uLights: { value: 1 }, uHaze: { value: 0.40 },
      uOu: { value: V(ORBIT.u) }, uOw: { value: V(ORBIT.w) }, uOn: { value: V(ORBIT.n) }, uOs: { value: new THREE.Vector2(ORBIT.a * D2R, ORBIT.b * D2R) }, uDay: { value: blank }, uMask: { value: blank }, uODay: { value: blank }, uOMask: { value: blank } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: PLANET_FS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.pm); this.quad.frustumCulled = false; this.quad.renderOrder = 2; this.bg.add(this.quad);
    const sp = (s, o) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texGlow, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, transparent: true, opacity: o, toneMapped: false })); m.scale.setScalar(s); m.renderOrder = 3; this.bg.add(m); return m; };
    this.sunS = sp(9, 1); this.sunG = sp(60, 0.32);
  }
  buildLights() {
    const S = this.scene; this.key = new THREE.DirectionalLight(0xfff4e4, 3.2); this.key.position.set(1, 1, 1); S.add(this.key); S.add(this.key.target);
    this.bounce = new THREE.HemisphereLight(0x223044, 0x5f8fc4, 0.9); S.add(this.bounce); this.fill = new THREE.AmbientLight(0x9fb4cc, 0.22); S.add(this.fill);
    const pm = new THREE.PMREMGenerator(this.renderer), e = new THREE.Scene(); e.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec3 vP; void main(){ vec3 d = normalize(vP); float h = d.y; vec3 c = mix(vec3(0.015,0.02,0.035), vec3(0.20,0.36,0.58), smoothstep(0.05,-0.35,h)); c = mix(c, vec3(0.5,0.7,0.95), exp(-pow((h+0.06)/0.07,2.0))*0.7); c += vec3(9.0,8.4,7.4)*pow(max(dot(d, normalize(vec3(0.6,0.55,0.5))),0.0), 90.0); gl_FragColor = vec4(c,1.0); }' })));
    this.env = pm.fromScene(e, 0.02).texture; S.environment = this.env; pm.dispose();
  }
  resize(w, h) { this.w = w; this.h = h; if (this.own) this.renderer.setSize(w, h, false); for (const c of [this.camera, this.bgCam]) { c.aspect = w / h; c.updateProjectionMatrix(); } this.starMat.uniforms.uK.value = this.renderer.getPixelRatio() * (h < 520 ? 0.85 : 1); }
  // matrix from the foreground scene's axes to the planet's axes
  frameMatrix() {
    const f = this.frame; if (f.mode === 'globe') { this.M.identity(); return this.M; }
    const u = V(ORBIT.u), w = V(ORBIT.w), n = V(ORBIT.n), c = Math.cos(f.phi), s = Math.sin(f.phi), up = u.clone().multiplyScalar(c).addScaledVector(w, s), fw = w.clone().multiplyScalar(c).addScaledVector(u, -s);
    this.up = up; this.M.makeBasis(n.multiplyScalar(-1), up, fw.multiplyScalar(-1)); return this.M;
  }
  project(p, out = {}) { const v = this._pv || (this._pv = new THREE.Vector3()); v.set(p.x != null ? p.x : p[0], p.y != null ? p.y : p[1], p.z != null ? p.z : p[2]); v.applyMatrix4(this.camera.matrixWorldInverse); out.z = -v.z; const front = v.z < -this.camera.near; v.applyMatrix4(this.camera.projectionMatrix); out.x = (v.x * 0.5 + 0.5) * this.w; out.y = (-v.y * 0.5 + 0.5) * this.h; out.on = front && v.x > -1.15 && v.x < 1.15 && v.y > -1.15 && v.y < 1.15; out.front = front; if (!front) { out.x = this.w - out.x; out.y = this.h - out.y; } return out; }
  // true when the planet hides a point (globe frame)
  hidden(p) { const c = this.camera.position, x = p[0], y = p[1], z = p[2], dx = x - c.x, dy = y - c.y, dz = z - c.z, l2 = dx * dx + dy * dy + dz * dz, t = clamp(-(c.x * dx + c.y * dy + c.z * dz) / l2, 0, 1), qx = c.x + dx * t, qy = c.y + dy * t, qz = c.z + dz * t; return t < 0.999 && qx * qx + qy * qy + qz * qz < 0.995; }
  render(dt = 0) {
    this.t += dt; const cam = this.camera, M = this.frameMatrix(), u = this.pm.uniforms, f = this.frame; cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, R = u.uR.value.set(e[0], e[1], e[2]).normalize().transformDirection(M), U = u.uU.value.set(e[4], e[5], e[6]).normalize().transformDirection(M), F = u.uF.value.set(-e[8], -e[9], -e[10]).normalize().transformDirection(M);
    if (f.mode === 'globe') u.uCam.value.copy(cam.position); else u.uCam.value.copy(this.up).multiplyScalar(1 + f.alt).addScaledVector(new THREE.Vector3(cam.position.x, cam.position.y, cam.position.z).transformDirection(M), cam.position.length() / 6.371e6);
    const ty = Math.tan(cam.fov * D2R / 2); u.uTan.value.set(ty * cam.aspect, ty); u.uPx.value = 2 * ty / (this.h * this.renderer.getPixelRatio()); u.uDetail.value = f.mode === 'orbit' && !this.low ? 1 : 0; u.uDim.value = this.dim; this.pm.uniforms.uSun.value = this.sun;
    this.bgCam.fov = cam.fov; this.bgCam.updateProjectionMatrix(); const m = new THREE.Matrix4().makeBasis(R, U, F.clone().negate()); this.bgCam.quaternion.setFromRotationMatrix(m); this.bgCam.position.set(0, 0, 0); this.bgCam.updateMatrixWorld();
    // the sun: hidden by the planet's edge, and gone on the night side
    const cp = u.uCam.value, bs = cp.dot(this.sun), pm = Math.sqrt(Math.max(0, cp.lengthSq() - bs * bs)); const vis = bs > 0 ? 1 : smooth(0.996, 1.006, pm); this.sunVis = lerp(this.sunVis == null ? vis : this.sunVis, vis, dt ? 1 - Math.exp(-dt * 3) : 1);
    this.sunS.position.copy(this.sun).multiplyScalar(98); this.sunG.position.copy(this.sunS.position); this.sunS.material.opacity = vis; this.sunG.material.opacity = 0.32 * vis; this.sunS.visible = this.sunG.visible = vis > 0.01;
    const inv = this._inv || (this._inv = new THREE.Matrix4()); inv.copy(M).invert(); const sl = this.sun.clone().transformDirection(inv); this.sunLocal = sl; this.key.position.copy(this.key.target.position).addScaledVector(sl, f.mode === 'globe' ? 10 : 2000); this.key.intensity = 3.2 * this.sunVis;
    const dayN = clamp(cp.clone().normalize().dot(this.sun) * 1.6 + 0.25, 0, 1); this.dayN = dayN; this.bounce.intensity = 0.16 + 1.05 * dayN; this.fill.intensity = (this.fillK || 1) * (0.34 - 0.14 * dayN); this.scene.environmentIntensity = 1; if (this.envK !== dayN) { this.envK = dayN; this.scene.traverse((o) => { if (o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = (o.material.userData.env || 1) * (0.25 + 0.75 * dayN); }); }
    const r = this.renderer; r.autoClear = false; r.setRenderTarget(null); r.setClearColor(0x000000, 1); r.clear(); r.render(this.bg, this.bgCam); r.clearDepth(); r.render(this.scene, cam); r.autoClear = true;
  }
  clearScene() { const keep = new Set([this.key, this.key.target, this.bounce, this.fill]); for (const o of this.scene.children.slice()) if (!keep.has(o)) { this.scene.remove(o); disposeTree(o); } }
  dispose() { disposeTree(this.scene); disposeTree(this.bg); for (const t of this.tex || []) t.dispose(); this.env.dispose(); if (this.own) { this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* already gone */ } } }
}
export function disposeTree(root) { root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) { for (const k of ['map', 'normalMap', 'bumpMap', 'emissiveMap', 'roughnessMap']) if (m[k] && !m[k].userData.keep) m[k].dispose(); m.dispose(); } }); }

// one shared cloudlet picture for every smoke particle
let PTEX = null; function puffTex() { if (PTEX) return PTEX; const s = 128, c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'), R = rng(19); for (let i = 0; i < 34; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 34, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = 12 + R() * 20, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(255,255,255,0.20)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, s, s); } PTEX = new THREE.CanvasTexture(c); PTEX.userData.keep = true; return PTEX; }
// soft particles: smoke, thruster puffs, sparks. One draw call each.
export class Puffs {
  constructor(max, { additive = false, soft = 0.12, fog = 0 } = {}) {
    this.max = max; this.i = 0; this.P = Array.from({ length: max }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, r: 1, g: 1, b: 1, a: 1, drag: 0, rise: 0 }));
    const g = this.g = new THREE.BufferGeometry(); this.pos = new Float32Array(max * 3); { const r = new Float32Array(max); for (let i = 0; i < max; i++) r[i] = Math.random() * 6.283; g.setAttribute('pr', new THREE.BufferAttribute(r, 1)); } this.col = new Float32Array(max * 4); this.sz = new Float32Array(max); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('pc', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('sz', new THREE.BufferAttribute(this.sz, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uS: { value: 800 }, uX: { value: puffTex() } }, vertexShader: 'attribute vec4 pc; attribute float sz, pr; varying vec4 vC; varying vec2 vR; uniform float uS; void main(){ vC = pc; vR = vec2(cos(pr), sin(pr)); vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(sz * uS / max(0.001, -mv.z), 0.0, 900.0); }',
      fragmentShader: additive ? 'varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 1.7) * vC.a; gl_FragColor = vec4(vC.rgb * a, a); }' : 'varying vec4 vC; varying vec2 vR; uniform sampler2D uX; void main(){ vec2 p = gl_PointCoord - 0.5; vec2 q = vec2(p.x * vR.x - p.y * vR.y, p.x * vR.y + p.y * vR.x); float d = length(p) * 2.0; float a = texture2D(uX, q + 0.5).a * smoothstep(1.0, 0.7, d) * vC.a; float sh = 0.84 + 0.28 * (0.5 - p.y); gl_FragColor = vec4(vC.rgb * sh, a); }',
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 6 : 5;
  }
  add(o) { const p = this.P[this.i]; this.i = (this.i + 1) % this.max; p.drag = 0; p.rise = 0; Object.assign(p, o); p.max = p.life; return p; }
  update(dt, view) { this.mat.uniforms.uS.value = view.h * view.renderer.getPixelRatio() / (2 * Math.tan(view.camera.fov * D2R / 2)); for (let i = 0; i < this.max; i++) { const p = this.P[i], j = i * 4; if (p.life <= 0) { this.sz[i] = 0; this.col[j + 3] = 0; continue; } p.life -= dt; const u = 1 - Math.max(0, p.life) / p.max, k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.rise * dt; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.sz[i] = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)); this.col[j] = p.r; this.col[j + 1] = p.g; this.col[j + 2] = p.b; this.col[j + 3] = p.a * Math.min(1, u * 9 + 0.15) * (1 - u); } this.g.attributes.position.needsUpdate = this.g.attributes.pc.needsUpdate = this.g.attributes.sz.needsUpdate = true; }
  clear() { for (const p of this.P) p.life = 0; }
}

// an engine plume: nested glowing cones pointing down -y from the nozzle
export function plume(len, rad, { vac = false } = {}) {
  const g = new THREE.Group(), mats = []; const mk = (L, r0, r1, c0, c1, pow, gain) => { const geo = new THREE.CylinderGeometry(1, 1, 1, 28, 18, true); geo.translate(0, -0.5, 0); const m = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uP: { value: 0 }, uL: { value: L }, uR0: { value: r0 }, uR1: { value: r1 }, uC0: { value: new THREE.Color(c0) }, uC1: { value: new THREE.Color(c1) }, uG: { value: gain }, uPow: { value: pow } },
    vertexShader: 'uniform float uT,uP,uL,uR0,uR1; varying float vU; varying vec3 vN, vV; void main(){ float u = -position.y; vU = u; float w = 1.0 + 0.05 * sin(u * 26.0 - uT * 44.0) * u; float r = mix(uR0, uR1, pow(u, 0.72)) * w; vec3 p = vec3(position.x * r, position.y * uL * (0.35 + 0.65 * uP), position.z * r); vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * vec3(position.x, 0.12, position.z)); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform vec3 uC0,uC1; uniform float uG,uP,uT,uPow; varying float vU; varying vec3 vN, vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, uPow) * pow(1.0 - vU, 1.35) * smoothstep(0.0, 0.03, vU); float d = 0.86 + 0.14 * sin(vU * 40.0 - uT * 60.0); vec3 c = mix(uC0, uC1, smoothstep(0.0, 0.55, vU)); gl_FragColor = vec4(c * a * d * uG * uP, 1.0); }', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); mats.push(m); const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.renderOrder = 7; g.add(q); };
  if (vac) { mk(len, rad * 0.9, rad * 4.4, '#bcd8ff', '#3d6cc8', 1.3, 0.55); mk(len * 0.5, rad * 0.7, rad * 1.7, '#f3f8ff', '#7fb0ff', 1.6, 1.0); }
  else { mk(len, rad * 1.05, rad * 1.9, '#ffb060', '#ff5a18', 1.2, 0.85); mk(len * 0.62, rad * 0.8, rad * 0.9, '#fff2cf', '#ffa23c', 1.7, 1.5); mk(len * 0.24, rad * 0.62, rad * 0.4, '#ffffff', '#ffe9b0', 1.8, 1.7); }
  g.userData.set = (p, t) => { g.visible = p > 0.02; for (const m of mats) { m.uniforms.uP.value = p; m.uniforms.uT.value = t; } }; g.userData.widen = (k) => { mats.forEach((m) => { if (!m.userData.r1) { m.userData.r1 = m.uniforms.uR1.value; m.userData.L = m.uniforms.uL.value; } m.uniforms.uR1.value = m.userData.r1 * (1 + k * 2.6); m.uniforms.uL.value = m.userData.L * (1 + k * 0.5); }); }; g.userData.set(0, 0); return g;
}
export { clamp, lerp, smooth, V };

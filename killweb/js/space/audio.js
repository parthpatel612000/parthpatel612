// Kill Web, Space tab: sound. Built on the game's own synthesizer, so nothing is downloaded.
export class SpaceAudio {
  constructor(a) { this.a = a; this.n = null; this.lvl = 0; }
  get ok() { return !!this.a.ctx; }
  start(id) {
    const a = this.a; a.start(); if (!a.ctx) return; this.stop(); const c = a.ctx, out = c.createGain(); out.gain.value = 1; out.connect(a.sfx);
    // engine: filtered noise plus a low growl, silent until engine() raises it
    const s = c.createBufferSource(); s.buffer = a.noiseBuf; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 0.6; const g = c.createGain(); g.gain.value = 0.0001; s.connect(f); f.connect(g); g.connect(out);
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 41; const of = c.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 120; const og = c.createGain(); og.gain.value = 0.0001; o.connect(of); of.connect(og); og.connect(out); s.start(); o.start();
    // cabin tone for the flights in orbit
    const h = c.createOscillator(); h.type = 'sine'; h.frequency.value = id === 's2' ? 74 : 62; const hg = c.createGain(); hg.gain.value = id === 's1' ? 0.0001 : 0.03; h.connect(hg); hg.connect(a.amb); h.start(); this.n = { s, f, g, o, of, og, out, h, hg };
  }
  engine(k, bright = 0.5) { const n = this.n; if (!n || !this.ok) return; const t = this.a.ctx.currentTime; n.g.gain.setTargetAtTime(0.0001 + k * 0.34, t, 0.07); n.og.gain.setTargetAtTime(0.0001 + k * 0.13, t, 0.09); n.f.frequency.setTargetAtTime(140 + bright * 900 * (0.4 + 0.6 * k), t, 0.1); }
  pause(on) { const n = this.n; if (!n) return; n.out.gain.setTargetAtTime(on ? 0 : 1, this.a.ctx.currentTime, 0.05); }
  stop() { const n = this.n; if (!n) return; for (const k of ['s', 'o', 'h']) try { n[k].stop(); } catch (e) { /* stopped */ } try { n.out.disconnect(); n.hg.disconnect(); } catch (e) { /* gone */ } this.n = null; }
  blip(f = 880, g = 0.05, d = 0.07) { const a = this.a; if (!a.ok('sb' + Math.round(f / 60), 45)) return; a.tone(f, d, { gain: g }); }
  gate(perfect) { const a = this.a; if (!a.ok('gate', 60)) return; a.tone(perfect ? 988 : 740, 0.12, { gain: 0.09, type: 'triangle' }); if (perfect) a.tone(1480, 0.2, { gain: 0.07, delay: 0.07, type: 'triangle' }); }
  thunk(k = 1) { const a = this.a; if (!a.ok('th', 90)) return; a.noise(0.22, { gain: 0.32 * k, type: 'lowpass', f: 420, f2: 70 }); a.tone(96, 0.24, { gain: 0.22 * k, f2: 44 }); }
  puff(k = 1) { const a = this.a; if (!a.ok('pf', 120)) return; a.noise(0.13, { gain: 0.05 * k, type: 'highpass', f: 2400, q: 0.5 }); }
  zap() { const a = this.a; if (!a.ok('zp', 90)) return; a.tone(220, 0.28, { type: 'sawtooth', gain: 0.045, f2: 660 }); a.tone(660, 0.2, { gain: 0.06, delay: 0.12, f2: 990 }); }
  eat(n = 1) { const a = this.a; if (!a.ok('et', 120)) return; const b = 392 * Math.pow(1.122, Math.min(8, n - 1)); a.noise(0.5, { gain: 0.10, type: 'bandpass', f: 300, f2: 1600, q: 1.4 }); [1, 1.26, 1.5].forEach((m, i) => a.tone(b * m, 0.35, { type: 'triangle', gain: 0.07, delay: 0.08 + i * 0.07 })); }
  hit(k = 1) { this.a.boom(0.5 * k); }
  tick(f = 1200) { const a = this.a; if (!a.ok('tk', 60)) return; a.tone(f, 0.03, { gain: 0.05, type: 'square' }); }
  alarm() { this.a.warn(); } good() { this.a.good(); } ping() { this.a.ping(); } bad() { this.a.error(); } boom(k) { this.a.boom(k); } radio() { this.a.radio(); }
}

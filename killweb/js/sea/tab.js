// Kill Web: the Sea tab. A chart of the Merrow Sea with the six missions on it, and the mission card beside it.
import { App, esc } from '../app.js';
import { DOMAINS, MISSION, HandsRules, clamp } from '../hands/data.js';
import { strip, card, bind, handsList, reveal, foot } from '../hands/side.js';
import { drawChart } from './chart.js';

const $ = (id) => document.getElementById(id), L = DOMAINS.sea.missions;

export class SeaTab {
  constructor() { this.sel = null; }
  get p() { return App.profile; }
  open() { this.sel = this.sel || HandsRules.nextUp(this.p, 'sea') || 'n1'; this.side(); this.pins(); this.chart(); if (!this.ro) { this.ro = new ResizeObserver(() => { if (App.screen === 'sea') this.chart(); }); this.ro.observe($('seView')); } if (document.fonts && !this.fonts) { this.fonts = true; document.fonts.ready.then(() => { this.size = null; if (App.screen === 'sea') this.chart(); }); } }
  onScreen() {}
  select(id) { this.sel = id; App.audio.ui(); this.side(); reveal($('seSide')); this.pins(); this.place(); }
  side() {
    const p = this.p, m = MISSION[this.sel], el = $('seSide'), top = el.scrollTop; $('seProg').textContent = `${HandsRules.wins(p, 'sea')} of ${L.length} missions won`; el.innerHTML = strip(p) + card(p, m) + handsList(p, 'sea', 'MISSIONS', m.id) + foot; el.scrollTop = top; bind(el, p, m, () => this.side()); el.querySelectorAll('[data-sm]').forEach((b) => { b.onclick = () => this.select(b.dataset.sm); });
  }
  pins() { const w = $('sePins'), p = this.p; w.innerHTML = L.map((m) => `<button class="sp-pin ${HandsRules.won(p, m.id) ? 'won' : ''} ${m.id === this.sel ? 'sel' : ''}" type="button" data-pin="${m.id}" aria-label="Sea mission ${m.n}, ${esc(m.name)}"><span class="n">${m.n}</span><span class="l"><b>${esc(m.name.toUpperCase())}</b><span>${esc(m.place)}</span></span></button>`).join(''); w.querySelectorAll('[data-pin]').forEach((b) => { b.onclick = () => this.select(b.dataset.pin); }); }
  // the chart is drawn once for each size of the window
  chart() { const r = $('seView').getBoundingClientRect(); if (r.width < 60 || r.height < 60) return; const k = `${Math.round(r.width)}x${Math.round(r.height)}`; if (this.size !== k) { this.size = k; this.W = r.width; this.H = r.height; this.at = drawChart($('seChart'), r.width, r.height, Math.min(2, window.devicePixelRatio || 1), L); } this.place(); }
  place() { if (this.at) $('sePins').querySelectorAll('[data-pin]').forEach((b) => { const m = MISSION[b.dataset.pin], q = this.at(...m.at), x = clamp(q[0], 24, this.W - 24), y = clamp(q[1], 24, this.H - 40); b.style.transform = `translate(${x.toFixed(1)}px, ${(y - 13).toFixed(1)}px)`; b.classList.toggle('flip', x > this.W - 178); b.style.zIndex = m.id === this.sel ? 3 : 1; }); }
}

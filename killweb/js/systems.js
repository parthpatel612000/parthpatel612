// Kill Web: the Systems list on the mission cards and in the briefing. Pick what deploys, or keep all of it. The same choice says what can be called in on land and at sea.
import { App, icon, esc } from './app.js';

const KW = window.KW, GROUPS = [['Sense', 'SENSE'], ['Act', 'ACT'], ['Arsenal', 'ARSENAL']];
const label = (p) => { const n = KW.sysCount(p), all = KW.FIELD.length; return n === all ? 'All systems' : n === 0 ? 'Command node only' : `${n} of ${all} systems`; };

export const SysMenu = {
  html(p, title = 'SYSTEMS') { return `<div class="sysd"><span class="lbl">${title}</span><button type="button" class="sysd-b" aria-haspopup="true" aria-expanded="false"><span class="sysd-t">${esc(label(p))}</span><svg width="11" height="7" viewBox="0 0 11 7" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M1 1 L5.5 5.5 L10 1"/></svg></button></div>`; },
  // def: the mission, for the suggested marks. onChange runs after every change
  bind(root, p, def, onChange) {
    const w = root && root.querySelector('.sysd'); if (!w) return; const b = w.querySelector('.sysd-b'); let list = null;
    const close = (focus) => { if (!list) return; list.remove(); list = null; b.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out, true); window.removeEventListener('resize', close); if (focus) b.focus({ preventScroll: true }); };
    const out = (e) => { if (!list || list.contains(e.target) || w.contains(e.target)) return; close(); };
    const paint = () => { if (!list) return; const n = KW.sysCount(p), all = KW.FIELD.length, A = list.querySelector('[data-all]'); A.checked = n === all; A.indeterminate = n > 0 && n < all; list.querySelectorAll('[data-s]').forEach((c) => { c.checked = KW.sysOn(p, c.dataset.s); }); list.querySelector('.sysd-n').textContent = label(p); };
    const changed = () => { App.save(); App.audio.ui(); w.querySelector('.sysd-t').textContent = label(p); paint(); if (onChange) onChange(); };
    const open = () => {
      const tip = new Set(def && def.forced ? def.forced : []), row = (P) => `<label class="sr"><input type="checkbox" data-s="${P.id}">${icon(P.id, 30, 20, '#d3dce3')}<span class="n"><b>${esc(P.name)}</b><small>${esc(P.model)}</small></span>${tip.has(P.id) ? '<span class="tagb">SUGGESTED</span>' : ''}</label>`;
      list = document.createElement('div'); list.className = 'sysd-l panel'; list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Systems to deploy');
      list.innerHTML = `<label class="sr all"><input type="checkbox" data-all><span class="n"><b>All systems</b><small>Deploy everything</small></span></label><div class="sysd-s">${GROUPS.map(([c, n]) => `<span class="lbl g">${n}</span>` + KW.PRODUCTS.filter((P) => P.cat === c && KW.FIELD.includes(P.id)).map(row).join('')).join('')}</div><div class="sysd-f"><span class="sysd-n"></span><button type="button" class="btn xs" data-done>Done</button></div>`;
      document.body.append(list); const r = b.getBoundingClientRect(), W = Math.min(330, window.innerWidth - 20), below = window.innerHeight - r.bottom - 12, above = r.top - 12, up = below < 300 && above > below; list.style.width = W + 'px'; list.style.left = Math.max(10, Math.min(window.innerWidth - W - 10, r.left)) + 'px';
      if (Math.max(below, above) < 230) { list.style.top = '8px'; list.style.maxHeight = window.innerHeight - 16 + 'px'; } else if (up) { list.style.bottom = window.innerHeight - r.top + 6 + 'px'; list.style.maxHeight = above + 'px'; } else { list.style.top = r.bottom + 6 + 'px'; list.style.maxHeight = below + 'px'; }
      list.addEventListener('change', (e) => { const c = e.target; if (c.dataset.all != null) KW.setSys(p, KW.FIELD, KW.sysCount(p) < KW.FIELD.length); else if (c.dataset.s) KW.setSys(p, [c.dataset.s], c.checked); changed(); });
      list.querySelector('[data-done]').onclick = () => { App.audio.ui(); close(true); };
      // keys typed here must not start the mission behind it
      list.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(true); } }); b.setAttribute('aria-expanded', 'true'); document.addEventListener('pointerdown', out, true); window.addEventListener('resize', close); paint(); list.querySelector('[data-all]').focus({ preventScroll: true });
    };
    b.onclick = () => { App.audio.ui(); if (list) close(); else open(); }; b.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') e.stopPropagation(); }); this.closeAll = close;
  },
  shut() { if (this.closeAll) this.closeAll(); document.querySelectorAll('.sysd-l').forEach((n) => n.remove()); },
};

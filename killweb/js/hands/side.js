// Kill Web: what the three tabs share beside their maps. The commander, the mission card with its pace ladder, and the mission lists.
import { App, Rules, esc, fmtN, icon } from '../app.js';
import { DOMAINS, PACE, HandsRules, fmtT } from './data.js';
import { SysMenu } from '../systems.js';

const KW = window.KW, MK = ['I', 'II', 'III'], GO = { fp: 'FLY', sea: 'SET OUT', space: 'LAUNCH' };

// level, credits and skill points on one line, for the tabs whose panel starts with a mission
export const strip = (p) => { const need = Rules.xpToNext(p.level); return `<section class="panel cstrip" aria-label="Commander"><div class="badge-w6">W6</div><div class="cs-l"><span><b>WARDEN-6</b> <span class="dim">Level ${p.level}</span></span><div class="bar"><i style="width:${Math.min(100, 100 * p.xp / need)}%;background:var(--amber)"></i></div></div><div class="stat"><span class="v">${fmtN(p.credits)}</span><span class="k">CREDITS</span></div><div class="stat"><span class="v" style="color:${p.sp ? 'var(--amber)' : 'inherit'}">${p.sp}</span><span class="k">SKILL PTS</span></div></section>`; };
// one to five, the same five names in every tab
export const pace = (cur, best, attr) => { const q = PACE[cur - 1] || PACE[0]; return `<div class="pace-side"><div style="display:flex;justify-content:space-between;align-items:baseline"><span class="lbl">PACE LEVEL</span><span class="mono dim" style="font-size:11px">${best ? 'best cleared ' + best + '/5' : 'not cleared yet'}</span></div>
      <div class="pace"><div class="seg" role="radiogroup" aria-label="Pace level">${PACE.map((k) => `<button type="button" class="pl l${k.lv}${k.lv <= best ? ' won' : ''}" ${attr}="${k.lv}" role="radio" aria-checked="${k.lv === q.lv}" title="${esc(k.name)}">${k.lv}</button>`).join('')}</div>
      <span class="pn"><b>${esc(q.name.toUpperCase())}</b>${q.reward > 1 ? ` <span>+${Math.round((q.reward - 1) * 100)}%</span>` : ''}</span></div></div>`; };
// a mission you fly or sail yourself
export const card = (p, m) => {
  const D = DOMAINS[m.dom], S = HandsRules.rec(p, m.dom), d = S.done[m.id], won = HandsRules.won(p, m.id), next = HandsRules.nextUp(p, m.dom) === m.id, id = HandsRules.craft(p, m), P = KW.PRODUCT[id], kit = m.dom !== 'space';
  return `<section class="panel card next" aria-label="Mission">${kit ? `<div class="shot" style="background-image:url(assets/${m.dom}/${m.id}.jpg)"></div>` : ''}<div style="display:flex;justify-content:space-between;align-items:baseline"><span class="lbl" style="color:${won ? 'var(--f)' : 'var(--amber)'}">${won ? 'REPLAY' : next ? 'NEXT' : 'OPEN'} · ${esc(D.name.toUpperCase())} ${m.n} OF ${D.missions.length}</span><span class="mono dim" style="font-size:11px">${d && d.time ? `best ${fmtT(d.time)} · bonus ${d.bonus}/${d.bonusMax}` : ''}</span></div>
      <h2>${m.code} · ${esc(m.name.toUpperCase())}</h2><span class="dim" style="font-size:12.5px;margin-top:-6px">${esc(m.place)}</span><span style="font-size:13.5px;line-height:1.45;color:#d6dde2">${esc(m.sum)}</span>
      <div class="ride">${icon(id, 40, 26, '#d7efff')}<span><b>${esc(P.name)}</b> <small>${esc(P.model)} · Mk ${MK[HandsRules.mk(p, id) - 1]}</small></span><button class="btn sm" type="button" data-hg="${id}">${m.dom === 'fp' ? 'CHANGE' : 'UPGRADE'}</button></div>
      ${pace(S.pace, HandsRules.best(p, m.id), 'data-hp')}${kit ? SysMenu.html(p, 'SYSTEMS ON CALL') : ''}
      <button class="btn primary big" type="button" id="hGo">${GO[m.dom]} · PACE ${S.pace}</button></section>`;
};
// wires the card. redraw: paint the panel again
export const bind = (root, p, m, redraw) => {
  const S = HandsRules.rec(p, m.dom); root.querySelector('#hGo').onclick = () => { App.startAudio(); App.audio.confirm(); App.play(m.id); }; root.querySelector('[data-hg]').onclick = (e) => { App.audio.ui(); App.go('hangar', e.currentTarget.dataset.hg); };
  root.querySelectorAll('[data-hp]').forEach((b) => { b.onclick = () => { S.pace = +b.dataset.hp; App.save(); App.audio.ui(); redraw(); }; }); if (m.dom !== 'space') { SysMenu.shut(); SysMenu.bind(root, p, null); }
};
// bring the card into view after a mission is picked from the list or the map
export const reveal = (el) => { const c = el.querySelector('.next'); if (c) c.scrollIntoView({ block: c.offsetHeight > el.clientHeight - 20 ? 'start' : 'nearest' }); };
// every mission of one kind, as buttons. state(m): the small line under the name
export const list = (label, L, sel, state) => `<div class="mlist"><span class="lbl">${label}</span><div class="sp-list">${L.map((k) => `<button class="sp-m" type="button" data-sm="${k.id}" aria-pressed="${k.id === sel}"><b>${k.code} ${esc(k.name)}</b><span>${esc(state(k))}</span></button>`).join('')}</div></div>`;
export const handsList = (p, dom, label, sel) => list(label, DOMAINS[dom].missions, sel, (k) => { const b = HandsRules.best(p, k.id); return b ? `Cleared at pace ${b}` : k.place; });
export const foot = '<div class="row"><button class="btn" type="button" data-go="hangar" style="flex:1">Hangar and upgrades</button><button class="btn" type="button" data-go="title">Title</button></div>';

// Interfejs: panele, okna, etykiety. Czyta stan gry i woła akcje z Sim.
(function () {
  'use strict';
  const { MAT, TRADE, STAGE, TYPE, MACH, UPG, LEVELS, LVNAME, WEATHER, DIFF, DIST, TRAIT, FXP, IMP, CITY, PERK } = window.FD;
  const $ = (i) => document.getElementById(i), zl = Sim.money;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d) => Lang.num(v, d);
  const dni = (n) => Lang.days(n);
  // od 999,995 mln, bo ta kwota zaokrągla się już do 1000 mln
  const big = (v) => (Math.abs(v) >= 999.995e6 ? Sim.mld(v) : Math.abs(v) >= 1e6 ? Lang.cur(num(v / 1e6, 2) + (Lang.code === 'en' ? '' : '\u00a0') + Lang.U.mln) : zl(v));
  const btn = (a, v, t, c, dis, x) => `<button class="b ${c || ''}" data-act="${a}" data-v="${v}"${dis ? ' disabled' : ''}${x || ''}>${t}</button>`;
  const bar = (p, c) => `<div class="bar"><u class="${c || ''}" style="width:${Math.max(0, Math.min(100, p * 100)).toFixed(1)}%"></u></div>`;
  const hat = (t) => `<svg class="hat" viewBox="0 0 30 22"><path d="M4 16a11 11 0 0 1 22 0z" fill="${TRADE[t].c}" stroke="#17181a" stroke-width="1.5"/><path d="M1.5 16h27v3h-27z" fill="${TRADE[t].c}" stroke="#17181a" stroke-width="1.5"/><path d="M13 5h4v8h-4z" fill="#17181a" opacity=".25"/></svg>`;
  const I = {
    zlecenia: 'M5 2h11l4 4v16H5zM8 8h8v2H8zm0 4h9v2H8zm0 4h6v2H8z', budowy: 'M2 4h20v3H11v3h2v4h-3v-4h-1V7H7v15H4V7H2zM12 15h9v7h-9z', ekipa: 'M12 3a7 7 0 0 1 7 7h2v3H3v-3h2a7 7 0 0 1 7-7zM6 15h12a6 6 0 0 1-12 0z',
    materialy: 'M2 13h9v8H2zm11 0h9v8h-9zM7 3h10v8H7z', sprzet: 'M2 15h13v5H2zM4 8h6l2 5H4zM13 11l5-8 2 1-3 8 4 3-3 3-3-5z', firma: 'M3 21V9l9-6 9 6v12h-6v-6H9v6z', miasto: 'M1 22V12h5V7h5V2h6v7h5v13zM13 4h2v2h-2zm0 4h2v2h-2zm0 4h2v2h-2zM8 10h2v2H8zm0 4h2v2H8zm11-2h1.5v2H19zm0 4h1.5v2H19z', finanse: 'M3 3h3v15h15v3H3zM8 12h3v5H8zm5-4h3v9h-3zm5-4h3v13h-3z',
  };
  const TABS = { zlecenia: _('Zlecenia'), budowy: _('Budowy'), ekipa: _('Ekipa'), materialy: _('Materiały'), sprzet: _('Sprzęt'), miasto: _('Miasto'), firma: _('Firma'), finanse: _('Finanse') };
  const UI = { tab: null, plot: null, sub: 'ludzie', speed: 1, bids: {}, ownType: 'dom', lastDone: 0, showFree: false, miniOn: (() => { try { return localStorage.getItem('fundament-mapa') !== '0'; } catch (e) { return true; } })() };
  const pct = (v) => { const r = Math.round(v * 100); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; };
  const locTxt = (l) => (l < 0.9 ? _('peryferia') : l < 1.08 ? _('przeciętne') : l < 1.28 ? _('dobre') : _('świetne'));
  const prog = (r) => r.stages.reduce((a, x) => a + x.work * x.done, 0) / r.stages.reduce((a, x) => a + x.work, 0);
  // lista premii za sąsiedztwo i ułatwień budowy
  const hoodHtml = (h) => (h.list.length ? `<dl>${h.list.map((x) => `<dt>${_f('{0} obok ({1})', x.n, x.k)}</dt><dd class="${x.v > 0 ? 'ok' : 'bad'}">${pct(x.v)}</dd>`).join('')}<dt><b>${_('Razem za sąsiedztwo')}</b></dt><dd class="${h.f >= 1 ? 'ok' : 'bad'}"><b>${pct(h.f - 1)}</b></dd></dl>` : `<p class="mut">${_('Nic w okolicy nie wpływa na wartość. Sklepy, szkoły i biurowce obok podniosłyby cenę.')}</p>`);
  const perkHtml = (l) => (l.length ? `<ul class="perks">${l.map(([t, d]) => `<li><b>${t}:</b> ${d}</li>`).join('')}</ul>` : '');
  const distStats = (d) => { const pl = s.plots.filter((p) => p.d === d), fr = pl.filter((p) => Sim.isFree(p) && !s.offers.some((o) => o.plot === p.id)); return { n: pl.length, built: pl.filter((p) => p.st === 'built').length, free: fr, mine: pl.filter((p) => p.land || p.own || (p.st === 'site' && s.projects.some((q) => q.plot === p.id && q.own))).length, riv: pl.filter((p) => p.st === 'rival').length, avg: fr.length ? fr.reduce((a, p) => a + Sim.landPrice(s, p), 0) / fr.length : 0 }; };
  let s = null, A = null;
  // gwiazdki dzielnicy za spełnione prośby
  const gw = (d) => { const n = Sim.starsOf(s, d); return n ? `<span class="gwd" role="img" aria-label="${_f('Gwiazdki dzielnicy: {0} z {1}', n, Sim.STARS)}">${'★'.repeat(n)}<i>${'★'.repeat(Sim.STARS - n)}</i></span>` : ''; };

  // podmienia tylko różnice, żeby nie gubić kliknięć, fokusu i przewinięcia
  function patch(a, o, n) {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { a.replaceChild(n, o); return; }
    if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
    if (o.isEqualNode(n)) return; // bez zmian: przeglądarka porównuje całą gałąź dużo szybciej niż my
    // rozwinięcie <details> należy do gracza, więc go nie ruszamy
    for (const t of [...o.attributes]) if (!n.hasAttribute(t.name) && t.name !== 'open') o.removeAttribute(t.name);
    for (const t of [...n.attributes]) if (t.name !== 'open' && o.getAttribute(t.name) !== t.value) { o.setAttribute(t.name, t.value); if (t.name === 'value' && document.activeElement !== o) o.value = t.value; }
    if (o.nodeName === 'SELECT' && document.activeElement === o) return;
    morph(o, n);
  }
  const kOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-k') : null);
  function morph(a, b) {
    const x = [...a.childNodes], y = [...b.childNodes];
    // karty z kluczem (zlecenia, ludzie, materiały) trzymają swój element, więc znikające zlecenie nie podmienia treści pod kursorem
    if (y.some((n) => kOf(n) !== null)) {
      const m = new Map(); x.forEach((n) => { const k = kOf(n); if (k !== null) m.set(k, n); });
      y.forEach((n, i) => {
        const k = kOf(n), at = a.childNodes[i] || null;
        if (k !== null && m.has(k)) { const o = m.get(k); m.delete(k); if (o !== at) a.insertBefore(o, at); patch(a, o, n); return; }
        if (k === null && at && kOf(at) === null) { patch(a, at, n); return; }
        a.insertBefore(n, at);
      });
      while (a.childNodes.length > y.length) a.removeChild(a.lastChild);
      return;
    }
    y.forEach((n, i) => { const o = x[i]; if (!o) a.appendChild(n); else patch(a, o, n); });
    for (let i = y.length; i < x.length; i++) a.removeChild(x[i]);
  }
  const put = (el, html) => { if (el._h === html) return; el._h = html; const t = el.cloneNode(false); t.innerHTML = html; morph(el, t); };

  // ---------- panele ----------
  // co się teraz dzieje przy budynku
  // ostrzeżenie, gdy na budowę może nie starczyć ludzi albo gotówki
  const riskTxt = (r) => [r.slow ? _f('Za mało ludzi: przy tej ekipie prace potrwają około {0} razy dłużej, niż jest czasu. Potrzeba {1} os.', num(r.slow, 1), r.need) : '', r.cash ? _f('Po drodze może zabraknąć około {0}, bo płace i materiały opłacasz przed wypłatą od klienta.', zl(r.cash)) : ''].filter(Boolean);
  const riskHtml = (r) => { const t = riskTxt(r); return t.length ? `<p class="ryz${r.bad ? ' zle' : ''}">${t.join('<br>')}</p>` : ''; };
  const effHtml = (T) => (T.eff && !T.mega ? `<p class="eff"><b>${_('Dodatkowo:')}</b> ${T.eff}.</p>` : '');
  const lifeTxt = (i) => { const t = window.Life && Life.text(i); return t ? `<p class="zyc"><b>${_('Teraz:')}</b> ${t}</p>` : ''; };
  const P = {
    zlecenia() {
      const free = Sim.maxProjects(s) - s.projects.length;
      let h = `<p class="mut">${free > 0 ? _f('Możesz wziąć jeszcze: {0}.', free) : _('Komplet budów. Rozbuduj biuro, aby prowadzić więcej naraz.')}</p>`;
      if (!s.offers.length) h += `<div class="card hint">${_('Na razie cisza. Nowe zapytania przychodzą co kilka dni.')}</div>`;
      s.offers.forEach((o) => {
        const T = TYPE[o.type], e = Sim.estimate(o.type), left = Math.max(0, Math.ceil(o.exp - s.day)), pr = o.price - e.total;
        h += `<div class="card" data-k="o${o.id}"><div class="row"><h3 class="gr">${T.n}</h3>${o.br ? `<span class="tag y">${_('Zamówienie')}</span>` : ''}${o.tender ? `<span class="tag k">${_('Przetarg')}</span>` : ''}${o.rush ? `<span class="tag">${_('Pilne')}</span>` : ''}${o.fan ? `<span class="tag g">${_('Stały klient')}</span>` : ''}${o.hood >= 5 ? `<span class="tag g">${_f('Dobra okolica +{0}%', o.hood)}</span>` : ''}${o.demo ? `<span class="tag y">${_('Z rozbiórką')}</span>` : ''}${s.day - (o.at || -9) < 1.5 ? `<span class="tag nw">${_('Nowe')}</span>` : ''}</div><p class="mut">${_f('{0}, działka {1}.', esc(Lang.re(o.client)), o.plot + 1)} ${o.tender ? (left ? _f('Rozstrzygnięcie za {0}.', dni(left)) : _('Rozstrzygnięcie dzisiaj.')) : left ? _f('Czeka jeszcze {0}.', dni(left)) : _('Czeka dzisiaj.')}</p>`;
        if (o.tender) {
          const b = UI.bids[o.id] || o.bid || Math.round(o.base * 0.98 / 500) * 500, c = Sim.bidChance(s, o, b);
          h += `<dl><dt>${_('Szacowany koszt')}</dt><dd>${zl(e.total)}</dd><dt>${_('Budżet zamawiającego')}</dt><dd>${zl(o.base)}</dd><dt>${_('Termin')}</dt><dd>${dni(o.days)}</dd></dl>${effHtml(T)}
          <label for="bid${o.id}" class="row" style="margin-top:8px"><span class="gr mut">${_('Twoja cena')}</span><b class="big">${zl(b)}</b></label><input type="range" id="bid${o.id}" data-bid="${o.id}" min="${Math.round(e.total * 0.95 / 500) * 500}" max="${Math.round(o.base * 1.2 / 500) * 500}" step="500" value="${b}">
          <dl><dt>${_('Szansa na wygraną')}</dt><dd>${num(c * 100)}%</dd><dt>${_('Szacowany zysk')}</dt><dd class="${b > e.total ? 'ok' : 'bad'}">${zl(b - e.total)}</dd></dl>
          <div class="bt">${btn('bid', o.id, o.bid === b ? _('Oferta złożona') : o.bid ? _('Zmień ofertę') : _('Złóż ofertę'), 'go', o.bid === b)}${btn('look', o.plot, _('Pokaż działkę'))}</div>`;
        } else {
          h += `<div class="row" style="margin-top:8px"><span class="big gr">${zl(o.price)}</span><span class="mut">${_('zysk ok.')} <b class="${pr > 0 ? 'ok' : 'bad'}">${zl(pr)}</b></span></div>
          <dl><dt>${_('Termin')}</dt><dd>${dni(o.days)}</dd><dt>${_('Pracochłonność')}</dt><dd>${_f('{0} roboczodniówek', e.work)}</dd><dt>${_('Materiały')}</dt><dd>${zl(e.mat)}</dd></dl>${effHtml(T)}${o.br ? P.brief(o) : ''}${free > 0 ? riskHtml(Sim.risk(s, o.type, o.days, o.price)) : ''}
          <div class="bt">${btn('sign', o.id, _('Podpisz'), 'go', free <= 0)}${o.neg < 2 ? [5, 10].map((q) => btn('neg', o.id + ':' + q, `+${q}% (${num(Sim.negChance(s, o, q / 100) * 100)}%)`, '', 0, ` title="${_f('Negocjuj cenę wyższą o {0}%. W nawiasie szansa, że klient się zgodzi.', q)}"`)).join('') : ''}</div>
          <div class="bt">${btn('look', o.plot, _('Pokaż działkę'), 'sm')}${btn('reject', o.id, _('Odrzuć'), 'sm')}</div>`;
        }
        h += '</div>';
      });
      return h;
    },
    // zamówienie na wieżę: warunki klienta i wejście do kreatora
    brief(o) {
      return `<ul class="need">${Sim.briefList(o, o.type).map((x) => `<li class="${x.ok ? 'on' : ''}"><span>${x.t}</span><b>${x.ok ? '✓' : '✗'}</b></li>`).join('')}</ul><p class="mut">${o.type === o.br.ref ? _('To szkic klienta. Zaprojektuj wieżę taniej, a różnica zostanie u Ciebie. Za lepszą ocenę klient dopłaci.') : _('To Twój projekt. Możesz go jeszcze poprawić przed podpisaniem.')}</p><div class="bt">${btn('kreo', o.id, _('Zaprojektuj po swojemu'), 'go')}</div>`;
    },
    // projekty gracza: poprawianie i usuwanie
    biuro() {
      if (s.level < Sim.WIE.lvl || !Sim.allowed(s, 'drapacz')) return '';
      const L = s.proj || [];
      return `<div class="card" data-k="biuro"><h3>${_('Biuro projektowe')}</h3><p class="mut">${_('Złóż wieżowiec z części, nadaj mu nazwę i postaw na dowolnej działce. Każda kolejna kopia tego samego projektu jest warta mniej.')}</p>${L.map((k) => { const T = Sim.reg(k); return `<div class="sl"><span class="gr"><b>${T.n}</b><br><span class="mut">${_f('pięter: {0}, ocena {1}, koszt {2}', T.N, T.oc, big(Sim.estimate(k).total))}</span></span>${btn('kreed', k, _('Popraw'), 'sm')}${btn('krex', k, _('Usuń'), 'sm')}</div>`; }).join('')}<div class="bt">${btn('kren', '', _('Nowy projekt'), 'go')}</div></div>`;
    },
    budowy() {
      if (!s.projects.length) return `<div class="card hint">${_('Nie masz żadnej budowy.')}<div class="bt">${btn('tab', 'zlecenia', _('Przejrzyj zlecenia'), 'go')}</div></div>`;
      return s.projects.map((p) => {
        const l = Math.ceil(p.deadline - s.day), n = s.workers.filter((w) => w.site === p.id).length;
        return `<button class="card" style="text-align:left" data-k="p${p.id}" data-act="plot" data-v="${p.plot}"><span class="row"><h3 class="gr">${TYPE[p.type].n}</h3>${p.block ? `<span class="tag">${p.block}</span>` : ''}</span><span class="st">${p.stages.map((x) => bar(x.done, x.done >= 1 ? '' : 'y')).join('')}</span><span class="row mut"><span class="gr">${_f('{0} os. na placu', n)}</span><span class="${l < 0 && !p.own ? 'bad' : ''}">${p.own ? _('inwestycja własna') : l >= 0 ? _f('do terminu {0}', dni(l)) : _f('po terminie {0}', dni(-l))}</span></span></button>`;
      }).join('');
    },
    site(p) {
      const T = TYPE[p.type], l = Math.ceil(p.deadline - s.day), act = Sim.activeStages(p), crew = s.workers.filter((w) => w.site === p.id), c = p.cost, sum = c.mat + c.lab + c.rent + c.other;
      let h = `<div class="card"><div class="row"><span class="big gr">${num(Sim.projProgress(p) * 100)}%</span>${p.block ? `<span class="tag">${p.block}</span>` : `<span class="tag g">${_('Prace trwają')}</span>`}</div><p class="mut" style="margin-top:4px">${_f('{0}, działka {1}.', Lang.re(p.client), p.plot + 1)} ${p.own ? '' : l >= 0 ? _f('Do terminu {0}.', dni(l)) : `<b class="bad">${_f('Po terminie {0}.', dni(-l))}</b>`}</p>
      <ul class="stl">${p.stages.map((x, i) => `<li class="${act.includes(i) ? 'on' : x.done ? '' : 'wait'}"><span>${STAGE[x.k].n}</span>${bar(x.done, x.done >= 1 ? '' : 'y')}<span>${num(x.done * 100)}%</span></li>`).join('')}</ul>
      ${effHtml(T)}${perkHtml(Sim.perkList(s, p))}
      <div class="bt">${btn('walk', p.plot, _('Wejdź na budowę'), 'go')}${btn('pause', p.id, p.pause ? _('Wznów') : _('Wstrzymaj'))}</div></div>`;
      const need = {}; act.forEach((i) => { const x = p.stages[i]; for (const k in x.mat) need[k] = (need[k] || 0) + x.mat[k] * (1 - x.done); });
      const ma = act.map((i) => Sim.needMach(p.type, p.stages[i].k)).filter(Boolean);
      h += `<div class="card"><h3>${_('Na ten etap')}</h3><dl><dt>${_('Fachowcy')}</dt><dd>${act.map((i) => TRADE[STAGE[p.stages[i].k].trade].short).filter((x, i, a) => a.indexOf(x) === i).join(', ')}</dd>${Object.keys(need).map((k) => `<dt>${MAT[k].n}</dt><dd class="${s.stock[k] + 0.05 < need[k] ? 'bad' : 'ok'}">${num(need[k], 1)} ${MAT[k].u} ${_f('(masz {0})', num(s.stock[k], 1))}</dd>`).join('')}${[...new Set(ma)].map((k) => `<dt>${MACH[k].n}</dt><dd>${(p.rented || []).includes(k) ? _f('wynajem {0}/dzień', zl(MACH[k].rent)) : (p.machs || []).includes(k) ? _('własny sprzęt') : _('czeka na ludzi')}</dd>`).join('')}</dl>${Object.keys(need).length && !s.auto.mat ? `<div class="bt">${btn('need', p.id, _('Zamów brakujące'))}</div>` : ''}</div>`;
      h += `<div class="card"><div class="row"><h3 class="gr">${_f('Ekipa {0} z {1}', crew.length, T.cap)}</h3></div><p class="mut" style="margin:4px 0 6px">${_('Ważność tej budowy przy podziale ludzi')}</p><div class="seg">${[[0, _('Niska')], [1, _('Zwykła')], [2, _('Wysoka')]].map(([v, t]) => `<button data-act="prio" data-v="${p.id}:${v}" aria-pressed="${p.prio === v}">${t}</button>`).join('')}</div>
      ${(() => { const f = Sim.foreAt(s, p); return f ? `<p style="margin-top:10px"><b>${_('Brygadzista:')} ${esc(f.n)}</b><br><span class="mut">${_f('{0}, poziom {1}: {2}', TRAIT[f.tr].n, f.lvl, Sim.foreTxt(f))}</span></p>` : s.level >= 2 ? `<p class="mut" style="margin-top:10px">${_('Bez brygadzisty. Przyspiesza pracę i podnosi jakość.')}</p><div class="bt">${btn('foretab', 0, _('Brygadziści'), 'sm')}</div>` : ''; })()}
      <ul class="log" style="margin-top:10px">${crew.map((w) => `<li style="grid-template-columns:30px 1fr auto">${hat(w.trade)}<span>${esc(w.n)}</span><span class="mut">${act.some((i) => STAGE[p.stages[i].k].trade === w.trade) ? _('fachowiec') : _('pomocnik')}</span></li>`).join('') || `<li style="display:block">${_('Nikogo tu nie ma.')}</li>`}</ul></div>`;
      h += `<div class="card"><h3>${_('Rozliczenie')}</h3><dl>${p.own ? '' : `<dt>${_('Wartość umowy')}</dt><dd>${zl(p.price)}</dd><dt>${_('Już zapłacono')}</dt><dd>${zl(p.paid)}</dd>`}<dt>${_('Materiały')}</dt><dd>${zl(c.mat)}</dd><dt>${_('Robocizna')}</dt><dd>${zl(c.lab)}</dd><dt>${_('Wynajem sprzętu')}</dt><dd>${zl(c.rent)}</dd>${c.other ? `<dt>${_('Działka')}</dt><dd>${zl(c.other)}</dd>` : ''}<dt>${_('Razem koszty')}</dt><dd>${zl(sum)}</dd><dt>${_('Jakość')}</dt><dd>${p.qw ? num(p.q / p.qw) + '/100' : _('jeszcze nieznana')}</dd></dl><div class="bt">${p.own && !T.mega ? btn('sellsite', p.id, _f('Sprzedaj budowę za {0}', zl(Sim.siteValue(s, p))), 'sm') : ''}${btn('cancel', p.id, p.own ? _('Porzuć inwestycję') : _('Zerwij umowę'), 'sm red')}</div></div>`;
      return h;
    },
    // budowa na własny rachunek: wybór budynku i rachunek opłacalności
    ownCard(i, title, txt, only) {
      const pl = s.plots[i]; let ty = only || Object.keys(TYPE).filter((k) => !TYPE[k].tender && !TYPE[k].mega && TYPE[k].lvl <= Math.max(1, s.level) && Sim.allowed(s, k)), prosi = only ? [] : Object.keys(TYPE).filter((k) => TYPE[k].lvl <= s.level && Sim.askFor(s, pl.d, k));
      // wieże z kreatora są typem budynku jak każdy inny, tylko z listy projektów gracza
      const kre = !only && s.level >= Sim.WIE.lvl && Sim.allowed(s, 'drapacz'); if (kre) ty = ty.concat((s.proj || []).filter((k) => Sim.reg(k) && TYPE[k].lvl <= s.level));
      // budynki, o które prosi dzielnica, są na początku listy, także publiczne
      if (prosi.length) ty = prosi.concat(ty.filter((k) => !prosi.includes(k)));
      if (UI.ownAt !== i) { UI.ownAt = i; if (prosi.length) UI.ownType = prosi[0]; }
      if (!ty.includes(UI.ownType)) UI.ownType = ty[0];
      const t = UI.ownType, e = Sim.estimate(t), acq = Sim.plotPrice(s, pl, t), ulga = pl.land || pl.own ? 0 : Sim.landPrice(s, pl) - Sim.landCost(s, pl, t), lok = s.level < 2, no = Sim.canBuild(s, pl), full = s.projects.length >= Sim.maxProjects(s);
      const v = Sim.ownValue(s, Object.assign({}, pl, { type: t, q: 78 })), rent = Sim.ownRent(s, Object.assign({}, pl, { type: t })), old = pl.st === 'built' && pl.own ? Sim.ownValue(s, pl) : 0;
      const nt = Sim.satCount(s, t), rk = lok || no || full ? '' : riskHtml(Sim.risk(s, t, Math.round(e.days * 1.6), 0, true));
      return `<div class="card"><h3>${title}</h3><p class="mut">${txt}</p>${lok ? `<p style="margin-top:8px"><b>${_f('Dostępne od poziomu {0}.', 2)}</b></p>` : no ? `<p style="margin-top:8px"><b>${no}</b></p>` : ''}
      <label for="owntype" class="mut" style="display:block;margin:10px 0 4px">${_('Co stawiamy')}</label><select id="owntype"${lok || no ? ' disabled' : ''}>${ty.map((k) => `<option value="${k}"${k === t ? ' selected' : ''}>${prosi.includes(k) ? '★ ' : ''}${TYPE[k].n}</option>`).join('')}</select>${kre && !no ? `<div class="bt">${btn('krep', i, _('Zaprojektuj wieżowiec'))}</div>` : ''}
      ${prosi.length ? `<p class="eff">★ ${_('O te budynki prosi dzielnica.')}</p>` : ''}<dl>${acq ? `<dt>${pl.own || pl.land ? _('Dopłata do gruntu') : pl.st === 'built' ? _('Wykup z gruntem') : _('Cena działki')}</dt><dd>${zl(acq)}</dd>` : ''}${ulga > 0 && !lok ? `<dt>${_('w tym ulga miejska')}</dt><dd class="ok">−${zl(ulga)}</dd>` : ''}${old ? `<dt>${_('Obecny budynek jest wart')}</dt><dd>${zl(old)}</dd>` : ''}<dt>${_('Szacowany koszt budowy')}</dt><dd>${zl(e.total)}</dd><dt>${_('Wartość po oddaniu')}</dt><dd>${zl(v)}</dd>${nt ? `<dt>${TYPE[t].wie ? _f('Podobnych wież w mieście: {0}', nt) : _f('Takich nowych w mieście: {0}', nt)}</dt><dd class="bad">${_f('cena {0}', pct(Sim.satur(s, t) / 1.06 - 1))}</dd>` : ''}<dt>${_('Albo czynsz')}</dt><dd>${zl(rent)} ${_('dziennie')}</dd><dt>${_('Zysk przy sprzedaży')}</dt><dd class="${v - acq - e.total - old > 0 ? 'ok' : 'bad'}">${zl(v - acq - e.total - old)}</dd></dl>${effHtml(TYPE[t])}${rk}
      <details class="hood"${pl.st === 'built' ? '' : ' open'}><summary>${_f('Sąsiedztwo i ułatwienia dla: {0}', Lang.lc(TYPE[t].n))}</summary>${hoodHtml(Sim.hood(s, Object.assign({}, pl, { type: t }), t))}${perkHtml(Sim.previewPerks(s, i, t))}</details>
      <div class="bt">${btn('own', i, full ? _('Komplet budów') : acq && !pl.own && !pl.land ? (pl.st === 'built' ? _('Wykup i buduj') : _('Kup działkę i buduj')) : _('Buduj'), 'go', lok || !!no || full || s.cash < acq)}</div></div>`;
    },
    plot(i) {
      const pl = s.plots[i], of = s.offers.find((o) => o.plot === i);
      if (pl.mega && pl.st !== 'site') return P.mega(i);
      if (pl.st === 'site') return P.site(s.projects.find((p) => p.id === pl.pid));
      const loc = Sim.locOf(s, pl), where = `<p class="mut">${_f('{0}, działka {1}. Okolica: {2}.', Sim.distName(pl, s), i + 1, locTxt(loc))}</p>`;
      if (pl.st === 'zielen') { const Z = window.FD.PLAN[pl.zone]; return `<div class="card"><h3>${Z.n}</h3><p class="mut">${_f('{0}. Kwartał wytyczony przez Twoją firmę.', esc(Sim.distName(pl, s)))}</p><p class="eff"><b>${_('Dodatkowo:')}</b> ${Z.d}.</p></div>`; }
      if (pl.st === 'rival') {
        const r = s.rivals.find((x) => x.id === pl.rid);
        return `<div class="card"><h3>${_('Buduje konkurencja')}</h3>${where}<p style="margin-top:8px">${r ? _f('{0} stawia tu: <b>{1}</b>.', esc(r.firm), TYPE[r.type].n) : ''}</p>${r ? `<div style="margin:8px 0">${bar(prog(r), 'y')}</div>` : ''}<p class="mut">${_('Każdy nowy budynek podnosi wartość działek w okolicy, także Twoich.')}</p></div>`;
      }
      if (pl.st === 'built') {
        let h = `<div class="card"><h3>${TYPE[pl.type].n}</h3>${where}<dl><dt>${_('Wybudowano')}</dt><dd>${Sim.dateOf(pl.day).toLocaleDateString(Lang.loc, { timeZone: 'UTC' })}</dd><dt>${_('Jakość')}</dt><dd>${num(pl.q)}/100</dd><dt>${_('Właściciel')}</dt><dd>${pl.own ? _('Twoja firma') : pl.firm ? _f('inwestor, budowała firma {0}', esc(pl.firm)) : _('klient')}</dd></dl>`;
        if (pl.own) { const v = Sim.ownValue(s, pl); h += `<dl><dt>${_('Czynsz')}</dt><dd>${zl(Sim.ownRent(s, pl))} ${_('dziennie')}</dd><dt>${_('Rynek nieruchomości')}</dt><dd class="${s.market >= 1 ? 'ok' : 'bad'}">${pct(s.market - 1)}</dd></dl><h3 style="margin-top:12px;font-size:18px">${_('Sąsiedztwo')}</h3>${hoodHtml(Sim.hood(s, pl, pl.type))}<div class="bt">${btn('sellown', i, _f('Sprzedaj za {0}', zl(v)), 'go')}${pl.q < 96 ? btn('reno', i, _f('Remont {0}', zl(Sim.renoCost(s, pl))), '', s.cash < Sim.renoCost(s, pl), ` title="${_('Jakość +12: wyższy czynsz i wartość')}"`) : ''}</div>`; }
        h += effHtml(TYPE[pl.type]) + lifeTxt(i) + `<div class="bt">${btn('walk', i, _('Obejrzyj z bliska'))}</div></div>` + (pl.own ? P.impCard(i) : '') + (of ? `<div class="card"><h3>${_('Inwestor chce tu budować')}</h3><p class="mut">${_f('{0} dla: {1}.', TYPE[of.type].n, esc(Lang.re(of.client)))}</p><div class="bt">${btn('tab', 'zlecenia', _('Zobacz ofertę'), 'go')}</div></div>` : '');
        if (pl.own) h += P.ownCard(i, _('Wyburz i postaw nowy'), _('Stary budynek pójdzie do rozbiórki, a czynsz z niego przestanie wpływać. Opłaca się, gdy w miejscu domu stanie blok.'));
        else if (!of) h += P.ownCard(i, _('Wykup i zbuduj nowy'), _('Właściciel sprzeda budynek razem z gruntem. Twoja ekipa go rozbierze i postawi coś większego.'));
        return h;
      }
      let h = of ? `<div class="card"><h3>${_('Jest zlecenie na tę działkę')}</h3><p class="mut">${_f('{0} dla: {1}.', TYPE[of.type].n, esc(Lang.re(of.client)))}</p><div class="bt">${btn('tab', 'zlecenia', _('Zobacz ofertę'), 'go')}</div></div>` : '';
      if (pl.land) h += `<div class="card"><h3>${_('Twoja działka')}</h3>${where}<dl>${pl.paid ? `<dt>${_('Kupiona za')}</dt><dd>${zl(pl.paid)}</dd>` : ''}<dt>${_('Dziś warta')}</dt><dd>${zl(Sim.landValue(s, pl))}</dd><dt>${_('Podatek od gruntu')}</dt><dd>${zl(Sim.landPrice(s, pl) * 0.0003)} ${_('dziennie')}</dd></dl><div class="bt">${btn('sellland', i, _('Sprzedaj działkę'))}</div></div>`;
      else {
        const pr = Sim.landPrice(s, pl), lok = s.level < 2;
        h += `<div class="card"><h3>${pl.st === 'ruin' ? _('Działka z ruiną') : _('Wolna działka')}</h3>${where}<dl><dt>${_('Cena')}</dt><dd>${zl(pr)}</dd>${s.dist[pl.d || 0] && s.dist[pl.d || 0].paid ? `<dt>${_('Rabat za uzbrojenie terenu')}</dt><dd class="ok">30%</dd>` : ''}<dt>${_('Odsprzedasz za około')}</dt><dd>${zl(Sim.landValue(s, pl))}</dd></dl><p class="mut" style="margin-top:6px">${_('Ziemia drożeje, gdy okolica się zabudowuje, a ceny rosną z rangą firmy. Konkurencja też szuka gruntów.')} ${_('Gdy od razu coś tu zbudujesz, zapłacisz za grunt najwyżej 30% ceny budynku.')}</p><div class="bt">${btn('land', i, lok ? _f('Od poziomu {0}', 2) : _('Kup na zapas'), '', lok || s.cash < pr)}</div></div>`;
      }
      return h + P.ownCard(i, pl.land ? _('Buduj na swojej działce') : _('Kup i od razu buduj'), (pl.st === 'ruin' ? _('Najpierw trzeba rozebrać ruinę.') + ' ' : '') + _('Gotowy budynek sprzedasz albo będziesz z niego brać czynsz.'));
    },
    // ulepszenia własnego budynku
    impCard(i) {
      const pl = s.plots[i], fit = Object.keys(IMP).filter((k) => Sim.impFit(pl.type, k)); if (!fit.length) return '';
      const lok = s.level < 3;
      return `<div class="card"><h3>${_('Ulepszenia')}</h3><p class="mut">${_('Płacisz raz, a czynsz rośnie na stałe. Zmianę widać na budynku.')}${lok ? ` <b>${_f('Od poziomu {0}.', 3)}</b>` : ''}</p>${fit.map((k) => { const m = IMP[k], c = Sim.impCost(s, pl, k); return `<div class="im${pl.imp && pl.imp[k] ? ' on' : ''}"><span><b>${m.n}</b><small>${m.d}. ${_f('Czynsz +{0}%', Math.round(m.rent * 100))}</small></span>${pl.imp && pl.imp[k] ? `<b class="ok">${_('Jest')}</b>` : btn('imp', i + ':' + k, big(c), 'sm', lok || s.cash < c)}</div>`; }).join('')}</div>`;
    },
    // teren wielkiej inwestycji za obwodnicą
    mega(i) {
      const pl = s.plots[i], T = TYPE[pl.mega], of = s.offers.find((o) => o.plot === i);
      let h = `<div class="card"><h3>${T.n}</h3><p class="mut">${_('Teren inwestycyjny miasta za obwodnicą.')}</p><dl><dt>${_('Efekt')}</dt><dd>${T.eff}</dd><dt>${_('Skala')}</dt><dd>${_f('{0} roboczodniówek, do {1} osób', num(Sim.estimate(pl.mega).work), T.cap)}</dd></dl></div>`;
      if (pl.st === 'rival') { const r = s.rivals.find((x) => x.id === pl.rid); return h + `<div class="card"><h3>${_('Buduje konkurencja')}</h3><p>${r ? _f('{0} wygrała przetarg.', esc(r.firm)) : ''}</p>${r ? `<div style="margin:8px 0">${bar(Sim.progOf(r), 'y')}</div>` : ''}<p class="mut">${_('Możesz przejąć tę firmę w zakładce Firma. Wtedy budowa przejdzie na Ciebie.')}</p></div>`; }
      if (pl.st === 'built') { h += `<div class="card"><h3>${pl.own ? _('Twoja własność') : _('Gotowe')}</h3><dl><dt>${_('Wybudowała')}</dt><dd>${pl.byMe ? _('Twoja firma') : pl.firm ? esc(pl.firm) : _('inna firma')}</dd><dt>${_('Jakość')}</dt><dd>${num(pl.q)}/100</dd>${pl.own ? `<dt>${_('Dochód')}</dt><dd class="ok">${zl(Sim.ownRent(s, pl))} ${_('dziennie')}</dd>` : ''}</dl>${lifeTxt(i)}<div class="bt">${btn('walk', i, _('Obejrzyj z bliska'))}${pl.own ? btn('sellown', i, _f('Sprzedaj za {0}', big(Sim.ownValue(s, pl)))) : ''}</div>${pl.own && pl.q < 96 ? `<div class="bt">${btn('reno', i, _f('Remont {0} (jakość +12)', big(Sim.renoCost(s, pl))), 'go', s.cash < Sim.renoCost(s, pl))}</div>` : ''}</div>`; return h; }
      if (T.tender) return h + (of ? `<div class="card"><h3>${_('Przetarg trwa')}</h3><p class="mut">${_f('Budżet miasta {0}. Rozstrzygnięcie za {1}.', big(of.base), dni(Math.max(1, Math.ceil(of.exp - s.day))))}</p>${s.projects.length >= Sim.maxProjects(s) ? `<p class="bad" style="margin-top:6px">${_('Masz komplet budów. Wygrany przetarg przepadnie, jeśli nie zwolnisz miejsca.')}</p>` : ''}<div class="bt">${btn('tab', 'zlecenia', _('Złóż ofertę'), 'go')}</div></div>` : `<div class="card"><p class="mut">${s.level < T.lvl ? _f('Miasto ogłosi przetarg, gdy Twoja firma dojdzie do poziomu {0}.', T.lvl) : _('Miasto szykuje przetarg. Ogłoszenie pojawi się w Zleceniach.')} ${_('Jeśli nikt się nie zgłosi, budowę może dostać konkurencja.')}</p></div>`);
      return h + P.ownCard(i, _('Zbuduj na własny rachunek'), _('Ogromna budowa na wiele miesięcy. Potem przynosi stały dochód.'), [pl.mega]);
    },
    miasto() {
      const n = s.distOpen, fr = Sim.freePlots(s), pop = Sim.population(s), rn = new Map(s.plots.filter((p) => p.own && p.st === 'built').map((p) => [p, Sim.ownRent(s, p)])), rent = [...rn.values()].reduce((a, v) => a + v, 0), up = s.level >= 3 ? Sim.improveAllCost(s) : 0, tax = Sim.landTax(s);
      const CT = Sim.cityOf(s);
      let h = `<div class="card"><h3>${CT.n}</h3><p class="mut">${CT.t}. ${CT.d}</p>${CT.val ? `<ul class="perks">${CT.plus.map((x) => `<li>${x}</li>`).join('')}${CT.minus.map((x) => `<li class="mi">${x}</li>`).join('')}</ul>` : ''}<dl><dt>${_('Mieszkańcy')}</dt><dd>${num(pop)}</dd><dt>${_('Dzielnice')}</dt><dd>${_f('{0} z {1}', n, DIST.length)}</dd><dt>${_('Wolne działki')}</dt><dd>${fr.length}</dd><dt>${_('Rynek nieruchomości')}</dt><dd class="${s.market >= 1 ? 'ok' : 'bad'}">${pct(s.market - 1)}</dd></dl></div>
      <button class="tg" data-act="free" aria-pressed="${!!UI.showFree}"><span><b>${_('Ceny działek na mapie')}</b><small>${_('Pokazuje wolne grunty także po zamknięciu tej zakładki')}</small></span></button>
      ${P.prosby()}<details class="card hood"><summary><b>${_('Jak działa sąsiedztwo')}</b></summary><ul class="perks">
        <li>${_('<b>Domy i bloki</b> zyskują przy sklepach (+7%), szkołach i szpitalu (+8%), tracą przy halach i stacjach (−8%).')}</li>
        <li>${_('<b>Sklepy i galerie</b> zarabiają przy mieszkańcach (+5%), biurach i parkingu.')}</li>
        <li>${_('<b>Biurowce</b> lubią się nawzajem (+5% każdy), parking (+7%) i dworzec (+10%).')}</li>
        <li>${_('<b>Hotele</b> najlepiej przy stadionie, hali i wieży (+12%).')}</li>
        <li>${_('<b>Budowa obok</b> zabudowanych działek idzie szybciej (uzbrojony teren), hala w pobliżu oszczędza materiały, a stacja paliw obniża wynajem sprzętu.')}</li>
        <li>${_('<b>Całe miasto:</b> szpital skraca zwolnienia o połowę, a remiza zmniejsza liczbę wypadków.')}</li>
        <li>${_('Klienci płacą więcej za budynek w dobrej okolicy.')}</li></ul></details>`;
      h += P.biuro() + P.dary() + P.wlasna();
      DIST.forEach((D, d) => {
        if (d < n) {
          const t = distStats(d), z = s.dist[d] && s.dist[d].paid;
          h += `<div class="card"><div class="row"><h3 class="gr">${D.n}</h3>${gw(d)}${z ? `<span class="tag g">${_('Grunty −30%')}</span>` : ''}</div><p class="mut">${D.d}</p><dl><dt>${_('Zabudowane')}</dt><dd>${_f('{0} z {1}', t.built, t.n)}</dd><dt>${_('Wolne działki')}</dt><dd>${t.free.length}${t.free.length ? ', ' + _f('średnio {0}', big(t.avg)) : ''}</dd>${t.mine ? `<dt>${_('Twoje')}</dt><dd>${t.mine}</dd>` : ''}${t.riv ? `<dt>${_('Buduje konkurencja')}</dt><dd>${t.riv}</dd>` : ''}</dl><div class="bt">${btn('district', d, _('Pokaż na mapie'), 'sm')}</div></div>`;
        } else if (d === n) {
          const lv = Math.max(2, D.lvl - 1), can = s.level >= lv, when = Sim.dateOf(Math.max(D.day, s.distDay)).toLocaleDateString(Lang.loc, { month: 'long', year: 'numeric', timeZone: 'UTC' });
          h += `<div class="card nx"><div class="row"><h3 class="gr">${_f('Następna: {0}', D.n)}</h3><span class="tag">${_f('{0} działek', D.blocks.length * 4)}</span></div><p class="mut">${D.d}</p><dl><dt>${_('Wymagany poziom')}</dt><dd class="${s.level >= D.lvl ? 'ok' : ''}">${s.level >= D.lvl ? _f('poziom {0}, jest', D.lvl) : _f('poziom {0}', D.lvl)}</dd><dt>${_('Kiedy')}</dt><dd>${fr.length <= 6 ? _f('gdy zostanie mało wolnych działek, czyli już wkrótce, najpóźniej {0}', when) : _f('gdy zostanie najwyżej 6 wolnych działek, najpóźniej {0}', when)}</dd></dl>
          <p class="mut" style="margin-top:6px">${_('Możesz przyspieszyć: zapłać za drogi i kanalizację, a grunty w nowej dzielnicy kupisz 30% taniej.')}</p><div class="bt">${btn('zone', 0, can ? _f('Uzbrój teren za {0}', big(D.cost)) : _f('Od poziomu {0}', lv), 'go', !can || s.cash < D.cost)}${btn('district', d, _('Pokaż teren'), 'sm')}</div></div>`;
        } else h += `<div class="card"><div class="row"><h3 class="gr">${D.n}</h3><span class="mut">${_f('od poziomu {0}', D.lvl)}</span></div><p class="mut">${D.d}</p></div>`;
      });
      const land = s.plots.filter((p) => p.land), own = s.plots.filter((p) => p.own && p.st === 'built'), rem = Sim.renoList(s);
      h += `<div class="card"><h3>${_('Twoje nieruchomości')}</h3>${land.length + own.length ? `<dl><dt>${_('Czynsze')}</dt><dd class="ok">${zl(rent)} ${_('dziennie')}</dd>${tax ? `<dt>${_('Podatek od gruntów')}</dt><dd>${zl(tax)} ${_('dziennie')}</dd>` : ''}</dl><ul class="log" style="margin-top:8px">${own.map((p) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${p.id}"><span>${TYPE[p.type].n}, ${Sim.distName(p, s)}</span><b>${zl(rn.get(p))}${_('/dzień')}</b></button></li>`).join('')}${land.map((p) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${p.id}"><span>${_f('Działka {0}, {1}', p.id + 1, Sim.distName(p, s))}</span><b>${big(Sim.landValue(s, p))}</b></button></li>`).join('')}</ul>${up ? `<p class="mut" style="margin-top:10px">${_f('Do ulepszenia: {0} bud. Całość kosztuje {1}.', own.filter((p) => Sim.impLeft(s, p).length).length, big(up))}</p><div class="bt">${btn('impall', 0, _('Ulepsz wszystko, na co mnie stać'), 'go')}</div>` : ''}${rem.length ? `<p class="mut" style="margin-top:10px">${_f('Do remontu (jakość poniżej 75): {0} bud. Całość kosztuje {1}.', rem.length, big(Sim.renoAllCost(s)))}</p><div class="bt">${btn('renoall', 0, _('Wyremontuj wszystkie'), 'go')}</div>` : ''}` : `<p class="mut">${_('Kliknij wolną działkę, aby kupić grunt na zapas albo od razu postawić coś na sprzedaż lub wynajem.')}</p>`}</div>`;
      if (s.rivals.length) h += `<div class="card"><h3>${_('Konkurencja buduje')}</h3><ul class="log">${s.rivals.map((r) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${r.plot}"><span>${esc(r.firm)}: ${TYPE[r.type].n}</span><b>${num(prog(r) * 100)}%</b></button></li>`).join('')}</ul></div>`;
      return h;
    },
    // prośby dzielnic: czego brakuje, do kiedy premia za tempo i co się za to dostaje
    prosby() {
      if (!s.asks || !s.asks.list.length) return '';
      return s.asks.list.map((a) => {
        const T = window.FD.ASK[a.th], fr = s.plots.some((p) => p.d === a.d && (Sim.isFree(p) || (p.land && p.st !== 'site'))), l = Math.ceil(a.fast - s.day), st = Sim.starsOf(s, a.d);
        return `<div class="card ask" data-k="ask${a.id}"><div class="row"><h3 class="gr">${T.n}</h3><span class="tag y">${_('Prośba dzielnicy')}</span></div><p class="mut"><b>${DIST[a.d].n}.</b> ${T.d}</p><ul class="need">${a.need.map((x) => { const w = s.projects.filter((p) => p.type === x.k && s.plots[p.plot].d === a.d).length; return `<li class="${x.h >= x.n ? 'on' : ''}"><span>${TYPE[x.k].n}${w && x.h < x.n ? `<small>${_('w budowie')}</small>` : ''}</span><b>${x.h >= x.n ? '✓ ' : ''}${_f('{0} z {1}', x.h, x.n)}</b></li>`; }).join('')}</ul><dl>${a.q ? `<dt>${_('Wymagana jakość')}</dt><dd>${a.q}/100</dd>` : ''}<dt>${_('Premia')}</dt><dd class="ok">${zl(a.cash)}</dd>${l > 0 ? `<dt>${_f('Premia, jeśli zdążysz w {0}', dni(l))}</dt><dd class="ok">${zl(a.cash * 1.5)}</dd>` : ''}${st < Sim.STARS ? `<dt>${_('Gwiazdka dzielnicy')}</dt><dd class="ok">${_('wartość i czynsz +2%')}</dd>` : ''}</dl><p class="mut" style="margin-top:6px">${fr ? _('Liczą się własne budowy i zlecenia w tej dzielnicy.') : _('Brakuje wolnej działki. Rada wkrótce wyburzy stary budynek, ale możesz też przebudować własny.')}</p><div class="bt">${btn('district', a.d, _('Pokaż na mapie'), 'sm go')}${btn('askno', a.id, _('Poproś o inną listę'), 'sm')}</div></div>`;
      }).join('');
    },
    // dary: firma płaci, a budowla zostaje w mieście na zawsze
    dary() {
      const X = window.FD.DAR, D = s.dary || {}, ks = Object.keys(X), n = ks.filter((k) => D[k] !== undefined).length;
      return `<details class="card hood" data-k="dary"><summary><b>${_('Dary dla miasta')}</b> <span class="mut">${_f('{0} z {1}', n, ks.length)}</span></summary><p class="mut" style="margin-top:6px">${_('Ty płacisz, miasto buduje, a wszyscy zobaczą to na mapie. Każdy dar podnosi renomę i daje stałą korzyść.')}</p>${ks.map((k) => {
        const m = X[k], at = D[k], ok = at !== undefined && s.day >= at, lk = s.level < m.lvl;
        return `<div class="dar${ok ? ' on' : ''}"><div class="row"><b class="gr">${m.n}</b>${ok ? `<b class="ok">${_('Stoi')}</b>` : at !== undefined ? `<span class="tag y">${_f('gotowe za {0}', dni(Math.max(1, Math.ceil(at - s.day))))}</span>` : `<b>${big(m.cost)}</b>`}</div><p class="mut">${m.d}</p><p class="eff">${m.eff}.</p><div class="bt">${at === undefined ? btn('dar', k, lk ? _f('Od poziomu {0}', m.lvl) : _('Ufunduj'), 'sm go', lk || s.cash < m.cost) : ''}${btn('darlook', k, _('Pokaż miejsce'), 'sm')}</div></div>`;
      }).join('')}</details>`;
    },
    wlasna() {
      if (s.rules) return '';
      const F = window.FD, O = s.own, B = F.DIST.own;
      if (O) {
        const pl = s.plots.filter((p) => p.d === 'own' && p.st !== 'zielen'), t = pl.filter((p) => p.st === 'built').length;
        return `<div class="card nx"><div class="row"><h3 class="gr">${esc(O.n)}</h3><span class="tag g">${_('Własna dzielnica')}</span></div><dl><dt>${_('Zabudowane')}</dt><dd>${_f('{0} z {1}', t, pl.length)}</dd><dt>${_('Parki, rynki i boiska')}</dt><dd>${O.plan.filter((k) => k !== 'dzialki').length}</dd></dl><div class="bt">${btn('district', 'own', _('Pokaż na mapie'), 'sm')}</div></div>`;
      }
      const ok = Sim.ownReady(s);
      return `<div class="card${ok ? ' nx' : ''}"><div class="row"><h3 class="gr">${_('Własna dzielnica')}</h3><span class="tag">${_f('{0} kwartałów', B.blocks.length)}</span></div><p class="mut">${_('Zachodnie pola czekają na kogoś z rozmachem. Sam ustalasz nazwę, działki, parki, rynek i boiska, a potem budujesz albo sprzedajesz grunty.')}</p>${ok ? '' : `<p class="mut" style="margin-top:6px"><b>${_f('Odblokujesz ją, gdy miasto otworzy wszystkie dzielnice ({0} z {1}).', s.distOpen, DIST.length)}</b></p>`}<div class="bt">${btn('plan', 0, _('Zaplanuj'), 'go', !ok)}${btn('district', 'own', _('Pokaż teren'), 'sm')}</div></div>`;
    },
    ekipa() {
      let h = `<div class="tabs"><button data-act="sub" data-v="ludzie" aria-pressed="${UI.sub === 'ludzie'}">${_('Moi ludzie')} (${s.workers.length}/${Sim.maxWorkers(s)})</button><button data-act="sub" data-v="rynek" aria-pressed="${UI.sub === 'rynek'}">${_('Do zatrudnienia')}</button><button data-act="sub" data-v="bryg" aria-pressed="${UI.sub === 'bryg'}">${_('Brygadziści')}${s.level >= 2 ? ` (${s.fore.length}/${Sim.maxFore(s)})` : ''}</button></div>`;
      if (UI.sub === 'bryg') return h + P.bryg();
      const sk = (w) => `<span class="sk" title="${_f('Umiejętności {0} z 5', num(w.skill, 1))}">${[0, 1, 2, 3, 4].map((i) => `<i><u style="width:${Math.max(0, Math.min(1, w.skill - i)) * 100}%"></u></i>`).join('')}</span>`;
      if (UI.sub === 'rynek') {
        const cnt = {}; s.workers.forEach((w) => { cnt[w.trade] = (cnt[w.trade] || 0) + 1; });
        h += `<p class="mut">${_f('Nowi kandydaci za {0}.', dni(Math.max(1, Math.ceil(s.candDay - s.day))))}</p>`;
        return h + (s.cands.map((w) => `<div class="card wk" data-k="c${w.id}">${hat(w.trade)}<div><b>${esc(w.n)}</b><div class="mut">${_f('{0}, masz {1}', TRADE[w.trade].n, cnt[w.trade] || 0)}</div></div>${btn('hire', w.id, _('Zatrudnij'), 'sm go', s.workers.length >= Sim.maxWorkers(s))}<div class="ft mut">${sk(w)} <span>${zl(w.wage)} ${_('dziennie')}</span></div></div>`).join('') || `<div class="card hint">${_('Wszyscy chętni już zatrudnieni.')}</div>`);
      }
      const wages = s.workers.reduce((a, w) => a + w.wage, 0), mor = s.workers.reduce((a, w) => a + w.morale, 0) / (s.workers.length || 1);
      h += `<div class="card"><dl style="margin:0"><dt>${_('Płace dziennie')}</dt><dd>${zl(wages * (s.overtime ? 1.45 : 1))}</dd><dt>${_('Średnie morale')}</dt><dd class="${mor < 40 ? 'bad' : ''}">${num(mor)}/100</dd></dl><div class="bt">${btn('bonus', 0, _f('Wypłać premię ({0})', zl(s.workers.length * 350)), 'sm', s.bonusDay > s.day)}</div></div>
      <button class="tg" data-act="hirebot" aria-pressed="${!!s.auto.hire}"><span><b>${_('Kierownik kadr')}</b><small>${_('Sam zatrudnia fachowców i brygadzistów, których brakuje na budowach')}</small></span></button>
      <button class="tg" data-act="over" aria-pressed="${s.overtime}"><span><b>${_('Nadgodziny')}</b><small>${_('Tempo +28%, płace +45%, morale i bezpieczeństwo spadają')}</small></span></button>`;
      const opt = s.projects.map((p) => [p.id, _f('{0} (dz. {1})', TYPE[p.type].n, p.plot + 1)]);
      return h + s.workers.slice().sort((a, b) => Object.keys(TRADE).indexOf(a.trade) - Object.keys(TRADE).indexOf(b.trade) || b.skill - a.skill).map((w) => `<div class="card wk" data-k="w${w.id}">${hat(w.trade)}<div><b>${esc(w.n)}</b><div class="mut">${TRADE[w.trade].n}, ${zl(w.wage)}${_('/dzień')}</div></div>${btn('fire', w.id, _('Zwolnij'), 'sm')}<div class="ft">${sk(w)}<span class="mut ${w.morale < 35 ? 'bad' : ''}">${_f('morale {0}', num(w.morale))}</span>${w.sick ? `<span class="tag">${_f('Zwolnienie {0}', dni(Math.ceil(w.sick)))}</span>` : ''}<select id="w${w.id}" data-pin="${w.id}" aria-label="${_f('Przydział: {0}', esc(w.n))}"><option value="auto"${w.pin ? '' : ' selected'}>${_('Automatycznie')}${!w.pin && w.site ? ': ' + (opt.find((o) => o[0] === w.site) || ['', '?'])[1] : !w.pin ? ': ' + _('wolny') : ''}</option>${opt.map((o) => `<option value="${o[0]}"${w.pin && w.site === o[0] ? ' selected' : ''}>${_f('Tylko {0}', o[1])}</option>`).join('')}</select></div></div>`).join('');
    },
    bryg() {
      const hatF = '<svg class="hat" viewBox="0 0 30 22"><path d="M4 16a11 11 0 0 1 22 0z" fill="#fff" stroke="#17181a" stroke-width="1.5"/><path d="M1.5 16h27v3h-27z" fill="#fff" stroke="#17181a" stroke-width="1.5"/><path d="M13 5h4v11h-4z" fill="#2c6fb0"/></svg>';
      const lv = (f) => `<span class="sk" title="${_f('Poziom {0} z 5', f.lvl)}">${[1, 2, 3, 4, 5].map((i) => `<i><u style="width:${f.lvl >= i ? 100 : f.lvl === i - 1 ? Math.max(0, Math.min(1, (f.xp - FXP[f.lvl]) / (FXP[i] - FXP[f.lvl]))) * 100 : 0}%${f.lvl >= i ? '' : ';opacity:.45'}"></u></i>`).join('')}</span>`;
      const card = (f, b, ft) => `<div class="card wk">${hatF}<div><b>${esc(f.n)}</b><div class="mut">${TRAIT[f.tr].n}</div></div>${b}<div class="ft" style="display:block"><p class="mut">${TRAIT[f.tr].d}</p><p style="font-size:14px;margin:3px 0 7px"><b>${_('Daje:')}</b> ${Sim.foreTxt(f)}</p><div class="row">${lv(f)}<span class="mut">${_f('poziom {0}, {1}/dzień', f.lvl, zl(f.wage))}</span>${ft || ''}</div></div></div>`;
      if (s.level < 2) return `<div class="card hint">${_f('Brygadzistów zatrudnisz od poziomu {0}.', 2)}</div>`;
      const opt = s.projects.map((p) => [p.id, _f('{0} (dz. {1})', TYPE[p.type].n, p.plot + 1)]), full = s.fore.length >= Sim.maxFore(s);
      let h = `<p class="mut">${_('Brygadzista prowadzi jedną budowę i ma jedną mocną cechę. Uczy się z każdym etapem. Miejsce na kolejną osobę dostajesz co dwa poziomy firmy.')}</p>`;
      h += s.fore.map((f) => card(f, btn('forefire', f.id, _('Zwolnij'), 'sm'), `<select data-fore="${f.id}" aria-label="${_f('Przydział: {0}', esc(f.n))}"><option value="auto"${f.pin ? '' : ' selected'}>${_('Automatycznie')}${!f.pin ? (f.site ? ': ' + (opt.find((o) => o[0] === f.site) || ['', '?'])[1] : ': ' + _('wolne')) : ''}</option>${opt.map((o) => `<option value="${o[0]}"${f.pin && f.site === o[0] ? ' selected' : ''}>${_f('Tylko {0}', o[1])}</option>`).join('')}</select>`)).join('');
      h += `<h3 style="font-size:20px;margin-top:6px">${_('Szukają pracy')}</h3><p class="mut">${_f('Nowe osoby za {0}.', dni(Math.max(1, Math.ceil(s.fday - s.day))))}</p>` + (s.fcand.map((f) => card(f, btn('forehire', f.id, full ? _('Brak miejsca') : _('Zatrudnij'), 'sm go', full))).join('') || `<div class="card hint">${_('Na razie nikt się nie zgłosił.')}</div>`);
      return h;
    },
    materialy() {
      const d = Sim.demand(s), cap = Sim.capacity(s), vol = Sim.stockVol(s), dl = Sim.deliv(s);
      let h = `<button class="tg" data-act="automat" aria-pressed="${s.auto.mat}"><span><b>${_('Zaopatrzeniowiec')}</b><small>${_('Sam zamawia brakujące materiały prosto na budowę, 7% drożej')}</small></span></button>
      <div class="card"><div class="row"><b class="gr">${_('Magazyn')}</b><span class="mut">${_f('{0} z {1} miejsc', num(vol), num(cap))}</span></div><div style="margin:6px 0">${bar(vol / cap, vol > cap * 0.9 ? 'r' : 'y')}</div><p class="mut">${_f('Kupuj na zapas, gdy ceny spadają. Duże zamówienia są do 6% tańsze, dostawa kosztuje {0}. Ilość możesz też wpisać ręcznie. Nadwyżkę sprzedasz za 70% ceny.', zl(dl.c))}</p>${(() => { const l = s.upg.magazyn, c = UPG.magazyn.cost[l]; if (c === undefined) return `<p class="ok" style="margin-top:6px"><b>${_('Magazyn rozbudowany do końca.')}</b></p>`; const rq = Math.min(LEVELS.length - 1, l + 1), lk = s.level < rq; return `<div class="bt">${btn('upg', 'magazyn', lk ? _f('Większy magazyn od poziomu firmy {0}', rq) : _f('Podwój magazyn za {0}', big(c)), lk ? 'sm' : 'sm go', lk || s.cash < c)}</div>`; })()}</div>`;
      for (const k in MAT) {
        const m = MAT[k], df = s.price[k] / m.p - 1, inc = Sim.incoming(s, k), miss = Math.max(0, d[k] - s.stock[k] - inc), room = Math.max(0, (cap - vol) / m.vol), ph = s.ph[k], mn = Math.min(...ph, m.p * 0.85), mx = Math.max(...ph, m.p * 1.15);
        const st = k === 'stal' ? [2, 10] : k === 'inst' || k === 'wyk' ? [5, 25] : [10, 50], sur = Math.max(0, s.stock[k] - d[k]), fit = Math.floor(room * 10) / 10;
        h += `<div class="card" data-k="m${k}"><div class="row"><h3 class="gr">${m.n}</h3><svg class="spark" viewBox="0 0 92 30" aria-hidden="true"><path d="M0 ${30 - (m.p - mn) / (mx - mn) * 30}H92" stroke="#c9c6bd" stroke-dasharray="3 3"/><polyline fill="none" stroke="#17181a" stroke-width="2" points="${ph.map((v, i) => (ph.length > 1 ? i / (ph.length - 1) * 92 : 0).toFixed(1) + ',' + (30 - (v - mn) / (mx - mn) * 30).toFixed(1)).join(' ')}"/></svg></div>
        <dl><dt>${_f('Cena za {0}', m.u)}</dt><dd>${zl(s.price[k])} <span class="${df > 0.03 ? 'bad' : df < -0.03 ? 'ok' : ''}">(${df >= 0 ? '+' : ''}${num(df * 100)}%)</span></dd><dt>${inc > 0.05 ? _('W magazynie i w drodze') : _('W magazynie')}</dt><dd>${num(s.stock[k], 1)}${inc > 0.05 ? ' + ' + num(inc, 1) : ''} ${m.u}</dd><dt>${_('Potrzeba na budowy')}</dt><dd>${num(d[k], 1)} ${m.u}</dd></dl>
        <div class="q3">${st.map((q) => btn('buy', k + ':' + q, _f('Kup {0}', q), 'sm', q > room + 0.01)).join('')}${btn('buy', k + ':' + Math.min(miss, room).toFixed(1), miss <= 0.1 ? _('Nic nie brakuje') : room < 0.5 ? _('Brak miejsca') : _f('Brakujące {0}', num(Math.min(miss, room), 1)), 'sm' + (miss > 0.1 ? ' go' : ''), miss <= 0.1 || room < 0.5)}</div>
        <div class="qi"><input type="number" id="q-${k}" data-qin="${k}" min="0" step="any" inputmode="decimal" placeholder="${_f('Ilość ({0})', m.u)}" aria-label="${_f('Ile kupić: {0}', m.n)}">${btn('buyq', k, _('Kup'), 'sm go', fit < 0.1)}${btn('buy', k + ':' + fit, _('Do pełna'), 'sm', fit < 0.1, ` title="${_f('Zmieści się jeszcze {0} {1}', num(fit, 1), m.u)}"`)}</div>
        <div class="sl"><span class="mut">${sur >= 1 ? _f('Nadwyżka ponad potrzeby budów: {0} {1}', num(sur, 1), m.u) : _('Brak nadwyżki do sprzedania')}</span>${btn('sellmat', k, _('Sprzedaj nadwyżkę'), 'sm', sur < 1)}</div></div>`;
      }
      return h;
    },
    sprzet() {
      let h = `<button class="tg" data-act="mech" aria-pressed="${!!s.auto.serw}"><span><b>${_('Mechanik')}</b><small>${_('Sam serwisuje sprzęt, zanim się zepsuje')}</small></span></button><p class="mut" style="margin-top:4px">${_('Brakujący sprzęt wynajmuje się sam, na dni pracy. Własny kosztuje tylko utrzymanie, ale się zużywa.')}</p>`;
      for (const k in MACH) {
        const m = MACH[k], own = s.mach.filter((x) => x.k === k);
        h += `<div class="card"><div class="row"><h3 class="gr">${m.n}</h3><span class="mut">${_f('masz {0}', own.length)}</span></div><p class="mut">${m.d}</p><dl>${m.rent ? `<dt>${_('Wynajem')}</dt><dd>${zl(m.rent)}${_('/dzień')}</dd>` : ''}<dt>${_('Utrzymanie własnego')}</dt><dd>${zl(m.up)}${_('/dzień')}</dd></dl>
        ${own.map((x) => { const p = s.projects.find((q) => q.id === x.site); return `<div style="border-top:1px solid var(--ln);margin-top:10px;padding-top:8px"><div class="row" style="margin-bottom:5px"><span class="gr">${x.rep > s.day ? `<span class="tag">${_('W naprawie')}</span>` : p ? TYPE[p.type].n : _('Stoi w bazie')}</span><span class="mut">${_f('stan {0}%', num(x.cond))}</span></div>${bar(x.cond / 100, x.cond < 45 ? 'r' : '')}<div class="bt">${btn('service', x.id, _f('Serwis {0}', zl(Sim.serviceCost(s, x))), 'sm', x.cond > 97)}${btn('sellm', x.id, _f('Sprzedaj {0}', zl(Sim.machValue(x))), 'sm')}</div></div>`; }).join('')}
        <div class="bt">${btn('buym', k, _f('Kup za {0}', zl(m.buy)), 'go', s.cash < m.buy)}</div></div>`;
      }
      return h;
    },
    firma() {
      const nx = LEVELS[s.level + 1], lo = LEVELS[s.level], un = Object.keys(TYPE).filter((k) => TYPE[k].lvl === s.level + 1 && !TYPE[k].mega && Sim.here(s, k)).map((k) => Lang.lc(TYPE[k].n)).concat(s.level + 1 === Sim.WIE.lvl ? _('kreator wieżowców') : []);
      let h = `<div class="card"><div class="row"><h3 class="gr">${_f('Poziom {0}: {1}', s.level, LVNAME[s.level])}</h3></div><div style="margin:8px 0 6px">${bar(nx ? (s.xp - lo) / (nx - lo) : 1, 'y')}</div><p class="mut">${nx ? `${_f('Doświadczenie {0} z {1}.', s.xp, nx)} ${un.length ? _f('Następny poziom odblokuje: {0}.', un.join(', ')) : window.FD.lvGain(s.level + 1) ? _f('Następny poziom da na stałe: {0}.', window.FD.lvGain(s.level + 1)[1]) : _('Następny poziom podniesie limit kredytu i rangę firmy.')}` : _('Najwyższy poziom. Całe miasto Cię zna.')}</p><dl><dt>${_('Oddane budynki')}</dt><dd>${s.done}</dd><dt>${_('Renoma')}</dt><dd>${num(s.rep)}/100</dd></dl></div>`;
      if (Sim.canMove(s)) h += `<div class="card nx"><h3>${_('Nowe miasto')}</h3><p class="mut">${_f('Twoja firma jest gotowa na kolejny start. Wybierasz miasto z własnymi zasadami i dostajesz stały bonus. {0} zostaje w swoim zapisie.', CITY[s.city].n)}</p><div class="bt">${btn('move', 0, _('Wybierz miasto'), 'go')}</div></div>`;
      if (s.legacy.length) h += `<div class="card"><h3>${_('Droga firmy')}</h3><ul class="log">${s.legacy.map((l) => `<li style="grid-template-columns:1fr auto"><span>${_f('{0}, oddane budynki: {1}', CITY[l.city].n, l.done)}</span><b>${big(l.v)}</b></li>`).join('')}</ul><ul class="perks">${Object.keys(s.perks).map((k) => `<li><b>${PERK[k].n}${s.perks[k] > 1 ? ' ×' + s.perks[k] : ''}:</b> ${PERK[k].d}</li>`).join('')}</ul></div>`;
      const cv = Sim.chalView(s);
      if (cv) h += `<div class="card"><div class="row"><h3 class="gr">${_('Wyzwania miesiąca')}</h3><span class="mut">${_f('zostało {0}', dni(cv.left))}</span></div>${chal(cv, true)}${cv.bonus ? `<p class="mut" style="margin-top:8px">${cv.all ? `<b class="ok">${_('Komplet zaliczony.')}</b>` : _f('Za komplet trzech dodatkowo {0} i renoma +2.', big(cv.bonus))}</p>` : ''}</div>`;
      if (s.nem) { const B = Sim.boss(s), bv = Sim.betView(s); h += `<div class="card"><div class="row"><h3 class="gr">${_f('Rywal: {0}', B.n)}</h3><span class="tag ${s.nem.l >= s.nem.w ? 'g' : ''}">${s.nem.l} : ${s.nem.w}</span></div><p class="mut">${esc(s.nem.f)}. ${B.d}</p>${bv ? duel(bv) : `<p class="mut" style="margin-top:6px">${_('Co jakiś czas proponuje zakład albo podbija cenę działki, którą chcesz kupić. Wynik po prawej: wygrane i przegrane.')}</p>`}</div>`; }
      for (const k in UPG) {
        const u = UPG[k], l = s.upg[k], c = u.cost[l], rq = Math.min(LEVELS.length - 1, l + 1), lock = c !== undefined && s.level < rq;
        h += `<div class="card"><div class="row"><h3 class="gr">${u.n}</h3><span class="mut">${_f('poziom {0} z {1}', l, u.cost.length)}</span></div><p class="mut">${u.d}.</p><div class="bt">${c === undefined ? `<b class="ok">${_('Rozbudowane do końca')}</b>` : btn('upg', k, lock ? _f('Wymaga poziomu firmy {0}', rq) : _f('Rozbuduj za {0}', zl(c)), lock ? '' : 'go', lock || s.cash < c)}</div></div>`;
      }
      const own = s.plots.filter((p) => p.own && p.st === 'built').length, land = s.plots.filter((p) => p.land).length;
      const B = Sim.BADGES, got = s.badges || {}, medal = '<svg viewBox="0 0 24 24"><path d="M7 1h4l1 5-3 2zM17 1h-4l-1 5 3 2z"/><circle cx="12" cy="15" r="7.5"/><path fill="#fff" d="M12 10.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1-2.8-1.6-2.8 1.6.6-3.1-2.3-2.1 3.1-.4z"/></svg>';
      h += `<div class="card"><div class="row"><h3 class="gr">${_('Odznaki')}</h3><span class="mut">${_f('{0} z {1}', Object.keys(got).length, B.length)}</span></div><div class="badges">${B.map((b) => `<div class="bd${got[b.id] !== undefined ? ' on' : ''}">${medal}<span><b>${b.n}</b><small>${esc(b.d)}</small></span></div>`).join('')}</div></div>`;
      const rk = Sim.ranking(s), me = rk.findIndex((r) => r.me) + 1;
      h += `<div class="card"><div class="row"><h3 class="gr">${_('Ranking firm regionu')}</h3><span class="tag ${me === 1 ? 'g' : ''}">${_f('{0}. miejsce', me)}</span></div><ul class="log" style="margin-top:8px">${rk.map((r, i) => { const a = r.me ? null : Sim.firmAssets(s, r.n); return `<li style="display:block;${r.me ? 'background:#fff6c7;' : ''}"><div class="row"><span class="gr"><b>${i + 1}.</b> ${esc(r.n)}${r.me ? ` (${_('Ty')})` : ''}</span><b>${big(r.v)}</b></div>${a ? `<div class="row mut" style="margin-top:2px"><span class="gr">${_f('{0} bud. w mieście, {1} w budowie', a.b.length, a.r.length)}</span>${btn('buyfirm', esc(r.n), s.level < 4 ? _f('Od poziomu {0}', 4) : _('Przejmij'), 'sm', s.level < 4 || s.cash < r.v)}</div>` : ''}</li>`; }).join('')}</ul><p class="mut" style="margin-top:8px">${_('Przejęta firma oddaje Ci budynki na wynajem i rozpoczęte budowy. Znika z przetargów i nie zajmuje już działek.')}</p></div>`;
      h += `<div class="card"><h3>${_('Twoje nieruchomości')}</h3><p class="mut">${own || land ? _f('Budynki: {0}, działki na zapas: {1}. Czynsze {2} dziennie.', own, land, zl(Sim.rentTotal(s))) : _('Jeszcze nic. Kliknij wolną działkę w mieście, aby kupić grunt albo coś postawić.')}</p><div class="bt">${btn('tab', 'miasto', _('Zakładka Miasto'), 'sm')}</div></div>`;
      h += `<div class="card"><h3>${_('Kronika firmy')}</h3><ul class="log" style="margin-top:8px">${(s.chron || []).slice(0, 40).map((l) => `<li style="grid-template-columns:78px 1fr"><time>${Sim.dateOf(l.d).toLocaleDateString(Lang.loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time><span>${esc(Lang.re(l.m))}</span></li>`).join('')}</ul></div>`;
      return h;
    },
    finanse() {
      const H = s.hist, mn = Math.min(0, ...H.map((x) => x.c)), mx = Math.max(1, ...H.map((x) => x.c)), y = (v) => 110 - (v - mn) / (mx - mn) * 104, t = s.totals, lim = Sim.creditLimit(s), un = s.level < 3 ? 50000 : s.level < 5 ? 250000 : 1000000;
      const pts = H.map((x, i) => (H.length > 1 ? i / (H.length - 1) * 340 : 0).toFixed(1) + ',' + y(x.c).toFixed(1)).join(' '), costs = [[_('Materiały'), t.mat], [_('Płace'), t.lab], [_('Wynajem sprzętu'), t.rent], [_('Inwestycje i reszta'), t.other]], cm = Math.max(...costs.map((c) => c[1]), 1);
      return spon() + `<div class="card"><h3>${_('Stan konta')}</h3><svg viewBox="0 0 340 116" style="width:100%;margin-top:8px" role="img" aria-label="${_('Wykres stanu konta')}"><polygon fill="#f7c600" points="0,${y(0).toFixed(1)} ${pts} 340,${y(0).toFixed(1)}"/><polyline fill="none" stroke="#17181a" stroke-width="2.5" points="${pts}"/><path d="M0 ${y(0)}H340" stroke="#17181a"/></svg><dl><dt>${_('Najwięcej')}</dt><dd>${big(mx)}</dd><dt>${_('Bieżący miesiąc')}</dt><dd class="${s.month.inc >= s.month.exp ? 'ok' : 'bad'}">${zl(s.month.inc - s.month.exp)}</dd><dt>${_('Wartość firmy')}</dt><dd>${big(Sim.companyValue(s))}</dd><dt>${_('Przychody łącznie')}</dt><dd>${big(t.inc)}</dd>${t.czynsz ? `<dt>${_('W tym czynsze')}</dt><dd>${big(t.czynsz)}</dd>` : ''}</dl></div>
      <div class="card"><h3>${_('Na co poszły pieniądze')}</h3><div style="display:grid;gap:8px;margin-top:8px">${costs.map((c) => `<div><div class="row"><span class="gr">${c[0]}</span><b>${big(c[1])}</b></div>${bar(c[1] / cm)}</div>`).join('')}</div></div>
      <div class="card"><h3>${_('Kredyt')}</h3><dl><dt>${_('Zadłużenie')}</dt><dd>${zl(s.loan)}</dd><dt>${_('Limit')}</dt><dd>${zl(lim)}</dd><dt>${_('Odsetki')}</dt><dd>${zl(s.loan * 0.0005)}${_('/dzień')}</dd></dl><div class="bt">${btn('loan', un, _f('Pożycz {0}', zl(un)), '', s.loan + un > lim)}${btn('repay', un, _f('Spłać {0}', zl(Math.min(un, s.loan) || un)), '', !s.loan || s.cash <= 0)}</div><p class="mut" style="margin-top:8px">${_f('Bankructwo grozi, gdy konto spadnie poniżej {0} na dłużej niż 14 dni.', zl(Sim.debtFloor(s)))}</p></div>
      <div class="card"><h3>${_('Dziennik')}</h3><ul class="log">${s.log.slice(0, 40).map((l) => `<li><time>${Sim.dateOf(l.d).toLocaleDateString(Lang.loc, { day: 'numeric', month: 'short', timeZone: 'UTC' })}</time><span class="${l.k === 'bad' ? 'bad' : ''}">${esc(Lang.re(l.m))}</span></li>`).join('')}</ul></div>`;
    },
  };

  // reklama nagradzana: premia od sponsora (window.Ads istnieje tylko w aplikacjach i na portalu z grami)
  const adsOn = () => !!(window.Ads && Ads.ready);
  function spon() {
    if (!adsOn()) return '';
    if (Ads.portal) return sponPortal();
    const w = Sim.sponsorIn(s), r = Ads.rewardReady, no = !w && !r && Ads.rewardState === 'none';
    return `<div class="card nx"><div class="row"><h3 class="gr">${_('Sponsor')}</h3><b class="ok">+${big(Sim.sponsorAmt(s))}</b></div><p class="mut">${_('Obejrzyj krótką reklamę, a sponsor dorzuci pieniądze na firmę. Raz na 5 dni gry.')}</p>${no ? `<p class="mut">${_('Google nie ma teraz dla Ciebie reklamy. Gra sama próbuje dalej, możesz spokojnie budować.')}${Ads.rewardCode ? ` (${Ads.rewardCode})` : ''}</p>` : ''}<div class="bt">${btn('sponsor', 0, w ? _f('Sponsor wróci za {0}.', Lang.days(w)) : r ? _('Obejrzyj reklamę') : no ? _('Spróbuj ponownie') : _('Reklama się wczytuje…'), r && !w ? 'go' : 'sm', !!w || (!r && !no))}</div></div>`;
  }
  function sponPortal() {
    const w = Sim.sponsorIn(s), r = Ads.rewardReady && !w, m = w ? Lang.days(w) : Ads.wait ? Ads.wait + ' min' : '';
    const why = Ads.info === 'blokada' ? _('Sponsor nie może się pokazać, bo przeglądarka blokuje reklamy. Reszta gry działa normalnie.') : Ads.info === 'brak' ? _('Reklama nie jest teraz dostępna. Spróbuj za chwilę.') : '';
    return `<div class="card nx"><div class="row"><h3 class="gr">${_('Sponsor')}</h3><b class="ok">+${big(Sim.sponsorAmt(s))}</b></div><p class="mut">${_('Obejrzyj krótką reklamę, a sponsor dorzuci pieniądze na firmę. Raz na 5 dni gry.')}</p>${why ? `<p class="mut">${why}</p>` : ''}${Ads.info === 'blokada' ? '' : `<div class="bt">${btn('sponsor', 0, m ? _f('Sponsor wróci za {0}.', m) : _('Obejrzyj reklamę'), r ? 'go' : 'sm', !r)}</div>`}</div>`;
  }
  // lista wyzwań i pojedynek z rywalem (karta celu i zakładka Firma)
  const chal = (v, full) => `<ul class="chl">${v.list.map((c) => `<li class="${c.ok ? 'ok' : c.fail ? 'no' : ''}"><span>${c.t}${full ? `<small>${_f('Nagroda {0}', big(c.r))}</small>` : ''}</span><b>${c.ok ? _('gotowe') : c.fail ? _('nieudane') : c.end ? _('trwa') :c.big ? num(c.v / c.n * 100) + '%' : c.v + '/' + c.n}</b></li>`).join('')}</ul>`;
  const duel = (v) => `<div class="duel"><b>${_f('Zakład o {0}: {1}', big(v.stake), Lang.lc(TYPE[v.type].n))}</b><button data-act="plot" data-v="${v.p.plot}"><span>${_('Ty')}</span>${bar(v.me, 'g')}<i>${num(v.me * 100)}%</i></button><button data-act="plot" data-v="${v.r.plot}"><span>${v.B.n.split(' ')[0]}</span>${bar(v.he, 'r')}<i>${num(v.he * 100)}%</i></button></div>`;
  // doradca: najwyżej dwie rzeczy, które warto teraz zrobić
  function tips() {
    const t = [], free = Sim.maxProjects(s) - s.projects.length, idle = s.workers.filter((w) => !w.site && !w.sick).length, left = (o) => dni(Math.max(1, Math.ceil(o.exp - s.day)));
    if (s.cash < 0) t.push([_('Konto na minusie. Weź kredyt w Finansach albo wstrzymaj własne budowy.'), 'tab', 'finanse']);
    if (s.cash < 0 && adsOn() && !Sim.sponsorIn(s) && Ads.rewardReady) t.push([_f('Sponsor czeka z {0}. Obejrzyj reklamę w Finansach.', big(Sim.sponsorAmt(s))), 'tab', 'finanse']);
    const bl = s.projects.find((p) => p.block && p.block !== _('Wstrzymana') && p.block !== _('Przestój')); if (bl) t.push([TYPE[bl.type].n + ': ' + Lang.lc(bl.block) + '.', 'plot', bl.plot]);
    const tb = s.offers.find((o) => o.tender && !o.bid && o.exp - s.day <= 3); if (tb) t.push([_f('Przetarg na {0} rozstrzyga się za {1}. Złóż ofertę.', Lang.lc(TYPE[tb.type].n), left(tb)), 'tab', 'zlecenia']);
    const zb = s.offers.find((o) => o.br && o.type === o.br.ref); if (zb && free > 0) t.push([_f('{0} zamawia wieżowiec. Zaprojektuj go po swojemu.', esc(Lang.re(zb.client))), 'tab', 'zlecenia']);
    const ru = s.offers.find((o) => o.rush); if (ru && free > 0) t.push([_f('Pilne zlecenie: {0}, 30% drożej. Zostało {1}.', Lang.lc(TYPE[ru.type].n), left(ru)), 'tab', 'zlecenia']);
    if (free > 0 && s.offers.some((o) => !o.tender) && (idle >= 3 || !s.projects.length)) t.push([idle ? _f('{0} os. czeka bez pracy. Weź nowe zlecenie.', idle) : _('Masz miejsce na nową budowę.'), 'tab', 'zlecenia']);
    const br = !s.auto.serw && s.mach.find((m) => m.cond < 45); if (br) t.push([_f('{0} jest zużyta. Zrób serwis albo włącz mechanika.', MACH[br.k].n), 'tab', 'sprzet']);
    if (s.workers.length && s.workers.reduce((a, w) => a + w.morale, 0) / s.workers.length < 40) t.push([_('Morale ekipy spada. Pomoże premia albo mniej nadgodzin.'), 'tab', 'ekipa']);
    if (!s.auto.hire && Sim.maxFore(s) > s.fore.length && s.fcand.length && s.projects.length && s.cash > 120000) t.push([_('Masz wolne miejsce dla brygadzisty. Kandydaci czekają.'), 'foretab', 0]);
    if (s.won && Sim.canMove(s) && !s.seenMove) t.push([_('Możesz założyć firmę w nowym mieście.'), 'move', 0]);
    const rn = s.plots.find((p) => p.own && p.st === 'built' && p.q < 76 && s.cash > Sim.renoCost(s, p) * 5); if (rn) t.push([_f('{0} prosi o remont. Czynsz wzrośnie.', TYPE[rn.type].n), 'plot', rn.id]);
    if (s.level >= 2 && !s.plots.some((p) => p.own || p.land) && s.cash > 900000) t.push([_('Masz wolną gotówkę. Postaw dom na wynajem na wolnej działce.'), 'tab', 'miasto']);
    if (s.level >= 3 && s.cash > 1e6) { const im = Sim.improveAllCost(s); if (im && s.cash > im * 1.5) t.push([_('Stać Cię na ulepszenie wszystkich budynków. Czynsze wzrosną.'), 'tab', 'miasto']); }
    { const X = window.FD.DAR, k = Object.keys(X).filter((k) => (!s.dary || s.dary[k] === undefined) && s.level >= X[k].lvl && s.cash > X[k].cost * 1.6).pop(); if (k) t.push([_f('Stać Cię na dar dla miasta: {0}.', Lang.lc(X[k].n)), 'tab', 'miasto']); }
    if (free > 0 && s.asks) { const a = s.asks.list.find((q) => q.need.some((x) => Sim.askFor(s, q.d, x.k) && s.cash > Sim.estimate(x.k).total * 1.2)); if (a) t.push([_f('Prośba dzielnicy {0}: {1}.', DIST[a.d].n, a.need.filter((x) => Sim.askFor(s, a.d, x.k)).map((x) => Lang.lc(TYPE[x.k].n)).join(', ')), 'tab', 'miasto']); }
    if (!s.own && Sim.ownReady(s) && s.cash > 1e8) t.push([_('Możesz wytyczyć własną dzielnicę.'), 'tab', 'miasto']);
    return t.slice(0, 2);
  }
  // panel boczny: karta pod kursorem (albo pierwsza widoczna) zostaje w tym samym miejscu ekranu,
  // nawet gdy nad nią zniknie zlecenie albo zmieni się wysokość innej karty
  let ptr = null;
  $('p-body').addEventListener('pointermove', (e) => { ptr = [e.clientX, e.clientY]; });
  $('p-body').addEventListener('pointerleave', () => { ptr = null; });
  let view = null;
  function body(html, v) {
    const pb = $('p-body');
    // inna zakładka albo działka: zawsze od góry, bez trzymania karty
    if (v !== view) { view = v; ptr = null; put(pb, html); pb.scrollTop = 0; return; }
    if (pb._h === html) return;
    const anc = [], top = pb.getBoundingClientRect().top;
    if (ptr) { const e = document.elementFromPoint(ptr[0], ptr[1]), c = e && e.closest && e.closest('#p-body > [data-k]'); if (c) anc.push(c); }
    for (const c of pb.children) { if (anc.length > 3) break; if (c.dataset.k && c.getBoundingClientRect().bottom > top + 2) anc.push(c); }
    const y0 = anc.map((c) => c.getBoundingClientRect().top);
    put(pb, html);
    for (let i = 0; i < anc.length; i++) if (anc[i].isConnected && anc[i].parentNode === pb) { const d = anc[i].getBoundingClientRect().top - y0[i]; if (Math.abs(d) > 0.5) pb.scrollTop += d; break; }
  }
  function refresh() {
    if (!s) return; labT = 0;
    put($('dock'), Object.keys(TABS).map((k) => { const n = k === 'zlecenia' ? s.offers.length : k === 'budowy' ? s.projects.filter((p) => p.block && p.block !== _('Wstrzymana')).length : k === 'sprzet' ? s.mach.filter((m) => m.cond < 45).length : 0; return `<button data-act="tab" data-v="${k}" aria-pressed="${UI.tab === k}" aria-label="${TABS[k]}"><svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${I[k]}"/></svg>${TABS[k]}<em>${n || ''}</em></button>`; }).join(''));
    const sv = Sim.scenView(s), sa = sv && !sv.sc.end, g = sa ? null : Sim.goalOf(s), tp = tips(), cv = Sim.chalView(s), bv = Sim.betView(s); $('goal').hidden = !sa && !g && !tp.length && !cv && !bv;
    put($('goal'), (sa ? `<h3>${sv.S.n}</h3><p>${sv.S.goal}.</p><div style="margin:7px 0 4px">${bar(sv.p, 'y')}</div><small style="color:var(--k2)">${num(sv.p * 100)}%, ${_f('zostało {0}', dni(sv.left))}</small>` : g ? `<h3>${g.t}</h3><p>${g.h}</p><small>${_f('Nagroda {0}', zl(g.r))}</small>` : '') + (cv ? `<div class="sec"><b>${_f('Wyzwania, {0} do końca', dni(cv.left))}</b>${chal(cv)}</div>` : '') + (bv ? `<div class="sec">${duel(bv)}</div>` : '') + (tp.length ? `<div class="tips"><b>${_('Co teraz?')}</b>${tp.map(([t, a, v]) => `<button data-act="${a}" data-v="${v}">${esc(t)}</button>`).join('')}</div>` : ''));
    const open = UI.tab || UI.plot !== null; $('panel').hidden = !open; document.body.classList.toggle('open', !!open);
    if (open) { const t = UI.tab ? TABS[UI.tab] : s.plots[UI.plot].st === 'site' ? TYPE[s.projects.find((p) => p.plot === UI.plot).type].n : s.plots[UI.plot].st === 'zielen' ? window.FD.PLAN[s.plots[UI.plot].zone].n : _f('Działka {0}', UI.plot + 1); put($('p-title'), t); body(UI.tab ? P[UI.tab]() : P.plot(UI.plot), UI.tab ? UI.tab + ':' + UI.sub : 'p' + UI.plot); }
    const sm = innerWidth <= 820; Scene3D.S.inset = open && !sm ? $('panel').offsetWidth : 0; Scene3D.S.insetB = open && sm ? $('panel').offsetHeight : 0; Scene3D.S.selected = UI.plot;
  }
  const txt = (el, v) => { if (el._t !== v) { el._t = v; el.textContent = v; } }, wid = (el, v) => { v = v.toFixed(1) + '%'; if (el._w !== v) { el._w = v; el.style.width = v; } };
  const narrowTop = matchMedia('(max-width:820px)'); // na telefonie pełna ranga się nie mieści; jest w zakładce Firma
  let dDay = null, dTxt = '', spB = null;
  function top() {
    txt($('t-name'), s.name); txt($('t-rank'), narrowTop.matches ? _f('Poziom {0}', s.level) : _f('Poziom {0}, {1}', s.level, Lang.lc(LVNAME[s.level]))); const nx = LEVELS[s.level + 1]; wid($('t-xp'), nx ? (s.xp - LEVELS[s.level]) / (nx - LEVELS[s.level]) * 100 : 100);
    const c = $('t-cash').lastElementChild; txt(c, Math.abs(s.cash) >= 1e7 ? big(s.cash) : zl(s.cash)); { const k = s.cash < 0 ? 'neg' : ''; if (c.className !== k) c.className = k; } txt($('t-rep').lastElementChild, num(s.rep) + '/100');
    const d = $('t-date').children; txt(d[0], WEATHER[s.weather].n + (s.overtime ? ', ' + _('nadgodziny') : '')); if (dDay !== Math.floor(s.day)) { dDay = Math.floor(s.day); dTxt = Sim.dateOf(s.day).toLocaleDateString(Lang.loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); } txt(d[1], dTxt); wid(d[2].firstElementChild, s.day % 1 * 100);
    (spB || (spB = [...document.querySelectorAll('#speed button')])).forEach((b) => { const v = String(+b.dataset.v === UI.speed); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); });
  }

  // ---------- etykiety nad działkami ----------
  // treść etykiet składamy kilka razy na sekundę (i po każdej akcji gracza), a co klatkę tylko przesuwamy je za kamerą
  const lab = {}; let labT = 0, topH = 0;
  function labels() {
    const now = performance.now(); if (now >= labT) { labT = now + 200; labelList(); }
    for (const i in lab) {
      const e = lab[i], q = Scene3D.project(e._p || i, e._u), h = !q.ok || q.y < topH; if (e._hid !== h) e.hidden = e._hid = h; if (h) continue;
      const t = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%) scale(${Math.max(0.72, Math.min(1, 150 / q.d)).toFixed(2)})`, z = Math.round((2000 - q.d) / 4);
      if (e._tr !== t) { e._tr = t; e.style.transform = t; } if (e._z !== z) { e._z = z; e.style.zIndex = z; }
    }
  }
  function labelList() {
    topH = $('top').offsetTop + $('top').offsetHeight + 4; // etykieta wystająca zza górnego paska wygląda jak jego część
    const L = $('labels'), seen = {};
    const add = (i, c, html, up, pos, act) => {
      seen[i] = 1; let e = lab[i]; if (!e) { e = lab[i] = document.createElement('button'); e.tabIndex = -1; e.dataset.act = act || 'plot'; e.dataset.v = pos ? String(i).slice(1) : i; e.hidden = e._hid = true; L.appendChild(e); }
      if (e.className !== c) e.className = c; put(e, html); e._u = up; e._p = pos;
    };
    s.projects.forEach((p) => add(p.plot, 'si', `${TYPE[p.type].n}${bar(Sim.projProgress(p), 'y')}${p.block ? `<small>${p.block}</small>` : ''}`, 3));
    s.offers.forEach((o) => { if (!seen[o.plot] && s.plots[o.plot].st !== 'site') add(o.plot, 'of', (o.tender ? _('Przetarg:') + ' ' : '') + TYPE[o.type].n + '<br>' + big(o.price), 2); });
    s.plots.forEach((p) => { if (p.mega && p.st === 'free' && !seen[p.id]) add(p.id, 'of', _f('Teren pod: {0}', TYPE[p.mega].n), 6); else if (p.own && p.st === 'built' && !seen[p.id]) add(p.id, 'ow', _('Twoje'), 2); else if (p.land && !seen[p.id]) add(p.id, 'ow', _('Twoja działka'), 1.2); });
    const bt = Sim.betView(s); if (bt && !seen[bt.r.plot]) add(bt.r.plot, 'rv', `${_f('Zakład: {0}', bt.B.n)}${bar(bt.he, 'r')}`, 3);
    if (UI.showFree || UI.tab === 'miasto') {
      const k = Math.floor(s.day * 2) + ':' + s.plots.length; if (UI._lk !== k) { UI._lk = k; UI._lp = {}; Sim.freePlots(s).forEach((p) => { UI._lp[p.id] = Sim.landPrice(s, p); }); }
      // przy kilkuset wolnych działkach etykiety zjadały klatkę: pokazujemy 40 najbliższych środka widoku, kolejność liczona 4 razy na sekundę
      const now = performance.now(); if (!UI._ln || now - UI._lt > 250) { UI._lt = now; const C = Scene3D.ctl, PL = Scene3D.PLOT; UI._ln = Object.keys(UI._lp).map(Number).filter((id) => Sim.isFree(s.plots[id])).sort((a, b) => Math.hypot(PL[a].x - C.x, PL[a].z - C.z) - Math.hypot(PL[b].x - C.x, PL[b].z - C.z)).slice(0, 40); }
      UI._ln.forEach((id) => { if (!seen[id] && UI._lp[id] !== undefined && Sim.isFree(s.plots[id])) add(id, 'fr', _f('Działka {0}', id + 1) + '<br>' + big(UI._lp[id]), 1.2); });
    }
    if (s.own || UI.tab === 'miasto') { const O = s.own; if (UI.tab === 'miasto' && (O || Sim.ownReady(s))) add('down', 'dz' + (O ? '' : ' nx'), O ? esc(O.n) : _('Pola pod własną dzielnicę'), 26, Scene3D.distCenter('own'), 'district'); }
    if (UI.tab === 'miasto') DIST.forEach((D, d) => { if (d >= s.distOpen + 1) return; const c = Scene3D.distCenter(d); add('d' + d, 'dz' + (d === s.distOpen ? ' nx' : ''), d === s.distOpen ? _f('Wkrótce: {0}', D.n) : D.n + gw(d) + (Sim.askAt(s, d) ? `<br><small>${_('Prośba dzielnicy')}</small>` : ''), 26, c, 'district'); });
    for (const i in lab) if (!seen[i]) { lab[i].remove(); delete lab[i]; }
  }

  // ---------- minimapa ----------
  const MH = [-175, -105, -35, 35, 105, 175], MV = [-210, -140, -70, 0, 70, 140, 210], mHL = (z) => (Math.abs(z) === 105 ? 550 : 215), mVL = (x) => (Math.abs(x) === 70 ? 550 : 180);
  let mT = 0; const narrow = matchMedia('(max-width:1180px)'), mBase = document.createElement('canvas'); let mSig = '';
  const mGeo = () => { const c = $('mini'), S = Scene3D.S, k = Math.min(c.width / (2 * (S.bx + 45)), c.height / (2 * (S.bz + 45))); return { c, k, w: c.width, h: c.height }; };
  function mini() {
    const c = $('mini'); c.hidden = !UI.miniOn; if (!UI.miniOn) return;
    const now = performance.now(); if (now - mT < 120) return; mT = now;
    // te same warunki co w style.css; pytanie przeglądarki o styl kazało jej za każdym razem przeliczać stronę
    const bc = document.body.classList; if (narrow.matches || bc.contains('open') || bc.contains('walk') || bc.contains('photo') || bc.contains('title')) return;
    const { k, w, h } = mGeo(), X = (v) => w / 2 + v * k, Y = (v) => h / 2 + v * k;
    // samo miasto rysujemy od nowa tylko po zmianie, na co dzień przesuwa się tylko znacznik kamery
    let sg = [w, h, k, s.city, s.distOpen, UI.plot, !!s.own, Object.keys(s.dary || {})].join() + s.offers.map((o) => o.plot).join(); for (const p of s.plots) sg += p.st[0] + p.st[1] + (p.own ? 1 : p.land ? 2 : 0);
    if (sg !== mSig) { mSig = sg; mBase.width = w; mBase.height = h; miniBase(mBase.getContext('2d'), k, w, h, X, Y); }
    const x = c.getContext('2d'); x.drawImage(mBase, 0, 0);
    const C = Scene3D.ctl, cx = X(C.x), cz = Y(C.z), dx = -Math.sin(C.yaw), dz = -Math.cos(C.yaw);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.moveTo(cx - dx * 6, cz - dz * 6); const sp = 0.55, L = 26; [[-sp], [sp]].forEach(([a], i) => { const ca = Math.cos(a), sa = Math.sin(a), ex = dx * ca - dz * sa, ez = dx * sa + dz * ca; if (i) x.lineTo(cx + ex * L, cz + ez * L); else x.lineTo(cx + ex * L, cz + ez * L); }); x.closePath(); x.fill();
    x.fillStyle = '#ffffff'; x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cz, 4, 0, 7); x.fill(); x.stroke();
  }
  function miniBase(x, k, w, h, X, Y) {
    const F = window.FD;
    x.fillStyle = '#7c9055'; x.fillRect(0, 0, w, h); if (s.city === 'jantar') { x.fillStyle = '#3f8fae'; x.fillRect(0, 0, w, Math.max(0, Y(-392))); }
    F.DIST.concat([F.DIST.own]).forEach((D, d) => { if (d < s.distOpen || (d === F.DIST.length && s.own)) return; x.fillStyle = '#b9ad5c'; D.blocks.forEach(([cc, r]) => x.fillRect(X((cc - 1.5) * 70 - 30), Y((r - 1) * 70 - 30), 60 * k, 60 * k)); });
    x.fillStyle = '#3d4145'; x.fillRect(X(-63), Y(-28), 56 * k, 56 * k); x.fillStyle = '#f7c600'; x.fillRect(X(-39), Y(-4), 8 * k, 8 * k);
    const PL = Scene3D.PLOT, of = new Set(s.offers.map((o) => o.plot));
    s.plots.forEach((p) => {
      const q = PL[p.id], r = q.r || 14, a = q.r ? 52 : 12.5;
      x.fillStyle = p.st === 'site' ? '#f7c600' : p.st === 'rival' ? '#e8541f' : p.st === 'built' ? (p.own ? '#1fa463' : '#e9e6dc') : p.land ? '#86e0a8' : p.st === 'ruin' ? '#8a7a5c' : p.st === 'zielen' ? { park: '#5f9a4a', rynek: '#c99a72', sport: '#5aa3b8' }[p.zone] : '#8ea862';
      x.fillRect(X(q.x - a), Y(q.z - a * (q.r ? 0.9 : 1)), 2 * a * k, 2 * a * (q.r ? 0.9 : 1) * k);
      if (of.has(p.id) || UI.plot === p.id) { x.strokeStyle = UI.plot === p.id ? '#ffffff' : '#f7c600'; x.lineWidth = 2; x.strokeRect(X(q.x - r), Y(q.z - r), 2 * r * k, 2 * r * k); }
    });
    x.strokeStyle = '#45484b'; x.lineWidth = Math.max(1.4, 7 * k); x.beginPath();
    MH.forEach((z) => { const L = mHL(z); x.moveTo(X(-L), Y(z)); x.lineTo(X(L), Y(z)); }); MV.forEach((v) => { const L = mVL(v); x.moveTo(X(v), Y(-L)); x.lineTo(X(v), Y(L)); });
    F.DIST.concat([F.DIST.own]).forEach((D, d) => { if (d === F.DIST.length ? !s.own : !D.outer || d >= s.distOpen) return; D.blocks.forEach(([cc, r]) => { const bx = (cc - 1.5) * 70, bz = (r - 1) * 70; x.moveTo(X(bx - 40), Y(bz - 35)); x.lineTo(X(bx + 40), Y(bz - 35)); x.moveTo(X(bx - 40), Y(bz + 35)); x.lineTo(X(bx + 40), Y(bz + 35)); x.moveTo(X(bx - 35), Y(bz - 35)); x.lineTo(X(bx - 35), Y(bz + 35)); x.moveTo(X(bx + 35), Y(bz - 35)); x.lineTo(X(bx + 35), Y(bz + 35)); }); });
    if (s.plots.some((p) => p.mega)) F.MEGA.forEach((m) => { if (Math.abs(m.x) < 1) { x.moveTo(X(0), Y(Math.sign(m.z) * 180)); x.lineTo(X(0), Y(Math.sign(m.z) * 252)); } else { x.moveTo(X(Math.sign(m.x) * 215), Y(0)); x.lineTo(X(Math.sign(m.x) * 290), Y(0)); } });
    x.stroke();
    const dr = s.dary || {}; if (dr.zalew !== undefined) { x.fillStyle = '#4a9cc0'; x.beginPath(); x.ellipse(X(85), Y(440), 62 * k, 40 * k, 0, 0, 7); x.fill(); } if (dr.kolo !== undefined) { x.strokeStyle = '#d4213d'; x.lineWidth = 1.5; x.beginPath(); x.arc(X(-30), Y(430), Math.max(3, 22 * k), 0, 7); x.stroke(); } if (dr.tramwaj !== undefined) { x.strokeStyle = '#e8a31c'; x.lineWidth = 1; x.strokeRect(X(-210), Y(-175), 420 * k, 350 * k); }
  }
  function miniPick(e) {
    const { c, k, w, h } = mGeo(), r = c.getBoundingClientRect(), px = (e.clientX - r.left) * c.width / r.width, py = (e.clientY - r.top) * c.height / r.height;
    const wx = (px - w / 2) / k, wz = (py - h / 2) / k, PL = Scene3D.PLOT, S = Scene3D.S;
    const p = s.plots.find((q) => { const L = PL[q.id], a = L.r || 14; return Math.abs(L.x - wx) < a && Math.abs(L.z - wz) < a; });
    return p ? { plot: p.id } : { x: Math.max(-S.bx, Math.min(S.bx, wx)), z: Math.max(-S.bz, Math.min(S.bz, wz)) };
  }

  // dymki: powtórka tej samej wiadomości podbija licznik, a przy zalewie (szybkie tempo) nadmiar idzie tylko do dziennika
  let tTimes = [];
  const fade = (d, ms) => { clearTimeout(d._t); d._t = setTimeout(() => { d.classList.add('out'); d._t = setTimeout(() => d.remove(), 320); }, ms); };
  function toast(m, k) {
    const t = $('toasts'), now = performance.now(), ms = k === 'bad' || k === 'gold' ? 6500 : 4200;
    const small = document.body.classList.contains('open') && innerWidth <= 820;
    if (small && k !== 'bad' && k !== 'gold' && k !== 'warn') return; // reszta i tak trafia do dziennika
    const same = [...t.children].find((x) => x._m === m && !x.classList.contains('out'));
    if (same) { same._n = (same._n || 1) + 1; same.textContent = m + ' (×' + same._n + ')'; fade(same, ms); return; }
    tTimes = tTimes.filter((x) => now - x < 2500);
    if (tTimes.length >= 4 && k !== 'gold') {
      let mo = t.querySelector('.more'); if (!mo || mo.classList.contains('out')) { mo = document.createElement('div'); mo.className = 'more'; mo._n = 0; t.appendChild(mo); }
      mo._n++; mo.textContent = '+' + mo._n + ' ' + Lang.plural(mo._n, ['wiadomość', 'wiadomości', 'wiadomości'], ['message', 'messages'], ['Nachricht', 'Nachrichten']) + ' ' + _('w Dzienniku (zakładka Finanse)'); fade(mo, 4200); return; // i18n-skip (formy liczby mnogiej podane wprost)
    }
    tTimes.push(now);
    const d = document.createElement('div'); d.className = k || ''; d._m = m; d.textContent = m; const mo = t.querySelector('.more'); t.insertBefore(d, mo || null);
    while (t.children.length > (small ? 1 : 5)) t.firstChild.remove();
    fade(d, ms);
  }

  // ---------- okna ----------
  const dq = []; let cur = null;
  function dialog(o) { dq.push(o); if (!cur) showD(); }
  function showD() { cur = dq.shift() || null; const d = $('dlg'); if (!cur) { if (d.open) d.close(); return; } d.innerHTML = `<h2>${cur.t}</h2><div>${cur.h}<div class="op">${cur.o.map((x, i) => `<button class="b ${x[2] || ''}" data-dlg="${i}">${x[0]}</button>`).join('')}</div></div>`; if (!d.open) d.showModal(); }
  function answer(i) { const c = cur; if (!c) return; const r = c.o[i][1] && c.o[i][1](); if (typeof r === 'string' && r) { $('dlg').innerHTML = `<h2>${c.t}</h2><div><p>${esc(r)}</p><div class="op"><button class="b go" data-dlg="0">${_('Dalej')}</button></div></div>`; cur = { t: c.t, o: [[_('Dalej')]] }; return; } showD(); }
  $('dlg').addEventListener('cancel', (e) => { e.preventDefault(); if (cur && cur.esc !== undefined) answer(cur.esc); });
  $('dlg').addEventListener('click', (e) => { const b = e.target.closest('[data-dlg]'); if (b) { Sfx.click(); answer(+b.dataset.dlg); } });

  const star = '<svg class="X" viewBox="0 0 24 24"><path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z"/></svg>';
  const doneCard = (r) => ({ t: _('Budowa oddana'), h: `<h3 style="font-size:25px">${TYPE[r.type].n}</h3><div class="stars" role="img" aria-label="${_f('Ocena {0} na 5', Math.round(r.q / 20))}">${[1, 2, 3, 4, 5].map((i) => star.replace('X', r.q >= i * 20 - 12 ? 'on' : '')).join('')}</div><dl style="font-size:16px">${r.own ? `<dt>${_('Wartość rynkowa')}</dt><dd>${zl(r.value)}</dd>` : `<dt>${_('Ostatnia płatność')}</dt><dd>${zl(r.last)}</dd>`}${r.pen ? `<dt>${_f('Kara za {0} opóźnienia', dni(r.late))}</dt><dd class="bad">−${zl(r.pen)}</dd>` : ''}${r.bon ? `<dt>${_('Premia za jakość')}</dt><dd class="ok">+${zl(r.bon)}</dd>` : ''}<dt>${_('Czas budowy')}</dt><dd>${dni(r.days)}</dd><dt>${r.own ? _('Zysk przy sprzedaży') : _('Zysk z budowy')}</dt><dd class="${r.profit >= 0 ? 'ok' : 'bad'}">${zl(r.profit)}</dd><dt>${_('Doświadczenie')}</dt><dd>+${r.xp}</dd></dl>${r.fore ? `<p class="mut" style="margin-top:10px">${_f('Brygadzista: {0}.', esc(r.fore))}</p>` : ''}${r.fan ? `<p class="ok" style="margin-top:10px">${_f('<b>{0}</b> jest zadowolony i będzie wracać z nowymi zleceniami.', esc(Lang.re(r.fan)))}</p>` : ''}`, o: [[_('Świetnie'), null, 'go'], [_('Obejrzyj z bliska'), () => { A.walk(r.plot); }]], esc: 0 });
  const help = () => ({ t: _('Jak grać'), esc: 0, h: `<p>${_('Podpisujesz zlecenia, a Twoja ekipa stawia budynki etap po etapie. Zaliczka to 20% ceny, potem klient płaci transzę po każdym etapie.')}</p><ul>${[
    _('<b>Ludzie</b> sami idą tam, gdzie są potrzebni. Fachowiec na swoim etapie pracuje ponad dwa razy szybciej niż pomocnik.'),
    _('<b>Materiały</b> zamawia zaopatrzeniowiec. Wyłącz go i kupuj w dołku, żeby oszczędzić.'),
    _('<b>Sprzęt</b> wynajmuje się sam. Własny opłaca się, gdy pracuje co drugi dzień.'),
    _('<b>Terminy i jakość</b> budują renomę, a renoma podnosi ceny.'),
    _('<b>Wolne działki</b> możesz kupić na zapas albo zabudować na własny rachunek od poziomu 2. Ziemia drożeje, gdy okolica się zabudowuje.'),
    _('<b>Sąsiedztwo.</b> Budynki obok siebie podnoszą albo obniżają swoją wartość i czynsz, a budowa przy zabudowanych działkach idzie szybciej i taniej. Szczegóły w zakładce Miasto.'),
    _('<b>Brygadziści</b> od poziomu 2. Każdy prowadzi jedną budowę i ma swoją cechę, na przykład szybsze mury albo oszczędność materiałów. Znajdziesz ich w zakładce Ekipa.'),
    _('<b>Wyzwania.</b> Co miesiąc trzy zadania z nagrodami, a za komplet dodatkowa premia.'),
    _('<b>Rywal</b> pojawia się na poziomie 3. Podbija ceny działek i proponuje zakłady, kto szybciej skończy budowę.'),
    _('<b>Ulepszenia.</b> Własny budynek dostanie panele, windę, garaż, ogród albo iluminację. Kliknij go, aby je dodać.'),
    _('<b>Nowe miasto.</b> Po zbudowaniu wieżowca albo na poziomie 7 założysz firmę nad morzem, w górach lub na Śląsku, ze stałym bonusem. Zakładka Firma.'),
    _('<b>Pomocnicy.</b> Zaopatrzeniowiec, kierownik kadr i mechanik mogą robić za Ciebie zakupy, rekrutację i serwis. Podpowiedzi „Co teraz?” są pod celem.'),
    _('<b>Prośby dzielnic.</b> Od poziomu 3 rady dzielnic proszą o konkretne budynki. Za spełnioną prośbę dostajesz premię, renomę i gwiazdkę, która podnosi wartość Twoich budynków w tej dzielnicy. Lista jest w zakładce Miasto.'),
    _('<b>Kreator wieżowców.</b> Od poziomu 9 sam projektujesz wieże: podstawę, piętra, bryłę i dach. Części, które do siebie pasują, podnoszą wartość. Klienci przysyłają też zamówienia z warunkami, a im taniej je spełnisz, tym więcej zarobisz.'),
    _('<b>Późna gra.</b> Gdy otworzą się wszystkie dzielnice, za obwodnicą czekają cztery wielkie inwestycje. Firmy konkurencji możesz przejmować w zakładce Firma.'),
    _('<b>Miasto rośnie.</b> Gdy kończą się wolne działki, rada miasta otwiera nową dzielnicę, razem jest ich siedemnaście. Jeśli na kolejną trzeba poczekać, miasto wyburza stare budynki i wystawia ich działki. Konkurencja też buduje i zajmuje grunty.'),
  ].map((x) => `<li>${x}</li>`).join('')}</ul><p>${_('<b>Kamera:</b> przeciągnij, aby przesunąć, prawy przycisk lub Shift obraca, kółko przybliża. Strzałki przy prawej krawędzi podnoszą kamerę do wyższych pięter; to samo robi Shift z kółkiem. Na telefonie jeden palec przesuwa, dwa przybliżają i obracają.')}</p><p>${_('<b>Klawisze:</b> spacja to pauza, 1, 2, 3 i 4 zmieniają tempo, WASD przesuwa, Q i E obracają, T i G podnoszą i opuszczają kamerę, M otwiera Miasto, N pokazuje minimapę, P włącza tryb zdjęć, Esc zamyka panel.')}</p>`, o: [[_('Do roboty'), null, 'go']] });
  const menu = () => ({ t: _('Menu'), esc: 0, h: `<div><p class="mut" style="margin-bottom:6px">${_('Pora dnia')}</p><div class="seg" id="tod">${[['auto', _('Zmienna')], ['dzien', _('Dzień')], ['zachod', _('Zachód')], ['noc', _('Noc')]].map(([v, t]) => `<button data-act="tod" data-v="${v}" aria-pressed="${Scene3D.S.mode === v}">${t}</button>`).join('')}</div><p class="mut" style="margin:10px 0 6px">${_('Język')}</p><div class="seg" id="lang">${Object.keys(Lang.LANGS).map((c) => `<button data-act="lang" data-v="${c}" aria-pressed="${Lang.code === c}" lang="${c}">${Lang.LANGS[c]}</button>`).join('')}</div></div><p class="mut">${(window.Ads && !Ads.portal ? _f('Gra zapisuje się sama co kilka dni w miejscu {0}, w pamięci telefonu.', (s.slot || 0) + 1) : _f('Gra zapisuje się sama co kilka dni w miejscu {0}, tylko w tej przeglądarce. Kopię na inny komputer zrobisz przez „Zapisz do pliku”.', (s.slot || 0) + 1))}</p>`, o: [[_('Wróć do gry'), null, 'go'], [_('Zapisz teraz'), () => (A.save() ? _f('Gra zapisana w miejscu {0}.', (s.slot || 0) + 1) : _('Przeglądarka nie pozwala zapisać gry.'))], ...(window.Ads && !Ads.portal ? [] : [[_('Zapisz do pliku'), () => { A.exportf(); }]]), ...(window.Ads && Ads.privacyForm ? [[_('Prywatność reklam'), () => { Ads.privacyForm(); }]] : []), [_('Tryb zdjęć'), () => { A.photo(); }], [Scene3D.post.on ? _('Wyłącz efekty obrazu') : _('Włącz efekty obrazu'),() => { const P = Scene3D.post; P.on = !P.on; P.auto = true; try { localStorage.setItem('fundament-efekty', P.on ? '1' : '0'); } catch (e) { /* brak */ } }], [UI.miniOn ? _('Ukryj minimapę') : _('Pokaż minimapę'),() => { UI.miniOn = !UI.miniOn; try { localStorage.setItem('fundament-mapa', UI.miniOn ? '1' : '0'); } catch (e) { /* brak */ } }], [_('Wyjdź do menu'), () => { A.title(); }], [Sfx.on ? _('Wycisz dźwięk') : _('Włącz dźwięk'), () => { Sfx.toggle(); }], [_('Jak grać'), () => { dialog(help()); }], [_('Zacznij od nowa'), () => { dialog({ t: _('Zacząć od nowa?'), h: `<p>${_('Obecna firma zniknie razem z zapisem.')}</p>`, esc: 0, o: [[_('Zostań'), null, 'go'], [_('Skasuj i zacznij od nowa'), () => { A.restart(); }, 'red']] }); }]] });

  window.UI = Object.assign(UI, { bind(st, act) { s = st; A = act; for (const i in lab) { lab[i].remove(); delete lab[i]; } $('p-body')._h = null; }, refresh, top, labels, mini, miniPick, toast, dialog, doneCard, help, menu, esc, zl, riskTxt, big });
  // Object.assign skopiowałby wartość gettera, dlatego osobno
  Object.defineProperties(UI, { busy: { get: () => !!cur || !!(window.Kreator && Kreator.open) }, dlg: { get: () => cur } });
  $('diff').innerHTML = Object.keys(DIFF).map((k) => `<button type="button" data-diff="${k}" aria-pressed="${k === 'normalny'}">${DIFF[k].n}</button>`).join('');
})();

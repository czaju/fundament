// Interfejs: panele, okna, etykiety. Czyta stan gry i woła akcje z Sim.
(function () {
  'use strict';
  const { MAT, TRADE, STAGE, TYPE, MACH, UPG, LEVELS, LVNAME, WEATHER, DIFF, DIST, TRAIT, FXP, IMP, CITY, PERK } = window.FD;
  const $ = (i) => document.getElementById(i), zl = Sim.money;
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d) => v.toLocaleString('pl-PL', { maximumFractionDigits: d || 0 });
  const dni = (n) => n + (n === 1 ? ' dzień' : ' dni');
  // od 999,995 mln, bo ta kwota zaokrągla się już do 1000 mln
  const big = (v) => (Math.abs(v) >= 999.995e6 ? Sim.mld(v) : Math.abs(v) >= 1e6 ? num(v / 1e6, 2) + ' mln zł' : zl(v));
  const btn = (a, v, t, c, dis, x) => `<button class="b ${c || ''}" data-act="${a}" data-v="${v}"${dis ? ' disabled' : ''}${x || ''}>${t}</button>`;
  const bar = (p, c) => `<div class="bar"><u class="${c || ''}" style="width:${Math.max(0, Math.min(100, p * 100)).toFixed(1)}%"></u></div>`;
  const hat = (t) => `<svg class="hat" viewBox="0 0 30 22"><path d="M4 16a11 11 0 0 1 22 0z" fill="${TRADE[t].c}" stroke="#17181a" stroke-width="1.5"/><path d="M1.5 16h27v3h-27z" fill="${TRADE[t].c}" stroke="#17181a" stroke-width="1.5"/><path d="M13 5h4v8h-4z" fill="#17181a" opacity=".25"/></svg>`;
  const I = {
    zlecenia: 'M5 2h11l4 4v16H5zM8 8h8v2H8zm0 4h9v2H8zm0 4h6v2H8z', budowy: 'M2 4h20v3H11v3h2v4h-3v-4h-1V7H7v15H4V7H2zM12 15h9v7h-9z', ekipa: 'M12 3a7 7 0 0 1 7 7h2v3H3v-3h2a7 7 0 0 1 7-7zM6 15h12a6 6 0 0 1-12 0z',
    materialy: 'M2 13h9v8H2zm11 0h9v8h-9zM7 3h10v8H7z', sprzet: 'M2 15h13v5H2zM4 8h6l2 5H4zM13 11l5-8 2 1-3 8 4 3-3 3-3-5z', firma: 'M3 21V9l9-6 9 6v12h-6v-6H9v6z', miasto: 'M1 22V12h5V7h5V2h6v7h5v13zM13 4h2v2h-2zm0 4h2v2h-2zm0 4h2v2h-2zM8 10h2v2H8zm0 4h2v2H8zm11-2h1.5v2H19zm0 4h1.5v2H19z', finanse: 'M3 3h3v15h15v3H3zM8 12h3v5H8zm5-4h3v9h-3zm5-4h3v13h-3z',
  };
  const TABS = { zlecenia: 'Zlecenia', budowy: 'Budowy', ekipa: 'Ekipa', materialy: 'Materiały', sprzet: 'Sprzęt', miasto: 'Miasto', firma: 'Firma', finanse: 'Finanse' };
  const UI = { tab: null, plot: null, sub: 'ludzie', speed: 1, bids: {}, ownType: 'dom', lastDone: 0, showFree: false, miniOn: (() => { try { return localStorage.getItem('fundament-mapa') !== '0'; } catch (e) { return true; } })() };
  const pct = (v) => { const r = Math.round(v * 100); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%'; };
  const locTxt = (l) => (l < 0.9 ? 'peryferia' : l < 1.08 ? 'przeciętne' : l < 1.28 ? 'dobre' : 'świetne');
  const prog = (r) => r.stages.reduce((a, x) => a + x.work * x.done, 0) / r.stages.reduce((a, x) => a + x.work, 0);
  // lista premii za sąsiedztwo i ułatwień budowy
  const hoodHtml = (h) => (h.list.length ? `<dl>${h.list.map((x) => `<dt>${x.n} obok (${x.k})</dt><dd class="${x.v > 0 ? 'ok' : 'bad'}">${pct(x.v)}</dd>`).join('')}<dt><b>Razem za sąsiedztwo</b></dt><dd class="${h.f >= 1 ? 'ok' : 'bad'}"><b>${pct(h.f - 1)}</b></dd></dl>` : '<p class="mut">Nic w okolicy nie wpływa na wartość. Sklepy, szkoły i biurowce obok podniosłyby cenę.</p>');
  const perkHtml = (l) => (l.length ? `<ul class="perks">${l.map(([t, d]) => `<li><b>${t}:</b> ${d}</li>`).join('')}</ul>` : '');
  const distStats = (d) => { const pl = s.plots.filter((p) => p.d === d), fr = pl.filter((p) => Sim.isFree(p) && !s.offers.some((o) => o.plot === p.id)); return { n: pl.length, built: pl.filter((p) => p.st === 'built').length, free: fr, mine: pl.filter((p) => p.land || p.own || (p.st === 'site' && s.projects.some((q) => q.plot === p.id && q.own))).length, riv: pl.filter((p) => p.st === 'rival').length, avg: fr.length ? fr.reduce((a, p) => a + Sim.landPrice(s, p), 0) / fr.length : 0 }; };
  let s = null, A = null;

  // podmienia tylko różnice, żeby nie gubić kliknięć, fokusu i przewinięcia
  function patch(a, o, n) {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName) { a.replaceChild(n, o); return; }
    if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; return; }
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
  const lifeTxt = (i) => { const t = window.Life && Life.text(i); return t ? `<p class="zyc"><b>Teraz:</b> ${t}</p>` : ''; };
  const P = {
    zlecenia() {
      const free = Sim.maxProjects(s) - s.projects.length;
      let h = `<p class="mut">${free > 0 ? 'Możesz wziąć jeszcze: ' + free + '.' : 'Komplet budów. Rozbuduj biuro, aby prowadzić więcej naraz.'}</p>`;
      if (!s.offers.length) h += '<div class="card hint">Na razie cisza. Nowe zapytania przychodzą co kilka dni.</div>';
      s.offers.forEach((o) => {
        const T = TYPE[o.type], e = Sim.estimate(o.type), left = Math.max(0, Math.ceil(o.exp - s.day)), pr = o.price - e.total;
        h += `<div class="card" data-k="o${o.id}"><div class="row"><h3 class="gr">${T.n}</h3>${o.tender ? '<span class="tag k">Przetarg</span>' : ''}${o.rush ? '<span class="tag">Pilne</span>' : ''}${o.fan ? '<span class="tag g">Stały klient</span>' : ''}${o.hood >= 5 ? `<span class="tag g">Dobra okolica +${o.hood}%</span>` : ''}${o.demo ? '<span class="tag y">Z rozbiórką</span>' : ''}${s.day - (o.at || -9) < 1.5 ? '<span class="tag nw">Nowe</span>' : ''}</div><p class="mut">${o.client}, działka ${o.plot + 1}. ${o.tender ? 'Rozstrzygnięcie' : 'Czeka'} ${left ? (o.tender ? 'za ' : 'jeszcze ') + dni(left) : 'dzisiaj'}.</p>`;
        if (o.tender) {
          const b = UI.bids[o.id] || o.bid || Math.round(o.base * 0.98 / 500) * 500, c = Sim.bidChance(s, o, b);
          h += `<dl><dt>Szacowany koszt</dt><dd>${zl(e.total)}</dd><dt>Budżet zamawiającego</dt><dd>${zl(o.base)}</dd><dt>Termin</dt><dd>${dni(o.days)}</dd></dl>
          <label for="bid${o.id}" class="row" style="margin-top:8px"><span class="gr mut">Twoja cena</span><b class="big">${zl(b)}</b></label><input type="range" id="bid${o.id}" data-bid="${o.id}" min="${Math.round(e.total * 0.95 / 500) * 500}" max="${Math.round(o.base * 1.2 / 500) * 500}" step="500" value="${b}">
          <dl><dt>Szansa na wygraną</dt><dd>${num(c * 100)}%</dd><dt>Szacowany zysk</dt><dd class="${b > e.total ? 'ok' : 'bad'}">${zl(b - e.total)}</dd></dl>
          <div class="bt">${btn('bid', o.id, o.bid === b ? 'Oferta złożona' : o.bid ? 'Zmień ofertę' : 'Złóż ofertę', 'go', o.bid === b)}${btn('look', o.plot, 'Pokaż działkę')}</div>`;
        } else {
          h += `<div class="row" style="margin-top:8px"><span class="big gr">${zl(o.price)}</span><span class="mut">zysk ok. <b class="${pr > 0 ? 'ok' : 'bad'}">${zl(pr)}</b></span></div>
          <dl><dt>Termin</dt><dd>${dni(o.days)}</dd><dt>Pracochłonność</dt><dd>${e.work} roboczodniówek</dd><dt>Materiały</dt><dd>${zl(e.mat)}</dd></dl>
          <div class="bt">${btn('sign', o.id, 'Podpisz', 'go', free <= 0)}${o.neg < 2 ? [5, 10].map((q) => btn('neg', o.id + ':' + q, `+${q}% (${num(Sim.negChance(s, o, q / 100) * 100)}%)`, '', 0, ` title="Negocjuj cenę wyższą o ${q}%. W nawiasie szansa, że klient się zgodzi."`)).join('') : ''}</div>
          <div class="bt">${btn('look', o.plot, 'Pokaż działkę', 'sm')}${btn('reject', o.id, 'Odrzuć', 'sm')}</div>`;
        }
        h += '</div>';
      });
      return h;
    },
    budowy() {
      if (!s.projects.length) return `<div class="card hint">Nie masz żadnej budowy.<div class="bt">${btn('tab', 'zlecenia', 'Przejrzyj zlecenia', 'go')}</div></div>`;
      return s.projects.map((p) => {
        const l = Math.ceil(p.deadline - s.day), n = s.workers.filter((w) => w.site === p.id).length;
        return `<button class="card" style="text-align:left" data-k="p${p.id}" data-act="plot" data-v="${p.plot}"><span class="row"><h3 class="gr">${TYPE[p.type].n}</h3>${p.block ? `<span class="tag">${p.block}</span>` : ''}</span><span class="st">${p.stages.map((x) => bar(x.done, x.done >= 1 ? '' : 'y')).join('')}</span><span class="row mut"><span class="gr">${n} os. na placu</span><span class="${l < 0 && !p.own ? 'bad' : ''}">${p.own ? 'inwestycja własna' : l >= 0 ? 'do terminu ' + dni(l) : 'po terminie ' + dni(-l)}</span></span></button>`;
      }).join('');
    },
    site(p) {
      const T = TYPE[p.type], l = Math.ceil(p.deadline - s.day), act = Sim.activeStages(p), crew = s.workers.filter((w) => w.site === p.id), c = p.cost, sum = c.mat + c.lab + c.rent + c.other;
      let h = `<div class="card"><div class="row"><span class="big gr">${num(Sim.projProgress(p) * 100)}%</span>${p.block ? `<span class="tag">${p.block}</span>` : '<span class="tag g">Prace trwają</span>'}</div><p class="mut" style="margin-top:4px">${p.client}, działka ${p.plot + 1}. ${p.own ? '' : l >= 0 ? 'Do terminu ' + dni(l) + '.' : `<b class="bad">Po terminie ${dni(-l)}.</b>`}</p>
      <ul class="stl">${p.stages.map((x, i) => `<li class="${act.includes(i) ? 'on' : x.done ? '' : 'wait'}"><span>${STAGE[x.k].n}</span>${bar(x.done, x.done >= 1 ? '' : 'y')}<span>${num(x.done * 100)}%</span></li>`).join('')}</ul>
      ${perkHtml(Sim.perkList(s, p))}
      <div class="bt">${btn('walk', p.plot, 'Wejdź na budowę', 'go')}${btn('pause', p.id, p.pause ? 'Wznów' : 'Wstrzymaj')}</div></div>`;
      const need = {}; act.forEach((i) => { const x = p.stages[i]; for (const k in x.mat) need[k] = (need[k] || 0) + x.mat[k] * (1 - x.done); });
      const ma = act.map((i) => Sim.needMach(p.type, p.stages[i].k)).filter(Boolean);
      h += `<div class="card"><h3>Na ten etap</h3><dl><dt>Fachowcy</dt><dd>${act.map((i) => TRADE[STAGE[p.stages[i].k].trade].short).filter((x, i, a) => a.indexOf(x) === i).join(', ')}</dd>${Object.keys(need).map((k) => `<dt>${MAT[k].n}</dt><dd class="${s.stock[k] + 0.05 < need[k] ? 'bad' : 'ok'}">${num(need[k], 1)} ${MAT[k].u} (masz ${num(s.stock[k], 1)})</dd>`).join('')}${[...new Set(ma)].map((k) => `<dt>${MACH[k].n}</dt><dd>${(p.rented || []).includes(k) ? 'wynajem ' + zl(MACH[k].rent) + '/dzień' : (p.machs || []).includes(k) ? 'własny sprzęt' : 'czeka na ludzi'}</dd>`).join('')}</dl>${Object.keys(need).length && !s.auto.mat ? `<div class="bt">${btn('need', p.id, 'Zamów brakujące')}</div>` : ''}</div>`;
      h += `<div class="card"><div class="row"><h3 class="gr">Ekipa ${crew.length} z ${T.cap}</h3></div><p class="mut" style="margin:4px 0 6px">Ważność tej budowy przy podziale ludzi</p><div class="seg">${[[0, 'Niska'], [1, 'Zwykła'], [2, 'Wysoka']].map(([v, t]) => `<button data-act="prio" data-v="${p.id}:${v}" aria-pressed="${p.prio === v}">${t}</button>`).join('')}</div>
      ${(() => { const f = Sim.foreAt(s, p); return f ? `<p style="margin-top:10px"><b>Brygadzista: ${esc(f.n)}</b><br><span class="mut">${TRAIT[f.tr].n}, poziom ${f.lvl}: ${Sim.foreTxt(f)}</span></p>` : s.level >= 2 ? `<p class="mut" style="margin-top:10px">Bez brygadzisty. Przyspiesza pracę i podnosi jakość.</p><div class="bt">${btn('foretab', 0, 'Brygadziści', 'sm')}</div>` : ''; })()}
      <ul class="log" style="margin-top:10px">${crew.map((w) => `<li style="grid-template-columns:30px 1fr auto">${hat(w.trade)}<span>${esc(w.n)}</span><span class="mut">${act.some((i) => STAGE[p.stages[i].k].trade === w.trade) ? 'fachowiec' : 'pomocnik'}</span></li>`).join('') || '<li style="display:block">Nikogo tu nie ma.</li>'}</ul></div>`;
      h += `<div class="card"><h3>Rozliczenie</h3><dl>${p.own ? '' : `<dt>Wartość umowy</dt><dd>${zl(p.price)}</dd><dt>Już zapłacono</dt><dd>${zl(p.paid)}</dd>`}<dt>Materiały</dt><dd>${zl(c.mat)}</dd><dt>Robocizna</dt><dd>${zl(c.lab)}</dd><dt>Wynajem sprzętu</dt><dd>${zl(c.rent)}</dd>${c.other ? `<dt>Działka</dt><dd>${zl(c.other)}</dd>` : ''}<dt>Razem koszty</dt><dd>${zl(sum)}</dd><dt>Jakość</dt><dd>${p.qw ? num(p.q / p.qw) + '/100' : 'jeszcze nieznana'}</dd></dl><div class="bt">${btn('cancel', p.id, p.own ? 'Porzuć inwestycję' : 'Zerwij umowę', 'sm red')}</div></div>`;
      return h;
    },
    // budowa na własny rachunek: wybór budynku i rachunek opłacalności
    ownCard(i, title, txt, only) {
      const pl = s.plots[i], ty = only || Object.keys(TYPE).filter((k) => !TYPE[k].tender && !TYPE[k].mega && TYPE[k].lvl <= Math.max(1, s.level) && Sim.allowed(s, k)); if (!ty.includes(UI.ownType)) UI.ownType = ty[0];
      const t = UI.ownType, e = Sim.estimate(t), acq = Sim.plotPrice(s, pl), lok = s.level < 2, no = Sim.canBuild(s, pl), full = s.projects.length >= Sim.maxProjects(s);
      const v = Sim.ownValue(s, Object.assign({}, pl, { type: t, q: 78 })), rent = Sim.ownRent(s, Object.assign({}, pl, { type: t })), old = pl.st === 'built' && pl.own ? Sim.ownValue(s, pl) : 0;
      return `<div class="card"><h3>${title}</h3><p class="mut">${txt}</p>${lok ? '<p style="margin-top:8px"><b>Dostępne od poziomu 2.</b></p>' : no ? `<p style="margin-top:8px"><b>${no}</b></p>` : ''}
      <label for="owntype" class="mut" style="display:block;margin:10px 0 4px">Co stawiamy</label><select id="owntype"${lok || no ? ' disabled' : ''}>${ty.map((k) => `<option value="${k}"${k === t ? ' selected' : ''}>${TYPE[k].n}</option>`).join('')}</select>
      <dl>${acq ? `<dt>${pl.st === 'built' ? 'Wykup z gruntem' : 'Cena działki'}</dt><dd>${zl(acq)}</dd>` : ''}${old ? `<dt>Obecny budynek jest wart</dt><dd>${zl(old)}</dd>` : ''}<dt>Szacowany koszt budowy</dt><dd>${zl(e.total)}</dd><dt>Wartość po oddaniu</dt><dd>${zl(v)}</dd><dt>Albo czynsz</dt><dd>${zl(rent)} dziennie</dd><dt>Zysk przy sprzedaży</dt><dd class="${v - acq - e.total - old > 0 ? 'ok' : 'bad'}">${zl(v - acq - e.total - old)}</dd></dl>
      <details class="hood"${pl.st === 'built' ? '' : ' open'}><summary>Sąsiedztwo i ułatwienia dla: ${TYPE[t].n.toLowerCase()}</summary>${hoodHtml(Sim.hood(s, Object.assign({}, pl, { type: t }), t))}${perkHtml(Sim.previewPerks(s, i, t))}</details>
      <div class="bt">${btn('own', i, full ? 'Komplet budów' : acq ? (pl.st === 'built' ? 'Wykup i buduj' : 'Kup działkę i buduj') : 'Buduj', 'go', lok || !!no || full || s.cash < acq)}</div></div>`;
    },
    plot(i) {
      const pl = s.plots[i], of = s.offers.find((o) => o.plot === i);
      if (pl.mega && pl.st !== 'site') return P.mega(i);
      if (pl.st === 'site') return P.site(s.projects.find((p) => p.id === pl.pid));
      const loc = Sim.locOf(s, pl), where = `<p class="mut">${Sim.distName(pl)}, działka ${i + 1}. Okolica: ${locTxt(loc)}.</p>`;
      if (pl.st === 'rival') {
        const r = s.rivals.find((x) => x.id === pl.rid);
        return `<div class="card"><h3>Buduje konkurencja</h3>${where}<p style="margin-top:8px">${r ? `${esc(r.firm)} stawia tu: <b>${TYPE[r.type].n}</b>.` : ''}</p>${r ? `<div style="margin:8px 0">${bar(prog(r), 'y')}</div>` : ''}<p class="mut">Każdy nowy budynek podnosi wartość działek w okolicy, także Twoich.</p></div>`;
      }
      if (pl.st === 'built') {
        let h = `<div class="card"><h3>${TYPE[pl.type].n}</h3>${where}<dl><dt>Wybudowano</dt><dd>${Sim.dateOf(pl.day).toLocaleDateString('pl-PL', { timeZone: 'UTC' })}</dd><dt>Jakość</dt><dd>${num(pl.q)}/100</dd><dt>Właściciel</dt><dd>${pl.own ? 'Twoja firma' : pl.firm ? 'inwestor, budowała firma ' + esc(pl.firm) : 'klient'}</dd></dl>`;
        if (pl.own) { const v = Sim.ownValue(s, pl); h += `<dl><dt>Czynsz</dt><dd>${zl(Sim.ownRent(s, pl))} dziennie</dd><dt>Rynek nieruchomości</dt><dd class="${s.market >= 1 ? 'ok' : 'bad'}">${pct(s.market - 1)}</dd></dl><h3 style="margin-top:12px;font-size:18px">Sąsiedztwo</h3>${hoodHtml(Sim.hood(s, pl, pl.type))}<div class="bt">${btn('sellown', i, 'Sprzedaj za ' + zl(v), 'go')}${pl.q < 96 ? btn('reno', i, 'Remont ' + zl(Sim.renoCost(s, pl)), '', s.cash < Sim.renoCost(s, pl), ' title="Jakość +12: wyższy czynsz i wartość"') : ''}</div>`; }
        h += lifeTxt(i) + `<div class="bt">${btn('walk', i, 'Obejrzyj z bliska')}</div></div>` + (pl.own ? P.impCard(i) : '') + (of ? `<div class="card"><h3>Inwestor chce tu budować</h3><p class="mut">${TYPE[of.type].n} dla: ${esc(of.client)}.</p><div class="bt">${btn('tab', 'zlecenia', 'Zobacz ofertę', 'go')}</div></div>` : '');
        if (pl.own) h += P.ownCard(i, 'Wyburz i postaw nowy', 'Stary budynek pójdzie do rozbiórki, a czynsz z niego przestanie wpływać. Opłaca się, gdy w miejscu domu stanie blok.');
        else if (!of) h += P.ownCard(i, 'Wykup i zbuduj nowy', 'Właściciel sprzeda budynek razem z gruntem. Twoja ekipa go rozbierze i postawi coś większego.');
        return h;
      }
      let h = of ? `<div class="card"><h3>Jest zlecenie na tę działkę</h3><p class="mut">${TYPE[of.type].n} dla: ${esc(of.client)}.</p><div class="bt">${btn('tab', 'zlecenia', 'Zobacz ofertę', 'go')}</div></div>` : '';
      if (pl.land) h += `<div class="card"><h3>Twoja działka</h3>${where}<dl>${pl.paid ? `<dt>Kupiona za</dt><dd>${zl(pl.paid)}</dd>` : ''}<dt>Dziś warta</dt><dd>${zl(Sim.landValue(s, pl))}</dd><dt>Podatek od gruntu</dt><dd>${zl(Sim.landPrice(s, pl) * 0.0003)} dziennie</dd></dl><div class="bt">${btn('sellland', i, 'Sprzedaj działkę')}</div></div>`;
      else {
        const pr = Sim.landPrice(s, pl), lok = s.level < 2;
        h += `<div class="card"><h3>${pl.st === 'ruin' ? 'Działka z ruiną' : 'Wolna działka'}</h3>${where}<dl><dt>Cena</dt><dd>${zl(pr)}</dd>${s.dist[pl.d || 0] && s.dist[pl.d || 0].paid ? '<dt>Rabat za uzbrojenie terenu</dt><dd class="ok">30%</dd>' : ''}<dt>Odsprzedasz za około</dt><dd>${zl(Sim.landValue(s, pl))}</dd></dl><p class="mut" style="margin-top:6px">Ziemia drożeje, gdy okolica się zabudowuje, a ceny rosną z rangą firmy. Konkurencja też szuka gruntów.</p><div class="bt">${btn('land', i, lok ? 'Od poziomu 2' : 'Kup na zapas', '', lok || s.cash < pr)}</div></div>`;
      }
      return h + P.ownCard(i, pl.land ? 'Buduj na swojej działce' : 'Kup i od razu buduj', (pl.st === 'ruin' ? 'Najpierw trzeba rozebrać ruinę. ' : '') + 'Gotowy budynek sprzedasz albo będziesz z niego brać czynsz.');
    },
    // ulepszenia własnego budynku
    impCard(i) {
      const pl = s.plots[i], fit = Object.keys(IMP).filter((k) => Sim.impFit(pl.type, k)); if (!fit.length) return '';
      const lok = s.level < 3;
      return `<div class="card"><h3>Ulepszenia</h3><p class="mut">Płacisz raz, a czynsz rośnie na stałe. Zmianę widać na budynku.${lok ? ' <b>Od poziomu 3.</b>' : ''}</p>${fit.map((k) => { const m = IMP[k], c = Sim.impCost(s, pl, k); return `<div class="im${pl.imp && pl.imp[k] ? ' on' : ''}"><span><b>${m.n}</b><small>${m.d}. Czynsz +${Math.round(m.rent * 100)}%</small></span>${pl.imp && pl.imp[k] ? '<b class="ok">Jest</b>' : btn('imp', i + ':' + k, big(c), 'sm', lok || s.cash < c)}</div>`; }).join('')}</div>`;
    },
    // teren wielkiej inwestycji za obwodnicą
    mega(i) {
      const pl = s.plots[i], T = TYPE[pl.mega], of = s.offers.find((o) => o.plot === i);
      let h = `<div class="card"><h3>${T.n}</h3><p class="mut">Teren inwestycyjny miasta za obwodnicą.</p><dl><dt>Efekt</dt><dd>${T.eff}</dd><dt>Skala</dt><dd>${num(Sim.estimate(pl.mega).work)} roboczodniówek, do ${T.cap} osób</dd></dl></div>`;
      if (pl.st === 'rival') { const r = s.rivals.find((x) => x.id === pl.rid); return h + `<div class="card"><h3>Buduje konkurencja</h3><p>${r ? esc(r.firm) + ' wygrała przetarg.' : ''}</p>${r ? `<div style="margin:8px 0">${bar(Sim.progOf(r), 'y')}</div>` : ''}<p class="mut">Możesz przejąć tę firmę w zakładce Firma. Wtedy budowa przejdzie na Ciebie.</p></div>`; }
      if (pl.st === 'built') { h += `<div class="card"><h3>${pl.own ? 'Twoja własność' : 'Gotowe'}</h3><dl><dt>Wybudowała</dt><dd>${pl.byMe ? 'Twoja firma' : pl.firm ? esc(pl.firm) : 'inna firma'}</dd><dt>Jakość</dt><dd>${num(pl.q)}/100</dd>${pl.own ? `<dt>Dochód</dt><dd class="ok">${zl(Sim.ownRent(s, pl))} dziennie</dd>` : ''}</dl>${lifeTxt(i)}<div class="bt">${btn('walk', i, 'Obejrzyj z bliska')}${pl.own ? btn('sellown', i, 'Sprzedaj za ' + big(Sim.ownValue(s, pl))) : ''}</div>${pl.own && pl.q < 96 ? `<div class="bt">${btn('reno', i, 'Remont ' + big(Sim.renoCost(s, pl)) + ' (jakość +12)', 'go', s.cash < Sim.renoCost(s, pl))}</div>` : ''}</div>`; return h; }
      if (T.tender) return h + (of ? `<div class="card"><h3>Przetarg trwa</h3><p class="mut">Budżet miasta ${big(of.base)}. Rozstrzygnięcie za ${dni(Math.max(1, Math.ceil(of.exp - s.day)))}.</p>${s.projects.length >= Sim.maxProjects(s) ? '<p class="bad" style="margin-top:6px">Masz komplet budów. Wygrany przetarg przepadnie, jeśli nie zwolnisz miejsca.</p>' : ''}<div class="bt">${btn('tab', 'zlecenia', 'Złóż ofertę', 'go')}</div></div>` : `<div class="card"><p class="mut">${s.level < T.lvl ? 'Miasto ogłosi przetarg, gdy Twoja firma dojdzie do poziomu ' + T.lvl + '.' : 'Miasto szykuje przetarg. Ogłoszenie pojawi się w Zleceniach.'} Jeśli nikt się nie zgłosi, budowę może dostać konkurencja.</p></div>`);
      return h + P.ownCard(i, 'Zbuduj na własny rachunek', 'Ogromna budowa na wiele miesięcy. Potem przynosi stały dochód.', [pl.mega]);
    },
    miasto() {
      const n = s.distOpen, fr = Sim.freePlots(s), pop = Sim.population(s), rent = Sim.rentTotal(s), tax = Sim.landTax(s);
      const CT = Sim.cityOf(s);
      let h = `<div class="card"><h3>${CT.n}</h3><p class="mut">${CT.t}. ${CT.d}</p>${CT.val ? `<ul class="perks">${CT.plus.map((x) => `<li>${x}</li>`).join('')}${CT.minus.map((x) => `<li class="mi">${x}</li>`).join('')}</ul>` : ''}<dl><dt>Mieszkańcy</dt><dd>${num(pop)}</dd><dt>Dzielnice</dt><dd>${n} z ${DIST.length}</dd><dt>Wolne działki</dt><dd>${fr.length}</dd><dt>Rynek nieruchomości</dt><dd class="${s.market >= 1 ? 'ok' : 'bad'}">${pct(s.market - 1)}</dd></dl></div>
      <button class="tg" data-act="free" aria-pressed="${!!UI.showFree}"><span><b>Ceny działek na mapie</b><small>Pokazuje wolne grunty także po zamknięciu tej zakładki</small></span></button>
      <details class="card hood"><summary><b>Jak działa sąsiedztwo</b></summary><ul class="perks">
        <li><b>Domy i bloki</b> zyskują przy sklepach (+7%), szkołach i szpitalu (+8%), tracą przy halach i stacjach (−8%).</li>
        <li><b>Sklepy i galerie</b> zarabiają przy mieszkańcach (+5%), biurach i parkingu.</li>
        <li><b>Biurowce</b> lubią się nawzajem (+5% każdy), parking (+7%) i dworzec (+10%).</li>
        <li><b>Hotele</b> najlepiej przy stadionie, hali i wieży (+12%).</li>
        <li><b>Budowa obok</b> zabudowanych działek idzie szybciej (uzbrojony teren), hala w pobliżu oszczędza materiały, a stacja paliw obniża wynajem sprzętu.</li>
        <li><b>Całe miasto:</b> szpital skraca zwolnienia o połowę, a remiza zmniejsza liczbę wypadków.</li>
        <li>Klienci płacą więcej za budynek w dobrej okolicy.</li></ul></details>`;
      DIST.forEach((D, d) => {
        if (d < n) {
          const t = distStats(d), z = s.dist[d] && s.dist[d].paid;
          h += `<div class="card"><div class="row"><h3 class="gr">${D.n}</h3>${z ? '<span class="tag g">Grunty −30%</span>' : ''}</div><p class="mut">${D.d}</p><dl><dt>Zabudowane</dt><dd>${t.built} z ${t.n}</dd><dt>Wolne działki</dt><dd>${t.free.length}${t.free.length ? ', średnio ' + big(t.avg) : ''}</dd>${t.mine ? `<dt>Twoje</dt><dd>${t.mine}</dd>` : ''}${t.riv ? `<dt>Buduje konkurencja</dt><dd>${t.riv}</dd>` : ''}</dl><div class="bt">${btn('district', d, 'Pokaż na mapie', 'sm')}</div></div>`;
        } else if (d === n) {
          const lv = Math.max(2, D.lvl - 1), can = s.level >= lv;
          h += `<div class="card nx"><div class="row"><h3 class="gr">Następna: ${D.n}</h3><span class="tag">${D.blocks.length * 4} działek</span></div><p class="mut">${D.d}</p><dl><dt>Wymagany poziom</dt><dd class="${s.level >= D.lvl ? 'ok' : ''}">poziom ${D.lvl}${s.level >= D.lvl ? ', jest' : ''}</dd><dt>Kiedy</dt><dd>gdy zostanie ${fr.length <= 6 ? 'mało wolnych działek, czyli już wkrótce' : 'najwyżej 6 wolnych działek'}, najpóźniej ${Sim.dateOf(Math.max(D.day, s.distDay)).toLocaleDateString('pl-PL', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</dd></dl>
          <p class="mut" style="margin-top:6px">Możesz przyspieszyć: zapłać za drogi i kanalizację, a grunty w nowej dzielnicy kupisz 30% taniej.</p><div class="bt">${btn('zone', 0, can ? 'Uzbrój teren za ' + big(D.cost) : 'Od poziomu ' + lv, 'go', !can || s.cash < D.cost)}${btn('district', d, 'Pokaż teren', 'sm')}</div></div>`;
        } else h += `<div class="card"><div class="row"><h3 class="gr">${D.n}</h3><span class="mut">od poziomu ${D.lvl}</span></div><p class="mut">${D.d}</p></div>`;
      });
      const land = s.plots.filter((p) => p.land), own = s.plots.filter((p) => p.own && p.st === 'built');
      h += `<div class="card"><h3>Twoje nieruchomości</h3>${land.length + own.length ? `<dl><dt>Czynsze</dt><dd class="ok">${zl(rent)} dziennie</dd>${tax ? `<dt>Podatek od gruntów</dt><dd>${zl(tax)} dziennie</dd>` : ''}</dl><ul class="log" style="margin-top:8px">${own.map((p) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${p.id}"><span>${TYPE[p.type].n}, ${Sim.distName(p)}</span><b>${zl(Sim.ownRent(s, p))}/dzień</b></button></li>`).join('')}${land.map((p) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${p.id}"><span>Działka ${p.id + 1}, ${Sim.distName(p)}</span><b>${big(Sim.landValue(s, p))}</b></button></li>`).join('')}</ul>${s.level >= 3 && Sim.improveAllCost(s) ? `<p class="mut" style="margin-top:10px">Do ulepszenia: ${own.filter((p) => Sim.impLeft(s, p).length).length} bud. Całość kosztuje ${big(Sim.improveAllCost(s))}.</p><div class="bt">${btn('impall', 0, 'Ulepsz wszystko, na co mnie stać', 'go')}</div>` : ''}` : '<p class="mut">Kliknij wolną działkę, aby kupić grunt na zapas albo od razu postawić coś na sprzedaż lub wynajem.</p>'}</div>`;
      if (s.rivals.length) h += `<div class="card"><h3>Konkurencja buduje</h3><ul class="log">${s.rivals.map((r) => `<li style="display:block"><button class="lst" data-act="plot" data-v="${r.plot}"><span>${esc(r.firm)}: ${TYPE[r.type].n}</span><b>${num(prog(r) * 100)}%</b></button></li>`).join('')}</ul></div>`;
      return h;
    },
    ekipa() {
      let h = `<div class="tabs"><button data-act="sub" data-v="ludzie" aria-pressed="${UI.sub === 'ludzie'}">Moi ludzie (${s.workers.length}/${Sim.maxWorkers(s)})</button><button data-act="sub" data-v="rynek" aria-pressed="${UI.sub === 'rynek'}">Do zatrudnienia</button><button data-act="sub" data-v="bryg" aria-pressed="${UI.sub === 'bryg'}">Brygadziści${s.level >= 2 ? ` (${s.fore.length}/${Sim.maxFore(s)})` : ''}</button></div>`;
      if (UI.sub === 'bryg') return h + P.bryg();
      const sk = (w) => `<span class="sk" title="Umiejętności ${num(w.skill, 1)} z 5">${[0, 1, 2, 3, 4].map((i) => `<i><u style="width:${Math.max(0, Math.min(1, w.skill - i)) * 100}%"></u></i>`).join('')}</span>`;
      if (UI.sub === 'rynek') {
        const cnt = {}; s.workers.forEach((w) => { cnt[w.trade] = (cnt[w.trade] || 0) + 1; });
        h += `<p class="mut">Nowi kandydaci za ${dni(Math.max(1, Math.ceil(s.candDay - s.day)))}.</p>`;
        return h + (s.cands.map((w) => `<div class="card wk" data-k="c${w.id}">${hat(w.trade)}<div><b>${esc(w.n)}</b><div class="mut">${TRADE[w.trade].n}, masz ${cnt[w.trade] || 0}</div></div>${btn('hire', w.id, 'Zatrudnij', 'sm go', s.workers.length >= Sim.maxWorkers(s))}<div class="ft mut">${sk(w)} <span>${zl(w.wage)} dziennie</span></div></div>`).join('') || '<div class="card hint">Wszyscy chętni już zatrudnieni.</div>');
      }
      const wages = s.workers.reduce((a, w) => a + w.wage, 0), mor = s.workers.reduce((a, w) => a + w.morale, 0) / (s.workers.length || 1);
      h += `<div class="card"><dl style="margin:0"><dt>Płace dziennie</dt><dd>${zl(wages * (s.overtime ? 1.45 : 1))}</dd><dt>Średnie morale</dt><dd class="${mor < 40 ? 'bad' : ''}">${num(mor)}/100</dd></dl><div class="bt">${btn('bonus', 0, 'Wypłać premię (' + zl(s.workers.length * 350) + ')', 'sm', s.bonusDay > s.day)}</div></div>
      <button class="tg" data-act="hirebot" aria-pressed="${!!s.auto.hire}"><span><b>Kierownik kadr</b><small>Sam zatrudnia fachowców i brygadzistów, których brakuje na budowach</small></span></button>
      <button class="tg" data-act="over" aria-pressed="${s.overtime}"><span><b>Nadgodziny</b><small>Tempo +28%, płace +45%, morale i bezpieczeństwo spadają</small></span></button>`;
      const opt = s.projects.map((p) => [p.id, TYPE[p.type].n + ' (dz. ' + (p.plot + 1) + ')']);
      return h + s.workers.slice().sort((a, b) => Object.keys(TRADE).indexOf(a.trade) - Object.keys(TRADE).indexOf(b.trade) || b.skill - a.skill).map((w) => `<div class="card wk" data-k="w${w.id}">${hat(w.trade)}<div><b>${esc(w.n)}</b><div class="mut">${TRADE[w.trade].n}, ${zl(w.wage)}/dzień</div></div>${btn('fire', w.id, 'Zwolnij', 'sm')}<div class="ft">${sk(w)}<span class="mut ${w.morale < 35 ? 'bad' : ''}">morale ${num(w.morale)}</span>${w.sick ? `<span class="tag">Zwolnienie ${dni(Math.ceil(w.sick))}</span>` : ''}<select id="w${w.id}" data-pin="${w.id}" aria-label="Przydział: ${esc(w.n)}"><option value="auto"${w.pin ? '' : ' selected'}>Automatycznie${!w.pin && w.site ? ': ' + (opt.find((o) => o[0] === w.site) || ['', '?'])[1] : !w.pin ? ': wolny' : ''}</option>${opt.map((o) => `<option value="${o[0]}"${w.pin && w.site === o[0] ? ' selected' : ''}>Tylko ${o[1]}</option>`).join('')}</select></div></div>`).join('');
    },
    bryg() {
      const hatF = '<svg class="hat" viewBox="0 0 30 22"><path d="M4 16a11 11 0 0 1 22 0z" fill="#fff" stroke="#17181a" stroke-width="1.5"/><path d="M1.5 16h27v3h-27z" fill="#fff" stroke="#17181a" stroke-width="1.5"/><path d="M13 5h4v11h-4z" fill="#2c6fb0"/></svg>';
      const lv = (f) => `<span class="sk" title="Poziom ${f.lvl} z 5">${[1, 2, 3, 4, 5].map((i) => `<i><u style="width:${f.lvl >= i ? 100 : f.lvl === i - 1 ? Math.max(0, Math.min(1, (f.xp - FXP[f.lvl]) / (FXP[i] - FXP[f.lvl]))) * 100 : 0}%${f.lvl >= i ? '' : ';opacity:.45'}"></u></i>`).join('')}</span>`;
      const card = (f, b, ft) => `<div class="card wk">${hatF}<div><b>${esc(f.n)}</b><div class="mut">${TRAIT[f.tr].n}</div></div>${b}<div class="ft" style="display:block"><p class="mut">${TRAIT[f.tr].d}</p><p style="font-size:14px;margin:3px 0 7px"><b>Daje:</b> ${Sim.foreTxt(f)}</p><div class="row">${lv(f)}<span class="mut">poziom ${f.lvl}, ${zl(f.wage)}/dzień</span>${ft || ''}</div></div></div>`;
      if (s.level < 2) return '<div class="card hint">Brygadzistów zatrudnisz od poziomu 2.</div>';
      const opt = s.projects.map((p) => [p.id, TYPE[p.type].n + ' (dz. ' + (p.plot + 1) + ')']), full = s.fore.length >= Sim.maxFore(s);
      let h = `<p class="mut">Brygadzista prowadzi jedną budowę i ma jedną mocną cechę. Uczy się z każdym etapem. Miejsce na kolejną osobę dostajesz co dwa poziomy firmy.</p>`;
      h += s.fore.map((f) => card(f, btn('forefire', f.id, 'Zwolnij', 'sm'), `<select data-fore="${f.id}" aria-label="Przydział: ${esc(f.n)}"><option value="auto"${f.pin ? '' : ' selected'}>Automatycznie${!f.pin ? (f.site ? ': ' + (opt.find((o) => o[0] === f.site) || ['', '?'])[1] : ': wolne') : ''}</option>${opt.map((o) => `<option value="${o[0]}"${f.pin && f.site === o[0] ? ' selected' : ''}>Tylko ${o[1]}</option>`).join('')}</select>`)).join('');
      h += `<h3 style="font-size:20px;margin-top:6px">Szukają pracy</h3><p class="mut">Nowe osoby za ${dni(Math.max(1, Math.ceil(s.fday - s.day)))}.</p>` + (s.fcand.map((f) => card(f, btn('forehire', f.id, full ? 'Brak miejsca' : 'Zatrudnij', 'sm go', full))).join('') || '<div class="card hint">Na razie nikt się nie zgłosił.</div>');
      return h;
    },
    materialy() {
      const d = Sim.demand(s), cap = Sim.capacity(s), vol = Sim.stockVol(s), dl = Sim.deliv(s);
      let h = `<button class="tg" data-act="automat" aria-pressed="${s.auto.mat}"><span><b>Zaopatrzeniowiec</b><small>Sam zamawia brakujące materiały prosto na budowę, 7% drożej</small></span></button>
      <div class="card"><div class="row"><b class="gr">Magazyn</b><span class="mut">${num(vol)} z ${num(cap)} miejsc</span></div><div style="margin:6px 0">${bar(vol / cap, vol > cap * 0.9 ? 'r' : 'y')}</div><p class="mut">Kupuj na zapas, gdy ceny spadają. Duże zamówienia są do 6% tańsze, dostawa kosztuje ${zl(dl.c)}. Ilość możesz też wpisać ręcznie. Nadwyżkę sprzedasz za 70% ceny.</p>${(() => { const l = s.upg.magazyn, c = UPG.magazyn.cost[l]; if (c === undefined) return '<p class="ok" style="margin-top:6px"><b>Magazyn rozbudowany do końca.</b></p>'; const rq = Math.min(LEVELS.length - 1, l + 1), lk = s.level < rq; return `<div class="bt">${btn('upg', 'magazyn', lk ? 'Większy magazyn od poziomu firmy ' + rq : 'Podwój magazyn za ' + big(c), lk ? 'sm' : 'sm go', lk || s.cash < c)}</div>`; })()}</div>`;
      for (const k in MAT) {
        const m = MAT[k], df = s.price[k] / m.p - 1, inc = Sim.incoming(s, k), miss = Math.max(0, d[k] - s.stock[k] - inc), room = Math.max(0, (cap - vol) / m.vol), ph = s.ph[k], mn = Math.min(...ph, m.p * 0.85), mx = Math.max(...ph, m.p * 1.15);
        const st = k === 'stal' ? [2, 10] : k === 'inst' || k === 'wyk' ? [5, 25] : [10, 50], sur = Math.max(0, s.stock[k] - d[k]), fit = Math.floor(room * 10) / 10;
        h += `<div class="card" data-k="m${k}"><div class="row"><h3 class="gr">${m.n}</h3><svg class="spark" viewBox="0 0 92 30" aria-hidden="true"><path d="M0 ${30 - (m.p - mn) / (mx - mn) * 30}H92" stroke="#c9c6bd" stroke-dasharray="3 3"/><polyline fill="none" stroke="#17181a" stroke-width="2" points="${ph.map((v, i) => (ph.length > 1 ? i / (ph.length - 1) * 92 : 0).toFixed(1) + ',' + (30 - (v - mn) / (mx - mn) * 30).toFixed(1)).join(' ')}"/></svg></div>
        <dl><dt>Cena za ${m.u}</dt><dd>${zl(s.price[k])} <span class="${df > 0.03 ? 'bad' : df < -0.03 ? 'ok' : ''}">(${df >= 0 ? '+' : ''}${num(df * 100)}%)</span></dd><dt>W magazynie${inc > 0.05 ? ' i w drodze' : ''}</dt><dd>${num(s.stock[k], 1)}${inc > 0.05 ? ' + ' + num(inc, 1) : ''} ${m.u}</dd><dt>Potrzeba na budowy</dt><dd>${num(d[k], 1)} ${m.u}</dd></dl>
        <div class="q3">${st.map((q) => btn('buy', k + ':' + q, `Kup ${q}`, 'sm', q > room + 0.01)).join('')}${btn('buy', k + ':' + Math.min(miss, room).toFixed(1), miss <= 0.1 ? 'Nic nie brakuje' : room < 0.5 ? 'Brak miejsca' : 'Brakujące ' + num(Math.min(miss, room), 1), 'sm' + (miss > 0.1 ? ' go' : ''), miss <= 0.1 || room < 0.5)}</div>
        <div class="qi"><input type="number" id="q-${k}" data-qin="${k}" min="0" step="any" inputmode="decimal" placeholder="Ilość (${m.u})" aria-label="Ile kupić: ${m.n}">${btn('buyq', k, 'Kup', 'sm go', fit < 0.1)}${btn('buy', k + ':' + fit, 'Do pełna', 'sm', fit < 0.1, ` title="Zmieści się jeszcze ${num(fit, 1)} ${m.u}"`)}</div>
        <div class="sl"><span class="mut">${sur >= 1 ? 'Nadwyżka ponad potrzeby budów: ' + num(sur, 1) + ' ' + m.u : 'Brak nadwyżki do sprzedania'}</span>${btn('sellmat', k, 'Sprzedaj nadwyżkę', 'sm', sur < 1)}</div></div>`;
      }
      return h;
    },
    sprzet() {
      let h = `<button class="tg" data-act="mech" aria-pressed="${!!s.auto.serw}"><span><b>Mechanik</b><small>Sam serwisuje sprzęt, zanim się zepsuje</small></span></button><p class="mut" style="margin-top:4px">Brakujący sprzęt wynajmuje się sam, na dni pracy. Własny kosztuje tylko utrzymanie, ale się zużywa.</p>`;
      for (const k in MACH) {
        const m = MACH[k], own = s.mach.filter((x) => x.k === k);
        h += `<div class="card"><div class="row"><h3 class="gr">${m.n}</h3><span class="mut">masz ${own.length}</span></div><p class="mut">${m.d}</p><dl>${m.rent ? `<dt>Wynajem</dt><dd>${zl(m.rent)}/dzień</dd>` : ''}<dt>Utrzymanie własnego</dt><dd>${zl(m.up)}/dzień</dd></dl>
        ${own.map((x) => { const p = s.projects.find((q) => q.id === x.site); return `<div style="border-top:1px solid var(--ln);margin-top:10px;padding-top:8px"><div class="row" style="margin-bottom:5px"><span class="gr">${x.rep > s.day ? '<span class="tag">W naprawie</span>' : p ? TYPE[p.type].n : 'Stoi w bazie'}</span><span class="mut">stan ${num(x.cond)}%</span></div>${bar(x.cond / 100, x.cond < 45 ? 'r' : '')}<div class="bt">${btn('service', x.id, 'Serwis ' + zl(Sim.serviceCost(s, x)), 'sm', x.cond > 97)}${btn('sellm', x.id, 'Sprzedaj ' + zl(Sim.machValue(x)), 'sm')}</div></div>`; }).join('')}
        <div class="bt">${btn('buym', k, 'Kup za ' + zl(m.buy), 'go', s.cash < m.buy)}</div></div>`;
      }
      return h;
    },
    firma() {
      const nx = LEVELS[s.level + 1], lo = LEVELS[s.level], un = Object.keys(TYPE).filter((k) => TYPE[k].lvl === s.level + 1 && !TYPE[k].mega).map((k) => TYPE[k].n.toLowerCase());
      let h = `<div class="card"><div class="row"><h3 class="gr">Poziom ${s.level}: ${LVNAME[s.level]}</h3></div><div style="margin:8px 0 6px">${bar(nx ? (s.xp - lo) / (nx - lo) : 1, 'y')}</div><p class="mut">${nx ? `Doświadczenie ${s.xp} z ${nx}. ${un.length ? 'Następny poziom odblokuje: ' + un.join(', ') + '.' : window.FD.lvGain(s.level + 1) ? 'Następny poziom da na stałe: ' + window.FD.lvGain(s.level + 1)[1] + '.' : 'Następny poziom podniesie limit kredytu i rangę firmy.'}` : 'Najwyższy poziom. Całe miasto Cię zna.'}</p><dl><dt>Oddane budynki</dt><dd>${s.done}</dd><dt>Renoma</dt><dd>${num(s.rep)}/100</dd></dl></div>`;
      if (Sim.canMove(s)) h += `<div class="card nx"><h3>Nowe miasto</h3><p class="mut">Twoja firma jest gotowa na kolejny start. Wybierasz miasto z własnymi zasadami i dostajesz stały bonus. ${CITY[s.city].n} zostaje w swoim zapisie.</p><div class="bt">${btn('move', 0, 'Wybierz miasto', 'go')}</div></div>`;
      if (s.legacy.length) h += `<div class="card"><h3>Droga firmy</h3><ul class="log">${s.legacy.map((l) => `<li style="grid-template-columns:1fr auto"><span>${CITY[l.city].n}, oddane budynki: ${l.done}</span><b>${big(l.v)}</b></li>`).join('')}</ul><ul class="perks">${Object.keys(s.perks).map((k) => `<li><b>${PERK[k].n}${s.perks[k] > 1 ? ' ×' + s.perks[k] : ''}:</b> ${PERK[k].d}</li>`).join('')}</ul></div>`;
      const cv = Sim.chalView(s);
      if (cv) h += `<div class="card"><div class="row"><h3 class="gr">Wyzwania miesiąca</h3><span class="mut">zostało ${dni(cv.left)}</span></div>${chal(cv, true)}${cv.bonus ? `<p class="mut" style="margin-top:8px">${cv.all ? '<b class="ok">Komplet zaliczony.</b>' : 'Za komplet trzech dodatkowo ' + big(cv.bonus) + ' i renoma +2.'}</p>` : ''}</div>`;
      if (s.nem) { const B = Sim.boss(s), bv = Sim.betView(s); h += `<div class="card"><div class="row"><h3 class="gr">Rywal: ${B.n}</h3><span class="tag ${s.nem.l >= s.nem.w ? 'g' : ''}">${s.nem.l} : ${s.nem.w}</span></div><p class="mut">${esc(s.nem.f)}. ${B.d}</p>${bv ? duel(bv) : '<p class="mut" style="margin-top:6px">Co jakiś czas proponuje zakład albo podbija cenę działki, którą chcesz kupić. Wynik po prawej: wygrane i przegrane.</p>'}</div>`; }
      for (const k in UPG) {
        const u = UPG[k], l = s.upg[k], c = u.cost[l], rq = Math.min(LEVELS.length - 1, l + 1), lock = c !== undefined && s.level < rq;
        h += `<div class="card"><div class="row"><h3 class="gr">${u.n}</h3><span class="mut">poziom ${l} z ${u.cost.length}</span></div><p class="mut">${u.d}.</p><div class="bt">${c === undefined ? '<b class="ok">Rozbudowane do końca</b>' : btn('upg', k, lock ? 'Wymaga poziomu firmy ' + rq : 'Rozbuduj za ' + zl(c), lock ? '' : 'go', lock || s.cash < c)}</div></div>`;
      }
      const own = s.plots.filter((p) => p.own && p.st === 'built').length, land = s.plots.filter((p) => p.land).length;
      const B = Sim.BADGES, got = s.badges || {}, medal = '<svg viewBox="0 0 24 24"><path d="M7 1h4l1 5-3 2zM17 1h-4l-1 5 3 2z"/><circle cx="12" cy="15" r="7.5"/><path fill="#fff" d="M12 10.5l1.4 2.9 3.1.4-2.3 2.1.6 3.1-2.8-1.6-2.8 1.6.6-3.1-2.3-2.1 3.1-.4z"/></svg>';
      h += `<div class="card"><div class="row"><h3 class="gr">Odznaki</h3><span class="mut">${Object.keys(got).length} z ${B.length}</span></div><div class="badges">${B.map((b) => `<div class="bd${got[b.id] !== undefined ? ' on' : ''}">${medal}<span><b>${b.n}</b><small>${esc(b.d)}</small></span></div>`).join('')}</div></div>`;
      const rk = Sim.ranking(s), me = rk.findIndex((r) => r.me) + 1;
      h += `<div class="card"><div class="row"><h3 class="gr">Ranking firm regionu</h3><span class="tag ${me === 1 ? 'g' : ''}">${me}. miejsce</span></div><ul class="log" style="margin-top:8px">${rk.map((r, i) => { const a = r.me ? null : Sim.firmAssets(s, r.n); return `<li style="display:block;${r.me ? 'background:#fff6c7;' : ''}"><div class="row"><span class="gr"><b>${i + 1}.</b> ${esc(r.n)}${r.me ? ' (Ty)' : ''}</span><b>${big(r.v)}</b></div>${a ? `<div class="row mut" style="margin-top:2px"><span class="gr">${a.b.length} bud. w mieście, ${a.r.length} w budowie</span>${btn('buyfirm', esc(r.n), s.level < 4 ? 'Od poziomu 4' : 'Przejmij', 'sm', s.level < 4 || s.cash < r.v)}</div>` : ''}</li>`; }).join('')}</ul><p class="mut" style="margin-top:8px">Przejęta firma oddaje Ci budynki na wynajem i rozpoczęte budowy. Znika z przetargów i nie zajmuje już działek.</p></div>`;
      h += `<div class="card"><h3>Twoje nieruchomości</h3><p class="mut">${own || land ? `Budynki: ${own}, działki na zapas: ${land}. Czynsze ${zl(Sim.rentTotal(s))} dziennie.` : 'Jeszcze nic. Kliknij wolną działkę w mieście, aby kupić grunt albo coś postawić.'}</p><div class="bt">${btn('tab', 'miasto', 'Zakładka Miasto', 'sm')}</div></div>`;
      h += `<div class="card"><h3>Kronika firmy</h3><ul class="log" style="margin-top:8px">${(s.chron || []).slice(0, 40).map((l) => `<li style="grid-template-columns:78px 1fr"><time>${Sim.dateOf(l.d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time><span>${esc(l.m)}</span></li>`).join('')}</ul></div>`;
      return h;
    },
    finanse() {
      const H = s.hist, mn = Math.min(0, ...H.map((x) => x.c)), mx = Math.max(1, ...H.map((x) => x.c)), y = (v) => 110 - (v - mn) / (mx - mn) * 104, t = s.totals, lim = Sim.creditLimit(s), un = s.level < 3 ? 50000 : s.level < 5 ? 250000 : 1000000;
      const pts = H.map((x, i) => (H.length > 1 ? i / (H.length - 1) * 340 : 0).toFixed(1) + ',' + y(x.c).toFixed(1)).join(' '), costs = [['Materiały', t.mat], ['Płace', t.lab], ['Wynajem sprzętu', t.rent], ['Inwestycje i reszta', t.other]], cm = Math.max(...costs.map((c) => c[1]), 1);
      return `<div class="card"><h3>Stan konta</h3><svg viewBox="0 0 340 116" style="width:100%;margin-top:8px" role="img" aria-label="Wykres stanu konta"><polygon fill="#f7c600" points="0,${y(0).toFixed(1)} ${pts} 340,${y(0).toFixed(1)}"/><polyline fill="none" stroke="#17181a" stroke-width="2.5" points="${pts}"/><path d="M0 ${y(0)}H340" stroke="#17181a"/></svg><dl><dt>Najwięcej</dt><dd>${big(mx)}</dd><dt>Bieżący miesiąc</dt><dd class="${s.month.inc >= s.month.exp ? 'ok' : 'bad'}">${zl(s.month.inc - s.month.exp)}</dd><dt>Wartość firmy</dt><dd>${big(Sim.companyValue(s))}</dd><dt>Przychody łącznie</dt><dd>${big(t.inc)}</dd>${t.czynsz ? `<dt>W tym czynsze</dt><dd>${big(t.czynsz)}</dd>` : ''}</dl></div>
      <div class="card"><h3>Na co poszły pieniądze</h3><div style="display:grid;gap:8px;margin-top:8px">${costs.map((c) => `<div><div class="row"><span class="gr">${c[0]}</span><b>${big(c[1])}</b></div>${bar(c[1] / cm)}</div>`).join('')}</div></div>
      <div class="card"><h3>Kredyt</h3><dl><dt>Zadłużenie</dt><dd>${zl(s.loan)}</dd><dt>Limit</dt><dd>${zl(lim)}</dd><dt>Odsetki</dt><dd>${zl(s.loan * 0.0005)}/dzień</dd></dl><div class="bt">${btn('loan', un, 'Pożycz ' + zl(un), '', s.loan + un > lim)}${btn('repay', un, 'Spłać ' + zl(Math.min(un, s.loan) || un), '', !s.loan || s.cash <= 0)}</div><p class="mut" style="margin-top:8px">Bankructwo grozi, gdy konto spadnie poniżej ${zl(Sim.debtFloor(s))} na dłużej niż 14 dni.</p></div>
      <div class="card"><h3>Dziennik</h3><ul class="log">${s.log.slice(0, 40).map((l) => `<li><time>${Sim.dateOf(l.d).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', timeZone: 'UTC' })}</time><span class="${l.k === 'bad' ? 'bad' : ''}">${esc(l.m)}</span></li>`).join('')}</ul></div>`;
    },
  };

  // lista wyzwań i pojedynek z rywalem (karta celu i zakładka Firma)
  const chal = (v, full) => `<ul class="chl">${v.list.map((c) => `<li class="${c.ok ? 'ok' : c.fail ? 'no' : ''}"><span>${c.t}${full ? `<small>Nagroda ${big(c.r)}</small>` : ''}</span><b>${c.ok ? 'gotowe' : c.fail ? 'nieudane' : c.end ? 'trwa' : c.big ? num(c.v / c.n * 100) + '%' : c.v + '/' + c.n}</b></li>`).join('')}</ul>`;
  const duel = (v) => `<div class="duel"><b>Zakład o ${big(v.stake)}: ${TYPE[v.type].n.toLowerCase()}</b><button data-act="plot" data-v="${v.p.plot}"><span>Ty</span>${bar(v.me, 'g')}<i>${num(v.me * 100)}%</i></button><button data-act="plot" data-v="${v.r.plot}"><span>${v.B.n.split(' ')[0]}</span>${bar(v.he, 'r')}<i>${num(v.he * 100)}%</i></button></div>`;
  // doradca: najwyżej dwie rzeczy, które warto teraz zrobić
  function tips() {
    const t = [], free = Sim.maxProjects(s) - s.projects.length, idle = s.workers.filter((w) => !w.site && !w.sick).length, left = (o) => dni(Math.max(1, Math.ceil(o.exp - s.day)));
    if (s.cash < 0) t.push(['Konto na minusie. Weź kredyt w Finansach albo wstrzymaj własne budowy.', 'tab', 'finanse']);
    const bl = s.projects.find((p) => p.block && p.block !== 'Wstrzymana' && p.block !== 'Przestój'); if (bl) t.push([TYPE[bl.type].n + ': ' + bl.block.toLowerCase() + '.', 'plot', bl.plot]);
    const tb = s.offers.find((o) => o.tender && !o.bid && o.exp - s.day <= 3); if (tb) t.push(['Przetarg na ' + TYPE[tb.type].n.toLowerCase() + ' rozstrzyga się za ' + left(tb) + '. Złóż ofertę.', 'tab', 'zlecenia']);
    const ru = s.offers.find((o) => o.rush); if (ru && free > 0) t.push(['Pilne zlecenie: ' + TYPE[ru.type].n.toLowerCase() + ', 30% drożej. Zostało ' + left(ru) + '.', 'tab', 'zlecenia']);
    if (free > 0 && s.offers.some((o) => !o.tender) && (idle >= 3 || !s.projects.length)) t.push([idle ? idle + ' os. czeka bez pracy. Weź nowe zlecenie.' : 'Masz miejsce na nową budowę.', 'tab', 'zlecenia']);
    const br = !s.auto.serw && s.mach.find((m) => m.cond < 45); if (br) t.push([MACH[br.k].n + ' jest zużyta. Zrób serwis albo włącz mechanika.', 'tab', 'sprzet']);
    if (s.workers.length && s.workers.reduce((a, w) => a + w.morale, 0) / s.workers.length < 40) t.push(['Morale ekipy spada. Pomoże premia albo mniej nadgodzin.', 'tab', 'ekipa']);
    if (!s.auto.hire && Sim.maxFore(s) > s.fore.length && s.fcand.length && s.projects.length && s.cash > 120000) t.push(['Masz wolne miejsce dla brygadzisty. Kandydaci czekają.', 'foretab', 0]);
    if (s.won && Sim.canMove(s) && !s.seenMove) t.push(['Możesz założyć firmę w nowym mieście.', 'move', 0]);
    const rn = s.plots.find((p) => p.own && p.st === 'built' && p.q < 76 && s.cash > Sim.renoCost(s, p) * 5); if (rn) t.push([TYPE[rn.type].n + ' prosi o remont. Czynsz wzrośnie.', 'plot', rn.id]);
    if (s.level >= 2 && !s.plots.some((p) => p.own || p.land) && s.cash > 900000) t.push(['Masz wolną gotówkę. Postaw dom na wynajem na wolnej działce.', 'tab', 'miasto']);
    if (s.level >= 3 && s.cash > 1e6) { const im = Sim.improveAllCost(s); if (im && s.cash > im * 1.5) t.push(['Stać Cię na ulepszenie wszystkich budynków. Czynsze wzrosną.', 'tab', 'miasto']); }
    return t.slice(0, 2);
  }
  // panel boczny: karta pod kursorem (albo pierwsza widoczna) zostaje w tym samym miejscu ekranu,
  // nawet gdy nad nią zniknie zlecenie albo zmieni się wysokość innej karty
  let ptr = null;
  $('p-body').addEventListener('pointermove', (e) => { ptr = [e.clientX, e.clientY]; });
  $('p-body').addEventListener('pointerleave', () => { ptr = null; });
  function body(html) {
    const pb = $('p-body'); if (pb._h === html) return;
    const anc = [], top = pb.getBoundingClientRect().top;
    if (ptr) { const e = document.elementFromPoint(ptr[0], ptr[1]), c = e && e.closest && e.closest('#p-body > [data-k]'); if (c) anc.push(c); }
    for (const c of pb.children) { if (anc.length > 3) break; if (c.dataset.k && c.getBoundingClientRect().bottom > top + 2) anc.push(c); }
    const y0 = anc.map((c) => c.getBoundingClientRect().top);
    put(pb, html);
    for (let i = 0; i < anc.length; i++) if (anc[i].isConnected && anc[i].parentNode === pb) { const d = anc[i].getBoundingClientRect().top - y0[i]; if (Math.abs(d) > 0.5) pb.scrollTop += d; break; }
  }
  function refresh() {
    if (!s) return;
    put($('dock'), Object.keys(TABS).map((k) => { const n = k === 'zlecenia' ? s.offers.length : k === 'budowy' ? s.projects.filter((p) => p.block && p.block !== 'Wstrzymana').length : k === 'sprzet' ? s.mach.filter((m) => m.cond < 45).length : 0; return `<button data-act="tab" data-v="${k}" aria-pressed="${UI.tab === k}" aria-label="${TABS[k]}"><svg viewBox="0 0 24 24"><path fill-rule="evenodd" d="${I[k]}"/></svg>${TABS[k]}<em>${n || ''}</em></button>`; }).join(''));
    const sv = Sim.scenView(s), sa = sv && !sv.sc.end, g = sa ? null : Sim.goalOf(s), tp = tips(), cv = Sim.chalView(s), bv = Sim.betView(s); $('goal').hidden = !sa && !g && !tp.length && !cv && !bv;
    put($('goal'), (sa ? `<h3>${sv.S.n}</h3><p>${sv.S.goal}.</p><div style="margin:7px 0 4px">${bar(sv.p, 'y')}</div><small style="color:var(--k2)">${num(sv.p * 100)}%, zostało ${dni(sv.left)}</small>` : g ? `<h3>${g.t}</h3><p>${g.h}</p><small>Nagroda ${zl(g.r)}</small>` : '') + (cv ? `<div class="sec"><b>Wyzwania, ${dni(cv.left)} do końca</b>${chal(cv)}</div>` : '') + (bv ? `<div class="sec">${duel(bv)}</div>` : '') + (tp.length ? `<div class="tips"><b>Co teraz?</b>${tp.map(([t, a, v]) => `<button data-act="${a}" data-v="${v}">${esc(t)}</button>`).join('')}</div>` : ''));
    const open = UI.tab || UI.plot !== null; $('panel').hidden = !open; document.body.classList.toggle('open', !!open);
    if (open) { const t = UI.tab ? TABS[UI.tab] : s.plots[UI.plot].st === 'site' ? TYPE[s.projects.find((p) => p.plot === UI.plot).type].n : 'Działka ' + (UI.plot + 1); put($('p-title'), t); body(UI.tab ? P[UI.tab]() : P.plot(UI.plot)); }
    const sm = innerWidth <= 820; Scene3D.S.inset = open && !sm ? $('panel').offsetWidth : 0; Scene3D.S.insetB = open && sm ? $('panel').offsetHeight : 0; Scene3D.S.selected = UI.plot;
  }
  const txt = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  function top() {
    txt($('t-name'), s.name); txt($('t-rank'), 'Poziom ' + s.level + ', ' + LVNAME[s.level].toLowerCase()); const nx = LEVELS[s.level + 1]; $('t-xp').style.width = (nx ? (s.xp - LEVELS[s.level]) / (nx - LEVELS[s.level]) * 100 : 100) + '%';
    const c = $('t-cash').lastElementChild; txt(c, Math.abs(s.cash) >= 1e7 ? big(s.cash) : zl(s.cash)); c.className = s.cash < 0 ? 'neg' : ''; txt($('t-rep').lastElementChild, num(s.rep) + '/100');
    const d = $('t-date').children; txt(d[0], WEATHER[s.weather].n + (s.overtime ? ', nadgodziny' : '')); txt(d[1], Sim.dateOf(s.day).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })); d[2].firstElementChild.style.width = (s.day % 1 * 100) + '%';
    document.querySelectorAll('#speed button').forEach((b) => { const v = String(+b.dataset.v === UI.speed); if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); });
  }

  // ---------- etykiety nad działkami ----------
  const lab = {};
  function labels() {
    const L = $('labels'), seen = {};
    const add = (i, c, html, up, pos, act) => {
      seen[i] = 1; let e = lab[i]; if (!e) { e = lab[i] = document.createElement('button'); e.tabIndex = -1; e.dataset.act = act || 'plot'; e.dataset.v = pos ? String(i).slice(1) : i; L.appendChild(e); }
      if (e.className !== c) e.className = c; put(e, html); const q = Scene3D.project(pos || i, up); e.hidden = !q.ok; if (q.ok) { const k = Math.max(0.72, Math.min(1, 150 / q.d)); e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%) scale(${k.toFixed(2)})`; e.style.zIndex = Math.round(2000 - q.d); }
    };
    s.projects.forEach((p) => add(p.plot, 'si', `${TYPE[p.type].n}${bar(Sim.projProgress(p), 'y')}${p.block ? `<small>${p.block}</small>` : ''}`, 3));
    s.offers.forEach((o) => { if (!seen[o.plot] && s.plots[o.plot].st !== 'site') add(o.plot, 'of', (o.tender ? 'Przetarg: ' : '') + TYPE[o.type].n + '<br>' + big(o.price), 2); });
    s.plots.forEach((p) => { if (p.mega && p.st === 'free' && !seen[p.id]) add(p.id, 'of', 'Teren pod: ' + TYPE[p.mega].n, 6); else if (p.own && p.st === 'built' && !seen[p.id]) add(p.id, 'ow', 'Twoje', 2); else if (p.land && !seen[p.id]) add(p.id, 'ow', 'Twoja działka', 1.2); });
    const bt = Sim.betView(s); if (bt && !seen[bt.r.plot]) add(bt.r.plot, 'rv', `Zakład: ${bt.B.n}${bar(bt.he, 'r')}`, 3);
    if (UI.showFree || UI.tab === 'miasto') {
      const k = Math.floor(s.day * 2) + ':' + s.plots.length; if (UI._lk !== k) { UI._lk = k; UI._lp = {}; Sim.freePlots(s).forEach((p) => { UI._lp[p.id] = Sim.landPrice(s, p); }); }
      // przy kilkuset wolnych działkach etykiety zjadały klatkę: pokazujemy 40 najbliższych środka widoku, kolejność liczona 4 razy na sekundę
      const now = performance.now(); if (!UI._ln || now - UI._lt > 250) { UI._lt = now; const C = Scene3D.ctl, PL = Scene3D.PLOT; UI._ln = Object.keys(UI._lp).map(Number).filter((id) => Sim.isFree(s.plots[id])).sort((a, b) => Math.hypot(PL[a].x - C.x, PL[a].z - C.z) - Math.hypot(PL[b].x - C.x, PL[b].z - C.z)).slice(0, 40); }
      UI._ln.forEach((id) => { if (!seen[id] && UI._lp[id] !== undefined && Sim.isFree(s.plots[id])) add(id, 'fr', 'Działka ' + (id + 1) + '<br>' + big(UI._lp[id]), 1.2); });
    }
    if (UI.tab === 'miasto') DIST.forEach((D, d) => { if (d >= s.distOpen + 1) return; const c = Scene3D.distCenter(d); add('d' + d, 'dz' + (d === s.distOpen ? ' nx' : ''), d === s.distOpen ? 'Wkrótce: ' + D.n : D.n, 26, c, 'district'); });
    for (const i in lab) if (!seen[i]) { lab[i].remove(); delete lab[i]; }
  }

  // ---------- minimapa ----------
  const MH = [-175, -105, -35, 35, 105, 175], MV = [-210, -140, -70, 0, 70, 140, 210], mHL = (z) => (Math.abs(z) === 105 ? 550 : 215), mVL = (x) => (Math.abs(x) === 70 ? 550 : 180);
  let mT = 0;
  const mGeo = () => { const c = $('mini'), S = Scene3D.S, k = Math.min(c.width / (2 * (S.bx + 45)), c.height / (2 * (S.bz + 45))); return { c, k, w: c.width, h: c.height }; };
  function mini() {
    const c = $('mini'); c.hidden = !UI.miniOn; if (!UI.miniOn) return;
    const now = performance.now(); if (now - mT < 120) return; mT = now; if (getComputedStyle(c).display === 'none') return;
    const { k, w, h } = mGeo(), x = c.getContext('2d'), X = (v) => w / 2 + v * k, Y = (v) => h / 2 + v * k, F = window.FD;
    x.fillStyle = '#7c9055'; x.fillRect(0, 0, w, h); if (s.city === 'jantar') { x.fillStyle = '#3f8fae'; x.fillRect(0, 0, w, Math.max(0, Y(-392))); }
    F.DIST.forEach((D, d) => { if (d < s.distOpen) return; x.fillStyle = '#b9ad5c'; D.blocks.forEach(([cc, r]) => x.fillRect(X((cc - 1.5) * 70 - 30), Y((r - 1) * 70 - 30), 60 * k, 60 * k)); });
    x.fillStyle = '#3d4145'; x.fillRect(X(-63), Y(-28), 56 * k, 56 * k); x.fillStyle = '#f7c600'; x.fillRect(X(-39), Y(-4), 8 * k, 8 * k);
    const PL = Scene3D.PLOT, of = new Set(s.offers.map((o) => o.plot));
    s.plots.forEach((p) => {
      const q = PL[p.id], r = q.r || 14, a = q.r ? 52 : 12.5;
      x.fillStyle = p.st === 'site' ? '#f7c600' : p.st === 'rival' ? '#e8541f' : p.st === 'built' ? (p.own ? '#1fa463' : '#e9e6dc') : p.land ? '#86e0a8' : p.st === 'ruin' ? '#8a7a5c' : '#8ea862';
      x.fillRect(X(q.x - a), Y(q.z - a * (q.r ? 0.9 : 1)), 2 * a * k, 2 * a * (q.r ? 0.9 : 1) * k);
      if (of.has(p.id) || UI.plot === p.id) { x.strokeStyle = UI.plot === p.id ? '#ffffff' : '#f7c600'; x.lineWidth = 2; x.strokeRect(X(q.x - r), Y(q.z - r), 2 * r * k, 2 * r * k); }
    });
    x.strokeStyle = '#45484b'; x.lineWidth = Math.max(1.4, 7 * k); x.beginPath();
    MH.forEach((z) => { const L = mHL(z); x.moveTo(X(-L), Y(z)); x.lineTo(X(L), Y(z)); }); MV.forEach((v) => { const L = mVL(v); x.moveTo(X(v), Y(-L)); x.lineTo(X(v), Y(L)); });
    F.DIST.forEach((D, d) => { if (!D.outer || d >= s.distOpen) return; D.blocks.forEach(([cc, r]) => { const bx = (cc - 1.5) * 70, bz = (r - 1) * 70; x.moveTo(X(bx - 40), Y(bz - 35)); x.lineTo(X(bx + 40), Y(bz - 35)); x.moveTo(X(bx - 40), Y(bz + 35)); x.lineTo(X(bx + 40), Y(bz + 35)); x.moveTo(X(bx - 35), Y(bz - 35)); x.lineTo(X(bx - 35), Y(bz + 35)); x.moveTo(X(bx + 35), Y(bz - 35)); x.lineTo(X(bx + 35), Y(bz + 35)); }); });
    if (s.plots.some((p) => p.mega)) F.MEGA.forEach((m) => { if (Math.abs(m.x) < 1) { x.moveTo(X(0), Y(Math.sign(m.z) * 180)); x.lineTo(X(0), Y(Math.sign(m.z) * 252)); } else { x.moveTo(X(Math.sign(m.x) * 215), Y(0)); x.lineTo(X(Math.sign(m.x) * 290), Y(0)); } });
    x.stroke();
    const C = Scene3D.ctl, cx = X(C.x), cz = Y(C.z), dx = -Math.sin(C.yaw), dz = -Math.cos(C.yaw);
    x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.moveTo(cx - dx * 6, cz - dz * 6); const sp = 0.55, L = 26; [[-sp], [sp]].forEach(([a], i) => { const ca = Math.cos(a), sa = Math.sin(a), ex = dx * ca - dz * sa, ez = dx * sa + dz * ca; if (i) x.lineTo(cx + ex * L, cz + ez * L); else x.lineTo(cx + ex * L, cz + ez * L); }); x.closePath(); x.fill();
    x.fillStyle = '#ffffff'; x.strokeStyle = '#17181a'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cz, 4, 0, 7); x.fill(); x.stroke();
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
    const same = [...t.children].find((x) => x._m === m && !x.classList.contains('out'));
    if (same) { same._n = (same._n || 1) + 1; same.textContent = m + ' (×' + same._n + ')'; fade(same, ms); return; }
    tTimes = tTimes.filter((x) => now - x < 2500);
    if (tTimes.length >= 4 && k !== 'gold') {
      let mo = t.querySelector('.more'); if (!mo || mo.classList.contains('out')) { mo = document.createElement('div'); mo.className = 'more'; mo._n = 0; t.appendChild(mo); }
      mo._n++; mo.textContent = '+' + mo._n + ' ' + (mo._n === 1 ? 'wiadomość' : 'wiadomości') + ' w Dzienniku (zakładka Finanse)'; fade(mo, 4200); return;
    }
    tTimes.push(now);
    const d = document.createElement('div'); d.className = k || ''; d._m = m; d.textContent = m; const mo = t.querySelector('.more'); t.insertBefore(d, mo || null);
    while (t.children.length > 5) t.firstChild.remove();
    fade(d, ms);
  }

  // ---------- okna ----------
  const dq = []; let cur = null;
  function dialog(o) { dq.push(o); if (!cur) showD(); }
  function showD() { cur = dq.shift() || null; const d = $('dlg'); if (!cur) { if (d.open) d.close(); return; } d.innerHTML = `<h2>${cur.t}</h2><div>${cur.h}<div class="op">${cur.o.map((x, i) => `<button class="b ${x[2] || ''}" data-dlg="${i}">${x[0]}</button>`).join('')}</div></div>`; if (!d.open) d.showModal(); }
  function answer(i) { const c = cur; if (!c) return; const r = c.o[i][1] && c.o[i][1](); if (typeof r === 'string' && r) { $('dlg').innerHTML = `<h2>${c.t}</h2><div><p>${esc(r)}</p><div class="op"><button class="b go" data-dlg="0">Dalej</button></div></div>`; cur = { t: c.t, o: [['Dalej']] }; return; } showD(); }
  $('dlg').addEventListener('cancel', (e) => { e.preventDefault(); if (cur && cur.esc !== undefined) answer(cur.esc); });
  $('dlg').addEventListener('click', (e) => { const b = e.target.closest('[data-dlg]'); if (b) { Sfx.click(); answer(+b.dataset.dlg); } });

  const star = '<svg class="X" viewBox="0 0 24 24"><path d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8l-6.3 3.6 1.5-7.1L1.8 9.4 9 8.6z"/></svg>';
  const doneCard = (r) => ({ t: 'Budowa oddana', h: `<h3 style="font-size:25px">${TYPE[r.type].n}</h3><div class="stars" role="img" aria-label="Ocena ${Math.round(r.q / 20)} na 5">${[1, 2, 3, 4, 5].map((i) => star.replace('X', r.q >= i * 20 - 12 ? 'on' : '')).join('')}</div><dl style="font-size:16px">${r.own ? `<dt>Wartość rynkowa</dt><dd>${zl(r.value)}</dd>` : `<dt>Ostatnia płatność</dt><dd>${zl(r.last)}</dd>`}${r.pen ? `<dt>Kara za ${dni(r.late)} opóźnienia</dt><dd class="bad">−${zl(r.pen)}</dd>` : ''}${r.bon ? `<dt>Premia za jakość</dt><dd class="ok">+${zl(r.bon)}</dd>` : ''}<dt>Czas budowy</dt><dd>${dni(r.days)}</dd><dt>${r.own ? 'Zysk przy sprzedaży' : 'Zysk z budowy'}</dt><dd class="${r.profit >= 0 ? 'ok' : 'bad'}">${zl(r.profit)}</dd><dt>Doświadczenie</dt><dd>+${r.xp}</dd></dl>${r.fore ? `<p class="mut" style="margin-top:10px">Brygadzista: ${esc(r.fore)}.</p>` : ''}${r.fan ? `<p class="ok" style="margin-top:10px"><b>${esc(r.fan)}</b> jest zadowolony i będzie wracać z nowymi zleceniami.</p>` : ''}`, o: [['Świetnie', null, 'go'], ['Obejrzyj z bliska', () => { A.walk(r.plot); }]], esc: 0 });
  const help = () => ({ t: 'Jak grać', esc: 0, h: `<p>Podpisujesz zlecenia, a Twoja ekipa stawia budynki etap po etapie. Zaliczka to 20% ceny, potem klient płaci transzę po każdym etapie.</p><ul><li><b>Ludzie</b> sami idą tam, gdzie są potrzebni. Fachowiec na swoim etapie pracuje ponad dwa razy szybciej niż pomocnik.</li><li><b>Materiały</b> zamawia zaopatrzeniowiec. Wyłącz go i kupuj w dołku, żeby oszczędzić.</li><li><b>Sprzęt</b> wynajmuje się sam. Własny opłaca się, gdy pracuje co drugi dzień.</li><li><b>Terminy i jakość</b> budują renomę, a renoma podnosi ceny.</li><li><b>Wolne działki</b> możesz kupić na zapas albo zabudować na własny rachunek od poziomu 2. Ziemia drożeje, gdy okolica się zabudowuje.</li><li><b>Sąsiedztwo.</b> Budynki obok siebie podnoszą albo obniżają swoją wartość i czynsz, a budowa przy zabudowanych działkach idzie szybciej i taniej. Szczegóły w zakładce Miasto.</li><li><b>Brygadziści</b> od poziomu 2. Każdy prowadzi jedną budowę i ma swoją cechę, na przykład szybsze mury albo oszczędność materiałów. Znajdziesz ich w zakładce Ekipa.</li><li><b>Wyzwania.</b> Co miesiąc trzy zadania z nagrodami, a za komplet dodatkowa premia.</li><li><b>Rywal</b> pojawia się na poziomie 3. Podbija ceny działek i proponuje zakłady, kto szybciej skończy budowę.</li><li><b>Ulepszenia.</b> Własny budynek dostanie panele, windę, garaż, ogród albo iluminację. Kliknij go, aby je dodać.</li><li><b>Nowe miasto.</b> Po zbudowaniu wieżowca albo na poziomie 7 założysz firmę nad morzem, w górach lub na Śląsku, ze stałym bonusem. Zakładka Firma.</li><li><b>Pomocnicy.</b> Zaopatrzeniowiec, kierownik kadr i mechanik mogą robić za Ciebie zakupy, rekrutację i serwis. Podpowiedzi „Co teraz?” są pod celem.</li><li><b>Późna gra.</b> Gdy otworzą się wszystkie dzielnice, za obwodnicą czekają cztery wielkie inwestycje. Firmy konkurencji możesz przejmować w zakładce Firma.</li><li><b>Miasto rośnie.</b> Gdy kończą się wolne działki, rada miasta otwiera nową dzielnicę, razem jest ich siedemnaście. Jeśli na kolejną trzeba poczekać, miasto wyburza stare budynki i wystawia ich działki. Konkurencja też buduje i zajmuje grunty.</li></ul><p><b>Kamera:</b> przeciągnij, aby przesunąć, prawy przycisk lub Shift obraca, kółko przybliża. Strzałki przy prawej krawędzi podnoszą kamerę do wyższych pięter; to samo robi Shift z kółkiem. Na telefonie jeden palec przesuwa, dwa przybliżają i obracają.</p><p><b>Klawisze:</b> spacja to pauza, 1, 2, 3 i 4 zmieniają tempo, WASD przesuwa, Q i E obracają, T i G podnoszą i opuszczają kamerę, M otwiera Miasto, N pokazuje minimapę, P włącza tryb zdjęć, Esc zamyka panel.</p>`, o: [['Do roboty', null, 'go']] });
  const menu = () => ({ t: 'Menu', esc: 0, h: `<div><p class="mut" style="margin-bottom:6px">Pora dnia</p><div class="seg" id="tod">${[['auto', 'Zmienna'], ['dzien', 'Dzień'], ['zachod', 'Zachód'], ['noc', 'Noc']].map(([v, t]) => `<button data-act="tod" data-v="${v}" aria-pressed="${Scene3D.S.mode === v}">${t}</button>`).join('')}</div></div><p class="mut">Gra zapisuje się sama co kilka dni w miejscu ${(s.slot || 0) + 1}, tylko w tej przeglądarce. Kopię na inny komputer zrobisz przez „Zapisz do pliku”.</p>`, o: [['Wróć do gry', null, 'go'], ['Zapisz teraz', () => (A.save() ? 'Gra zapisana w miejscu ' + ((s.slot || 0) + 1) + '.' : 'Przeglądarka nie pozwala zapisać gry.')], ['Zapisz do pliku', () => { A.exportf(); }], ['Tryb zdjęć', () => { A.photo(); }], [Scene3D.post.on ? 'Wyłącz efekty obrazu' : 'Włącz efekty obrazu', () => { const P = Scene3D.post; P.on = !P.on; P.auto = true; try { localStorage.setItem('fundament-efekty', P.on ? '1' : '0'); } catch (e) { /* brak */ } }], [UI.miniOn ? 'Ukryj minimapę' : 'Pokaż minimapę', () => { UI.miniOn = !UI.miniOn; try { localStorage.setItem('fundament-mapa', UI.miniOn ? '1' : '0'); } catch (e) { /* brak */ } }], ['Wyjdź do menu', () => { A.title(); }], [Sfx.on ? 'Wycisz dźwięk' : 'Włącz dźwięk', () => { Sfx.toggle(); }], ['Jak grać', () => { dialog(help()); }], ['Zacznij od nowa', () => { dialog({ t: 'Zacząć od nowa?', h: '<p>Obecna firma zniknie razem z zapisem.</p>', esc: 0, o: [['Zostań', null, 'go'], ['Skasuj i zacznij od nowa', () => { A.restart(); }, 'red']] }); }]] });

  window.UI = Object.assign(UI, { bind(st, act) { s = st; A = act; for (const i in lab) { lab[i].remove(); delete lab[i]; } $('p-body')._h = null; }, refresh, top, labels, mini, miniPick, toast, dialog, doneCard, help, menu, esc, zl });
  // Object.assign skopiowałby wartość gettera, dlatego osobno
  Object.defineProperties(UI, { busy: { get: () => !!cur }, dlg: { get: () => cur } });
  $('diff').innerHTML = Object.keys(DIFF).map((k) => `<button type="button" data-diff="${k}" aria-pressed="${k === 'normalny'}">${DIFF[k].n}</button>`).join('');
})();

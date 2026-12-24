// Pętla gry, akcje gracza, zapis.
(function () {
  'use strict';
  const { TYPE } = window.FD, $ = (i) => document.getElementById(i), DAY = { 0: 0, 1: 10, 2: 5, 4: 2.2, 8: 1.1 };
  // trzy miejsca na zapis; pierwsze ma stary klucz, więc dotychczasowa gra się wczytuje
  const KEYS = ['fundament-zapis-1', 'fundament-zapis-2', 'fundament-zapis-3'], STARS = 'fundament-gwiazdki';
  let s = null, playing = false, diff = 'normalny', last = 0, uiT = 0, saveD = 0, slot = 0;
  const S3 = window.Scene3D;
  // język: statyczny HTML (ekran startowy, przyciski, opisy), tytuł strony i wybór języka na ekranie startowym
  Lang.dom(document.body); document.title = _('Symulator firmy budowlanej');
  { const m = document.querySelector('meta[name="claude:search"]'); if (m) m.content = _(m.content); }
  if (Lang.code !== 'pl') $('fname').value = _('Fundament sp. z o.o.');
  if ($('langs')) $('langs').innerHTML = Object.keys(Lang.LANGS).map((k) => `<button type="button" data-act="lang" data-v="${k}" lang="${k}" aria-pressed="${k === Lang.code}">${Lang.LANGS[k]}</button>`).join('');

  const valid = (j) => j && j.v === 1 && Array.isArray(j.plots) && Array.isArray(j.workers);
  const read = (i) => { try { const j = JSON.parse(localStorage.getItem(KEYS[i || 0])); return valid(j) ? Sim.migrate(j) : null; } catch (e) { return null; } };
  const save = () => { if (!playing || s.over) return false; try { localStorage.setItem(KEYS[s.slot || 0], JSON.stringify(s)); return true; } catch (e) { return false; } };
  const wipe = (i) => { try { localStorage.removeItem(KEYS[i === undefined ? (s && s.slot) || 0 : i]); } catch (e) { /* brak pamięci */ } };
  const stars = () => { try { return JSON.parse(localStorage.getItem(STARS)) || {}; } catch (e) { return {}; } };
  const starTxt = (n) => '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n);

  // miasto w trakcie budowy jako tło ekranu startowego
  function demo() {
    const d = Sim.create({ seed: 77, diff: 'latwy', name: 'Fundament' }); d.level = 6; d.cash = 9e7; d.upg = { biuro: 3, socjal: 4, magazyn: 2, warsztat: 1, bhp: 1, szkol: 1 }; d.nextEv = 1e9; d.offers = []; d.weather = 'slonce'; d.wdays = 1e9;
    [['kamienica', 6, 1], ['szkola', 10, 5], ['dom', 8, 3], ['willa', 9, 9], ['biurowiec', 13, 2]].forEach(([type, plot, vr]) => { Object.assign(d.plots[plot], { st: 'built', type, vr, q: 80, day: 0 }); });
    for (let i = 0; i < 36; i++) { d.cands = []; Sim.refreshCands(d); Sim.hire(d, d.cands[i % 5].id); }
    [['blok', 4, 0.45], ['wiezowiec', 12, 0.5], ['kamienica', 11, 0.25], ['dom', 16, 0.62], ['hala', 18, 0.4]].forEach(([type, plot, f]) => {
      const o = Sim.addOffer(d, type); o.plot = plot; o.tender = false; o.vr = plot + 3; d.plots[plot].st = 'free'; const p = Sim.sign(d, o.id); if (!p.stages) return; let w = p.stages.reduce((a, x) => a + x.work, 0) * f;
      p.stages.forEach((x) => { const u = Math.min(w, x.work); x.done = u / x.work; w -= u; }); p.deadline = 1e9;
    });
    // rozrośnięte miasto: wszystkie dzielnice i trochę zabudowy konkurencji
    for (let n = 1; n < window.FD.RING; n++) Sim.openDistrict(d, n, false);
    const R = (i) => ((i * 2654435761) >>> 0) / 4294967296;
    d.plots.forEach((p, i) => { if (p.d && !p.mega && R(i) < 0.55) { const ty = window.FD.DIST[p.d].types.filter((t) => !TYPE[t].city && (t !== 'wiezowiec' || i % 3 === 0)), t = ty[Math.floor(R(i + 7) * ty.length)]; Object.assign(p, { st: 'built', type: t, vr: i * 13 + (Sim.SHAPE_B[t] && R(i + 3) < 0.5 && (t !== 'kamienica' || i % 4 === 1 || i % 4 === 2) ? 100000 : 0), q: 75, day: 0 }); } });
    for (let k = 0; k < 80 && d.rivals.length < 3; k++) Sim.rivalStart(d);
    d.plots.forEach((p) => { if (p.mega && p.mega !== 'arena') Object.assign(p, { st: 'built', type: p.mega, vr: 1, q: 85, day: 0 }); });
    d.rivals.forEach((r, k) => { r.stages.forEach((x, i) => { x.done = i < 2 + k ? 1 : i === 2 + k ? 0.4 : 0; }); });
    d.dary = { fontanna: 0, tramwaj: 0, zalew: 0, kolo: 0, luk: 0 }; d.offers = []; Sim.dispatch(d); Sim.drain(); return d;
  }

  function play(st) {
    s = st; window.FD.useCity(s.city); playing = true; S3.reset(); UI.bind(s, A); UI.tab = null; UI.plot = null; UI.speed = 1; document.body.classList.remove('title'); ['top', 'dock', 'goal'].forEach((i) => { $(i).hidden = false; }); S3.S.title = false;
    const p = s.projects[0]; S3.ctl.gd = 120; S3.ctl.gp = 0.7; S3.ctl.gyaw = 0.5; S3.ctl.yaw = 0.5; S3.ctl.gx = p ? S3.PLOT[p.plot].x : -20; S3.ctl.gz = p ? S3.PLOT[p.plot].z : 5; saveD = s.day; UI.refresh();
  }
  // nowa gra albo scenariusz; zajęte miejsce zapisu trzeba potwierdzić
  function fresh(scen) {
    const go = () => (scen ? beginScen(scen) : begin());
    const j = read(slot);
    if (j) UI.dialog({ t: _('Nadpisać zapis?'), esc: 0, h: `<p>${_f('W miejscu {0} jest gra „{1}”. Nowa gra ją zastąpi.', slot + 1, UI.esc(j.name))}</p><p class="mut">${_('Możesz też wybrać inne miejsce zapisu.')}</p>`, o: [[_('Wróć'), null, 'go'], [_('Zastąp i graj'), go, 'red']] });
    else go();
  }
  function beginScen(id) {
    const S = Sim.SCEN.find((x) => x.id === id);
    const st = Sim.create({ seed: (Date.now() ^ (Math.random() * 1e9)) | 0, diff: 'normalny', name: $('fname').value.trim() || _('Fundament sp. z o.o.'), scen: id }); st.slot = slot; Sim.drain(); play(st); save();
    UI.dialog({ t: S.n, esc: 0, h: `<p>${UI.esc(S.d)}</p><dl><dt>${_('Cel')}</dt><dd>${S.goal}</dd><dt>${_('Czas')}</dt><dd>${Lang.days(S.days)}</dd><dt>${_('Trzy gwiazdki')}</dt><dd>${_f('do {0}', Lang.days(S.star[0]))}</dd></dl><p class="mut">${_('Postęp widać w karcie celu po lewej.')}</p>`, o: [[_('Do roboty'), null, 'go']] });
  }
  function begin() {
    const st = Sim.create({ seed: (Date.now() ^ (Math.random() * 1e9)) | 0, diff, name: $('fname').value.trim() || _('Fundament sp. z o.o.') }); st.slot = slot; Sim.drain(); play(st); save(); UI.tab = 'zlecenia'; UI.refresh();
    UI.dialog({ t: _('Pierwszy dzień'), esc: 0, h: '<p>' + _('Masz czteroosobową ekipę, trochę gotówki i trzech zainteresowanych klientów. Żółte etykiety w mieście to ich działki.') + '</p><p>' + _('Zacznij od garażu: szybko się buduje i uczy wszystkiego, co potrzebne.') + '</p>', o: [[_('Zobacz zlecenia'), null, 'go'], [_('Jak grać'), () => { UI.dialog(UI.help()); }]] });
  }

  const say = (r) => { if (typeof r === 'string') { UI.toast(r, 'warn'); Sfx.err(); return false; } return true; };
  const A = {
    save, restart() { wipe(); playing = false; toTitle(); }, title() { save(); playing = false; toTitle(); },
    scens() {
      const st = stars();
      UI.dialog({ t: _('Scenariusze'), esc: Sim.SCEN.length, h: `<p>${_f('Gotowy start, jeden cel i limit czasu. Im szybciej, tym więcej gwiazdek. Gra trafi do miejsca zapisu {0}.', slot + 1)}</p>` + Sim.SCEN.map((S) => `<div class="scn"><div class="row"><h3 class="gr">${S.n}</h3><span class="gw" aria-label="${_f('Najlepszy wynik: {0} z 3 gwiazdek', st[S.id] || 0)}">${starTxt(st[S.id] || 0)}</span></div><p>${UI.esc(S.d)}</p><p class="mut">${_f('Cel: {0}. Limit {1}.', S.goal, Lang.days(S.days))}</p></div>`).join(''), o: Sim.SCEN.map((S) => [_f('Graj: {0}', S.n), () => { fresh(S.id); }]).concat([[_('Wróć'), null, 'go']]) });
    },
    // zmiana języka: zapis trwającej gry i przeładowanie strony (teksty tłumaczą się przy starcie)
    lang(v) { if (!Lang.LANGS[v] || v === Lang.code) return; save(); Lang.set(v); location.reload(); },
    exportf() {
      if (!playing) return; save();
      const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' })), n = 'fundament-' + s.name.replace(/[^a-z0-9ąćęłńóśźż]+/gi, '-').toLowerCase() + '-' + Sim.dateOf(s.day).toISOString().slice(0, 10) + '.json';
      UI.dialog({ t: _('Zapis do pliku'), esc: 0, h: `<p>${_('Plik z całą grą. Wczytasz go na ekranie startowym przyciskiem „Wczytaj z pliku”, także na innym komputerze.')}</p><p style="margin-top:10px"><a class="b go" href="${url}" download="${n}" style="display:block;text-align:center;text-decoration:none">${_f('Pobierz {0}', n)}</a></p>`, o: [[_('Zamknij'), null]] });
    },
    walk(i) { S3.walk(true, i); document.body.classList.add('walk'); $('walkbar').hidden = false; if (UI.speed > 1) UI.speed = 1; },
    walkoff() { S3.walk(false); S3.S.pad = 0; document.body.classList.remove('walk'); $('walkbar').hidden = true; },
    climb(v) { S3.climb(+v); },
    tab(v) { UI.tab = UI.tab === v ? null : v; UI.plot = null; }, close() { UI.tab = null; UI.plot = null; }, sub(v) { UI.sub = v; },
    plot(v) { v = +v; const o = s.offers.find((x) => x.plot === v); UI.plot = v; UI.tab = o && s.plots[v].st !== 'site' ? 'zlecenia' : null; S3.focus(v); if (UI.tab) UI.plot = null; },
    look(v) { S3.focus(+v); }, speed(v) { UI.speed = +v; }, menu() { UI.dialog(UI.menu()); }, help() { UI.dialog(UI.help()); },
    tod(v, b) { S3.S.mode = v; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
    sign(v, b, sure) {
      const o = s.offers.find((x) => x.id === +v), r = o && Sim.risk(s, o.type, o.days, o.price);
      // na początku łatwo podpisać budowę, która pogrąży firmę: wtedy pytamy jeszcze raz
      if (r && r.bad && !sure && s.level <= 5 && s.projects.length < Sim.maxProjects(s)) { UI.dialog({ t: _('Na pewno podpisać?'), esc: 0, h: UI.riskTxt(r).map((x) => `<p>${x}</p>`).join('') + `<p class="mut">${_('Możesz najpierw zatrudnić ludzi albo wziąć mniejsze zlecenie.')}</p>`, o: [[_('Wróć'), null, 'go'], [_('Podpisuję mimo to'), () => { A.sign(v, null, true); }]] }); return; }
      const p = Sim.sign(s, +v); if (say(p)) { UI.tab = null; UI.plot = p.plot; S3.focus(p.plot); }
    }, reject(v) { Sim.reject(s, +v); },
    neg(v) { const [i, q] = v.split(':'); const r = Sim.negotiate(s, +i, q / 100); if (say(r)) (r ? Sfx.ok : Sfx.err)(); }, bid(v) { const o = s.offers.find((x) => x.id === +v); if (o) say(Sim.bid(s, o.id, UI.bids[o.id] || Math.round(o.base * 0.98 / 500) * 500)); },
    hire(v) { if (say(Sim.hire(s, +v))) Sfx.ok(); }, bonus() { if (say(Sim.bonus(s))) Sfx.ok(); }, over() { s.overtime = !s.overtime; }, automat() { s.auto.mat = !s.auto.mat; },
    fire(v) { const w = s.workers.find((x) => x.id === +v); if (w) UI.dialog({ t: _('Zwolnić?'), esc: 0, h: `<p>${_f('{0} dostanie odprawę {1}, a morale reszty lekko spadnie.', UI.esc(w.n), UI.zl(w.wage * 5))}</p>`, o: [[_('Zostaje w firmie'), null, 'go'], [_('Zwolnij'), () => { Sim.fire(s, w.id); }, 'red']] }); },
    buy(v) { const [k, q] = v.split(':'); if (say(Sim.order(s, k, +q))) UI.toast(_f('Zamówiono {0} {1}. Ciężarówka już jedzie.', Lang.num(+q, 3), window.FD.MAT[k].u), 'ok'); },
    buyq(k) { const i = $('q-' + k), q = parseFloat(String(i && i.value).replace(',', '.')); if (!(q > 0)) { say(_f('Wpisz, ile {0} kupić.', window.FD.MAT[k].u)); if (i) i.focus(); return; } if (say(Sim.order(s, k, q))) { UI.toast(_f('Zamówiono {0} {1}. Ciężarówka już jedzie.', Lang.num(q, 3), window.FD.MAT[k].u), 'ok'); i.value = ''; i.blur(); } },
    // sprzedaż zawsze z potwierdzeniem, żeby szybkie klikanie przy zakupach jej nie uruchomiło
    sellmat(k) { const M = window.FD.MAT[k], q = Sim.surplus(s, k); if (q < 1) return; UI.dialog({ t: _('Sprzedać nadwyżkę?'), esc: 0, h: `<p>${_f('{0}: {1} {2} ponad to, czego potrzebują Twoje budowy.', M.n, Lang.num(q, 3), M.u)}</p><p>${_f('Hurtownia odkupi za 70% dzisiejszej ceny, czyli {0}.', '<b>' + UI.zl(Sim.sellValue(s, k)) + '</b>')}</p>`, o: [[_('Zostaw w magazynie'), null, 'go'], [_('Sprzedaj'), () => { const r = Sim.sellMat(s, k); return r === true ? '' : r; }]] }); },
    need(v) { const p = s.projects.find((x) => x.id === +v); Sim.activeStages(p).forEach((i) => { const st = p.stages[i]; for (const k in st.mat) { const m = st.mat[k] * (1 - st.done) - s.stock[k] - Sim.incoming(s, k); if (m > 0.1) say(Sim.order(s, k, Math.min(m, Math.max(0, Sim.capacity(s) - Sim.stockVol(s)) / window.FD.MAT[k].vol) || m)); } }); },
    buym(v) { if (say(Sim.buyMach(s, v))) Sfx.ok(); }, sellm(v) { Sim.sellMach(s, +v); }, service(v) { if (say(Sim.service(s, +v))) Sfx.ok(); }, upg(v) { if (say(Sim.upgrade(s, v))) { Sfx.ok(); S3.focus('base'); } },
    loan(v) { say(Sim.borrow(s, +v)); }, repay(v) { say(Sim.repay(s, +v)); },
    prio(v) { const [i, q] = v.split(':'); s.projects.find((x) => x.id === +i).prio = +q; Sim.dispatch(s); }, pause(v) { const p = s.projects.find((x) => x.id === +v); p.pause = !p.pause; Sim.dispatch(s); },
    cancel(v) { const p = s.projects.find((x) => x.id === +v); UI.dialog({ t: p.own ? _('Porzucić inwestycję?') : _('Zerwać umowę?'), esc: 0, h: p.own ? '<p>' + _('Stracisz wszystko, co już tu włożono.') + '</p>' : `<p>${_f('Kara to {0} i spora strata renomy.', UI.zl(p.price * 0.1))}</p>`, o: [[_('Budujemy dalej'), null, 'go'], [p.own ? _('Porzuć') : _('Zerwij umowę'), () => { if (s.projects.includes(p)) { UI.plot = null; Sim.cancel(s, p); } }, 'red']] }); },
    sellsite(v) { const p = s.projects.find((x) => x.id === +v); if (!p) return; const c = p.cost; UI.dialog({ t: _('Sprzedać budowę?'), esc: 0, h: `<p>${_f('Konkurencja zapłaci {0} za działkę z rozpoczętym budynkiem i sama go dokończy.', '<b>' + UI.zl(Sim.siteValue(s, p)) + '</b>')}</p><p class="mut">${_f('Dotąd kosztowało Cię to {0}.', UI.zl(c.mat + c.lab + c.rent + c.other))}</p>`, o: [[_('Budujemy dalej'), null, 'go'], [_('Sprzedaj'), () => { if (s.projects.includes(p) && say(Sim.sellSite(s, p.id))) { UI.plot = null; Sfx.cash(); } }]] }); },
    renoall() { if (say(Sim.renoAll(s))) Sfx.done(); },
    darlook(k) { const c = S3.darAt(k); S3.focus(c, c.d); if (innerWidth <= 820) { UI.tab = null; UI.plot = null; } },
    dar(k) { const X = window.FD.DAR[k]; UI.dialog({ t: X.n, esc: 0, h: `<p>${X.d}</p><dl><dt>${_('Koszt')}</dt><dd>${UI.zl(X.cost)}</dd><dt>${_('Czas budowy')}</dt><dd>${Lang.days(X.days)}</dd></dl><p class="ok"><b>${X.eff}.</b></p>`, o: [[_('Jeszcze nie'), null, 'go'], [_('Funduję'), () => { if (say(Sim.giveDar(s, k))) Sfx.done(); }]] }); },
    // własna dzielnica: klikanie w kwartał zmienia jego przeznaczenie
    plan() {
      const P = window.FD.PLAN; if (!UI.plan) UI.plan = ['dzialki', 'dzialki', 'park', 'dzialki', 'dzialki', 'rynek'];
      UI.dialog({ t: _('Własna dzielnica'), esc: 0, h: `<label for="odn" class="mut">${_('Nazwa dzielnicy')}</label><input id="odn" maxlength="24" autocomplete="off" spellcheck="false" value="${UI.esc(UI.planN || _f('Osiedle {0}', s.name.split(' ')[0]).slice(0, 24))}"><p class="mut">${_('Kliknij kwartał, aby zmienić, co na nim powstanie. Co najmniej dwa zostają na działki.')}</p><div id="owng"></div>${Object.keys(P).map((k) => `<p class="leg"><i class="kw ${k}"></i><b>${P[k].n}</b> <span class="mut">${P[k].d}</span></p>`).join('')}`,
        o: [[_('Jeszcze nie'), () => { UI.planN = $('odn').value; }, 'go'], [_('Wytyczam dzielnicę'), () => { const n = UI.planN = $('odn').value, r = Sim.planDistrict(s, n, UI.plan); return r === true ? '' : r; }]] });
      A.planshow();
    },
    planshow() {
      const g = $('owng'); if (!g) return; const P = window.FD.PLAN, L = UI.plan, c = Sim.planCost(s, L);
      g.innerHTML = `<div class="owng">${[1, 0, 3, 2, 5, 4].map((i) => `<button type="button" class="${L[i]}" data-act="planc" data-v="${i}">${P[L[i]].n}</button>`).join('')}</div><div class="row"><span class="gr">${_('Koszt')}</span><b class="${s.cash < c ? 'bad' : ''}" style="font-size:20px">${UI.big(c)}</b></div>`;
    },
    planc(i) { const ks = Object.keys(window.FD.PLAN); UI.plan[+i] = ks[(ks.indexOf(UI.plan[+i]) + 1) % ks.length]; A.planshow(); },
    own(v) { const p = Sim.buildOwn(s, +v, UI.ownType); if (say(p)) { Sfx.ok(); S3.focus(+v); } }, sellown(v) { const pl = s.plots[+v]; UI.dialog({ t: _('Sprzedać budynek?'), esc: 0, h: `<p>${_f('{0} przestanie przynosić {1} czynszu dziennie. Kupujący płaci {2}.', TYPE[pl.type].n, UI.zl(Sim.ownRent(s, pl)), UI.zl(Sim.ownValue(s, pl)))}</p>`, o: [[_('Zostawiam'), null, 'go'], [_('Sprzedaj'), () => { if (say(Sim.sellOwn(s, +v))) Sfx.cash(); }]] }); },
    land(v) { if (say(Sim.buyLand(s, +v))) Sfx.ok(); }, sellland(v) { if (say(Sim.sellLand(s, +v))) Sfx.cash(); },
    zone() { const D = window.FD.DIST[s.distOpen]; if (!D) return; UI.dialog({ t: _('Uzbroić teren?'), esc: 0, h: `<p>${_f('Firma zapłaci {0} za drogi i kanalizację, a rada miasta od razu otworzy dzielnicę {1}. Grunty tam kupisz potem o 30% taniej.', UI.zl(D.cost), D.n)}</p>`, o: [[_('Jeszcze nie'), null, 'go'], [_('Płacę'), () => { const r = Sim.zone(s); if (say(r)) Sfx.done(); }]] }); },
    free() { UI.showFree = !UI.showFree; },
    foretab() { UI.tab = 'ekipa'; UI.sub = 'bryg'; UI.plot = null; },
    forehire(v) { if (say(Sim.hireFore(s, +v))) Sfx.ok(); },
    forefire(v) { const f = s.fore.find((x) => x.id === +v); if (f) UI.dialog({ t: _('Zwolnić brygadzistę?'), esc: 0, h: `<p>${_f('{0} ma poziom {1}. Odprawa to {2}.', UI.esc(f.n), f.lvl, UI.zl(f.wage * 10))}</p>`, o: [[_('Zostaje w firmie'), null, 'go'], [_('Zwolnij'), () => { Sim.fireFore(s, f.id); }, 'red']] }); },
    imp(v) { const [i, k] = v.split(':'); if (say(Sim.improve(s, +i, k))) { Sfx.ok(); S3.confetti(+i, 6); } },
    impall() { if (say(Sim.improveAll(s))) Sfx.done(); },
    // nowe miasto: wybór miasta, potem bonusu, potem potwierdzenie; obecna gra zostaje w swoim zapisie
    move() {
      const F = window.FD, ids = Object.keys(F.CITY).filter((k) => k !== s.city); s.seenMove = 1;
      if (!Sim.canMove(s)) { say(_('Nowe miasto odblokujesz po zbudowaniu wieżowca albo na poziomie 7.')); return; }
      UI.dialog({ t: _('Dokąd teraz?'), esc: ids.length, h: ids.map((k) => { const C = F.CITY[k]; return `<div class="scn"><h3>${C.n} <span class="mut">${Lang.lc(C.t[0]) + C.t.slice(1)}</span></h3><p>${C.d}</p><ul class="perks">${C.plus.map((x) => `<li>${x}</li>`).join('')}${C.minus.map((x) => `<li class="mi">${x}</li>`).join('')}</ul></div>`; }).join(''), o: ids.map((k) => [_f('Wybieram: {0}', F.CITY[k].n), () => { A.move2(k); }]).concat([[_('Zostaję tutaj'), null, 'go']]) });
    },
    move2(city) {
      const F = window.FD, ks = Object.keys(F.PERK);
      UI.dialog({ t: _('Wybierz stały bonus'), esc: ks.length, h: '<p>' + _('Doświadczenie z poprzedniego miasta zostaje z firmą na zawsze. Przy każdej kolejnej przeprowadzce dobierzesz następny bonus.') + '</p>', o: ks.map((k) => [`${F.PERK[k].n}<small>${F.PERK[k].d}${s.perks[k] ? _f(', masz już ×{0}', s.perks[k]) : ''}</small>`, () => { A.move3(city, k); }]).concat([[_('Wróć do gry'), null, 'go']]) });
    },
    move3(city, pk) {
      const F = window.FD, cur = s.slot || 0, fr = KEYS.findIndex((k, i) => i !== cur && !read(i)), to = fr < 0 ? cur : fr, old = s;
      const go = () => {
        save(); const n = Sim.moveTo(old, city, pk, (Date.now() ^ (Math.random() * 1e9)) | 0); if (!n) return; n.slot = to; Sim.drain(); play(n); save(); UI.tab = 'zlecenia'; UI.refresh(); Sfx.done();
        const C = F.CITY[city]; UI.dialog({ t: _f('Witaj: {0}', C.n), esc: 0, h: `<p>${C.d}</p><p>${_f('Firma zaczyna na poziomie {0}, bo jej nazwisko już coś znaczy. Bonus: {1}.', n.level, '<b>' + F.PERK[pk].n + '</b>')}</p>`, o: [[_('Do roboty'), null, 'go']] });
      };
      window.FD.useCity(old.city);
      UI.dialog({ t: _f('Przeprowadzka: {0}', F.CITY[city].n), esc: 0, h: fr < 0 ? `<p><b>${_('Wszystkie miejsca zapisu są zajęte.')}</b> ${_f('Nowa gra zastąpi obecną w miejscu {0}, a {1} zniknie.', cur + 1, F.CITY[old.city].n)}</p><p>${_('Najpierw zapisz obecną grę do pliku albo usuń inny zapis na ekranie startowym.')}</p>` : `<p>${_f('Nowa gra trafi do miejsca zapisu {0}. {1} zostaje w miejscu {2} i możesz tam wrócić, kiedy chcesz.', to + 1, F.CITY[old.city].n, cur + 1)}</p>`,
        o: [[_('Jeszcze nie'), null, 'go']].concat(fr < 0 ? [[_('Zapisz obecną grę do pliku'), () => { A.exportf(); }]] : [], [[fr < 0 ? _('Zastąp i jedź') : _('Jedziemy'), go, fr < 0 ? 'red' : '']]) });
    },
    // reklama nagradzana (tylko aplikacja): premia od sponsora dopiero po obejrzeniu do końca
    sponsor() {
      if (window.Ads && !Ads.rewardReady && Ads.retry && Ads.retry()) return;
      if (!window.Ads || !Ads.rewardReady) { say(_('Reklama nie jest teraz dostępna. Spróbuj za chwilę.')); return; }
      if (Sim.sponsorIn(s)) return;
      Ads.reward().then((ok) => { if (!playing) return; if (ok) { if (say(Sim.sponsor(s))) Sfx.cash(); } else UI.toast(Ads.portal ? _('Reklama nie jest teraz dostępna. Spróbuj za chwilę.') : _('Reklama przerwana, sponsor nic nie dał.'), 'warn'); events(); UI.refresh(); UI.top(); });
    },
    hirebot() { s.auto.hire = !s.auto.hire; }, mech() { s.auto.serw = !s.auto.serw; },
    reno(v) { if (say(Sim.renovate(s, +v))) Sfx.ok(); },
    photo() { if (S3.S.walk) A.walkoff(); UI.tab = null; UI.plot = null; document.body.classList.add('photo'); $('photobar').hidden = false; },
    photooff() { document.body.classList.remove('photo'); $('photobar').hidden = true; S3.S.tour = false; $('tourb').setAttribute('aria-pressed', 'false'); },
    tour(v, b) { S3.S.tour = !S3.S.tour; S3.S.tourT = 0; b.setAttribute('aria-pressed', S3.S.tour); },
    snap() { S3.S.snap = (url) => { const n = 'fundament-' + Sim.dateOf(s.day).toISOString().slice(0, 10) + '.png'; UI.dialog({ t: _('Zdjęcie gotowe'), esc: 0, h: `<img src="${url}" alt="${_('Zdjęcie miasta')}" style="width:100%;border-radius:4px"><p style="margin-top:10px"><a class="b go" href="${url}" download="${n}" style="display:block;text-align:center;text-decoration:none">${_('Pobierz zdjęcie')}</a></p><p class="mut">${_('Jeśli plik się nie pobrał, kliknij obraz prawym przyciskiem i wybierz „Zapisz obraz jako”.')}</p>`, o: [[_('Zamknij'), null]] }); Sfx.done(); }; },
    buyfirm(v) { const a = Sim.firmAssets(s, v), c = Sim.firmValue(s, v); UI.dialog({ t: _f('Przejąć {0}?', UI.esc(v)), esc: 0, h: `<p>${_f('Zapłacisz {0}.', UI.zl(c))}</p><dl><dt>${_('Budynki na wynajem')}</dt><dd>${a.b.length}</dd><dt>${_('Rozpoczęte budowy do dokończenia')}</dt><dd>${a.r.length}</dd></dl><p class="mut">${_('Firma zniknie z przetargów i przestanie zajmować działki w mieście.')}</p>`, o: [[_('Jeszcze nie'), null, 'go'], [_('Przejmij'), () => { const r = Sim.buyFirm(s, v); if (say(r)) Sfx.done(); }]] }); },
    kreo(v) { const o = s.offers.find((x) => x.id === +v); if (o && o.br) Kreator.show(s, { offer: o }); }, krep(v) { Kreator.show(s, { plot: +v }); }, kren() { Kreator.show(s, {}); }, kreed(k) { Kreator.show(s, { key: k }); },
    krex(k) { const n = TYPE[k] && TYPE[k].n; UI.dialog({ t: _('Usunąć projekt?'), esc: 0, h: `<p>${_f('{0} zniknie z biura projektowego. Budynki, które już stoją, zostaną.', n)}</p>`, o: [[_('Zostaw'), null, 'go'], [_('Usuń'), () => { Sim.dropDesign(s, k); }, 'red']] }); },
    askno(v) { const a = s.asks && s.asks.list.find((x) => x.id === +v); if (!a) return; UI.dialog({ t: _('Poprosić o inną listę?'), esc: 0, h: `<p>${_('Obecna prośba przepadnie razem z postępem, a nowa pojawi się za co najmniej 15 dni.')}</p>`, o: [[_('Zostaw'), null, 'go'], [_('Poproś o inną'), () => { say(Sim.skipAsk(s, +v)); }]] }); },
    district(v) { const c = S3.distCenter(v === 'own' ? 'own' : +v); S3.focus(c, 150 + c.w * 0.6); if (innerWidth <= 820) { UI.tab = null; UI.plot = null; } },
  };

  // ---------- zdarzenia z symulacji ----------
  let sndT = 0;
  function events() {
    let cash = 0; const trucks = {};
    Sim.drain().forEach((e) => {
      if (e.t === 'note') { UI.toast(e.m, e.k); const n = performance.now(); if ((e.k === 'bad' || e.k === 'gold') && n - sndT > 400) { sndT = n; (e.k === 'bad' ? Sfx.err : Sfx.bell)(); } }
      if (e.t === 'cash') cash += e.v;
      if (e.t === 'truck') trucks[e.plot] = 1;
      if (e.t === 'done') {
        const r = e.r; Sfx.done(); S3.confetti(r.plot, S3.views[r.plot] ? S3.views[r.plot].h : 8); if (UI.plot === r.plot) UI.plot = null;
        const portal = window.Ads && Ads.portal && s.done > 3, card = s.done <= 3 || s.built[r.type] === 1 || (portal && !UI.busy && Ads.breakDue);
        if (window.Ads && !Ads.portal && !UI.busy && !card) setTimeout(() => { if (playing && !UI.busy) Ads.breakNow(); }, 2500);
        // na portalu przerwa reklamowa tylko po zamknięciu podsumowania budowy, nigdy w trakcie gry
        if (card) { S3.focus(r.plot); const c = UI.doneCard(r); if (portal) c.o = c.o.map(([t, f, k]) => [t, () => { const z = f && f(); Ads.breakNow(); return z; }, k]); UI.dialog(c); } else { const z = UI.zl(Math.abs(r.profit)); UI.toast(r.profit >= 0 ? _f('Oddano: {0}. Zysk {1}.', TYPE[r.type].n, z) : _f('Oddano: {0}. Strata {1}.', TYPE[r.type].n, z), r.profit >= 0 ? 'gold' : 'bad'); }
      }
      if (e.t === 'site' && e.plot !== undefined && UI.plot === e.plot) UI.plot = null;
      if (e.t === 'event') { const v = Sim.eventView(s); if (v) { Sfx.bell(); if (v.plot >= 0) S3.focus(v.plot); UI.dialog({ t: v.t, h: `<p>${UI.esc(v.x)}</p>${v.where ? `<p class="mut">${_f('Dotyczy: {0}', v.where)}</p>` : ''}`, o: v.o.map((x, i) => [x, () => { const k = s.event && s.event.id; if (k === 'mecz') Life.party('stadion'); if (k === 'koncert') Life.party('arena'); return Sim.resolveEvent(s, i); }]) }); } }
      if (e.t === 'win') UI.dialog({ t: _('Najwyżej w mieście'), h: `<p>${_f('Wieżowiec stoi. {0} zaczynała od garażu, a dziś widać ją z każdej ulicy.', UI.esc(s.name))}</p><p>${_('Możesz budować dalej i zapełnić całe miasto. Możesz też założyć firmę w nowym mieście: nad morzem, w górach albo na Śląsku. Ta gra zostanie w swoim zapisie.')}</p>`, o: [[_('Buduję dalej'), null, 'go'], [_('Zobacz nowe miasta'), () => { A.move(); }]], esc: 0 });
      if (e.t === 'bet') { if (e.win) { Sfx.done(); } else Sfx.err(); }
      if (e.t === 'boss') { const B = Sim.boss(s); if (B) { Sfx.bell(); UI.dialog({ t: e.back ? _('Rywal wraca') : _('Masz rywala'), esc: 0, h: `<h3 style="font-size:24px">${B.n}</h3><p class="mut">${_f('Szefostwo firmy {0}', UI.esc(s.nem.f))}</p><p>${e.back ? _('Tym razem z zupełnie nową firmą i starymi rachunkami do wyrównania.') : B.d}</p><p>${_('Będzie podbijać ceny działek, które chcesz kupić, i proponować zakłady o to, kto szybciej skończy budowę. Wynik pojedynku znajdziesz w zakładce Firma.')}</p>`, o: [[_('Zobaczymy, kto lepszy'), null, 'go']] }); } }
      if (e.t === 'scen') {
        const S = Sim.SCEN.find((x) => x.id === s.scen.id);
        if (e.win) { const st = stars(); st[S.id] = Math.max(st[S.id] || 0, e.stars); try { localStorage.setItem(STARS, JSON.stringify(st)); } catch (x) { /* brak pamięci */ } Sfx.done(); S3.confetti(S3.views.findIndex((v) => v && v.site) >= 0 ? S3.views.findIndex((v) => v && v.site) : 0, 20); }
        UI.dialog(e.win ? { t: _('Scenariusz zaliczony'), esc: 0, h: `<h3 style="font-size:24px">${S.n}</h3><p class="gw" style="font-size:34px">${starTxt(e.stars)}</p><p>${_f('Cel osiągnięty w {0}.', Lang.days(e.used))} ${e.stars < 3 ? _f('Trzy gwiazdki dostaniesz, kończąc w {0}.', Lang.days(S.star[0])) : _('Lepiej się nie da.')}</p>`, o: [[_('Graj dalej bez limitu'), null, 'go'], [_('Inne scenariusze'), () => { A.title(); A.scens(); }]] }
          : { t: _('Czas minął'), esc: 0, h: `<p>${_f('Scenariusz „{0}” nie udał się w {1}. Firma działa dalej, więc możesz grać bez limitu.', S.n, Lang.days(S.days))}</p>`, o: [[_('Graj dalej'), null, 'go'], [_('Spróbuj jeszcze raz'), () => { slot = s.slot || 0; playing = false; beginScen(S.id); }]] });
      }
      if (e.t === 'dar') { const X = window.FD.DAR[e.k], c = S3.darAt(e.k); if (e.done) { Sfx.done(); S3.focus(c, c.d); S3.confettiAt(c, 14); UI.dialog({ t: X.n, esc: 0, h: `<p>${_('Miasto świętuje, a na tablicy widnieje nazwa Twojej firmy.')}</p><p class="ok"><b>${X.eff}.</b></p><p class="mut">${_('Renoma +5')}</p>`, o: [[_('Pięknie'), null, 'go']] }); } else S3.focus(c, c.d); }
      if (e.t === 'ask' && e.done) { Sfx.done(); S3.confetti(e.plot, 14); }
      if (e.t === 'ask' && e.first) { Sfx.bell(); const a = Sim.askAt(s, e.d); if (a) UI.dialog({ t: _('Pierwsza prośba dzielnicy'), esc: 0, h: `<p>${_f('{0}. Rada prosi o budynki: {1}.', '<b>' + window.FD.DIST[a.d].n + '</b>', a.need.map((x) => Lang.lc(window.FD.TYPE[x.k].n) + (x.n > 1 ? ' ×' + x.n : '')).join(', '))}</p><p>${_('Postaw je w tej dzielnicy, a dostaniesz premię i gwiazdkę: Twoje budynki będą tam warte więcej. Nic nie tracisz, jeśli Ci się nie spieszy.')}</p>`, o: [[_('Pokaż listę'), () => { UI.tab = 'miasto'; UI.plot = null; }, 'go'], [_('Później'), null]] }); }
      if (e.t === 'brief' && e.first) { const o = s.offers.find((x) => x.id === e.id); if (o) { Sfx.bell(); UI.dialog({ t: _('Zamówienie na wieżowiec'), esc: 1, h: `<p>${_f('{0} szuka firmy, która zaprojektuje i postawi nowy wieżowiec. Stawia kilka warunków, a reszta zależy od Ciebie.', '<b>' + UI.esc(o.client) + '</b>')}</p><p>${_('W kreatorze składasz wieżę z podstawy, pięter i dachu. Własne projekty możesz potem stawiać na dowolnej działce.')}</p>`, o: [[_('Otwórz kreator'), () => { setTimeout(() => A.kreo(o.id), 0); }, 'go'], [_('Później'), null]] }); } }
      if (e.t === 'own') { const c = S3.distCenter('own'); S3.focus(c, 150 + c.w * 0.6); Sfx.done(); UI.tab = null; UI.plot = null; UI.dialog({ t: UI.esc(s.own.n), esc: 0, h: `<p>${_f('Drogi, brama i zieleń gotowe. Masz tu {0} własnych działek.', s.plots.filter((p) => p.d === 'own' && p.land).length)}</p><p>${_('Kliknij działkę, aby zbudować na niej coś swojego albo sprzedać ją inwestorowi.')}</p>`, o: [[_('Do roboty'), null, 'go']] }); }
      if (e.t === 'ratunek') { Sfx.bell(); UI.dialog({ t: _('Inwestor ratuje firmę'), esc: 0, h: `<p>${_f('Konto spadło poniżej zera, więc znajomy inwestor dokłada {0}. To jednorazowa pomoc, drugiej nie będzie.', '<b>' + UI.zl(e.v) + '</b>')}</p><p>${_('Zanim podpiszesz kolejną umowę, spójrz na ostrzeżenia przy zleceniu: mówią, czy starczy ludzi i gotówki.')}</p>`, o: [[_('Dziękuję'), null, 'go']] }); }
      if (e.t === 'over') { wipe(); UI.dialog({ t: _('Firma zbankrutowała'), h: `<p>${_f('Dług był za duży przez zbyt wiele dni. Oddane budynki: {0}.', s.done)}</p><p>${_('Następnym razem pilnuj zapasu gotówki na płace i materiały.')}</p>`, o: [[_('Zacznij od nowa'), () => { A.restart(); }, 'go']] }); }
      if (e.t === 'level') Sfx.done();
      if (e.t === 'badge') Sfx.bell();
      if (e.t === 'district') { const D = window.FD.DIST[e.d], c = S3.distCenter(e.d); S3.focus(c, 150 + c.w * 0.6); Sfx.done(); UI.showFree = true; UI.dialog({ t: _('Miasto rośnie'), esc: 0, h: `<p>${_f('Rada miasta otworzyła nową dzielnicę: {0}.', '<b>' + D.n + '</b>')} ${UI.esc(D.d)}</p><p>${_f('To {0} nowych działek pod zlecenia i Twoje inwestycje. Konkurencja też już ostrzy łopaty.', D.blocks.length * 4)}</p>`, o: [[_('Pokaż wolne działki'), () => { UI.tab = 'miasto'; UI.plot = null; }, 'go'], [_('Dalej'), null]] }); }
      if (e.t === 'plot' && UI.plot === e.plot) UI.refresh();
      if (e.t === 'mega') { Sfx.done(); UI.dialog({ t: _('Wielkie inwestycje'), esc: 0, h: '<p>' + _('Miasto zajęło wszystkie dzielnice. Za obwodnicą wyznaczono cztery tereny: <b>stadion</b> i <b>dworzec</b> pójdą w przetargu, a <b>wieżę widokową</b> i <b>halę widowiskową</b> możesz postawić sam od poziomu 6.') + '</p><p>' + _('To budowy na wiele miesięcy i dziesiątki milionów złotych. Jeśli ich nie weźmiesz, zrobi to konkurencja.') + '</p>', o: [[_('Pokaż stadion'), () => { const p = s.plots.find((q) => q.mega === 'stadion'); if (p) { S3.focus(p.id); UI.plot = p.id; UI.tab = null; } }, 'go'], [_('Dalej'), null]] }); }
    });
    Object.keys(trucks).forEach((p) => S3.delivery(+p));
    if (cash > 0) { Sfx.cash(); const c = $('t-cash'); c.classList.remove('up'); void c.offsetWidth; c.classList.add('up'); }
  }

  // ---------- pętla ----------
  function step(dt) {
    if (Kreator.open) { Kreator.draw(dt); return; }
    const run = playing && !UI.busy && !s.over, sp = playing ? (run ? UI.speed : 0) : 1;
    if (run && UI.speed) { Sim.tick(s, dt / DAY[UI.speed]); }
    if (playing) {
      events(); uiT -= dt; if (uiT <= 0) { uiT = 0.25; UI.refresh(); } UI.top();
      if (s.day - saveD >= 3 || s.day < saveD) { saveD = s.day; save(); }
      const C = S3.S.walk ? S3.wk : S3.ctl; let b = null, bd = 1e9; s.projects.forEach((p) => { if (p.block) return; const q = S3.PLOT[p.plot], d = Math.hypot(q.x - C.x, q.z - C.z) + (S3.S.walk ? 0 : S3.ctl.d * 0.6); if (d < bd) { bd = d; b = p; } });
      if (b) { const a = Sim.activeStages(b); if (a.length) Sfx.site(b.stages[a[0]].k, Math.max(0, 1 - bd / 130), dt, sp); } Sfx.ambient(dt, window.Models.U.night.value, s.weather === 'deszcz' || s.weather === 'burza');
    }
    S3.render(s, dt, sp); if (playing) { UI.labels(); UI.mini(); }
  }
  // błąd w jednej klatce nie może zatrzymać całej gry: następna klatka i tak się wykona
  let errN = 0;
  function loop(t) {
    requestAnimationFrame(loop); const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t;
    try { step(dt); } catch (e) { errN++; console.error(e); if (errN === 1) { try { save(); UI.toast(_('Coś poszło nie tak, ale gra działa dalej. Postęp zapisany.'), 'bad'); } catch (x) { /* brak */ } } }
  }

  // ---------- wejście ----------
  document.addEventListener('click', (e) => {
    const d = e.target.closest('[data-diff]'); if (d) { diff = d.dataset.diff; document.querySelectorAll('[data-diff]').forEach((x) => x.setAttribute('aria-pressed', x === d)); return; }
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; const f = A[b.dataset.act]; if (!f) return; Sfx.click(); f(b.dataset.v, b); if (playing) { if (!s.over) Sim.quick(s); events(); UI.refresh(); UI.top(); }
  });
  document.addEventListener('input', (e) => { const t = e.target; if (t.dataset.bid) { UI.bids[t.dataset.bid] = +t.value; UI.refresh(); } });
  document.addEventListener('change', (e) => { const t = e.target; if (t.dataset.fore) { Sim.pinFore(s, +t.dataset.fore, t.value); t.blur(); UI.refresh(); } if (t.dataset.pin) { Sim.pin(s, +t.dataset.pin, t.value); t.blur(); UI.refresh(); } if (t.id === 'owntype') { UI.ownType = t.value; t.blur(); UI.refresh(); } });
  addEventListener('keydown', (e) => {
    const qi = e.target && e.target.dataset && e.target.dataset.qin; if (qi && e.key === 'Enter' && playing) { e.preventDefault(); A.buyq(qi); if (!s.over) Sim.quick(s); events(); UI.refresh(); UI.top(); return; }
    if (!playing || UI.busy || /INPUT|SELECT/.test((document.activeElement || {}).tagName || '') || e.ctrlKey || e.metaKey) return;
    if (e.code === 'Space') { e.preventDefault(); UI.speed = UI.speed ? 0 : 1; } if (e.key >= '1' && e.key <= '4') UI.speed = [1, 2, 4, 8][e.key - 1]; if (e.code === 'Escape') { if (S3.S.walk) A.walkoff(); else if (document.body.classList.contains('photo')) A.photooff(); else A.close(); UI.refresh(); } if (e.code === 'KeyM' && !S3.S.walk) { A.tab('miasto'); UI.refresh(); } if (e.code === 'KeyN') { UI.miniOn = !UI.miniOn; try { localStorage.setItem('fundament-mapa', UI.miniOn ? '1' : '0'); } catch (x) { /* brak */ } } if (e.code === 'KeyP') { if (document.body.classList.contains('photo')) A.photooff(); else A.photo(); UI.refresh(); }
  });
  const fw = $('fwd'); fw.addEventListener('pointerdown', () => { S3.S.pad = 1; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => fw.addEventListener(n, () => { S3.S.pad = 0; }));
  // przyciski wysokości kamery działają, dopóki się je trzyma
  $('camv').querySelectorAll('button').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); S3.S.lift = +b.dataset.lift; try { b.setPointerCapture(e.pointerId); } catch (x) { /* brak */ } }); ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, () => { S3.S.lift = 0; })); b.addEventListener('click', (e) => { if (!e.detail) S3.lift(12 * b.dataset.lift); }); });
  $('sform').addEventListener('submit', (e) => { e.preventDefault(); fresh(); });
  function load(i) { const j = read(i); if (!j) return; j.slot = i; play(j); Sim.quick(s); news(); if (j.event) { const v = Sim.eventView(s); if (v) UI.dialog({ t: v.t, h: `<p>${UI.esc(v.x)}</p>`, o: v.o.map((x, k) => [x, () => Sim.resolveEvent(s, k)]) }); } }
  // jednorazowo po aktualizacji: co nowego w starszym zapisie
  function news() {
    if (!s.news) return; const old = s.news === 1, three = s.news === 3; delete s.news;
    const li = (L) => '<ul>' + L.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
    if (three) { UI.dialog({ t: _('Nowości w grze'), esc: 0, h: li([_('<b>Kreator wieżowców</b> od poziomu 9: sam składasz wieżę z części, a klienci przysyłają zamówienia z warunkami.'), _('<b>Nowe budynki:</b> od domku letniskowego i browaru po filharmonię i skręcony wieżowiec. Wiele z nich pomaga całej okolicy.'), _('<b>Te same budynki w nowych kształtach:</b> domy, bloki, wille, biurowce i hotele stoją teraz w dwóch wersjach.'), _('<b>Dary dla miasta:</b> fontanna, tramwaj, zalew z mostem, koło widokowe i łuk triumfalny. Zakładka Miasto.'), _('<b>Własna dzielnica</b> na zachodnich polach, gdy miasto otworzy wszystkie swoje.'), _('<b>Prośby dzielnic:</b> rady proszą o konkretne budynki, a za gwiazdki Twoje domy w okolicy są warte więcej.'), _('<b>Tańszy grunt pod małe budynki:</b> domy, sklepy i warsztaty opłacają się także w dużym mieście.'), _('<b>Trudniej o łatwe pieniądze:</b> budowanie w kółko tego samego obniża cenę, a stare budynki trzeba remontować.')]), o: [[_('Do roboty'), null, 'go']] }); return; }
    const nowe = [_('<b>Miasto żyje.</b> Dzieci na boisku, klienci na targu, mecze, koncerty, a nawet śluby. Kliknij gotowy budynek i zobacz, co się tam dzieje.'), _('<b>Dziesięć nowych budynków:</b> od domów szeregowych i restauracji po aquapark, muzeum i centrum finansowe.'), _('<b>Siedem nowych dzielnic</b> i poziomy firmy bez górnej granicy. Każdy awans od poziomu 11 daje stały bonus.'), _('<b>Kamera</b> podnosi się do najwyższych pięter strzałkami przy prawej krawędzi albo klawiszami T i G.'), _('<b>Mechanik</b> serwisuje sprzęt, zanim dojdzie do awarii.')];
    if (!old) { UI.dialog({ t: _('Nowości w grze'), esc: 0, h: li(nowe), o: [[_('Do roboty'), null, 'go']] }); return; }
    UI.dialog({ t: _('Nowości w grze'), esc: 0, h: li([_('<b>Wyzwania:</b> co miesiąc trzy zadania z nagrodami, widoczne w karcie celu.'), _('<b>Brygadziści:</b> ludzie z charakterem w zakładce Ekipa.'), _('<b>Ulepszenia:</b> kliknij własny budynek albo ulepsz wszystkie naraz w zakładce Miasto.'), _('<b>Rywal:</b> podbija ceny działek i proponuje zakłady.'), _('<b>Nowe miasta:</b> morze, góry i Śląsk.') + ' ' + (Sim.canMove(s) ? _('Możesz jechać już teraz, z zakładki Firma.') : _('Odblokujesz je po zbudowaniu wieżowca.'))]), o: [[_('Gramy'), null, 'go']] });
  }
  $('slots').addEventListener('click', (e) => {
    const l = e.target.closest('[data-load]'); if (l) { Sfx.click(); load(+l.dataset.load); return; }
    const d = e.target.closest('[data-delslot]'); if (d) { const i = +d.dataset.delslot, j = read(i); UI.dialog({ t: _('Usunąć zapis?'), esc: 0, h: `<p>${_f('Gra „{0}” z miejsca {1} zniknie na zawsze.', UI.esc(j ? j.name : ''), i + 1)}</p>`, o: [[_('Zostaw'), null, 'go'], [_('Usuń'), () => { wipe(i); titleSlots(); }, 'red']] }); }
  });
  $('slotpick').addEventListener('click', (e) => { const b = e.target.closest('[data-slotpick]'); if (!b) return; slot = +b.dataset.slotpick; titleSlots(); });
  $('imp').addEventListener('click', () => $('plik').click());
  $('plik').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let j = null; try { j = JSON.parse(r.result); } catch (x) { /* zły plik */ }
      if (!valid(j)) { UI.dialog({ t: _('To nie jest zapis gry'), esc: 0, h: '<p>' + _('Wybierz plik pobrany z menu gry: „Zapisz do pliku”.') + '</p>', o: [[_('Dobrze'), null, 'go']] }); return; }
      const go = () => { Sim.migrate(j); j.slot = slot; play(j); save(); news(); UI.toast(_f('Wczytano grę „{0}” do miejsca {1}.', j.name, slot + 1), 'ok'); };
      if (read(slot)) UI.dialog({ t: _('Nadpisać zapis?'), esc: 0, h: `<p>${_f('Plik trafi do miejsca {0}, gdzie jest już inna gra.', slot + 1)}</p>`, o: [[_('Wróć'), null, 'go'], [_('Wczytaj'), go, 'red']] }); else go();
    };
    r.readAsText(f);
  });
  // lista zapisów i wybór miejsca na ekranie startowym
  function titleSlots() {
    // „wolne” ma w ui.js inne znaczenie (wolny pracownik), więc miejsce zapisu ma osobny klucz
    const js = KEYS.map((k, i) => read(i)), wolne = Lang.code === 'pl' ? 'wolne' : _('wolne miejsce zapisu');
    $('slots').innerHTML = js.map((j, i) => (j ? `<div class="slot"><button type="button" class="b go" data-load="${i}">${_f('Kontynuuj: {0}', UI.esc(j.name))}</button><button type="button" class="b x" data-delslot="${i}" aria-label="${_f('Usuń zapis {0}', i + 1)}">×</button><small>${_f('Miejsce {0}', i + 1)}, ${Sim.cityOf(j).n}, ${_f('poziom {0}', j.level)}, ${Sim.dateOf(j.day).toLocaleDateString(Lang.loc, { month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${UI.zl(j.cash)}${j.scen ? ', ' + _('scenariusz') : ''}</small></div>` : '')).join('');
    $('slotpick').innerHTML = js.map((j, i) => `<button type="button" data-slotpick="${i}" aria-pressed="${i === slot}">${i + 1}<small>${j ? _('zajęte') : wolne}</small></button>`).join('');
  }
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function boot(hot) {
    try { S3.init($('c')); } catch (err) { $('loading').textContent = _('Ta przeglądarka nie uruchomiła grafiki 3D (WebGL). Włącz akcelerację sprzętową albo spróbuj w innej.'); throw err; }
    // karta graficzna zgubiła obraz (sterownik, za mało pamięci): zapis i odświeżenie strony zamiast czarnego ekranu
    $('c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); const ok = playing && save(); UI.dialog({ t: _('Grafika się zawiesiła'), h: `<p>${_('Karta graficzna przestała rysować miasto.')} ${ok ? _('Gra jest zapisana, wystarczy odświeżyć stronę.') : _('Twój ostatni zapis jest bezpieczny, wystarczy odświeżyć stronę.')}</p><p class="mut">${_('Jeśli to się powtarza, wyłącz w menu efekty obrazu.')}</p>`, o: [[_('Odśwież'), () => { location.reload(); }, 'go']] }); });
    S3.S.onPick = (i) => { if (i === null) return; Sfx.click(); if (i === 'base') { UI.tab = 'firma'; UI.plot = null; S3.focus('base'); } else A.plot(i); UI.refresh(); };
    toTitle();
    if (hot && hot.game && hot.game.v === 1) play(Sim.migrate(hot.game));
    $('mini').addEventListener('click', (e) => { const r = UI.miniPick(e); if (r === null) return; Sfx.click(); if (r.plot !== undefined) A.plot(r.plot); else { S3.ctl.gx = r.x; S3.ctl.gz = r.z; } UI.refresh(); });
    requestAnimationFrame(loop);
  }
  function toTitle() {
    S3.reset(); s = demo(); UI.bind(s, A); UI.tab = UI.plot = null; S3.S.selected = null; S3.S.title = true; S3.S.mode = 'auto'; S3.S.t = 0.27; S3.S.insetB = 0; S3.ctl.gyaw = S3.ctl.yaw = 0.55; document.body.className = 'title'; ['top', 'dock', 'goal', 'panel'].forEach((i) => { $(i).hidden = true; }); S3.ctl.d = S3.ctl.gd = 150; S3.ctl.x = S3.ctl.gx = 12; S3.ctl.z = S3.ctl.gz = 0; S3.ctl.pitch = S3.ctl.gp = 0.36; if (innerWidth > 820) { S3.S.inset = -Math.min(430, innerWidth * 0.3); }
    const free = KEYS.findIndex((k, i) => !read(i)); slot = free < 0 ? 0 : free; titleSlots(); $('loading').hidden = true; $('sform').hidden = false;
  }
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => (playing && !s.over ? { game: JSON.parse(JSON.stringify(s)) } : {}));
  window.Game = { get s() { return s; }, set s(v) { play(v); }, step, play, demo, A };
  const go = (d) => setTimeout(() => boot(d), 30);
  if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(go); else go(null);
})();

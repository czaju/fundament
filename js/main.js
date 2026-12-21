// Pętla gry, akcje gracza, zapis.
(function () {
  'use strict';
  const { TYPE } = window.FD, $ = (i) => document.getElementById(i), DAY = { 0: 0, 1: 10, 2: 5, 4: 2.2, 8: 1.1 };
  // trzy miejsca na zapis; pierwsze ma stary klucz, więc dotychczasowa gra się wczytuje
  const KEYS = ['fundament-zapis-1', 'fundament-zapis-2', 'fundament-zapis-3'], STARS = 'fundament-gwiazdki';
  let s = null, playing = false, diff = 'normalny', last = 0, uiT = 0, saveD = 0, slot = 0;
  const S3 = window.Scene3D;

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
    d.plots.forEach((p, i) => { if (p.d && !p.mega && R(i) < 0.55) { const ty = window.FD.DIST[p.d].types.filter((t) => t !== 'wiezowiec' || i % 3 === 0); Object.assign(p, { st: 'built', type: ty[Math.floor(R(i + 7) * ty.length)], vr: i * 13, q: 75, day: 0 }); } });
    for (let k = 0; k < 80 && d.rivals.length < 3; k++) Sim.rivalStart(d);
    d.plots.forEach((p) => { if (p.mega && p.mega !== 'arena') Object.assign(p, { st: 'built', type: p.mega, vr: 1, q: 85, day: 0 }); });
    d.rivals.forEach((r, k) => { r.stages.forEach((x, i) => { x.done = i < 2 + k ? 1 : i === 2 + k ? 0.4 : 0; }); });
    d.offers = []; Sim.dispatch(d); Sim.drain(); return d;
  }

  function play(st) {
    s = st; window.FD.useCity(s.city); playing = true; S3.reset(); UI.bind(s, A); UI.tab = null; UI.plot = null; UI.speed = 1; document.body.classList.remove('title'); ['top', 'dock', 'goal'].forEach((i) => { $(i).hidden = false; }); S3.S.title = false;
    const p = s.projects[0]; S3.ctl.gd = 120; S3.ctl.gp = 0.7; S3.ctl.gyaw = 0.5; S3.ctl.yaw = 0.5; S3.ctl.gx = p ? S3.PLOT[p.plot].x : -20; S3.ctl.gz = p ? S3.PLOT[p.plot].z : 5; saveD = s.day; UI.refresh();
  }
  // nowa gra albo scenariusz; zajęte miejsce zapisu trzeba potwierdzić
  function fresh(scen) {
    const go = () => (scen ? beginScen(scen) : begin());
    const j = read(slot);
    if (j) UI.dialog({ t: 'Nadpisać zapis?', esc: 0, h: `<p>W miejscu ${slot + 1} jest gra „${UI.esc(j.name)}”. Nowa gra ją zastąpi.</p><p class="mut">Możesz też wybrać inne miejsce zapisu.</p>`, o: [['Wróć', null, 'go'], ['Zastąp i graj', go, 'red']] });
    else go();
  }
  function beginScen(id) {
    const S = Sim.SCEN.find((x) => x.id === id);
    const st = Sim.create({ seed: (Date.now() ^ (Math.random() * 1e9)) | 0, diff: 'normalny', name: $('fname').value.trim() || 'Fundament sp. z o.o.', scen: id }); st.slot = slot; Sim.drain(); play(st); save();
    UI.dialog({ t: S.n, esc: 0, h: `<p>${UI.esc(S.d)}</p><dl><dt>Cel</dt><dd>${S.goal}</dd><dt>Czas</dt><dd>${S.days} dni</dd><dt>Trzy gwiazdki</dt><dd>do ${S.star[0]} dni</dd></dl><p class="mut">Postęp widać w karcie celu po lewej.</p>`, o: [['Do roboty', null, 'go']] });
  }
  function begin() {
    const st = Sim.create({ seed: (Date.now() ^ (Math.random() * 1e9)) | 0, diff, name: $('fname').value.trim() || 'Fundament sp. z o.o.' }); st.slot = slot; Sim.drain(); play(st); save(); UI.tab = 'zlecenia'; UI.refresh();
    UI.dialog({ t: 'Pierwszy dzień', esc: 0, h: '<p>Masz czteroosobową ekipę, trochę gotówki i trzech zainteresowanych klientów. Żółte etykiety w mieście to ich działki.</p><p>Zacznij od garażu: szybko się buduje i uczy wszystkiego, co potrzebne.</p>', o: [['Zobacz zlecenia', null, 'go'], ['Jak grać', () => { UI.dialog(UI.help()); }]] });
  }

  const say = (r) => { if (typeof r === 'string') { UI.toast(r, 'warn'); Sfx.err(); return false; } return true; };
  const A = {
    save, restart() { wipe(); playing = false; toTitle(); }, title() { save(); playing = false; toTitle(); },
    scens() {
      const st = stars();
      UI.dialog({ t: 'Scenariusze', esc: Sim.SCEN.length, h: `<p>Gotowy start, jeden cel i limit czasu. Im szybciej, tym więcej gwiazdek. Gra trafi do miejsca zapisu ${slot + 1}.</p>` + Sim.SCEN.map((S) => `<div class="scn"><div class="row"><h3 class="gr">${S.n}</h3><span class="gw" aria-label="Najlepszy wynik: ${st[S.id] || 0} z 3 gwiazdek">${starTxt(st[S.id] || 0)}</span></div><p>${UI.esc(S.d)}</p><p class="mut">Cel: ${S.goal}. Limit ${S.days} dni.</p></div>`).join(''), o: Sim.SCEN.map((S) => ['Graj: ' + S.n, () => { fresh(S.id); }]).concat([['Wróć', null, 'go']]) });
    },
    exportf() {
      if (!playing) return; save();
      const url = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' })), n = 'fundament-' + s.name.replace(/[^a-z0-9ąćęłńóśźż]+/gi, '-').toLowerCase() + '-' + Sim.dateOf(s.day).toISOString().slice(0, 10) + '.json';
      UI.dialog({ t: 'Zapis do pliku', esc: 0, h: `<p>Plik z całą grą. Wczytasz go na ekranie startowym przyciskiem „Wczytaj z pliku”, także na innym komputerze.</p><p style="margin-top:10px"><a class="b go" href="${url}" download="${n}" style="display:block;text-align:center;text-decoration:none">Pobierz ${n}</a></p>`, o: [['Zamknij', null]] });
    },
    walk(i) { S3.walk(true, i); document.body.classList.add('walk'); $('walkbar').hidden = false; if (UI.speed > 1) UI.speed = 1; },
    walkoff() { S3.walk(false); S3.S.pad = 0; document.body.classList.remove('walk'); $('walkbar').hidden = true; },
    climb(v) { S3.climb(+v); },
    tab(v) { UI.tab = UI.tab === v ? null : v; UI.plot = null; }, close() { UI.tab = null; UI.plot = null; }, sub(v) { UI.sub = v; },
    plot(v) { v = +v; const o = s.offers.find((x) => x.plot === v); UI.plot = v; UI.tab = o && s.plots[v].st !== 'site' ? 'zlecenia' : null; S3.focus(v); if (UI.tab) UI.plot = null; },
    look(v) { S3.focus(+v); }, speed(v) { UI.speed = +v; }, menu() { UI.dialog(UI.menu()); }, help() { UI.dialog(UI.help()); },
    tod(v, b) { S3.S.mode = v; b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); },
    sign(v) { const p = Sim.sign(s, +v); if (say(p)) { UI.tab = null; UI.plot = p.plot; S3.focus(p.plot); } }, reject(v) { Sim.reject(s, +v); },
    neg(v) { const [i, q] = v.split(':'); const r = Sim.negotiate(s, +i, q / 100); if (say(r)) (r ? Sfx.ok : Sfx.err)(); }, bid(v) { const o = s.offers.find((x) => x.id === +v); if (o) say(Sim.bid(s, o.id, UI.bids[o.id] || Math.round(o.base * 0.98 / 500) * 500)); },
    hire(v) { if (say(Sim.hire(s, +v))) Sfx.ok(); }, bonus() { if (say(Sim.bonus(s))) Sfx.ok(); }, over() { s.overtime = !s.overtime; }, automat() { s.auto.mat = !s.auto.mat; },
    fire(v) { const w = s.workers.find((x) => x.id === +v); if (w) UI.dialog({ t: 'Zwolnić?', esc: 0, h: `<p>${UI.esc(w.n)} dostanie odprawę ${UI.zl(w.wage * 5)}, a morale reszty lekko spadnie.</p>`, o: [['Zostaje w firmie', null, 'go'], ['Zwolnij', () => { Sim.fire(s, w.id); }, 'red']] }); },
    buy(v) { const [k, q] = v.split(':'); if (say(Sim.order(s, k, +q))) UI.toast('Zamówiono ' + (+q).toLocaleString('pl-PL') + ' ' + window.FD.MAT[k].u + '. Ciężarówka już jedzie.', 'ok'); },
    buyq(k) { const i = $('q-' + k), q = parseFloat(String(i && i.value).replace(',', '.')); if (!(q > 0)) { say('Wpisz, ile ' + window.FD.MAT[k].u + ' kupić.'); if (i) i.focus(); return; } if (say(Sim.order(s, k, q))) { UI.toast('Zamówiono ' + q.toLocaleString('pl-PL') + ' ' + window.FD.MAT[k].u + '. Ciężarówka już jedzie.', 'ok'); i.value = ''; i.blur(); } },
    // sprzedaż zawsze z potwierdzeniem, żeby szybkie klikanie przy zakupach jej nie uruchomiło
    sellmat(k) { const M = window.FD.MAT[k], q = Sim.surplus(s, k); if (q < 1) return; UI.dialog({ t: 'Sprzedać nadwyżkę?', esc: 0, h: `<p>${M.n}: ${q.toLocaleString('pl-PL')} ${M.u} ponad to, czego potrzebują Twoje budowy.</p><p>Hurtownia odkupi za 70% dzisiejszej ceny, czyli <b>${UI.zl(Sim.sellValue(s, k))}</b>.</p>`, o: [['Zostaw w magazynie', null, 'go'], ['Sprzedaj', () => { const r = Sim.sellMat(s, k); return r === true ? '' : r; }]] }); },
    need(v) { const p = s.projects.find((x) => x.id === +v); Sim.activeStages(p).forEach((i) => { const st = p.stages[i]; for (const k in st.mat) { const m = st.mat[k] * (1 - st.done) - s.stock[k] - Sim.incoming(s, k); if (m > 0.1) say(Sim.order(s, k, Math.min(m, Math.max(0, Sim.capacity(s) - Sim.stockVol(s)) / window.FD.MAT[k].vol) || m)); } }); },
    buym(v) { if (say(Sim.buyMach(s, v))) Sfx.ok(); }, sellm(v) { Sim.sellMach(s, +v); }, service(v) { if (say(Sim.service(s, +v))) Sfx.ok(); }, upg(v) { if (say(Sim.upgrade(s, v))) { Sfx.ok(); S3.focus('base'); } },
    loan(v) { say(Sim.borrow(s, +v)); }, repay(v) { say(Sim.repay(s, +v)); },
    prio(v) { const [i, q] = v.split(':'); s.projects.find((x) => x.id === +i).prio = +q; Sim.dispatch(s); }, pause(v) { const p = s.projects.find((x) => x.id === +v); p.pause = !p.pause; Sim.dispatch(s); },
    cancel(v) { const p = s.projects.find((x) => x.id === +v); UI.dialog({ t: p.own ? 'Porzucić inwestycję?' : 'Zerwać umowę?', esc: 0, h: p.own ? '<p>Stracisz wszystko, co już tu włożono.</p>' : `<p>Kara to ${UI.zl(p.price * 0.1)} i spora strata renomy.</p>`, o: [['Budujemy dalej', null, 'go'], [p.own ? 'Porzuć' : 'Zerwij umowę', () => { if (s.projects.includes(p)) { UI.plot = null; Sim.cancel(s, p); } }, 'red']] }); },
    own(v) { const p = Sim.buildOwn(s, +v, UI.ownType); if (say(p)) { Sfx.ok(); S3.focus(+v); } }, sellown(v) { const pl = s.plots[+v]; UI.dialog({ t: 'Sprzedać budynek?', esc: 0, h: `<p>${TYPE[pl.type].n} przestanie przynosić ${UI.zl(Sim.ownRent(s, pl))} czynszu dziennie. Kupujący płaci ${UI.zl(Sim.ownValue(s, pl))}.</p>`, o: [['Zostawiam', null, 'go'], ['Sprzedaj', () => { if (say(Sim.sellOwn(s, +v))) Sfx.cash(); }]] }); },
    land(v) { if (say(Sim.buyLand(s, +v))) Sfx.ok(); }, sellland(v) { if (say(Sim.sellLand(s, +v))) Sfx.cash(); },
    zone() { const D = window.FD.DIST[s.distOpen]; if (!D) return; UI.dialog({ t: 'Uzbroić teren?', esc: 0, h: `<p>Firma zapłaci ${UI.zl(D.cost)} za drogi i kanalizację, a rada miasta od razu otworzy dzielnicę ${D.n}. Grunty tam kupisz potem o 30% taniej.</p>`, o: [['Jeszcze nie', null, 'go'], ['Płacę', () => { const r = Sim.zone(s); if (say(r)) Sfx.done(); }]] }); },
    free() { UI.showFree = !UI.showFree; },
    foretab() { UI.tab = 'ekipa'; UI.sub = 'bryg'; UI.plot = null; },
    forehire(v) { if (say(Sim.hireFore(s, +v))) Sfx.ok(); },
    forefire(v) { const f = s.fore.find((x) => x.id === +v); if (f) UI.dialog({ t: 'Zwolnić brygadzistę?', esc: 0, h: `<p>${UI.esc(f.n)} ma poziom ${f.lvl}. Odprawa to ${UI.zl(f.wage * 10)}.</p>`, o: [['Zostaje w firmie', null, 'go'], ['Zwolnij', () => { Sim.fireFore(s, f.id); }, 'red']] }); },
    imp(v) { const [i, k] = v.split(':'); if (say(Sim.improve(s, +i, k))) { Sfx.ok(); S3.confetti(+i, 6); } },
    impall() { if (say(Sim.improveAll(s))) Sfx.done(); },
    // nowe miasto: wybór miasta, potem bonusu, potem potwierdzenie; obecna gra zostaje w swoim zapisie
    move() {
      const F = window.FD, ids = Object.keys(F.CITY).filter((k) => k !== s.city); s.seenMove = 1;
      if (!Sim.canMove(s)) { say('Nowe miasto odblokujesz po zbudowaniu wieżowca albo na poziomie 7.'); return; }
      UI.dialog({ t: 'Dokąd teraz?', esc: ids.length, h: ids.map((k) => { const C = F.CITY[k]; return `<div class="scn"><h3>${C.n} <span class="mut">${C.t[0].toLowerCase() + C.t.slice(1)}</span></h3><p>${C.d}</p><ul class="perks">${C.plus.map((x) => `<li>${x}</li>`).join('')}${C.minus.map((x) => `<li class="mi">${x}</li>`).join('')}</ul></div>`; }).join(''), o: ids.map((k) => ['Wybieram: ' + F.CITY[k].n, () => { A.move2(k); }]).concat([['Zostaję tutaj', null, 'go']]) });
    },
    move2(city) {
      const F = window.FD, ks = Object.keys(F.PERK);
      UI.dialog({ t: 'Wybierz stały bonus', esc: ks.length, h: `<p>Doświadczenie z poprzedniego miasta zostaje z firmą na zawsze. Przy każdej kolejnej przeprowadzce dobierzesz następny bonus.</p>`, o: ks.map((k) => [`${F.PERK[k].n}<small>${F.PERK[k].d}${s.perks[k] ? ', masz już ×' + s.perks[k] : ''}</small>`, () => { A.move3(city, k); }]).concat([['Wróć do gry', null, 'go']]) });
    },
    move3(city, pk) {
      const F = window.FD, cur = s.slot || 0, fr = KEYS.findIndex((k, i) => i !== cur && !read(i)), to = fr < 0 ? cur : fr, old = s;
      const go = () => {
        save(); const n = Sim.moveTo(old, city, pk, (Date.now() ^ (Math.random() * 1e9)) | 0); if (!n) return; n.slot = to; Sim.drain(); play(n); save(); UI.tab = 'zlecenia'; UI.refresh(); Sfx.done();
        const C = F.CITY[city]; UI.dialog({ t: 'Witaj: ' + C.n, esc: 0, h: `<p>${C.d}</p><p>Firma zaczyna na poziomie ${n.level}, bo jej nazwisko już coś znaczy. Bonus: <b>${F.PERK[pk].n}</b>.</p>`, o: [['Do roboty', null, 'go']] });
      };
      window.FD.useCity(old.city);
      UI.dialog({ t: 'Przeprowadzka: ' + F.CITY[city].n, esc: 0, h: fr < 0 ? `<p><b>Wszystkie miejsca zapisu są zajęte.</b> Nowa gra zastąpi obecną w miejscu ${cur + 1}, a ${F.CITY[old.city].n} zniknie.</p><p>Najpierw zapisz obecną grę do pliku albo usuń inny zapis na ekranie startowym.</p>` : `<p>Nowa gra trafi do miejsca zapisu ${to + 1}. ${F.CITY[old.city].n} zostaje w miejscu ${cur + 1} i możesz tam wrócić, kiedy chcesz.</p>`,
        o: [['Jeszcze nie', null, 'go']].concat(fr < 0 ? [['Zapisz obecną grę do pliku', () => { A.exportf(); }]] : [], [[fr < 0 ? 'Zastąp i jedź' : 'Jedziemy', go, fr < 0 ? 'red' : '']]) });
    },
    hirebot() { s.auto.hire = !s.auto.hire; }, mech() { s.auto.serw = !s.auto.serw; },
    reno(v) { if (say(Sim.renovate(s, +v))) Sfx.ok(); },
    photo() { if (S3.S.walk) A.walkoff(); UI.tab = null; UI.plot = null; document.body.classList.add('photo'); $('photobar').hidden = false; },
    photooff() { document.body.classList.remove('photo'); $('photobar').hidden = true; S3.S.tour = false; $('tourb').setAttribute('aria-pressed', 'false'); },
    tour(v, b) { S3.S.tour = !S3.S.tour; S3.S.tourT = 0; b.setAttribute('aria-pressed', S3.S.tour); },
    snap() { S3.S.snap = (url) => { const n = 'fundament-' + Sim.dateOf(s.day).toISOString().slice(0, 10) + '.png'; UI.dialog({ t: 'Zdjęcie gotowe', esc: 0, h: `<img src="${url}" alt="Zdjęcie miasta" style="width:100%;border-radius:4px"><p style="margin-top:10px"><a class="b go" href="${url}" download="${n}" style="display:block;text-align:center;text-decoration:none">Pobierz zdjęcie</a></p><p class="mut">Jeśli plik się nie pobrał, kliknij obraz prawym przyciskiem i wybierz „Zapisz obraz jako”.</p>`, o: [['Zamknij', null]] }); Sfx.done(); }; },
    buyfirm(v) { const a = Sim.firmAssets(s, v), c = Sim.firmValue(s, v); UI.dialog({ t: 'Przejąć ' + UI.esc(v) + '?', esc: 0, h: `<p>Zapłacisz ${UI.zl(c)}.</p><dl><dt>Budynki na wynajem</dt><dd>${a.b.length}</dd><dt>Rozpoczęte budowy do dokończenia</dt><dd>${a.r.length}</dd></dl><p class="mut">Firma zniknie z przetargów i przestanie zajmować działki w mieście.</p>`, o: [['Jeszcze nie', null, 'go'], ['Przejmij', () => { const r = Sim.buyFirm(s, v); if (say(r)) Sfx.done(); }]] }); },
    district(v) { const c = S3.distCenter(+v); S3.focus(c, 150 + c.w * 0.6); if (innerWidth <= 820) { UI.tab = null; UI.plot = null; } },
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
        if (s.done <= 3 || s.built[r.type] === 1) { S3.focus(r.plot); UI.dialog(UI.doneCard(r)); } else UI.toast(`Oddano: ${TYPE[r.type].n}. ${r.profit >= 0 ? 'Zysk' : 'Strata'} ${UI.zl(Math.abs(r.profit))}.`, r.profit >= 0 ? 'gold' : 'bad');
      }
      if (e.t === 'site' && e.plot !== undefined && UI.plot === e.plot) UI.plot = null;
      if (e.t === 'event') { const v = Sim.eventView(s); if (v) { Sfx.bell(); if (v.plot >= 0) S3.focus(v.plot); UI.dialog({ t: v.t, h: `<p>${UI.esc(v.x)}</p>${v.where ? `<p class="mut">Dotyczy: ${v.where}</p>` : ''}`, o: v.o.map((x, i) => [x, () => { const k = s.event && s.event.id; if (k === 'mecz') Life.party('stadion'); if (k === 'koncert') Life.party('arena'); return Sim.resolveEvent(s, i); }]) }); } }
      if (e.t === 'win') UI.dialog({ t: 'Najwyżej w mieście', h: `<p>Wieżowiec stoi. ${UI.esc(s.name)} zaczynała od garażu, a dziś widać ją z każdej ulicy.</p><p>Możesz budować dalej i zapełnić całe miasto. Możesz też założyć firmę w nowym mieście: nad morzem, w górach albo na Śląsku. Ta gra zostanie w swoim zapisie.</p>`, o: [['Buduję dalej', null, 'go'], ['Zobacz nowe miasta', () => { A.move(); }]], esc: 0 });
      if (e.t === 'bet') { if (e.win) { Sfx.done(); } else Sfx.err(); }
      if (e.t === 'boss') { const B = Sim.boss(s); if (B) { Sfx.bell(); UI.dialog({ t: e.back ? 'Rywal wraca' : 'Masz rywala', esc: 0, h: `<h3 style="font-size:24px">${B.n}</h3><p class="mut">Szefostwo firmy ${UI.esc(s.nem.f)}</p><p>${e.back ? 'Tym razem z zupełnie nową firmą i starymi rachunkami do wyrównania.' : B.d}</p><p>Będzie podbijać ceny działek, które chcesz kupić, i proponować zakłady o to, kto szybciej skończy budowę. Wynik pojedynku znajdziesz w zakładce Firma.</p>`, o: [['Zobaczymy, kto lepszy', null, 'go']] }); } }
      if (e.t === 'scen') {
        const S = Sim.SCEN.find((x) => x.id === s.scen.id);
        if (e.win) { const st = stars(); st[S.id] = Math.max(st[S.id] || 0, e.stars); try { localStorage.setItem(STARS, JSON.stringify(st)); } catch (x) { /* brak pamięci */ } Sfx.done(); S3.confetti(S3.views.findIndex((v) => v && v.site) >= 0 ? S3.views.findIndex((v) => v && v.site) : 0, 20); }
        UI.dialog(e.win ? { t: 'Scenariusz zaliczony', esc: 0, h: `<h3 style="font-size:24px">${S.n}</h3><p class="gw" style="font-size:34px">${starTxt(e.stars)}</p><p>Cel osiągnięty w ${e.used} dni. ${e.stars < 3 ? 'Trzy gwiazdki dostaniesz, kończąc w ' + S.star[0] + ' dni.' : 'Lepiej się nie da.'}</p>`, o: [['Graj dalej bez limitu', null, 'go'], ['Inne scenariusze', () => { A.title(); A.scens(); }]] }
          : { t: 'Czas minął', esc: 0, h: `<p>Scenariusz „${S.n}” nie udał się w ${S.days} dni. Firma działa dalej, więc możesz grać bez limitu.</p>`, o: [['Graj dalej', null, 'go'], ['Spróbuj jeszcze raz', () => { slot = s.slot || 0; playing = false; beginScen(S.id); }]] });
      }
      if (e.t === 'over') { wipe(); UI.dialog({ t: 'Firma zbankrutowała', h: `<p>Dług był za duży przez zbyt wiele dni. Oddane budynki: ${s.done}.</p><p>Następnym razem pilnuj zapasu gotówki na płace i materiały.</p>`, o: [['Zacznij od nowa', () => { A.restart(); }, 'go']] }); }
      if (e.t === 'level') Sfx.done();
      if (e.t === 'badge') Sfx.bell();
      if (e.t === 'district') { const D = window.FD.DIST[e.d], c = S3.distCenter(e.d); S3.focus(c, 150 + c.w * 0.6); Sfx.done(); UI.showFree = true; UI.dialog({ t: 'Miasto rośnie', esc: 0, h: `<p>Rada miasta otworzyła nową dzielnicę: <b>${D.n}</b>. ${UI.esc(D.d)}</p><p>To ${D.blocks.length * 4} nowych działek pod zlecenia i Twoje inwestycje. Konkurencja też już ostrzy łopaty.</p>`, o: [['Pokaż wolne działki', () => { UI.tab = 'miasto'; UI.plot = null; }, 'go'], ['Dalej', null]] }); }
      if (e.t === 'plot' && UI.plot === e.plot) UI.refresh();
      if (e.t === 'mega') { Sfx.done(); UI.dialog({ t: 'Wielkie inwestycje', esc: 0, h: '<p>Miasto zajęło wszystkie dzielnice. Za obwodnicą wyznaczono cztery tereny: <b>stadion</b> i <b>dworzec</b> pójdą w przetargu, a <b>wieżę widokową</b> i <b>halę widowiskową</b> możesz postawić sam od poziomu 6.</p><p>To budowy na wiele miesięcy i dziesiątki milionów złotych. Jeśli ich nie weźmiesz, zrobi to konkurencja.</p>', o: [['Pokaż stadion', () => { const p = s.plots.find((q) => q.mega === 'stadion'); if (p) { S3.focus(p.id); UI.plot = p.id; UI.tab = null; } }, 'go'], ['Dalej', null]] }); }
    });
    Object.keys(trucks).forEach((p) => S3.delivery(+p));
    if (cash > 0) { Sfx.cash(); const c = $('t-cash'); c.classList.remove('up'); void c.offsetWidth; c.classList.add('up'); }
  }

  // ---------- pętla ----------
  function step(dt) {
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
    try { step(dt); } catch (e) { errN++; console.error(e); if (errN === 1) { try { save(); UI.toast('Coś poszło nie tak, ale gra działa dalej. Postęp zapisany.', 'bad'); } catch (x) { /* brak */ } } }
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
    if (!s.news) return; const old = s.news === 1; delete s.news;
    const nowe = `<li><b>Miasto żyje.</b> Dzieci na boisku, klienci na targu, mecze, koncerty, a nawet śluby. Kliknij gotowy budynek i zobacz, co się tam dzieje.</li><li><b>Dziesięć nowych budynków:</b> od domów szeregowych i restauracji po aquapark, muzeum i centrum finansowe.</li><li><b>Siedem nowych dzielnic</b> i poziomy firmy bez górnej granicy. Każdy awans od poziomu 11 daje stały bonus.</li><li><b>Kamera</b> podnosi się do najwyższych pięter strzałkami przy prawej krawędzi albo klawiszami T i G.</li><li><b>Mechanik</b> serwisuje sprzęt, zanim dojdzie do awarii.</li>`;
    if (!old) { UI.dialog({ t: 'Nowości w grze', esc: 0, h: `<ul>${nowe}</ul>`, o: [['Do roboty', null, 'go']] }); return; }
    UI.dialog({ t: 'Nowości w grze', esc: 0, h: `<ul><li><b>Wyzwania:</b> co miesiąc trzy zadania z nagrodami, widoczne w karcie celu.</li><li><b>Brygadziści:</b> ludzie z charakterem w zakładce Ekipa.</li><li><b>Ulepszenia:</b> kliknij własny budynek albo ulepsz wszystkie naraz w zakładce Miasto.</li><li><b>Rywal:</b> podbija ceny działek i proponuje zakłady.</li><li><b>Nowe miasta:</b> morze, góry i Śląsk. ${Sim.canMove(s) ? 'Możesz jechać już teraz, z zakładki Firma.' : 'Odblokujesz je po zbudowaniu wieżowca.'}</li></ul>`, o: [['Gramy', null, 'go']] });
  }
  $('slots').addEventListener('click', (e) => {
    const l = e.target.closest('[data-load]'); if (l) { Sfx.click(); load(+l.dataset.load); return; }
    const d = e.target.closest('[data-delslot]'); if (d) { const i = +d.dataset.delslot, j = read(i); UI.dialog({ t: 'Usunąć zapis?', esc: 0, h: `<p>Gra „${UI.esc(j ? j.name : '')}” z miejsca ${i + 1} zniknie na zawsze.</p>`, o: [['Zostaw', null, 'go'], ['Usuń', () => { wipe(i); titleSlots(); }, 'red']] }); }
  });
  $('slotpick').addEventListener('click', (e) => { const b = e.target.closest('[data-slotpick]'); if (!b) return; slot = +b.dataset.slotpick; titleSlots(); });
  $('imp').addEventListener('click', () => $('plik').click());
  $('plik').addEventListener('change', (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let j = null; try { j = JSON.parse(r.result); } catch (x) { /* zły plik */ }
      if (!valid(j)) { UI.dialog({ t: 'To nie jest zapis gry', esc: 0, h: '<p>Wybierz plik pobrany z menu gry: „Zapisz do pliku”.</p>', o: [['Dobrze', null, 'go']] }); return; }
      const go = () => { Sim.migrate(j); j.slot = slot; play(j); save(); news(); UI.toast('Wczytano grę „' + j.name + '” do miejsca ' + (slot + 1) + '.', 'ok'); };
      if (read(slot)) UI.dialog({ t: 'Nadpisać zapis?', esc: 0, h: `<p>Plik trafi do miejsca ${slot + 1}, gdzie jest już inna gra.</p>`, o: [['Wróć', null, 'go'], ['Wczytaj', go, 'red']] }); else go();
    };
    r.readAsText(f);
  });
  // lista zapisów i wybór miejsca na ekranie startowym
  function titleSlots() {
    const js = KEYS.map((k, i) => read(i));
    $('slots').innerHTML = js.map((j, i) => (j ? `<div class="slot"><button type="button" class="b go" data-load="${i}">Kontynuuj: ${UI.esc(j.name)}</button><button type="button" class="b x" data-delslot="${i}" aria-label="Usuń zapis ${i + 1}">×</button><small>Miejsce ${i + 1}, ${Sim.cityOf(j).n}, poziom ${j.level}, ${Sim.dateOf(j.day).toLocaleDateString('pl-PL', { month: 'short', year: 'numeric', timeZone: 'UTC' })}, ${UI.zl(j.cash)}${j.scen ? ', scenariusz' : ''}</small></div>` : '')).join('');
    $('slotpick').innerHTML = js.map((j, i) => `<button type="button" data-slotpick="${i}" aria-pressed="${i === slot}">${i + 1}<small>${j ? 'zajęte' : 'wolne'}</small></button>`).join('');
  }
  addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

  function boot(hot) {
    try { S3.init($('c')); } catch (err) { $('loading').textContent = 'Ta przeglądarka nie uruchomiła grafiki 3D (WebGL). Włącz akcelerację sprzętową albo spróbuj w innej.'; throw err; }
    // karta graficzna zgubiła obraz (sterownik, za mało pamięci): zapis i odświeżenie strony zamiast czarnego ekranu
    $('c').addEventListener('webglcontextlost', (e) => { e.preventDefault(); const ok = playing && save(); UI.dialog({ t: 'Grafika się zawiesiła', h: `<p>Karta graficzna przestała rysować miasto. ${ok ? 'Gra jest zapisana' : 'Twój ostatni zapis jest bezpieczny'}, wystarczy odświeżyć stronę.</p><p class="mut">Jeśli to się powtarza, wyłącz w menu efekty obrazu.</p>`, o: [['Odśwież', () => { location.reload(); }, 'go']] }); });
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

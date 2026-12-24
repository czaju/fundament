// Symulacja firmy: czysta logika bez DOM i 3D, więc da się ją testować w Node.
(function (root) {
  'use strict';
  const D = root.FD;
  const { MAT, TRADE, STAGE, ORDER, TYPE, MACH, UPG, LEVELS, WEATHER, DIFF, DIST, LAYOUT, POP, MEGA, RING, TRAIT, FXP, IMP, BOSS, CITY, PERK, OWN0, PLAN, DAR, ASK } = D;
  const MAXL = LEVELS.length - 1;
  const MK = Object.keys(MAT), TK = Object.keys(TRADE);

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ev = []; // kolejka zdarzeń dla UI i sceny
  const emit = (t, d) => { ev.push(Object.assign({ t }, d)); };
  const drain = () => ev.splice(0, ev.length);

  function rnd(s) {
    s.seed = (s.seed + 0x6D2B79F5) | 0;
    let t = s.seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rr = (s, a, b) => a + rnd(s) * (b - a);
  const ri = (s, a, b) => Math.floor(rr(s, a, b + 1));
  const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
  const round = (v, q) => Math.round(v / q) * q;

  // ---------- pomocnicze ----------
  const START = Date.UTC(2026, 2, 2);
  const dateOf = (day) => new Date(START + Math.floor(day) * 864e5);
  const mld = (v) => Lang.cur(Lang.num(v / 1e9, 3).replace(/\s/g, '\u00a0') + (Lang.code === 'en' ? '' : '\u00a0') + Lang.U.mld);
  const money = (v) => Math.abs(Math.round(v)) >= 1e9 ? mld(v) : Lang.cur(Lang.num(Math.round(v)).replace(/\s/g, '\u00a0'));

  const cityOf = (s) => CITY[s.city] || CITY.debowiec;
  // bonus z miasta plus ćwiartka bonusu za odpowiednie poziomy powyżej dziesiątego
  const lvb = (s, k) => { let n = 0; for (let l = 11; l <= Math.min(30, s.level); l++) if (D.lvGain(l)[0] === k) n++; return n; };
  const perk = (s, k) => ((s.perks && s.perks[k]) || 0) + (s.level > 10 ? lvb(s, k) * 0.25 : 0);
  // kwoty, które podwajają się z poziomem; od dziesiątego rosną już łagodnie
  const pw = (l) => Math.pow(2, Math.min(l, 10) - 1) * Math.pow(1.15, Math.max(0, l - 10));
  // o ile dłuższa jest budowa w tym mieście (skała, szkody górnicze)
  const cityWork = (s, k) => { const w = cityOf(s).work; return (w && w[k]) || 1; };
  const cityDays = (s, type) => { let a = 0, b = 0; TYPE[type].work.forEach((w, i) => { a += w; b += w * cityWork(s, ORDER[i]); }); return b / a; };
  const cityVal = (s, type) => { const v = cityOf(s).val || {}, c = CAT[type]; return (v[type] || v[c] || 1) * (s.dary ? darVal(s, c) : 1); };
  // gotowe dary dla miasta podnoszą wartość całych grup budynków
  const dar = (s, k) => !!(s.dary && s.dary[k] !== undefined && s.day >= s.dary[k]);
  const darVal = (s, c) => (1 + (c === 'res' && dar(s, 'fontanna') ? 0.02 : 0)) * ((c === 'res' || c === 'hot') && dar(s, 'zalew') ? 1.04 : 1) * ((c === 'hot' || c === 'shop' || c === 'fun') && dar(s, 'kolo') ? 1.06 : 1);
  const summer = (s) => { const m = dateOf(s.day).getUTCMonth(); return m >= 5 && m <= 7; }, winter = (s) => { const m = dateOf(s.day).getUTCMonth(); return m === 11 || m <= 1; };
  // liczniki do wyzwań miesięcznych i odznak
  const count = (s, k, n) => { s.cnt[k] = (s.cnt[k] || 0) + (n || 1); };

  const maxProjects = (s) => 2 + s.upg.biuro + (s.level > 10 ? lvb(s, 'plac') : 0);
  const maxWorkers = (s) => 8 + s.upg.socjal * 8;
  const capacity = (s) => 160 * Math.pow(2, s.upg.magazyn);
  const stockVol = (s) => MK.reduce((a, k) => a + s.stock[k] * MAT[k].vol, 0) + s.orders.reduce((a, o) => a + (o.direct ? 0 : o.q * MAT[o.k].vol), 0);
  const creditLimit = (s) => [0, 150000, 400000, 1000000, 2500000, 6000000, 15000000, 30000000, 50000000, 80000000, 120000000][Math.min(10, s.level)] * (s.level > 10 ? 1 + (s.level - 10) * 0.35 : 1);
  const debtFloor = (s) => -40000 * pw(s.level);

  function needMach(type, k) {
    const T = TYPE[type];
    if (k === 'rozb' || k === 'ziemne') return 'koparka';
    if (k === 'fund') return 'pompa';
    if ((k === 'konstr' || k === 'dach') && T.crane) return 'zuraw';
    if (k === 'wyk' && T.scaffold) return 'ruszt';
    return null;
  }

  function matCost(type, prices) {
    let c = 0; const m = TYPE[type].mat;
    for (const st in m) for (const k in m[st]) c += m[st][k] * (prices ? prices[k] : MAT[k].p);
    return c;
  }
  // kosztorys zależy tylko od typu budynku, a panele pytają o niego setki razy na sekundę, więc liczymy go raz
  const EST = {};
  function estimate(type) {
    if (EST[type]) return EST[type]; const T = TYPE[type];
    const w = T.work.reduce((a, b) => a + b, 0);
    const crew = T.cap * 0.62;
    let rent = 0;
    ORDER.forEach((k, i) => { const m = needMach(type, k); if (m) rent += MACH[m].rent * T.work[i] / crew; });
    const mat = matCost(type) * 1.05, lab = w * 430 * 1.45;
    return EST[type] = Object.freeze({ mat, lab, rent, total: mat + lab + rent, work: w, days: w / (T.cap * 0.42) + 5 });
  }
  const basePrice = (type) => {
    const T = TYPE[type];
    return estimate(type).total * [0, 1.42, 1.38, 1.35, 1.33, 1.31, 1.34, 1.33, 1.32, 1.31, 1.3][Math.min(10, T.lvl)] * (T.vf || 1);
  };

  const stagesOf = (p) => p.stages;
  function activeStages(p) {
    const out = [];
    for (let i = 0; i < p.stages.length; i++) {
      const st = p.stages[i];
      if (st.done >= 1) continue;
      if (i === 0) { out.push(i); continue; }
      const prev = p.stages[i - 1], ov = STAGE[st.k].overlap;
      if (prev.done >= 1 || (ov && prev.done >= ov && out.length)) out.push(i);
      else break;
    }
    return out;
  }
  const projProgress = (p) => {
    let w = 0, d = 0;
    p.stages.forEach((st) => { w += st.work; d += st.work * st.done; });
    return d / w;
  };
  const remainWork = (p) => p.stages.reduce((a, st) => a + st.work * (1 - st.done), 0);
  const skillF = (w) => 0.68 + 0.14 * w.skill;
  const moraleF = (w) => clamp(0.6 + w.morale / 160, 0.6, 1.15);
  const runs = (s, p) => !p.pause && !(p.halt > s.day);

  // ---------- nowa gra ----------
  function create(o) {
    o = o || {};
    const diff = DIFF[o.diff] ? o.diff : 'normalny';
    const s = {
      v: 1, seed: (o.seed || 12345) | 0, diff, name: o.name || 'Fundament sp. z o.o.',
      day: 0, cash: DIFF[diff].cash, rep: 30, xp: 0, level: 1, nid: 1,
      loan: 0, redDays: 0, over: false, won: false,
      workers: [], cands: [], candDay: 0, stock: {}, price: {}, avg: {}, ph: {}, orders: [],
      mach: [], upg: { biuro: 0, socjal: 0, magazyn: 0, warsztat: 0, bhp: 0, szkol: 0 },
      plots: [], offers: [], projects: [], log: [], hist: [], done: 0, built: {},
      auto: { mat: true, crew: true, hire: false, serw: false }, overtime: false, fans: [], badges: {}, chron: [],
      weather: 'slonce', wdays: 3, market: 1, month: { inc: 0, exp: 0 }, months: [],
      goal: 0, gdone: [], event: null, nextEv: 11, injured: 0, totals: { inc: 0, mat: 0, lab: 0, rent: 0, other: 0 },
      v2: 1, v3: 1, dist: [{ open: 0, paid: false }], distOpen: 1, distDay: 0, rivals: [], bought: [],
      city: CITY[o.city] ? o.city : 'debowiec', perks: o.perks || {}, legacy: o.legacy || [],
      cnt: {}, chal: null, fore: [], fcand: [], fday: 0, nem: null,
    };
    D.useCity(s.city);
    MK.forEach((k) => { s.stock[k] = 0; s.price[k] = MAT[k].p * rr(s, 0.95, 1.05) * (1 - 0.08 * perk(s, 'mat')); s.ph[k] = [s.price[k]]; });
    LAYOUT.forEach((L, i) => { if (L.d === 0) s.plots.push({ id: i, st: 'free', loc: round(rr(s, 0.8, 1.35), 0.05), pid: 0, d: 0 }); });
    [3, 9, 14].forEach((i) => { s.plots[i].st = 'ruin'; s.plots[i].vr = ri(s, 1, 9999); });
    ['ziemia', 'mur', 'ciesla', 'wyk'].forEach((t) => s.workers.push(makeWorker(s, t, 2)));
    s.candDay = -1;
    if (s.legacy.length) {
      // kolejne miasto: znana firma nie zaczyna od zera i nie powtarza samouczka
      s.level = Math.min(4, 1 + s.legacy.length); s.xp = LEVELS[s.level];
      s.gdone = ['umowa', 'piec', 'oddaj', 'dwie', 'lvl2']; s.goal = 5;
      s.cash += 150000 + 1e6 * perk(s, 'kapital'); s.rep = Math.min(80, 35 + 15 * perk(s, 'renoma'));
      s.workers.push(makeWorker(s, 'inst', 2.5)); s.workers.forEach((w) => { w.skill = Math.min(4.6, w.skill + 0.9 * perk(s, 'ludzie')); });
    }
    refreshCands(s);
    (s.level > 1 ? ['dom', 'willa', 'garaz'] : ['garaz', 'dom', 'garaz']).forEach((t) => addOffer(s, t));
    s.hist.push({ d: 0, c: s.cash });
    note(s, _('Firma zarejestrowana. Powodzenia, szefie!'), 'ok');
    chron(s, _f('Założenie firmy {0}, {1}.', s.name.replace(/\.$/, ''), cityOf(s).n));
    if (o.scen) startScen(s, o.scen);
    return s;
  }

  function makeWorker(s, trade, skill) {
    const f = rnd(s) < 0.25;
    let last = pick(s, D.LAST);
    const sk = clamp(skill || (1 + rnd(s) * 1.6 + s.level * 0.28 * rnd(s) + (rnd(s) < 0.1 ? 1.2 : 0)), 1, 5);
    return {
      id: s.nid++, n: pick(s, f ? D.FIRST_F : D.FIRST_M) + ' ' + last, trade, skill: Math.round(sk * 10) / 10,
      wage: round(TRADE[trade].wage * (0.7 + sk * 0.15) * rr(s, 0.94, 1.08), 5),
      morale: ri(s, 62, 82), site: 0, pin: false, sick: 0, since: s.day,
    };
  }
  function refreshCands(s) {
    s.cands = [];
    const n = 5 + Math.min(4, s.level);
    for (let i = 0; i < n; i++) s.cands.push(makeWorker(s, i < TK.length ? TK[i] : pick(s, TK)));
    s.candDay = s.day + 5;
  }

  function note(s, msg, kind, extra) {
    s.log.unshift({ d: Math.floor(s.day), m: msg, k: kind || '' });
    if (s.log.length > 80) s.log.pop();
    emit('note', Object.assign({ m: msg, k: kind || '' }, extra));
  }
  function pay(s, v, cat) { // v > 0: wydatek
    s.cash -= v; s.month.exp += v; s.totals[cat] = (s.totals[cat] || 0) + v;
  }
  function earn(s, v) { s.cash += v; s.month.inc += v; s.totals.inc += v; emit('cash', { v }); }
  function addRep(s, v) { s.rep = clamp(s.rep + v, dar(s, 'luk') ? 60 : 0, 100); }
  function addXp(s, v) {
    s.xp += v;
    while (s.level < MAXL && s.xp >= LEVELS[s.level + 1]) {
      s.level++;
      const G = D.lvGain(s.level); note(s, G ? _f('Awans na poziom {0}! Nowa ranga firmy: {1}. Na stałe: {2}.', s.level, D.LVNAME[s.level], G[1]) : _f('Awans na poziom {0}! Nowa ranga firmy: {1}.', s.level, D.LVNAME[s.level]), 'gold', { big: true });
      chron(s, _f('Awans na poziom {0}: {1}.', s.level, D.LVNAME[s.level]));
      emit('level', { l: s.level });
      const t = Object.keys(TYPE).find((k) => TYPE[k].lvl === s.level && allowed(s, k));
      if (t || s.level <= 10) addOffer(s, t);
    }
  }

  // numer wyglądu budynku; od 100000 w górę gra rysuje drugą bryłę tego samego typu (stare zapisy mają tylko mniejsze numery)
  const SHAPE_B = { dom: 0.5, kamienica: 0.75, blok: 0.5, willa: 0.5, pawilon: 0.5, biurowiec: 0.5, hotel: 0.5 };
  function look(s, type, plot) {
    const v = ri(s, 1, 99999), c = SHAPE_B[type]; if (!c) return v;
    // narożna kamienica stoi tylko tam, gdzie jej róg wypada przy skrzyżowaniu
    const q = rnd(s) < c && (type !== 'kamienica' || plot % 4 === 1 || plot % 4 === 2);
    return q ? 100000 + v : v;
  }

  // ---------- zlecenia ----------
  const RB = [0.94, 1.18], RR = [28, 68]; // ceny i renoma konkurentów w przetargach
  const usedPlots = (s) => new Set(s.offers.map((o) => o.plot));
  const distName = (p, s) => (p.mega ? _('za obwodnicą') : p.d === 'own' ? (s && s.own ? s.own.n : DIST.own.n) : DIST[p.d || 0].n);
  const isFree = (p) => (p.st === 'free' || p.st === 'ruin') && !p.land && !p.mega;
  function choosePlot(s, type) {
    const used = usedPlots(s);
    const all = s.plots.filter((p) => isFree(p) && !used.has(p.id)), K = askKeep(s), kp = all.filter((p) => !K[p.d] || askFor(s, p.d, type)), av = kp.length ? kp : all;
    if (av.length > 1 || (av.length && rnd(s) < 0.6)) {
      // inwestor woli dzielnicę, która pasuje do budynku
      const w = av.map((p) => { const t = DIST[p.d || 0].types; return (!t ? 1.4 : t.includes(type) ? 3 : 0.5) * (s.rules && s.rules.focus === p.d ? 6 : 1); });
      let r = rnd(s) * w.reduce((a, b) => a + b, 0), i = 0;
      while ((r -= w[i]) > 0 && i < av.length - 1) i++;
      return av[i];
    }
    // miasto pełne: inwestor kupuje starszy budynek (nie Twój) i chce go wyburzyć
    const old = s.plots.filter((p) => p.st === 'built' && !p.own && !p.mega && !used.has(p.id)).sort((a, b) => (TYPE[a.type].lvl - TYPE[b.type].lvl) || a.day - b.day);
    return old[0] || av[0] || null;
  }
  function addOffer(s, type, force) {
    // od poziomu 9 co jakiś czas przychodzi zamówienie na wieżę według warunków klienta
    let br = null;
    if (!type && !force && s.level >= WIE.lvl && allowed(s, 'drapacz') && !(s.scen && !s.scen.end) && !s.offers.some((o) => o.br) && (!s.cnt.zamow || rnd(s) < 0.14)) { br = newBrief(s); type = br.key; }
    if (!type) {
      const av = Object.keys(TYPE).filter((k) => TYPE[k].lvl <= s.level && !TYPE[k].mega && allowed(s, k));
      // nowsze typy częściej, ale przetargi rzadziej, a powtórki tego, co już było, dużo rzadziej
      const w = av.map((k) => {
        const g = s.level - TYPE[k].lvl, rep = s.offers.filter((o) => o.type === k).length + (s.recent || []).filter((t) => t === k).length;
        return (g === 0 ? 4 : g === 1 ? 3 : g === 2 ? 1.6 : s.level >= 8 && TYPE[k].lvl < 4 ? 0.25 : 0.6) * (TYPE[k].tender ? 0.45 : 1) * ((cityOf(s).want || {})[k] || 1) / (1 + 1.6 * rep);
      });
      let r = rnd(s) * w.reduce((a, b) => a + b, 0), i = 0;
      while ((r -= w[i]) > 0 && i < av.length - 1) i++;
      type = av[i];
    }
    const pl = force || choosePlot(s, type);
    if (!pl) return null;
    const T = TYPE[type], e = estimate(type), demo = pl.st !== 'free';
    const base = (basePrice(type) + (demo ? 14000 + e.work * 60 : 0)) * DIFF[s.diff].margin;
    const hf = hood(s, pl, type).f, cd = cityDays(s, type);
    const o = {
      id: s.nid++, type, vr: look(s, type, pl.id), plot: pl.id, demo, hood: Math.round((hf - 1) * 100),
      client: T.tender ? pick(s, D.CLIENT_G) : T.lvl <= 2 && CAT[type] !== 'shop' ? pick(s, D.CLIENT_P) : pick(s, D.CLIENT_B),
      price: round(base * rr(s, 0.95, 1.1) * (0.96 + s.rep / 1000) * (1 + (hf - 1) * 0.5) * (1 + (cd - 1) * 0.5) * (1 + 0.05 * perk(s, 'renoma')) * (SCHOOL.includes(type) && inDist(s, pl, 'planetarium') ? 1.15 : 1), 500),
      days: Math.round((e.days + (demo ? 4 : 0)) * rr(s, 1.0, 1.35) * (T.mega ? 1.7 : 1) * cd),
      exp: s.day + ri(s, 9, 16), neg: 0, tender: !!T.tender, bid: 0, at: s.day,
    };
    if (!o.tender && !force && !br && s.level >= 2 && rnd(s) < 0.12) {
      // pilne: lepiej płatne, krótszy termin i trzeba decydować szybko
      o.rush = true; o.price = round(o.price * 1.3, 500); o.days = Math.max(8, Math.round(o.days * 0.78)); o.exp = s.day + ri(s, 2, 4);
    } else if (!o.tender && s.fans && s.fans.length && rnd(s) < 0.25) {
      // stały klient wraca i płaci trochę więcej, bo ufa firmie
      o.fan = true; o.client = pick(s, s.fans); o.price = round(o.price * 1.08, 500);
    }
    if (o.tender) {
      o.base = o.price;
      o.riv = [0, 1, 2].map(() => ({ n: rivalName(s), b: round(o.base * rr(s, RB[0], RB[1]), 500), r: ri(s, RR[0], RR[1]) }));
      o.exp = s.day + (T.mega ? ri(s, 14, 20) : ri(s, 7, 11));
    }
    if (br) { o.br = { ref: type, need: br.need }; o.exp = s.day + ri(s, 14, 22); o.days = Math.round(o.days * 1.1); count(s, 'zamow'); }
    s.offers.push(o);
    if (!force && !br) s.recent = (s.recent || []).concat(type).slice(-8);
    if (o.fan) note(s, _f('{0} wraca z nowym zleceniem: {1}.', Lang.re(o.client), T.n), 'ok');
    if (br) { note(s, _f('Zamówienie na projekt wieżowca: {0}. Zobacz warunki klienta.', o.client), 'gold'); emit('brief', { id: o.id, first: s.cnt.zamow === 1 }); }
    if (o.rush) note(s, _f('Pilne zlecenie: {0} za {1}. Klient czeka tylko {2}.', T.n, money(o.price), Lang.days(Math.ceil(o.exp - s.day))), 'warn');
    emit('offer', { id: o.id });
    return o;
  }

  // ---------- kreator wieżowców: projekty gracza i zamówienia z warunkami ----------
  const WIE = D.WIE, isTow = (t) => typeof t === 'string' && t.startsWith('t_');
  // wieża staje się typem budynku dopiero po wpisaniu do TYPE i CAT; po wczytaniu gry robi to migrate
  function reg(key) { const T = isTow(key) ? D.tower(key) : null; if (T && !CAT[key]) Object.defineProperty(CAT, key, { value: T.cat, enumerable: false }); return T; }
  // co jest nie tak z projektem; pusty napis, gdy można budować
  function designErr(s, w) {
    const N = w.seg.reduce((a, x) => a + x[1], 0), mx = WIE.max(s.level);
    if (!WIE.name(w.name)) return _('Nazwij swoją wieżę.');
    if (w.seg.some((x) => x[1] < WIE.seg[0] || x[1] > WIE.seg[1])) return _f('Każda część wieży ma od {0} do {1} pięter.', WIE.seg[0], WIE.seg[1]);
    if (N < WIE.min) return _f('Wieżowiec ma co najmniej {0} pięter.', WIE.min);
    if (N > mx) return _f('Na poziomie {0} zbudujesz najwyżej {1} pięter.', s.level, mx);
    return '';
  }
  const PROJ = 12; // tyle projektów pamięta biuro, najstarsze wypadają
  function saveDesign(s, w) {
    const no = designErr(s, w); if (no) return { err: no };
    const key = WIE.key(w); if (!reg(key)) return { err: _('Nazwij swoją wieżę.') };
    s.proj = [key].concat((s.proj || []).filter((k) => k !== key && WIE.parse(k).name !== WIE.name(w.name))).slice(0, PROJ);
    return { key };
  }
  function dropDesign(s, key) { s.proj = (s.proj || []).filter((k) => k !== key); }
  // warunki zamówienia: [rodzaj, wartość, ile]; zwraca listę z zaznaczeniem, co projekt spełnia
  function briefList(o, key) {
    const T = reg(key), w = T && T.wie; if (!o.br || !w) return [];
    return o.br.need.map(([k, v, n]) => {
      if (k === 'n') return { t: _f('Co najmniej {0} pięter', v), ok: T.N >= v };
      if (k === 'm2') return { t: _f('Powierzchnia co najmniej {0} m²', Lang.num(v)), ok: T.area >= v };
      if (k === 'top') return { t: _f('Dach: {0}', Lang.lc(WIE.top[v].n)), ok: w.top === v };
      if (k === 'pod') return { t: _f('Podstawa: {0}', Lang.lc(WIE.pod[v].n)), ok: w.pod === v };
      if (k === 'ksz') return { t: _f('Bryła: {0}', Lang.lc(WIE.ksz[v].n)), ok: w.ksz === v };
      if (k === 'st') return { t: _f('{0}: co najmniej {1} pięter', WIE.st[v].n, n), ok: w.seg.reduce((a, x) => a + (x[0] === v ? x[1] : 0), 0) >= n };
      return { t: _f('Ocena projektu co najmniej {0}', v), ok: T.oc >= v };
    });
  }
  const briefOk = (o, key) => { const L = briefList(o, key); return !!L.length && L.every((x) => x.ok); };
  // klient dopłaca, gdy projekt jest lepszy od jego własnego szkicu
  const briefBon = (o, key) => (o.br ? clamp((reg(key).oc - reg(o.br.ref).oc) * 0.002, 0, 0.08) : 0);
  const briefPrice = (o, key) => round(o.price / (1 + briefBon(o, o.type)) * (1 + briefBon(o, key)), 500);
  function useDesign(s, id, key) {
    const o = s.offers.find((x) => x.id === id); if (!o || !o.br) return _('Ta oferta jest już nieaktualna.');
    if (!reg(key) || !briefOk(o, key)) return _('Projekt nie spełnia jeszcze wszystkich warunków klienta.');
    o.price = briefPrice(o, key); o.type = key; return true;
  }
  // losowy szkic klienta i warunki, które ten szkic na pewno spełnia
  function newBrief(s) {
    const mx = WIE.max(s.level), N = ri(s, 26, mx), a = ri(s, 7, 11), b = ri(s, 6, 9), res = rnd(s) < 0.45, S = () => (rnd(s) < 0.25 ? ri(s, 1, 6) : pick(s, res ? [3, 3, 5] : [1, 2, 4, 6])), s1 = S(), s2 = rnd(s) < 0.6 ? s1 : S();
    const c = clamp(N - a - b, 4, 24), d = Math.min(24, N - b - c), w = { pod: pick(s, ['k', 'p', 'g', 'm']), ksz: String(ri(s, 1, 4)), seg: [[s1, d], [s2, N - c - d], [S(), c]], top: String(ri(s, 1, 6)), a: pick(s, Object.keys(WIE.A)), b: pick(s, Object.keys(WIE.B)), name: pick(s, WIE.names) };
    const key = WIE.key(w), T = reg(key), need = [['n', T.N - ri(s, 0, 2)], ['m2', Math.floor(T.area * 0.97 / 100) * 100]];
    const st = w.seg.reduce((m, [k, n]) => { m[k] = (m[k] || 0) + n; return m; }, {}), top = Object.keys(st).sort((x, y) => st[y] - st[x])[0];
    let L = [['top', w.top], ['pod', w.pod], ['ksz', w.ksz], ['st', +top, Math.max(4, Math.floor(st[top] * 0.8))], ['oc', Math.floor(T.oc / 5) * 5]];
    for (let i = s.level >= 12 ? 3 : 2; i > 0; i--) { const x = pick(s, L); L = L.filter((y) => y !== x); need.push(x); }
    return { key, need };
  }

  // ---------- sąsiedztwo: kto stoi obok, ten podnosi albo obniża wartość ----------
  const CAT = { panorama: 'res', finanse: 'off', szeregowiec: 'res', restauracja: 'shop', salon: 'shop', komisariat: 'pub', kosciol: 'pub', kino: 'fun', basen: 'fun', muzeum: 'fun', dom: 'res', willa: 'res', kamienica: 'res', blok: 'res', apartamentowiec: 'res', rezydencja: 'res', garaz: 'ind', hala: 'ind', stacja: 'ind', pawilon: 'shop', market: 'shop', galeria: 'shop', szkola: 'pub', przedszkole: 'pub', szpital: 'pub', remiza: 'pub', biurowiec: 'off', kampus: 'off', wiezowiec: 'off', drapacz: 'off', hotel: 'hot', parking: 'park', stadion: 'fun', arena: 'fun', wieza: 'fun', dworzec: 'trans' };
  for (const k in TYPE) if (TYPE[k].cat) CAT[k] = TYPE[k].cat;
  const CATN = { res: _('domy i bloki'), shop: _('sklepy i restauracje'), pub: _('szkoły, szpital, służby, kościół'), ind: _('hale i stacje'), off: _('biurowce'), hot: _('hotele'), park: _('parkingi'), fun: _('kino, basen, muzeum, stadion'), trans: _('dworzec') };
  // [premia za sąsiada, najwięcej liczonych sąsiadów]
  const SYN = {
    res: { shop: [0.07, 2], pub: [0.08, 2], park: [0.03, 1], fun: [0.05, 1], ind: [-0.08, 3] },
    shop: { res: [0.05, 4], off: [0.04, 3], park: [0.06, 1], trans: [0.08, 1] },
    off: { off: [0.05, 3], park: [0.07, 1], shop: [0.04, 2], trans: [0.1, 1] },
    hot: { fun: [0.12, 2], shop: [0.05, 2], off: [0.05, 2], trans: [0.1, 1] },
    pub: { res: [0.03, 4] },
    ind: { ind: [0.05, 3], trans: [0.08, 1], park: [0.03, 1] },
    park: { off: [0.06, 3], shop: [0.05, 3] },
    fun: { hot: [0.05, 2], park: [0.05, 1] },
    trans: { shop: [0.04, 2] },
  };
  const dist = (a, b) => { const A = LAYOUT[a], B = LAYOUT[b]; return A && B ? Math.hypot(A.x - B.x, A.z - B.z) : 1e9; };
  // sąsiedzi w zasięgu 170 m, rosnąco po numerze działki; układ działek jest stały, więc wystarczy policzyć to raz
  const NEAR = [];
  const nearOf = (i) => NEAR[i] || (NEAR[i] = LAYOUT.map((q, j) => [j, dist(i, j)]).filter((q) => q[0] !== i && q[1] <= 170));
  // budynki z dodatkowym wpływem na sąsiadów: v premia, r zasięg w metrach, to: typy albo cat: grupa
  const NB = {
    browar: { v: 0.08, r: 170, to: ['restauracja', 'hotel', 'pensjonat'] },
    palmiarnia: { v: 0.08, r: 170, cat: 'res' },
    cieplownia: { v: -0.1, r: 80, cat: 'res' },
  };
  const SCHOOL = ['szkola', 'przedszkole'];
  const inDist = (s, pl, t) => s.plots.some((q) => q.type === t && q.st === 'built' && q.d === pl.d);
  // woda i zieleń, przy których domek letniskowy jest wart więcej: park, staw, zalew
  const GREEN = [[105, -70], [-105, 70]], LAKE = [85, 440];
  const byGreen = (s, pl) => { const L = LAYOUT[pl.id]; return !!L && (GREEN.some((g) => Math.hypot(g[0] - L.x, g[1] - L.z) < 100) || (dar(s, 'zalew') && Math.hypot(LAKE[0] - L.x, LAKE[1] - L.z) < 170) || nearOf(pl.id).some(([j, d]) => d <= 80 && s.plots[j] && s.plots[j].zone === 'park')); };
  function hood(s, pl, type) {
    const me = CAT[type], T = me && SYN[me]; if (!T || pl.id === undefined) return { f: 1, list: [] };
    const cnt = {}, ex = {}, zn = {};
    for (const [j, d] of nearOf(pl.id)) {
      const q = s.plots[j]; if (!q) continue;
      if (q.zone) { if (d <= 80) zn[q.zone] = 1; continue; }
      if (q.st !== 'built' || !q.type) continue;
      const X = NB[q.type]; if (X && d <= X.r && (X.to ? X.to.includes(type) : X.cat === me)) ex[q.type] = X.v;
      const c = CAT[q.type]; if (!c || !T[c]) continue; if (d <= (q.mega || pl.mega ? 170 : 80)) cnt[c] = (cnt[c] || 0) + 1;
    }
    let f = 1; const list = [];
    for (const k in ex) { f += ex[k]; list.push({ c: k, n: Lang.lc(TYPE[k].n), k: 1, v: ex[k] }); }
    for (const k in zn) { const v = PLAN[k].val && PLAN[k].val[me]; if (v) { f += v; list.push({ c: k, n: Lang.lc(PLAN[k].n), k: 1, v }); } }
    if (type === 'domek_a' && byGreen(s, pl)) { f += 0.2; list.push({ c: 'woda', n: _('park lub woda'), k: 1, v: 0.2 }); }
    for (const c in cnt) { const [per, max] = T[c], v = per * Math.min(cnt[c], max); f += v; list.push({ c, n: CATN[c], k: cnt[c], v }); }
    list.sort((a, b) => b.v - a.v);
    return { f: clamp(f, 0.75, 1.5), list };
  }
  // ułatwienia na budowie: stałe (od startu) i bieżące (liczone codziennie)
  function sitePerks(s, p) {
    const near = (r, t) => s.plots.some((q) => q.id !== p.plot && q.st === 'built' && q.type === t && dist(p.plot, q.id) <= r);
    const mates = s.projects.filter((x) => x !== p && dist(p.plot, x.plot) <= 80).length;
    p.pk = { speed: Math.min(2, mates) * 0.1, rent: near(170, 'stacja') ? 0.85 : 1 };
    return p.pk;
  }
  function perkList(s, p) {
    const k = p.pk || sitePerks(s, p), out = [];
    for (const x in cityOf(s).work || {}) out.push([s.city === 'gorzyca' ? _('Skała') : _('Szkody górnicze'), _f('{0}, o {1}% więcej pracy', Lang.lc(STAGE[x].n), Math.round((cityWork(s, x) - 1) * 100))]);
    if (p.prep) out.push([_('Uzbrojony teren'), _('wykop i fundamenty o 20% krótsze, bo sąsiedzi mają już przyłącza')]);
    if (p.matF) out.push([p.matF > 0.945 ? _('Hala magazynowa w pobliżu') : p.matF > 0.93 ? _('Elektrociepłownia w dzielnicy') : _('Hala i elektrociepłownia'), _f('materiałów zużywa się o {0}% mniej', Math.round((1 - p.matF) * 100))]);
    if (k.speed) out.push([_('Wspólne zaplecze'), _f('tempo +{0}%, bo obok jest Twoja druga budowa', Math.round(k.speed * 100))]);
    if (k.rent < 1) out.push([_('Stacja paliw w pobliżu'), _('wynajem sprzętu 15% taniej')]);
    return out;
  }
  // hala w pobliżu i ciepłownia w dzielnicy zmniejszają zużycie materiałów
  const matSave = (s, pl) => {
    const h = s.plots.some((q) => q.st === 'built' && q.type === 'hala' && q.id !== pl.id && dist(pl.id, q.id) <= 170), c = inDist(s, pl, 'cieplownia');
    return h || c ? (h ? 0.95 : 1) * (c ? 0.94 : 1) : 0;
  };
  // podgląd ułatwień przed rozpoczęciem budowy na działce
  function previewPerks(s, plotId, type) {
    const pl = s.plots[plotId], b0 = Math.floor(plotId / 4) * 4;
    const built = [0, 1, 2, 3].filter((k) => { const q = s.plots[b0 + k]; return q && q.id !== plotId && q.st === 'built'; }).length;
    const tmp = { plot: plotId, prep: built >= 2 && !(TYPE[type] || {}).mega, matF: matSave(s, s.plots[plotId]) };
    return perkList(s, tmp);
  }
  function startProject(s, o) {
    const T = TYPE[o.type], pl = s.plots[o.plot];
    const b0 = Math.floor(pl.id / 4) * 4, built = [0, 1, 2, 3].filter((k) => { const q = s.plots[b0 + k]; return q && q.id !== pl.id && q.st === 'built'; }).length;
    const prep = built >= 2 && !T.mega, matF = matSave(s, pl);
    const stages = ORDER.map((k, i) => { const m = Object.assign({}, T.mat[k]); if (matF) for (const x in m) m[x] *= matF; return { k, work: Math.round(T.work[i] * cityWork(s, k) * (prep && (k === 'ziemne' || k === 'fund') ? 0.8 : 1)), done: 0, mat: m }; });
    if (pl.st === 'ruin' || pl.st === 'built') {
      const w = pl.st === 'ruin' ? 8 : Math.max(8, Math.round(TYPE[pl.type].work.reduce((a, b) => a + b, 0) * 0.09));
      stages.unshift({ k: 'rozb', work: w, done: 0, mat: {} });
    }
    const p = {
      id: s.nid++, type: o.type, vr: o.vr, plot: o.plot, client: o.client, price: o.price, paid: 0,
      start: s.day, deadline: s.day + o.days, stages, prio: 1, pause: false, halt: 0, own: !!o.own,
      q: 0, qw: 0, block: '', cost: { mat: 0, lab: 0, rent: 0, other: o.own ? o.land || 0 : 0 }, rented: [], prep, matF, old: pl.type ? { type: pl.type, vr: pl.vr } : pl.st === 'ruin' ? { type: 'ruin', vr: pl.vr } : null,
    };
    pl.st = 'site'; pl.pid = p.id; pl.type = null;
    s.projects.push(p);
    s.projects.forEach((x) => sitePerks(s, x));
    dispatch(s);
    emit('site', { id: p.id });
    return p;
  }

  // Ocena przed podpisem: czy starczy ludzi i gotówki na wszystko, co już trwa, i na nową budowę.
  // ludzie: ile razy za długo potrwają prace, kasa: ile może zabraknąć po drodze
  function risk(s, type, days, price, own) {
    const e = estimate(type), cap = Math.max(1, s.workers.length * 0.8), load = s.projects.reduce((a, p) => a + remainWork(p), 0) + e.work;
    const slow = load / cap / Math.max(1, days);
    const need = s.projects.reduce((a, p) => a + estimate(p.type).total * (1 - projProgress(p)) * (p.own ? 0.9 : 0.35), 0) + e.total * (own ? 1 : 0.45);
    const lack = need - s.cash - (own ? 0 : price * 0.2);
    return { slow: slow > 1.35 ? slow : 0, need: slow > 1.35 ? Math.min(maxWorkers(s), Math.ceil(load / 0.8 / Math.max(1, days))) : 0, cash: lack > 0 ? round(lack, 1000) : 0, bad: slow > 2.2 || lack > Math.max(20000, e.total * 0.15) };
  }
  function sign(s, id) {
    const o = s.offers.find((x) => x.id === id);
    if (!o || o.tender) return _('Ta oferta jest już nieaktualna.');
    if (s.projects.length >= maxProjects(s)) return _('Masz komplet budów. Rozbuduj biuro, aby prowadzić więcej naraz.');
    s.offers = s.offers.filter((x) => x !== o);
    const p = startProject(s, o), z = o.price * 0.2;
    p.paid = z; earn(s, z); count(s, 'umowa'); count(s, 'dz' + (s.plots[p.plot].d || 0));
    note(s, _f('Umowa podpisana: {0}. Zaliczka {1}.', TYPE[o.type].n, money(z)), 'ok');
    return p;
  }
  function reject(s, id) { s.offers = s.offers.filter((x) => x.id !== id); }
  function negChance(s, o, pct) { return clamp(0.78 + (s.rep - 40) / 130 - pct * 5.2 - o.neg * 0.22, 0.04, 0.95); }
  function negotiate(s, id, pct) {
    const o = s.offers.find((x) => x.id === id);
    if (!o || o.tender || o.neg >= 2) return _('Klient nie chce już rozmawiać o cenie.');
    const c = negChance(s, o, pct);
    o.neg++;
    if (rnd(s) < c) {
      o.price = round(o.price * (1 + pct), 500);
      note(s, _f('Klient przystał na {0}.', money(o.price)), 'ok');
      return true;
    }
    if (rnd(s) < 0.25 + pct * 2.5) {
      reject(s, id);
      note(s, _f('{0}: „Za drogo, idziemy do konkurencji”.', Lang.re(o.client)), 'bad');
      return false;
    }
    note(s, _('Klient nie zgodził się na wyższą cenę.'), 'warn');
    return false;
  }
  // szacunek dla gracza: 240 próbnych rozstrzygnięć z typową konkurencją, bez podglądania prawdziwych ofert
  function bidChance(s, o, b) {
    let h = 0.5, win = 0;
    const r = () => { h = (h * 9301.17 + 0.49297) % 1; return h; };
    for (let n = 0; n < 240; n++) {
      const rv = [0, 1, 2].map(() => ({ b: o.base * (RB[0] + r() * (RB[1] - RB[0])), r: RR[0] + r() * (RR[1] - RR[0]) })), low = Math.min(b, rv[0].b, rv[1].b, rv[2].b);
      if (rv.every((q) => 70 * low / b + 0.3 * s.rep >= 70 * low / q.b + 0.3 * q.r)) win++;
    }
    return clamp(win / 240, 0.01, 0.97);
  }
  function bid(s, id, amount) {
    const o = s.offers.find((x) => x.id === id);
    if (!o || !o.tender) return _('Przetarg już zamknięty.');
    o.bid = round(amount, 500);
    note(s, _f('Oferta w przetargu złożona: {0}.', money(o.bid)), 'ok');
    return true;
  }
  function resolveTender(s, o) {
    s.offers = s.offers.filter((x) => x !== o);
    if (!o.bid) {
      // bez Twojej oferty miasto i tak czasem wybiera wykonawcę wielkiej inwestycji
      const pl = s.plots[o.plot], w = o.riv.slice().sort((a, b) => a.b - b.b)[0];
      if (TYPE[o.type].mega && pl && pl.st === 'free' && rnd(s) < 0.45) { startRival(s, pl, o.type, w.n); note(s, _f('Przetarg ({0}) wygrywa {1}.', TYPE[o.type].n, w.n), 'warn'); }
      return;
    }
    const low = Math.min(o.bid, ...o.riv.map((r) => r.b));
    const me = 70 * low / o.bid + 0.3 * s.rep;
    let best = null;
    o.riv.forEach((r) => { const sc = 70 * low / r.b + 0.3 * r.r; if (!best || sc > best.sc) best = { sc, r }; });
    if (me >= best.sc) {
      if (s.projects.length >= maxProjects(s)) { addRep(s, -3); note(s, _('Wygrany przetarg przepadł, bo brakuje wolnej budowy w biurze.'), 'bad'); return; }
      o.price = o.bid;
      const p = startProject(s, o), z = o.price * 0.2;
      p.paid = z; earn(s, z);
      note(s, _f('Wygrany przetarg: {0} za {1}!', TYPE[o.type].n, money(o.price)), 'gold', { big: true });
      s.tenders = (s.tenders || 0) + 1; count(s, 'przetarg'); count(s, 'umowa'); count(s, 'dz' + (s.plots[p.plot].d || 0));
    } else {
      note(s, _f('Przetarg ({0}) wygrywa {1} z ceną {2}.', TYPE[o.type].n, best.r.n, money(best.r.b)), 'warn');
      const pl = s.plots[o.plot];
      if (TYPE[o.type].mega && pl && pl.st === 'free') startRival(s, pl, o.type, best.r.n);
    }
  }

  // ---------- deweloperka ----------
  // położenie działki: baza losowana przy otwarciu dzielnicy, rośnie, gdy okolica się zabudowuje
  function locOf(s, pl) {
    if (pl.id === undefined || !s.plots[pl.id]) return pl.loc;
    const b = Math.floor(pl.id / 4) * 4; let nb = 0, all = 0, built = 0;
    for (let i = b; i < b + 4; i++) { const q = s.plots[i]; if (q && q.id !== pl.id) nb += q.st === 'built' ? 1 : q.st === 'site' || q.st === 'rival' ? 0.5 : 0; }
    for (const q of s.plots) if (q.d === pl.d) { all++; if (q.st === 'built') built++; }
    return pl.loc * (1 + 0.05 * nb + 0.16 * built / Math.max(1, all));
  }
  const zoned = (s, pl) => !!(s.dist && s.dist[pl.d || 0] && s.dist[pl.d || 0].paid);
  const landPrice = (s, p) => round(((60000 + 45000 * s.level) * (1 + Math.max(0, s.level - 2) * 0.5) * locOf(s, p) * (0.6 + 0.4 * s.market) * (megaBuilt(s, 'wieza') ? 1.12 : 1) + (p.st === 'ruin' ? -15000 : 0)) * (zoned(s, p) ? 0.7 : 1) * (cityOf(s).land || 1), 1000);
  // Ulga miejska: grunt kupowany od razu pod budowę kosztuje najwyżej 30% ceny budynku, więc małe domy opłacają się
  // także w drogim mieście. Działka pamięta ulgę (ulg: typ budynku), żeby nie dało się jej odsprzedać za pełną cenę.
  const ULGA = 0.3;
  const landCost = (s, p, type) => { const c = landPrice(s, p); return type && TYPE[type] ? Math.min(c, round(basePrice(type) * ULGA, 1000)) : c; };
  // ile kosztuje wejście na działkę: grunt, a jeśli stoi na niej cudzy budynek, to jeszcze jego wykup.
  // Na własnej działce z ulgą większy budynek wymaga dopłaty do gruntu
  const plotPrice = (s, p, type) => (p.land || (p.st === 'built' && p.own) ? (p.ulg && type ? Math.max(0, landCost(s, p, type) - landCost(s, p, p.ulg)) : 0) : landCost(s, p, type) + (p.st === 'built' ? buyout(s, p) : 0));
  const setUlg = (s, p, type) => { p.ulg = landCost(s, p, type) < landPrice(s, p) ? type : ''; };
  const buyout = (s, p) => round(basePrice(p.type) * 0.55 * clamp(p.q / 78, 0.6, 1.2) * s.market, 1000);
  // ulepszenia: suma kosztów (jako część ceny) i premia do czynszu
  const impSum = (pl, f) => { let v = 0; if (pl.imp) for (const k in pl.imp) if (IMP[k]) v += IMP[k][f]; return v; };
  const impFit = (type, k) => !!TYPE[type] && !TYPE[type].mega && type !== 'garaz' && (!IMP[k].t || IMP[k].t.includes(TYPE[type].wie ? TYPE[type].like : type));
  const impCost = (s, pl, k) => round(basePrice(pl.type) * IMP[k].cost, 500);
  const impLeft = (s, pl) => (pl.own && pl.st === 'built' ? Object.keys(IMP).filter((k) => impFit(pl.type, k) && !(pl.imp && pl.imp[k])) : []);
  function improve(s, plotId, k) {
    const pl = s.plots[plotId];
    if (!pl || !pl.own || pl.st !== 'built') return _('To nie Twój budynek.');
    if (s.level < 3) return _('Ulepszenia odblokujesz na poziomie 3.');
    if (!impLeft(s, pl).includes(k)) return _('Tego ulepszenia nie da się tu dodać.');
    const c = impCost(s, pl, k); if (s.cash < c) return _f('Brakuje pieniędzy ({0}).', money(c));
    pay(s, c, 'other'); pl.imp = Object.assign({}, pl.imp, { [k]: 1 }); count(s, 'ulepsz');
    note(s, _f('{0}: {1}. Czynsz wyższy o {2}%.', IMP[k].n, TYPE[pl.type].n, Math.round(IMP[k].rent * 100)), 'ok');
    emit('plot', { plot: plotId });
    return c;
  }
  // wszystko naraz, od najtańszych, z zapasem gotówki na bieżące wydatki
  const improveAllCost = (s) => s.plots.reduce((a, p) => a + impLeft(s, p).reduce((q, k) => q + impCost(s, p, k), 0), 0);
  function improveAll(s) {
    if (s.level < 3) return _('Ulepszenia odblokujesz na poziomie 3.');
    const L = []; s.plots.forEach((p) => impLeft(s, p).forEach((k) => L.push({ p, k, c: impCost(s, p, k) })));
    if (!L.length) return _('Wszystkie budynki są już ulepszone.');
    L.sort((a, b) => a.c - b.c); let n = 0, sum = 0;
    for (const x of L) { if (s.cash - x.c < 50000) break; pay(s, x.c, 'other'); x.p.imp = Object.assign({}, x.p.imp, { [x.k]: 1 }); n++; sum += x.c; }
    if (!n) return _('Brakuje pieniędzy na najtańsze ulepszenie.');
    count(s, 'ulepsz', n); note(s, _f('Dodane ulepszenia: {0}, koszt {1}.', n, money(sum)), 'gold');
    return n;
  }
  // gwiazdki dzielnicy za spełnione prośby: każda podnosi wartość i czynsz budynków w tej dzielnicy o 2%
  const starsOf = (s, d) => (s.stars && s.stars[d]) || 0, starF = (s, pl) => 1 + 0.02 * starsOf(s, pl.d);
  const ownValue = (s, pl) => round(basePrice(pl.type) * impSum(pl, 'cost') * 0.8 + cityVal(s, pl.type) * satur(s, pl.type) * (basePrice(pl.type) * 1.06 * (pl.q / 78) * s.market * (0.85 + locOf(s, pl) * 0.17) + 60000 * locOf(s, pl)) * hood(s, pl, pl.type).f * starF(s, pl), 1000);
  // rynek nasyca się tym, co stawia się w kółko: każdy taki sam budynek z ostatnich 150 dni obniża cenę
  let satS = null, satK = '', satN = {};
  function satCount(s, t) {
    const k = Math.floor(s.day) + '|' + s.done + '|' + s.nid + '|' + s.rivals.length;
    if (satS !== s || satK !== k) { satS = s; satK = k; satN = {}; s.plots.forEach((p) => { if (!p.type || p.st !== 'built') return; const T = TYPE[p.type], nw = p.day > 0 && s.day - p.day < 150; if (T.wie) { satN[T.sig] = (satN[T.sig] || 0) + 1; if (nw) satN.t_ = (satN.t_ || 0) + 0.4; } else if (nw) satN[p.type] = (satN[p.type] || 0) + 1; }); }
    // wieże z kreatora: liczy się każda kopia tego samego projektu, a inne nowe wieże tylko trochę
    if (isTow(t)) return Math.round((satN[TYPE[t].sig] || 0) + (satN.t_ || 0));
    return satN[t] || 0;
  }
  const satur = (s, t) => { const n = satCount(s, t); return n ? Math.max(0.82, 1.03 - 0.04 * n) : 1.06; };
  // czynsz zależny od pory roku i typu budynku
  const rentX = (s, pl) => (pl.type === 'familok' ? 1.25 : pl.type === 'las' ? 1.15 : pl.type === 'pensjonat' ? (winter(s) ? 1.6 : 1) : pl.type === 'hotel' && s.city === 'jantar' && summer(s) && s.plots.some((q) => q.type === 'oceanarium' && q.st === 'built' && dist(q.id, pl.id) <= 170) ? 1.2 : 1) * (dar(s, 'tramwaj') ? 1.05 : 1) * (TYPE[pl.type].rf || 1);
  const ownRent = (s, pl) => round(basePrice(pl.type) * 0.0011 * (0.7 + locOf(s, pl) * 0.3) * (0.55 + 0.45 * (pl.type === 'familok' ? Math.max(78, pl.q || 78) : pl.q || 78) / 78) * hood(s, pl, pl.type).f * cityVal(s, pl.type) * (1 + impSum(pl, 'rent')) * rentX(s, pl) * starF(s, pl), 10);
  const renoCost = (s, pl) => round(ownValue(s, pl) * 0.14 + 5000, 1000);
  function renovate(s, plotId) {
    const pl = s.plots[plotId];
    if (!pl || !pl.own || pl.st !== 'built') return _('To nie Twój budynek.');
    if (pl.q >= 96) return _('Budynek jest w świetnym stanie.');
    const c = renoCost(s, pl);
    if (s.cash < c) return _f('Brakuje pieniędzy na remont ({0}).', money(c));
    pay(s, c, 'other'); pl.q = Math.min(98, pl.q + 12); s.renos = (s.renos || 0) + 1; count(s, 'remont');
    note(s, _f('Remont: {0}. Jakość {1}/100, wyższy czynsz i wartość.', TYPE[pl.type].n, Math.round(pl.q)), 'ok');
    emit('plot', { plot: plotId });
    return c;
  }
  // remont wszystkiego poniżej progu, od najgorszych, z zapasem gotówki
  const RENO = 75, renoList = (s) => s.plots.filter((p) => p.own && p.st === 'built' && p.q < RENO).sort((a, b) => a.q - b.q);
  const renoAllCost = (s) => renoList(s).reduce((a, p) => a + renoCost(s, p), 0);
  function renoAll(s) {
    const L = renoList(s); if (!L.length) return _('Wszystkie budynki są w dobrym stanie.');
    let n = 0, sum = 0;
    for (const p of L) { const c = renoCost(s, p); if (s.cash - c < 50000) break; pay(s, c, 'other'); p.q = Math.min(98, p.q + 12); sum += c; n++; }
    if (!n) return _('Brakuje pieniędzy na najpilniejszy remont.');
    s.renos = (s.renos || 0) + n; count(s, 'remont', n); note(s, _f('Remonty: {0}, koszt {1}.', n, money(sum)), 'gold');
    return n;
  }
  const landValue = (s, pl) => round(landCost(s, pl, pl.ulg) * 0.88, 1000);
  const rentTotal = (s) => s.plots.reduce((a, p) => a + (p.own && p.st === 'built' ? ownRent(s, p) : 0), 0);
  const landTax = (s) => s.plots.reduce((a, p) => a + (p.land ? landPrice(s, p) * 0.0003 : 0), 0);

  function buyLand(s, plotId) {
    const pl = s.plots[plotId];
    if (!pl || !isFree(pl)) return _('Ta działka nie jest na sprzedaż.');
    if (s.level < 2) return _('Grunty kupisz od poziomu 2.');
    const c = landPrice(s, pl);
    if (s.cash < c) return _f('Brakuje pieniędzy na działkę ({0}).', money(c));
    if (contest(s, pl, '')) return { auction: true };
    pay(s, c, 'other'); pl.land = true; pl.paid = c; pl.ulg = ''; s.landDone = true; count(s, 'grunt');
    s.offers = s.offers.filter((o) => o.plot !== plotId);
    note(s, _f('Kupiono działkę {0} ({1}) za {2}.', plotId + 1, distName(pl, s), money(c)), 'ok');
    emit('plot', { plot: plotId });
    return c;
  }
  function sellLand(s, plotId) {
    const pl = s.plots[plotId];
    if (!pl || !pl.land || pl.st === 'site') return _('To nie Twoja działka.');
    const v = landValue(s, pl);
    earn(s, v); pl.land = false;
    note(s, pl.paid ? _f('Sprzedano działkę {0} za {1} (kupiona za {2}).', plotId + 1, money(v), money(pl.paid)) : _f('Sprzedano działkę {0} za {1}.', plotId + 1, money(v)), 'ok');
    emit('plot', { plot: plotId });
    return v;
  }
  function canBuild(s, pl) {
    if (!pl) return _('Nie ma takiej działki.');
    if (pl.st === 'zielen') return _('Ten kwartał jest zielony, nie zabudujesz go.');
    if (pl.st === 'site' || pl.st === 'rival') return _('Tu już trwa budowa.');
    if (pl.st === 'built' && !pl.own && s.level < 3) return _('Wykup cudzych budynków odblokujesz na poziomie 3.');
    return '';
  }
  function buildOwn(s, plotId, type) {
    const pl = s.plots[plotId], T = isTow(type) ? reg(type) : TYPE[type];
    const no = canBuild(s, pl); if (no) return no;
    if (s.level < 2) return _('Własne inwestycje odblokujesz na poziomie 2.');
    if (s.projects.length >= maxProjects(s)) return _('Masz komplet budów. Rozbuduj biuro.');
    if (!T || (T.tender && !askFor(s, pl.d, type)) || T.lvl > s.level || (T.city && T.city !== s.city)) return _('Tego budynku nie możesz jeszcze postawić.');
    if (!allowed(s, type)) return _f('W tym scenariuszu budujesz tylko: {0}.', s.rules.types.map((k) => Lang.lc(TYPE[k].n)).join(', '));
    const c = plotPrice(s, pl, type), was = pl.st === 'built' ? (pl.own ? 'own' : 'buy') : pl.land ? 'land' : 'new';
    if (s.cash < c) return was === 'buy' ? _f('Brakuje pieniędzy na wykup ({0}).', money(c)) : _f('Brakuje pieniędzy na działkę ({0}).', money(c));
    if (was === 'new' && contest(s, pl, type)) return { auction: true };
    s.offers = s.offers.filter((o) => o.plot !== plotId);
    count(s, 'wlasna'); count(s, 'dz' + (pl.d || 0)); if (hood(s, pl, type).f >= 1.08) count(s, 'sasiad');
    if (c) pay(s, c, 'other');
    const e = estimate(type), land = c || pl.paid || 0;
    if (was === 'new' || was === 'buy' || pl.ulg) setUlg(s, pl, type);
    pl.land = false; pl.own = false;
    const p = startProject(s, { type, vr: look(s, type, plotId), plot: plotId, client: _('Inwestycja własna'), price: 0, days: Math.round(e.days * 1.6), own: true, land });
    note(s, _f('{0}. Rusza własna inwestycja: {1}.', was === 'buy' ? _('Budynek wykupiony do rozbiórki') : was === 'own' ? _('Stary budynek idzie do rozbiórki') : was === 'land' ? _('Na Twojej działce') : _('Działka kupiona'), T.n), 'ok');
    return p;
  }
  function sellOwn(s, plotId) {
    const pl = s.plots[plotId];
    if (!pl.own) return _('To nie Twój budynek.');
    const v = ownValue(s, pl);
    earn(s, v); pl.own = false;
    note(s, _f('Sprzedano: {0} za {1}.', TYPE[pl.type].n, money(v)), 'gold');
    return v;
  }

  // niedokończona własna budowa: kupuje ją konkurencja i kończy po swojemu. Zawsze ze stratą na robociźnie i materiałach
  const siteValue = (s, p) => round(landValue(s, s.plots[p.plot]) + (p.cost.mat + p.cost.lab + p.cost.rent) * 0.75, 1000);
  function sellSite(s, pid) {
    const p = s.projects.find((x) => x.id === pid);
    if (!p || !p.own) return _('To nie Twoja inwestycja.');
    if (TYPE[p.type].mega) return _('Wielkiej inwestycji nikt nie odkupi w trakcie budowy.');
    const v = siteValue(s, p), pl = s.plots[p.plot];
    s.projects = s.projects.filter((x) => x !== p);
    if (s.nem && s.nem.bet && s.nem.bet.pid === p.id) endBet(s, false);
    earn(s, v); pl.pid = 0; pl.land = false; pl.paid = 0; pl.ulg = '';
    const f = rivalName(s), r = startRival(s, pl, p.type, f);
    r.vr = p.vr; r.old = p.old; r.stages = p.stages.map((x) => ({ k: x.k, work: x.work, done: x.done }));
    note(s, _f('{0} odkupuje rozpoczętą budowę: {1} za {2}.', f, TYPE[p.type].n, money(v)), 'ok');
    dispatch(s); return v;
  }

  // ---------- dary dla miasta ----------
  function giveDar(s, k) {
    const X = DAR[k]; if (!X) return _('Nie ma takiej inwestycji.');
    if (s.dary && s.dary[k] !== undefined) return _('To już ufundowane.');
    if (s.level < X.lvl) return _f('Wymaga poziomu firmy {0}.', X.lvl);
    if (s.cash < X.cost) return _f('Brakuje pieniędzy ({0}).', money(X.cost));
    pay(s, X.cost, 'other'); s.dary = Object.assign({}, s.dary, { [k]: Math.floor(s.day) + X.days }); addRep(s, 2);
    note(s, _f('Firma funduje miastu: {0}. Budowa potrwa {1}.', X.n, Lang.days(X.days)), 'gold', { big: true });
    chron(s, _f('Dar dla miasta: {0}, {1}.', X.n, money(X.cost))); emit('dar', { k });
    return true;
  }
  function checkDary(s) {
    const d = Math.floor(s.day);
    for (const k in s.dary) if (s.dary[k] === d) { addRep(s, 5); note(s, _f('Gotowe: {0}! {1}.', DAR[k].n, DAR[k].eff), 'gold', { big: true }); emit('dar', { k, done: 1 }); }
  }

  // ---------- prośby dzielnic ----------
  // Rada dzielnicy prosi o kilka budynków. Nic nie trzeba przyjmować ani odrzucać, a brak czasu niczym nie grozi:
  // za spełnienie jest premia, renoma i gwiazdka dzielnicy, a za tempo premia o połowę wyższa.
  const STARS = 5, askMax = (s) => (s.level < 3 || s.rules || (s.scen && !s.scen.end) ? 0 : s.level < 6 ? 1 : s.level < 10 ? 2 : 3);
  const askAt = (s, d) => (s.asks ? s.asks.list.find((a) => a.d === d) : null) || null;
  const askLeft = (a) => a.need.reduce((q, x) => q + x.n - x.h, 0);
  // czy dzielnica czeka jeszcze na ten budynek (trwające budowy gracza już się liczą)
  const askFor = (s, d, type) => { const a = askAt(s, d), x = a && a.need.find((q) => q.k === type); return !!x && x.n - x.h > s.projects.filter((p) => p.type === type && s.plots[p.plot].d === d).length; };
  // działek, na których dzielnica czeka na gracza, nie zajmuje ani konkurencja, ani zlecenia na coś innego
  const askKeep = (s) => { const K = {}; if (s.asks) s.asks.list.forEach((a) => { if (freeIn(s, a.d) <= askLeft(a) + 1) K[a.d] = 1; }); return K; };
  const freeIn = (s, d) => s.plots.filter((p) => p.d === d && isFree(p)).length;
  function newAsk(s) {
    const L = []; for (let d = 0; d < s.distOpen; d++) if (!askAt(s, d)) { const r = freeIn(s, d); if (r >= 2) L.push({ d, r, w: (starsOf(s, d) < STARS ? 6 - starsOf(s, d) : 0.5) * Math.min(r, 6) }); }
    if (!L.length) return null;
    const draw = (A) => { let x = rnd(s) * A.reduce((q, y) => q + y.w, 0); for (const y of A) if ((x -= y.w) <= 0) return y; return A[A.length - 1]; };
    const { d, r } = draw(L), star = Math.min(STARS - 1, starsOf(s, d)), DT = DIST[d].types, last = s.asks.last || [];
    // rzadko stawiane budynki trafiają na listę częściej, podobnie te, które pasują do dzielnicy
    const cand = (t) => t.filter((k) => TYPE[k].lvl <= s.level && here(s, k)).map((k) => ({ k, w: (!DT || DT.includes(k) ? 3 : 1) / (1 + 0.4 * (s.built[k] || 0)) }));
    const T = Object.keys(ASK).filter((k) => s.level >= (ASK[k].lvl || 0) && star >= (ASK[k].star || 0) && cand(ASK[k].t).length >= 2).map((k) => ({ k, w: last.includes(k) ? 0.1 : 1 }));
    if (!T.length) return null;
    const th = draw(T).k, need = []; let C = cand(ASK[th].t), room = Math.min(r, 3 + star);
    for (let i = [2, 2, 3, 3, 4][star]; i > 0 && C.length && room > 0; i--) {
      const { k } = draw(C), X = TYPE[k], n = Math.min(room - Math.min(i - 1, C.length - 1, room - 1), X.tender ? 1 : X.lvl <= 2 ? ri(s, 1, 3) : X.lvl <= 5 && star >= 2 ? ri(s, 1, 2) : 1);
      need.push({ k, n, h: 0 }); room -= n;
      C = C.filter((x) => x.k !== k && !(X.tender && TYPE[x.k].tender)); // najwyżej jeden budynek publiczny
    }
    const days = need.reduce((q, x) => q + estimate(x.k).days * x.n, 0), long = Math.max(...need.map((x) => estimate(x.k).days)); // trzy budowy naraz
    const a = { id: s.nid++, d, th, need, q: [0, 0, 0, 75, 80][star], day: Math.floor(s.day), fast: Math.round(s.day + 25 + Math.max(long, days / 3) * 1.25), cash: round(need.reduce((q, x) => q + basePrice(x.k) * x.n, 0) * 0.08, 1000) };
    s.asks.list.push(a); s.asks.last = last.concat(th).slice(-3);
    note(s, _f('Prośba dzielnicy {0}: {1}. Lista jest w zakładce Miasto.', DIST[d].n, Lang.lc(ASK[th].n)), 'gold');
    emit('ask', { d, first: !s.asks.seen }); s.asks.seen = 1;
    return a;
  }
  // gdy w dzielnicy zabraknie miejsca na prośbę, rada wyburza najmniejszy cudzy budynek
  function askRoom(s) {
    const used = usedPlots(s);
    for (const a of s.asks.list) {
      const busy = s.projects.filter((p) => s.plots[p.plot].d === a.d && a.need.some((x) => x.k === p.type && x.h < x.n)).length;
      if (s.plots.some((p) => p.d === a.d && (isFree(p) || (p.land && p.st !== 'site'))) || askLeft(a) <= busy || rnd(s) > 0.12) continue;
      const p = s.plots.filter((q) => q.d === a.d && q.st === 'built' && !q.own && !used.has(q.id) && !TYPE[q.type].tender && !a.need.some((x) => x.k === q.type)).sort((x, y) => TYPE[x.type].lvl - TYPE[y.type].lvl || (x.day || 0) - (y.day || 0))[0];
      if (p) raze(s, p, _f('Rada dzielnicy {0} robi miejsce: wyburza {1}. Działka {2} jest wolna.', DIST[a.d].n, Lang.lc(TYPE[p.type].n), p.id + 1));
    }
  }
  function dailyAsk(s) {
    const m = askMax(s); if (!m) return;
    if (!s.asks) s.asks = { list: [], next: s.day + 2, last: [] };
    askRoom(s);
    if (s.asks.list.length >= m || s.day < s.asks.next) return;
    s.asks.next = s.day + (newAsk(s) ? ri(s, 12, 25) : 5);
  }
  // gracz może poprosić radę o inną listę
  function skipAsk(s, id) {
    const a = s.asks && s.asks.list.find((x) => x.id === id); if (!a) return _('Tej prośby już nie ma.');
    s.asks.list = s.asks.list.filter((x) => x !== a); s.asks.next = Math.max(s.asks.next, s.day + 15);
    note(s, _f('Rada dzielnicy {0} przemyśli swoje potrzeby.', DIST[a.d].n), ''); return true;
  }
  // oddany budynek: czy dzielnica na niego czekała
  function askBuilt(s, pl) {
    const a = askAt(s, pl.d), x = a && a.need.find((q) => q.k === pl.type && q.h < q.n); if (!x) return;
    if (pl.q < a.q) { note(s, _f('Rada dzielnicy {0} oczekuje jakości co najmniej {1}. Ten budynek się nie liczy: {2}.', DIST[a.d].n, a.q, TYPE[pl.type].n), 'warn'); return; }
    x.h++;
    if (askLeft(a)) { note(s, _f('Prośba dzielnicy {0}: {1} jest, zostało {2}.', DIST[a.d].n, Lang.lc(TYPE[pl.type].n), askLeft(a)), 'ok'); return; }
    const fast = s.day <= a.fast, v = round(a.cash * (fast ? 1.5 : 1), 1000), st = starsOf(s, a.d), up = st < STARS;
    s.asks.list = s.asks.list.filter((q) => q !== a); s.asks.next = Math.min(s.asks.next, s.day + ri(s, 6, 14));
    if (up) s.stars = Object.assign({}, s.stars, { [a.d]: st + 1 });
    earn(s, v); addRep(s, fast ? 3 : 2); count(s, 'prosba');
    note(s, up ? _f('Dzielnica {0} dziękuje! Premia {1} i gwiazdka {2} z {3}: Twoje budynki są tu warte więcej.', DIST[a.d].n, money(v), st + 1, STARS) : _f('Dzielnica {0} dziękuje! Premia {1}.', DIST[a.d].n, money(v)), 'gold', { big: true });
    chron(s, _f('Spełniona prośba dzielnicy {0}: {1}.', DIST[a.d].n, Lang.lc(ASK[a.th].n)));
    emit('ask', { d: a.d, done: 1, plot: pl.id });
  }
  const starSum = (s) => Object.values(s.stars || {}).reduce((a, v) => a + v, 0);

  // ---------- własna dzielnica ----------
  const ownDist = (s) => s.own || null;
  const ownReady = (s) => s.distOpen >= DIST.length && !s.rules;
  const ownLoc = (s) => ({ loc: DIST.own.loc, d: 'own', st: 'free' });
  function planCost(s, plan) { const L = landPrice(s, ownLoc(s)) * 4; return round(plan.reduce((a, k) => a + (PLAN[k] ? PLAN[k].cost + L * PLAN[k].land : 0), 0), 100000); }
  function planDistrict(s, name, plan) {
    if (s.own) return _('Własna dzielnica już stoi.');
    if (!ownReady(s)) return _('Najpierw miasto musi otworzyć wszystkie swoje dzielnice.');
    const B = DIST.own.blocks; if (!Array.isArray(plan) || plan.length !== B.length || plan.some((k) => !PLAN[k])) return _('Wybierz plan dla każdego kwartału.');
    if (plan.filter((k) => k === 'dzialki').length < 2) return _('Zostaw działki co najmniej w dwóch kwartałach.');
    const c = planCost(s, plan); if (s.cash < c) return _f('Brakuje pieniędzy ({0}).', money(c));
    pay(s, c, 'other');
    s.own = { n: String(name || '').trim().slice(0, 24) || DIST.own.n, plan: plan.slice(), day: Math.floor(s.day) };
    for (let i = OWN0; i < OWN0 + B.length * 4; i++) {
      const z = plan[Math.floor((i - OWN0) / 4)], loc = round(rr(s, DIST.own.loc - 0.15, DIST.own.loc + 0.15), 0.05);
      s.plots[i] = z === 'dzialki' ? { id: i, st: 'free', loc, pid: 0, d: 'own', land: true, paid: landPrice(s, { loc, d: 'own', st: 'free' }) } : { id: i, st: 'zielen', loc: 0, pid: 0, d: 'own', zone: z };
    }
    addRep(s, 5); chron(s, _f('Własna dzielnica: {0}.', s.own.n));
    note(s, _f('Dzielnica {0} wytyczona. Działki należą do Ciebie: buduj albo sprzedaj je inwestorom.', s.own.n), 'gold', { big: true });
    emit('own', {}); return true;
  }

  // ---------- rozwój miasta ----------
  const freePlots = (s) => { const used = usedPlots(s); return s.plots.filter((p) => isFree(p) && !used.has(p.id)); };
  const population = (s) => 2600 + s.plots.reduce((a, p) => a + (p.st === 'built' ? POP[p.type] || 0 : 0), 0);
  function openDistrict(s, d, paid) {
    const D = DIST[d];
    if (!D || d !== s.distOpen) return _('Najpierw musi powstać poprzednia dzielnica.');
    s.dist[d] = { open: Math.floor(s.day), paid: !!paid };
    s.distOpen = d + 1; s.distDay = s.day + 25;
    const ids = [];
    if (d >= RING) addMegaPlots(s);
    LAYOUT.forEach((L, i) => { if (L.d === d) { s.plots[i] = { id: i, st: 'free', loc: round(rr(s, D.loc[0], D.loc[1]), 0.05), pid: 0, d }; ids.push(i); } });
    for (let k = 0; k < D.ruins; k++) { const p = s.plots[pick(s, ids)]; p.st = 'ruin'; p.vr = ri(s, 1, 9999); }
    note(s, _f('Miasto rośnie! Rada miasta otworzyła nową dzielnicę: {0}. {1}.', D.n, ids.length + ' ' + Lang.plural(ids.length, ['nowa działka', 'nowe działki', 'nowych działek'], ['new plot', 'new plots'], ['neues Grundstück', 'neue Grundstücke'])), 'gold', { big: true }); // i18n-skip odmiana
    emit('district', { d });
    chron(s, _f('Otwarto dzielnicę {0}.', D.n));
    if (s.distOpen >= RING) addMegaPlots(s);
    return true;
  }
  function checkDistricts(s) {
    const n = s.distOpen, D = DIST[n];
    renew(s, !D || s.level < D.lvl);
    if (!D || s.level < D.lvl || s.day < s.distDay) return;
    if (freePlots(s).length <= 6 || s.day >= D.day) openDistrict(s, n, false);
  }
  // miasto nigdy nie staje: gdy brakuje działek, a nowej dzielnicy jeszcze nie ma, idą do rozbiórki najmniejsze stare budynki
  function renew(s, stuck) {
    if (!stuck || s.day < 150 || s.rules || freePlots(s).length > 6 || rnd(s) > 0.14) return;
    const used = usedPlots(s), L = s.plots.filter((p) => p.st === 'built' && !p.own && !p.mega && !used.has(p.id) && s.day - (p.day || 0) > 45 && TYPE[p.type].lvl <= Math.max(3, s.level - 3)).sort((a, b) => TYPE[a.type].lvl - TYPE[b.type].lvl || (a.day || 0) - (b.day || 0));
    const p = L[Math.floor(rnd(s) * Math.min(5, L.length))]; if (!p) return;
    raze(s, p, _f('Miasto wyburza stary budynek: {0}, {1}. Działka {2} jest wolna, a nowy plan pozwala budować wyżej.', TYPE[p.type].n, distName(p, s), p.id + 1));
  }
  function raze(s, p, m) {
    Object.assign(p, { st: 'ruin', type: null, vr: ri(s, 1, 9999), own: false, firm: '', byMe: false, imp: null, ulg: '', loc: round(Math.min(2.4, p.loc + 0.1), 0.05) }); satS = null;
    note(s, m, 'gold'); emit('plot', { plot: p.id });
  }
  const zoneCost = (s) => { const D = DIST[s.distOpen]; return D ? D.cost : 0; };
  function zone(s) {
    const D = DIST[s.distOpen];
    if (!D) return _('Wszystkie dzielnice są już otwarte.');
    if (s.level < Math.max(2, D.lvl - 1)) return _f('Rada miasta porozmawia o tym od poziomu {0}.', Math.max(2, D.lvl - 1));
    if (s.cash < D.cost) return _f('Brakuje pieniędzy ({0}).', money(D.cost));
    pay(s, D.cost, 'other'); addRep(s, 3);
    return openDistrict(s, s.distOpen, true);
  }

  // konkurencja też buduje i zajmuje wolne działki
  function rivalStart(s) {
    const act = activeFirms(s); if (!act.length) return;
    const lim = Math.min(s.distOpen > 10 ? 7 : 4, 1 + Math.floor(s.distOpen / 1.5), act.length + 1);
    if (s.rivals.length >= lim) return;
    const keep = askKeep(s);
    const av = freePlots(s).filter((p) => !keep[p.d]);
    if (av.length <= 5 || rnd(s) > Math.min(0.3, 0.025 * (av.length - 5))) return;
    const pl = pick(s, av), D = DIST[pl.d || 0], cap = Math.min(MAXL, s.level + 1);
    let ty = (D.types || Object.keys(TYPE)).filter((k) => TYPE[k].lvl <= cap && !TYPE[k].mega && k !== 'wiezowiec' && here(s, k));
    if (!ty.length) ty = ['dom'];
    // rywal gracza buduje częściej niż pozostali
    startRival(s, pl, pick(s, ty), s.nem && act.includes(s.nem.f) && rnd(s) < 0.4 ? s.nem.f : pick(s, act));
  }
  function startRival(s, pl, type, firm) {
    const T = TYPE[type];
    const stages = ORDER.map((k, i) => ({ k, work: T.work[i], done: 0 }));
    if (pl.st === 'ruin') stages.unshift({ k: 'rozb', work: 8, done: 0 });
    const r = { id: s.nid++, type, vr: look(s, type, pl.id), plot: pl.id, firm, stages, rate: T.cap * rr(s, 0.3, 0.45), men: clamp(Math.round(T.cap * 0.45), 3, 10), machs: [], block: '', old: pl.st === 'ruin' ? { type: 'ruin', vr: pl.vr } : null };
    pl.st = 'rival'; pl.rid = r.id; pl.type = null;
    s.rivals.push(r);
    emit('site', { id: 0, plot: pl.id });
    return r;
  }
  function rivalWork(s, dt) {
    const wf = WEATHER[s.weather].f;
    for (const r of s.rivals.slice()) {
      const act = activeStages(r);
      if (!act.length) continue;
      const st = r.stages[act[0]];
      st.done = Math.min(1, st.done + r.rate * dt * (STAGE[st.k].out ? wf : 1) / st.work);
      const m = needMach(r.type, st.k); r.machs = m ? [m] : [];
      if (r.stages.every((x) => x.done >= 1)) {
        const pl = s.plots[r.plot];
        s.rivals = s.rivals.filter((x) => x !== r);
        Object.assign(pl, { st: 'built', type: r.type, vr: r.vr, q: ri(s, 56, 84), day: Math.floor(s.day), own: false, firm: r.firm, rid: 0, byMe: false, imp: null });
        if (s.nem && s.nem.bet && s.nem.bet.rid === r.id) endBet(s, false, true);
        note(s, _f('{0} oddała: {1} ({2}).', r.firm, TYPE[r.type].n, distName(pl, s)), TYPE[r.type].mega ? 'warn' : '');
      }
    }
  }

  // ---------- wielkie inwestycje ----------
  const megaBuilt = (s, t) => s.plots.some((p) => p.mega === t && p.st === 'built');
  function addMegaPlots(s) {
    if (s.distOpen < RING || s.plots.some((p) => p.mega)) return;
    LAYOUT.forEach((L, i) => { if (L.mega && !s.plots[i]) s.plots[i] = { id: i, st: 'free', loc: 1.1, pid: 0, d: L.d, mega: L.mega }; });
    note(s, _('Rada miasta wyznaczyła tereny pod wielkie inwestycje za obwodnicą: stadion, dworzec, wieżę widokową i halę widowiskową.'), 'gold', { big: true });
    emit('mega', {});
  }
  function megaOffers(s) {
    s.plots.forEach((p) => {
      if (!p.mega || p.st !== 'free') return;
      const T = TYPE[p.mega];
      if (!T.tender || s.level < T.lvl || !allowed(s, p.mega) || s.offers.some((o) => o.plot === p.id)) return;
      if (rnd(s) < 0.05) { const o = addOffer(s, p.mega, p); if (o) note(s, _f('Miasto ogłasza przetarg: {0}. Budżet {1}.', T.n, money(o.base)), 'gold'); }
    });
  }

  // ---------- konkurencja, ranking i przejęcia ----------
  const allFirms = (s) => root.FD.RIVALS.concat(s.newf || []);
  const activeFirms = (s) => allFirms(s).filter((f) => !(s.bought || []).includes(f));
  const rivalName = (s) => { const a = activeFirms(s); return a.length ? pick(s, a) : pick(s, ['Konsorcjum Północ', 'Budex Holding', 'Euro-Bud']); }; // i18n-skip nazwy firm
  const progOf = (r) => r.stages.reduce((a, x) => a + x.work * x.done, 0) / r.stages.reduce((a, x) => a + x.work, 0);
  function firmValue(s, f) {
    const b = s.plots.filter((p) => p.firm === f && p.st === 'built' && !p.own), r = s.rivals.filter((x) => x.firm === f);
    return round(1.2e6 * (1 + s.level) + b.reduce((a, p) => a + ownValue(s, p) * 0.95, 0) + r.reduce((a, x) => a + basePrice(x.type) * progOf(x) * 0.7, 0), 100000);
  }
  const firmAssets = (s, f) => ({ b: s.plots.filter((p) => p.firm === f && p.st === 'built' && !p.own), r: s.rivals.filter((x) => x.firm === f) });
  function companyValue(s) {
    let v = s.cash - s.loan;
    s.plots.forEach((p) => { if (p.own && p.st === 'built') v += ownValue(s, p); if (p.land) v += landValue(s, p); });
    s.mach.forEach((m) => { v += machValue(m); });
    s.projects.forEach((p) => { if (p.own) v += p.cost.mat + p.cost.lab + p.cost.rent + p.cost.other; else v += Math.max(0, p.price - p.paid) * 0.25; });
    return round(v, 10000);
  }
  function ranking(s) {
    const r = activeFirms(s).map((f) => ({ n: f, v: firmValue(s, f), me: false }));
    r.push({ n: s.name, v: companyValue(s), me: true });
    return r.sort((a, b) => b.v - a.v);
  }
  function buyFirm(s, f) {
    if (s.level < 4) return _('Przejęcia odblokujesz na poziomie 4.');
    if (!activeFirms(s).includes(f)) return _('Ta firma już należy do Ciebie.');
    const c = firmValue(s, f);
    if (s.cash < c) return _f('Brakuje pieniędzy ({0}).', money(c));
    pay(s, c, 'other');
    s.bought = (s.bought || []).concat(f);
    const a = firmAssets(s, f);
    a.b.forEach((p) => { p.own = true; p.firm = ''; p.byMe = false; });
    a.r.forEach((r) => {
      const T = TYPE[r.type], pl = s.plots[r.plot];
      const stages = r.stages.map((x) => ({ k: x.k, work: x.work, done: x.done, mat: x.k === 'rozb' ? {} : Object.assign({}, T.mat[x.k]) }));
      const dn = stages.reduce((q, x) => q + x.work * x.done, 0);
      const p = { id: s.nid++, type: r.type, vr: r.vr, plot: r.plot, client: _f('Inwestycja własna (po przejęciu {0})', f), price: 0, paid: 0, start: s.day, deadline: s.day + 999, stages, prio: 1, pause: false, halt: 0, own: true, q: 70 * dn, qw: dn, block: '', cost: { mat: 0, lab: 0, rent: 0, other: 0 }, rented: [], old: r.old };
      pl.st = 'site'; pl.pid = p.id; pl.rid = 0; s.projects.push(p);
      emit('site', { id: p.id });
    });
    s.rivals = s.rivals.filter((r) => r.firm !== f);
    s.workers.forEach((w) => { w.morale = clamp(w.morale + 6, 0, 100); });
    addRep(s, 2); dispatch(s);
    chron(s, _f('Przejęcie firmy {0}.', f));
    if (s.nem && s.nem.f === f) { const B = boss(s); s.nem = null; s.nemDay = s.day + 40; note(s, _f('{0} oddaje klucze do biura i obiecuje, że jeszcze się spotkacie.', B.n), 'gold'); }
    note(s, _f('Przejęto firmę {0} za {1}. Jej budynki ({2}) i budowy ({3}) są teraz Twoje.', f, money(c), a.b.length, a.r.length), 'gold', { big: true });
    emit('firm', { f });
    return true;
  }

  // ---------- kronika i odznaki ----------
  function chron(s, m) { if (!s.chron) s.chron = []; s.chron.unshift({ d: Math.floor(s.day), m }); if (s.chron.length > 120) s.chron.pop(); }
  const NORMAL = Object.keys(TYPE).filter((k) => !TYPE[k].mega);
  const BADGES = [
    { id: 'cegla', n: _('Pierwsza cegła'), d: _('Oddaj pierwszy budynek'), c: (s) => s.done >= 1 },
    { id: 'dziesiec', n: _('Dziesiątka'), d: _('Oddaj 10 budynków'), c: (s) => s.done >= 10 },
    { id: 'piecdziesiat', n: _('Pół setki'), d: _('Oddaj 50 budynków'), c: (s) => s.done >= 50 },
    { id: 'jakosc', n: _('Mistrz jakości'), d: _('Oddaj budynek z jakością 92 lub więcej'), c: (s) => (s.bestQ || 0) >= 92 },
    { id: 'zegarek', n: _('Szwajcarski zegarek'), d: _('10 zleceń z rzędu w terminie'), c: (s) => (s.onTime || 0) >= 10 },
    { id: 'klienci', n: _('Polecamy się'), d: _('Miej 5 stałych klientów'), c: (s) => (s.fans || []).length >= 5 },
    { id: 'rodzina', n: _('Duża rodzina'), d: _('Zatrudniaj 30 osób'), c: (s) => s.workers.length >= 30 },
    { id: 'flota', n: _('Własna flota'), d: _('Miej 8 maszyn'), c: (s) => s.mach.length >= 8 },
    { id: 'kamienicznik', n: _('Kamienicznik'), d: _('Miej 5 budynków na wynajem'), c: (s) => s.plots.filter((p) => p.own && p.st === 'built').length >= 5 },
    { id: 'baron', n: _('Baron ziemski'), d: _('Miej naraz 4 działki na zapas'), c: (s) => s.plots.filter((p) => p.land).length >= 4 },
    { id: 'remont', n: _('Złota rączka'), d: _('Wyremontuj 3 budynki'), c: (s) => (s.renos || 0) >= 3 },
    { id: 'przetargi', n: _('Pogromca przetargów'), d: _('Wygraj 5 przetargów'), c: (s) => (s.tenders || 0) >= 5 },
    { id: 'zima', n: _('Zimowa ekipa'), d: _('Oddaj budynek zimą'), c: (s) => !!s.winter },
    { id: 'milion', n: _('Milioner'), d: _('Miej milion złotych na koncie'), c: (s) => s.cash >= 1e6 },
    { id: 'paleta', n: _('Pełna paleta'), d: _('Postaw każdy rodzaj zwykłego budynku'), c: (s) => NORMAL.every((k) => s.built[k] || !here(s, k)) },
    { id: 'sasiad', n: _('Dobry sąsiad'), d: _('Miej budynek z premią za sąsiedztwo +25%'), c: (s) => s.plots.some((p) => p.own && p.st === 'built' && hood(s, p, p.type).f >= 1.25) },
    { id: 'ikona', n: _('Ikona miasta'), d: _('Postaw wielką inwestycję'), c: (s) => s.plots.some((p) => p.mega && p.st === 'built' && p.byMe) },
  ];
  BADGES.push(
    { id: 'komplet', n: _('Pracowity miesiąc'), d: _('Zalicz trzy wyzwania w jednym miesiącu'), c: (s) => (s.cnt.komplet || 0) >= 1 },
    { id: 'brygada', n: _('Mistrz i uczeń'), d: _('Miej brygadzistę na 5. poziomie'), c: (s) => s.fore.some((f) => f.lvl >= 5) },
    { id: 'ulepszenia', n: _('Nowoczesny gospodarz'), d: _('Dodaj 10 ulepszeń do budynków'), c: (s) => (s.cnt.ulepsz || 0) >= 10 },
    { id: 'zaklady', n: _('Kto pierwszy, ten lepszy'), d: _('Wygraj 3 zakłady z rywalem'), c: (s) => (s.cnt.zaklad || 0) >= 3 },
    { id: 'mecenas', n: _('Mecenas miasta'), d: _('Ufunduj miastu 3 dary'), c: (s) => Object.keys(s.dary || {}).filter((k) => dar(s, k)).length >= 3 },
    { id: 'urbanista', n: _('Urbanista'), d: _('Zaplanuj własną dzielnicę i postaw w niej 8 budynków'), c: (s) => !!s.own && s.plots.filter((p) => p.d === 'own' && p.st === 'built').length >= 8 },
    { id: 'ulubieniec', n: _('Ulubieniec dzielnicy'), d: _('Zdobądź 5 gwiazdek w jednej dzielnicy'), c: (s) => Object.values(s.stars || {}).some((v) => v >= STARS) },
    { id: 'gwiazdy', n: _('Wszyscy Cię znają'), d: _('Miej co najmniej jedną gwiazdkę w 10 dzielnicach'), c: (s) => Object.keys(s.stars || {}).length >= 10 },
    { id: 'architekt', n: _('Główny architekt'), d: _('Postaw 5 różnych wieżowców z kreatora'), c: (s) => (s.wsig || []).length >= 5 },
    { id: 'szkicownik', n: _('Klient nasz pan'), d: _('Oddaj 3 wieże zaprojektowane na zamówienie'), c: (s) => (s.cnt.zamowok || 0) >= 3 },
    { id: 'przeprowadzka', n: _('Nowe horyzonty'), d: _('Załóż firmę w kolejnym mieście'), c: (s) => s.legacy.length > 0 },
  );
  function checkBadges(s) {
    if (!s.badges) s.badges = {};
    BADGES.forEach((b) => {
      if (s.badges[b.id] !== undefined || !b.c(s)) return;
      s.badges[b.id] = Math.floor(s.day); addRep(s, 1); chron(s, _f('Odznaka: {0}.', b.n));
      note(s, _f('Nowa odznaka: {0}!', b.n), 'gold'); emit('badge', { id: b.id });
    });
  }

  // ---------- pomocnicy: kierownik kadr i mechanik ----------
  // brygadzista: gdy jest wolne miejsce i budowa bez prowadzącego; najpierw najwyższy poziom, bez powtarzania cech
  function autoFore(s) {
    if (!s.auto.hire || s.fore.length >= maxFore(s) || !s.fcand.length || s.projects.filter((p) => !p.pause).length <= s.fore.length) return;
    const wages = s.workers.reduce((a, w) => a + w.wage, 0) + s.fore.reduce((a, f) => a + f.wage, 0);
    const c = s.fcand.slice().sort((a, b) => s.fore.some((f) => f.tr === a.tr) - s.fore.some((f) => f.tr === b.tr) || b.lvl - a.lvl || a.id - b.id)[0];
    if (s.cash < (wages + c.wage) * 20 + 40000) return;
    hireFore(s, c.id);
  }
  function autoCrew(s) {
    if (!s.auto.hire || s.workers.length >= maxWorkers(s) || !s.cands.length) return;
    const wages = s.workers.reduce((a, w) => a + w.wage, 0);
    if (s.cash < wages * 12 + 20000) return;
    // ile ludzi każdego fachu brakuje na prowadzonych etapach
    const need = {}, have = {};
    s.workers.forEach((w) => { have[w.trade] = (have[w.trade] || 0) + 1; });
    let want = 0;
    s.projects.forEach((p) => { if (!runs(s, p)) return; want += TYPE[p.type].cap * 0.6; activeStages(p).forEach((i) => { const t = STAGE[p.stages[i].k].trade; need[t] = (need[t] || 0) + TYPE[p.type].cap * 0.3; }); });
    if (s.workers.length >= Math.min(maxWorkers(s), Math.ceil(want))) return;
    const c = s.cands.slice().sort((a, b) => ((need[b.trade] || 0) - (have[b.trade] || 0)) - ((need[a.trade] || 0) - (have[a.trade] || 0)) || (b.skill / b.wage) - (a.skill / a.wage))[0];
    if (!c || !(need[c.trade] > (have[c.trade] || 0) - 1)) return;
    hire(s, c.id);
  }
  function autoService(s) {
    if (!s.auto.serw) return;
    let done = 0; // awarie zaczynają się poniżej 45, więc serwis musi być wcześniej; zepsutą maszynę naprawia od ręki, tak jak zrobiłby to gracz
    s.mach.forEach((m) => { const br = m.rep > s.day; if (m.cond >= 55 && !br) return; const c = serviceCost(s, m); if (s.cash < c * 2 + 5000) return; pay(s, c, 'other'); m.cond = 100; m.rep = 0; done++; note(s, br ? _f('Mechanik naprawił po awarii: {0} za {1}.', MACH[m.k].n, money(c)) : _f('Mechanik wyserwisował: {0} za {1}.', MACH[m.k].n, money(c)), ''); });
    if (done) allocMach(s);
  }

  // ---------- scenariusze: gotowy start, jeden cel i limit czasu ----------
  const here = (s, k) => !TYPE[k].city || TYPE[k].city === s.city; // budynki tylko z jednego miasta
  const allowed = (s, k) => here(s, k) && (!s.rules || !s.rules.types || s.rules.types.includes(k));
  const ownCount = (s, ts) => s.plots.filter((p) => p.own && p.st === 'built' && ts.includes(p.type)).length;
  const myIn = (s, d) => s.plots.filter((p) => p.d === d && p.st === 'built' && p.byMe).length;
  const megaProg = (s, t) => { const pl = s.plots.find((p) => p.mega === t); if (!pl) return 0; if (pl.st === 'built' && pl.byMe) return 1; const p = pl.st === 'site' && s.projects.find((x) => x.id === pl.pid); return p ? 0.1 + 0.85 * projProgress(p) : 0; };
  function boost(s, lvl, cash, crew) {
    s.level = lvl; s.xp = LEVELS[lvl]; s.cash = cash;
    for (let i = 0; i < crew; i++) { if (s.workers.length >= maxWorkers(s)) break; s.workers.push(makeWorker(s, TK[i % TK.length], 2 + rnd(s) * 1.5)); }
  }
  const SCEN = [
    { id: 'dlug', n: _('Na kredycie'), d: _('Firma po ojcu: 500 tys. zł długu w banku i pusta kasa. Spłać kredyt i odłóż milion.'), days: 730, star: [400, 560],
      goal: _('Spłać cały kredyt i miej 1 mln zł na koncie'),
      setup: (s) => { s.loan = 500000; s.cash = 100000; },
      prog: (s) => (s.loan > 0 ? 0.5 * (1 - s.loan / 500000) : 0.5 + 0.5 * clamp(s.cash / 1e6, 0, 1)), c: (s) => s.loan <= 0 && s.cash >= 1e6 },
    { id: 'domy', n: _('Tylko domy'), d: _('Specjalizujesz się w domach. Bez kredytu, tylko garaże, domy i wille. Zbuduj osiedle na wynajem.'), days: 1100, star: [650, 880],
      goal: _('Miej 6 domów lub willi na wynajem'),
      setup: (s) => { s.rules = { types: ['garaz', 'dom', 'willa'], noLoan: true }; },
      prog: (s) => ownCount(s, ['dom', 'willa']) / 6, c: (s) => ownCount(s, ['dom', 'willa']) >= 6 },
    { id: 'powodz', n: _('Po powodzi'), d: _('Rzeka zalała Nadrzecze i zostały same ruiny. Miasto liczy na Twoją firmę.'), days: 900, star: [520, 720],
      goal: _('Postaw 8 budynków w Nadrzeczu'),
      setup: (s) => { s.upg.socjal = 1; boost(s, 3, 1200000, 8); s.rep = 50; s.rules = { focus: 4 }; for (let n = 1; n <= 4; n++) openDistrict(s, n, false); s.plots.forEach((p) => { if (p.d === 4) { p.st = 'ruin'; p.vr = ri(s, 1, 9999); } }); s.offers = []; for (let i = 0; i < 3; i++) addOffer(s, pick(s, ['dom', 'willa', 'kamienica'])); },
      prog: (s) => myIn(s, 4) / 8, c: (s) => myIn(s, 4) >= 8 },
    { id: 'stadion', n: _('Wyścig o stadion'), d: _('Miasto ogłasza przetarg na stadion. Konkurencja jest silna. Wygraj go i oddaj obiekt.'), days: 700, star: [450, 580],
      goal: _('Zbuduj Stadion Miejski'),
      setup: (s) => { s.upg.biuro = 3; s.upg.socjal = 3; boost(s, 5, 12e6, 30); s.rep = 55; for (let n = 1; n < RING; n++) openDistrict(s, n, false); ['koparka', 'pompa', 'zuraw'].forEach((k) => s.mach.push({ id: s.nid++, k, cond: 100, site: 0, rep: 0 })); s.offers = []; const pl = s.plots.find((p) => p.mega === 'stadion'); addOffer(s, 'stadion', pl); },
      prog: (s) => megaProg(s, 'stadion'), c: (s) => megaProg(s, 'stadion') >= 1 },
    { id: 'zero', n: _('Od zera'), d: _('Dwóch ludzi, 80 tys. zł i zła sława po poprzednim właścicielu. Dojdź do rangi generalnego wykonawcy.'), days: 1100, star: [560, 800],
      goal: _('Awansuj na poziom 4'),
      setup: (s) => { s.cash = 80000; s.rep = 15; s.workers = s.workers.slice(0, 2); },
      prog: (s) => clamp(s.xp / LEVELS[4], 0, 1), c: (s) => s.level >= 4 },
  ];
  function startScen(s, id) {
    const S = SCEN.find((x) => x.id === id); if (!S) return;
    S.setup(s);
    s.scen = { id, start: Math.floor(s.day), days: S.days, end: '' };
    s.gdone = GOALS.map((g) => g.id); s.goal = s.gdone.length;
    s.hist = [{ d: 0, c: s.cash }];
    chron(s, _f('Scenariusz: {0}.', S.n));
  }
  function checkScen(s) {
    const sc = s.scen; if (!sc || sc.end) return;
    const S = SCEN.find((x) => x.id === sc.id), used = Math.floor(s.day) - sc.start;
    if (S.c(s)) {
      sc.end = 'win'; sc.used = used; sc.stars = used <= S.star[0] ? 3 : used <= S.star[1] ? 2 : 1;
      chron(s, _f('Scenariusz zaliczony: {0}, gwiazdki {1}.', S.n, sc.stars));
      emit('scen', { win: true, stars: sc.stars, used });
    } else if (used > S.days) {
      sc.end = 'lose'; chron(s, _f('Scenariusz nieudany: {0}.', S.n)); emit('scen', { win: false });
    }
  }
  const scenView = (s) => { const sc = s.scen; if (!sc) return null; const S = SCEN.find((x) => x.id === sc.id); return { S, sc, p: clamp(S.prog(s), 0, 1), left: Math.max(0, S.days - (Math.floor(s.day) - sc.start)) }; };

  // ---------- brygadziści ----------
  const maxFore = (s) => Math.min(5, Math.floor(s.level / 2)) + (s.level >= 12 ? 1 : 0) + (s.level >= 16 ? 1 : 0);
  const FT = Object.keys(TRAIT);
  function makeFore(s, lvl) {
    const f = rnd(s) < 0.4, has = s.fore.concat(s.fcand).map((x) => x.tr), av = FT.filter((t) => !has.includes(t));
    return { id: s.nid++, n: pick(s, f ? D.FIRST_F : D.FIRST_M) + ' ' + pick(s, D.LAST), tr: pick(s, av.length ? av : FT), lvl, xp: FXP[lvl], site: 0, pin: false, wage: 600 + 200 * lvl };
  }
  function refreshFore(s) {
    s.fcand = [];
    for (let i = 0; i < 3; i++) s.fcand.push(makeFore(s, 1 + (rnd(s) < 0.3 ? 1 : 0) + (s.level >= 6 && rnd(s) < 0.4 ? 1 : 0)));
    s.fday = s.day + 15;
  }
  function hireFore(s, id) {
    const i = s.fcand.findIndex((x) => x.id === id);
    if (i < 0) return _('Ta osoba znalazła już inną pracę.');
    if (s.fore.length >= maxFore(s)) return maxFore(s) ? _('Masz komplet brygadzistów. Kolejne miejsce dostaniesz co dwa poziomy firmy.') : _('Brygadzistów zatrudnisz od poziomu 2.');
    const f = s.fcand.splice(i, 1)[0]; s.fore.push(f); dispatch(s);
    note(s, _f('Nowe nazwisko w firmie: {0}, {1}.', f.n, Lang.lc(TRAIT[f.tr].n)), 'ok');
    return f;
  }
  function fireFore(s, id) {
    const f = s.fore.find((x) => x.id === id); if (!f) return;
    pay(s, f.wage * 10, 'lab'); s.fore = s.fore.filter((x) => x !== f); dispatch(s);
    note(s, _f('{0} żegna się z firmą. Odprawa: {1}.', f.n, money(f.wage * 10)), 'warn');
  }
  function pinFore(s, id, pid) {
    const f = s.fore.find((x) => x.id === id); if (!f) return;
    if (pid === 'auto') f.pin = false;
    else { f.pin = true; f.site = pid | 0; s.fore.forEach((x) => { if (x !== f && x.pin && x.site === f.site) x.pin = false; }); }
    dispatch(s);
  }
  // jeden brygadzista na budowę; wolni sami idą tam, gdzie ich cecha da najwięcej
  function assignFore(s) {
    const busy = {};
    const at = (f) => s.projects.find((p) => p.id === f.site);
    s.fore.forEach((f) => { if (!at(f)) { f.pin = false; f.site = 0; } if (f.pin) busy[f.site] = 1; });
    // kto już prowadzi budowę, ten na niej zostaje, chyba że jest wstrzymana albo pojawiła się ważniejsza
    s.fore.forEach((f) => { if (f.pin || !f.site) return; if (busy[f.site] || at(f).pause) f.site = 0; else busy[f.site] = 1; });
    const pr = s.projects.filter((p) => runs(s, p));
    s.fore.forEach((f) => { if (f.pin || !f.site) return; const me = at(f).prio; if (pr.some((p) => !busy[p.id] && p.prio > me) && !s.fore.some((x) => !x.site)) { busy[f.site] = 0; f.site = 0; } });
    s.fore.filter((f) => !f.pin && !f.site).sort((a, b) => b.lvl - a.lvl || a.id - b.id).forEach((f) => {
      const T = TRAIT[f.tr]; let best = null, bs = 0;
      pr.forEach((p) => {
        if (busy[p.id]) return;
        const w = 1 + (0.5 + p.prio * 0.5) * p.stages.reduce((a, x) => a + (!T.st || T.st.includes(x.k) ? 1 : 0.15) * x.work * (1 - x.done), 0);
        if (w > bs) { bs = w; best = p; }
      });
      if (best) { f.site = best.id; busy[best.id] = 1; }
    });
  }
  const foreAt = (s, p) => s.fore.find((f) => f.site === p.id) || null;
  // liczby po uwzględnieniu poziomu; ujemne strony cechy nie rosną
  function foreFx(f) {
    const T = TRAIT[f.tr], m = 1 + 0.15 * (f.lvl - 1), up = (v) => (v > 0 ? v * m : v || 0);
    return { sp: 0.05 + up(T.sp), st: T.st || [], sb: up(T.sb), q: up(T.q), mat: up(T.mat), mor: up(T.mor), safe: Math.min(0.8, up(T.safe)), wx: Math.min(1, up(T.wx)), learn: up(T.learn) };
  }
  function foreTxt(f) {
    const x = foreFx(f), o = [], pc = (v) => (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 100)) + '%';
    o.push(_f('tempo {0}', pc(x.sp)));
    if (x.sb) o.push(x.st.filter((k) => k !== 'rozb').map((k) => Lang.lc(STAGE[k].n)).join(' ' + _('oraz') + ' ') + ' ' + pc(x.sb));
    if (x.q) o.push(_f('jakość {0}', (x.q > 0 ? '+' : '−') + Math.abs(Math.round(x.q))));
    if (x.mat) o.push(_f('zużycie materiałów −{0}%', Math.round(x.mat * 100)));
    if (x.mor) o.push(_('morale rośnie'));
    if (x.safe) o.push(_f('wypadki −{0}%', Math.round(x.safe * 100)));
    if (x.wx) o.push(_('zła pogoda prawie nie szkodzi'));
    if (x.learn) o.push(_f('ekipa uczy się {0} raza szybciej', Lang.num(Math.round((1 + x.learn) * 10) / 10, 1)));
    return o.join(', ');
  }
  function foreXp(s, p, v) {
    const f = foreAt(s, p); if (!f) return null;
    f.xp += v;
    while (f.lvl < 5 && f.xp >= FXP[f.lvl + 1]) {
      f.lvl++; f.wage += 200; note(s, _f('{0} awansuje na {1}. poziom brygadzisty.', f.n, f.lvl), 'gold');
      if (f.lvl === 5) chron(s, _f('{0} osiąga mistrzowski, 5. poziom brygadzisty.', f.n));
    }
    return f;
  }

  // ---------- wyzwania miesięczne ----------
  // liczba z rzeczownikiem w dobrej formie: p = trzy formy polskie, e i d = dwie angielskie i niemieckie
  const pln = (n, p, e, d) => n + ' ' + Lang.plural(n, p, e, d);
  // budowy, które mają szansę skończyć się w tym miesiącu
  const soon = (s, own) => s.projects.filter((p) => !p.pause && (own || !p.own) && remainWork(p) / (TYPE[p.type].cap * 0.5) < 24).length;
  const rich = (s, k) => s.level >= 2 && s.cash > k * s.level;
  // t: treść, k: licznik, n: ile trzeba (0 = wyzwanie teraz nie ma sensu), w: waga nagrody, end: rozliczane na koniec miesiąca
  const CH = {
    oddaj: { t: (c) => _f('Oddaj {0}', pln(c.n, ['budynek', 'budynki', 'budynków'], ['building', 'buildings'], ['Gebäude', 'Gebäude'])), k: 'oddaj', w: 1.2, n: (s) => Math.min(4, soon(s, true)) }, // i18n-skip odmiana
    termin: { t: (c) => _f('Oddaj w terminie {0}', pln(c.n, ['zlecenie', 'zlecenia', 'zleceń'], ['job', 'jobs'], ['Auftrag', 'Aufträge'])), k: 'termin', w: 1.3, n: (s) => Math.min(3, soon(s)) }, // i18n-skip odmiana
    jakosc: { t: () => _('Oddaj budynek z jakością co najmniej 80'), k: 'q80', w: 1.4, n: (s) => (soon(s, true) && (s.bestQ || 0) >= 74 && (s.bestQ || 0) < 90 ? 1 : 0) },
    umowy: { t: (c) => _f('Podpisz {0}', pln(c.n, ['umowę', 'umowy', 'umów'], ['contract', 'contracts'], ['Vertrag', 'Verträge'])), k: 'umowa', w: 0.8, n: (s) => Math.min(3, maxProjects(s) - s.projects.length) }, // i18n-skip odmiana
    etapy: { t: (c) => _f('Ukończ {0} na budowach', pln(c.n, ['etap', 'etapy', 'etapów'], ['stage', 'stages'], ['Bauabschnitt', 'Bauabschnitte'])), k: 'etap', w: 1, n: (s) => (s.projects.length ? Math.min(12, 1 + s.projects.length * 2) : 0) }, // i18n-skip odmiana
    przetarg: { t: () => _('Wygraj przetarg'), k: 'przetarg', w: 1.8, n: (s) => (s.offers.some((o) => o.tender && !TYPE[o.type].mega) ? 1 : 0) },
    wlasna: { t: () => _('Zacznij budowę na własny rachunek'), k: 'wlasna', w: 1, n: (s) => (rich(s, 400000) && freePlots(s).length > 1 ? 1 : 0) },
    sasiad: { t: () => _('Zacznij własną budowę w miejscu z premią za sąsiedztwo +8%'), k: 'sasiad', w: 1.4, n: (s) => (s.level >= 3 && rich(s, 500000) && freePlots(s).slice(0, 20).some((p) => Object.keys(TYPE).some((k) => !TYPE[k].tender && !TYPE[k].mega && TYPE[k].lvl <= s.level && allowed(s, k) && hood(s, p, k).f >= 1.08)) ? 1 : 0) },
    dzielnica: { t: (c) => _f('Zacznij budowę w dzielnicy {0}', DIST[c.d].n), k: (c) => 'dz' + c.d, w: 1.1, n: (s) => (rich(s, 400000) && s.projects.length < maxProjects(s) ? 1 : 0),
      d: (s) => { const f = {}; freePlots(s).forEach((p) => { if (p.d !== 'own') f[p.d] = (f[p.d] || 0) + 1; }); const l = Object.keys(f).filter((d) => f[d] >= 2); return l.length ? +pick(s, l) : -1; } },
    remont: { t: (c) => _f('Wyremontuj {0}', pln(c.n, ['własny budynek', 'własne budynki', 'własnych budynków'], ['own building', 'own buildings'], ['eigenes Gebäude', 'eigene Gebäude'])), k: 'remont', w: 0.8, n: (s) => Math.min(2, s.plots.filter((p) => p.own && p.st === 'built' && p.q < 88).length) }, // i18n-skip odmiana
    ulepsz: { t: (c) => _f('Dodaj {0} do własnych budynków', pln(c.n, ['ulepszenie', 'ulepszenia', 'ulepszeń'], ['upgrade', 'upgrades'], ['Upgrade', 'Upgrades'])), k: 'ulepsz', w: 1, n: (s) => (s.level >= 3 ? Math.min(3, s.plots.reduce((a, p) => a + impLeft(s, p).length, 0)) : 0) }, // i18n-skip odmiana
    grunt: { t: () => _('Kup działkę na zapas'), k: 'grunt', w: 0.8, n: (s) => (rich(s, 400000) && freePlots(s).length > 3 ? 1 : 0) },
    ekipa: { t: (c) => _f('Zatrudnij {0}', pln(c.n, ['osobę', 'osoby', 'osób'], ['person', 'people'], ['Person', 'Personen'])), k: 'ludzie', w: 0.7, n: (s) => (s.workers.length < maxWorkers(s) - 1 ? 2 : 0) }, // i18n-skip odmiana
    spokoj: { t: () => _('Miesiąc bez wypadku na budowie'), k: 'wypadek', w: 1, end: true, n: (s) => (s.workers.length >= 8 && s.projects.length ? 1 : 0) },
    obrot: { t: (c) => _f('Zbierz {0} przychodu', money(c.n)), k: 'przychod', w: 1.3, n: (s) => { const m = s.months.slice(-3); return m.length < 2 ? 0 : round(m.reduce((a, x) => a + x.inc, 0) / m.length * 1.1, 10000); } },
  };
  const chVal = (s, c) => (c.k === 'przychod' ? s.totals.inc : s.cnt[c.k] || 0) - c.b;
  const daysLeft = (day) => { const a = dateOf(day); return Math.round((Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 1) - a.getTime()) / 864e5); };
  function newChal(s) {
    const old = s.chal ? s.chal.list.map((c) => c.id) : [], av = [], list = [];
    for (const id in CH) { if (old.includes(id)) continue; const n = CH[id].n(s); if (n > 0) av.push({ id, n }); }
    while (list.length < 3 && av.length) {
      const x = av.splice(Math.floor(rnd(s) * av.length), 1)[0], H = CH[x.id], c = { id: x.id, n: x.n, ok: 0, b: 0 };
      if (H.d) { c.d = H.d(s); if (c.d < 0) continue; }
      c.k = typeof H.k === 'function' ? H.k(c) : H.k; c.b = chVal(s, c);
      c.r = round(5000 * pw(s.level) * H.w, 1000); list.push(c);
    }
    s.chal = { until: Math.floor(s.day) + daysLeft(s.day), list, all: 0 };
    if (list.length) note(s, _f('Nowe wyzwania na {0}. Lista jest w karcie celu.', dateOf(s.day).toLocaleDateString(Lang.loc, { month: 'long', timeZone: 'UTC' })), 'gold');
  }
  function chalWin(s, c) {
    c.ok = 1; earn(s, c.r); addRep(s, 0.5); addXp(s, Math.round(4 * Math.pow(s.level, 1.5)));
    note(s, _f('Wyzwanie wykonane: {0}. Nagroda {1}.', CH[c.id].t(c), money(c.r)), 'gold'); emit('goal', {});
    const L = s.chal.list;
    if (L.length === 3 && L.every((x) => x.ok) && !s.chal.all) {
      const r = L.reduce((a, x) => a + x.r, 0);
      s.chal.all = 1; earn(s, r); addRep(s, 2); count(s, 'komplet');
      note(s, _f('Komplet wyzwań! Dodatkowa premia {0} i renoma +2.', money(r)), 'gold', { big: true });
    }
  }
  function checkChal(s) { if (s.chal) s.chal.list.forEach((c) => { if (!c.ok && !CH[c.id].end && chVal(s, c) >= c.n) chalWin(s, c); }); }
  function dailyChal(s) {
    if (s.scen && !s.scen.end) return; // scenariusze mają własny cel
    if (s.chal && s.day >= s.chal.until) {
      s.chal.list.forEach((c) => { if (!c.ok && CH[c.id].end && chVal(s, c) < c.n) chalWin(s, c); });
      newChal(s);
    } else if (!s.chal && s.done >= 1 && daysLeft(s.day) >= 15) newChal(s);
  }
  // widok dla interfejsu
  function chalView(s) {
    if (!s.chal || !s.chal.list.length || (s.scen && !s.scen.end)) return null;
    const L = s.chal.list;
    return {
      left: Math.max(0, Math.ceil(s.chal.until - s.day)), all: s.chal.all, bonus: L.length === 3 ? L.reduce((a, x) => a + x.r, 0) : 0,
      list: L.map((c) => { const H = CH[c.id], v = chVal(s, c); return { t: H.t(c), r: c.r, ok: !!c.ok, fail: !!H.end && v >= c.n && !c.ok, n: c.n, v: H.end ? 0 : clamp(v, 0, c.n), end: !!H.end, big: c.k === 'przychod' }; }),
    };
  }

  // ---------- rywal: licytacje, zakłady, podbieranie ludzi ----------
  const boss = (s) => (s.nem ? BOSS[s.nem.b] : null);
  const NEWF = ['Feniks-Bud', 'Rewanż-Bud', 'Drugi Oddech', 'Nowy Start']; // i18n-skip nazwy firm
  function nemesis(s) {
    if (s.event) return;
    if (!s.nem) {
      if (s.level < 3 || s.day < (s.nemDay || 0)) return;
      const act = activeFirms(s); let i = BOSS.findIndex((b, k) => act.includes(b.f) && !(s.exb || []).includes(k)), f = '';
      if (i >= 0) f = BOSS[i].f;
      else if (!act.length && s.gdone.includes('monopol')) {
        // cała konkurencja przejęta: dawny rywal wraca z nową firmą
        const n = (s.newf || []).length; i = Math.floor(rnd(s) * BOSS.length);
        f = NEWF[n % 4] + (n > 3 ? ' ' + (Math.floor(n / 4) + 1) : ''); s.newf = (s.newf || []).concat(f);
      } else return;
      const back = (s.exb || []).includes(i); s.exb = (s.exb || []).concat(i);
      s.nem = { b: i, f, w: 0, l: 0, next: s.day + 12, auc: s.day, bet: null };
      chron(s, _f('Nowy rywal: {0}, {1}.', BOSS[i].n, f)); emit('boss', { back });
      return;
    }
    const N = s.nem;
    if (N.bet || s.day < N.next) return;
    // zakład: kto pierwszy skończy taki sam budynek
    const c = s.projects.filter((p) => !p.pause && !TYPE[p.type].mega && !TYPE[p.type].wie && projProgress(p) < 0.35);
    if (!c.length || s.rivals.length > 5 || freePlots(s).length < 2 || s.cash < 40000) { N.next = s.day + 4; return; }
    const p = pick(s, c); N.next = s.day + ri(s, 40, 65);
    s.event = { id: 'zaklad', pid: p.id, wid: 0, stake: round(clamp(estimate(p.type).total * 0.07, 8000, s.cash * 0.25), 1000) };
    emit('event', {});
  }
  function startBet(s) {
    const e = s.event, p = s.projects.find((x) => x.id === e.pid), av = freePlots(s);
    if (!s.nem || !p || !av.length) return false;
    const r = startRival(s, pick(s, av), p.type, s.nem.f), days = remainWork(p) / (TYPE[p.type].cap * 0.46) * rr(s, 0.8, 1.1) + 3;
    r.rate = r.stages.reduce((a, x) => a + x.work, 0) / days / 0.93; r.bet = 1;
    s.nem.bet = { pid: p.id, rid: r.id, stake: e.stake, type: p.type };
    return true;
  }
  function endBet(s, win, late) {
    const b = s.nem && s.nem.bet; if (!b) return;
    const B = boss(s), r = s.rivals.find((x) => x.id === b.rid); s.nem.bet = null; if (r) r.bet = 0;
    if (win) {
      s.nem.l++; earn(s, b.stake); addRep(s, 2); count(s, 'zaklad');
      chron(s, _f('Wygrany zakład ({0}): {1}.', TYPE[b.type].n, money(b.stake)));
      note(s, _f('Zakład wygrany! {0} płaci {1}.', B.n, money(b.stake)), 'gold', { big: true });
    } else {
      s.nem.w++; pay(s, b.stake, 'other'); addRep(s, -1);
      chron(s, _f('Przegrany zakład ({0}).', TYPE[b.type].n));
      note(s, late ? _f('Zakład przegrany. Firma {0} była szybsza. Płacisz {1}.', s.nem.f, money(b.stake)) : _f('Zakład przegrany. Płacisz {0}.', money(b.stake)), 'bad');
    }
    emit('bet', { win });
  }
  const betView = (s) => {
    const b = s.nem && s.nem.bet; if (!b) return null;
    const p = s.projects.find((x) => x.id === b.pid), r = s.rivals.find((x) => x.id === b.rid);
    return p && r ? { p, r, me: projProgress(p), he: progOf(r), stake: b.stake, B: boss(s), type: b.type } : null;
  };
  // działka, na którą ma ochotę także rywal
  function contest(s, pl, type) {
    const N = s.nem;
    if (!N || s.event || s.level < 3 || s.day < N.auc || pl.mega || rnd(s) > 0.4) return false;
    N.auc = s.day + ri(s, 25, 45);
    s.event = { id: 'licytacja', pid: 0, wid: 0, lot: pl.id, build: type, base: landCost(s, pl, type), max: rr(s, 1, 1.4) };
    emit('event', {});
    return true;
  }
  function auction(s, k) {
    const e = s.event, pl = lot(s), B = boss(s); if (!pl || !B || !isFree(pl)) return _('Temat upadł.');
    const c = round(e.base * k, 1000);
    if (k && s.cash < c) return _('Zabrakło gotówki na taką ofertę. Działka zostaje na sprzedaż.');
    s.offers = s.offers.filter((o) => o.plot !== pl.id);
    if (k && k >= e.max) {
      pay(s, c, 'other'); pl.land = true; pl.paid = c; pl.ulg = ''; if (e.build) setUlg(s, pl, e.build); s.landDone = true; s.nem.l++; count(s, 'grunt'); emit('plot', { plot: pl.id });
      let m = _f('Działka jest Twoja za {0}. {1} trzaska drzwiami.', money(c), B.n);
      if (e.build) { const r = buildOwn(s, pl.id, e.build); m += ' ' + (typeof r === 'string' ? r : _f('Ekipa zaczyna: {0}.', Lang.lc(TYPE[e.build].n))); }
      return m;
    }
    s.nem.w++;
    const ty = (DIST[pl.d || 0].types || ['dom', 'kamienica', 'pawilon', 'blok']).filter((x) => TYPE[x].lvl <= s.level && here(s, x));
    startRival(s, pl, ty.length ? pick(s, ty) : 'dom', s.nem.f);
    return (k ? _f('{0} daje jeszcze więcej i bierze działkę.', B.n) : _f('{0} kupuje działkę bez walki.', B.n)) + ' ' + _('Koparki już jadą.');
  }

  // ---------- nowe miasto po wygranej ----------
  const canMove = (s) => !!s.won || s.level >= 7;
  // stan firmy w kolejnym mieście; stara gra zostaje nietknięta
  function moveTo(s, city, pk, seed) {
    if (!canMove(s) || !CITY[city] || !PERK[pk]) return null;
    const perks = Object.assign({}, s.perks); perks[pk] = (perks[pk] || 0) + 1;
    const legacy = s.legacy.concat({ city: s.city, v: companyValue(s), done: s.done, day: Math.floor(s.day) });
    const n = create({ seed, diff: s.diff, name: s.name, city, perks, legacy }); if (s.proj) n.proj = s.proj.slice();
    legacy.forEach((l) => chron(n, _f('Wcześniej: {0}, oddane budynki: {1}, wartość firmy {2}.', CITY[l.city].n, l.done, money(l.v))));
    return n;
  }

  // ---------- ekipa ----------
  function hire(s, id) {
    const i = s.cands.findIndex((c) => c.id === id);
    if (i < 0) return _('Kandydat zrezygnował.');
    if (s.workers.length >= maxWorkers(s)) return _('Brak miejsc. Rozbuduj zaplecze socjalne.');
    const w = s.cands.splice(i, 1)[0];
    w.since = s.day; s.workers.push(w); count(s, 'ludzie');
    dispatch(s);
    note(s, _f('Zatrudniono: {0} ({1}).', w.n, Lang.lc(TRADE[w.trade].n)), 'ok');
    return w;
  }
  function fire(s, id) {
    const w = s.workers.find((x) => x.id === id);
    if (!w) return;
    pay(s, w.wage * 5, 'lab');
    s.workers = s.workers.filter((x) => x !== w);
    s.workers.forEach((x) => { x.morale = clamp(x.morale - 3, 0, 100); });
    dispatch(s);
    note(s, _f('{0} odchodzi z firmy. Odprawa: {1}.', w.n, money(w.wage * 5)), 'warn');
  }
  function bonus(s) {
    const c = s.workers.length * 350;
    if (s.cash < c) return _('Brakuje pieniędzy na premię.');
    if (s.bonusDay > s.day) return _('Premia była niedawno. Poczekaj kilka dni.');
    pay(s, c, 'lab'); s.bonusDay = s.day + 7;
    s.workers.forEach((w) => { w.morale = clamp(w.morale + 14, 0, 100); });
    note(s, _('Premia wypłacona. Ekipa zadowolona.'), 'ok');
    return true;
  }
  function pin(s, wid, pid) {
    const w = s.workers.find((x) => x.id === wid);
    if (!w) return;
    if (pid === 'auto') { w.pin = false; } else { w.pin = true; w.site = pid | 0; }
    dispatch(s);
  }

  function dispatch(s) {
    assignFore(s);
    const pr = s.projects.filter((p) => runs(s, p));
    const ids = new Set(s.projects.map((p) => p.id));
    const cnt = {};
    s.projects.forEach((p) => { cnt[p.id] = 0; });
    s.workers.forEach((w) => {
      if (w.pin && w.site && !ids.has(w.site)) { w.pin = false; w.site = 0; }
      if (!w.pin) w.site = 0;
      if (w.site && cnt[w.site] !== undefined) cnt[w.site]++;
    });
    const urg = (p) => {
      const left = Math.max(1, p.deadline - s.day);
      return (p.prio === 2 ? 100 : p.prio === 0 ? -100 : 0) + remainWork(p) / (TYPE[p.type].cap * left) * 10;
    };
    pr.sort((a, b) => urg(b) - urg(a));
    const need = new Map();
    pr.forEach((p) => {
      const t = {};
      activeStages(p).forEach((i) => { t[STAGE[p.stages[i].k].trade] = 1; });
      need.set(p, t);
    });
    let pool = s.workers.filter((w) => !w.pin && !w.sick);
    pool.sort((a, b) => b.skill - a.skill);
    const give = (w, p) => { w.site = p.id; cnt[p.id]++; pool = pool.filter((x) => x !== w); };
    // najpierw fachowcy do swoich etapów, po kolei na każdą budowę
    for (let go = true; go;) {
      go = false;
      for (const p of pr) {
        const n = p.prio === 2 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          if (cnt[p.id] >= TYPE[p.type].cap) break;
          const w = pool.find((x) => need.get(p)[x.trade]);
          if (w) { give(w, p); go = true; }
        }
      }
    }
    // reszta jako pomocnicy
    while (pool.length) {
      let best = null, bs = 1;
      pr.forEach((p) => { const f = cnt[p.id] / TYPE[p.type].cap - (p.prio - 1) * 0.3; if (cnt[p.id] < TYPE[p.type].cap && f < bs) { bs = f; best = p; } });
      if (!best) break;
      give(pool[0], best);
    }
    allocMach(s);
  }

  function allocMach(s) {
    const free = {};
    s.mach.forEach((m) => { m.site = 0; if (m.cond > 8 && !(m.rep > s.day)) (free[m.k] = free[m.k] || []).push(m); });
    s.projects.slice().sort((a, b) => b.prio - a.prio || a.deadline - b.deadline).forEach((p) => {
      p.rented = []; p.machs = [];
      if (!runs(s, p)) return;
      const crew = s.workers.some((w) => w.site === p.id && !w.sick);
      if (!crew) return;
      const seen = {};
      activeStages(p).forEach((i) => {
        const k = needMach(p.type, p.stages[i].k);
        if (!k || seen[k]) return;
        seen[k] = 1;
        const own = (free[k] || []).shift();
        if (own) { own.site = p.id; p.machs.push(k); } else { p.rented.push(k); p.machs.push(k); }
      });
    });
  }

  // ---------- materiały ----------
  const deliv = (s) => { const d = s.mach.some((m) => m.k === 'tir' && m.cond > 8) ? { c: 250, t: 0.5 } : { c: 900, t: 1 }; return megaBuilt(s, 'dworzec') ? { c: d.c / 2, t: d.t / 2 } : d; };
  const disc = (s, k, q) => { const v = q * MAT[k].p; return v > 150000 ? 0.94 : v > 50000 ? 0.97 : 1; };
  function order(s, k, q, direct) {
    q = Math.max(0.1, Math.round(q * 10) / 10);
    const d = deliv(s), c = q * s.price[k] * disc(s, k, q) * (direct ? 1.07 : 1) + d.c;
    if (!direct) {
      if (stockVol(s) + q * MAT[k].vol > capacity(s) + 0.01) { const f = Math.floor(Math.max(0, capacity(s) - stockVol(s)) / MAT[k].vol * 10) / 10; return f >= 0.1 ? _f('Magazyn tego nie pomieści. Zmieści się jeszcze {0} {1}.', Lang.num(f, 1), MAT[k].u) : _('Magazyn tego nie pomieści. Rozbuduj go w zakładce Firma.'); }
      if (s.cash < c) return _('Brakuje pieniędzy na zamówienie.');
    }
    pay(s, c, 'mat');
    s.orders.push({ k, q, at: s.day + d.t, direct: direct || 0 });
    emit('truck', { plot: direct ? s.projects.find((p) => p.id === direct).plot : -1 });
    return c;
  }
  // sprzedaje tylko to, czego nie potrzebują prowadzone budowy, za 70% ceny
  const surplus = (s, k) => Math.max(0, Math.floor((s.stock[k] - demand(s)[k]) * 10) / 10);
  const sellValue = (s, k) => surplus(s, k) * s.price[k] * 0.7;
  function sellMat(s, k) {
    const q = surplus(s, k); if (q < 1) return _('Nie masz nadwyżki: wszystko pójdzie na budowy.');
    const v = sellValue(s, k); s.stock[k] = Math.max(0, s.stock[k] - q); earn(s, v);
    note(s, _f('Sprzedano nadwyżkę: {0}, {1} {2} za {3}.', Lang.lc(MAT[k].n), Lang.num(q, 1), MAT[k].u, money(v)), 'ok');
    return true;
  }
  // ile materiału brakuje na wszystkie prowadzone budowy
  function demand(s) {
    const d = {}; MK.forEach((k) => { d[k] = 0; });
    s.projects.forEach((p) => p.stages.forEach((st) => { for (const k in st.mat) d[k] += st.mat[k] * (1 - st.done); }));
    return d;
  }
  const incoming = (s, k) => s.orders.reduce((a, o) => a + (o.k === k ? o.q : 0), 0);
  function autoBuy(s) {
    if (!s.auto.mat) return;
    // zapas na około 3 dni pracy każdej budowy, kupowany z dopłatą za dostawę prosto na plac
    const want = {}, who = {};
    s.projects.forEach((p) => {
      if (!runs(s, p)) return;
      const crew = s.workers.filter((w) => w.site === p.id && !w.sick).length;
      if (!crew) return;
      activeStages(p).forEach((i) => {
        const st = p.stages[i], left = 1 - st.done, f = Math.min(left, 3.2 * crew * 1.15 / st.work);
        for (const k in st.mat) { want[k] = (want[k] || 0) + st.mat[k] * f; who[k] = p.id; }
      });
    });
    for (const k in want) {
      const miss = want[k] - s.stock[k] - incoming(s, k);
      if (miss > want[k] * 0.35 || (miss > 0.05 && s.stock[k] + incoming(s, k) < want[k] * 0.34)) {
        if (s.cash > debtFloor(s) * 0.8) order(s, k, miss, who[k]);
      }
    }
  }

  // ---------- sprzęt, rozwój, bank ----------
  function buyMach(s, k) {
    const c = MACH[k].buy;
    if (s.cash < c) return _('Brakuje pieniędzy.');
    pay(s, c, 'other');
    s.mach.push({ id: s.nid++, k, cond: 100, site: 0, rep: 0 });
    allocMach(s); emit('mach', {});
    note(s, _f('Kupiono: {0}.', MACH[k].n), 'ok');
    return true;
  }
  const machValue = (m) => round(MACH[m.k].buy * (0.25 + 0.4 * m.cond / 100), 500);
  const serviceCost = (s, m) => round(MACH[m.k].buy * 0.1 * (1 - m.cond / 100) * (1 - Math.min(0.75, 0.2 * s.upg.warsztat)) * (1 - 0.15 * Math.min(2, ownCount(s, ['warsztat']))) + 300, 50);
  function sellMach(s, id) {
    const m = s.mach.find((x) => x.id === id); if (!m) return;
    earn(s, machValue(m)); s.mach = s.mach.filter((x) => x !== m);
    allocMach(s); emit('mach', {});
    note(s, _f('Sprzedano: {0}.', MACH[m.k].n), 'ok');
  }
  function service(s, id) {
    const m = s.mach.find((x) => x.id === id); if (!m) return;
    const c = serviceCost(s, m);
    if (s.cash < c) return _('Brakuje pieniędzy na serwis.');
    pay(s, c, 'other'); m.cond = 100; m.rep = 0; allocMach(s);
    note(s, _f('{0} po serwisie jak nowa.', MACH[m.k].n), 'ok');
    return true;
  }
  function upgrade(s, k) {
    const l = s.upg[k], c = UPG[k].cost[l];
    if (c === undefined) return _('Maksymalny poziom.');
    if (s.level < Math.min(MAXL, l + 1)) return _f('Wymaga poziomu firmy {0}.', Math.min(MAXL, l + 1));
    if (s.cash < c) return _('Brakuje pieniędzy.');
    pay(s, c, 'other'); s.upg[k]++; emit('hq', {});
    note(s, _f('{0}: poziom {1}.', UPG[k].n, s.upg[k]), 'ok');
    return true;
  }
  // premia od sponsora za obejrzaną reklamę (tylko aplikacja na Androida): rośnie z poziomem, raz na 5 dni gry
  const sponsorAmt = (s) => round(15000 * Math.min(pw(Math.max(1, s.level)), Math.pow(s.level, 1.7)), 1000);
  const sponsorIn = (s) => Math.max(0, Math.ceil((s.spDay || 0) - s.day));
  function sponsor(s) {
    if (sponsorIn(s) > 0) return _f('Sponsor wróci za {0}.', Lang.days(sponsorIn(s)));
    const v = sponsorAmt(s); s.spDay = s.day + 5; earn(s, v);
    note(s, _f('Sponsor dorzucił {0}.', money(v)), 'gold');
    return true;
  }
  function borrow(s, v) {
    if (s.rules && s.rules.noLoan) return _('W tym scenariuszu bank nie udziela kredytów.');
    if (s.loan + v > creditLimit(s)) return _('Bank nie da więcej.');
    s.loan += v; s.cash += v; emit('cash', { v });
    note(s, _f('Kredyt {0} na koncie.', money(v)), 'ok'); return true;
  }
  function repay(s, v) {
    v = Math.min(v, s.loan, Math.max(0, s.cash));
    if (v <= 0) return _('Nie ma czego lub z czego spłacić.');
    s.loan -= v; s.cash -= v;
    note(s, _f('Spłacono {0} kredytu.', money(v)), 'ok'); return true;
  }

  // ---------- zakończenie budowy ----------
  function finish(s, p) {
    const T = TYPE[p.type], pl = s.plots[p.plot];
    const q = Math.min(100, p.qw ? p.q / p.qw : 60);
    const late = Math.max(0, Math.ceil(s.day - p.deadline));
    s.projects = s.projects.filter((x) => x !== p);
    Object.assign(pl, { st: 'built', type: p.type, vr: p.vr, q, day: Math.floor(s.day), own: p.own, pid: 0, ruin: 0, byMe: true, land: false, firm: '', imp: null });
    const fm = foreXp(s, p, TYPE[p.type].lvl); count(s, 'oddaj'); if (!p.own && !late) count(s, 'termin'); if (q >= 80) count(s, 'q80');
    if (s.nem && s.nem.bet && s.nem.bet.pid === p.id) endBet(s, true);
    s.done++; s.built[p.type] = (s.built[p.type] || 0) + 1; askBuilt(s, pl);
    const r = { type: p.type, plot: p.plot, q, late, own: p.own, days: Math.ceil(s.day - p.start), cost: p.cost, fore: fm ? fm.n : '' };
    if (p.own) {
      r.pen = 0; r.bon = 0; r.value = ownValue(s, pl);
      r.profit = r.value - p.cost.mat - p.cost.lab - p.cost.rent - p.cost.other;
      addRep(s, 1.5 + T.lvl * 0.4);
    } else {
      r.pen = round(Math.min(0.35, late * 0.008) * p.price, 100);
      r.bon = late ? 0 : round(q >= 88 ? p.price * 0.04 : q >= 80 ? p.price * 0.02 : 0, 100);
      const last = p.price - p.paid - r.pen + r.bon;
      earn(s, last); p.paid += last; r.last = last; r.price = p.price;
      r.profit = p.paid - p.cost.mat - p.cost.lab - p.cost.rent - p.cost.other;
      addRep(s, (q - 62) / 9 * (0.8 + T.lvl * 0.15) - Math.min(9, late * 0.45) + (late ? 0 : 1.2));
    }
    if (!p.own) {
      s.onTime = late ? 0 : (s.onTime || 0) + 1;
      if (!late && q >= 82 && p.client && !(s.fans || []).includes(p.client) && !T.tender) { s.fans = (s.fans || []).concat(p.client).slice(-8); r.fan = p.client; }
    }
    if (p.type === 'filharmonia' && q >= 85) addRep(s, 5);
    if (T.wie) {
      count(s, 'wieza'); if (!p.own) count(s, 'zamowok'); addRep(s, T.oc / 25);
      s.wsig = s.wsig || []; if (!s.wsig.includes(T.sig)) s.wsig.push(T.sig);
      if (T.N > (s.rekord || 0)) { if (s.rekord) { addRep(s, 2); note(s, _f('Nowy rekord wysokości: {0}, pięter: {1}. Całe miasto patrzy w górę.', T.n, T.N), 'gold'); } s.rekord = T.N; }
    }
    s.bestQ = Math.max(s.bestQ || 0, q);
    const mo = dateOf(s.day).getUTCMonth(); if (mo === 11 || mo <= 1) s.winter = true;
    if (s.built[p.type] === 1) chron(s, _f('Pierwszy w historii firmy: {0}.', Lang.lc(T.n)));
    r.rep = Math.round(s.rep);
    r.xp = Math.round(T.xp * clamp(q / 78, 0.6, 1.2) * (late > 10 ? 0.75 : 1) * (p.own ? 0.8 : 1));
    addXp(s, r.xp);
    s.workers.forEach((w) => { if (w.site === p.id) w.morale = clamp(w.morale + 5, 0, 100); });
    emit('done', { r });
    s.log.unshift({ d: Math.floor(s.day), m: _f('Oddano: {0}. Wynik {1}.', T.n, money(r.profit)), k: r.profit >= 0 ? 'gold' : 'bad' });
    if (p.type === 'wiezowiec' && !s.won) { s.won = true; emit('win', {}); }
    if (T.mega) { chron(s, _f('Wielka inwestycja: {0}.', T.n)); addRep(s, p.type === 'stadion' ? 8 : 5); note(s, _f('Wielka inwestycja gotowa: {0}! {1}.', T.n, T.eff), 'gold', { big: true }); }
    dispatch(s);
  }
  function cancel(s, p, byClient) {
    const pl = s.plots[p.plot];
    s.projects = s.projects.filter((x) => x !== p);
    if (s.nem && s.nem.bet && s.nem.bet.pid === p.id) endBet(s, false);
    pl.st = 'ruin'; pl.vr = p.vr; pl.pid = 0; pl.type = null;
    if (!p.own) { const c = p.price * 0.1; pay(s, c, 'other'); addRep(s, -10); note(s, byClient ? _f('Klient zerwał umowę: {0}. Kara {1}.', TYPE[p.type].n, money(c)) : _f('Zerwano umowę: {0}. Kara {1}.', TYPE[p.type].n, money(c)), 'bad', { big: true }); }
    else note(s, _('Inwestycja porzucona.'), 'warn');
    emit('site', { id: 0, plot: p.plot });
    dispatch(s);
  }

  // ---------- zdarzenia losowe ----------
  const site = (s) => s.projects.find((p) => p.id === s.event.pid);
  // losowy wynik meczu: r > 0 wygrana, 0 remis, r < 0 porażka; pierwsze bramki są naszej drużyny
  function matchScore(s) {
    const q = rnd(s), low = ri(s, 0, 3), up = low + ri(s, 1, 3);
    return q < 0.45 ? { r: 1, t: up + ':' + low } : q < 0.7 ? { r: 0, t: low + ':' + low } : { r: -1, t: low + ':' + up };
  }
  const EVENTS = {
    pip: { w: 1.2, c: (s) => s.projects.length, t: _('Kontrola inspekcji pracy'),
      x: () => _('Na placu stoi inspektor z teczką i prosi o dokumenty BHP.'),
      o: [[_('Wpuść i pokaż papiery'), (s) => { if (rnd(s) < 0.4 + s.upg.bhp * 0.2) { addRep(s, 2); return _('Wszystko w porządku. Inspektor pochwalił kaski.'); } const f = 3000 + 3500 * s.level; pay(s, f, 'other'); return _f('Brak barierek i dwóch szkoleń. Mandat {0}.', money(f)); }],
        [_('Wstrzymaj prace i posprzątaj'), (s) => { s.projects.forEach((p) => { p.halt = Math.max(p.halt, s.day + 1); }); addRep(s, 1); return _('Dzień przestoju, ale kontrola bez uwag.'); }]] },
    kradziez: { w: 1, c: (s) => stockVol(s) > 25, t: _('Nocna kradzież'),
      x: () => _('Ktoś przeciął siatkę i buszował w magazynie.'),
      o: [[_('Zgłoś na policję'), (s) => { if (rnd(s) < 0.4) return _('Złodzieja złapano na skupie złomu. Towar wrócił.'); MK.forEach((k) => { s.stock[k] *= 0.75; }); return _('Sprawa umorzona. Przepadła ćwierć zapasów.'); }],
        [_('Wynajmij ochronę'), (s) => { const c = 4000 + 1500 * s.level; pay(s, c, 'other'); MK.forEach((k) => { s.stock[k] *= 0.93; }); return _f('Ochrona z psem kosztuje {0}, ale straty są małe.', money(c)); }]] },
    arche: { w: 1, site: (p) => p.stages.some((x) => x.k === 'ziemne' && x.done > 0.05 && x.done < 1), t: _('Skorupy w wykopie'),
      x: () => _('Koparka wydobyła gliniane garnki. Operator twierdzi, że to pradziejowe.'),
      o: [[_('Wezwij archeologów'), (s) => { const p = site(s); if (p) { p.halt = s.day + 4; p.deadline += 4; } addRep(s, 4); return _('Cztery dni przerwy i przesunięty termin. Gazeta napisała o odpowiedzialnej firmie.'); }],
        [_('Kop dalej, nikt nie widział'), (s) => { if (rnd(s) < 0.4) { const f = 15000 + 12000 * s.level; pay(s, f, 'other'); addRep(s, -8); return _f('Ktoś widział. Kara {0} i wstyd w powiecie.', money(f)); } return _('Cisza. Garnki wróciły do ziemi.'); }]] },
    sasiad: { w: 1.1, site: () => true, t: _('Sąsiad ma dość hałasu'),
      x: () => _('Pan z naprzeciwka puszcza disco polo w stronę budowy i grozi pozwem.'),
      o: [[_f('Zanieś ciasto i przeproś ({0})', money(1200)), (s) => { pay(s, 1200, 'other'); addRep(s, 1); return _('Ciasto zadziałało. Sąsiad sam podaje narzędzia.'); }],
        [_('Zrób dzień ciszy'), (s) => { const p = site(s); if (p) p.halt = s.day + 1; return _('Dzień bez młotów. Sąsiad odpuścił.'); }],
        [_('Ignoruj'), (s) => { addRep(s, -3); return _('Długi wątek na osiedlowym forum. Renoma spada.'); }]] },
    zmiana: { w: 1.3, site: (p) => !p.own && p.stages.some((x) => x.k === 'konstr' && x.done < 0.8), t: _('Klient zmienia projekt'),
      x: () => _('Inwestor obejrzał coś w internecie i chce przestawić ściany.'),
      o: [[_('Zgoda, za dopłatą'), (s) => { const p = site(s); if (!p) return _('Temat upadł.'); const d = round(p.price * 0.09, 500); p.price += d; p.stages.forEach((x) => { if (x.done < 1) x.work = Math.round(x.work * 1.1); }); p.deadline += 2; return _f('Aneks na {0}, dwa dni więcej i 10% więcej pracy.', money(d)); }],
        [_('Trzymamy się projektu'), (s) => { if (rnd(s) < 0.5) { addRep(s, -2); return _('Klient się obraził, ale umowa to umowa.'); } return _('Klient przyznał rację.'); }]] },
    podwyzka: { w: 1.1, who: true, t: _('Rozmowa o podwyżce'),
      x: (s, w) => _f('{0} puka do biura: „Szefie, ceny rosną, a ja robię za dwóch”.', w.n),
      o: [[_('Daj 12% więcej'), (s, w) => { w.wage = round(w.wage * 1.12, 5); w.morale = clamp(w.morale + 25, 0, 100); return _f('Nowa stawka: {0} dziennie.', money(w.wage)); }],
        [_('Jednorazowa premia'), (s, w) => { pay(s, w.wage * 5, 'lab'); w.morale = clamp(w.morale + 10, 0, 100); return _f('Premia {0} załatwiła sprawę.', money(w.wage * 5)); }],
        [_('Nie teraz'), (s, w) => { w.morale = clamp(w.morale - 28, 0, 100); return _('Drzwi trzasnęły. Morale spada.'); }]] },
    podkup: { w: 0.8, who: 'best', c: (s) => s.workers.length > 5, t: _('Konkurencja podkupuje fachowca'),
      x: (s, w) => _f('{0} dostaje ofertę od konkurencji.', w.n),
      o: [[_('Przebij stawkę (+20%)'), (s, w) => { w.wage = round(w.wage * 1.2, 5); w.morale = clamp(w.morale + 20, 0, 100); return _('Zostaje w firmie.'); }],
        [_('Odwołaj się do lojalności'), (s, w) => { if (rnd(s) * 100 < w.morale * 0.8) return _('„Z wami zaczynałem, z wami skończę”. Zostaje.'); s.workers = s.workers.filter((x) => x !== w); dispatch(s); return _('Nie wyszło. Szukaj następcy.'); }]] },
    sponsor: { w: 0.8, t: _('Lokalny klub szuka sponsora'),
      x: (s) => _f('Prezes LKS Orzeł {0} proponuje logo firmy na koszulkach juniorów.', cityOf(s).n),
      o: [[_('Sponsoruj'), (s) => {
        const c = 3000 + 3000 * s.level, m = matchScore(s); pay(s, c, 'other');
        if (m.r > 0) { addRep(s, 4); return _f('Wydatek {0}. Juniorzy wygrali {1}, renoma rośnie.', money(c), m.t); }
        return m.r ? _f('Wydatek {0}. Juniorzy przegrali {1}. Kibice ledwo zauważyli logo, renoma bez zmian.', money(c), m.t) : _f('Wydatek {0}. Juniorzy zremisowali {1}. Kibice ledwo zauważyli logo, renoma bez zmian.', money(c), m.t); }],
        [_('Odmów grzecznie'), () => _('Prezes poszedł do piekarni.')]] },
    promo: { w: 1.1, c: (s) => capacity(s) - stockVol(s) > 60, t: _('Wyprzedaż w hurtowni'),
      x: () => _('Hurtownia czyści plac: pustaki i cegła 40% taniej, do wzięcia od ręki.'),
      o: [[_('Bierz, ile wejdzie (do 60 palet)'), (s) => { const q = Math.floor(Math.min(60, (capacity(s) - stockVol(s)) / 1.5)), c = q * s.price.cegla * 0.6; if (q < 1) return _('Magazyn jest pełny, okazja przepadła.'); if (s.cash < c) return _('Za mało gotówki, okazja uciekła.'); pay(s, c, 'mat'); s.stock.cegla += q; return _f('{0} za {1}.', q + ' ' + Lang.plural(q, ['paleta', 'palety', 'palet'], ['pallet', 'pallets'], ['Palette', 'Paletten']), money(c)); }], // i18n-skip odmiana
        [_('Nie potrzebuję'), () => _('Wzięła konkurencja.')]] },
    niewypal: { w: 0.5, site: (p) => p.stages.some((x) => x.k === 'ziemne' && x.done < 1), t: _('Niewypał w wykopie'),
      x: () => _('Łyżka koparki zadzwoniła o coś metalowego. Z lotkami.'),
      o: [[_('Ewakuacja i saperzy'), (s) => { const p = site(s); if (p) { p.halt = s.day + 2; p.deadline += 2; } addRep(s, 1); return _('Saperzy zabrali pamiątkę. Termin przesunięty o dwa dni.'); }]] },
    rura: { w: 1, site: (p) => activeStages(p).some((i) => ['ziemne', 'fund'].includes(p.stages[i].k)), t: _('Pęknięta rura'),
      x: () => _('Na mapie jej nie było. Teraz jest fontanna.'),
      o: [[_('Pogotowie wodociągowe'), (s) => { const c = 4500 + 1500 * s.level; pay(s, c, 'other'); return _f('Naprawione w godzinę za {0}.', money(c)); }],
        [_('Naprawimy sami'), (s) => { const p = site(s); if (p) p.halt = s.day + 1.5; return _('Półtora dnia w kaloszach, ale za darmo.'); }]] },
    tv: { w: 0.7, site: (p) => projProgress(p) > 0.3, t: _('Telewizja na budowie'),
      x: () => _('Lokalna stacja chce nakręcić materiał o Twojej firmie.'),
      o: [[_('Zapraszamy'), (s) => { const p = site(s), q = p && p.qw ? p.q / p.qw : 60; if (q + rr(s, -8, 8) > 72) { addRep(s, 5); return _('Piękne ujęcia, równe ściany. Renoma rośnie.'); } addRep(s, -2); return _('Kamera najechała na krzywy narożnik.'); }],
        [_('Nie teraz'), () => _('Pojechali kręcić reportaż o dziurach w drodze.')]] },
    paczki: { w: 0.9, c: (s) => s.workers.length > 2, t: _('Ekipa ma ochotę na pączki'),
      x: () => _('Ktoś wspomniał o pączkach i od rana nikt nie mówi o niczym innym.'),
      o: [[_('Pączki dla wszystkich'), (s) => { const c = s.workers.length * 40; pay(s, c, 'other'); s.workers.forEach((w) => { w.morale = clamp(w.morale + 9, 0, 100); }); return _f('Koszt {0}, a morale jak po wypłacie.', money(c)); }],
        [_('Pączki po fajrancie'), (s) => { s.workers.forEach((w) => { w.morale = clamp(w.morale - 3, 0, 100); }); return _('Westchnienia słychać było na trzeciej działce.'); }]] },
    odkup: { w: 1, lot: (p) => p.land && p.st !== 'site', t: _('Ktoś chce Twoją działkę'),
      x: (s) => { const p = lot(s); return p ? _f('Deweloper z Warszawy chce odkupić działkę {0} ({1}) za {2}. Płaci od ręki.', p.id + 1, distName(p, s), money(round(landValue(s, p) * 1.35, 1000))) : _('Deweloper zrezygnował.'); },
      o: [[_('Sprzedaj'), (s) => { const p = lot(s); if (!p || !p.land) return _('Temat upadł.'); const v = round(landValue(s, p) * 1.35, 1000); earn(s, v); p.land = false; emit('plot', { plot: p.id }); return _f('Działka sprzedana za {0}.', money(v)); }],
        [_('Zostawiam sobie'), () => _('Deweloper obiecał, że jeszcze zadzwoni.')]] },
    radny: { w: 0.8, c: (s) => { const D = DIST[s.distOpen]; return !!D && s.level >= Math.max(2, D.lvl - 1) && s.level < D.lvl + 1; }, t: _('Miasto szuka partnera'),
      x: (s) => { const D = DIST[s.distOpen]; return D ? _f('Urząd chce szybciej uzbroić teren pod dzielnicę {0}. Jeśli firma dołoży {1} do drogi i kanalizacji, plan przejdzie na najbliższej sesji.', D.n, money(round(D.cost * 0.6, 1000))) : _('Urząd wycofał ogłoszenie.'); },
      o: [[_('Dokładamy się'), (s) => { const D = DIST[s.distOpen]; if (!D) return _('Wszystko jest już otwarte.'); const c = round(D.cost * 0.6, 1000); if (s.cash < c) return _('Za mało gotówki. Miasto poczeka na budżet.'); pay(s, c, 'other'); addRep(s, 2); openDistrict(s, s.distOpen, true); return _('Uchwała przeszła. Grunty w tej dzielnicy będą dla Ciebie o 30% tańsze.'); }],
        [_('Nie teraz'), () => _('Urząd poczeka na pieniądze z budżetu.')]] },
    najemca: { w: 0.9, lot: (p) => p.own && p.st === 'built', t: _('Telefon od najemcy'),
      x: (s) => { const p = lot(s); return p ? _f('W budynku {0} na działce {1} pękła rura i zalało dwa mieszkania. Najemcy czekają na decyzję.', Lang.lc(TYPE[p.type].n), p.id + 1) : _('W budynku pękła rura i zalało dwa mieszkania. Najemcy czekają na decyzję.'); },
      o: [[_('Remont od ręki'), (s) => { const p = lot(s), c = p ? round(2000 + ownRent(s, p) * 4, 100) : 2000; pay(s, c, 'other'); addRep(s, 1); return _f('Hydraulik i malarz za {0}. Najemcy polecają Cię znajomym.', money(c)); }],
        [_('Niech poczekają'), (s) => { const p = lot(s); if (p) p.q = Math.max(30, p.q - 6); addRep(s, -3); return _('Grzyb na ścianie obniżył wartość budynku, a opinia poszła w świat.'); }]] },
    boom: { w: 0.6, c: (s) => s.level >= 2 && s.market < 1.15, t: _('Tanieją kredyty'),
      x: () => _('Banki obniżyły marże. Ludzie ruszyli kupować mieszkania i domy.'),
      o: [[_('Dobra wiadomość'), (s) => { s.market = clamp(s.market + 0.08, 0.82, 1.22); return _('Ceny nieruchomości rosną. Twoje grunty i budynki są warte więcej.'); }]] },
    kryzys: { w: 0.5, c: (s) => s.level >= 4 && s.day > 200 && !(s.crisis > s.day - 120), t: _('Kryzys na rynku'),
      x: () => _('Banki zakręciły kurek. Ceny nieruchomości lecą, a inwestorzy na dwa miesiące wstrzymują nowe zlecenia.'),
      o: [[_('Zaciskamy pasa'), (s) => { s.market = clamp(s.market - 0.16, 0.82, 1.22); s.crisis = s.day + 60; return _('Mniej zleceń i tańsze grunty. Kto ma gotówkę, kupuje teraz okazyjnie.'); }]] },
    inflacja: { w: 0.5, c: (s) => s.level >= 4 && !(s.infl > s.day - 60), t: _('Drożeją materiały'),
      x: () => _('Huty i cementownie zapowiadają podwyżki. Przez półtora miesiąca materiały będą wyraźnie droższe.'),
      o: [[_('Rozumiem'), (s) => { s.infl = s.day + 45; return _('Ceny będą rosły z dnia na dzień. Kto ma pełny magazyn, ten zyska.'); }]] },
    strajk: { w: 0.6, c: (s) => s.workers.length >= 15, t: _('Związek zawodowy stawia warunki'),
      x: () => _('Ekipy chcą podwyżki o 8%. Bez porozumienia jutro staną wszystkie budowy.'),
      o: [[_('Podwyżka 8% dla wszystkich'), (s) => { s.workers.forEach((w) => { w.wage = round(w.wage * 1.08, 5); w.morale = clamp(w.morale + 15, 0, 100); }); return _('Porozumienie podpisane, ekipy zadowolone.'); }],
        [_('Negocjuj 4%'), (s) => { s.workers.forEach((w) => { w.wage = round(w.wage * 1.04, 5); }); if (rnd(s) < 0.5) return _('Kompromis przyjęty.'); s.projects.forEach((p) => { p.halt = Math.max(p.halt, s.day + 2); }); s.workers.forEach((w) => { w.morale = clamp(w.morale - 8, 0, 100); }); return _('Część ekip i tak strajkowała przez dwa dni.'); }],
        [_('Odmów'), (s) => { s.projects.forEach((p) => { p.halt = Math.max(p.halt, s.day + 4); }); s.workers.forEach((w) => { w.morale = clamp(w.morale - 20, 0, 100); }); addRep(s, -3); return _('Cztery dni strajku, a o firmie piszą gazety.'); }]] },
    skarbowka: { w: 0.5, c: (s) => s.cash > 3e6, t: _('Kontrola skarbowa'),
      x: () => _('Urząd skarbowy chce przejrzeć faktury z ostatnich trzech lat.'),
      o: [[_('Pełna współpraca'), (s) => { if (rnd(s) < 0.65) return _('Wszystko się zgadza. Kontrolerzy wyszli po tygodniu.'); const f = round(s.cash * 0.012, 1000); pay(s, f, 'other'); return _f('Kilka faktur bez pokrycia. Dopłata {0}.', money(f)); }],
        [_('Wynajmij kancelarię'), (s) => { const f = round(Math.min(s.cash * 0.005, 600000), 1000); pay(s, f, 'other'); return _f('Kancelaria kosztowała {0}, kontrola bez uwag.', money(f)); }]] },
    kupiec: { w: 0.8, lot: (p) => p.own && p.st === 'built' && TYPE[p.type].lvl >= 3, t: _('Fundusz chce kupić budynek'),
      x: (s) => { const p = lot(s); return p ? _f('Zagraniczny fundusz oferuje {0} za {1} na działce {2}. To 30% ponad wycenę.', money(round(ownValue(s, p) * 1.3, 1000)), Lang.lc(TYPE[p.type].n), p.id + 1) : _('Fundusz się wycofał.'); },
      o: [[_('Sprzedaj'), (s) => { const p = lot(s); if (!p || !p.own) return _('Temat upadł.'); const v = round(ownValue(s, p) * 1.3, 1000); earn(s, v); p.own = false; emit('plot', { plot: p.id }); return _f('Sprzedane za {0}.', money(v)); }],
        [_('Nie sprzedaję'), () => _('Fundusz zostawił wizytówkę.')]] },
    koncert: { w: 1.2, c: (s) => s.plots.some((p) => p.mega === 'arena' && p.st === 'built' && p.own), t: _('Wielka gwiazda w hali'),
      x: () => _('Agencja proponuje koncert światowej gwiazdy. Możesz zorganizować go sam albo wynająć halę.'),
      o: [[_f('Organizujemy sami ({0})', money(600000)), (s) => { pay(s, 600000, 'other'); const v = round(rr(s, 0.2, 2.6) * 1e6, 10000); earn(s, v); addRep(s, 2); return v > 600000 ? _f('Komplet publiczności! Wpływy {0}.', money(v)) : _f('Połowa sali pusta. Wpływy tylko {0}.', money(v)); }],
        [_f('Wynajmij halę (+{0})', money(400000)), (s) => { earn(s, 400000); return _f('Pewne {0} bez ryzyka.', money(400000)); }]] },
    mecz: { w: 1, c: (s) => megaBuilt(s, 'stadion'), t: _('Derby na stadionie'),
      x: () => _('Całe miasto żyje meczem. Klub proponuje Twoje logo na bandach.'),
      o: [[_f('Wykup bandy ({0})', money(250000)), (s) => { pay(s, 250000, 'other'); addRep(s, 4); return _('Logo w telewizji, renoma rośnie.'); }],
        [_('Nie tym razem'), (s) => { const m = matchScore(s); return m.r > 0 ? _f('Wygrali {0}, ale bez Twojego logo.', m.t) : m.r ? _f('Przegrali {0}, ale bez Twojego logo.', m.t) : _f('Zremisowali {0}, ale bez Twojego logo.', m.t); }]] },
    // rywal: te dwa wydarzenia uruchamiają tylko contest() i nemesis(), dlatego waga 0
    licytacja: { w: 0, t: _('Licytacja o działkę'),
      x: (s) => { const p = lot(s), B = boss(s); return p && B ? _f('{0} ({1}) też chce działkę {2}, {3}, i podbija cenę. Na początku było {4}.', B.n, s.nem.f, p.id + 1, distName(p, s), money(s.event.base)) : _('Sprzedający zmienił zdanie.'); },
      o: [[(s) => _f('Daj o 20% więcej: {0} (szansa pół na pół)', money(round((s.event.base || 0) * 1.2, 1000))), (s) => auction(s, 1.2)],
        [(s) => _f('Przebij wszystko: {0} (działka na pewno Twoja)', money(round((s.event.base || 0) * 1.4, 1000))), (s) => auction(s, 1.4)],
        [_('Odpuść'), (s) => auction(s, 0)]] },
    zaklad: { w: 0, t: _('Zakład: kto pierwszy'),
      x: (s) => { const p = site(s), B = boss(s); return p && B ? _f('{0} ({1}) zaczyna taką samą budowę jak Twoja: {2}. Proponuje zakład o {3}. Kto pierwszy skończy, ten bierze pieniądze.', B.n, s.nem.f, Lang.lc(TYPE[p.type].n), money(s.event.stake)) : _('Konkurencja się rozmyśliła.'); },
      o: [[_('Zakład stoi'), (s) => (startBet(s) ? _('Uścisk dłoni i do roboty. Postęp obu budów widać w karcie celu. Pomogą brygadzista, wysoka ważność budowy i nadgodziny.') : _('Temat upadł.'))],
        [_('Nie bawię się w zakłady'), () => _('W branży mówią, że to rozsądek. Albo strach.')]] },
    fpodkup: { w: 0.8, c: (s) => s.nem && s.fore.length > 0, t: _('Rywal kusi brygadzistę'),
      x: (s) => { const f = topFore(s), B = boss(s); return f && B ? _f('{0} proponuje dużo lepszą pensję. {1} pyta, co Ty na to.', B.n, f.n) : _('Ktoś dzwonił do Twoich ludzi, ale się rozłączył.'); },
      o: [[_('Podnieś pensję o 25%'), (s) => { const f = topFore(s); if (!f) return _('Temat upadł.'); f.wage = round(f.wage * 1.25, 10); return _f('{0} zostaje. Nowa stawka: {1} dziennie.', f.n, money(f.wage)); }],
        [_('Zaufaj, że zostanie'), (s) => { const f = topFore(s); if (!f) return _('Temat upadł.'); if (rnd(s) < 0.6) return _f('{0} odmawia rywalowi. Atmosfera w firmie jest ważniejsza.', f.n); s.fore = s.fore.filter((x) => x !== f); return _f('{0} przechodzi do konkurencji.', f.n); }]] },
    // wydarzenia tylko w wybranych miastach
    sztorm: { w: 1.6, c: (s) => s.city === 'jantar' && s.projects.length > 0, t: _('Sztorm nad miastem'),
      x: () => _('Wieje tak, że mewy chodzą pieszo. Żurawie i rusztowania są w niebezpieczeństwie.'),
      o: [[_('Zabezpiecz i przerwij pracę na 2 dni'), (s) => { s.projects.forEach((p) => { p.halt = Math.max(p.halt, s.day + 2); p.deadline += 1; }); return _('Dwa dni ciszy na budowach, ale nic nie odleciało.'); }],
        [_('Pracujemy dalej'), (s) => { if (rnd(s) < 0.45) return _('Wiatr ucichł nad ranem. Udało się.'); const c = 15000 * s.level * s.level; pay(s, c, 'other'); addRep(s, -2); return _f('Rusztowanie wylądowało na promenadzie. Szkody: {0}.', money(c)); }]] },
    halny: { w: 1.4, c: (s) => s.city === 'gorzyca', site: (p) => projProgress(p) > 0.15 && p.stages.some((x) => x.k === 'dach' && x.done < 1), t: _('Halny'),
      x: () => _('Z gór schodzi halny. Meteorolodzy radzą przywiązać wszystko, co nie jest przykręcone.'),
      o: [[_('Zabezpiecz budowę'), (s) => { const c = 4000 * s.level; pay(s, c, 'other'); return _f('Liny i siatki kosztowały {0}. Wszystko stoi.', money(c)); }],
        [_('Zaryzykuj'), (s) => { const p = site(s); if (!p || rnd(s) < 0.5) return _('Halny przeszedł bokiem.'); p.halt = s.day + 4; return _('Wiatr porozrzucał materiały po całej dolinie. Cztery dni zbierania.'); }]] },
    tapniecie: { w: 1.6, c: (s) => s.city === 'weglowice', lot: (p) => p.own && p.st === 'built' && !p.mega, t: _('Tąpnięcie'),
      x: (s) => { const p = lot(s); return _('Pod miastem osiadł stary chodnik.') + ' ' + (p && p.type ? _f('{0} na działce {1}: pęknięcia na ścianach.', TYPE[p.type].n, p.id + 1) : _('Na szczęście skończyło się na strachu.')); },
      o: [[_('Napraw od razu'), (s) => { const p = lot(s); if (!p || !p.type) return _('Nie ma czego naprawiać.'); const c = round(ownValue(s, p) * 0.03 + 3000, 1000); pay(s, c, 'other'); return _f('Kotwy i nowe tynki za {0}. Ani śladu.', money(c)); }],
        [_('Złóż wniosek do kopalni'), (s) => { const p = lot(s); if (!p || !p.type) return _('Nie ma czego zgłaszać.'); if (rnd(s) < 0.5) return _('Kopalnia uznała szkodę i naprawiła budynek na swój koszt.'); p.q = Math.max(30, p.q - 12); return _('Kopalnia twierdzi, że to wina dżdżownic. Jakość budynku spadła.'); }]] },
  };
  const topFore = (s) => s.fore.slice().sort((a, b) => b.lvl - a.lvl || a.id - b.id)[0] || null;
  const lot = (s) => (s.event && s.event.lot !== undefined ? s.plots[s.event.lot] : null);
  function rollEvent(s) {
    const av = [];
    for (const id in EVENTS) {
      const E = EVENTS[id];
      if (!E.w || id === s.lastEv || (E.c && !E.c(s))) continue;
      let pid = 0;
      if (E.site) { const c = s.projects.filter(E.site); if (!c.length) continue; pid = pick(s, c).id; }
      let lt;
      if (E.lot) { const c = s.plots.filter(E.lot); if (!c.length) continue; lt = pick(s, c).id; }
      if (E.who && !s.workers.length) continue;
      av.push({ id, pid, w: E.w, lot: lt });
    }
    if (!av.length) return;
    let r = rnd(s) * av.reduce((a, e) => a + e.w, 0), i = 0;
    while ((r -= av[i].w) > 0 && i < av.length - 1) i++;
    const E = EVENTS[av[i].id];
    let wid = 0;
    if (E.who) wid = (E.who === 'best' ? s.workers.slice().sort((a, b) => b.skill - a.skill)[0] : pick(s, s.workers)).id;
    s.event = { id: av[i].id, pid: av[i].pid, wid };
    if (av[i].lot !== undefined) s.event.lot = av[i].lot;
    s.lastEv = av[i].id;
    emit('event', {});
  }
  function eventView(s) {
    if (!s.event) return null;
    const E = EVENTS[s.event.id], w = s.workers.find((x) => x.id === s.event.wid);
    if (E.who && !w) { s.event = null; return null; }
    const p = s.event.pid && site(s);
    const l = lot(s);
    return { id: s.event.id, t: E.t, x: E.x(s, w), o: E.o.map((a) => (typeof a[0] === 'function' ? a[0](s) : a[0])), where: p ? TYPE[p.type].n : '', plot: p ? p.plot : l ? l.id : -1 };
  }
  function resolveEvent(s, i) {
    if (!s.event) return '';
    const E = EVENTS[s.event.id], w = s.workers.find((x) => x.id === s.event.wid);
    const msg = E.o[i][1](s, w);
    s.log.unshift({ d: Math.floor(s.day), m: E.t + ': ' + msg, k: '' });
    s.event = null; dispatch(s);
    return msg;
  }

  // ---------- cele ----------
  // id pozwala dopisywać cele w środku listy bez psucia starych zapisów
  const GOALS = [
    { id: 'umowa', t: _('Podpisz pierwszą umowę'), h: _('Otwórz Zlecenia i wybierz ofertę. Dostaniesz 20% zaliczki.'), c: (s) => s.projects.length + s.done > 0, r: 5000 },
    { id: 'piec', t: _('Zatrudnij piątą osobę'), h: _('Brakuje instalatora, a fachowiec pracuje ponad dwa razy szybciej niż pomocnik.'), c: (s) => s.workers.length >= 5, r: 5000 },
    { id: 'oddaj', t: _('Oddaj pierwszą budowę'), h: _('Pilnuj terminu. Kliknij plac, aby zobaczyć etapy.'), c: (s) => s.done >= 1, r: 10000 },
    { id: 'dwie', t: _('Prowadź dwie budowy naraz'), h: _('Gdy murarze kończą na jednej, od razu przechodzą na drugą.'), c: (s) => s.projects.length >= 2, r: 8000 },
    { id: 'lvl2', t: _('Awansuj na poziom 2'), h: _('Doświadczenie dostajesz za każdy oddany budynek.'), c: (s) => s.level >= 2, r: 15000 },
    { id: 'koparka', t: _('Kup własną koparkę'), h: _('Wynajem kosztuje 1 500 zł dziennie. Własna szybko się zwraca.'), c: (s) => s.mach.some((m) => m.k === 'koparka'), r: 12000 },
    { id: 'biuro', t: _('Rozbuduj biuro'), h: _('Zakładka Firma. Każdy poziom to jedna budowa więcej.'), c: (s) => s.upg.biuro >= 1, r: 15000 },
    { id: 'wlasne', t: _('Postaw coś na własny rachunek'), h: _('Kliknij wolną działkę, kup ją i zbuduj dom na sprzedaż lub wynajem.'), c: (s) => s.plots.some((p) => p.own) || s.ownDone, r: 25000 },
    { id: 'grunt', t: _('Kup działkę na zapas'), h: _('Zakładka Miasto pokazuje wolne grunty. Ziemia drożeje, gdy okolica się zabudowuje.'), c: (s) => s.plots.some((p) => p.land) || s.landDone, r: 12000 },
    { id: 'renoma', t: _('Zdobądź renomę 60'), h: _('Liczy się jakość i terminy. Wyższa renoma daje lepsze ceny.'), c: (s) => s.rep >= 60, r: 30000 },
    { id: 'hala', t: _('Zbuduj halę lub kamienicę'), h: _('Odblokujesz je na poziomie 3. Potrzebny będzie żuraw.'), c: (s) => (s.built.hala || 0) + (s.built.kamienica || 0) > 0, r: 40000 },
    { id: 'dzielnica', t: _('Postaw budynek w nowej dzielnicy'), h: _('Miasto otwiera nowe dzielnice, gdy kończą się wolne działki. Zobacz zakładkę Miasto.'), c: (s) => s.plots.some((p) => p.d > 0 && p.byMe && p.st === 'built'), r: 40000 },
    { id: 'prosba', t: _('Spełnij prośbę dzielnicy'), h: _('Zakładka Miasto. Postaw budynki z listy, a dostaniesz premię i gwiazdkę dzielnicy.'), c: (s) => (s.cnt.prosba || 0) > 0, r: 60000 },
    { id: 'ludzie20', t: _('Zatrudniaj 20 osób'), h: _('Rozbuduj zaplecze socjalne, żeby zrobić miejsce.'), c: (s) => s.workers.length >= 20, r: 50000 },
    { id: 'przetarg', t: _('Wygraj przetarg publiczny'), h: _('Szkoła czeka od poziomu 4. Cena waży 70%, renoma 30%.'), c: (s) => (s.built.szkola || 0) + (s.built.szpital || 0) > 0 || s.projects.some((p) => p.type === 'szkola' || p.type === 'szpital'), r: 80000 },
    { id: 'blok', t: _('Oddaj blok mieszkalny'), h: _('Siedem pięter i sporo betonu.'), c: (s) => (s.built.blok || 0) > 0, r: 120000 },
    { id: 'mjantar', city: 'jantar', t: _('Postaw 2 hotele nad morzem'), h: _('Turyści płacą tu najwięcej. Hotel odblokujesz na poziomie 4.'), c: (s) => (s.built.hotel || 0) >= 2, r: 300000 },
    { id: 'mgorzyca', city: 'gorzyca', t: _('Miej 4 domy lub wille na wynajem'), h: _('W górach domy są warte o jedną czwartą więcej.'), c: (s) => ownCount(s, ['dom', 'willa']) >= 4, r: 250000 },
    { id: 'mweglowice', city: 'weglowice', t: _('Miej 3 hale lub biurowce na wynajem'), h: _('Tanie grunty i przemysł to siła tego miasta.'), c: (s) => ownCount(s, ['hala', 'biurowiec', 'kampus']) >= 3, r: 300000 },
    { id: 'czynsz', t: _('Zarabiaj 4 000 zł dziennie z czynszów'), h: _('Bloki i kamienice na własność dają stały dochód. Lepsza okolica to wyższy czynsz.'), c: (s) => rentTotal(s) >= 4000, r: 100000 },
    { id: 'mln5', t: _('Miej 5 mln zł na koncie'), h: _('Wieżowiec pochłania gotówkę, zanim zapłaci.'), c: (s) => s.cash >= 5e6, r: 150000 },
    { id: 'wiezowiec', t: _('Zbuduj wieżowiec'), h: _('Ostatni sprawdzian. Poziom 6.'), c: (s) => (s.built.wiezowiec || 0) > 0, r: 1000000 },
    { id: 'metropolia', t: _('Miasto na 12 000 mieszkańców'), h: _('Każdy blok i wieża to nowi mieszkańcy. Otwórz wszystkie dzielnice.'), c: (s) => population(s) >= 12000, r: 500000 },
    { id: 'przejecie', t: _('Przejmij firmę konkurencji'), h: _('Zakładka Firma, ranking firm. Dostaniesz jej budynki na wynajem i rozpoczęte budowy.'), c: (s) => (s.bought || []).length > 0, r: 500000 },
    { id: 'mega', t: _('Postaw wielką inwestycję'), h: _('Tereny za obwodnicą otwierają się z ostatnią dzielnicą. Stadion i dworzec idą w przetargu, wieżę i halę budujesz sam.'), c: (s) => s.plots.some((p) => p.mega && p.st === 'built' && p.byMe), r: 1000000 },
    { id: 'dar', t: _('Ufunduj coś dla miasta'), h: _('Zakładka Miasto, Dary dla miasta. Fontanna, tramwaj, most albo koło widokowe zostaną na mapie na zawsze.'), c: (s) => Object.keys(s.dary || {}).length > 0, r: 1000000 },
    { id: 'top1', t: _('Zostań pierwszą firmą w regionie'), h: _('Ranking liczy gotówkę, nieruchomości, grunty i sprzęt.'), c: (s) => ranking(s)[0].me, r: 1500000 },
    { id: 'wartosc', t: _('Wartość firmy 150 mln zł'), h: _('Wynajem, wielkie inwestycje i przejęcia budują majątek najszybciej.'), c: (s) => companyValue(s) >= 1.5e8, r: 3000000 },
    { id: 'projekt', t: _('Postaw wieżowiec z kreatora'), h: _('Od poziomu 9 projektujesz wieże: na własnej działce wybierz „Zaprojektuj wieżowiec”.'), c: (s) => (s.cnt.wieza || 0) > 0, r: 2000000 },
    { id: 'monopol', t: _('Przejmij całą konkurencję'), h: _('Każde przejęcie to budynki i budowy rywala, ale cena rośnie z jego majątkiem.'), c: (s) => activeFirms(s).length === 0, r: 5000000 },
    { id: 'wszystkie', t: _('Wszystkie cztery wielkie inwestycje'), h: _('Stadion, dworzec, wieża i hala. Miasto zapamięta Twoją firmę.'), c: (s) => MEGA.every((m) => megaBuilt(s, m.type)), r: 8000000 },
    { id: 'wlasnad', t: _('Zaplanuj własną dzielnicę'), h: _('Gdy miasto otworzy wszystkie swoje dzielnice, w zakładce Miasto wytyczysz własną na zachodnich polach.'), c: (s) => !!s.own, r: 20000000 },
    { id: 'rekord', t: _('Postaw wieżę na 60 pięter'), h: _('Tak wysoko zbudujesz od poziomu 14. Pięter nie liczy się z podstawą.'), c: (s) => (s.rekord || 0) >= 60, r: 25000000 },
    { id: 'gwiazdki', t: _('Zdobądź 25 gwiazdek dzielnic'), h: _('Każda spełniona prośba to gwiazdka. Podnosi wartość i czynsz Twoich budynków w tej dzielnicy o 2%.'), c: (s) => starSum(s) >= 25, r: 15000000 },
    { id: 'mecenas', t: _('Ufunduj wszystkie dary dla miasta'), h: _('Od fontanny po łuk triumfalny z nazwą Twojej firmy.'), c: (s) => Object.keys(DAR).every((k) => dar(s, k)), r: 50000000 },
    { id: 'gwiazdki5', t: _('Pięć gwiazdek w 10 dzielnicach'), h: _('Dla najwytrwalszych. Im więcej gwiazdek, tym trudniejsze prośby.'), c: (s) => Object.values(s.stars || {}).filter((v) => v >= STARS).length >= 10, r: 100000000 },
  ];
  const OLD_GOALS = ['umowa', 'piec', 'oddaj', 'dwie', 'lvl2', 'koparka', 'biuro', 'wlasne', 'renoma', 'hala', 'ludzie20', 'przetarg', 'blok', 'mln5', 'wiezowiec'];
  const goalOf = (s) => GOALS.find((g) => !s.gdone.includes(g.id) && (!g.city || g.city === s.city)) || null;
  function checkGoals(s) {
    if (s.scen && !s.scen.end) return;
    const g = goalOf(s);
    if (g && g.c(s)) {
      s.gdone.push(g.id); s.goal = s.gdone.length; earn(s, g.r);
      note(s, _f('Cel wykonany: {0}. Nagroda {1}.', g.t, money(g.r)), 'gold');
      emit('goal', {});
    }
  }
  // starsze zapisy: brak dzielnic, konkurencji i listy celów
  function migrate(s) {
    // wieże z kreatora są opisane kodem, więc najpierw odtwarzamy ich typy
    (s.proj || []).concat(...s.plots.map((p) => [p.type, p.ulg]), ...s.projects.concat(s.rivals || []).map((p) => [p.type, p.old && p.old.type]), ...s.offers.map((o) => [o.type, o.br && o.br.ref]), s.nem && s.nem.bet ? s.nem.bet.type : null).forEach((k) => reg(k));
    if (!s.gdone) s.gdone = OLD_GOALS.slice(0, s.goal || 0);
    if (!s.dist) { s.dist = [{ open: 0, paid: false }]; s.distOpen = 1; s.distDay = 0; }
    if (!s.rivals) s.rivals = [];
    s.plots.forEach((p) => { if (p.d === undefined) p.d = 0; });
    if (!s.bought) s.bought = [];
    if (s.auto.hire === undefined) { s.auto.hire = false; s.auto.serw = false; }
    if (!s.fans) s.fans = [];
    if (!s.badges) s.badges = {};
    if (!s.chron) { s.chron = []; chron(s, _('Kronika firmy założona.')); }
    s.plots.forEach((p) => { if (p.mega) p.d = 99; });
    if (!s.city) { s.city = 'debowiec'; s.perks = {}; s.legacy = []; if (s.day > 5) s.news = 1; }
    if (!s.cnt) s.cnt = {};
    if (!s.v2) { s.v2 = 1; if (s.day > 5 && !s.news) s.news = 2; }
    // dawny błąd: konkurencja stawiała dworzec albo stadion na zwykłej działce
    s.plots.forEach((p) => { if (!p.mega && p.type && TYPE[p.type].mega) p.type = 'biurowiec'; });
    s.rivals.forEach((r) => { if (TYPE[r.type].mega && !s.plots[r.plot].mega) { r.type = 'biurowiec'; const dn = progOf(r), w = TYPE.biurowiec.work; r.stages = ORDER.map((k, i) => ({ k, work: w[i], done: 0 })); let left = dn * w.reduce((a, b) => a + b, 0); r.stages.forEach((x) => { const u = Math.min(left, x.work); x.done = u / x.work; left -= u; }); r.rate = 10; } });
    if (!s.fore) { s.fore = []; s.fcand = []; s.fday = 0; s.nem = null; s.chal = null; }
    if (s.distOpen >= RING) addMegaPlots(s);
    if (!s.v3) { s.v3 = 1; if (s.day > 5) s.news = s.news || 3; }
    return s;
  }

  // ---------- upływ czasu ----------
  function newWeather(s) {
    const m = dateOf(s.day).getUTCMonth(); // 0 = styczeń
    const C = cityOf(s), win = m === 11 || m <= 1 || (!!C.winter && (m === 10 || m === 2)), fall = m >= 8 && m <= 10, sum = m >= 5 && m <= 7;
    const tab = win ? { chmury: 4, slonce: 2, snieg: 4 } : fall ? { chmury: 4, slonce: 3, deszcz: 3, burza: 0.4 } : sum ? { slonce: 6, chmury: 2, deszcz: 1, burza: 1 } : { slonce: 4, chmury: 3, deszcz: 2, burza: 0.5 };
    if (C.storm) { if (tab.burza) tab.burza *= C.storm; if (tab.deszcz) tab.deszcz *= 1.3; }
    if (C.winter && tab.snieg) tab.snieg *= 1.5;
    const ks = Object.keys(tab); let r = rnd(s) * ks.reduce((a, k) => a + tab[k], 0), i = 0;
    while ((r -= tab[ks[i]]) > 0 && i < ks.length - 1) i++;
    s.weather = ks[i]; s.wdays = s.weather === 'burza' ? 1 : ri(s, 1, 4);
    emit('weather', {});
  }

  function work(s, dt) {
    const wf = WEATHER[s.weather].f;
    for (const p of s.projects.slice()) {
      p.block = '';
      if (p.pause) { p.block = _('Wstrzymana'); continue; }
      if (p.halt > s.day) { p.block = _('Przestój'); continue; }
      const act = activeStages(p);
      const crew = s.workers.filter((w) => w.site === p.id && !w.sick);
      if (!crew.length) { p.block = _('Brak ludzi'); continue; }
      const eff = {}, ql = {}, F = foreAt(s, p), X = F ? foreFx(F) : null, tm = (1 + (p.pk ? p.pk.speed : 0)) * (1 + (X ? X.sp : 0)) * (1 + 0.08 * perk(s, 'ludzie'));
      const wfp = X && X.wx ? wf + Math.max(0, 1 - wf) * X.wx : wf, sv = X ? 1 - X.mat : 1;
      act.forEach((i) => { eff[i] = 0; ql[i] = 0; });
      crew.forEach((w) => {
        const own = act.find((i) => STAGE[p.stages[i].k].trade === w.trade);
        const i = own === undefined ? act[0] : own, match = own !== undefined;
        const e = skillF(w) * moraleF(w) * (match ? 1 : 0.45) * (s.overtime ? 1.28 : 1) * tm * (X && X.sb && X.st.includes(p.stages[i].k) ? 1 + X.sb : 1);
        eff[i] += e;
        ql[i] += e * (46 + w.skill * (match ? 8.5 : 4) + w.morale * 0.16 - (s.overtime ? 7 : 0) + s.upg.szkol * 2 + (X ? X.q : 0));
        w.skill = Math.min(5, w.skill + dt * 0.0042 * (1 + 0.5 * s.upg.szkol) * (match ? 1 : 0.4) * (1 + (X ? X.learn : 0)));
      });
      const days = (p.rented || []).reduce((a, k) => a + MACH[k].rent, 0) * dt * (p.pk ? p.pk.rent : 1);
      if (days) { pay(s, days, 'rent'); p.cost.rent += days; }
      const lab = crew.reduce((a, w) => a + w.wage, 0) * dt; p.cost.lab += lab;
      let missing = null, moved = false;
      for (const i of act) {
        if (!eff[i]) continue;
        const st = p.stages[i], S = STAGE[st.k];
        let df = eff[i] * (S.out ? wfp : 1) * dt / st.work;
        df = Math.min(df, 1 - st.done);
        if (S.overlap && p.stages[i - 1].done < 1) df = Math.min(df, Math.max(0, p.stages[i - 1].done * 0.98 - st.done));
        let f = 1;
        for (const k in st.mat) {
          const q = st.mat[k] * df * sv;
          if (q > 0 && s.stock[k] < q) { f = Math.min(f, s.stock[k] / q); missing = k; }
        }
        df *= f;
        for (const k in st.mat) { const q = st.mat[k] * df * sv; s.stock[k] = Math.max(0, s.stock[k] - q); p.cost.mat += q * s.avg[k]; }
        if (df > 1e-7) moved = true;
        st.done += df;
        p.q += ql[i] / eff[i] * df * st.work; p.qw += df * st.work;
        if (st.done >= 0.9995) {
          st.done = 1; count(s, 'etap'); foreXp(s, p, 1);
          if (!p.own && st.k !== 'rozb') { const z = p.price * 0.1; p.paid += z; earn(s, z); }
          if (p.stages.every((x) => x.done >= 1)) { finish(s, p); break; }
          note(s, p.own || st.k === 'rozb' ? _f('{0}: etap „{1}” gotowy.', TYPE[p.type].n, S.n) : _f('{0}: etap „{1}” gotowy, transza {2}.', TYPE[p.type].n, S.n, money(p.price * 0.1)), 'ok');
          emit('stage', { pid: p.id, k: st.k });
          dispatch(s); break;
        }
      }
      if (missing && !moved) { const mn = Lang.lc(MAT[missing].n); p.block = s.auto.mat && s.cash <= debtFloor(s) * 0.8 ? _f('Brak gotówki na: {0}', mn) : incoming(s, missing) ? _f('W drodze: {0}', mn) : _f('Brak: {0}', mn); }
      else if (missing) p.warn = missing; else p.warn = '';
    }
    rivalWork(s, dt);
    s.mach.forEach((m) => {
      if (m.site) {
        m.cond = Math.max(0, m.cond - dt * 0.62 * (cityOf(s).wear || 1) * (1 - Math.min(0.75, 0.2 * s.upg.warsztat)));
        if (m.cond < 45 && rnd(s) < dt * 0.035) {
          m.rep = s.day + 3; m.cond = Math.max(9, m.cond - 12); allocMach(s);
          note(s, _f('{0} się zepsuła. Trzy dni w warsztacie, w tym czasie działa wynajem.', MACH[m.k].n), 'bad');
        }
      }
    });
  }

  function daily(s) {
    const d = Math.floor(s.day);
    // płace i koszty stałe
    let wages = 0;
    s.workers.forEach((w) => { wages += w.wage * (s.overtime && w.site && !w.sick ? 1.45 : 1); });
    s.fore.forEach((f) => { wages += f.wage; });
    pay(s, wages, 'lab');
    const up = s.mach.reduce((a, m) => a + MACH[m.k].up, 0) + 150 + s.upg.biuro * 250 + s.upg.socjal * 120 + s.upg.magazyn * 100;
    pay(s, up, 'other');
    if (s.loan) pay(s, s.loan * 0.0005, 'other');
    const lt = landTax(s); if (lt) pay(s, lt, 'other');
    const age = d % 30 === 0; // własne budynki powoli się starzeją i co jakiś czas proszą o remont
    s.plots.forEach((p) => { if (p.own && p.st === 'built') { if (age && p.q > 45) p.q -= 1; const r = ownRent(s, p); earn2(s, r); s.totals.czynsz = (s.totals.czynsz || 0) + r; } });
    // ludzie
    // szpital w mieście skraca zwolnienia, remiza zmniejsza ryzyko wypadków; bieżące ułatwienia budów
    const hosp = s.plots.some((p) => p.st === 'built' && p.type === 'szpital'), fire = s.plots.some((p) => p.st === 'built' && p.type === 'remiza');
    s.projects.forEach((p) => sitePerks(s, p));
    const tgt = 62 + s.upg.socjal * 5 - (s.overtime ? 34 : 0) - (s.cash < 0 ? 15 : 0);
    s.workers.forEach((w) => {
      w.morale += (tgt - w.morale) * 0.045 + (rnd(s) - 0.5) * 1.6;
      const fs = w.site && s.fore.find((f) => f.site === w.site), fx = fs ? foreFx(fs) : null; if (fx) w.morale += fx.mor;
      w.morale = clamp(w.morale, 0, 100);
      if (w.sick) { w.sick = Math.max(0, w.sick - (hosp ? 2 : 1)); if (!w.sick) note(s, _f('{0} wraca do pracy.', w.n), 'ok'); } else if (w.site && s.projects.find((p) => p.id === w.site && !p.block)) {
        const risk = 0.0016 * (fire ? 0.75 : 1) * (s.overtime ? 2.4 : 1) * Math.max(0.12, 1 - 0.27 * s.upg.bhp) * (s.weather === 'burza' ? 2 : 1) * (fx ? 1 - fx.safe : 1);
        if (rnd(s) < risk) {
          w.sick = ri(s, 5, 14); s.injured++; count(s, 'wypadek'); pay(s, 2500, 'other'); addRep(s, -1.5);
          note(s, _f('Wypadek na budowie: {0} na zwolnieniu przez {1}.', w.n, Lang.days(w.sick)), 'bad');
        }
      }
    });
    s.workers.slice().forEach((w) => {
      if (w.morale < 16 && rnd(s) < 0.12) { s.workers = s.workers.filter((x) => x !== w); note(s, _f('{0} rzuca kaskiem i odchodzi. Morale było fatalne.', w.n), 'bad'); }
    });
    if (s.rep < 25) addRep(s, 0.12); // ludzie zapominają, więc z dna da się wrócić
    // rynek
    MK.forEach((k) => {
      const b = MAT[k].p;
      const bb = b * (megaBuilt(s, 'dworzec') ? 0.96 : 1) * (s.infl > s.day ? 1.22 : 1) * (1 - 0.08 * perk(s, 'mat'));
      s.price[k] = clamp(s.price[k] + (bb - s.price[k]) * 0.04 + b * (rnd(s) - 0.5) * 0.055, b * 0.72 * (1 - 0.08 * perk(s, 'mat')), b * 1.4);
      s.ph[k].push(Math.round(s.price[k])); if (s.ph[k].length > 60) s.ph[k].shift();
    });
    s.market = clamp(s.market + (1 - s.market) * 0.02 + (rnd(s) - 0.5) * 0.02, 0.82, 1.22);
    if (--s.wdays <= 0) newWeather(s);
    if (s.day >= s.candDay) refreshCands(s);
    if (s.level >= 2 && s.day >= s.fday) refreshFore(s);
    // oferty
    s.offers.slice().forEach((o) => { if (s.day >= o.exp) { if (o.tender) resolveTender(s, o); else reject(s, o.id); } });
    const maxOf = 4 + Math.ceil(s.upg.biuro / 2) + Math.floor(Math.min(14, s.level) / 2);
    const crisis = s.crisis > s.day ? 0.45 : 1, fans = megaBuilt(s, 'stadion') ? 0.12 : 0;
    if (s.offers.length < maxOf && rnd(s) < ((s.offers.length < 2 ? 0.8 : 0.3) + s.rep / 500 + Math.min(0.15, (population(s) - 2600) / 40000) + fans) * crisis) addOffer(s);
    megaOffers(s);
    // miasto: konkurencja i nowe dzielnice
    rivalStart(s);
    checkDistricts(s); checkDary(s);
    // terminy
    s.projects.slice().forEach((p) => {
      const l = Math.floor(s.day - p.deadline);
      if (!p.own && l === 0) note(s, _f('Termin minął: {0}. Od dziś rosną kary.', TYPE[p.type].n), 'bad');
      if (!p.own && l > 45 + p.stages.length && !TYPE[p.type].mega) cancel(s, p, true);
    });
    // podatek
    if (dateOf(s.day).getUTCDate() === 1) {
      const pr = s.month.inc - s.month.exp, tax = pr > 0 ? round(pr * 0.09, 10) : 0;
      s.months.push({ d, inc: Math.round(s.month.inc), exp: Math.round(s.month.exp) }); if (s.months.length > 24) s.months.shift();
      s.month = { inc: 0, exp: 0 };
      const mn = dateOf(s.day - 1).toLocaleDateString(Lang.loc, { month: 'long', timeZone: 'UTC' }), mv = money(Math.abs(pr));
      note(s, pr < 0 ? _f('Podsumowanie: {0} na minusie {1}.', mn, mv) : tax ? _f('Podsumowanie: {0} na plusie {1}, podatek {2}.', mn, mv, money(tax)) : _f('Podsumowanie: {0} na plusie {1}.', mn, mv), pr >= 0 ? 'ok' : 'warn');
      if (tax) pay(s, tax, 'other');
    }
    dailyChal(s); dailyAsk(s); nemesis(s);
    if (d >= s.nextEv && !s.event) { rollEvent(s); s.nextEv = d + Math.round(ri(s, 11, 20) / DIFF[s.diff].ev); }
    // jednorazowe koło ratunkowe dla początkujących: poza trudnym poziomem i scenariuszami
    if (!s.ratunek && !s.scen && s.diff !== 'trudny' && s.level < 4 && s.cash < -15000) {
      s.ratunek = 1; earn(s, 90000);
      note(s, _f('Inwestor ratuje firmę: {0} na konto.', money(90000)), 'gold', { big: true }); chron(s, _f('Inwestor ratuje firmę: {0} na konto.', money(90000))); emit('ratunek', { v: 90000 });
    }
    // bankructwo
    if (s.cash < debtFloor(s)) {
      s.redDays++;
      if (s.redDays === 1) note(s, _('Konto poniżej limitu! Masz 14 dni na wyjście z długów.'), 'bad', { big: true });
      if (s.redDays > 14) { s.over = true; emit('over', {}); }
    } else s.redDays = 0;
    if (s.plots.some((p) => p.own)) s.ownDone = true;
    s.hist.push({ d, c: Math.round(s.cash) }); if (s.hist.length > 400) s.hist.shift();
    dispatch(s);
    autoBuy(s);
    autoCrew(s); autoFore(s); autoService(s);
    checkGoals(s); checkChal(s); checkBadges(s); checkScen(s);
    emit('day', { d });
  }
  function earn2(s, v) { s.cash += v; s.month.inc += v; s.totals.inc += v; }

  function tick(s, dt) {
    if (s.over) return;
    let left = dt;
    while (left > 1e-9) {
      const h = Math.min(left, 0.05), d0 = Math.floor(s.day);
      left -= h;
      s.day += h;
      for (let i = s.orders.length - 1; i >= 0; i--) {
        const o = s.orders[i];
        if (o.at <= s.day) {
          s.stock[o.k] += o.q;
          s.orders.splice(i, 1); emit('deliv', { k: o.k });
        }
      }
      MK.forEach((k) => { s.avg[k] = s.price[k] * (s.auto.mat ? 1.07 : 1); });
      work(s, h);
      if (Math.floor(s.day) > d0) daily(s);
      if (s.over) return;
    }
  }
  function quick(s) { checkGoals(s); checkChal(s); checkBadges(s); checkScen(s); autoBuy(s); autoService(s); } // po decyzjach gracza, bez czekania na nowy dzień

  root.Sim = {
    improve, improveAll, improveAllCost, impLeft, impCost, impFit, impSum, maxFore, hireFore, fireFore, pinFore, foreAt, foreTxt, foreFx, refreshFore, chalView, newChal, CH, boss, betView, contest, nemesis, startRival, canMove, moveTo, cityOf, cityVal, perk,
    create, tick, quick, drain, dispatch, money, mld, dateOf, estimate, basePrice, activeStages, projProgress, remainWork, needMach,
    maxProjects, maxWorkers, capacity, stockVol, creditLimit, debtFloor, demand, incoming, disc, deliv,
    sign, reject, negotiate, negChance, bid, bidChance, plotPrice, ownValue, ownRent, buildOwn, sellOwn,
    hire, fire, bonus, pin, refreshCands, order, sellMat, surplus, sellValue, sponsor, sponsorAmt, sponsorIn, buyMach, sellMach, machValue, service, serviceCost, upgrade, borrow, repay, cancel,
    addXp, eventView, resolveEvent, GOALS, EVENTS, addOffer, rollEvent, finish,
    goalOf, migrate, locOf, landPrice, landValue, buyout, buyLand, sellLand, canBuild, rentTotal, landTax, freePlots, population,
    openDistrict, checkDistricts, zone, zoneCost, rivalStart, isFree,
    hood, perkList, sitePerks, previewPerks, CAT, CATN, SYN, SCEN, scenView, checkScen, allowed, distName, megaBuilt, addMegaPlots, renovate, renoCost, BADGES, checkBadges, firmValue, firmAssets, companyValue, ranking, buyFirm, activeFirms, progOf,
    WIE, reg, isTow, designErr, saveDesign, dropDesign, briefList, briefOk, briefPrice, briefBon, useDesign, newBrief, PROJ,
    landCost, askAt, askFor, askLeft, skipAsk, newAsk, starsOf, starSum, STARS,
    risk, satur, satCount, siteValue, sellSite, giveDar, dar, planDistrict, planCost, ownReady, renoAll, renoAllCost, renoList, here, byGreen, look, SHAPE_B,
  };
})(typeof window !== 'undefined' ? window : globalThis);

// Dane gry: wszystkie liczby, które warto stroić, są w tym pliku.
// w Node (testy) język i słowniki trzeba wczytać ręcznie; w przeglądarce robi to index.html
if (typeof window === 'undefined' && typeof require === 'function' && !globalThis.Lang) {
  require('./lang.js');
  if (globalThis.Lang.code !== 'pl') { const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'i18n'); if (fs.existsSync(dir)) fs.readdirSync(dir).filter((f) => f.endsWith('.js')).sort().forEach((f) => require(path.join(dir, f))); }
}
(function (root) {
  'use strict';

  const MAT = {
    beton:  { n: _('Beton'),            u: 'm³',   p: 420,  vol: 1 },
    stal:   { n: _('Stal zbrojeniowa'), u: 't',    p: 4200, vol: 2 },
    cegla:  { n: _('Pustaki i cegła'),  u: _('pal.'), p: 900,  vol: 1.5 },
    drewno: { n: _('Drewno'),           u: 'm³',   p: 1600, vol: 1.5 },
    dach:   { n: _('Pokrycie dachu'),   u: _('pal.'), p: 1400, vol: 1.5 },
    inst:   { n: _('Instalacje i okna'), u: _('kpl.'), p: 3500, vol: 1 },
    wyk:    { n: _('Wykończenie'),      u: _('kpl.'), p: 3000, vol: 1 },
  };

  const TRADE = {
    ziemia: { n: _('Operator-betoniarz'), short: _('Operatorzy'), c: '#e2571e', wage: 430 },
    mur:    { n: _('Murarz'),             short: _('Murarze'),    c: '#d6331f', wage: 410 },
    ciesla: { n: _('Cieśla-dekarz'),      short: _('Cieśle'),     c: '#8a5a2b', wage: 420 },
    inst:   { n: _('Instalator'),         short: _('Instalatorzy'), c: '#1f6fd6', wage: 450 },
    wyk:    { n: _('Wykończeniowiec'),    short: _('Wykończenie'), c: '#f4f4f0', wage: 400 },
  };

  const STAGE = {
    rozb:   { n: _('Rozbiórka'),        trade: 'ziemia', out: true },
    ziemne: { n: _('Roboty ziemne'),    trade: 'ziemia', out: true },
    fund:   { n: _('Fundamenty'),       trade: 'ziemia', out: true },
    konstr: { n: _('Stan surowy'),      trade: 'mur',    out: true },
    dach:   { n: _('Dach'),             trade: 'ciesla', out: true },
    inst:   { n: _('Instalacje i okna'), trade: 'inst',  out: false, overlap: 0.5 },
    wyk:    { n: _('Wykończenie'),      trade: 'wyk',    out: false, overlap: 0.5 },
  };
  const ORDER = ['ziemne', 'fund', 'konstr', 'dach', 'inst', 'wyk'];

  // work: roboczodniówki na etap w kolejności ORDER; mat: materiały na etap
  const TYPE = {
    garaz: { n: _('Garaż dwustanowiskowy'), lvl: 1, xp: 14, cap: 5, floors: 1,
      work: [6, 6, 12, 6, 4, 8],
      mat: { fund: { beton: 14, stal: 0.8 }, konstr: { cegla: 12, beton: 3 }, dach: { drewno: 4, dach: 5 }, inst: { inst: 2 }, wyk: { wyk: 3 } } },
    dom: { n: _('Dom jednorodzinny'), lvl: 1, xp: 30, cap: 6, floors: 1, scaffold: true,
      work: [13, 14, 30, 20, 14, 22],
      mat: { fund: { beton: 42, stal: 3 }, konstr: { cegla: 50, beton: 18, stal: 1 }, dach: { drewno: 14, dach: 16 }, inst: { inst: 12 }, wyk: { wyk: 16 } } },
    willa: { n: _('Willa z garażem'), lvl: 2, xp: 50, cap: 8, floors: 2, scaffold: true,
      work: [20, 22, 52, 28, 24, 40],
      mat: { fund: { beton: 70, stal: 5 }, konstr: { cegla: 92, beton: 40, stal: 3 }, dach: { drewno: 22, dach: 26 }, inst: { inst: 24 }, wyk: { wyk: 36 } } },
    pawilon: { n: _('Sklep osiedlowy'), lvl: 2, xp: 55, cap: 8, floors: 1,
      work: [22, 26, 44, 18, 30, 36],
      mat: { fund: { beton: 100, stal: 7 }, konstr: { cegla: 60, stal: 9, beton: 24 }, dach: { drewno: 8, dach: 34 }, inst: { inst: 34 }, wyk: { wyk: 30 } } },
    hala: { n: _('Hala magazynowa'), lvl: 3, xp: 95, cap: 11, floors: 2, crane: true,
      work: [34, 40, 72, 40, 30, 36],
      mat: { fund: { beton: 220, stal: 15 }, konstr: { stal: 46, cegla: 40, beton: 30 }, dach: { stal: 8, dach: 80 }, inst: { inst: 38 }, wyk: { wyk: 34 } } },
    kamienica: { n: _('Kamienica'), lvl: 3, xp: 130, cap: 14, floors: 4, crane: true, scaffold: true,
      work: [36, 46, 130, 40, 64, 104],
      mat: { fund: { beton: 180, stal: 14 }, konstr: { cegla: 290, beton: 170, stal: 22 }, dach: { drewno: 36, dach: 44 }, inst: { inst: 74 }, wyk: { wyk: 110 } } },
    szkola: { n: _('Szkoła podstawowa'), lvl: 4, xp: 190, cap: 17, floors: 3, crane: true, scaffold: true, tender: true,
      work: [50, 60, 170, 50, 90, 130],
      mat: { fund: { beton: 290, stal: 24 }, konstr: { cegla: 350, beton: 260, stal: 38 }, dach: { drewno: 14, dach: 92 }, inst: { inst: 112 }, wyk: { wyk: 140 } } },
    blok: { n: _('Blok mieszkalny'), lvl: 4, xp: 240, cap: 20, floors: 7, crane: true, scaffold: true,
      work: [56, 80, 260, 44, 130, 190],
      mat: { fund: { beton: 380, stal: 34 }, konstr: { cegla: 430, beton: 700, stal: 84 }, dach: { drewno: 10, dach: 66 }, inst: { inst: 180 }, wyk: { wyk: 230 } } },
    szpital: { n: _('Szpital powiatowy'), lvl: 5, xp: 360, cap: 24, floors: 6, crane: true, scaffold: true, tender: true,
      work: [80, 110, 330, 70, 220, 260],
      mat: { fund: { beton: 560, stal: 52 }, konstr: { cegla: 420, beton: 980, stal: 132 }, dach: { drewno: 12, dach: 110 }, inst: { inst: 350 }, wyk: { wyk: 330 } } },
    biurowiec: { n: _('Biurowiec'), lvl: 5, xp: 420, cap: 26, floors: 12, crane: true,
      work: [90, 140, 380, 50, 260, 300],
      mat: { fund: { beton: 760, stal: 80 }, konstr: { beton: 1500, stal: 250, cegla: 160 }, dach: { dach: 80, stal: 10 }, inst: { inst: 440 }, wyk: { wyk: 380 } } },
    wiezowiec: { n: _('Wieżowiec'), lvl: 6, xp: 1000, cap: 36, floors: 26, crane: true,
      work: [160, 260, 820, 80, 520, 600],
      mat: { fund: { beton: 2200, stal: 260 }, konstr: { beton: 4600, stal: 860, cegla: 300 }, dach: { dach: 90, stal: 60 }, inst: { inst: 1150 }, wyk: { wyk: 980 } } },
    szeregowiec: { n: _('Domy szeregowe'), lvl: 2, xp: 72, cap: 10, floors: 2, scaffold: true,
      work: [26, 30, 80, 38, 36, 60],
      mat: { fund: { beton: 105, stal: 8 }, konstr: { cegla: 150, beton: 62, stal: 5 }, dach: { drewno: 34, dach: 40 }, inst: { inst: 36 }, wyk: { wyk: 50 } } },
    restauracja: { n: _('Restauracja'), lvl: 2, xp: 58, cap: 8, floors: 1, scaffold: true,
      work: [18, 22, 44, 26, 32, 44],
      mat: { fund: { beton: 78, stal: 6 }, konstr: { cegla: 68, beton: 20, stal: 3 }, dach: { drewno: 20, dach: 26 }, inst: { inst: 32 }, wyk: { wyk: 40 } } },
    salon: { n: _('Salon samochodowy'), lvl: 3, xp: 100, cap: 12, floors: 1,
      work: [30, 36, 66, 34, 50, 50],
      mat: { fund: { beton: 190, stal: 14 }, konstr: { stal: 34, beton: 60, cegla: 30 }, dach: { stal: 8, dach: 58 }, inst: { inst: 62 }, wyk: { wyk: 50 } } },
    komisariat: { n: _('Komisariat policji'), lvl: 3, xp: 115, cap: 13, floors: 2, scaffold: true, tender: true,
      work: [28, 36, 88, 30, 50, 62],
      mat: { fund: { beton: 160, stal: 13 }, konstr: { cegla: 210, beton: 90, stal: 16 }, dach: { stal: 4, dach: 42 }, inst: { inst: 60 }, wyk: { wyk: 60 } } },
    kosciol: { n: _('Kościół'), lvl: 4, xp: 200, cap: 16, floors: 1, crane: true, scaffold: true,
      work: [44, 58, 190, 76, 60, 120],
      mat: { fund: { beton: 240, stal: 20 }, konstr: { cegla: 460, beton: 120, stal: 20 }, dach: { drewno: 60, dach: 72 }, inst: { inst: 70 }, wyk: { wyk: 150 } } },
    kino: { n: _('Kino'), lvl: 4, xp: 195, cap: 17, floors: 2, crane: true,
      work: [48, 62, 166, 56, 104, 130],
      mat: { fund: { beton: 320, stal: 28 }, konstr: { beton: 340, stal: 60, cegla: 160 }, dach: { stal: 14, dach: 80 }, inst: { inst: 140 }, wyk: { wyk: 140 } } },
    basen: { n: _('Aquapark'), lvl: 5, xp: 370, cap: 24, floors: 1, crane: true, tender: true,
      work: [92, 126, 260, 110, 240, 200],
      mat: { fund: { beton: 720, stal: 66 }, konstr: { beton: 520, stal: 90, drewno: 90 }, dach: { drewno: 40, dach: 130 }, inst: { inst: 380 }, wyk: { wyk: 250 } } },
    muzeum: { n: _('Muzeum'), lvl: 5, xp: 400, cap: 24, floors: 2, crane: true, scaffold: true, tender: true,
      work: [80, 112, 340, 90, 180, 300],
      mat: { fund: { beton: 560, stal: 50 }, konstr: { cegla: 560, beton: 620, stal: 80 }, dach: { dach: 110, stal: 24, drewno: 14 }, inst: { inst: 230 }, wyk: { wyk: 390 } } },
    przedszkole: { n: _('Przedszkole'), lvl: 2, xp: 52, cap: 8, floors: 1, scaffold: true, tender: true,
      work: [18, 22, 44, 22, 26, 36],
      mat: { fund: { beton: 80, stal: 6 }, konstr: { cegla: 70, beton: 22, stal: 3 }, dach: { drewno: 16, dach: 24 }, inst: { inst: 26 }, wyk: { wyk: 30 } } },
    stacja: { n: _('Stacja paliw'), lvl: 3, xp: 80, cap: 10, floors: 1,
      work: [20, 26, 34, 22, 44, 34],
      mat: { fund: { beton: 110, stal: 9 }, konstr: { cegla: 34, stal: 16, beton: 30 }, dach: { stal: 14, dach: 26 }, inst: { inst: 52 }, wyk: { wyk: 30 } } },
    remiza: { n: _('Remiza strażacka'), lvl: 3, xp: 110, cap: 12, floors: 2, tender: true,
      work: [26, 34, 90, 30, 40, 56],
      mat: { fund: { beton: 150, stal: 12 }, konstr: { cegla: 200, beton: 70, stal: 14 }, dach: { stal: 6, dach: 40 }, inst: { inst: 46 }, wyk: { wyk: 52 } } },
    hotel: { n: _('Hotel'), lvl: 4, xp: 210, cap: 18, floors: 6, crane: true, scaffold: true,
      work: [50, 70, 220, 40, 120, 170],
      mat: { fund: { beton: 330, stal: 30 }, konstr: { cegla: 380, beton: 420, stal: 60 }, dach: { dach: 60, stal: 6 }, inst: { inst: 160 }, wyk: { wyk: 210 } } },
    market: { n: _('Supermarket'), lvl: 4, xp: 170, cap: 16, floors: 1,
      work: [40, 50, 110, 60, 70, 80],
      mat: { fund: { beton: 300, stal: 24 }, konstr: { stal: 60, cegla: 120, beton: 60 }, dach: { stal: 16, dach: 110 }, inst: { inst: 90 }, wyk: { wyk: 80 } } },
    parking: { n: _('Parking wielopoziomowy'), lvl: 5, xp: 300, cap: 22, floors: 5, crane: true,
      work: [60, 90, 300, 30, 60, 90],
      mat: { fund: { beton: 520, stal: 48 }, konstr: { beton: 1300, stal: 160 }, dach: { stal: 10, dach: 20 }, inst: { inst: 60 }, wyk: { wyk: 70 } } },
    apartamentowiec: { n: _('Apartamentowiec'), lvl: 5, xp: 400, cap: 26, floors: 10, crane: true,
      work: [80, 120, 360, 50, 220, 300],
      mat: { fund: { beton: 640, stal: 60 }, konstr: { beton: 1100, stal: 150, cegla: 400 }, dach: { dach: 70, stal: 10 }, inst: { inst: 360 }, wyk: { wyk: 420 } } },
    galeria: { n: _('Galeria handlowa'), lvl: 6, xp: 700, cap: 32, floors: 3, crane: true,
      work: [110, 160, 460, 160, 360, 420],
      mat: { fund: { beton: 1300, stal: 120 }, konstr: { beton: 2100, stal: 420, cegla: 300 }, dach: { stal: 90, dach: 260 }, inst: { inst: 640 }, wyk: { wyk: 620 } } },
    kampus: { n: _('Kampus biurowy'), lvl: 7, xp: 900, cap: 34, floors: 14, crane: true,
      work: [120, 190, 560, 70, 380, 430],
      mat: { fund: { beton: 1500, stal: 160 }, konstr: { beton: 2900, stal: 520, cegla: 200 }, dach: { dach: 90, stal: 30 }, inst: { inst: 760 }, wyk: { wyk: 640 } } },
    rezydencja: { n: _('Wieża mieszkalna'), lvl: 8, xp: 1300, cap: 38, floors: 22, crane: true,
      work: [150, 230, 760, 70, 480, 600],
      mat: { fund: { beton: 1900, stal: 200 }, konstr: { beton: 3600, stal: 520, cegla: 900 }, dach: { dach: 80, stal: 20 }, inst: { inst: 900 }, wyk: { wyk: 1100 } } },
    drapacz: { n: _('Drapacz chmur'), lvl: 9, xp: 2600, cap: 44, floors: 40, crane: true,
      work: [260, 420, 1300, 120, 820, 940],
      mat: { fund: { beton: 3600, stal: 420 }, konstr: { beton: 7600, stal: 1500, cegla: 400 }, dach: { dach: 120, stal: 120 }, inst: { inst: 1800 }, wyk: { wyk: 1550 } } },
    panorama: { n: _('Wieża Panorama'), lvl: 11, xp: 3400, cap: 48, floors: 34, crane: true,
      work: [280, 440, 1450, 130, 900, 1150],
      mat: { fund: { beton: 3800, stal: 420 }, konstr: { beton: 7400, stal: 1200, cegla: 1200 }, dach: { dach: 120, stal: 60 }, inst: { inst: 1900 }, wyk: { wyk: 2100 } } },
    finanse: { n: _('Centrum finansowe'), lvl: 12, xp: 4600, cap: 52, floors: 46, crane: true,
      work: [340, 540, 1700, 160, 1100, 1250],
      mat: { fund: { beton: 4800, stal: 560 }, konstr: { beton: 9800, stal: 2100, cegla: 400 }, dach: { dach: 140, stal: 160 }, inst: { inst: 2500 }, wyk: { wyk: 2100 } } },
    // Budynki z własną premią. eff: opis premii dla gracza (liczby są w Sim), like: stawiany w tych dzielnicach co podany typ,
    // cat: grupa w sąsiedztwie, pop: mieszkańcy, city: budynek tylko z jednego miasta
    domek_a: { n: _('Domek letniskowy'), lvl: 1, xp: 20, cap: 5, floors: 2, cat: 'res', pop: 2, like: 'dom',
      work: [7, 8, 18, 14, 8, 13],
      mat: { fund: { beton: 20, stal: 1.4 }, konstr: { drewno: 24, beton: 4 }, dach: { drewno: 8, dach: 13 }, inst: { inst: 6 }, wyk: { wyk: 9 } },
      eff: _('Blisko parku lub wody wart o 20% więcej') },
    warsztat: { n: _('Warsztat samochodowy'), lvl: 1, xp: 26, cap: 6, floors: 1, cat: 'ind', pop: 0, like: 'stacja',
      work: [10, 12, 22, 12, 12, 14],
      mat: { fund: { beton: 44, stal: 3 }, konstr: { cegla: 30, beton: 10, stal: 3 }, dach: { dach: 14, stal: 1 }, inst: { inst: 12 }, wyk: { wyk: 9 } },
      eff: _('Własny warsztat: serwis sprzętu tańszy o 15%, dwa o 30%') },
    browar: { n: _('Browar rzemieślniczy'), lvl: 3, xp: 112, cap: 12, floors: 2, scaffold: true, cat: 'shop', pop: 2, like: 'restauracja',
      work: [28, 36, 88, 32, 58, 50],
      mat: { fund: { beton: 170, stal: 13 }, konstr: { cegla: 210, beton: 60, stal: 14 }, dach: { drewno: 18, dach: 38 }, inst: { inst: 66 }, wyk: { wyk: 48 } },
      eff: _('Restauracje i hotele w pobliżu warte o 8% więcej') },
    palmiarnia: { n: _('Palmiarnia'), lvl: 4, xp: 185, cap: 15, floors: 2, scaffold: true, tender: true, cat: 'fun', pop: 0, like: 'muzeum',
      work: [44, 54, 128, 100, 92, 104],
      mat: { fund: { beton: 260, stal: 22 }, konstr: { stal: 74, beton: 90, cegla: 50 }, dach: { stal: 30, dach: 60 }, inst: { inst: 150 }, wyk: { wyk: 104 } },
      eff: _('Domy i mieszkania w pobliżu warte o 8% więcej') },
    planetarium: { n: _('Centrum nauki'), lvl: 5, xp: 375, cap: 23, floors: 3, crane: true, tender: true, cat: 'fun', pop: 0, like: 'muzeum',
      work: [80, 112, 300, 110, 210, 250],
      mat: { fund: { beton: 560, stal: 52 }, konstr: { beton: 640, stal: 110, cegla: 120 }, dach: { stal: 50, dach: 100 }, inst: { inst: 330 }, wyk: { wyk: 300 } },
      eff: _('Zlecenia na szkoły i przedszkola w tej dzielnicy lepiej płatne o 15%') },
    cieplownia: { n: _('Elektrociepłownia'), lvl: 5, xp: 390, cap: 24, floors: 5, crane: true, tender: true, cat: 'ind', pop: 0, like: 'hala',
      work: [90, 140, 340, 90, 300, 140],
      mat: { fund: { beton: 820, stal: 80 }, konstr: { beton: 900, stal: 230 }, dach: { stal: 30, dach: 60 }, inst: { inst: 480 }, wyk: { wyk: 130 } },
      eff: _('Budowy w całej dzielnicy zużywają o 6% mniej materiałów, ale domy tuż obok tracą 10% wartości') },
    filharmonia: { n: _('Filharmonia'), lvl: 6, xp: 780, cap: 32, floors: 3, crane: true, scaffold: true, tender: true, cat: 'fun', pop: 0, like: 'muzeum',
      work: [120, 180, 500, 190, 400, 480],
      mat: { fund: { beton: 1400, stal: 130 }, konstr: { beton: 1700, stal: 430, cegla: 200 }, dach: { stal: 160, dach: 160 }, inst: { inst: 760 }, wyk: { wyk: 780 } },
      eff: _('Oddana z jakością co najmniej 85 daje dodatkowe 5 punktów renomy') },
    las: { n: _('Wieżowiec-las'), lvl: 7, xp: 1050, cap: 35, floors: 19, crane: true, cat: 'res', pop: 260, like: 'rezydencja',
      work: [130, 210, 640, 90, 410, 560],
      mat: { fund: { beton: 1700, stal: 180 }, konstr: { beton: 3300, stal: 540, cegla: 300 }, dach: { dach: 90, stal: 30 }, inst: { inst: 820 }, wyk: { wyk: 1000 } },
      eff: _('Czynsz o 15% wyższy, bo każdy chce mieszkać wśród drzew') },
    skret: { n: _('Skręcona wieża'), lvl: 10, xp: 3000, cap: 46, floors: 34, crane: true, cat: 'off', pop: 640, like: 'drapacz',
      work: [270, 430, 1400, 130, 900, 1000],
      mat: { fund: { beton: 3700, stal: 440 }, konstr: { beton: 7400, stal: 1650, cegla: 200 }, dach: { dach: 110, stal: 160 }, inst: { inst: 2000 }, wyk: { wyk: 1700 } } },
    blizniaki: { n: _('Bliźniacze wieże'), lvl: 13, xp: 6000, cap: 58, floors: 44, crane: true, cat: 'off', pop: 1300, like: 'finanse',
      work: [420, 660, 2150, 190, 1350, 1500],
      mat: { fund: { beton: 6000, stal: 700 }, konstr: { beton: 12200, stal: 2650, cegla: 500 }, dach: { dach: 170, stal: 220 }, inst: { inst: 3100 }, wyk: { wyk: 2600 } } },
    familok: { n: _('Familok'), lvl: 2, xp: 74, cap: 10, floors: 3, scaffold: true, cat: 'res', pop: 44, city: 'weglowice', like: 'szeregowiec',
      work: [26, 30, 84, 36, 36, 60],
      mat: { fund: { beton: 105, stal: 8 }, konstr: { cegla: 176, beton: 54, stal: 5 }, dach: { drewno: 30, dach: 36 }, inst: { inst: 36 }, wyk: { wyk: 48 } },
      eff: _('Tylko tutaj. Czynsz o 25% wyższy i nie spada, gdy budynek się starzeje') },
    pensjonat: { n: _('Pensjonat góralski'), lvl: 3, xp: 122, cap: 13, floors: 3, scaffold: true, cat: 'hot', pop: 18, city: 'gorzyca', like: 'willa',
      work: [34, 42, 118, 48, 58, 92],
      mat: { fund: { beton: 160, stal: 12 }, konstr: { cegla: 90, drewno: 130, beton: 60 }, dach: { drewno: 44, dach: 50 }, inst: { inst: 66 }, wyk: { wyk: 92 } },
      eff: _('Tylko tutaj. Zimą czynsz wyższy o 60%, bo zjeżdżają narciarze') },
    oceanarium: { n: _('Oceanarium'), lvl: 5, xp: 400, cap: 25, floors: 2, crane: true, tender: true, cat: 'fun', pop: 0, city: 'jantar', like: 'basen',
      work: [96, 130, 280, 120, 270, 210],
      mat: { fund: { beton: 780, stal: 72 }, konstr: { beton: 520, stal: 110, drewno: 110 }, dach: { drewno: 60, dach: 130 }, inst: { inst: 420 }, wyk: { wyk: 250 } },
      eff: _('Tylko tutaj. Latem hotele w pobliżu zarabiają o 20% więcej') },
    // wielkie inwestycje: tylko na terenach za obwodnicą, po otwarciu wszystkich dzielnic
    stadion: { n: _('Stadion Miejski'), lvl: 5, xp: 1800, cap: 60, floors: 0, crane: true, tender: true, mega: true,
      work: [240, 380, 1300, 520, 600, 760],
      mat: { fund: { beton: 2600, stal: 240 }, konstr: { beton: 5200, stal: 900, cegla: 300 }, dach: { stal: 380, dach: 240 }, inst: { inst: 900 }, wyk: { wyk: 1000 } },
      eff: _('Renoma +8, więcej zleceń w całym mieście, mecze i kibice') },
    dworzec: { n: _('Dworzec Kolejowy'), lvl: 5, xp: 1500, cap: 50, floors: 0, crane: true, tender: true, mega: true,
      work: [200, 300, 1000, 420, 520, 640],
      mat: { fund: { beton: 1900, stal: 180 }, konstr: { beton: 3200, stal: 700, cegla: 1400 }, dach: { stal: 420, dach: 120 }, inst: { inst: 800 }, wyk: { wyk: 820 } },
      eff: _('Kolej dowozi materiały: dostawy o połowę tańsze i szybsze, materiały 4% tańsze') },
    wieza: { n: _('Wieża Widokowa'), lvl: 6, xp: 2200, cap: 50, floors: 0, crane: true, mega: true,
      work: [160, 360, 1500, 200, 700, 700],
      mat: { fund: { beton: 3000, stal: 300 }, konstr: { beton: 6200, stal: 1200 }, dach: { stal: 200, dach: 40 }, inst: { inst: 1300 }, wyk: { wyk: 1100 } },
      eff: _('Bilety dla turystów co dzień, renoma +5, droższe grunty w mieście') },
    arena: { n: _('Hala Widowiskowa'), lvl: 6, xp: 2000, cap: 55, floors: 0, crane: true, mega: true,
      work: [200, 320, 1100, 600, 700, 800],
      mat: { fund: { beton: 2200, stal: 220 }, konstr: { beton: 4200, stal: 1000, cegla: 200 }, dach: { stal: 600, dach: 260 }, inst: { inst: 1100 }, wyk: { wyk: 1200 } },
      eff: _('Czynsz od organizatorów, a od czasu do czasu wielkie koncerty') },
  };

  const MACH = {
    koparka: { n: _('Koparka'),             buy: 175000, rent: 1500, up: 160, d: _('Roboty ziemne i rozbiórki') },
    pompa:   { n: _('Betonomieszarka z pompą'), buy: 150000, rent: 1300, up: 150, d: _('Fundamenty') },
    zuraw:   { n: _('Żuraw wieżowy'),       buy: 420000, rent: 2700, up: 320, d: _('Stan surowy i dach wysokich budynków') },
    ruszt:   { n: _('Komplet rusztowań'),   buy: 62000,  rent: 520,  up: 25,  d: _('Wykończenie budynków z elewacją') },
    tir:     { n: _('Ciężarówka dostawcza'), buy: 110000, rent: 0,   up: 120, d: _('Szybsze i tańsze dostawy materiałów') },
  };

  const UPG = {
    biuro:    { n: _('Biuro'),             cost: [55000, 170000, 420000, 950000, 2100000, 4000000, 7000000, 12000000], d: _('Każdy poziom: +1 budowa naraz i więcej zleceń'), },
    socjal:   { n: _('Zaplecze socjalne'), cost: [35000, 110000, 300000, 700000, 1500000, 3000000, 6000000, 10000000], d: _('Każdy poziom: +8 miejsc dla pracowników i lepsze morale') },
    magazyn:  { n: _('Magazyn'),           cost: [30000, 90000, 240000, 600000, 1300000, 2800000, 5000000, 9000000, 16000000, 28000000, 45000000, 70000000], d: _('Każdy poziom podwaja pojemność magazynu') },
    warsztat: { n: _('Warsztat'),          cost: [40000, 130000, 340000, 800000, 1800000], d: _('Wolniejsze zużycie sprzętu i tańszy serwis') },
    bhp:      { n: _('Program BHP'),       cost: [20000, 70000, 190000, 450000, 1000000], d: _('Mniej wypadków i spokojne kontrole') },
    szkol:    { n: _('Szkolenia'),         cost: [30000, 100000, 280000, 700000, 1600000], d: _('Pracownicy szybciej zdobywają umiejętności') },
  };

  // do poziomu 10 ręcznie, dalej bez górnej granicy: każdy kolejny awans kosztuje o 30% więcej doświadczenia
  const LEVELS = [0, 0, 55, 210, 560, 1250, 2600, 5200, 9000, 15000, 24000]; for (let l = 11, g = 12000; l <= 99; l++, g *= l < 30 ? 1.3 : 1.05) LEVELS[l] = LEVELS[l - 1] + Math.round(g / 1000) * 1000;
  const LVNAME = ['', _('Złota rączka'), _('Ekipa remontowa'), _('Firma budowlana'), _('Generalny wykonawca'), _('Potentat regionu'), _('Legenda branży'), _('Koncern budowlany'), _('Lider kraju'), _('Gigant budownictwa'), _('Imperium budowlane'),
    _('Budowniczy metropolii'), _('Architekt miasta'), _('Filar gospodarki'), _('Koncern europejski'), _('Potęga kontynentu'), _('Globalny gracz'), _('Światowa marka'), _('Tytan budownictwa'), _('Żywa legenda'), _('Legenda świata')];
  for (let l = 21; l <= 99; l++) LVNAME[l] = _f('Legenda świata, gwiazda {0}', l - 20);
  // co daje awans od poziomu 11 w górę: na zmianę tempo, ceny i materiały, a co pięć poziomów dodatkowa budowa
  const GAIN = [['ludzie', _('tempo wszystkich budów +2%')], ['renoma', _('klienci płacą o 1,25% więcej')], ['mat', _('materiały tańsze o 2%')]];
  const lvGain = (l) => (l < 11 || l > 30 ? null : l % 5 === 0 ? ['plac', _('jedna budowa naraz więcej')] : GAIN[l % 3]);

  const WEATHER = {
    slonce: { n: _('Słonecznie'), f: 1.05 },
    chmury: { n: _('Pochmurno'),  f: 1 },
    deszcz: { n: _('Deszcz'),     f: 0.65 },
    burza:  { n: _('Burza'),      f: 0.25 },
    snieg:  { n: _('Śnieg'),      f: 0.5 },
  };

  const DIFF = {
    latwy:    { n: _('Spokojny'), cash: 330000, margin: 1.12, ev: 0.7 },
    normalny: { n: _('Normalny'), cash: 220000, margin: 1.0,  ev: 1 },
    trudny:   { n: _('Twardy'),   cash: 140000, margin: 0.87, ev: 1.35 },
  };

  const FIRST_M = ['Marek', 'Zbigniew', 'Krzysztof', 'Piotr', 'Adam', 'Tomasz', 'Janusz', 'Paweł', 'Andrzej', 'Grzegorz', 'Dariusz', 'Łukasz', 'Mateusz', 'Rafał', 'Sławomir', 'Waldemar', 'Kamil', 'Bartosz', 'Oleh', 'Taras']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const FIRST_F = ['Anna', 'Katarzyna', 'Ewa', 'Monika', 'Joanna', 'Beata', 'Oksana', 'Magda', 'Zofia', 'Iwona']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const LAST = ['Nowak', 'Wrona', 'Kaczmarek', 'Mazur', 'Krawczyk', 'Dudek', 'Wróbel', 'Pająk', 'Sikora', 'Baran', 'Szewczyk', 'Pietrzak', 'Marciniak', 'Bąk', 'Walczak', 'Kubiak', 'Wilk', 'Lis', 'Kozak', 'Gajda', 'Mróz', 'Szulc', 'Cegła', 'Kielnia', 'Młotek', 'Kafel']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const CLIENT_P = ['Państwo Mazurek', 'Państwo Wrona', 'Pani Halina Sikora', 'Pan Ryszard Dudek', 'Państwo Kubiak', 'Pani Teresa Lis', 'Pan Wiesław Bąk', 'Państwo Gajda', 'Pani Jolanta Wilk', 'Państwo Szulc']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const CLIENT_B = ['Spółka Zielone Wzgórze', 'Piekarnia U Stefana', 'Delikatesy Pod Dębem', 'Logis-Trans', 'Kwiatkowski i Córki', 'Inwestycje Nad Stawem', 'Fundusz Nowa Dzielnica', 'Grupa Północ', 'Spółdzielnia Jutrzenka']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const CLIENT_G = ['Urząd Gminy', 'Starostwo Powiatowe', 'Urząd Miasta', 'Samorząd Województwa']; // i18n-skip: imiona i nazwy własne zostają po polsku
  const RIVALS = ['Tanbud', 'Betonex Plus', 'Rusztex', 'Solid-Mur', 'Budimpet', 'Krzywa Ściana']; // i18n-skip: imiona i nazwy własne zostają po polsku

  // Dzielnice. Kwartał to [kolumna, wiersz] w siatce co 70 m, w każdym są cztery działki.
  // Śródmieście jest od początku. Kolejne otwierają się po kolei, gdy firma ma poziom
  // i w mieście kończą się wolne działki (albo najpóźniej w dniu day). Można też zapłacić
  // za uzbrojenie terenu wcześniej (cost): wtedy grunty w tej dzielnicy są 30% tańsze.
  const DIST = [
    { id: 'centrum', n: _('Śródmieście'), blocks: [[1, 0], [2, 0], [0, 1], [2, 1], [1, 2]], lvl: 1, day: 0, loc: [0.8, 1.35], cost: 0, ruins: 3,
      d: _('Stare centrum. Drogie grunty, sąsiedzi blisko.'), types: null },
    { id: 'zatorze', n: 'Zatorze', blocks: [[4, 0], [4, 1], [4, 2]], lvl: 2, day: 100, loc: [0.78, 1.05], cost: 90000, ruins: 2,
      d: _('Tanie działki pod domy po wschodniej stronie obwodnicy.'), types: ['dom', 'willa', 'garaz', 'pawilon', 'kamienica', 'przedszkole', 'stacja', 'szeregowiec', 'restauracja'] },
    { id: 'wzgorze', n: _('Słoneczne Wzgórze'), blocks: [[0, -1], [1, -1], [2, -1], [3, -1]], lvl: 3, day: 220, loc: [0.95, 1.3], cost: 240000, ruins: 1,
      d: _('Widok na całe miasto. Wille, kamienice i pierwsze bloki.'), types: ['willa', 'dom', 'kamienica', 'blok', 'szkola', 'pawilon', 'hotel', 'przedszkole', 'apartamentowiec', 'szeregowiec', 'kosciol', 'restauracja'] },
    { id: 'przemysl', n: _('Park Przemysłowy'), blocks: [[-1, 0], [-1, 1], [-1, 2]], lvl: 3, day: 320, loc: [0.72, 0.95], cost: 220000, ruins: 3,
      d: _('Hale, magazyny i hurtownie przy zachodniej obwodnicy.'), types: ['hala', 'pawilon', 'garaz', 'biurowiec', 'stacja', 'market', 'parking', 'remiza', 'salon', 'komisariat'] },
    { id: 'nadrzecze', n: 'Nadrzecze', blocks: [[0, 3], [1, 3], [2, 3], [3, 3]], lvl: 4, day: 440, loc: [1, 1.35], cost: 480000, ruins: 1,
      d: _('Nowe osiedla nad rzeką, szkoła i szpital dla rosnącego miasta.'), types: ['kamienica', 'blok', 'willa', 'szpital', 'szkola', 'pawilon', 'apartamentowiec', 'hotel', 'market', 'przedszkole', 'basen', 'kino', 'szeregowiec', 'restauracja', 'kosciol'] },
    { id: 'city', n: _('Nowe Centrum'), blocks: [[-1, -1], [4, -1], [-1, 3], [4, 3]], lvl: 5, day: 580, loc: [1.2, 1.6], cost: 1200000, ruins: 0,
      d: _('Biurowce i wieże na rogach obwodnicy. Najdroższe grunty w regionie.'), types: ['biurowiec', 'blok', 'wiezowiec', 'hala', 'szpital', 'galeria', 'apartamentowiec', 'parking', 'hotel', 'kino', 'muzeum'] },
    // drugi pierścień: narożniki za obwodnicą, dla firm na poziomie 6 i wyżej
    { id: 'tarasy', n: _('Zielone Tarasy'), outer: true, blocks: [[5, -2], [6, -2], [5, -3], [6, -3]], lvl: 6, day: 900, loc: [1.1, 1.45], cost: 2500000, ruins: 1,
      d: _('Tarasowe osiedla na wzgórzu za obwodnicą, z widokiem na stadion.'), types: ['apartamentowiec', 'willa', 'hotel', 'blok', 'przedszkole', 'kampus', 'szeregowiec', 'basen', 'restauracja'] },
    { id: 'port', n: _('Port Logistyczny'), outer: true, blocks: [[-2, -2], [-3, -2], [-2, -3], [-3, -3]], lvl: 7, day: 1050, loc: [0.85, 1.1], cost: 3500000, ruins: 3,
      d: _('Centra logistyczne, hale i parkingi przy autostradzie.'), types: ['hala', 'market', 'parking', 'stacja', 'kampus', 'remiza', 'salon', 'komisariat'] },
    { id: 'ogrody', n: _('Nowe Ogrody'), outer: true, blocks: [[-2, 4], [-3, 4], [-2, 5], [-3, 5]], lvl: 8, day: 1200, loc: [1.2, 1.5], cost: 5000000, ruins: 0,
      d: _('Prestiżowe rezydencje i wieże mieszkalne wśród parków.'), types: ['willa', 'apartamentowiec', 'rezydencja', 'hotel', 'galeria', 'przedszkole', 'muzeum', 'szeregowiec', 'restauracja'] },
    { id: 'biznes', n: _('Dzielnica Biznesu'), outer: true, blocks: [[5, 4], [6, 4], [5, 5], [6, 5]], lvl: 9, day: 1350, loc: [1.5, 1.9], cost: 8000000, ruins: 0,
      d: _('Drapacze chmur i siedziby korporacji. Najwyższe budynki w regionie.'), types: ['drapacz', 'kampus', 'biurowiec', 'wiezowiec', 'galeria', 'rezydencja', 'muzeum', 'kino'] },
    // trzeci krąg: wypełnia miasto dookoła, dla firm od poziomu 9
    { id: 'poludnie', n: _('Przedmieście Południowe'), outer: true, blocks: [[-1, 4], [0, 4], [-1, 5], [0, 5]], lvl: 9, day: 1450, loc: [1.1, 1.4], cost: 11000000, ruins: 1,
      d: _('Nowe osiedla na południe od obwodnicy, blisko dworca.'), types: ['szeregowiec', 'blok', 'apartamentowiec', 'szkola', 'restauracja', 'basen', 'rezydencja'] },
    { id: 'kolejowe', n: _('Osiedle Kolejowe'), outer: true, blocks: [[3, 4], [4, 4], [3, 5], [4, 5]], lvl: 10, day: 1550, loc: [1.15, 1.45], cost: 15000000, ruins: 2,
      d: _('Hotele, biura i mieszkania po drugiej stronie torów.'), types: ['hotel', 'biurowiec', 'apartamentowiec', 'kamienica', 'market', 'parking', 'panorama'] },
    { id: 'kultura', n: _('Dzielnica Kultury'), outer: true, blocks: [[-1, -2], [0, -2], [-1, -3], [0, -3]], lvl: 10, day: 1650, loc: [1.3, 1.6], cost: 20000000, ruins: 0,
      d: _('Muzea, kina i restauracje w sąsiedztwie stadionu.'), types: ['muzeum', 'kino', 'restauracja', 'hotel', 'kosciol', 'galeria', 'apartamentowiec'] },
    { id: 'widokowe', n: _('Wzgórza Widokowe'), outer: true, blocks: [[3, -2], [4, -2], [3, -3], [4, -3]], lvl: 11, day: 1750, loc: [1.4, 1.75], cost: 27000000, ruins: 0,
      d: _('Najdroższe mieszkania w mieście, każde z widokiem.'), types: ['panorama', 'rezydencja', 'willa', 'apartamentowiec', 'basen', 'szeregowiec'] },
    { id: 'wschod', n: _('Miasto Wschodnie'), outer: true, blocks: [[5, -1], [6, -1], [5, 0], [5, 2], [5, 3], [6, 3]], lvl: 12, day: 1850, loc: [1.5, 1.9], cost: 38000000, ruins: 0,
      d: _('Wieże i biura wokół hali widowiskowej.'), types: ['finanse', 'drapacz', 'kampus', 'biurowiec', 'hotel', 'panorama', 'kino'] },
    { id: 'zachod', n: _('Miasto Zachodnie'), outer: true, blocks: [[-2, -1], [-3, -1], [-2, 0], [-2, 2], [-2, 3], [-3, 3]], lvl: 13, day: 1950, loc: [1.2, 1.6], cost: 52000000, ruins: 2,
      d: _('Nowoczesne zakłady, biura i osiedla pod wieżą widokową.'), types: ['hala', 'salon', 'kampus', 'biurowiec', 'blok', 'finanse', 'komisariat', 'market'] },
    { id: 'jutra', n: _('Miasto Jutra'), outer: true, blocks: [[-1, 6], [0, 6], [3, 6], [4, 6]], lvl: 14, day: 2050, loc: [1.8, 2.3], cost: 75000000, ruins: 0,
      d: _('Ostatni wolny teren w regionie. Tylko najwyższe i najdroższe budynki.'), types: ['finanse', 'panorama', 'drapacz', 'rezydencja', 'wiezowiec', 'muzeum'] },
  ];
  // budynki z polem like trafiają do tych samych dzielnic co ich wzór
  for (const k in TYPE) if (TYPE[k].like) DIST.forEach((D) => { if (D.types && D.types.includes(TYPE[k].like)) D.types.push(k); });
  const RING = DIST.filter((D) => !D.outer).length;
  // stała kolejność działek: numer działki = pozycja na tej liście, więc stare zapisy pasują
  const LAYOUT = [];
  const addDist = (D, d) => D.blocks.forEach(([c, r]) => [[-14, 14], [14, 14], [-14, -14], [14, -14]].forEach(([dx, dz]) => {
    LAYOUT.push({ d, c, r, x: (c - 1.5) * 70 + dx, z: (r - 1) * 70 + dz, ry: dz < 0 ? Math.PI : 0, road: (r - 1) * 70 + (dz < 0 ? -35 : 35) });
  }));
  DIST.forEach((D, d) => { if (!D.outer) addDist(D, d); });
  // tereny wielkich inwestycji za obwodnicą, dopisane na końcu listy działek (stare zapisy się zgadzają)
  const MEGA = [
    { type: 'stadion', x: 0, z: -300, ry: 0, road: -175 },
    { type: 'dworzec', x: 0, z: 300, ry: Math.PI, road: 175 },
    { type: 'wieza', x: -345, z: 0, ry: Math.PI / 2, road: 105 },
    { type: 'arena', x: 345, z: 0, ry: -Math.PI / 2, road: -105 },
  ];
  MEGA.forEach((m) => LAYOUT.push({ d: 99, mega: m.type, x: m.x, z: m.z, ry: m.ry, road: m.road, r: 56 }));
  // drugi pierścień dopisany za terenami inwestycji
  DIST.forEach((D, d) => { if (D.outer) addDist(D, d); });
  // Własna dzielnica gracza: sześć kwartałów na zachodnich polach, między drogami wylotowymi. Nie jest na liście DIST
  // (nie otwiera jej miasto), tylko pod nazwą DIST.own; działki dopisane na samym końcu.
  DIST.own = { id: 'own', n: _('Własna dzielnica'), blocks: [[-5, 0], [-6, 0], [-5, 1], [-6, 1], [-5, 2], [-6, 2]], loc: 1.7, types: null, cost: 0, lvl: 14 };
  const OWN0 = LAYOUT.length; addDist(DIST.own, 'own');
  // co można wytyczyć w kwartale własnej dzielnicy; val: premia dla sąsiadów (grupa z SYN)
  const PLAN = {
    dzialki: { n: _('Cztery działki'), d: _('Grunt pod Twoje budynki. Możesz je też sprzedać inwestorom.'), cost: 4e6, land: 0.95 },
    park:    { n: _('Park'),           d: _('Domy obok warte o 10% więcej, hotele o 5%'), cost: 6e6, land: 0.35, val: { res: 0.1, hot: 0.05 } },
    rynek:   { n: _('Rynek'),          d: _('Sklepy obok warte o 12% więcej, hotele i rozrywka o 8%'), cost: 14e6, land: 0.35, val: { shop: 0.12, hot: 0.08, fun: 0.08, res: 0.03 } },
    sport:   { n: _('Boiska'),         d: _('Domy obok warte o 6% więcej, biura o 6%'), cost: 9e6, land: 0.35, val: { res: 0.06, off: 0.06, pub: 0.1 } },
  };
  // Dary dla miasta: firma płaci, miasto buduje, a obiekt zostaje na mapie na zawsze. days: ile trwa budowa
  const DAR = {
    fontanna: { n: _('Fontanna na stawie'), lvl: 3, cost: 400000, days: 20, d: _('Podświetlane strumienie na środku miejskiego stawu.'), eff: _('Domy i mieszkania w całym mieście warte o 2% więcej') },
    tramwaj:  { n: _('Linia tramwajowa'),   lvl: 7, cost: 18e6, days: 45, d: _('Tramwaj krąży po obwodnicy i staje przy każdej dzielnicy.'), eff: _('Czynsze w całym mieście wyższe o 5%') },
    zalew:    { n: _('Zalew z mostem'),     lvl: 9, cost: 55e6, days: 60, d: _('Plaża, kajaki i most wantowy na południowej drodze wylotowej.'), eff: _('Domy, mieszkania i hotele w całym mieście warte o 4% więcej') },
    kolo:     { n: _('Koło widokowe'),      lvl: 11, cost: 110e6, days: 50, d: _('Szesnaście gondoli czterdzieści pięć metrów nad miastem, nocą całe w światłach.'), eff: _('Hotele, sklepy i rozrywka warte o 6% więcej') },
    luk:      { n: _('Łuk triumfalny'),     lvl: 14, cost: 250e6, days: 60, d: _('Stoi nad główną ulicą, tuż przy bazie, z nazwą Twojej firmy na szczycie.'), eff: _('Renoma nigdy nie spadnie poniżej 60') },
  };
  // Prośby dzielnic: temat, wstęp i budynki, z których losuje się lista. lvl: od jakiego poziomu firmy, star: od której gwiazdki
  const ASK = {
    rodziny:  { n: _('Rodziny z dziećmi'),      d: _('Wprowadzają się młodzi i pytają, gdzie zamieszkać i gdzie posłać dzieci.'), t: ['dom', 'willa', 'szeregowiec', 'kamienica', 'blok', 'przedszkole', 'szkola', 'pawilon', 'domek_a', 'familok'] },
    zakupy:   { n: _('Po chleb na drugi koniec miasta'), d: _('Mieszkańcy mają dość wożenia siatek przez pół miasta.'), t: ['pawilon', 'market', 'galeria', 'restauracja', 'browar', 'parking', 'salon'] },
    praca:    { n: _('Praca na miejscu'),       d: _('Ludzie chcą pracować blisko domu, a nie stać w korkach.'), t: ['hala', 'warsztat', 'biurowiec', 'kampus', 'salon', 'cieplownia', 'browar', 'drapacz', 'finanse'] },
    spokoj:   { n: _('Spokojna okolica'),       d: _('Po ostatniej burzy wszyscy pytają o straż, policję i lekarza.'), t: ['remiza', 'komisariat', 'szpital', 'dom', 'szeregowiec', 'kosciol', 'apartamentowiec', 'pawilon'] },
    goscie:   { n: _('Goście z daleka'),        d: _('Turyści robią zdjęcia i wyjeżdżają, bo nie mają gdzie spać ani zjeść.'), t: ['hotel', 'restauracja', 'muzeum', 'pensjonat', 'browar', 'oceanarium', 'domek_a', 'parking'] },
    wieczor:  { n: _('Nuda po pracy'),          d: _('Wieczorem można tu najwyżej popatrzeć na latarnie.'), t: ['kino', 'basen', 'restauracja', 'palmiarnia', 'planetarium', 'filharmonia', 'browar', 'muzeum', 'kosciol'] },
    kierowcy: { n: _('Kierowcy mają dość'),     d: _('Samochody stoją na trawnikach, a po paliwo jedzie się do sąsiedniej gminy.'), t: ['garaz', 'warsztat', 'stacja', 'parking', 'salon'] },
    panorama: { n: _('Nowa panorama'),          d: _('Rada dzielnicy chce mieć widok na pocztówki.'), lvl: 6, star: 2, t: ['wiezowiec', 'rezydencja', 'drapacz', 'panorama', 'finanse', 'las', 'skret', 'blizniaki', 'apartamentowiec', 'biurowiec', 'hotel'] },
  };
  // mieszkańcy na budynek, do licznika ludności
  const POP = { garaz: 0, dom: 4, willa: 5, pawilon: 2, hala: 6, kamienica: 36, szkola: 30, blok: 140, szpital: 60, biurowiec: 90, wiezowiec: 520, ruin: 0, hotel: 50, apartamentowiec: 180, przedszkole: 0, stacja: 0, remiza: 0, market: 0, parking: 0, galeria: 0, stadion: 0, dworzec: 0, wieza: 0, arena: 0, kampus: 120, rezydencja: 320, drapacz: 700, szeregowiec: 14, panorama: 560, finanse: 900, restauracja: 2, salon: 0, komisariat: 0, kosciol: 0, kino: 0, basen: 0, muzeum: 0 };
  for (const k in TYPE) if (POP[k] === undefined) POP[k] = TYPE[k].pop || 0;

  // Brygadziści: każdy ma jedną cechę. Liczby rosną o 15% z każdym poziomem (1-5).
  // sp: tempo całej budowy, st+sb: tempo wybranych etapów, q: jakość, mat: oszczędność materiałów,
  // mor: morale dziennie, safe: mniej wypadków, wx: pogoda mniej przeszkadza, learn: szybsza nauka ekipy
  const TRAIT = {
    szybki:     { n: _('W gorącej wodzie kąpany'), d: _('Pogania wszystkich. Jest szybko, ale mniej dokładnie.'), sp: 0.2, q: -6 },
    dokladny:   { n: _('Perfekcjonista'),          d: _('Każdą ścianę mierzy trzy razy. Wolniej, za to pięknie.'), sp: -0.06, q: 9 },
    wysokosci:  { n: _('Mistrz wysokości'),        d: _('Mury i dach to żywioł tej osoby.'), st: ['konstr', 'dach'], sb: 0.28 },
    wykopy:     { n: _('Król wykopów'),            d: _('Zna każdą koparkę po imieniu.'), st: ['rozb', 'ziemne', 'fund'], sb: 0.4 },
    wnetrza:    { n: _('Złota rączka'),            d: _('Instalacje i wykończenie idą jak po maśle.'), st: ['inst', 'wyk'], sb: 0.28 },
    dusza:      { n: _('Dusza ekipy'),             d: _('Żart na każdą okazję. Ludzie pracują chętniej i uważniej.'), mor: 1.2, safe: 0.4 },
    gospodarz:  { n: _('Dobry gospodarz'),         d: _('Nic się nie marnuje, nawet gwoździe.'), mat: 0.08 },
    hart:       { n: _('Zahartowany charakter'),   d: _('Deszcz to nie deszcz, śnieg to nie śnieg.'), wx: 0.7 },
    nauczyciel: { n: _('Nauczyciel'),              d: _('Ekipa na tej budowie uczy się dużo szybciej.'), learn: 2 },
  };
  const FXP = [0, 0, 12, 32, 65, 120]; // doświadczenie brygadzisty na kolejne poziomy

  // Ulepszenia własnych budynków. cost: część ceny budynku, rent: premia do czynszu, t: jakie budynki (brak = każdy)
  const IMP = {
    foto:  { n: _('Fotowoltaika'),       d: _('Panele na dachu, niższe rachunki'), cost: 0.03, rent: 0.07 },
    winda: { n: _('Winda panoramiczna'), d: _('Szklany szyb przy elewacji'), cost: 0.05, rent: 0.12, t: ['kamienica', 'blok', 'hotel', 'apartamentowiec', 'biurowiec', 'galeria', 'parking', 'szkola', 'szpital', 'muzeum', 'komisariat', 'planetarium', 'pensjonat', 'filharmonia'] },
    garaz: { n: _('Garaż podziemny'),    d: _('Zjazd i miejsca dla najemców'), cost: 0.08, rent: 0.17, t: ['kamienica', 'blok', 'hotel', 'apartamentowiec', 'biurowiec', 'kampus', 'rezydencja', 'wiezowiec', 'drapacz', 'galeria', 'kino', 'muzeum', 'panorama', 'finanse', 'las', 'skret', 'blizniaki', 'planetarium', 'filharmonia'] },
    ogrod: { n: _('Ogród'),              d: _('Drzewa, rabaty i ławki'), cost: 0.025, rent: 0.06 },
    ilu:   { n: _('Iluminacja'),         d: _('Budynek świeci nocą'), cost: 0.02, rent: 0.05, t: ['hotel', 'galeria', 'biurowiec', 'kampus', 'rezydencja', 'wiezowiec', 'drapacz', 'market', 'apartamentowiec', 'kamienica', 'kino', 'muzeum', 'kosciol', 'salon', 'restauracja', 'basen', 'panorama', 'finanse', 'browar', 'palmiarnia', 'planetarium', 'filharmonia', 'las', 'skret', 'blizniaki', 'pensjonat', 'oceanarium', 'familok'] },
  };

  // Rywale: szef jednej z konkurencyjnych firm, który uwziął się na gracza
  const BOSS = [
    { n: 'Zenon Twardoń',   f: 'Betonex Plus', d: _('Buduje od czterdziestu lat i nie lubi nowych na swoim terenie.') }, // i18n-skip: imię i firma rywala
    { n: 'Krystyna Rębacz', f: 'Solid-Mur',    d: _('Wygrywa przetargi, zanim inni otworzą kopertę.') }, // i18n-skip: imię i firma rywala
    { n: 'Bogdan Skała',    f: 'Tanbud',       d: _('Tanio, szybko i zawsze z uśmiechem, który nic dobrego nie wróży.') }, // i18n-skip: imię i firma rywala
  ];

  // Miasta do wyboru po wygranej. val: mnożnik wartości i czynszu (grupa z SYN albo typ), work: trudniejsze etapy,
  // want: częstsze zlecenia, land: ceny gruntów, wear: zużycie sprzętu, storm: burze, winter: długa zima
  const CITY = {
    debowiec: { n: 'Dębowiec', t: _('Na nizinach'), d: _('Spokojne miasto bez niespodzianek. Tu wszystko się zaczęło.'), plus: [_('Łagodna pogoda i równy teren')], minus: [_('Żadnych szczególnych premii')], // i18n-skip: nazwa miasta
      names: DIST.map((D) => D.n) },
    jantar: { n: 'Jantarowo', t: _('Nad morzem'), d: _('Kurort nad zimnym morzem. Turyści płacą dobrze, ale sól i sztormy nie mają litości.'), plus: [_('Hotele warte o 30% więcej'), _('Domy i apartamenty warte o 5% więcej'), _('Dużo zleceń na hotele i apartamentowce')], minus: [_('Sprzęt zużywa się o połowę szybciej'), _('Częste burze i sztormy')], // i18n-skip: nazwa miasta
      val: { hot: 1.3, res: 1.05 }, want: { hotel: 2.6, apartamentowiec: 1.8, basen: 1.6, restauracja: 1.6, oceanarium: 1.8, domek_a: 1.5 }, wear: 1.5, storm: 4,
      names: [_('Stary Port'), 'Zatorze', _('Klifowe Wzgórze'), _('Stocznia'), _('Nad Kanałem'), _('Centrum Morskie'), _('Bursztynowe Tarasy'), _('Port Kontenerowy'), _('Nadmorskie Ogrody'), _('Marina Biznesu'), _('Sosnowe Osiedle'), _('Osiedle Kolejowe'), _('Dzielnica Sztuki'), _('Klif Widokowy'), _('Nowa Marina'), _('Żagle Zachodnie'), _('Miasto Fal')] },
    gorzyca: { n: 'Górzyca', t: _('W górach'), d: _('Miasteczko pod szczytami. Każdy chce tu dom z widokiem, tylko skała i śnieg są innego zdania.'), plus: [_('Domy i wille warte o 25% więcej'), _('Hotele warte o 15% więcej')], minus: [_('Skała: wykop o 30% dłuższy, fundamenty o 10%'), _('Zima trwa od listopada do marca')], // i18n-skip: nazwa miasta
      val: { hot: 1.15, dom: 1.25, willa: 1.25, domek_a: 1.25 }, want: { willa: 2, dom: 1.4, hotel: 1.6, basen: 1.4, restauracja: 1.4, pensjonat: 2, domek_a: 1.6 }, work: { ziemne: 1.3, fund: 1.1 }, winter: true,
      names: [_('Górski Rynek'), _('Pod Lasem'), _('Słoneczny Stok'), _('Tartaki'), _('Nad Potokiem'), _('Nowy Rynek'), _('Halne Tarasy'), _('Dolny Terminal'), _('Ogrody pod Reglami'), _('Szklana Dolina'), _('Hale Południowe'), _('Osiedle Kolejowe'), _('Dolina Kultury'), _('Orla Grań'), _('Wschodni Stok'), _('Zachodni Stok'), _('Miasto Szczytów')] },
    weglowice: { n: 'Węglowice', t: _('Na Śląsku'), d: _('Dawne miasto kopalń, które stawia na przemysł i biura. Grunty tanie, bo pod ziemią wciąż coś się rusza.'), plus: [_('Grunty tańsze o 30%'), _('Hale i stacje warte o 25% więcej, biurowce o 10%')], minus: [_('Szkody górnicze: fundamenty o 25% dłuższe'), _('Tąpnięcia psują jakość budynków')], // i18n-skip: nazwa miasta
      val: { ind: 1.25, off: 1.1 }, want: { hala: 2, stacja: 1.4, biurowiec: 1.5, familok: 2, cieplownia: 1.6, warsztat: 1.4 }, work: { fund: 1.25 }, land: 0.7,
      names: [_('Stary Rynek'), 'Familoki', _('Wzgórze Barbary'), _('Huta'), _('Nad Kanałem'), _('Nowe Centrum'), _('Zielone Hałdy'), _('Suchy Port'), _('Ogrody Szybowe'), _('Dzielnica Biznesu'), _('Osiedle Górnicze'), _('Osiedle Kolejowe'), _('Kopalnia Kultury'), _('Nowe Szyby'), _('Miasto Wschodnie'), _('Miasto Zachodnie'), _('Miasto Jutra')] },
  };
  // nazwy dzielnic zależą od miasta, reszta układu jest wspólna
  const useCity = (id) => { const C = CITY[id] || CITY.debowiec; DIST.forEach((D, i) => { D.n = C.names[i]; }); root.FD.cityName = C.n; return C; };
  // stały bonus za każdą przeprowadzkę; można brać ten sam kilka razy
  const PERK = {
    mat:     { n: _('Umowy z hurtowniami'), d: _('Materiały tańsze o 8%') },
    ludzie:  { n: _('Zgrana ekipa'),        d: _('Lepsi ludzie na start i tempo wszystkich budów +8%') },
    renoma:  { n: _('Znane nazwisko'),      d: _('Renoma +15 na start, klienci płacą o 5% więcej') },
    kapital: { n: _('Gruby portfel'),       d: _('Milion złotych więcej na start') },
  };

  // ---------- kreator wieżowców ----------
  // c: o ile droższa budowa, v: o ile wyższa wartość, r: wyższy czynsz, z: do których pięter pasuje (premia za zgrany projekt)
  const WIE = {
    pod: {
      k: { n: _('Podcień z kolumnami'), d: _('Najprostsza podstawa, bez dopłat.'), c: 0, v: 0, r: 0, z: [1, 2] },
      p: { n: _('Pasaż ze sklepami'), d: _('Sklepy na parterze podnoszą czynsz.'), c: 0.03, v: 0.015, r: 0.05, z: [1, 6] },
      g: { n: _('Zielone tarasy'), d: _('Ogrody od samego wejścia.'), c: 0.025, v: 0.02, r: 0.01, z: [3, 5] },
      m: { n: _('Kamienny portal'), d: _('Ciężka, reprezentacyjna brama.'), c: 0.04, v: 0.03, r: 0, z: [4] },
    },
    ksz: {
      1: { n: _('Schodkowa'), d: _('Każda część węższa od poprzedniej, z tarasem dookoła.'), c: 0, v: 0, z: [4], sc: [1, 0.82, 0.64] },
      2: { n: _('Prosta'), d: _('Równa od dołu do góry. Najtańsza.'), c: -0.03, v: -0.02, z: [2, 3], sc: [0.86, 0.86, 0.86] },
      3: { n: _('Smukła'), d: _('Zwęża się równo z każdym piętrem.'), c: 0.03, v: 0.015, z: [1, 6], sc: [1, 0.56] },
      4: { n: _('Skręcona'), d: _('Każde piętro obrócone. Droga i efektowna.'), c: 0.1, v: 0.06, z: [1, 5], sc: [0.84, 0.84, 0.84] },
    },
    st: {
      1: { n: _('Szkło'), d: _('Gładka szklana ściana. Biura.'), c: 1, v: 0 },
      2: { n: _('Biura z żebrami'), d: _('Najtańsze piętra, trochę mniej warte.'), c: 0.93, v: -0.03 },
      3: { n: _('Mieszkania z balkonami'), d: _('Wprowadzają się nowi mieszkańcy.'), c: 1.02, v: 0.01, res: 1 },
      4: { n: _('Kamień'), d: _('Drogie i eleganckie biura.'), c: 1.1, v: 0.045 },
      5: { n: _('Ogrody'), d: _('Mieszkania z zielenią na każdym piętrze. Najdroższe.'), c: 1.14, v: 0.06, res: 1 },
      6: { n: _('Stalowa siatka'), d: _('Stan surowy idzie szybciej. Biura.'), c: 1.06, v: 0.02, k: 0.86 },
    },
    top: {
      1: { n: _('Iglica'), d: _('Dodaje najwięcej wysokości.'), c: 0.03, v: 0.015, r: 0, z: [1, 4] },
      2: { n: _('Ogród na dachu'), d: _('Drzewa i altana nad miastem.'), c: 0.02, v: 0.015, r: 0.01, z: [3, 5] },
      3: { n: _('Lądowisko'), d: _('Firmy płacą wyższy czynsz.'), c: 0.025, v: 0.01, r: 0.03, z: [1, 2] },
      4: { n: _('Szklana korona'), d: _('Ścięta ukośnie, widać ją z daleka.'), c: 0.035, v: 0.025, r: 0, z: [6] },
      5: { n: _('Basen'), d: _('Lokatorzy chętnie dopłacą.'), c: 0.025, v: 0.01, r: 0.04, z: [3] },
      6: { n: _('Kopuła z restauracją'), d: _('Restauracja też płaci czynsz.'), c: 0.04, v: 0.02, r: 0.05, z: [4] },
    },
    A: { a: ['#4a90b4', _('błękit')], b: ['#b5694a', _('miedź')], c: ['#45a07c', _('szmaragd')], d: ['#76808a', _('grafit')], e: ['#c4a050', _('złoto')], f: ['#9470a8', _('śliwka')] },
    B: { a: ['#eceae3', _('biel')], b: ['#d2bc94', _('piaskowiec')], c: ['#6a7076', _('szarość')], d: ['#b87055', _('cegła')], e: ['#454b50', _('czerń')] },
    names: ['Aurora', 'Zenit', 'Atlas', 'Orion', 'Nova', 'Vega', 'Meridian', 'Sigma', 'Omega', 'Helios', 'Titan', 'Astra', 'Polaris', 'Kronos', 'Lumen', 'Apex'],
    lvl: 9, seg: [4, 24], min: 18,
  };
  WIE.max = (l) => Math.min(60, 40 + 4 * Math.max(0, l - 9)); // najwięcej pięter na danym poziomie firmy
  WIE.name = (n) => String(n || '').replace(/[^\p{L}\p{N} .-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  WIE.key = (w) => 't_' + w.pod + w.ksz + w.seg.map(([k, n]) => k + String(n).padStart(2, '0')).join('') + w.top + w.a + w.b + '~' + WIE.name(w.name);
  WIE.parse = (key) => { const m = /^t_([kpgm])([1-4])([1-6])(\d\d)([1-6])(\d\d)([1-6])(\d\d)([1-6])([a-f])([a-e])~(.+)$/.exec(key); return m && { pod: m[1], ksz: m[2], seg: [[+m[3], +m[4]], [+m[5], +m[6]], [+m[7], +m[8]]], top: m[9], a: m[10], b: m[11], name: m[12] }; };
  // skala piętra i (od zera) w części q; bryła smukła zwęża się równo na całej wysokości
  WIE.scale = (w, i, q, N) => { const S = WIE.ksz[w.ksz].sc; return S.length === 3 ? S[q] : S[0] + (S[1] - S[0]) * i / Math.max(1, N - 1); };
  // Każdy projekt to osobny typ budynku opisany kodem. Wpis w TYPE jest ukryty przed pętlami po typach,
  // więc nie trafia do zwykłych zleceń, budów konkurencji ani odznak.
  function tower(key) {
    if (TYPE[key]) return TYPE[key].wie ? TYPE[key] : null;
    const w = typeof key === 'string' && WIE.parse(key); if (!w) return null;
    const N = w.seg.reduce((a, x) => a + x[1], 0), P = WIE.pod[w.pod], K = WIE.ksz[w.ksz], R = WIE.top[w.top];
    let A = 0, c = 0, v = 0, k = 0, res = 0, i = 0; // A: powierzchnia w tysiącach m²
    w.seg.forEach(([st, n], q) => { const S = WIE.st[st]; for (let j = 0; j < n; j++, i++) { const a = 0.4 * Math.pow(WIE.scale(w, i, q, N), 2); A += a; c += a * S.c; v += a * S.v; k += a * (S.k || 1); } if (S.res) res += n; });
    c = c / A + P.c + K.c + R.c; v = v / A + P.v + K.v + R.v; k /= A;
    const main = w.seg.slice().sort((x, y) => y[1] - x[1])[0][0], zg = [P.z.includes(w.seg[0][0]) && 'pod', K.z.includes(main) && 'ksz', R.z.includes(w.seg[2][0]) && 'top', res >= N * 0.25 && res <= N * 0.75 && 'mix'].filter(Boolean);
    v += zg.length * 0.02;
    const hi = 1 + Math.max(0, N - 30) * 0.004, r = Math.round;
    const T = {
      n: _f('Wieża „{0}”', w.name), wie: w, lvl: Math.max(WIE.lvl, 9 + Math.ceil((N - 40) / 4)), xp: r(215 * A * c), cap: Math.max(32, Math.min(60, r(20 + 2.1 * A))), floors: N + 2, crane: true,
      work: [90 + 13 * A, 130 + 23 * A, 104 * A * c * k * hi, 100 * (1 + R.c * 6), 66 * A * c * hi, 76 * A * c].map(r),
      mat: { fund: { beton: r(290 * A), stal: r(34 * A) }, konstr: { beton: r(610 * A * hi), stal: r(121 * A * c * hi), cegla: r(34 * A) }, dach: { dach: 120, stal: r(110 * (1 + R.c * 6)) }, inst: { inst: r(146 * A * c) }, wyk: { wyk: r(126 * A * c * c) } },
      cat: res * 2 >= N ? 'res' : 'off', like: res * 2 >= N ? 'rezydencja' : 'drapacz', pop: r(res * 20 + (N - res) * 16),
      vf: 1 + Math.min(0.14, v * 0.7), rf: 1 + P.r + R.r, area: r(A * 100) * 10, zg, res, N, oc: Math.max(10, Math.min(100, r(38 + v * 190 + (N - 18) * 0.42))), sig: key.slice(2, 14),
    };
    T.eff = _f('Ocena projektu {0} na 100, pięter: {1}', T.oc, N);
    Object.defineProperty(TYPE, key, { value: T, enumerable: false, configurable: true }); Object.defineProperty(POP, key, { value: T.pop, enumerable: false, configurable: true });
    return T;
  }

  root.FD = { WIE, tower, TRAIT, FXP, IMP, BOSS, CITY, PERK, useCity, MAT, TRADE, STAGE, ORDER, TYPE, MACH, UPG, LEVELS, LVNAME, lvGain, WEATHER, DIFF, FIRST_M, FIRST_F, LAST, CLIENT_P, CLIENT_B, CLIENT_G, RIVALS, DIST, LAYOUT, POP, MEGA, RING, OWN0, PLAN, DAR, ASK };
})(typeof window !== 'undefined' ? window : globalThis);

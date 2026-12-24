// Języki gry: polski (źródłowy), angielski i niemiecki.
// Tekst źródłowy po polsku jest kluczem słownika, więc kod czyta się jak dawniej:
//   _('Termin')                         -> 'Deadline' / 'Frist'
//   _f('Umowa podpisana: {0}.', nazwa)  -> podstawia argumenty w miejsce {0}, {1}...
// Słowniki dopisują pliki js/i18n/*.js przez Lang.add({ 'polski': ['english', 'deutsch'] }).
(function (root) {
  'use strict';
  const LANGS = { pl: 'Polski', en: 'English', de: 'Deutsch' };
  const LOC = { pl: 'pl-PL', en: 'en-GB', de: 'de-DE' };
  const KEY = 'fundament-jezyk';
  const browser = typeof window !== 'undefined' && typeof document !== 'undefined';
  function detect() {
    if (!browser) { const e = typeof process !== 'undefined' && process.env && process.env.FUNDAMENT_LANG; return LANGS[e] ? e : 'pl'; } // testy w Node: po polsku, chyba że FUNDAMENT_LANG=en/de
    try { const v = localStorage.getItem(KEY); if (LANGS[v]) return v; } catch (e) { /* brak pamięci */ }
    const l = (window.GameLocale || (navigator.languages && navigator.languages[0]) || navigator.language || 'pl').toLowerCase();
    return l.startsWith('pl') ? 'pl' : l.startsWith('de') ? 'de' : 'en';
  }
  const code = detect(), idx = code === 'en' ? 0 : code === 'de' ? 1 : -1;
  const D = {}; // 'polski' -> ['english', 'deutsch']
  const miss = new Set();

  function add(dict) { for (const k in dict) D[k] = dict[k]; }
  function _(s) {
    if (idx < 0 || s == null || s === '') return s;
    const t = D[s];
    if (t && t[idx]) return t[idx];
    miss.add(s); return s;
  }
  function fill(t, a) { return t.replace(/\{(\d+)\}/g, (m, i) => (a[i] === undefined ? m : a[i])); }
  function _f(s) { const a = Array.prototype.slice.call(arguments, 1); return fill(_(s), a); }

  // liczebniki: pl ma trzy formy (1 dzień, 2 dni, 5 dni), en i de dwie
  function plIdx(n) { n = Math.abs(Math.floor(n)); if (n === 1) return 0; const a = n % 10, b = n % 100; return a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2; }
  // Lang.pl(n, ['dzień','dni','dni'], ['day','days'], ['Tag','Tage']) -> samo słowo
  function plural(n, p, e, d) { if (code === 'en') return Math.abs(n) === 1 ? e[0] : e[1]; if (code === 'de') return Math.abs(n) === 1 ? d[0] : d[1]; return p[plIdx(n)]; }
  const days = (n) => n + ' ' + plural(n, ['dzień', 'dni', 'dni'], ['day', 'days'], ['Tag', 'Tage']);

  // nazwy w środku zdania: po niemiecku rzeczowniki zostają wielką literą
  const lc = (s) => (code === 'de' ? s : String(s).replace(/„[^”]*”|“[^”]*”|[^„“]+/g, (m) => (/^[„“]/.test(m) ? m : m.toLowerCase()))); // nazwa własna w cudzysłowie zostaje
  // gotowy formater na każdą dokładność: tworzenie go od nowa przy każdej liczbie kosztowało więcej niż reszta panelu
  const NF = {}, num = (v, d) => (NF[d || 0] || (NF[d || 0] = new Intl.NumberFormat(LOC[code], { maximumFractionDigits: d || 0 }))).format(Number(v));
  // skróty dużych kwot
  const U = code === 'en' ? { mln: 'M', mld: 'bn' } : code === 'de' ? { mln: 'Mio.', mld: 'Mrd.' } : { mln: 'mln', mld: 'mld' };
  // waluta: zł po polsku, dolar po angielsku (przed kwotą), euro po niemiecku; kwoty w grze te same
  const cur = (t) => { t = String(t); if (code === 'en') return /^[-\u2212]/.test(t) ? t[0] + '$' + t.slice(1) : '$' + t; return t + '\u00a0' + (code === 'de' ? '€' : 'zł'); }; // i18n-skip waluta

  // tłumaczenie statycznego HTML (ekran startowy, przyciski): tekst węzłów i atrybuty opisowe
  const ATTR = ['aria-label', 'title', 'placeholder', 'alt', 'content'];
  function dom(el) {
    if (idx < 0 || !el) return;
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const list = []; let n; while ((n = w.nextNode())) list.push(n);
    list.forEach((t) => { const s = t.data.trim(); if (!s || !/[A-Za-zÀ-žąćęłńóśźż]/.test(s)) return; const r = _(s); if (r !== s) t.data = t.data.replace(s, r); });
    el.querySelectorAll('*').forEach((e) => ATTR.forEach((a) => { if (e.hasAttribute(a)) { const s = e.getAttribute(a); if (a === 'content' && e.tagName !== 'META') return; const r = _(s); if (r !== s) e.setAttribute(a, r); } }));
  }
  function set(c) { if (!LANGS[c]) return; try { localStorage.setItem(KEY, c); } catch (e) { /* brak pamięci */ } }

  // Teksty zapisane wcześniej w stanie gry (dziennik, kronika) są gotowymi zdaniami w języku z chwili zdarzenia,
  // także sprzed tłumaczenia. re() rozpoznaje zdanie po wzorcu klucza w dowolnym z trzech języków,
  // wyciąga wstawione wartości i składa je na nowo w bieżącym języku. Kwoty zostają w dawnym zapisie.
  let RX = null, rev = null; const memo = new Map();
  const escRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function build() {
    RX = []; rev = new Map();
    for (const k in D) {
      [k, D[k][0], D[k][1]].forEach((f) => {
        if (!f) return;
        if (!rev.has(f)) rev.set(f, k);
        const l = f.toLowerCase(); if (!rev.has(l)) rev.set(l, k);
        if (!/\{\d+\}/.test(f)) return;
        const lit = f.replace(/\{\d+\}/g, ''); if (lit.replace(/[\s.,:;!?()„”"'–-]/g, '').length < 5) return;
        const order = [], src = '^' + f.split(/(\{\d+\})/).map((p) => { const m = /^\{(\d+)\}$/.exec(p); if (m) { order.push(+m[1]); return '([\\s\\S]+?)'; } return escRe(p); }).join('') + '$';
        RX.push({ re: new RegExp(src), k, order, len: lit.length });
      });
    }
    RX.sort((a, b) => b.len - a.len);
  }
  function arg(v) {
    const k = rev.get(v); if (k === undefined) return v;
    const t = _(k), exact = v === k || (D[k] && (v === D[k][0] || v === D[k][1]));
    return exact ? t : lc(t);
  }
  function re(msg) {
    if (!msg || typeof msg !== 'string') return msg;
    if (memo.has(msg)) return memo.get(msg);
    if (!RX) build();
    let out = msg;
    const k = rev.get(msg);
    if (k !== undefined) out = _(k);
    else for (const r of RX) { const m = r.re.exec(msg); if (!m) continue; const a = []; r.order.forEach((n, i) => { a[n] = arg(m[i + 1]); }); out = fill(_(r.k), a); break; }
    memo.set(msg, out); return out;
  }

  root.Lang = { code, loc: LOC[code], LANGS, add, D, miss, plural, days, lc, num, U, cur, dom, set, fill, re };
  root._ = _; root._f = _f;
  if (browser) document.documentElement.lang = code;
})(typeof window !== 'undefined' ? window : globalThis);

// Kreator wieżowców: gracz wybiera części, a obok od razu widać gotową wieżę. Podgląd ma własny mały renderer,
// tworzony przy otwarciu i zwalniany przy zamknięciu; w tym czasie gra stoi, a miasto się nie rysuje.
(function () {
  'use strict';
  const T = THREE, M = window.Models, W = window.FD.WIE, { TYPE } = window.FD;
  const el = document.createElement('dialog'); el.id = 'kre'; document.body.appendChild(el);
  const K = { open: false }, q = (x) => el.querySelector(x), SEG = [_('Część dolna'), _('Część środkowa'), _('Część górna')];
  let s, w, ctx, R = null, sc, cam, tow = null, H = 100, yaw = 0.6, dirty = 0, drag = null, spin = true, dn = 0;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pn = (n) => n + ' ' + Lang.plural(n, ['piętro', 'piętra', 'pięter'], ['floor', 'floors'], ['Etage', 'Etagen']); // i18n-skip (formy liczby mnogiej podane wprost)

  // ---------- podgląd ----------
  function start3d() {
    const c = q('canvas'); R = new T.WebGLRenderer({ canvas: c, antialias: true, powerPreference: 'low-power' }); R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.05; R.shadowMap.enabled = false;
    sc = new T.Scene(); sc.background = new T.Color('#c9dbe6'); sc.fog = new T.Fog('#c9dbe6', 500, 1100);
    const sun = new T.DirectionalLight('#fff1da', 3); sun.position.set(60, 80, 90); const sky = new T.HemisphereLight('#dcebf6', '#8a7a5c', 1.9); sc.add(sun, sky);
    const g = new T.Mesh(new T.CircleGeometry(700, 48), new T.MeshLambertMaterial({ color: '#8fa866' })); g.rotation.x = -Math.PI / 2; g.position.y = -0.05;
    const p = new T.Mesh(new T.CircleGeometry(34, 48), new T.MeshLambertMaterial({ color: '#a9a69c' })); p.rotation.x = -Math.PI / 2; sc.add(g, p);
    cam = new T.PerspectiveCamera(30, 1, 1, 1500); size();
  }
  function size() { if (!R) return; const c = q('canvas'), a = c.clientWidth, b = c.clientHeight; if (!a || !b) return; R.setSize(a, b, false); cam.aspect = a / b; cam.updateProjectionMatrix(); }
  function drop() { if (!tow) return; sc.remove(tow); tow.traverse((m) => { if (!m.isMesh) return; m.geometry.dispose(); if (m.material.map) { m.material.map.dispose(); m.material.dispose(); } }); tow = null; }
  function model() { const k = key(); drop(); tow = M.finished(k, 1); H = tow.userData.H; sc.add(tow); M.unused('b_' + k); }
  function stop3d() { if (!R) return; drop(); sc.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); R.dispose(); R.forceContextLoss(); R = sc = cam = null; }
  // rysowanie z pętli gry
  K.draw = (dt) => {
    if (!R) return; if (dirty > 0) { dirty -= dt; if (dirty <= 0) model(); }
    if (spin && !drag && !calm) yaw += dt * 0.22;
    const f = Math.tan(cam.fov * Math.PI / 360), d = Math.max(H * 0.56 / f, 24 / (f * cam.aspect)) + 16, y = H * 0.5; cam.position.set(Math.sin(yaw) * d, y + d * 0.16, Math.cos(yaw) * d); cam.lookAt(0, y - H * 0.015, 0);
    // świecące okna podążają za porą dnia w grze, a w kreatorze zawsze jest dzień
    const N = M.U.night, n = N.value; N.value = 0; R.render(sc, cam); N.value = n;
  };

  // ---------- projekt ----------
  // w podglądzie liczy się kod bez prawdziwej nazwy, żeby pisanie nazwy nie przebudowywało modelu
  const key = () => W.key(Object.assign({}, w, { name: W.name(w.name) || 'X' }));
  const total = () => w.seg.reduce((a, x) => a + x[1], 0);
  const fresh = () => ({ pod: 'k', ksz: '1', seg: [[1, 14], [1, 12], [1, 12]], top: '1', a: 'a', b: 'a', name: free() });
  const free = () => { const u = new Set((s.proj || []).map((k) => (W.parse(k) || {}).name)); return W.names.find((n) => !u.has(n)) || W.names[0]; };
  function dice() {
    const r = (a) => a[Math.floor(Math.random() * a.length)], n = () => 1 + Math.floor(Math.random() * 6), mx = W.max(s.level), a = n(), b = Math.random() < 0.5 ? a : n(), c = Math.random() < 0.5 ? b : n(), t = Math.min(mx, 24 + Math.floor(Math.random() * (mx - 23))), x = Math.max(6, Math.round(t * 0.4)), y = Math.max(5, Math.round(t * 0.3));
    w = { pod: r(Object.keys(W.pod)), ksz: r(Object.keys(W.ksz)), seg: [[a, Math.min(24, x)], [b, Math.min(24, y)], [c, Math.max(4, Math.min(24, t - x - y))]], top: r(Object.keys(W.top)), a: r(Object.keys(W.A)), b: r(Object.keys(W.B)), name: w.name }; changed();
  }

  // ---------- panel ----------
  const chips = (f, D, sel) => `<div class="chp" role="group" aria-label="${sel}">${Object.keys(D).map((k) => `<button type="button" data-kr="${f}" data-v="${k}">${D[k].n}</button>`).join('')}</div>`;
  const cols = (f, D, t) => `<div class="row"><span class="gr">${t}</span><div class="sw" role="group" aria-label="${t}">${Object.keys(D).map((k) => `<button type="button" data-kr="${f}" data-v="${k}" style="background:${D[k][0]}" aria-label="${D[k][1]}" title="${D[k][1]}"></button>`).join('')}</div></div>`;
  function build() {
    const o = ctx.offer;
    el.innerHTML = `<div class="kh"><h2>${_('Kreator wieżowców')}</h2><button type="button" class="b" data-kr="x">${_('Zamknij')}</button></div>
    <div class="kv"><canvas aria-label="${_('Podgląd wieży. Przeciągnij, aby obrócić.')}"></canvas><p class="ktx" aria-live="polite"></p></div>
    <div class="kp">
      ${o ? `<section><h3>${_('Warunki klienta')}</h3><p class="mut">${UI.esc(Lang.re(o.client))}</p><ul class="need" id="k-need"></ul></section>` : ''}
      <section><label for="k-name"><h3>${_('Nazwa')}</h3></label><div class="row"><input id="k-name" class="gr" maxlength="16" autocomplete="off" spellcheck="false" value="${UI.esc(w.name)}"><button type="button" class="b" data-kr="dice">${_('Losuj wygląd')}</button></div></section>
      <section><h3>${_('Bryła')}</h3>${chips('ksz', W.ksz, _('Bryła'))}<p class="mut" id="k-ksz"></p></section>
      <section><h3>${_('Dach')}</h3>${chips('top', W.top, _('Dach'))}<p class="mut" id="k-top"></p></section>
      ${[2, 1, 0].map((i) => `<section><div class="row"><h3 class="gr">${SEG[i]}</h3><button type="button" class="b st" data-kr="m" data-v="${i}" aria-label="${_('Mniej pięter')}">−</button><output id="k-n${i}"></output><button type="button" class="b st" data-kr="p" data-v="${i}" aria-label="${_('Więcej pięter')}">+</button></div>${chips('s' + i, W.st, SEG[i])}<p class="mut" id="k-s${i}"></p></section>`).join('')}
      <section><h3>${_('Podstawa')}</h3>${chips('pod', W.pod, _('Podstawa'))}<p class="mut" id="k-pod"></p></section>
      <section><h3>${_('Kolory')}</h3>${cols('a', W.A, _('Szkło'))}${cols('b', W.B, _('Elewacja'))}</section>
    </div>
    <div class="kf"><dl id="k-sum"></dl><p class="bad" id="k-err" role="status"></p><button type="button" class="b go" data-kr="ok">${o ? _('Użyj tego projektu') : ctx.plot === undefined ? _('Zapisz projekt') : _('Wybierz ten projekt')}</button></div>`;
  }
  // zgodność części z sąsiednimi piętrami: premia do wartości
  const fits = { pod: (k) => W.pod[k].z.includes(w.seg[0][0]), top: (k) => W.top[k].z.includes(w.seg[2][0]), ksz: (k) => W.ksz[k].z.includes(w.seg.slice().sort((x, y) => y[1] - x[1])[0][0]) };
  const ZG = { pod: _('podstawa'), ksz: _('bryła'), top: _('dach'), mix: _('różne funkcje') };
  function sync() {
    const k = key(), X = Sim.reg(k), e = Sim.estimate(k), mx = W.max(s.level), o = ctx.offer, sel = { pod: w.pod, ksz: w.ksz, top: w.top, a: w.a, b: w.b, s0: w.seg[0][0], s1: w.seg[1][0], s2: w.seg[2][0] };
    el.querySelectorAll('[data-kr]').forEach((b) => { const f = b.dataset.kr; if (sel[f] === undefined) return; b.setAttribute('aria-pressed', String(sel[f]) === b.dataset.v); if (fits[f]) b.classList.toggle('pas', fits[f](b.dataset.v)); });
    ['ksz', 'top', 'pod'].forEach((f) => { q('#k-' + f).textContent = W[f][w[f]].d + (fits[f](w[f]) ? ' ' + _('Pasuje do pięter.') : ''); });
    w.seg.forEach(([st, n], i) => { q('#k-n' + i).textContent = pn(n); q('#k-s' + i).textContent = W.st[st].d; q(`[data-kr=m][data-v="${i}"]`).disabled = n <= W.seg[0]; q(`[data-kr=p][data-v="${i}"]`).disabled = n >= W.seg[1] || total() >= mx; });
    q('.ktx').textContent = _f('{0} z {1}, {2} m², {3} m wysokości', X.N, pn(mx), Lang.num(X.area), Math.round(M.height('b_' + k)));
    const L = [[_('Koszt budowy'), UI.big(e.total)], [_('Czas budowy'), '~' + Lang.days(Math.round(e.days))]];
    if (o) { const ok = Sim.briefOk(o, k), pr = ok ? Sim.briefPrice(o, k) : o.price, bo = Sim.briefBon(o, k); L.push([_('Klient zapłaci'), UI.big(pr) + (ok && bo > 0.001 ? ` (+${Lang.num(bo * 100, 1)}%)` : '')], [_('Twój zysk'), UI.big(pr - e.total), pr > e.total ? 'ok' : 'bad']); q('#k-need').innerHTML = Sim.briefList(o, k).map((x) => `<li class="${x.ok ? 'on' : ''}"><span>${x.t}</span><b>${x.ok ? '✓' : '✗'}</b></li>`).join(''); }
    else if (ctx.plot !== undefined) { const p = Object.assign({}, s.plots[ctx.plot], { type: k, q: 78, imp: null }); L.push([_('Wartość po oddaniu'), UI.big(Sim.ownValue(s, p))], [_('Czynsz dziennie'), UI.big(Sim.ownRent(s, p))]); } else L.push([_('Wartość rynkowa'), UI.big(Sim.basePrice(k))]);
    L.push([_('Ocena projektu'), X.oc + '/100'], [_('Zgrany projekt'), X.zg.length ? X.zg.map((z) => ZG[z]).join(', ') : _('nic do siebie nie pasuje'), X.zg.length ? 'ok' : '']);
    q('#k-sum').innerHTML = L.map(([a, b, c]) => `<div><dt>${a}</dt><dd class="${c || ''}">${b}</dd></div>`).join('');
    const no = Sim.designErr(s, w) || (o && !Sim.briefOk(o, k) ? _('Projekt nie spełnia jeszcze wszystkich warunków klienta.') : ''); q('#k-err').textContent = no; q('[data-kr=ok]').disabled = !!no;
  }
  // szybkie kolejne kliknięcia przebudowują model tylko raz
  function changed() { sync(); dirty = 0.09; }
  function click(b) {
    const f = b.dataset.kr, v = b.dataset.v; Sfx.click();
    if (f === 'x') return close(); if (f === 'dice') return dice(); if (f === 'ok') return done();
    if (f === 'm' || f === 'p') { const g = w.seg[+v]; g[1] = Math.max(W.seg[0], Math.min(W.seg[1], g[1] + (f === 'p' ? 1 : -1))); } else if (f[0] === 's' && f.length === 2) w.seg[+f[1]][0] = +v; else w[f] = v;
    changed();
  }
  function done() {
    const r = Sim.saveDesign(s, w); if (r.err) { q('#k-err').textContent = r.err; return; }
    const c = ctx; let m = true;
    if (c.offer) m = Sim.useDesign(s, c.offer.id, r.key); else if (c.plot !== undefined) { UI.ownAt = c.plot; UI.ownType = r.key; }
    if (m !== true) { q('#k-err').textContent = m; return; }
    close(); Sfx.ok(); UI.toast(c.offer ? _f('Projekt przyjęty. Cena: {0}.', UI.zl(c.offer.price)) : _f('Projekt zapisany: {0}.', TYPE[r.key].n), 'ok'); UI.refresh();
  }
  function close() { if (!K.open) return; K.open = false; clearInterval(dn); stop3d(); el.close(); el.innerHTML = ''; }
  // c: { offer } zamówienie klienta, { plot } własna budowa na działce, { key } poprawianie zapisanego projektu
  K.show = (st, c) => {
    s = st; ctx = c || {}; const last = ctx.offer ? ctx.offer.type : ctx.key || (s.proj || [])[0]; w = (last && W.parse(last)) || fresh();
    const mx = W.max(s.level); for (let i = 2; total() > mx; i = (i + 2) % 3) if (w.seg[i][1] > W.seg[0]) w.seg[i][1]--; // projekt z innego miasta może być za wysoki
    if (!ctx.offer && !ctx.key && last) w.name = free();
    build(); K.open = true; el.showModal(); spin = true; yaw = 0.6; start3d(); sync(); model(); q('.kp').scrollTop = 0;
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-kr]'); if (b && !b.disabled) click(b); });
  // przytrzymanie plusa albo minusa zmienia piętra dalej
  el.addEventListener('pointerdown', (e) => { const b = e.target.closest('.st'); if (b) { clearInterval(dn); let n = 0; dn = setInterval(() => { if (++n > 3 && !b.disabled) click(b); }, 110); } if (e.target.tagName === 'CANVAS') { drag = e.clientX; spin = false; e.target.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointermove', (e) => { if (drag !== null) { yaw -= (e.clientX - drag) * 0.01; drag = e.clientX; } });
  ['pointerup', 'pointercancel'].forEach((n) => el.addEventListener(n, () => { clearInterval(dn); drag = null; }));
  el.addEventListener('input', (e) => { if (e.target.id === 'k-name') { w.name = e.target.value; sync(); } });
  el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  addEventListener('resize', size);
  window.Kreator = K;
})();

// Dary dla miasta (fontanna, tramwaj, zalew, koło widokowe, łuk) i zabudowa kwartałów własnej dzielnicy.
// Tylko obraz: o tym, co stoi i co daje, decyduje sim.js.
(function () {
  'use strict';
  const T = THREE, M = window.Models, { G, U } = M, { DIST, DAR } = window.FD;
  // miejsce na mapie i odległość kamery przy pokazywaniu
  const AT = { fontanna: { x: -105, z: 70, d: 78 }, tramwaj: { x: 105, z: 175, d: 90 }, zalew: { x: 85, z: 440, d: 200 }, kolo: { x: -30, z: 430, d: 135 }, luk: { x: 0, z: 0, d: 80 } };
  // tu nie stają drzewa ani pola: [x, z, promień w x, promień w z]
  const SPOT = [[85, 440, 82, 62], [-30, 430, 32, 32]];
  const CL = ['#d4213d', '#f7c600', '#2c6fb0', '#1f8f6a'];
  let scene = null, made = {}, tram = null;
  const add = (o, n, x, y, z, ry, opt) => { const m = M.asset(n, Object.assign({ lit: 0.6 }, opt)); m.position.set(x, y, z); m.rotation.y = ry || 0; o.add(m); return m; };

  // ---------- plac budowy daru ----------
  function works(o, k, name, act) {
    const p = { fontanna: [25, 22, 20], tramwaj: [-14, 9.5, 0], zalew: [-38, -20, 26], kolo: [20, 14, 34], luk: [10.5, 9, 0] }[k], g = new G();
    const t = M.sign(_('DAR DLA MIASTA') + '\n' + DAR[k].n.toUpperCase() + '\n' + name.toUpperCase(), 7, 3.2, '#f7c600', '#17181a'); t.position.set(p[0], 3.4, p[1]); o.add(t);
    [-3, 3].forEach((d) => g.box(p[0] + d, 0, p[1] - 0.12, 0.16, 5, 0.16, '#3d4145')); o.add(g.mesh());
    if (p[2]) { const c = M.crane(p[2]); c.position.set(p[0] - 9, 0, p[1] - 12); c.userData.tgt = 4; o.add(c); act.push((dt) => c.userData.anim(c.userData, dt, true)); }
    if (k === 'luk') [-1, 1].forEach((s) => { const r = M.scaffold(1.2, 3, 9); r.position.set(s * 7.2, 0, 0); o.add(r); });
    else { const e = M.excavator(); e.position.set(p[0] - 2, 0, p[1] - 5); act.push((dt) => e.userData.anim(e.userData, dt, true)); o.add(e); }
  }

  // ---------- gotowe budowle ----------
  const MAKE = {
    fontanna(o, act) { const f = add(o, 'fontanna_staw', 0, 0.05, 0, 0, { lit: 0 }), w = f.userData.parts.woda; if (w) act.push(() => { const t = U.time.value; w.scale.y = 0.93 + Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.03; w.rotation.y = Math.sin(t * 0.7) * 0.05; }); },
    zalew(o, act) {
      add(o, 'zalew', 0, 0, 0, 0, { lit: 0, skip: ['pas'] }); // woda jest ze szkła, a szkło z lit świeci nocą jak okno
      add(o, 'most', -15, 0, 0);
      for (let i = 0; i < 5; i++) { const k = add(o, 'kajak', 0, 0, 0, 0, { tint: [CL[i % 4]] }), a = 7 + i * 2.2, b = 6 + i * 2, cx = 16 + (i % 2) * 6, v = 0.09 + i * 0.012; act.push(() => { const t = U.time.value * v + i * 1.7; k.position.set(cx + Math.cos(t) * a, 0.02 + Math.sin(t * 9) * 0.03, Math.sin(t) * b - 7); k.rotation.y = Math.atan2(-Math.cos(t) * b, -Math.sin(t) * a); }); }
    },
    kolo(o, act) {
      const f = add(o, 'kolo', 0, 0, 0), K = f.userData.parts.kolo, n = 16, r = 21, L = [], m4 = new T.Matrix4();
      window.ASSETS.gondola.parts.forEach((pt) => [['s', M.solidI], ['g', M.glassI], ['l', M.lightI]].forEach(([k, mt]) => CL.forEach((c, j) => {
        const ge = M.partGeo('gondola', pt.n, k, [c]); if (!ge) return; const q = new T.InstancedMesh(ge, mt, n / 4); q.frustumCulled = false; q.castShadow = k === 's'; o.add(q); L.push([q, j, pt.o]);
      })));
      const cy = K.position.y || 26;
      // nocne obręcze światła, które zmieniają kolor
      const R = [21.9, 14.5, 7].map((q) => { const m = new T.Mesh(new T.TorusGeometry(q, 0.17, 6, 96), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); m.position.y = cy; o.add(m); return m; });
      const S = Array.from({ length: 8 }, (_v, i) => { const m = new T.Mesh(new T.BoxGeometry(43.6, 0.16, 0.16), R[0].material); m.rotation.z = i * Math.PI / 8; K.add(m); return m; });
      act.push(() => { const n = window.Life.E.night, t = U.time.value; R.concat(S).forEach((m) => { m.visible = n > 0.05; }); if (n > 0.05) R.forEach((m, i) => { m.material.opacity = n * (0.75 + 0.25 * Math.sin(t * 2 + i)); m.material.color.setHSL((t * 0.04 + i * 0.22) % 1, 0.9, 0.55); }); });
      act.push(() => { const a = U.time.value * 0.07; K.rotation.z = a; L.forEach(([q, j, off]) => { for (let i = 0; i < n / 4; i++) { const b = a + (i * 4 + j) / n * Math.PI * 2; q.setMatrixAt(i, m4.makeTranslation(Math.cos(b) * r + off[0], cy + Math.sin(b) * r + off[1], off[2])); } q.instanceMatrix.needsUpdate = true; }); });
    },
    luk(o, act, name) { add(o, 'luk', 0, 0, 0); const NAPIS = [12.63, 1.94]; [0, Math.PI].forEach((r) => { const t = M.sign(name.toUpperCase(), 9.6, 1.9, '#e6e0d1', '#4a3a20'); t.position.set(0, NAPIS[0], r ? -NAPIS[1] : NAPIS[1]); t.rotation.y = r; o.add(t); }); },
    tramwaj(o, act) {
      const HX = 210, HZ = 175, r = 9, g = new G(), S = '#8f9498';
      const LX = 2 * (HX - r), LZ = 2 * (HZ - r), Q = Math.PI / 2 * r, SEG = [LX, Q, LZ, Q, LX, Q, LZ, Q], P = SEG.reduce((a, v) => a + v, 0), CR = [[HX - r, -HZ + r], [HX - r, HZ - r], [-HX + r, HZ - r], [-HX + r, -HZ + r]];
      // punkt toru po u metrach: [x, z, obrót]
      const at = (u) => {
        u = (u % P + P) % P; let i = 0; while (u > SEG[i]) { u -= SEG[i]; i++; } const k = i >> 1;
        if (i % 2) { const f = -Math.PI / 2 + k * Math.PI / 2 + u / r, c = CR[k]; return [c[0] + Math.cos(f) * r, c[1] + Math.sin(f) * r, -k * Math.PI / 2 - u / r]; }
        return [[-HX + r + u, -HZ, 0], [HX, -HZ + r + u, -Math.PI / 2], [HX - r - u, HZ, -Math.PI], [-HX, HZ - r - u, -Math.PI * 1.5]][k];
      };
      // szyny
      const rail = (u0, u1) => { const a = at(u0 + 0.001), b = at(u1 - 0.001), off = (p, d) => [p[0] + Math.sin(p[2]) * d, p[1] + Math.cos(p[2]) * d]; [-0.72, 0.72].forEach((d) => { const [x0, z0] = off(a, d - 0.07), [x1, z1] = off(b, d - 0.07), [x2, z2] = off(b, d + 0.07), [x3, z3] = off(a, d + 0.07); g.quad([x3, 0.035, z3], [x2, 0.035, z2], [x1, 0.035, z1], [x0, 0.035, z0], S, 9); }); };
      let u = 0; SEG.forEach((L, i) => { const n = i % 2 ? 6 : 1; for (let k = 0; k < n; k++) rail(u + L * k / n, u + L * (k + 1) / n); u += L; }); o.add(g.mesh(M.solid, false));
      // przystanki po wewnętrznej stronie obwodnicy
      const ST = [[-105, 0], [105, 0], [-70, 1], [70, 1], [105, 2], [-105, 2], [70, 3], [-70, 3]], pos = [];
      ST.forEach(([v, k]) => { const base = [0, LX + Q, LX + Q + LZ + Q, 2 * LX + LZ + 3 * Q][k]; pos.push(base + (k === 0 ? v + HX - r : k === 1 ? v + HZ - r : k === 2 ? HX - r - v : HZ - r - v)); const [x, z, ry] = [[v, -HZ + 6.6, Math.PI], [HX - 6.6, v, Math.PI / 2], [v, HZ - 6.6, 0], [-HX + 6.6, v, -Math.PI / 2]][k]; add(o, 'przystanek', x, 0.14, z, ry); });
      const l1 = 9.5; // rozstaw środków dwóch wagonów złączonych tyłem
      tram = [0, 0.5].map((f) => ({ u: P * f, v: 0, w: 0, c: [0, 1].map((i) => add(o, 'tramwaj', 0, 0.03, 0, 0, { tint: [CL[0], '#f2f0ea'] })) }));
      act.push((dt) => {
        dt = Math.min(dt, 0.1);
        tram.forEach((t) => {
          let tv = 11, d = 1e9; for (const p of pos) { const q = ((p - t.u) % P + P) % P; if (q < d) d = q; }
          if (t.w > 0) { t.w -= dt; tv = 0; if (t.w <= 0) t.u += 0.6; } else { tv = Math.min(tv, Math.sqrt(2.2 * Math.max(0, d)) + 0.3); if (d < 0.5) { t.w = 5; t.v = tv = 0; } }
          if (tv > 0) { const h = at(t.u + l1 + 5); if (Dary.cars && Dary.cars.some((c) => Math.abs(c.o.position.x - h[0]) < 3 && Math.abs(c.o.position.z - h[1]) < 3 && c.h !== (Math.abs(Math.sin(h[2])) < 0.5))) tv = 0; }
          t.v += Math.max(-4 * dt, Math.min(1.4 * dt, tv - t.v)); t.u = (t.u + t.v * dt) % P;
          t.p = t.c.map((m, i) => { const w = at(t.u + (i ? -0.5 : 0.5) * l1); m.position.x = w[0]; m.position.z = w[1]; m.rotation.y = w[2] + (i ? Math.PI : 0); return w; });
        });
      });
    },
  };

  function own(o, O) {
    DIST.own.blocks.forEach(([c, r], i) => { const n = { park: 'park_d', rynek: 'rynek_d', sport: 'sport_d' }[O.plan[i]]; if (n) add(o, n, (c - 1.5) * 70, 0, (r - 1) * 70, 0, { lit: 0 }); });
    [1, -1].forEach((s) => { add(o, 'brama_d', -420, 0, s * 93, s > 0 ? 0 : Math.PI); [0, Math.PI].forEach((q) => { const t = M.sign(O.n.toUpperCase(), 9.4, 1.2, '#2f4a3a', '#f7e7b0'); t.position.set(-420, 7.65, s * 93 + (q ? -0.58 : 0.58)); t.rotation.y = q; o.add(t); }); });
  }

  const drop = (k) => { scene.remove(made[k].o); made[k].o.traverse((m) => { if (m.isInstancedMesh) m.dispose(); else if (m.geometry) m.geometry.dispose(); }); delete made[k]; if (k === 'tramwaj') tram = null; };
  function build(k, sig, s, f) { if (made[k] && made[k].sig === sig) return; if (made[k]) drop(k); const o = new T.Group(), act = []; if (AT[k]) o.position.set(k === 'tramwaj' && f.ready ? 0 : AT[k].x, 0, k === 'tramwaj' && f.ready ? 0 : AT[k].z); f(o, act); scene.add(o); made[k] = { sig, o, act }; }
  const Dary = {
    AT, SPOT, cars: null,
    init(x) { scene = x.scene; this.cars = x.cars; },
    on: () => !!tram,
    // czy w tym miejscu jedzie teraz tramwaj (auta przepuszczają go na skrzyżowaniach)
    tramAt(x, z, r) { return !!tram && tram.some((t) => t.p && t.p.some((p) => Math.abs(p[0] - x) < r && Math.abs(p[1] - z) < r)); },
    tick(s, dt) {
      const D = s.dary || {};
      for (const k in AT) {
        if (D[k] === undefined) { if (made[k]) drop(k); continue; }
        const ok = s.day >= D[k], f = (o, act) => (ok && (k !== 'tramwaj' || M.has('tramwaj')) ? MAKE[k](o, act, s.name) : works(o, k, s.name, act)); f.ready = ok;
        build(k, (ok ? 'g' : 'b') + s.name, s, f);
      }
      if (s.own) build('own', JSON.stringify(s.own), s, (o) => own(o, s.own)); else if (made.own) drop('own');
      for (const k in made) made[k].act.forEach((a) => a(dt));
    },
    reset() { Object.keys(made).forEach(drop); },
  };
  window.Dary = Dary;
})();

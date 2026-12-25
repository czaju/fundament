// Scena 3D: miasto, place budowy, ruch, pogoda, światło i kamera.
(function () {
  'use strict';
  const T = THREE, M = window.Models, { G, rng, shade, solid, glass, U } = M;
  const { STAGE, TYPE, TRADE, MAT, DIST, LAYOUT } = window.FD;
  const P = 70, lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp, smooth = T.MathUtils.smoothstep;
  const bc = (c, r) => [(c - 1.5) * P, (r - 1) * P];
  // wszystkie działki miasta, także w dzielnicach, które dopiero powstaną
  // r: rozmiar tylko u wielkich inwestycji; u zwykłych działek LAYOUT.r to numer rzędu kwartałów
  const PLOT = LAYOUT.map((L) => ({ x: L.x, z: L.z, ry: L.ry, road: L.road, d: L.d, r: L.mega ? L.r : 0, mega: L.mega || '' }));
  // ulice: siatka co 70 m plus obwodnica na zewnątrz
  const HZ = [-175, -105, -35, 35, 105, 175], VX = [-210, -140, -70, 0, 70, 140, 210];
  // za obwodnicę wychodzą tylko drogi wylotowe; reszta kończy się na niej
  const HL = (z) => (Math.abs(z) === 105 ? 550 : 215), VL = (x) => (Math.abs(x) === 70 ? 550 : 180);
  const { MEGA, RING } = window.FD, inMega = (x, z, m) => MEGA.some((q) => Math.abs(q.x - x) < 64 + (m || 0) && Math.abs(q.z - z) < 64 + (m || 0)) || inOuter(x, z, m);
  // drugi pierścień dzielnic: tu nie stawiamy dekoracji, bo kiedyś staną tu działki
  const OWN = DIST.own, DL = DIST.concat([OWN]); // własna dzielnica gracza jest na tej liście ostatnia
  const OUTER = DIST.filter((D) => D.outer).concat([OWN]).flatMap((D) => D.blocks), inOuter = (x, z, m) => window.Dary.SPOT.some((q) => Math.abs(q[0] - x) < q[2] + (m || 0) && Math.abs(q[1] - z) < q[3] + (m || 0)) || OUTER.some(([c, r]) => Math.abs((c - 1.5) * 70 - x) < 42 + (m || 0) && Math.abs((r - 1) * 70 - z) < 42 + (m || 0));
  const BASE = { x: bc(1, 1)[0], z: bc(1, 1)[1] };

  let R3, scene, cam, sun, hemi, sky, grass, dirt, state, canvas, clouds, rain, snow, crownMat, lampMat, poolMat, hover, puffs;
  const views = [], cars = [], peds = [], dg = [], S = { bx: 170, bz: 130, dn: 0, t: 0.27, mode: 'auto', inset: 0, insetB: 0, walk: false, title: true, onPick: null, onHover: null, q: 1 };
  const DMAX = 420, YMAX = 235; // najdalszy odjazd i najwyższe podniesienie kamery
  const ctl = { x: -20, z: 5, y: 0, gy: 0, d: 125, yaw: 0.55, pitch: 0.72, gx: -20, gz: 5, gd: 125, gyaw: 0.55, gp: 0.72, keys: {} };
  const decor = []; // drzewa poza miastem, żeby dało się je schować tam, gdzie jest woda
  const wk = { x: 0, z: 0, y: 1.75, gy: 1.75, yaw: 0, pitch: 0 };

  const grp = (p) => { const g = new T.Group(); if (p) p.add(g); return g; };
  const dispose = (o) => { o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); if (o.parent) o.parent.remove(o); };

  function noiseTex(a, b, rep) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = a; x.fillRect(0, 0, 256, 256); const R = rng(3);
    for (let i = 0; i < 2600; i++) { x.globalAlpha = 0.05 + R() * 0.16; x.fillStyle = R() < 0.5 ? b : '#ffffff'; const s = 1 + R() * 5; x.fillRect(R() * 256, R() * 256, s, s); }
    for (let i = 0; i < 26; i++) { x.globalAlpha = 0.06; x.fillStyle = b; x.beginPath(); x.arc(R() * 256, R() * 256, 12 + R() * 30, 0, 7); x.fill(); }
    const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function flatShape(w, h, holes, mat) {
    const s = new T.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
    holes.forEach((q) => { const a = new T.Path(); a.moveTo(q.x - q.w / 2, -q.z - q.d / 2); a.lineTo(q.x - q.w / 2, -q.z + q.d / 2); a.lineTo(q.x + q.w / 2, -q.z + q.d / 2); a.lineTo(q.x + q.w / 2, -q.z - q.d / 2); a.closePath(); s.holes.push(a); });
    const g = new T.ShapeGeometry(s); g.rotateX(-Math.PI / 2); const m = new T.Mesh(g, mat); m.receiveShadow = true; return m;
  }

  // Płaskie pola leżą ledwie centymetry nad trawą i z daleka karta graficzna nie rozróżnia tych wysokości (trawa przebijała paskami).
  // Dlatego malujemy je zaraz po trawie, jedno na drugim, bez porównywania głębi; głębię zapisują, więc reszta świata działa jak zwykle.
  let paint = null;
  function painted(geo, order) { if (!paint) { paint = M.twin(solid); paint.depthFunc = T.AlwaysDepth; } const m = geo.mesh(paint, false); m.renderOrder = order; return m; }

  // ---------- świat ----------
  function world() {
    grass = new T.MeshLambertMaterial({ map: noiseTex('#7c9055', '#5c7440', 1) }); grass.map.repeat.set(1 / 14, 1 / 14);
    dirt = new T.MeshLambertMaterial({ map: noiseTex('#a58763', '#7d6143', 1) }); dirt.map.repeat.set(1 / 9, 1 / 9);
    [[grass, '.88'], [dirt, '.5']].forEach(([m, k]) => { m.onBeforeCompile = (sh) => { sh.uniforms.uSnow = U.snow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.95),uSnow*' + k + ');'); }; m.customProgramCacheKey = () => 'snow' + k; });
    // otwory tylko pod działkami; teren wielkiej inwestycji ma własną nawierzchnię na wierzchu, a zanim się pojawi, przez otwór widać by było niebo
    const g0 = flatShape(1500, 1500, PLOT.filter((p) => !p.mega).map((p) => ({ x: p.x, z: p.z, w: 28, d: 28 })), grass); g0.position.y = -0.04; g0.renderOrder = -3; scene.add(g0);
    const g = new G(), gl = new G(), fl = new G(), AS = '#55585b', SW = '#b9b5aa', LN = '#ece9df';
    const hz = HZ, vx = VX;
    const slab = (x, z, w, d, y, c, p, o) => (o || g).quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c, p);
    hz.forEach((z) => { const L = HL(z); slab(0, z, 2 * L, 10, 0, AS, 9); for (let x = -L + 9; x < L - 6; x += 6) if (!vx.some((v) => Math.abs(v - x) < 8)) slab(x, z, 3, 0.18, 0.02, LN, 9); });
    vx.forEach((x) => { const L = VL(x), cuts = [-L, ...hz, L]; for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i] + (i ? 5 : 0), b = cuts[i + 1] - (i < cuts.length - 2 ? 5 : 0); slab(x, (a + b) / 2, 10, b - a, 0, AS, 9); for (let z = a + 5; z < b - 4; z += 6) slab(x, z, 0.18, 3, 0.02, LN, 9); } hz.forEach((z) => { [-1, 1].forEach((s) => { for (let i = 0; i < 6; i++) { slab(x - 3.9 + i * 1.56, z + s * 6.6, 0.8, 2, 0.025, LN, 9); slab(x + s * 6.6, z - 3.9 + i * 1.56, 2, 0.8, 0.025, LN, 9); } }); }); });
    // dojazdy do terenów wielkich inwestycji
    MEGA.forEach((m) => { const v = Math.abs(m.x) < 1, a = v ? 180 : 215, b = v ? 252 : 290, s = v ? Math.sign(m.z) : Math.sign(m.x); if (v) slab(0, s * (a + b) / 2, 10, b - a, 0, AS, 9); else slab(s * (a + b) / 2, 0, b - a, 10, 0, AS, 9); });
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const [x, z] = bc(c, r); g.box(x, 0, z + 29, 60, 0.14, 2, SW, { p: 2 }); g.box(x, 0, z - 29, 60, 0.14, 2, SW, { p: 2 }); g.box(x + 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); g.box(x - 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); }
    // pola za miastem
    const R = rng(11), F = ['#b9ad5c', '#8f9f4c', '#c9b76a', '#75914a', '#a8945a'];
    for (let i = 0; i < 60; i++) { const a = R() * 6.28, d = 270 + R() * 300, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d; if ((Math.abs(x) < 262 && Math.abs(z) < 228) || inMega(x, z, 30)) continue; slab(x, z, 50 + R() * 70, 40 + R() * 60, -0.03, F[i % 5], 2, fl); }
    scene.add(painted(fl, -2));
    S.hills = new T.Mesh(new T.BufferGeometry(), hillsMat()); scene.add(S.hills);
    const m = g.mesh(solid, false); scene.add(m);

    // gotowe kwartały miasta
    const city = [['blok', 0, 0, 0], ['kamienica', 0, 0, 1], ['blok', 0, 0, 2], ['szkola', 0, 0, 3], ['kamienica', 3, 1, 0], ['kamienica', 3, 1, 1], ['pawilon', 3, 1, 2], ['kamienica', 3, 1, 3], ['dom', 2, 2, 0], ['willa', 2, 2, 1], ['dom', 2, 2, 2], ['dom', 2, 2, 3], ['blok', 3, 2, 0], ['garaz', 3, 2, 1], ['blok', 3, 2, 2], ['pawilon', 3, 2, 3]];
    city.forEach(([t, c, r, i], n) => { const [x, z] = bc(c, r), [dx, dz] = [[-14, 14], [14, 14], [-14, -14], [14, -14]][i]; const b = M.finished(t, 500 + n * 17); b.position.set(x + dx, 0, z + dz); b.rotation.y = dz < 0 ? Math.PI : 0; scene.add(b); });
    const inst = (mesh, list) => mesh.children.forEach((q) => { if (!q.geometry.attributes.aP) return; const im = new T.InstancedMesh(q.geometry, q.material === glass ? M.glassI : M.solidI, list.length), m4 = new T.Matrix4(), qq = new T.Quaternion(), up = new T.Vector3(0, 1, 0); list.forEach((l, i) => im.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qq.setFromAxisAngle(up, l[2]), new T.Vector3(1, 1, 1)))); im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); });
    const SUB = []; [['dom', 41], ['willa', 43], ['dom', 47]].forEach(([t, sd], k) => { const L = []; for (let i = 0; i < 26; i++) { const side = (i + k) % 4, u = R() * 2 - 1, off = Math.floor(R() * 2) * 30; if (side === 0) L.push([u * 265, -191 - off, 0]); else if (side === 1) L.push([u * 265, 191 + off, Math.PI]); else if (side === 2) L.push([-226 - off, u * 205, Math.PI / 2]); else L.push([226 + off, u * 205, -Math.PI / 2]); } inst(M.finished(t, sd), L.filter((a) => { const ok = !SUB.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) && !(Math.abs(a[1]) > 180 && [-70, 0, 70].some((v) => Math.abs(v - a[0]) < 20)) && !(Math.abs(a[0]) > 215 && [-105, 0, 105].some((v) => Math.abs(v - a[1]) < 20)) && !inMega(a[0], a[1]); if (ok) SUB.push(a); return ok; })); });

    // park i staw
    const [px, pz] = bc(3, 0), [wx, wz] = bc(0, 2), PK = [['park', px, 0, pz], ['staw', wx, 0, wz]];
    [-9.6, 9.6].forEach((d) => [-1, 1].forEach((s) => { PK.push(['lawka', px + d, 0, pz + s * 2.4, s > 0 ? Math.PI : 0], ['lawka', px + s * 2.3, 0, pz + d * 1.5, s > 0 ? -Math.PI / 2 : Math.PI / 2]); })); ['#d4213d', '#f7c600', '#8a5ac8', '#e88ac0'].forEach((c, i) => { const a = i * Math.PI / 2 + Math.PI / 4; PK.push(['rabata', px + Math.cos(a) * 9.6, 0, pz + Math.sin(a) * 9.6, a, 1.3, [c]]); });
    [[-24, 1.4], [24, -1.4], [-1.4, -24], [1.4, 24]].forEach(([x, z]) => PK.push(['latarnia', px + x, 0, pz + z, Math.abs(x) > 5 ? (z > 0 ? Math.PI : 0) : (x > 0 ? -Math.PI / 2 : Math.PI / 2), 0.7])); [[-24, 12], [22, 17], [-22, -17]].forEach(([x, z], i) => PK.push(['lawka', wx + x, 0, wz + z, i * 2]));
    scene.add(M.kit(PK));

    // drzewa, latarnie
    const tr = [], tp = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const [x, z] = bc(c, r); for (let i = 0; i < 4; i++) { const u = -21 + i * 14; tr.push([x - 29.2, z + u, 0.8 + R() * 0.3]); } }
    for (let i = 0; i < 44; i++) { const x = px - 26 + R() * 52, z = pz - 26 + R() * 52; if (Math.abs(x - px) > 3.5 && Math.abs(z - pz) > 4 && Math.hypot(x - px, z - pz) > 12.5 && Math.hypot(x - px + 17, z - pz + 14) > 5.5 && !(Math.abs(x - px - 17) < 7.5 && Math.abs(z - pz + 15) < 6.5)) (R() < 0.3 ? tp : tr).push([x, z, 0.9 + R() * 0.8]); }
    for (let i = 0; i < 40; i++) { const an = R() * 6.28, x = wx + Math.cos(an) * (22 + R() * 5), z = wz + Math.sin(an) * (19 + R() * 8); if (Math.abs(x - wx) < 27 && Math.abs(z - wz) < 27 && (Math.abs(x - wx) > 21 || Math.abs(z - wz) > 16.5)) (R() < 0.4 ? tp : tr).push([x, z, 0.8 + R() * 0.8]); }
    for (let k = 0; k < 30; k++) { const an = k / 30 * 6.28 + R() * 0.2, d = 300 + R() * 220, cx = Math.cos(an) * d * 1.1, cz = Math.sin(an) * d; for (let i = 0; i < 22; i++) { const x = cx + (R() - 0.5) * 56, z = cz + (R() - 0.5) * 44; if ((Math.abs(x) > 215 && [-105, 105].some((h) => Math.abs(h - z) < 8)) || (Math.abs(z) > 180 && [-70, 70].some((h) => Math.abs(h - x) < 8)) || (Math.abs(x) < 280 && Math.abs(z) < 245) || inMega(x, z, 6)) continue; (k % 2 ? tp : tr).push([x, z, 1.2 + R() * 1.4]); } }
    const t1 = new G(), t2 = new G(), t3 = new G(), t4 = new G(); t1.cyl(0, 0, 0, 0.17, 0.11, 1.8, 6, '#6b4a2f'); t2.blob(0, 2.7, 0, 1.3, '#ffffff', 1.05, rng(5)); t2.blob(0.6, 2.1, 0.3, 0.85, '#ffffff', 1, rng(6)); t2.blob(-0.5, 2.2, -0.4, 0.8, '#f2f2f2', 1, rng(8));
    t3.cyl(0, 0, 0, 0.16, 0.1, 1.2, 6, '#6b4a2f'); for (let i = 0; i < 3; i++) t4.cyl(0, 0.8 + i * 1.1, 0, 1.4 - i * 0.35, 0.02, 1.8, 8, shade('#2f5d3a', 0.9 + i * 0.12));
    // korony i świerki kołyszą się na wietrze
    const sway = (m, key) => { m.onBeforeCompile = (sh) => { solid.onBeforeCompile(sh); sh.uniforms.uTime = U.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec2 wp = instanceMatrix[3].xz; float ph = uTime * 1.1 + wp.x * 0.13 + wp.y * 0.09; transformed.x += sin(ph) * 0.05 * max(0., position.y - 1.2); transformed.z += cos(ph * 0.8) * 0.035 * max(0., position.y - 1.2);\n#endif'); }; m.customProgramCacheKey = () => key; };
    crownMat = solid.clone(); sway(crownMat, 'crown'); const pineMat = S.pine = solid.clone(); sway(pineMat, 'pine');
    const im = (g, mat, L, tint) => { const q = new T.InstancedMesh(g.geo ? g.geo() : g, mat, L.length), m4 = new T.Matrix4(), qt = new T.Quaternion(), c = new T.Color(); L.forEach((l, i) => { q.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qt.setFromAxisAngle(new T.Vector3(0, 1, 0), i * 1.7), new T.Vector3(l[2], l[2], l[2]))); if (tint) q.setColorAt(i, c.setHSL(0.24 + ((i * 37) % 10) * 0.004, 0.42, 0.3 + ((i * 13) % 10) * 0.012)); }); q.castShadow = true; q.receiveShadow = true; q.frustumCulled = false; scene.add(q); decor.push({ q, L }); return q; };
    if (M.has('drzewo_a')) {
      const ta = tr.filter((x, i) => i % 3), tb = tr.filter((x, i) => !(i % 3)), pg = (n, p) => M.partGeo(n, p, 's');
      im(pg('drzewo_a', 'trunk'), M.solidI, ta); im(pg('drzewo_a', 'crown'), crownMat, ta, true); im(pg('drzewo_b', 'trunk'), M.solidI, tb); im(pg('drzewo_b', 'crown'), crownMat, tb, true);
      im(pg('swierk', 'trunk'), solid, tp); im(pg('swierk', 'needles'), pineMat, tp);
    } else { im(t1, solid, tr); S.crown = im(t2, crownMat, tr, true); im(t3, solid, tp); im(t4, solid, tp); }
    const lp = []; hz.forEach((z) => { for (let c = 0; c < 4; c++) [-14, 14].forEach((d, i) => lp.push([bc(c, 0)[0] + d, z + (i ? 6 : -6), i ? Math.PI : 0])); });
    const l1 = new G(), l2 = new G(); l1.cyl(0, 0, 0, 0.12, 0.07, 6.4, 6, '#4a4f52'); l1.box(0, 6.35, 0.8, 0.1, 0.1, 1.7, '#4a4f52'); l2.box(0, 6.25, 1.5, 0.3, 0.12, 0.8, '#ffffff');
    lampMat = new T.MeshBasicMaterial({ color: '#cfd2d2' }); poolMat = new T.MeshBasicMaterial({ map: glow(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, color: '#ffbf70' });
    const pl = new T.PlaneGeometry(17, 17); pl.rotateX(-Math.PI / 2); pl.translate(0, 0.16, 1.5);
    districts(SW);
    const LB = M.has('latarnia');
    [[LB ? M.partGeo('latarnia', 'pole', 's') : l1.geo(), M.solidI], [LB ? M.partGeo('latarnia', 'light', 'l') : l2.geo(), lampMat], [pl, poolMat]].forEach(([ge, mt], k) => { const q = new T.InstancedMesh(ge, mt, lp.length), m4 = new T.Matrix4(), qt = new T.Quaternion(); lp.forEach((l, i) => q.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qt.setFromAxisAngle(new T.Vector3(0, 1, 0), l[2]), new T.Vector3(1, 1, 1)))); q.frustumCulled = false; q.castShadow = !k; if (k === 2) S.pool = q; scene.add(q); });
  }
  // dzielnice: pole uprawne, dopóki rada miasta jej nie otworzy, potem chodniki, drzewa i działki
  function districts(SW) {
    const R = rng(31), F = ['#b9ad5c', '#8f9f4c', '#c9b76a', '#75914a', '#a8945a'];
    DL.forEach((D, d) => {
      if (!d) { dg.push(null); return; }
      let sg = null; const op = new G(), lk = new G(), fl = new G(), b = new M.B(40 + d), og = grp(scene), lg = grp(scene);
      D.blocks.forEach(([c, r], k) => {
        const [x, z] = bc(c, r);
        op.box(x, 0, z + 29, 60, 0.14, 2, SW, { p: 2 }); op.box(x, 0, z - 29, 60, 0.14, 2, SW, { p: 2 }); op.box(x + 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); op.box(x - 29, 0, z, 2, 0.14, 56, SW, { p: 2 });
        for (let i = 0; i < 4; i++) b.tree(op, x - 29.2, z - 21 + i * 14, 0.8 + R() * 0.3);
        if (D.outer || D === OWN) { // własne ulice wokół kwartału drugiego pierścienia
          const AS = '#55585b', rd = (cx, cz, w, d) => op.quad([cx - w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz - d / 2], [cx - w / 2, 0.004, cz - d / 2], AS, 9);
          rd(x, z + 35, 80, 10); rd(x, z - 35, 80, 10); rd(x + 35, z, 10, 60); rd(x - 35, z, 10, 60);
          for (let k = -30; k < 30; k += 6) { op.quad([x + k - 1.5, 0.02, z + 35.09], [x + k + 1.5, 0.02, z + 35.09], [x + k + 1.5, 0.02, z + 34.91], [x + k - 1.5, 0.02, z + 34.91], '#ece9df', 9); }
        }
        // pole: dwa pasy upraw w poprzek kwartału i miedza
        const rot = (k + d) % 2, a = F[(d * 2 + k) % 5], e = F[(d * 2 + k + 2) % 5];
        const fq = (x0, z0, x1, z1, cc) => fl.quad([x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0], cc, 2);
        if (rot) { fq(x - 30, z - 30, x - 1, z + 30, a); fq(x + 1, z - 30, x + 30, z + 30, e); lk.box(x, -0.02, z, 2, 0.06, 60, '#7d9a4d'); } else { fq(x - 30, z - 30, x + 30, z - 1, a); fq(x - 30, z + 1, x + 30, z + 30, e); lk.box(x, -0.02, z, 60, 0.06, 2, '#7d9a4d'); }
        if (R() < 0.7) lg.add(M.kit(Array.from({ length: 4 }, () => ['bela', x - 22 + R() * 44, 0, z - 22 + R() * 44, R() * 3, 1.1])));
        if (k === 0) { const t = M.sign(_('TEREN POD ZABUDOWĘ') + '\n' + D.n.toUpperCase(), 7, 2.6, '#f7c600', '#17181a'); t.position.set(x, 2.6, z + 31); lg.add(t); sg = t; lk.box(x - 3.2, 0, z + 30.95, 0.16, 3.9, 0.16, '#3d4145'); lk.box(x + 3.2, 0, z + 30.95, 0.16, 3.9, 0.16, '#3d4145'); }
      });
      og.add(op.mesh()); lg.add(painted(fl, -1), lk.mesh());
      og.visible = false; dg.push({ og, lg, sg, blocks: D.blocks });
    });
  }
  function districtState(n, own, far) {
    const sg = n + '|' + own + far; if (S.dn === sg) return; S.dn = sg; let bx = 170, bz = 130;
    dg.forEach((g, d) => { if (!g) return; const on = d === DIST.length ? own : d < n; g.og.visible = on; g.lg.visible = !on; if (on) g.blocks.forEach(([c, r]) => { const [x, z] = bc(c, r); bx = Math.max(bx, Math.abs(x) + 30); bz = Math.max(bz, Math.abs(z) + 30); }); });
    if (n >= RING) { bx = Math.max(bx, 410); bz = Math.max(bz, 370); }
    if (n >= DIST.length) bx = 560; if (far) bz = Math.max(bz, 470); // własna dzielnica na zachodzie, zalew i koło na południu
    S.bx = bx; S.bz = bz;
  }
  function glow() { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.5, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); }

  // ---------- wygląd miasta: nizina, morze, góry, Śląsk ----------
  const TINT = { debowiec: '#ffffff', jantar: '#fff3d2', gorzyca: '#d6ead6', weglowice: '#dfd9c8' }, SHORE = -392;
  // wzgórza i góry z Blendera, już z wypalonym światłem; tu dochodzi mgiełka i pora dnia
  const HU = { h: { value: new T.Color('#c6deec') }, l: { value: new T.Color('#ffffff') }, k: { value: 0.4 } };
  function hillsMat() {
    const m = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { uH: HU.h, uL: HU.l, uK: HU.k, uSnow: U.snow }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uH,uL;uniform float uK,uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(mix(diffuseColor.rgb,vec3(.92,.95,1.),uSnow*.7)*uL,uH,uK);'); };
    return m;
  }
  let seaMat = null;
  function sea() {
    if (!seaMat) {
      seaMat = new T.MeshStandardMaterial({ color: '#2f86a3', roughness: 0.28, metalness: 0.1, envMap: glass.envMap });
      seaMat.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = U.time;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;varying vec3 vW;')
          .replace('#include <color_fragment>', `#include <color_fragment>
          { float e=${(-SHORE).toFixed(1)}+vW.z; float w=sin(vW.x*.05+uTime*.5)*3.+sin(vW.x*.13-uTime*.35)*1.5; diffuseColor.rgb=mix(vec3(.16,.62,.62),diffuseColor.rgb,smoothstep(0.,-70.,e)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.98,1.),smoothstep(3.,0.,abs(e+7.+w))*.85+smoothstep(2.,0.,abs(e+22.+w*1.6))*.4); }`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 p=vW.xz; float a=sin(p.x*.21+uTime*1.1)+sin(p.y*.34-uTime*1.3+p.x*.08), b=cos(p.y*.27+uTime*.9)+sin(p.x*.4+p.y*.11+uTime*1.6); normal=normalize(normal+(viewMatrix*vec4(a*.045,0.,b*.045,0.)).xyz); }');
      };
    }
    const m = new T.Mesh(new T.PlaneGeometry(2200, 900), seaMat); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.09, SHORE - 450); return m;
  }
  // wiele kopii tego samego modelu w jednym rysowaniu: L = [x, z, obrót, skala, y]
  function many(o, name, L, tint) {
    window.ASSETS[name].parts.forEach((pt) => [['s', M.solidI], ['g', M.glassI], ['l', M.lightI]].forEach(([k, mt]) => {
      const ge = M.partGeo(name, pt.n, k, tint); if (!ge) return; const q = new T.InstancedMesh(ge, mt, L.length), m4 = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
      L.forEach((l, i) => q.setMatrixAt(i, m4.compose(new T.Vector3(l[0], l[4] || 0, l[1]), qt.setFromAxisAngle(up, l[2]), new T.Vector3(l[3], l[3], l[3])))); q.frustumCulled = false; q.receiveShadow = true; q.castShadow = k === 's'; o.add(q);
    }));
  }
  function cityDeco(id) {
    const o = grp(scene), R = rng(61), act = [], add = (n, x, z, ry, sc, opt) => { const m = M.asset(n, Object.assign({ lit: 0.6 }, opt)); m.position.set(x, 0, z); m.rotation.y = ry || 0; m.scale.setScalar(sc || 1); o.add(m); return m; };
    if (id === 'jantar') {
      const g = new G(); g.quad([-900, -0.005, SHORE + 22], [900, -0.005, SHORE + 22], [900, -0.005, SHORE - 30], [-900, -0.005, SHORE - 30], '#e3cf9b'); o.add(g.mesh(solid, false), sea());
      add('molo', 0, SHORE + 15); add('latarnia_morska', 122, SHORE - 9, 0.15);
      const HC = ['#f2f0ea', '#2c5f9e', '#c8371e', '#1f8f6a'], SC = ['#f7c600', '#c8371e', '#2c6fb0', '#ffffff'];
      for (let i = 0; i < 9; i++) { const m = add('zaglowka', -400 + i * 98 + R() * 40, SHORE - 65 - R() * 170, R() * 6.28, 1.15 + R() * 0.5, { tint: [HC[i % 4], SC[(i * 3) % 4]] }); act.push((t) => { m.position.y = Math.sin(t * 0.9 + i) * 0.14; m.rotation.z = Math.sin(t * 0.7 + i * 2) * 0.05; m.rotation.x = Math.sin(t * 0.55 + i) * 0.03; }); }
      for (let i = 0; i < 3; i++) { const m = add('kuter', [-170, 60, 270][i], SHORE - 42 - i * 26, [0.3, 2.7, -0.4][i], 1.2, { tint: [HC[(i + 1) % 4]] }); act.push((t) => { m.position.y = 0.2 + Math.sin(t * 0.8 + i * 2) * 0.12; m.rotation.z = Math.sin(t * 0.6 + i) * 0.03; }); }
      const free = (x) => Math.abs(x) > 9 && Math.abs(Math.abs(x) - 70) > 10, U4 = [[], [], [], []], K = [[], []];
      for (let i = 0; i < 90; i++) { const x = (R() - 0.5) * 620, z = SHORE + 5 + R() * 13; if (free(x) && Math.abs(x - 122) > 24) (i % 3 ? U4[i % 4] : K[i % 2]).push([x, z, R() * 1.2 - 0.6 + (i % 3 ? 0 : Math.PI), 1]); }
      U4.forEach((L, i) => many(o, 'parasol', L, [HC[i]])); K.forEach((L, i) => many(o, 'kosz_plazowy', L, [['#2c6fb0', '#c8371e'][i]]));
    }
    if (id === 'gorzyca') {
      const st = [], hut = [], ow = [];
      for (let i = 0; i < 60; i++) { const a = R() * 6.283, d = 385 + R() * 150, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; if (!near(x, z)) st.push([x, z, R() * 6, 0.7 + R() * 1.6]); }
      for (let i = 0; i < 60 && hut.length < 7; i++) { const a = R() * 6.283, d = 400 + R() * 90, x = Math.cos(a) * d, z = Math.sin(a) * d; if (near(x, z) || Math.hypot(x - 430, z - 30) < 40 || hut.some((h) => Math.hypot(h[0] - x, h[1] - z) < 90)) continue; hut.push([x, z, Math.atan2(-x, -z), 1.25]); for (let k = 0; k < 7; k++) ow.push([x + (R() - 0.5) * 34, z + (R() - 0.5) * 34, R() * 6.28, 1.25]); }
      many(o, 'glaz', st); many(o, 'bacowka', hut); many(o, 'owca', ow.filter((q) => !hut.some((h) => Math.hypot(h[0] - q[0], h[1] - q[1]) < 8)));
      add('kolejka', 428, 40, 0.6);
      const L = []; for (let i = 0; i < 620 && L.length < 360; i++) { const a = R() * 6.283, d = 375 + R() * 190, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d; if (!near(x, z) && !(x > 405 && Math.abs(z - 32) < 16) && !hut.some((h) => Math.hypot(h[0] - x, h[1] - z) < 13)) L.push([x, z, 1.2 + R() * 1.7]); } ['trunk', 'needles'].forEach((p) => o.add(instanced(M.partGeo('swierk', p, 's'), p === 'trunk' ? solid : S.pine, L)));
    }
    if (id === 'weglowice') {
      [add('kopalnia', -455, -188), add('kopalnia', 476, -192)].forEach((m, i) => act.push((t) => { const P = m.userData.parts; P.kolo1.rotation.z = t * (i ? 0.9 : 1.2); P.kolo2.rotation.z = -t * (i ? 0.9 : 1.2); }));
      add('halda_a', -522, -172); add('halda_b', 409, -172); add('elektrownia', 172, -432, -0.1); add('halda_a', 448, 200, 1); add('halda_b', 500, 172, 2); add('halda_b', -205, 445, 4);
    }
    // cienie sięgają tylko okolicy kamery, więc dalekie dekoracje ich nie rzucają
    o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) m.castShadow = false; });
    o.userData.tick = (t) => act.forEach((f) => f(t)); return o;
  }
  // miejsca zajęte przez drogi, dzielnice i wielkie inwestycje
  const near = (x, z) => (Math.abs(x) < 262 && Math.abs(z) < 228) || (Math.abs(x) > 215 && [-105, 105].some((h) => Math.abs(h - z) < 9)) || (Math.abs(z) > 180 && [-70, 70].some((h) => Math.abs(h - x) < 9)) || inMega(x, z, 8);
  function instanced(geo, mat, L) { const q = new T.InstancedMesh(geo, mat, L.length), m4 = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0); L.forEach((l, i) => q.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qt.setFromAxisAngle(up, i * 1.7), new T.Vector3(l[2], l[2], l[2])))); q.receiveShadow = true; q.frustumCulled = false; return q; }
  function setCity(id) {
    if (S.city === id) return; S.city = id; S.tint = new T.Color(TINT[id] || '#ffffff');
    S.hills.geometry = M.partGeo(id === 'gorzyca' ? 'gory' : id === 'jantar' ? 'wzgorza_morze' : 'wzgorza', 'body', 's');
    if (S.deco) dispose(S.deco); S.deco = id === 'debowiec' ? null : cityDeco(id);
    // drzewa, które stałyby w wodzie albo w kopalni, znikają
    const cut = id === 'jantar' ? (x, z) => z < SHORE + 26 : id === 'weglowice' ? (x, z) => [[-455, -188, 66], [476, -192, 66], [-522, -172, 60], [409, -172, 46], [172, -432, 58], [448, 200, 58], [500, 172, 46], [-205, 445, 46]].some((c) => Math.hypot(x - c[0], z - c[1]) < c[2]) : () => false, z0 = new T.Matrix4().makeScale(0, 0, 0), m4 = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    decor.forEach(({ q, L }) => { L.forEach((l, i) => q.setMatrixAt(i, cut(l[0], l[1]) ? z0 : m4.compose(new T.Vector3(l[0], 0, l[1]), qt.setFromAxisAngle(up, i * 1.7), new T.Vector3(l[2], l[2], l[2])))); q.instanceMatrix.needsUpdate = true; });
    // tablice „teren pod zabudowę” z nazwami dzielnic tego miasta
    dg.forEach((q, d) => { if (!q) return; const p = q.sg.position.clone(); q.lg.remove(q.sg); q.sg = M.sign(_('TEREN POD ZABUDOWĘ') + '\n' + DL[d].n.toUpperCase(), 7, 2.6, '#f7c600', '#17181a'); q.sg.position.copy(p); q.lg.add(q.sg); });
  }

  // ---------- ulepszenia widoczne na budynku ----------
  // siatka wysokości z gotowej bryły (co metr): gdzie jest dach, a gdzie wolny trawnik
  function heights(b) {
    const N = 28, H = new Float32Array(N * N), NX = new Float32Array(N * N * 3), a = new T.Vector3(), e = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3();
    b.children.forEach((m) => {
      const p = m.geometry && m.geometry.attributes.position; if (!p || !m.geometry.attributes.aP) return;
      const ix = m.geometry.index, nT = ix ? ix.count : p.count, vi = (q) => (ix ? ix.array[q] : q);
      for (let i = 0; i < nT; i += 3) {
        a.fromBufferAttribute(p, vi(i)); e.fromBufferAttribute(p, vi(i + 1)); c.fromBufferAttribute(p, vi(i + 2)); n.copy(e).sub(a).cross(u.copy(c).sub(a)); const L = n.length(); if (!L || n.y / L < 0.3) continue; n.divideScalar(L);
        const x0 = Math.max(0, Math.floor(Math.min(a.x, e.x, c.x) + 14)), x1 = Math.min(N - 1, Math.floor(Math.max(a.x, e.x, c.x) + 14)), z0 = Math.max(0, Math.floor(Math.min(a.z, e.z, c.z) + 14)), z1 = Math.min(N - 1, Math.floor(Math.max(a.z, e.z, c.z) + 14)), d = (e.x - a.x) * (c.z - a.z) - (c.x - a.x) * (e.z - a.z); if (!d) continue;
        for (let X = x0; X <= x1; X++) for (let Z = z0; Z <= z1; Z++) { const x = X - 13.5, z = Z - 13.5, s = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, t = ((e.x - a.x) * (z - a.z) - (x - a.x) * (e.z - a.z)) / d; if (s < -0.001 || t < -0.001 || s + t > 1.001) continue; const y = a.y + s * (e.y - a.y) + t * (c.y - a.y), k = Z * N + X; if (y > H[k]) { H[k] = y; NX[k * 3] = n.x; NX[k * 3 + 1] = n.y; NX[k * 3 + 2] = n.z; } }
      }
    });
    const at = (x, z) => { const X = Math.floor(x + 14), Z = Math.floor(z + 14); return X < 0 || Z < 0 || X >= N || Z >= N ? -1 : Z * N + X; };
    return { h: (x, z) => { const k = at(x, z); return k < 0 ? 0 : H[k]; }, n: (x, z) => { const k = at(x, z); return k < 0 ? [0, 1, 0] : [NX[k * 3], NX[k * 3 + 1], NX[k * 3 + 2]]; }, max: (x, z, r) => { let m = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const k = at(x + i, z + j); if (k >= 0) m = Math.max(m, H[k]); else m = 99; } return m; } };
  }
  function extras(b, pl, ry) {
    const I = pl.imp, B = M.building(pl.type, pl.vr), W = B.W, D = B.D, cx = B.cx, o = grp(), g = new M.Bits(['s']), gp = new M.Bits(['g']), gl = new G(), li = new M.Bits(['l']), R = rng(pl.vr + 5), F = heights(b), V3 = T.Vector3;
    const bit = (n, pn, m, tint, lit, mul) => { const c = (tint || []).map((q) => new T.Color(q)), e = { n, pn, m: m.clone(), tA: c[0] || null, tB: c[1] || null, lit, mul }; g.push(e); gp.push(e); li.push(e); };
    const e4 = new T.Euler(), q4 = new T.Quaternion(), one = new V3(1, 1, 1), at = (n, x, y, z, rot, sc, tint, lit) => { const m = new T.Matrix4().compose(new V3(x, y, z), rot && rot.isQuaternion ? rot : q4.setFromEuler(e4.set(0, rot || 0, 0)), one.clone().multiplyScalar(sc || 1)); window.ASSETS[n].parts.forEach((p) => bit(n, p.n, m, tint, lit)); };
    if (I.foto) {
      let n = 0;
      for (let z = -12.5; z < 13 && n < 20; z += 2) for (let x = -12.5; x < 13 && n < 20; x += 2.5) {
        const h = F.h(x, z), q = F.n(x, z); if (h < 2.2) continue; const flat = q[1] > 0.97; if (flat && h < B.H * 0.45) continue;
        if (![[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1]].every(([i, j]) => Math.abs(F.h(x + i, z + j) - (h - (q[0] * i + q[2] * j) / q[1])) < 0.18)) continue;
        if (flat) at('panel_plaski', x, h, z, 0);
        else { const N = new V3(q[0], q[1], q[2]), u = new V3(0, 1, 0).cross(N).normalize(); at('panel_skos', x, h, z, new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(u, N, u.clone().cross(N)))); }
        n++;
      }
    }
    if (I.winda) {
      const s = ry ? -1 : 1, c = [[s, 0], [-s, 0], [0, -1], [0, 1]].map(([i, j]) => { const x = i ? cx + i * (W / 2 + 1.05) : cx, z = j * (D / 2 + 1.05); return { i, j, x, z, h: F.h(i ? cx + i * (W / 2 - 0.9) : cx, j ? j * (D / 2 - 0.9) : 0), fit: Math.abs(x) < 13 && Math.abs(z) < 13 }; }).find((q) => q.fit && q.h > 4);
      if (c) { const n = Math.max(1, Math.round((c.h + 0.6) / 3.2)), k = (c.h + 0.6) / (n * 3.2), rot = Math.atan2(c.i, c.j), m = new T.Matrix4(); for (let f = 0; f < n; f++) { m.compose(new V3(c.x, f * 3.2 * k, c.z), q4.setFromEuler(e4.set(0, rot, 0)), new V3(1, k, 1)); const nm = f ? 'winda_seg' : 'winda_dol'; bit(nm, 'body', m, null, 0.35); } at('winda_gora', c.x, c.h + 0.6, c.z, rot); at('winda_kabina', c.x, 3.2 * k * Math.floor(n * (0.3 + R() * 0.5)) + 0.3, c.z, rot); }
    }
    const used = [];
    if (I.garaz) { const c = [[-10.6, 10], [10.6, 10], [10.6, -10], [-10.6, -10]].map(([x, z], i) => ({ x, z, m: F.max(x, z, 2) + i * 0.05 })).sort((a, e) => a.m - e.m)[0]; used.push([c.x, c.z, 4.2]); at('zjazd', c.x, 0, c.z, c.z > 0 ? 0 : Math.PI); }
    if (I.ogrod) {
      const FL = ['#d4213d', '#f7c600', '#e88ac0', '#8a5ac8'], big = pl.vr % 2 ? 'pergola' : 'fontanna'; let n = 0;
      for (let k = 0; k < 220 && n < 11; k++) {
        const x = (R() - 0.5) * 25, z = (R() - 0.5) * 25, r = n ? 1 : 2; if (F.max(x, z, r) > 0.16 || used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.4)) { if (!n && k > 90) n = 1; continue; } used.push([x, z, r + 0.4]);
        const f = z > 0 ? 0 : Math.PI; if (!n) at(big, x, 0, z, f, 1, [FL[pl.vr % 4]]); else if (n < 6) { const t = n % 2 ? 'drzewo_a' : 'drzewo_b', sc = 0.8 + R() * 0.4, m = new T.Matrix4().compose(new V3(x, 0, z), q4.setFromEuler(e4.set(0, R() * 6, 0)), new V3(sc, sc, sc)); if (M.has(t)) { bit(t, 'trunk', m); bit(t, 'crown', m, null, 0, new T.Color(n % 3 ? '#5d8c3a' : '#6c9a41')); } } else if (n < 9) at('rabata', x, 0, z, R() * 6, 0.95, [FL[(n + pl.vr) % 4]]); else at('lawka', x, 0, z, f);
        n++;
      }
    }
    if (I.ilu) {
      // świecące listwy na krawędziach i reflektory przy ziemi
      const C = '#ffe6b0', hs = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => ({ i, j, h: F.h(cx + i * (W / 2 - 0.8), j * (D / 2 - 0.8)) }));
      hs.forEach((q, k) => { if (q.h < 3) return; gl.box(cx + q.i * (W / 2 + 0.12), 0.5, q.j * (D / 2 + 0.12), 0.24, q.h - 0.5, 0.24, C, { p: 1.5 }); at('reflektor', cx + q.i * (W / 2 - 0.6), 0.05, q.j * Math.min(13.4, D / 2 + 1.3), q.j > 0 ? 0 : Math.PI); const e = hs[(k + 1) % 4]; if (Math.abs(e.h - q.h) < 0.3) { const y = q.h - 0.3; if (q.j === e.j) gl.box(cx, y, q.j * (D / 2 + 0.14), W, 0.22, 0.2, C, { p: 1.5 }); else gl.box(cx + q.i * (W / 2 + 0.14), y, 0, 0.2, 0.22, D, C, { p: 1.5 }); } });
    }
    if (!g.empty) o.add(g.mesh()); if (!gp.empty) o.add(gp.mesh(glass, false)); if (!gl.empty) o.add(gl.mesh(glass, false)); if (!li.empty) o.add(li.mesh(M.lightMat, false)); return o;
  }

  // ---------- niebo i światło ----------
  const KEY = [
    // t, wysokość, azymut, słońce, siła, niebo-góra, horyzont, półsfera, siła półsfery, noc
    [0.00, 0.12, -1.9, '#ffb27a', 1.5, '#5d86b8', '#f3c9a4', '#b9c8dc', 1.1, 0.35],
    [0.08, 0.45, -1.5, '#ffe0b4', 2.5, '#4f8fca', '#cfe0ea', '#cfe0f0', 1.5, 0],
    [0.30, 0.95, -0.7, '#fff1da', 3.0, '#3f87cc', '#c6deec', '#d6e6f4', 1.6, 0],
    [0.55, 0.70, 0.35, '#ffecca', 2.9, '#4388c8', '#d2e0e6', '#d6e4ee', 1.5, 0],
    [0.70, 0.24, 1.0, '#ffb066', 2.6, '#4d74a8', '#f6c48d', '#d8c6bc', 1.6, 0.12],
    [0.77, 0.06, 1.25, '#ff7a3c', 1.4, '#35507f', '#f09a68', '#a993a8', 1.3, 0.6],
    [0.83, 0.55, 1.6, '#a9bfea', 1.0, '#14244a', '#34466e', '#7f93c4', 1.7, 1],
    [0.94, 0.45, 2.1, '#a9bfea', 0.9, '#16274c', '#3c4c70', '#7f93c4', 1.7, 1],
    [1.00, 0.12, 4.383, '#ffb27a', 1.5, '#5d86b8', '#f3c9a4', '#b9c8dc', 1.1, 0.35],
  ].map((k) => ({ t: k[0], e: k[1], a: k[2], c: new T.Color(k[3]), i: k[4], top: new T.Color(k[5]), hor: new T.Color(k[6]), h: new T.Color(k[7]), hi: k[8], n: k[9] }));
  const L = { c: new T.Color(), top: new T.Color(), hor: new T.Color(), h: new T.Color(), dir: new T.Vector3(), gloom: 0, snow: 0 };
  function light(dt) {
    if (S.mode === 'auto') S.t = (S.t + dt / 340) % 1; else { const g = { dzien: 0.36, zachod: 0.705, noc: 0.87 }[S.mode]; S.t += (g - S.t) * Math.min(1, dt * 2); }
    let i = 0; while (i < KEY.length - 2 && KEY[i + 1].t <= S.t) i++;
    const a = KEY[i], b = KEY[i + 1], k = (S.t - a.t) / (b.t - a.t), el = lerp(a.e, b.e, k), az = lerp(a.a, b.a, k), n = lerp(a.n, b.n, k);
    const w = state ? state.weather : 'slonce', gl = { slonce: 0, chmury: 0.4, deszcz: 0.75, burza: 1, snieg: 0.6 }[w];
    L.gloom += (gl - L.gloom) * Math.min(1, dt * 0.8); L.snow += ((w === 'snieg' ? 1 : 0) - L.snow) * Math.min(1, dt * (w === 'snieg' ? 0.25 : 0.12));
    L.c.copy(a.c).lerp(b.c, k); L.top.copy(a.top).lerp(b.top, k); L.hor.copy(a.hor).lerp(b.hor, k); L.h.copy(a.h).lerp(b.h, k);
    const gray = new T.Color('#8b98a3').multiplyScalar(1 - n * 0.8); L.top.lerp(gray, L.gloom * 0.75); L.hor.lerp(gray.clone().multiplyScalar(1.15), L.gloom * 0.7);
    L.dir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize(); if (L.dir.y < 0.2) { L.dir.y = 0.2; L.dir.normalize(); }
    let fl = 0; if (w === 'burza') { S.fl = (S.fl || 0) - dt; if (S.fl < -4 && Math.random() < dt * 0.35) S.fl = 0.22; fl = S.fl > 0 ? (Math.random() * 3) : 0; }
    sun.color.copy(L.c); sun.intensity = lerp(a.i, b.i, k) * (1 - L.gloom * 0.72) + fl; hemi.color.copy(L.h); hemi.intensity = lerp(a.hi, b.hi, k) * (1 + L.gloom * 0.12);
    sky.material.uniforms.top.value.copy(L.top); sky.material.uniforms.hor.value.copy(L.hor); sky.material.uniforms.sd.value.copy(L.dir); sky.material.uniforms.sc.value.copy(L.c).multiplyScalar((1 - L.gloom) * (1 - n * 0.75)); scene.fog.color.copy(L.hor);
    U.night.value = smooth(n, 0.25, 0.9); U.snow.value = L.snow; glass.envMapIntensity = lerp(1.15, 0.12, n) * (1 - L.gloom * 0.3); M.glassC.envMapIntensity = M.glassI.envMapIntensity = glass.envMapIntensity; if (seaMat) seaMat.envMapIntensity = glass.envMapIntensity * 0.75; lampMat.color.set('#cfd2d2').lerp(new T.Color('#ffdca0').multiplyScalar(1.6), U.night.value); poolMat.opacity = U.night.value * 0.5; S.pool.visible = poolMat.opacity > 0.01;
    const mo = state ? Sim.dateOf(state.day).getUTCMonth() : 4, cr = mo >= 8 && mo <= 10 ? '#ffc07a' : mo === 11 || mo <= 1 ? '#b9a99a' : mo <= 3 ? '#e6ff9e' : '#ffffff'; crownMat.color.lerp(new T.Color(cr), Math.min(1, dt));
    grass.color.copy(S.tint).lerp(new T.Color('#f4e2b8'), mo >= 9 || mo <= 1 ? 0.5 : 0);
    clouds.children.forEach((c) => { c.position.x += dt * c.userData.v; if (c.position.x > 950) c.position.x = -950; c.visible = c.position.distanceToSquared(cam.position) > 230 * 230; }); { const far = S.walk ? 0 : Math.max(0, ctl.d - 200) + ctl.y * 0.6; scene.fog.near = 260 + far; scene.fog.far = 760 + far * 1.2; } clouds.children[0].material.emissiveIntensity = 0.5 * (1 - n * 0.93) * (1 - L.gloom * 0.5); clouds.children[0].material.color.copy(L.hor).lerp(new T.Color('#ffffff'), 0.7 * (1 - n)).multiplyScalar(1 - L.gloom * 0.3 - n * 0.35);
    HU.h.value.copy(L.hor); HU.l.value.copy(L.c).lerp(L.h, 0.45).multiplyScalar(lerp(1.05, 0.16, n) * (1 - L.gloom * 0.35)); HU.k.value = lerp(0.34, 0.5, L.gloom);
    const tx = S.walk ? wk.x : ctl.x, tz = S.walk ? wk.z : ctl.z, ext = S.walk ? 45 : clamp(ctl.d * 0.8, 45, 150), c = sun.shadow.camera;
    if (Math.abs(c.right - ext) > 4) { c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); }
    const st = ext * 2 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(tx / st) * st, 0, Math.round(tz / st) * st); sun.position.copy(sun.target.position).addScaledVector(L.dir, 230); sun.target.updateMatrixWorld();
    const wet = w === 'deszcz' || w === 'burza'; rain.visible = wet && !S.calm; snow.visible = w === 'snieg' && !S.calm;
    [rain, snow].forEach((q, j) => { if (!q.visible) return; q.userData.o = (q.userData.o + dt * (j ? 5 : 48)) % 45; q.position.set(S.walk ? wk.x : cam.position.x * 0.45 + ctl.x * 0.55, -q.userData.o, S.walk ? wk.z : cam.position.z * 0.45 + ctl.z * 0.55); });
  }

  // ---------- baza firmy ----------
  let hq = null, hqSig = '', hqSt = {}, hqPk = null;
  function buildHQ(s) {
    const st = Object.keys(MAT).map((k) => Math.min(5, Math.ceil(s.stock[k] / 14)));
    const parked = s.mach.filter((m) => !m.site).map((m) => m.k);
    // zapasy i zaparkowany sprzęt zmieniają się co chwilę, więc wymieniamy tylko je, a nie całą bazę
    const sig = JSON.stringify([s.upg, s.name]); if (sig === hqSig) { stock(s, st); park(parked); return; } hqSig = sig; hqSt = {}; hqPk = null;
    if (hq) dispose(hq); hq = grp(scene); hq.position.set(BASE.x, 0, BASE.z);
    const g = new G(), u = s.upg, AC = '#f7c600', L = [], P2 = Math.PI / 2;
    g.quad([-28, 0.01, 28], [28, 0.01, 28], [28, 0.01, -28], [-28, 0.01, -28], '#8e8c86'); g.box(-14, 0, 15, 20, 0.06, 17, '#9d9a92'); for (let i = 0; i < 4; i++) g.box(-24.5 + i * 5, 0.06, 23, 0.14, 0.02, 5.4, '#f2f0ea'); hq.add(g.mesh());
    for (let i = 0; i < 14; i++) { const q = -26 + i * 4; if (q < 2 || q > 13) L.push(['baza_plot', q, 0, 27.6, 0]); L.push(['baza_plot', q, 0, -27.6, Math.PI], ['baza_plot', 27.6, 0, q, P2], ['baza_plot', -27.6, 0, q, -P2]); }
    L.push(['baza_brama', 8, 0, 27.4, 0], ['baza_drobne', 14, 0, 14, 0]);
    [[-22, 23, '#b5342b', 'auto_sedan'], [-17, 23, '#d9d7d0', 'auto_kombi'], [-12, 23, '#2c5f9e', 'auto_hatch']].forEach((q) => L.push([q[3], q[0], 0.06, q[1], P2, 1, [q[2]]]));
    [[-25.4, 8, 'drzewo_a'], [-25.4, 14, 'swierk'], [-25.4, 19, 'drzewo_b'], [24.6, 24, 'drzewo_a']].forEach((q) => L.push([q[2], q[0], 0, q[1], q[1], 1]));
    // biuro rośnie z poziomem
    const ox = -17, oz = 14, y = 3.3 * (1 + u.biuro); L.push(['baza_parter', ox, 0.06, oz]); for (let f = 1; f <= u.biuro; f++) L.push(['baza_pietro', ox, 0.06 + f * 3.3, oz]); L.push(['baza_dach', ox, 0.06 + y, oz]);
    const sg = M.sign(s.name.toUpperCase(), 10.5, 1.5, AC, '#17181a'); sg.position.set(ox, y + 1.75, oz + 4.4); hq.add(sg);
    // magazyn: segmenty i wysokość z poziomem
    const n = 2 + Math.min(3, Math.ceil(u.magazyn / 2)), hy = 1 + u.magazyn * 0.05, mw = n * 5.2, mx = -26.4 + mw / 2; for (let i = 0; i < n; i++) L.push(['baza_mag', -26.4 + 2.6 + i * 5.2, 0, -19, 0, [1, hy, 1]]); L.push(['baza_mag_szczyt', -26.4 + mw, 0, -19, 0, [1, hy, 1]], ['baza_mag_szczyt', -26.4, 0, -19, Math.PI, [1, hy, 1]]);
    // kontenery socjalne, warsztat
    for (let i = 0; i <= u.socjal; i++) L.push(['baza_kontener', 22.8, Math.floor(i / 3) * 2.64, -22 + (i % 3) * 6, 0, 1, [i % 2 ? '#4d9be0' : '#f2f0ea']]);
    if (u.warsztat) L.push(['baza_warsztat', 21.6, 0, 4]);
    hqX = mx + mw / 2 > -1 ? 2.4 : 0; hq.add(M.kit(L)); stock(s, st); park(parked);
  }
  // zapasy na placu
  let hqX = 0;
  function stock(s, st) {
    const X0 = [1.5, 5.4, 9.2, 1.5, 5.4, 9.2, 13], Z0 = [-22, -21, -21, -13.4, -13.4, -13.4, -21], fx = hqX, nm = { beton: 'zapas_beton', stal: 'zapas_stal', cegla: 'paleta', drewno: 'zapas_drewno', dach: 'zapas_dach', inst: 'zapas_okna', wyk: 'zapas_wyk' };
    Object.keys(MAT).forEach((k, i) => { if (hqSt[k] && hqSt[k].n === st[i]) return; if (hqSt[k] && hqSt[k].o) dispose(hqSt[k].o); const L = [], x = X0[i] + fx, z = Z0[i]; hqSt[k] = { n: st[i], o: null }; if (k === 'beton') { for (let q = 0; q < Math.ceil(st[i] / 2); q++) L.push([nm[k], x, 0, z + q * 2.7]); } const big = k === 'stal' || k === 'drewno'; if (k !== 'beton') for (let q = 0; q < st[i]; q++) L.push([nm[k], x + (big ? 0 : (q % 2) * 1.6 - 0.5), big ? q * (k === 'stal' ? 0.52 : 0.02) + (k === 'drewno' ? Math.floor(q / 2) * 1.3 : 0) : 0, z + (big ? (k === 'drewno' ? (q % 2) * 0 : 0) : Math.floor(q / 2) * 1.7), k === 'drewno' && q % 2 ? 0.03 : 0]); if (L.length) hq.add(hqSt[k].o = M.kit(L)); });
  }
  function park(parked) {
    const sg = parked.slice(0, 8).join(); if (hqPk && hqPk.sg === sg) return; if (hqPk) dispose(hqPk.o); hqPk = { sg, o: grp(hq) };
    const mk = { koparka: () => M.excavator(), pompa: () => M.mixer(), tir: () => M.truck('#2c6fb0', 'flat'), zuraw: () => { const q = new G(), r = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -Math.PI / 2), one = new T.Vector3(1, 1, 1); for (let k = 0; k < 3; k++) for (let i = 0; i < 4; i++) M.putM(q, 'zuraw', 'seg', 's', new T.Matrix4().compose(new T.Vector3(-4 + i * 2, k < 2 ? 0.8 : 2.5, k < 2 ? k * 1.8 - 0.9 : 0), r, one)); return q.mesh(); }, ruszt: () => M.kit(Array.from({ length: 12 }, (x, i) => ['rusztowanie', (i % 2) * 2.7 - 1.35, Math.floor(i / 2) * 0.26, 0, 0, [1, 0.12, 1]])) };
    parked.slice(0, 8).forEach((k, i) => { const m = mk[k](); m.position.set(-4 + (i % 4) * 6.4, 0, 3 + Math.floor(i / 4) * 9); m.rotation.y = -Math.PI / 2; if (m.userData.anim) m.userData.anim(m.userData, 0, false); hqPk.o.add(m); });
  }

  // brygadzista ma niebieską kamizelkę i biały kask; postać to same dane, rysuje ją wspólna brygada (drawCrew)
  const CC = {}, colOf = (h) => CC[h] || (CC[h] = new T.Color(h)), limb = () => ({ rotation: { z: 0 } });
  const man = (w, i) => ({ position: new T.Vector3(), rotation: { y: 0 }, a: colOf(w.fore ? '#2c6fb0' : i % 3 ? '#e8601f' : '#d7df2a'), b: colOf(w.fore ? '#ffffff' : TRADE[w.trade].c), userData: { al: limb(), ar: limb(), ll: limb(), lr: limb() } });
  const withFore = (p, L) => (!p.firm && Sim.foreAt(state, p) ? [{ fore: 1, trade: 'fore' }].concat(L) : L);

  // ---------- plac budowy ----------
  const FH = { willa: 3.1, kamienica: 3.4, szkola: 3.5, blok: 2.95, szpital: 3.4, biurowiec: 3.6, wiezowiec: 3.6, remiza: 3.9, hotel: 3.2, parking: 3, apartamentowiec: 3.1, galeria: 5, kampus: 3.6, rezydencja: 3.1, drapacz: 3.5, szeregowiec: 2.95, komisariat: 3.5, kino: 4.4, muzeum: 4.4, panorama: 3.1, finanse: 3.5 };
  class Site {
    constructor(p) {
      this.p = p; this.o = grp(scene); const q = PLOT[p.plot]; this.o.position.set(q.x, 0, q.z); this.o.rotation.y = q.ry;
      this.b = M.building(p.type, p.vr); this.st = {}; this.drop = []; this.men = []; this.mach = {}; this.sig = ''; this.R = rng(p.id);
      const b = this.b, w = b.W + 2.4, d = Math.min(26, b.D + 2.4); this.pw = w; this.pd = d;
      this.rim = flatShape(28, 28, [{ x: b.cx, z: 0, w, d }], dirt); this.full = flatShape(28, 28, [], dirt); this.full.visible = false; this.o.add(this.rim, this.full);
      this.pit = grp(this.o); const g = new G(), c = '#7d6143', W = w / 2, D = d / 2; [[[-W, 0, -D], [W, 0, -D]], [[W, 0, D], [-W, 0, D]], [[W, 0, -D], [W, 0, D]], [[-W, 0, D], [-W, 0, -D]]].forEach(([a, e]) => g.quad([a[0], -1, a[2]], [e[0], -1, e[2]], [e[0], 0, e[2]], [a[0], 0, a[2]], c)); g.quad([-W, -1, D], [W, -1, D], [W, -1, -D], [-W, -1, -D], '#8a6c4a'); this.pit.add(g.mesh(solid, false)); this.pit.position.x = b.cx;
      this.props = M.siteProps(this.R); this.o.add(this.props);
      const t = M.sign((p.own ? _('WŁASNA INWESTYCJA') : _('TABLICA BUDOWY')) + '\n' + TYPE[p.type].n + '\n' + _f('Wykonawca: {0}', p.firm || state.name), 2.9, 1.7, p.firm ? '#e9e7e0' : '#f7c600', '#17181a'); t.position.set(11.75, 2.1, 13.3); this.o.add(t);
      if (p.old) { this.old = M.finished(p.old.type, p.old.vr); this.o.add(this.old); }
      this.update(0, true);
    }
    stage(k) { return this.p.stages.find((x) => x.k === k); }
    update(dt, first) {
      const p = this.p, act = Sim.activeStages(p), cur = act.length ? p.stages[act[0]].k : 'wyk', run = !p.block, zi = this.stage('ziemne').done, fu = this.stage('fund').done, ko = this.stage('konstr').done;
      if (this.old) { const r = this.stage('rozb'); if (!r || r.done >= 1) { dispose(this.old); this.old = null; } else { this.old.scale.y = 1 - r.done * 0.96; this.old.rotation.z = Math.sin(r.done * 9) * 0.012; } }
      const open = zi > 0.01 && ko < 0.02; this.rim.visible = open; this.full.visible = !open; this.pit.visible = open; this.pit.scale.y = Math.max(0.05, this.b.deep * Math.min(1, zi * 1.02));
      for (const s of p.stages) {
        if (s.done <= 0 || s.k === 'rozb') continue;
        const v = this.st[s.k] || (this.st[s.k] = { m: {}, g: grp(this.o), full: false });
        if (v.full) continue;
        const all = this.b.steps.filter((x) => x.st === s.k);
        if (s.done >= 1) {
          dispose(v.g); v.g = grp(this.o); v.full = true; this.drop = this.drop.filter((d) => d.k !== s.k);
          const rd = all.filter((x) => !x.raw), a = M.joined(rd.map((x) => x.s)), b = M.joined(rd.map((x) => x.g), glass, false); if (a) v.g.add(a); if (b) v.g.add(b); this.b.signs.forEach((q) => { if (q.st === s.k) v.g.add(M.signMesh(q)); });
        } else {
          all.forEach((x, i) => { if (v.m[i] || s.done < x.at + 0.004) return; const g = v.m[i] = grp(v.g); if (!x.s.empty) g.add(x.s.mesh()); if (!x.g.empty) g.add(x.g.mesh(glass, false)); if (!first) { g.position.y = 2.4; this.drop.push({ g, t: 0, k: s.k }); } });
          this.b.signs.forEach((q, i) => { if (q.st === s.k && s.done > q.at && !v.m['s' + i]) v.g.add(v.m['s' + i] = M.signMesh(q)); });
        }
      }
      this.drop = this.drop.filter((d) => { d.t = Math.min(1, d.t + dt * 2.6); const e = 1 - d.t; d.g.position.y = 2.4 * e * e * e; if (d.t >= 1) { puff(this.o, (this.R() - 0.5) * this.b.W, 0.4, this.b.D / 2, 3); return false; } return true; });
      // rekwizyty etapu
      const sg = cur; if (sg !== this.ps) { this.ps = sg; if (this.pl) dispose(this.pl); this.pl = M.pile(cur, TYPE[p.type].cap > 10); if (this.pl) this.o.add(this.pl); }
      const wy = this.stage('wyk').done, sc = TYPE[p.type].scaffold && wy > 0.005 && wy < 0.8; if (sc && !this.sc) { const h = { kamienica: 14, szkola: 11, blok: 21, szpital: 20.5, dom: 4.4, willa: 6.4, przedszkole: 4.4, hotel: 20, szeregowiec: 7, restauracja: 4.6, komisariat: 8, kosciol: 8, muzeum: 10 }[p.type]; this.sc = M.scaffold(this.b.W, this.b.D, h); this.sc.position.x = this.b.cx; this.o.add(this.sc); } else if (!sc && this.sc) { dispose(this.sc); this.sc = null; }
      if (wy > 0.82 && this.props) { dispose(this.props); this.props = null; if (this.pl) { dispose(this.pl); this.pl = null; } this.full.material = grass; }
      // sprzęt
      const want = { koparka: 0, pompa: 0, zuraw: 0 }; (p.machs || []).forEach((k) => { if (k in want) want[k] = 1; });
      for (const k in want) {
        if (want[k] && !this.mach[k]) {
          const m = this.mach[k] = k === 'koparka' ? M.excavator() : k === 'pompa' ? M.mixer() : M.crane(Math.max(14, this.b.H + 9));
          if (k === 'koparka') { m.position.set(this.b.cx + this.b.W / 2 + 0.2, 0, this.b.D / 2 + 3.4); m.rotation.y = Math.PI * 0.86; m.position.x = Math.min(8, m.position.x); }
          if (k === 'pompa') { m.position.set(-2, 0, Math.min(11.6, this.b.D / 2 + 3.6)); m.rotation.y = Math.PI; m.scale.setScalar(0.95); }
          if (k === 'zuraw') { m.position.set(-11.6, 0, -8.6 + (this.b.D > 18 ? -3 : 0)); m.scale.setScalar(this.b.W > 19 ? 0.95 : 1); m.userData.base0 = 0.62; m.userData.sweep = -1.25; }
          this.o.add(m);
        } else if (!want[k] && this.mach[k]) { dispose(this.mach[k]); delete this.mach[k]; }
        const m = this.mach[k]; if (m) { if (k === 'zuraw') m.userData.tgt = ko * this.b.H; if (k === 'pompa') m.userData.p.visible = fu > 0.3; m.userData.anim(m.userData, dt * S.speed, run); }
      }
      if (run && S.speed && cur === 'ziemne' && Math.random() < dt * 5) puff(this.o, (Math.random() - 0.5) * this.b.W, 0, (Math.random() - 0.3) * this.b.D, 1);
      // ludzie
      const crew = p.firm ? Array.from({ length: p.men }, (x, i) => ({ trade: i % 3 ? STAGE[cur].trade : 'ziemia' })) : withFore(p, state.workers.filter((w) => w.site === p.id && !w.sick).slice(0, 11)), sig = crew.map((w) => w.trade).join();
      if (sig !== this.sig) { this.sig = sig; this.men = crew.map((w, i) => { const o = man(w, i); const m = { o, x: (this.R() - 0.5) * 22, z: 9 + this.R() * 3, y: 0, w: 0, ph: this.R() * 6, up: false }; o.position.set(m.x, 0, m.z); this.aim(m); return m; }); }
      const fh = FH[p.type] || (TYPE[p.type].wie && 3.5), top = fh ? Math.floor(Math.min(0.999, ko) * TYPE[p.type].floors + 0.22) * fh + 0.15 : 0.15;
      this.men.forEach((m) => {
        const u = m.o.userData, sp = run ? Math.max(0.4, Math.min(1.6, S.speed * 0.8)) : S.speed ? 0.5 : 0; m.ph += dt * 8 * sp;
        if (m.w > 0) { m.w -= dt * sp; const h = run ? Math.sin(m.ph * 1.3) : 0; u.ar.rotation.z = 1.2 + h * 0.8; u.al.rotation.z = run ? 0.9 : 0.1; u.ll.rotation.z = u.lr.rotation.z = 0; if (m.w <= 0) this.aim(m); }
        else { const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz), v = 2 * dt * sp; if (d < 0.3) { m.w = 1.5 + Math.random() * 4; } else { m.x += dx / d * Math.min(d, v); m.z += dz / d * Math.min(d, v); m.o.rotation.y = Math.atan2(-dz, dx); const s = Math.sin(m.ph) * 0.6; u.ll.rotation.z = s; u.lr.rotation.z = -s; u.al.rotation.z = -s * 0.8; u.ar.rotation.z = s * 0.5 + 0.15; } }
        const inX = Math.abs(m.x - this.b.cx) < this.b.W / 2, inZ = Math.abs(m.z) < this.b.D / 2, pitY = open && Math.abs(m.x - this.b.cx) < this.pw / 2 && Math.abs(m.z) < this.pd / 2 ? -this.pit.scale.y * (fu > 0.85 ? 0 : 1) : 0;
        m.o.position.set(m.x, inX && inZ && !open ? (ko < 1 || cur === 'dach' ? top : 0.15) : pitY, m.z);
      });
      return run;
    }
    aim(m) { const b = this.b, r = Math.random; if (r() < 0.5) { m.tx = b.cx + (r() - 0.5) * (b.W - 1.6); m.tz = (r() - 0.5) * (b.D - 1.6); } else { const s = r() < 0.5 ? 1 : -1; if (r() < 0.6) { m.tx = b.cx + (r() - 0.5) * b.W; m.tz = s * Math.min(12.4, b.D / 2 + 1.2 + r() * 2); } else { m.tx = clamp(b.cx + s * (b.W / 2 + 1 + r()), -12.6, 12.6); m.tz = (r() - 0.5) * b.D; } } }
    kill() { dispose(this.o); }
  }

  // ---------- wielka inwestycja: model z Blendera odsłaniany od dołu ----------
  const clipMat = (m, planes) => { const c = m.clone(); if (m.onBeforeCompile) c.onBeforeCompile = m.onBeforeCompile; c.clippingPlanes = planes; c.clipShadows = true; c.side = T.DoubleSide; return c; };
  class MegaSite {
    constructor(p) {
      this.p = p; const q = PLOT[p.plot]; this.o = grp(scene); this.o.position.set(q.x, 0, q.z); this.o.rotation.y = q.ry; this.R = rng(p.id); this.men = []; this.sig = ''; this.cr = [];
      const gr = flatShape(118, 104, [], dirt); gr.position.y = -0.02; this.o.add(gr);
      const g = new G(), W = 57, D = 50;
      for (let x = -W; x < W - 1; x += 2.3) { const c = Math.round((x + W) / 2.3) % 4 === 1 ? '#e8541f' : '#d5d8d8'; if (Math.abs(x + 1.15) > 9) g.box(x + 1.15, 0.25, D, 2.2, 1.6, 0.05, c, { p: 3 }); g.box(x + 1.15, 0.25, -D, 2.2, 1.6, 0.05, c, { p: 3 }); }
      for (let z = -D; z < D - 1; z += 2.3) [-W, W].forEach((x) => g.box(x, 0.25, z + 1.15, 0.05, 1.6, 2.2, '#d5d8d8', { p: 3 }));
      if (M.has('kontener')) { [-42, -36.6, -31.2].forEach((x) => M.put(g, 'kontener', 'body', x, 0, 44, 0)); M.put(g, 'toaleta', 'body', -26.5, 0, 44.5, 0); for (let i = 0; i < 12; i++) M.put(g, 'paleta', 'body', 30 + (i % 4) * 1.6, 0, 40 + ((i / 4) | 0) * 1.6, 0); }
      g.box(13.4, 0, D + 0.4, 0.15, 4.6, 0.15, '#8d9194'); g.box(18.6, 0, D + 0.4, 0.15, 4.6, 0.15, '#8d9194'); this.o.add(g.mesh());
      const t = M.sign(_('WIELKA INWESTYCJA') + '\n' + TYPE[p.type].n + '\n' + _f('Wykonawca: {0}', p.firm || state.name), 5.2, 3, p.firm ? '#e9e7e0' : '#f7c600', '#17181a'); t.position.set(16, 3.1, D + 0.5); this.o.add(t);
      this.pl = [new T.Plane(new T.Vector3(0, -1, 0), 0)];
      this.mats = { s: clipMat(M.solid, this.pl), g: clipMat(M.glass, this.pl), l: clipMat(M.lightMat, this.pl) };
      this.model = M.asset(p.type, { mats: this.mats, lit: 0 }); this.o.add(this.model);
      this.H = new T.Box3().setFromObject(this.model).max.y; this.b = { H: this.H, W: 100, D: 90, cx: 0 };
      const ch = Math.min(72, Math.max(32, this.H * 0.55 + 14));
      [[-46, -38, 0.5], [44, -32, 2.6], [-2, 34, -1.6]].forEach(([x, z, a]) => { const c = M.crane(ch); c.position.set(x, 0, z); c.userData.base0 = a; c.userData.sweep = 1.4; this.o.add(c); this.cr.push(c); });
      this.update(0);
    }
    update(dt) {
      const p = this.p, pr = p.firm ? Sim.progOf(p) : Sim.projProgress(p), run = !p.block, f = clamp((pr - 0.1) / 0.8, 0, 1);
      this.pl[0].constant = f >= 1 ? 1e4 : 0.06 + f * (this.H + 0.5); this.model.visible = f > 0.002;
      this.cr.forEach((c) => { c.visible = pr < 0.93; if (c.visible) { c.userData.tgt = Math.min(f * this.H, c.userData.H - 8); c.userData.anim(c.userData, dt * S.speed, run); } });
      const crew = p.firm ? Array.from({ length: p.men }, () => ({ trade: 'mur' })) : withFore(p, state.workers.filter((w) => w.site === p.id && !w.sick).slice(0, 16)), sig = crew.map((w) => w.trade).join();
      if (sig !== this.sig) { this.sig = sig; this.men = crew.map((w, i) => { const o = man(w, i); const m = { o, x: (this.R() - 0.5) * 90, z: (this.R() - 0.5) * 80, ph: this.R() * 6, w: 0 }; o.position.set(m.x, 0, m.z); this.aim(m); return m; }); }
      const sp = run ? Math.max(0.4, Math.min(1.6, S.speed * 0.8)) : S.speed ? 0.5 : 0;
      this.men.forEach((m) => {
        const u = m.o.userData; m.ph += dt * 8 * sp;
        if (m.w > 0) { m.w -= dt * sp; u.ar.rotation.z = 1.2 + (run ? Math.sin(m.ph * 1.3) * 0.8 : 0); u.ll.rotation.z = u.lr.rotation.z = 0; if (m.w <= 0) this.aim(m); }
        else { const dx = m.tx - m.x, dz = m.tz - m.z, d = Math.hypot(dx, dz), v = 2 * dt * sp; if (d < 0.3) m.w = 1.5 + Math.random() * 4; else { m.x += dx / d * Math.min(d, v); m.z += dz / d * Math.min(d, v); m.o.rotation.y = Math.atan2(-dz, dx); const s = Math.sin(m.ph) * 0.6; u.ll.rotation.z = s; u.lr.rotation.z = -s; u.al.rotation.z = -s * 0.8; u.ar.rotation.z = s * 0.5 + 0.15; } }
        m.o.position.set(m.x, 0, m.z);
      });
      if (run && S.speed && pr < 0.18 && Math.random() < dt * 6) puff(this.o, (Math.random() - 0.5) * 90, 0, (Math.random() - 0.5) * 70, 2);
      return run;
    }
    aim(m) { m.tx = (Math.random() - 0.5) * 104; m.tz = (Math.random() - 0.5) * 90; }
    kill() { dispose(this.o); Object.values(this.mats).forEach((m) => m.dispose()); }
  }

  // Shader „odsłanianego” modelu wielkiej inwestycji kompilował się dopiero przy starcie jej budowy i zatrzymywał grę na ułamek sekundy.
  // Rysujemy więc raz maleńki trójkąt pod ziemią na starcie, a materiały zostawiamy, żeby shader nie zniknął z końcem budowy.
  let warm = null;
  function warmUp() {
    warm = grp(scene); warm.userData.n = 3; const pl = [new T.Plane(new T.Vector3(0, -1, 0), 1e4)], g = new G(); g.tri([0, -60, 0], [0.01, -60, 0], [0, -60, 0.01], '#777777'); const ge = g.geo();
    [M.solid, M.glass, M.lightMat].forEach((m) => { const q = new T.Mesh(ge, clipMat(m, pl)); warm.add(q); });
    Life.warm(ge).forEach((q) => warm.add(q)); warm.children.forEach((q, i) => { q.frustumCulled = false; q.castShadow = i % 4 === 0; q.receiveShadow = true; });
  }

  // ---------- kurz i konfetti ----------
  function initPuffs() {
    const n = 420, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3), 3));
    const m = new T.Points(g, new T.PointsMaterial({ size: 0.9, vertexColors: true, transparent: true, opacity: 0.75, map: glow(), depthWrite: false, alphaTest: 0.02 })); m.frustumCulled = false; scene.add(m);
    puffs = { m, n, i: 0, a: Array.from({ length: n }, () => ({ l: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, g: 0 })) };
  }
  const CF = ['#f7c600', '#d4213d', '#2c6fb0', '#1f8f6a', '#ffffff'];
  function emitP(x, y, z, v, c, l, g) { const p = puffs.a[puffs.i], i = puffs.i; puffs.i = (i + 1) % puffs.n; Object.assign(p, { x, y, z, vx: v[0], vy: v[1], vz: v[2], l, g }); const q = new T.Color(c), a = puffs.m.geometry.attributes.color; a.setXYZ(i, q.r, q.g, q.b); a.needsUpdate = true; }
  function puff(o, x, y, z, n) { const v = o.localToWorld(new T.Vector3(x, y, z)); for (let i = 0; i < n; i++) emitP(v.x + Math.random() - 0.5, v.y + 0.2, v.z + Math.random() - 0.5, [Math.random() - 0.5, 0.6 + Math.random(), Math.random() - 0.5], '#cdb99a', 0.9, 0); }
  function confetti(i, h) { const q = typeof i === 'object' ? i : PLOT[i]; for (let k = 0; k < 150; k++) { const a = Math.random() * 6.28, s = 3 + Math.random() * 7; emitP(q.x, Math.min(h || 8, 60) * 0.8, q.z, [Math.cos(a) * s, 6 + Math.random() * 9, Math.sin(a) * s], CF[k % 5], 3 + Math.random(), 9); } }
  function tickPuffs(dt) { const a = puffs.m.geometry.attributes.position; puffs.a.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; const d = p.g ? Math.max(0, 1 - dt * 1.2) : 1; p.vx *= d; p.vz *= d; if (p.vy < -3) p.vy = -3; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.l <= 0) p.y = -99; } a.setXYZ(i, p.x, p.y, p.z); }); a.needsUpdate = true; }

  // ---------- ruch uliczny ----------
  function traffic() {
    const C = ['#b5342b', '#d9d7d0', '#2c5f9e', '#3a3d40', '#e0b13a', '#4d7a5a', '#8d9194']; const R = rng(21);
    const LH = [-105, 105, -35, 35, -105, 105, -175, 175, 105, -105, 35], LV = [-70, 70, 0, -140, 70, -70, 140, 0, 210, -210, 70];
    for (let i = 0; i < 22; i++) { const h = i % 2 === 0, dir = R() < 0.5 ? 1 : -1, o = M.carMesh(C[i % 7]); scene.add(o); const line = h ? LH[(i / 2) | 0] : LV[(i / 2) | 0], lim = (h ? HL(line) : VL(line)) - 6; cars.push({ o, h, dir, line, lim: Math.min(330, lim), u: (R() - 0.5) * 2 * Math.min(330, lim), v: 9 + R() * 4, s: 8, len: 4.4 }); }
    if (M.has('autobus')) [[105, 1], [-70, -1]].forEach(([line, dir], k) => { const o = M.bus(); scene.add(o); cars.push({ o, h: !k, dir, line, lim: 330, u: k * 120 - 60, v: 8.5, s: 8, len: 12.2 }); });
    if (!Life.init({ scene, PLOT, views, S, ctl, wk, cars, emitP, HZ, HL, get cam() { return cam; } })) for (let i = 0; i < 12; i++) { const o = M.person(['#7d5aa6', '#2f6b4c', '#c8476a', '#3a5f8c', '#d8c48f'][i % 5], ['#4a2f20', '#d9b26a', '#1d1d1f'][i % 3], true); scene.add(o); const [x, z] = bc(i % 4, i % 3); peds.push({ o, x, z, u: R() * 232, d: i % 2 ? 1 : -1, ph: i }); }
  }
  function delivery(plot) {
    const line = plot < 0 ? 35 : PLOT[plot].road, stop = plot < 0 ? BASE.x + 8 : PLOT[plot].x, q = cars.filter((c) => c.truck); if (q.length > 5) return;
    const o = M.truck(['#2c6fb0', '#1f7a4c', '#b5342b'][q.length % 3], 'flat'); scene.add(o); const dir = Math.random() < 0.5 ? 1 : -1, lim = Math.min(330, HL(line) - 6); cars.push({ o, h: true, dir, line, lim, u: Math.max(-lim, stop * dir - 150), v: 15, s: 12, stop: stop * dir, wait: 2.6, truck: true, len: 9 });
  }
  function tickTraffic(dt) {
    for (let i = cars.length - 1; i >= 0; i--) {
      const c = cars[i]; let tv = c.v;
      for (const d of cars) { if (d === c || d.h !== c.h || d.line !== c.line || d.dir !== c.dir) continue; const g = d.u - c.u - (d.len + c.len) / 2; if (g > -2 && g < 9) tv = Math.min(tv, Math.max(0, (g - 2.5) * 1.6)); }
      if (!c.h) for (const z of HZ) { const g = z * c.dir - c.u; if (g > 7.5 && g < 15 && cars.some((d) => d.h && d.line === z && Math.abs(d.u * d.dir - c.line) < 20 && (c.line - d.u * d.dir) * d.dir > -7)) tv = Math.min(tv, (g - 8.5) * 2); }
      if (Dary.on()) { const v = c.h ? Math.abs(c.line) !== 175 : Math.abs(c.line) !== 210; if (v) for (let g = c.len / 2 + 2; g < c.len / 2 + 12; g += 4) { const w = (c.u + g) * c.dir; if (Dary.tramAt(c.h ? w : c.line, c.h ? c.line : w, 5)) { tv = Math.min(tv, Math.max(0, (g - c.len / 2 - 2) * 0.9)); break; } } }
      if (c.truck && c.wait > 0) { const g = c.stop - c.u; if (g < 24) tv = Math.min(tv, Math.max(0, g * 0.8)); if (g < 0.8) { c.wait -= dt; tv = 0; } }
      c.s += clamp(tv - c.s, -22 * dt, 6 * dt); if (c.s < 0) c.s = 0; c.u += c.s * dt;
      const lim = c.lim || 330; if (c.u > lim) { if (c.truck) { dispose(c.o); cars.splice(i, 1); continue; } c.u = -lim; }
      const off = 2.5 * c.dir; if (c.h) { c.o.position.set(c.u * c.dir, 0, c.line + off); c.o.rotation.y = c.dir > 0 ? 0 : Math.PI; } else { c.o.position.set(c.line - off, 0, c.u * c.dir); c.o.rotation.y = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
    }
    peds.forEach((p) => { p.u = (p.u + p.d * dt * 1.3 + 232) % 232; const s = Math.floor(p.u / 58), k = p.u % 58 - 29; const q = [[k, -29, 0], [29, k, -Math.PI / 2], [-k, 29, Math.PI], [-29, -k, Math.PI / 2]][s]; p.o.position.set(p.x + q[0], 0.14, p.z + q[1]); p.o.rotation.y = q[2] + (p.d < 0 ? Math.PI : 0); p.ph += dt * 6; const a = Math.sin(p.ph) * 0.5, u = p.o.userData; u.ll.rotation.z = a; u.lr.rotation.z = -a; u.al.rotation.z = -a; u.ar.rotation.z = a; u.ar.children[1].visible = false; });
  }

  // ---------- kopie: budynki, trawniki i robotnicy ----------
  // Budynki jednego typu to jedna bryła rysowana wiele razy. Co klatkę wybieramy kopie widoczne w kamerze i osobno te,
  // które rzucają cień w kadr, więc poza ekranem nic się nie rysuje.
  const town = {}, fr = new T.Frustum(), frS = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere();
  let castG = null;
  function copies(geo, mat, cap, parent) { const m = new T.InstancedMesh(geo, mat, cap); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.matrixAutoUpdate = false; (parent || scene).add(m); return m; }
  class Town {
    constructor(g) { this.g = g; this.L = []; this.cap = 0; this.dirty = true; this.see = new Uint8Array(0); }
    room() {
      if (this.L.length <= this.cap) return; this.drop(); const n = this.cap = Math.ceil(this.L.length * 1.5) + 4; this.see = new Uint8Array(n);
      this.A = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.B = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      this.m = [[this.g.s, M.solidC], [this.g.g, M.glassC]].filter((q) => q[0]).map(([ge, mt]) => { ge.setAttribute('iA', this.A); ge.setAttribute('iB', this.B); return copies(ge, mt, n); });
      if (this.g.s) { this.c = copies(this.g.s, M.solidC, n, castG); this.c.castShadow = true; }
    }
    drop() { (this.m || []).concat(this.c || []).forEach((m) => { m.parent.remove(m); m.dispose(); }); this.m = this.c = null; }
    cull() {
      this.room(); if (!this.m) return; let ch = this.dirty;
      this.L.forEach((q, i) => { sph.center.set(q.x, q.y, q.z); sph.radius = q.r; const k = (fr.intersectsSphere(sph) ? 1 : 0) + (frS.intersectsSphere(sph) ? 2 : 0); if (this.see[i] !== k) { this.see[i] = k; ch = true; } });
      if (!ch) return; this.dirty = false; let n = 0, c = 0;
      this.L.forEach((q, i) => {
        if (this.see[i] & 1) { this.m.forEach((m) => q.m.toArray(m.instanceMatrix.array, n * 16)); this.A.array.set(q.A, n * 4); this.B.array.set(q.B, n * 4); n++; }
        if (this.c && this.see[i] & 2) q.m.toArray(this.c.instanceMatrix.array, c++ * 16);
      });
      this.m.forEach((m) => { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }); this.A.needsUpdate = this.B.needsUpdate = true; if (this.c) { this.c.count = c; this.c.visible = c > 0; this.c.instanceMatrix.needsUpdate = true; }
    }
  }
  function addCopy(v, q, type, seed) {
    const d = M.copyOf(type, seed); if (!d) return null; const t = town[d.key] || (town[d.key] = new Town(d.g)), bs = (d.g.s || d.g.g).boundingSphere, m = new T.Matrix4().makeRotationY(q.ry).setPosition(q.x, 0, q.z), c = bs.center.clone().applyMatrix4(m);
    v.cp = { m, x: c.x, y: c.y, z: c.z, r: bs.radius + 1, A: [d.a.r, d.a.g, d.a.b, d.sd], B: [d.b.r, d.b.g, d.b.b, d.cr] }; v.tw = t; t.L.push(v.cp); t.dirty = true;
    v.sg = d.signs.map((g) => { const e = sheetOf(g); if (!e) { v.o.add(M.signMesh(g)); return null; } const it = { m: new T.Matrix4().makeRotationY(q.ry + (g.ry || 0)).scale(new T.Vector3(g.w, g.h, 1)).setPosition(new T.Vector3(g.x, g.y, g.z).applyMatrix4(m)), u: e.u, p: e.p }; e.p.L.push(it); e.p.dirty = true; return it; }).filter(Boolean);
    return d.g.body;
  }
  function killView(v) {
    if (v.cp) { v.tw.L.splice(v.tw.L.indexOf(v.cp), 1); v.tw.dirty = true; }
    if (v.sg) v.sg.forEach((g) => { g.p.L.splice(g.p.L.indexOf(g), 1); g.p.dirty = true; });
    if (v.lawn) lawn.dirty = true; if (v.site) v.site.kill(); else dispose(v.o);
  }
  // szyldy: wszystkie napisy na budynkach leżą na kilku wspólnych arkuszach i rysują się razem
  const SH = 2048, sheets = [], onSheet = {}; let blank = null;
  function sheetOf(g) {
    const key = [g.text, g.w, g.h, g.bg, g.fg].join('|'); if (onSheet[key]) return onSheet[key];
    const c = M.signCanvas(g.text, g.w, g.h, g.bg, g.fg), w = c.width + 16, h = c.height + 16, fit = (p) => { if (p.x + w > SH) { p.x = 0; p.y += p.h; p.h = 0; } return p.y + h <= SH; };
    let p = sheets.find(fit);
    if (!p) {
      if (sheets.length >= 8) return null; if (!blank) { blank = document.createElement('canvas'); blank.width = blank.height = SH; }
      const t = new T.CanvasTexture(blank); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; R3.initTexture(t); p = { t, x: 0, y: 0, h: 0, L: [], cap: 0, dirty: true }; sheets.push(p);
    }
    // margines w kolorze tła, żeby z daleka sąsiednie napisy się nie mieszały
    const b = document.createElement('canvas'); b.width = w; b.height = h; const x = b.getContext('2d'); x.fillStyle = g.bg; x.fillRect(0, 0, w, h); x.drawImage(c, 8, 8);
    const src = new T.CanvasTexture(b); R3.copyTextureToTexture(new T.Vector2(p.x, SH - p.y - h), src, p.t);
    const e = onSheet[key] = { p, u: [(p.x + 8) / SH, 1 - (p.y + 8 + c.height) / SH, c.width / SH, c.height / SH] }; p.x += w; p.h = Math.max(p.h, h); return e;
  }
  function drawSigns() {
    sheets.forEach((p) => {
      if (!p.dirty) return; p.dirty = false; const n = p.L.length;
      if (n > p.cap) { if (p.m) { scene.remove(p.m); p.m.dispose(); p.m.geometry.dispose(); } p.cap = Math.ceil(n * 1.5) + 8; const g = new T.PlaneGeometry(1, 1); p.U = new T.InstancedBufferAttribute(new Float32Array(p.cap * 4), 4); g.setAttribute('iU', p.U); p.mat = p.mat || M.sheetMat(p.t); p.m = copies(g, p.mat, p.cap); p.m.receiveShadow = false; }
      if (!p.m) return; p.L.forEach((q, i) => { q.m.toArray(p.m.instanceMatrix.array, i * 16); p.U.array.set(q.u, i * 4); }); p.m.count = n; p.m.visible = n > 0; p.m.instanceMatrix.needsUpdate = p.U.needsUpdate = true;
    });
  }
  // nowe miasto albo wczytany zapis: arkusze zapełniamy od początku
  function clearSheets() { sheets.forEach((p) => { p.x = p.y = p.h = 0; p.L.length = 0; p.dirty = true; }); for (const k in onSheet) delete onSheet[k]; }
  // trawniki pod działkami w jednym rysowaniu
  const lawn = { m: null, dirty: true };
  function drawLawn() {
    if (!lawn.m) { const g = flatShape(28, 28, [], grass).geometry; const gi = M.twin(grass); gi.customProgramCacheKey = grass.customProgramCacheKey; gi.color = grass.color; /* ten sam kolor, zmienia się z porą roku */ lawn.m = copies(g, gi, PLOT.length); }
    if (!lawn.dirty) return; lawn.dirty = false; let n = 0;
    views.forEach((v, i) => { if (!v || !v.lawn) return; const q = PLOT[i]; lawn.m.setMatrixAt(n++, pm.makeRotationY(q.ry).setPosition(q.x, 0, q.z)); }); lawn.m.count = n; lawn.m.instanceMatrix.needsUpdate = true;
  }
  // wszyscy robotnicy ze wszystkich budów: sześć części ciała, każda w jednym rysowaniu
  const crew = { P: null, cap: 420 };
  function drawCrew() {
    if (!crew.P) { crew.A = new T.InstancedBufferAttribute(new Float32Array(crew.cap * 4), 4); crew.B = new T.InstancedBufferAttribute(new Float32Array(crew.cap * 4), 4); [crew.A, crew.B].forEach((a) => a.setUsage(T.DynamicDrawUsage)); crew.P = (M.crewParts() || []).map((q) => { q.g.setAttribute('iA', crew.A); q.g.setAttribute('iB', crew.B); q.m = copies(q.g, M.solidC, crew.cap); q.m.castShadow = true; q.m.instanceMatrix.setUsage(T.DynamicDrawUsage); q.k = q.n === 'tool' ? 'ar' : q.n; return q; }); }
    let n = 0;
    views.forEach((v, i) => {
      if (!v || !v.site || !v.site.men.length) return; const q = PLOT[i], c = Math.cos(q.ry), s = Math.sin(q.ry); sph.center.set(q.x, 5, q.z); sph.radius = (q.r ? 85 : 24) + v.h; if (!fr.intersectsSphere(sph) && !frS.intersectsSphere(sph)) return;
      v.site.men.forEach(({ o }) => {
        if (n >= crew.cap) return; const p = o.position, x = q.x + p.x * c + p.z * s, z = q.z + p.z * c - p.x * s, yw = q.ry + o.rotation.y, cy = Math.cos(yw), sy = Math.sin(yw), j = n * 4;
        for (const t of crew.P) {
          const e = t.m.instanceMatrix.array, k = n * 16, l = o.userData[t.k], a = l ? l.rotation.z : 0, ca = Math.cos(a), sa = Math.sin(a);
          e[k] = ca * cy; e[k + 1] = sa; e[k + 2] = -ca * sy; e[k + 3] = 0; e[k + 4] = -sa * cy; e[k + 5] = ca; e[k + 6] = sa * sy; e[k + 7] = 0; e[k + 8] = sy; e[k + 9] = 0; e[k + 10] = cy; e[k + 11] = 0;
          e[k + 12] = x + t.o[0] * cy + t.o[2] * sy; e[k + 13] = p.y + t.o[1]; e[k + 14] = z + t.o[2] * cy - t.o[0] * sy; e[k + 15] = 1;
        }
        const A = crew.A.array, B = crew.B.array; A[j] = o.a.r; A[j + 1] = o.a.g; A[j + 2] = o.a.b; B[j] = o.b.r; B[j + 1] = o.b.g; B[j + 2] = o.b.b; n++;
      });
    });
    const part = (a) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
    crew.P.forEach((q) => { q.m.count = n; q.m.visible = n > 0; if (n) part(q.m.instanceMatrix); }); if (n) { part(crew.A); part(crew.B); }
  }
  function drawCopies() {
    fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const c = sun.shadow.camera; c.position.copy(sun.position); c.lookAt(sun.target.position); c.updateMatrixWorld(); frS.setFromProjectionMatrix(pm.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    for (const k in town) town[k].cull(); drawSigns(); drawLawn(); drawCrew();
  }

  // ---------- synchronizacja ze stanem gry ----------
  function sync(s, dt) {
    setCity(s.city || 'debowiec'); districtState(s.distOpen || 1, !!s.own, s.level >= 7 || !!(s.dary && s.dary.zalew !== undefined));
    const t0 = performance.now();
    s.plots.forEach((pl, i) => {
      const w = views[i]; if (w && !w.site && w.st === pl.st && w.imp === pl.imp && w.land === pl.land && w.ty === pl.type + pl.vr) return;
      const p = pl.st === 'site' ? s.projects.find((x) => x.id === pl.pid) : pl.st === 'rival' ? (s.rivals || []).find((x) => x.id === pl.rid) : null;
      const sig = pl.st === 'site' ? 's' + pl.pid : pl.st === 'rival' ? 'r' + pl.rid : pl.st === 'built' ? 'b' + pl.type + pl.vr + (pl.imp ? Object.keys(pl.imp).sort().join('') : '') : pl.st + (pl.vr || '') + (pl.land ? 'L' : '');
      let v = views[i];
      if (!v || v.sig !== sig) {
        // ulepszenie wielu budynków naraz: przebudowa po kilka na klatkę, do tego czasu widać poprzedni wygląd
        if (v && v.b && pl.st === 'built' && v.ty === pl.type + pl.vr) { if (performance.now() - t0 > 6) return; }
        if (v) killView(v);
        v = views[i] = { sig, h: 5, st: pl.st, id: p ? p.id : 0, ty: pl.type + pl.vr, imp: pl.imp, land: pl.land };
        if (p) { v.site = TYPE[p.type].mega ? new MegaSite(p) : new Site(p); v.h = v.site.b.H; } else {
          const q = PLOT[i]; v.o = grp(scene); v.o.position.set(q.x, 0, q.z); v.o.rotation.y = q.ry;
          if (pl.mega) {
            const pz = flatShape(118, 104, [], grass); pz.position.y = -0.03; v.o.add(pz);
            if (pl.st === 'built') { const b = M.asset(pl.type, { lit: 0.6 }); v.o.add(b); v.b = b; v.h = new T.Box3().setFromObject(b).max.y; }
            else { const g = new G(); [[-57, -50], [57, -50], [-57, 50], [57, 50]].forEach(([x, z]) => { g.box(x, 0, z, 0.25, 1.4, 0.25, '#d4213d'); }); g.box(13.4, 0, 50.4, 0.15, 4.6, 0.15, '#8d9194'); g.box(18.6, 0, 50.4, 0.15, 4.6, 0.15, '#8d9194'); v.o.add(g.mesh()); const t = M.sign(_('TEREN INWESTYCYJNY MIASTA') + '\n' + TYPE[pl.mega].n, 5.2, 2.2, '#f2f0ea', '#17181a'); t.position.set(16, 3.3, 50.5); v.o.add(t); v.h = 5; }
          } else { v.lawn = true; lawn.dirty = true; }
          if (pl.mega) { /* gotowe */ } else if (pl.st === 'built') { const b = addCopy(v, q, pl.type, pl.vr) || M.finished(pl.type, pl.vr); if (!v.cp) v.o.add(b); v.b = b; v.h = b.userData.H; if (pl.imp) v.o.add(extras(b, pl, q.ry)); } else if (pl.st === 'ruin') { if (!addCopy(v, q, 'ruin', pl.vr || 1)) v.o.add(M.finished('ruin', pl.vr || 1)); }
          else if (pl.st !== 'zielen') { const R = rng(i + 3), L = []; for (let k = 0; k < 8; k++) L.push(['krzak', -12 + R() * 24, 0, -12 + R() * 22, R() * 6, 0.6 + R() * 0.7]); L.push(['tabliczka', 10.8, 0, 12]); if (R() < 0.6) L.push([R() < 0.5 ? 'drzewo_a' : 'drzewo_b', -10 + R() * 4, 0, -9, R() * 6, 1 + R() * 0.5]); if (R() < 0.35) L.push(['glaz', 6 + R() * 5, 0, -8 + R() * 6, R() * 6, 0.5]); v.o.add(M.kit(L)); const t = pl.land ? M.sign(_('TWOJA DZIAŁKA'), 2.8, 0.9, '#1f8f6a', '#ffffff') : M.sign(_f('DZIAŁKA {0}', i + 1), 2.8, 0.9, '#f2f0ea', '#17181a'); t.position.set(10.8, 1.6, 12.04); v.o.add(t); }
          // gotowa działka się nie rusza, więc jej macierze liczymy raz (oprócz wielkich obiektów, gdzie jeździ np. pociąg)
          if (!pl.mega) { v.o.updateMatrixWorld(true); v.o.matrixWorldAutoUpdate = false; }
        }
      }
      if (v.site && p) { v.site.p = p; v.site.update(dt); }
    });
    for (let i = s.plots.length; i < views.length; i++) { if (views[i]) killView(views[i]); }
    views.length = Math.min(views.length, s.plots.length);
    for (const k in town) if (!town[k].L.length && k.startsWith('b_t_')) { town[k].drop(); delete town[k]; M.forget(k); }
    buildHQ(s);
  }
  function reset() { S.dn = 0; Life.reset(); Dary.reset(); views.forEach(killView); views.length = 0; clearSheets(); hqSig = ''; for (let i = cars.length - 1; i >= 0; i--) if (cars[i].truck) { dispose(cars[i].o); cars.splice(i, 1); } }

  // ---------- kamera i sterowanie ----------
  const ray = new T.Raycaster(), box = new T.Box3(), hit = new T.Vector3();
  function pick(px, py) {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((px - r.left) / r.width * 2 - 1, -(py - r.top) / r.height * 2 + 1), cam); let best = null, bd = 1e9;
    const tst = (x, z, w, h, id) => { box.min.set(x - w, -1, z - w); box.max.set(x + w, h, z + w); if (ray.ray.intersectBox(box, hit)) { const d = hit.distanceTo(ray.ray.origin); if (d < bd) { bd = d; best = id; } } };
    PLOT.forEach((p, i) => { if (!views[i]) return; const h = views[i].h; tst(p.x, p.z, p.r || 14, 1.5, i); if (p.r) { if (h > 3) tst(p.x, p.z, p.r * 0.55, h, i); return; } if (h > 3) { const b = views[i].site ? views[i].site.b : null, w = b ? Math.min(12, Math.max(b.W, b.D) / 2) : 9; tst(p.x, p.z, w, h, i); } }); tst(BASE.x, BASE.z, 28, 4, 'base'); return best;
  }
  function panBy(dx, dy) { const k = ctl.gd * 0.00135 * (900 / canvas.clientHeight) * 0.78, c = Math.cos(ctl.gyaw), s = Math.sin(ctl.gyaw); dx *= k; dy *= k / Math.max(0.45, Math.sin(ctl.gp)); ctl.gx = clamp(ctl.gx - dx * c - dy * s, -S.bx, S.bx); ctl.gz = clamp(ctl.gz + dx * s - dy * c, -S.bz, S.bz); }
  function input() {
    const pt = new Map(); let moved = 0, last = null, pinch = 0, pang = 0;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    // iOS po przejściu do innej aplikacji nie zawsze zgłasza uniesienie palca. Zapomniany palec sprawiał, że jeden palec
    // zbliżał kamerę, a szczypanie nie działało. Dlatego pierwszy palec na ekranie i wyjście z gry czyszczą listę.
    const drop = () => { pt.clear(); pinch = 0; S.pad = S.lift = 0; };
    addEventListener('blur', drop); document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); });
    canvas.addEventListener('pointerdown', (e) => { if (e.isPrimary) pt.clear(); try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* syntetyczne zdarzenie */ } pt.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); moved = 0; last = null; pinch = 0; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
    canvas.addEventListener('pointermove', (e) => {
      const p = pt.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') S.hv = [e.clientX, e.clientY]; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; if (S.title) return;
      if (S.walk) { wk.yaw -= dx * 0.0045; wk.pitch = clamp(wk.pitch - dy * 0.0035, -1.2, 1.3); return; }
      if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(a.y - b.y, a.x - b.x); if (pinch) { ctl.gd = clamp(ctl.gd * pinch / d, 22, DMAX); let q = an - pang; if (Math.abs(q) < 1) ctl.gyaw += q; ctl.gp = clamp(ctl.gp + dy * 0.0015, 0.16, 1.45); } pinch = d; pang = an; return; }
      if (p.b === 2 || p.b === 1 || e.ctrlKey || e.shiftKey) { ctl.gyaw -= dx * 0.006; ctl.gp = clamp(ctl.gp + dy * 0.005, 0.1, 1.5); } else if (moved > 6) panBy(dx, dy);
    });
    const up = (e) => { const p = pt.get(e.pointerId); if (!p) return; pt.delete(e.pointerId); pinch = 0; if (moved < 8 && p.b === 0 && e.type === 'pointerup' && !S.title && !S.walk && S.onPick) S.onPick(pick(e.clientX, e.clientY)); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { S.hv = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (S.title) return; if (S.walk) { climb(e.deltaY < 0 ? 1 : -1); return; } if (e.shiftKey || e.altKey) { lift(clamp((e.deltaY || e.deltaX) * -0.12, -14, 14)); return; } ctl.gd = clamp(ctl.gd * Math.exp(clamp(e.deltaY, -120, 120) * 0.0013), 22, DMAX); }, { passive: false });
    const typing = () => { const a = document.activeElement; return a && /INPUT|SELECT|TEXTAREA/.test(a.tagName); };
    addEventListener('keydown', (e) => { if (!typing() && !e.ctrlKey && !e.metaKey && !e.altKey) ctl.keys[e.code] = true; }); addEventListener('keyup', (e) => { ctl.keys[e.code] = false; }); addEventListener('blur', () => { ctl.keys = {}; });
  }
  const climb = (d) => { wk.gy = clamp(wk.gy + d * 1.75, 1.75, 240); };
  // podnoszenie kamery: patrzymy na wyższe piętra zamiast na ulicę
  const lift = (d) => { ctl.gy = clamp(ctl.gy + d, 0, YMAX); };
  const lookH = (h) => (h > 24 ? h * 0.45 : 0);
  function moveCam(dt) {
    const k = ctl.keys, f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (S.pad || 0), r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), q = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
    if (S.walk) {
      const v = (k.ShiftLeft || k.ShiftRight ? 13 : 5.5) * dt, s = Math.sin(wk.yaw), c = Math.cos(wk.yaw); wk.x = clamp(wk.x + (-s * f + c * r) * v, -S.bx - 40, S.bx + 40); wk.z = clamp(wk.z + (-c * f - s * r) * v, -S.bz - 40, S.bz + 40); if (q) wk.yaw += q * dt * 1.8; wk.y += (wk.gy - wk.y) * Math.min(1, dt * 5);
      const bob = (f || r) && wk.y < 2 ? Math.sin(performance.now() * 0.011) * 0.045 : 0; cam.position.set(wk.x, wk.y + bob, wk.z); cam.rotation.set(wk.pitch, wk.yaw, 0, 'YXZ'); setCam(0.25, 62); return;
    }
    if (S.title) { ctl.gyaw += dt * 0.045; } else { if (f || r) panBy(-r * dt * 900, f * dt * 900); if (q) ctl.gyaw += q * dt * 1.5; const up = (k.PageUp || k.KeyT ? 1 : 0) - (k.PageDown || k.KeyG ? 1 : 0) + (S.lift || 0); if (up) lift(up * dt * (25 + ctl.gd * 0.2)); if (k.KeyR) ctl.gp = clamp(ctl.gp + dt, 0.1, 1.5); if (k.KeyF) ctl.gp = clamp(ctl.gp - dt, 0.1, 1.5); if (k.Equal || k.NumpadAdd) ctl.gd = clamp(ctl.gd * (1 - dt), 22, DMAX); if (k.Minus || k.NumpadSubtract) ctl.gd = clamp(ctl.gd * (1 + dt), 22, DMAX); }
    const e = 1 - Math.exp(-dt * 8); ctl.x += (ctl.gx - ctl.x) * e; ctl.z += (ctl.gz - ctl.z) * e; ctl.y += (ctl.gy - ctl.y) * e; ctl.d += (ctl.gd - ctl.d) * e; ctl.yaw += (ctl.gyaw - ctl.yaw) * e; ctl.pitch += (ctl.gp - ctl.pitch) * e;
    const cp = Math.cos(ctl.pitch); cam.position.set(ctl.x + Math.sin(ctl.yaw) * cp * ctl.d, Math.max(1.5, Math.sin(ctl.pitch) * ctl.d + 2 + ctl.y), ctl.z + Math.cos(ctl.yaw) * cp * ctl.d); cam.lookAt(ctl.x, 2 + ctl.y + (ctl.ly || 0), ctl.z); setCam(clamp(ctl.d * 0.02, 1, 8), 40); // im dalej kamera, tym dalej początek widoku: głębia jest wtedy dokładniejsza
  }
  function setCam(near, fov) { if (cam.near !== near || cam.fov !== fov) { cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); } }
  function focus(i, d) {
    if (i && typeof i === 'object') { ctl.gx = clamp(i.x, -S.bx, S.bx); ctl.gz = clamp(i.z, -S.bz, S.bz); ctl.gd = d || 190; ctl.gp = 0.75; ctl.gy = 0; return; }
    const p = i === 'base' ? BASE : PLOT[i]; ctl.gx = p.x; ctl.gz = p.z; const h = i === 'base' ? 10 : views[i] ? views[i].h : 5; ctl.gy = lookH(h); ctl.gd = d || (p.r ? clamp(150 + h * 0.9, 160, 310) : clamp(44 + h * 1.5, 52, 290)); ctl.gp = clamp(0.62 - h * 0.002, 0.42, 0.7);
    if (i !== 'base') { let g = (p.ry ? Math.PI : 0) + 0.5; const n = Math.round((ctl.gyaw - g) / (2 * Math.PI)); ctl.gyaw = g + n * 2 * Math.PI; }
  }
  // gotowy budynek oglądamy z drugiej strony ulicy, tuż przy ścianie wyglądało to jak środek budynku;
  // im wyższy, tym bardziej z boku, od strony skrzyżowania, bo tam nic nie zasłania
  function standBack(i, h) {
    const p = PLOT[i], c = Math.cos(p.ry), s = Math.sin(p.ry), a = p.r ? 0 : clamp(8 + h * 0.3, 10, 24) * Math.sign(p.x - bc(LAYOUT[i].c, 0)[0]) * c, b = p.r ? 84 : 26; wk.x = p.x + a * c + b * s; wk.z = p.z - a * s + b * c;
    wk.yaw = Math.atan2(wk.x - p.x, wk.z - p.z); wk.pitch = clamp(Math.atan2(h, Math.hypot(a, b)) - 0.4, 0.06, 0.6);
  }
  function walk(on, i) {
    S.walk = on; ctl.gy = ctl.y = 0; if (on) { const p = i === undefined || i === 'base' || i < 0 ? { x: BASE.x + 8, z: BASE.z + 14, ry: 0 } : PLOT[i]; const f = p.ry ? -1 : 1; wk.x = p.x + (p.x === BASE.x + 8 ? 0 : 6.8 * f); wk.z = p.z + 15.5 * f; wk.yaw = p.ry; if (p.r) { wk.x = p.x + Math.sin(p.ry) * (p.r - 4); wk.z = p.z + Math.cos(p.ry) * (p.r - 4); } wk.pitch = 0.06; wk.y = wk.gy = 1.75; if (views[i] && views[i].st === 'built') standBack(i, views[i].h); } else { ctl.gx = ctl.x = wk.x; ctl.gz = ctl.z = wk.z; }
  }
  const pv = new T.Vector3();
  function project(i, up) { const o = i && typeof i === 'object', p = o ? i : i === 'base' ? BASE : PLOT[i]; pv.set(p.x, (o ? 0 : views[i] ? views[i].h : 6) + (up || 3), p.z); const d = pv.distanceTo(cam.position); pv.project(cam); return { x: (pv.x + 1) / 2 * S.vw, y: (1 - pv.y) / 2 * S.vh, ok: pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05, d }; }

  // ---------- start ----------
  function init(cv) {
    canvas = cv; R3 = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R3.debug.checkShaderErrors = false; /* odczyt dziennika shadera wstrzymuje klatkę, aż karta skończy kompilować */ R3.shadowMap.enabled = true; R3.localClippingEnabled = true; R3.shadowMap.type = T.PCFSoftShadowMap; R3.toneMapping = T.ACESFilmicToneMapping; R3.toneMappingExposure = 0.92;
    scene = new T.Scene(); scene.fog = new T.Fog('#cfe0ea', 260, 760); cam = new T.PerspectiveCamera(40, 1, 1, 1600);
    sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 20; sun.shadow.camera.far = 480; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; hemi = new T.HemisphereLight('#cfe0f0', '#8a7a5c', 1.5); scene.add(sun, sun.target, hemi);
    sky = new T.Mesh(new T.SphereGeometry(1200, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new T.Color('#3f87cc') }, hor: { value: new T.Color('#c6deec') }, sd: { value: new T.Vector3(0.4, 0.6, 0.4) }, sc: { value: new T.Color('#fff') } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 top,hor,sd,sc;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 c=mix(hor,top,pow(h,.55));float s=max(dot(n,sd),0.);c+=sc*(pow(s,900.)*3.+pow(s,24.)*.22+pow(s,4.)*.08);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    const es = new T.Scene(); es.add(sky); const ground = new T.Mesh(new T.CircleGeometry(900, 24), new T.MeshBasicMaterial({ color: '#6c6f62' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -8; es.add(ground); const pm = new T.PMREMGenerator(R3); const tm = R3.toneMapping; R3.toneMapping = T.NoToneMapping; glass.envMap = M.glassC.envMap = M.glassI.envMap = pm.fromScene(es, 0.02, 1, 2000).texture; R3.toneMapping = tm; scene.add(sky);
    clouds = grp(scene); const cm = new T.MeshLambertMaterial({ color: '#fff', emissive: '#ffffff', emissiveIntensity: 0.5, fog: false, transparent: true, opacity: 0.93 }), CR = rng(77);
    for (let i = 0; i < 13; i++) { const g = new G(), n = 4 + Math.floor(CR() * 4); for (let k = 0; k < n; k++) g.blob((k - n / 2) * 13 + CR() * 5, CR() * 4, CR() * 12, 9 + CR() * 9 * (1 - Math.abs(k - n / 2) / n), '#ffffff', 0.55, CR); const m = new T.Mesh(g.geo(), cm); const a = CR() * 6.28, d = 620 + CR() * 330; m.position.set(Math.cos(a) * d, 200 + CR() * 110, Math.sin(a) * d); if (Math.abs(m.position.z) < 520) m.position.z = (m.position.z < 0 ? -1 : 1) * (520 + Math.abs(m.position.z) * 0.6); m.userData.v = 1.2 + CR() * 1.5; clouds.add(m); }
    const mkp = (n, w, line) => { const a = [], R = rng(9); for (let i = 0; i < n; i++) { const x = (R() - 0.5) * w, y = R() * 45, z = (R() - 0.5) * w; [0, 45].forEach((o) => { a.push(x, y + o, z); if (line) a.push(x + 0.12, y + o + 1.5, z); }); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); return g; };
    rain = new T.LineSegments(mkp(1700, 130, true), new T.LineBasicMaterial({ color: '#c8dbe8', transparent: true, opacity: 0.42, fog: false })); snow = new T.Points(mkp(1500, 130), new T.PointsMaterial({ color: '#ffffff', size: 0.42, transparent: true, opacity: 0.9, map: glow(), depthWrite: false })); [rain, snow].forEach((q) => { q.userData.o = 0; q.visible = false; q.frustumCulled = false; scene.add(q); });
    // bryły rzucające cień istnieją tylko na czas rysowania mapy cieni
    castG = grp(scene); castG.visible = false; const sr = R3.shadowMap.render; R3.shadowMap.render = (...a) => { castG.visible = true; try { sr.apply(R3.shadowMap, a); } finally { castG.visible = false; } };
    Dary.init({ scene, cars }); world(); traffic(); initPuffs(); warmUp();
    const h = new G(), e = 14; [[0, e, 2 * e, 0.35], [0, -e, 2 * e, 0.35], [e, 0, 0.35, 2 * e], [-e, 0, 0.35, 2 * e]].forEach((q) => h.box(q[0], 0, q[1], q[2], 0.3, q[3], '#f7c600')); hover = new T.Mesh(h.geo(), new T.MeshBasicMaterial({ color: '#f7c600' })); hover.visible = false; scene.add(hover); S.sel = new T.Mesh(h.geo(), new T.MeshBasicMaterial({ color: '#ffffff' })); S.sel.visible = false; scene.add(S.sel);
    initPost(); try { PP.on = localStorage.getItem('fundament-efekty') !== '0'; } catch (e) { /* brak */ }
    input(); resize(); addEventListener('resize', resize); new ResizeObserver(resize).observe(canvas.parentElement);
    S.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  // ---------- efekty obrazu: okluzja, poświata, kolory, wygładzanie ----------
  // scena rysuje się do bufora HDR z głębią, potem kilka przebiegów pełnoekranowych
  const PP = { on: true, ok: false };
  const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  function initPost() {
    try {
      const mk = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ type: T.HalfFloatType, depthBuffer: false }, o));
      PP.main = mk({ depthBuffer: true, depthTexture: new T.DepthTexture(4, 4) });
      PP.ao1 = mk({ type: T.UnsignedByteType }); PP.ao2 = mk({ type: T.UnsignedByteType });
      PP.b1 = mk(); PP.b2 = mk(); PP.ldr = mk({ type: T.UnsignedByteType });
      PP.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); PP.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); PP.scene = new T.Scene(); PP.scene.add(PP.quad); PP.quad.frustumCulled = false;
      const M = (u, fs) => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
      PP.ao = M({ tD: { value: null }, res: { value: new T.Vector2() }, near: { value: 1 }, far: { value: 1600 }, ps: { value: 500 }, rad: { value: 2.2 } }, `
        varying vec2 vUv; uniform sampler2D tD; uniform vec2 res; uniform float near, far, ps, rad;
        float lin(float d){ return near * far / (far - d * (far - near)); }
        // ćwierć piksela w bok: próbka trafia w środek piksela głębi, a nie na granicę dwóch (stąd brały się smugi na trawie)
        float dAt(vec2 uv){ return texture2D(tD, uv + .25 / res).x; }
        float zAt(vec2 uv){ return lin(dAt(uv)); }
        void main(){
          float d0 = dAt(vUv); if (d0 >= 0.9999) { gl_FragColor = vec4(1.); return; }
          float z0 = lin(d0); vec2 px = 1. / res;
          // płaszczyznę przewidujemy w 1/z, bo to ono zmienia się liniowo na ekranie
          float w0 = 1. / z0, wl = 1. / zAt(vUv - vec2(px.x, 0.)), wr = 1. / zAt(vUv + vec2(px.x, 0.)), wd = 1. / zAt(vUv - vec2(0., px.y)), wu = 1. / zAt(vUv + vec2(0., px.y));
          float gx = abs(wr - w0) < abs(w0 - wl) ? wr - w0 : w0 - wl, gy = abs(wu - w0) < abs(w0 - wd) ? wu - w0 : w0 - wd;
          float r = clamp(rad * ps / z0, 2., 42.), a0 = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, occ = 0.;
          for (int i = 0; i < 12; i++) {
            float t = (float(i) + .5) / 12., a = a0 + float(i) * 2.39996; vec2 o = vec2(cos(a), sin(a)) * r * sqrt(t);
            float zs = zAt(vUv + o * px), zp = 1. / max(1e-6, w0 + gx * o.x + gy * o.y), dz = zp - zs;
            occ += smoothstep(.004 * z0 + .05, .004 * z0 + .45, dz) * (1. - smoothstep(rad, rad * 2.5, dz));
          }
          float ao = 1. - occ / 12.; gl_FragColor = vec4(vec3(ao), 1.);
        }`);
      PP.blur = M({ t: { value: null }, dir: { value: new T.Vector2() } }, `
        varying vec2 vUv; uniform sampler2D t; uniform vec2 dir;
        void main(){ vec4 c = texture2D(t, vUv) * .2270; c += (texture2D(t, vUv + dir * 1.3846) + texture2D(t, vUv - dir * 1.3846)) * .3162; c += (texture2D(t, vUv + dir * 3.2308) + texture2D(t, vUv - dir * 3.2308)) * .0703; gl_FragColor = c; }`);
      PP.bright = M({ t: { value: null }, px: { value: new T.Vector2() }, th: { value: 1.2 } }, `
        varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float th;
        void main(){ vec3 c = (texture2D(t, vUv + px * vec2(-1., -1.)).rgb + texture2D(t, vUv + px * vec2(1., -1.)).rgb + texture2D(t, vUv + px * vec2(-1., 1.)).rgb + texture2D(t, vUv + px).rgb) * .25;
          float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * max(0., l - th) / max(l, 1e-4), 1.); }`);
      PP.comp = M({ tC: { value: null }, tA: { value: null }, tB: { value: null }, ex: { value: 0.92 }, aoS: { value: 0.65 }, bS: { value: 0.7 }, sat: { value: 1.1 }, vig: { value: 0.22 } }, `
        varying vec2 vUv; uniform sampler2D tC, tA, tB; uniform float ex, aoS, bS, sat, vig;
        vec3 fit(vec3 v){ vec3 a = v * (v + .0245786) - .000090537; vec3 b = v * (.983729 * v + .4329510) + .238081; return a / b; }
        vec3 aces(vec3 c){ const mat3 I = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777)); const mat3 O = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); c *= ex / .6; return clamp(O * fit(I * c), 0., 1.); }
        vec3 srgb(vec3 c){ return mix(pow(c, vec3(1. / 2.4)) * 1.055 - .055, c * 12.92, vec3(lessThanEqual(c, vec3(.0031308)))); }
        void main(){
          vec3 c = texture2D(tC, vUv).rgb; float ao = texture2D(tA, vUv).r; c *= mix(1., ao, aoS); c += texture2D(tB, vUv).rgb * bS;
          c = srgb(aces(c)); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, sat); c = (c - .5) * 1.04 + .5;
          vec2 q = vUv - .5; c *= 1. - vig * dot(q, q) * 2.; gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
        }`);
      PP.fxaa = M({ t: { value: null }, px: { value: new T.Vector2() } }, `
        varying vec2 vUv; uniform sampler2D t; uniform vec2 px;
        float lu(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
        void main(){
          vec3 rgbM = texture2D(t, vUv).rgb, nw = texture2D(t, vUv + vec2(-1., -1.) * px).rgb, ne = texture2D(t, vUv + vec2(1., -1.) * px).rgb, sw = texture2D(t, vUv + vec2(-1., 1.) * px).rgb, se = texture2D(t, vUv + vec2(1., 1.) * px).rgb;
          float lM = lu(rgbM), lNW = lu(nw), lNE = lu(ne), lSW = lu(sw), lSE = lu(se), mn = min(lM, min(min(lNW, lNE), min(lSW, lSE))), mx = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
          vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE)); float rd = max((lNW + lNE + lSW + lSE) * .03125, .0078125), rc = 1. / (min(abs(dir.x), abs(dir.y)) + rd);
          dir = clamp(dir * rc, -8., 8.) * px;
          vec3 a = .5 * (texture2D(t, vUv + dir * (1. / 3. - .5)).rgb + texture2D(t, vUv + dir * (2. / 3. - .5)).rgb), b = a * .5 + .25 * (texture2D(t, vUv - dir * .5).rgb + texture2D(t, vUv + dir * .5).rgb);
          float lB = lu(b); gl_FragColor = vec4((lB < mn || lB > mx) ? a : b, 1.);
        }`);
      PP.ok = true;
    } catch (e) { PP.ok = false; }
  }
  function sizePost() {
    if (!PP.ok) return; const v = new T.Vector2(); R3.getDrawingBufferSize(v); const w = Math.max(4, v.x), h = Math.max(4, v.y);
    PP.main.setSize(w, h); PP.main.depthTexture.image.width = w; PP.main.depthTexture.image.height = h;
    PP.ao1.setSize(w >> 1, h >> 1); PP.ao2.setSize(w >> 1, h >> 1); PP.b1.setSize(w >> 2, h >> 2); PP.b2.setSize(w >> 2, h >> 2); PP.ldr.setSize(w, h); PP.w = w; PP.h = h;
  }
  const pass = (mat, target) => { PP.quad.material = mat; R3.setRenderTarget(target); R3.render(PP.scene, PP.cam); };
  function draw() {
    if (!(PP.on && PP.ok)) { R3.setRenderTarget(null); R3.render(scene, cam); return; }
    if (PP.w !== R3.domElement.width || PP.h !== R3.domElement.height) sizePost();
    R3.setRenderTarget(PP.main); R3.render(scene, cam);
    const hw = PP.w >> 1, hh = PP.h >> 1, n = U.night.value;
    const a = PP.ao.uniforms; a.tD.value = PP.main.depthTexture; a.res.value.set(hw, hh); a.near.value = cam.near; a.far.value = cam.far; a.ps.value = hh / (2 * Math.tan(cam.fov * Math.PI / 360)); a.rad.value = S.walk ? 0.9 : 2.8;
    pass(PP.ao, PP.ao1);
    PP.blur.uniforms.t.value = PP.ao1.texture; PP.blur.uniforms.dir.value.set(1 / hw, 0); pass(PP.blur, PP.ao2);
    PP.blur.uniforms.t.value = PP.ao2.texture; PP.blur.uniforms.dir.value.set(0, 1 / hh); pass(PP.blur, PP.ao1);
    const qw = PP.w >> 2, qh = PP.h >> 2;
    PP.bright.uniforms.t.value = PP.main.texture; PP.bright.uniforms.px.value.set(1 / PP.w, 1 / PP.h); PP.bright.uniforms.th.value = 1.15 - n * 0.35; pass(PP.bright, PP.b1);
    for (let k = 0; k < 2; k++) { PP.blur.uniforms.t.value = PP.b1.texture; PP.blur.uniforms.dir.value.set((1 + k) / qw, 0); pass(PP.blur, PP.b2); PP.blur.uniforms.t.value = PP.b2.texture; PP.blur.uniforms.dir.value.set(0, (1 + k) / qh); pass(PP.blur, PP.b1); }
    const c = PP.comp.uniforms; c.tC.value = PP.main.texture; c.tA.value = PP.ao1.texture; c.tB.value = PP.b1.texture; c.ex.value = R3.toneMappingExposure; c.aoS.value = 0.9 - n * 0.3; c.bS.value = 0.55 + n * 0.6;
    pass(PP.comp, PP.ldr);
    PP.fxaa.uniforms.t.value = PP.dbg === 'ao' ? PP.ao1.texture : PP.ldr.texture; PP.fxaa.uniforms.px.value.set(1 / PP.w, 1 / PP.h); pass(PP.fxaa, null);
  }
  function resize() { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; if (!w || !h) return; S.vw = w; S.vh = h; /* zapamiętane, bo pytanie przeglądarki o rozmiar przy każdej etykiecie wymuszało przeliczanie całego układu strony */ R3.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75) * S.q); R3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  // wyłączenie efektów zmienia shadery wszystkich materiałów, więc najpierw kompilujemy je w tle, a dopiero potem przełączamy
  function plain() {
    const seen = new Set(), L = []; scene.traverse((o) => { if (!o.material || !o.geometry) return; const k = o.material.uuid + !!o.isInstancedMesh; if (!seen.has(k)) { seen.add(k); L.push(o); } }); PP.wait = L; PP.late = 0;
  }
  // po jednym materiale na klatkę
  function plainStep() {
    const o = PP.wait.pop(); if (o) { R3.setRenderTarget(null); try { R3.compile(o, cam, scene); } catch (e) { /* skompiluje się przy rysowaniu */ } return; }
    if (PP.late++ < 180 && !R3.info.programs.every((p) => p.isReady())) return; // karta jeszcze kompiluje w tle
    PP.wait = null; PP.on = false; frame.n = frame.t = 0;
  }
  const frame = { n: 0, t: 0 };
  let insNow = 0, insB = 0;
  function render(s, dt, speed) {
    state = s; S.speed = speed; sync(s, dt); tickTraffic(Math.min(0.05, dt)); tickPuffs(dt); moveCam(dt); light(dt); Life.tick(s, dt); Dary.tick(s, dt);
    insNow += ((S.walk ? 0 : S.inset) - insNow) * Math.min(1, dt * 7); insB += ((S.walk ? 0 : S.insetB) - insB) * Math.min(1, dt * 7); const w = S.vw || 1, h = S.vh || 1; if (Math.abs(insNow) > 1 || Math.abs(insB) > 1) cam.setViewOffset(w, h, insNow / 2, insB / 2, w, h); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld(); drawCopies();
    if (S.hv && !S.walk && !S.title) { const i = pick(S.hv[0], S.hv[1]); canvas.style.cursor = i === null ? 'grab' : 'pointer'; hover.visible = typeof i === 'number'; if (hover.visible) { hover.position.set(PLOT[i].x, 0.05, PLOT[i].z); hover.scale.setScalar((PLOT[i].r || 14) / 14); } } else { hover.visible = false; canvas.style.cursor = S.walk ? 'move' : 'grab'; }
    S.sel.visible = typeof S.selected === 'number' && !S.walk; if (S.sel.visible) { S.sel.position.set(PLOT[S.selected].x, 0.08, PLOT[S.selected].z); S.sel.scale.setScalar((PLOT[S.selected].r || 14) / 14); }
    // cienie co drugą klatkę: różnicy nie widać, a karta graficzna oddycha
    sun.shadow.autoUpdate = false; S.odd = !S.odd; if (S.odd || S.walk) sun.shadow.needsUpdate = true;
    U.time.value += dt; if (S.deco) S.deco.userData.tick(U.time.value);
    sky.position.set(cam.position.x, 0, cam.position.z); // kopuła nieba zawsze wokół kamery, inaczej daleko od centrum robi się czarna dziura
    if (PP.wait) plainStep(); draw(); if (warm && --warm.userData.n < 0) { scene.remove(warm); warm.children[0].geometry.dispose(); S.keep = warm; warm = null; }
    // automatyczne obniżenie jakości na słabszym sprzęcie
    if (dt < 0.25 && !document.hidden) { frame.n++; frame.t += dt; if (frame.n >= 90) { const f = frame.n / frame.t; S.fps = f; if (f < 26 && PP.on && PP.ok && !PP.auto) { PP.auto = true; plain(); } else if (f < 26 && S.q > 0.6) { S.q = Math.max(0.6, S.q - 0.2); if (S.q < 0.7) sun.shadow.mapSize.set(1024, 1024), sun.shadow.map && (sun.shadow.map.dispose(), sun.shadow.map = null); resize(); } else if (f > 56 && S.q < 1 && (S.ups = (S.ups || 0) + 1) <= 3) { S.q = Math.min(1, S.q + 0.2); resize(); } frame.n = 0; frame.t = 0; } }
  }
  // środek dzielnicy, dla kamery i etykiet
  const distCenter = (d) => { const b = (d === 'own' ? OWN : DIST[d]).blocks, c = b.map(([q, r]) => bc(q, r)); return { x: c.reduce((a, v) => a + v[0], 0) / c.length, z: c.reduce((a, v) => a + v[1], 0) / c.length, w: Math.max(...c.map((v) => v[0])) - Math.min(...c.map((v) => v[0])) + Math.max(...c.map((v) => v[1])) - Math.min(...c.map((v) => v[1])) }; };
  window.Scene3D = { setCity, post: PP, init, render, reset, focus, walk, climb, lift, project, delivery, confetti, confettiAt: (c, h) => confetti(c, h), darAt: (k) => Dary.AT[k], distCenter, S, ctl, wk, views, PLOT, cars, info: () => R3.info.render, get cam() { return cam; } };
})();

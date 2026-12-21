// Scena 3D: miasto, place budowy, ruch, pogoda, światło i kamera.
(function () {
  'use strict';
  const T = THREE, M = window.Models, { G, rng, shade, solid, glass, U } = M;
  const { STAGE, TYPE, TRADE, MAT, DIST, LAYOUT } = window.FD;
  const P = 70, lerp = T.MathUtils.lerp, clamp = T.MathUtils.clamp, smooth = T.MathUtils.smoothstep;
  const bc = (c, r) => [(c - 1.5) * P, (r - 1) * P];
  // wszystkie działki miasta, także w dzielnicach, które dopiero powstaną
  const PLOT = LAYOUT.map((L) => ({ x: L.x, z: L.z, ry: L.ry, road: L.road, d: L.d, r: L.r || 0, mega: L.mega || '' }));
  // ulice: siatka co 70 m plus obwodnica na zewnątrz
  const HZ = [-175, -105, -35, 35, 105, 175], VX = [-210, -140, -70, 0, 70, 140, 210];
  // za obwodnicę wychodzą tylko drogi wylotowe; reszta kończy się na niej
  const HL = (z) => (Math.abs(z) === 105 ? 550 : 215), VL = (x) => (Math.abs(x) === 70 ? 550 : 180);
  const { MEGA, RING } = window.FD, inMega = (x, z, m) => MEGA.some((q) => Math.abs(q.x - x) < 64 + (m || 0) && Math.abs(q.z - z) < 64 + (m || 0)) || inOuter(x, z, m);
  // drugi pierścień dzielnic: tu nie stawiamy dekoracji, bo kiedyś staną tu działki
  const OUTER = DIST.filter((D) => D.outer).flatMap((D) => D.blocks), inOuter = (x, z, m) => OUTER.some(([c, r]) => Math.abs((c - 1.5) * 70 - x) < 42 + (m || 0) && Math.abs((r - 1) * 70 - z) < 42 + (m || 0));
  const BASE = { x: bc(1, 1)[0], z: bc(1, 1)[1] };

  let R3, scene, cam, sun, hemi, sky, grass, dirt, state, canvas, clouds, rain, snow, crownMat, lampMat, poolMat, hover, puffs;
  const views = [], cars = [], peds = [], dg = [], S = { bx: 170, bz: 130, dn: 0, t: 0.27, mode: 'auto', inset: 0, insetB: 0, walk: false, title: true, onPick: null, onHover: null, q: 1 };
  const ctl = { x: -20, z: 5, d: 125, yaw: 0.55, pitch: 0.72, gx: -20, gz: 5, gd: 125, gyaw: 0.55, gp: 0.72, keys: {} };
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

  // ---------- świat ----------
  function world() {
    grass = new T.MeshLambertMaterial({ map: noiseTex('#7c9055', '#5c7440', 1) }); grass.map.repeat.set(1 / 14, 1 / 14);
    dirt = new T.MeshLambertMaterial({ map: noiseTex('#a58763', '#7d6143', 1) }); dirt.map.repeat.set(1 / 9, 1 / 9);
    [[grass, '.88'], [dirt, '.5']].forEach(([m, k]) => { m.onBeforeCompile = (sh) => { sh.uniforms.uSnow = U.snow; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.95),uSnow*' + k + ');'); }; m.customProgramCacheKey = () => 'snow' + k; });
    const g0 = flatShape(1500, 1500, PLOT.map((p) => ({ x: p.x, z: p.z, w: 28, d: 28 })), grass); g0.position.y = -0.04; scene.add(g0);
    const g = new G(), gl = new G(), AS = '#55585b', SW = '#b9b5aa', LN = '#ece9df';
    const hz = HZ, vx = VX;
    const slab = (x, z, w, d, y, c, p) => g.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c, p);
    hz.forEach((z) => { const L = HL(z); slab(0, z, 2 * L, 10, 0, AS, 9); for (let x = -L + 9; x < L - 6; x += 6) if (!vx.some((v) => Math.abs(v - x) < 8)) slab(x, z, 3, 0.18, 0.02, LN, 9); });
    vx.forEach((x) => { const L = VL(x), cuts = [-L, ...hz, L]; for (let i = 0; i < cuts.length - 1; i++) { const a = cuts[i] + (i ? 5 : 0), b = cuts[i + 1] - (i < cuts.length - 2 ? 5 : 0); slab(x, (a + b) / 2, 10, b - a, 0, AS, 9); for (let z = a + 5; z < b - 4; z += 6) slab(x, z, 0.18, 3, 0.02, LN, 9); } hz.forEach((z) => { [-1, 1].forEach((s) => { for (let i = 0; i < 6; i++) { slab(x - 3.9 + i * 1.56, z + s * 6.6, 0.8, 2, 0.025, LN, 9); slab(x + s * 6.6, z - 3.9 + i * 1.56, 2, 0.8, 0.025, LN, 9); } }); }); });
    // dojazdy do terenów wielkich inwestycji
    MEGA.forEach((m) => { const v = Math.abs(m.x) < 1, a = v ? 180 : 215, b = v ? 252 : 290, s = v ? Math.sign(m.z) : Math.sign(m.x); if (v) slab(0, s * (a + b) / 2, 10, b - a, 0, AS, 9); else slab(s * (a + b) / 2, 0, b - a, 10, 0, AS, 9); });
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const [x, z] = bc(c, r); g.box(x, 0, z + 29, 60, 0.14, 2, SW, { p: 2 }); g.box(x, 0, z - 29, 60, 0.14, 2, SW, { p: 2 }); g.box(x + 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); g.box(x - 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); }
    // pola za miastem
    const R = rng(11), F = ['#b9ad5c', '#8f9f4c', '#c9b76a', '#75914a', '#a8945a'];
    for (let i = 0; i < 60; i++) { const a = R() * 6.28, d = 270 + R() * 300, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d; if ((Math.abs(x) < 262 && Math.abs(z) < 228) || inMega(x, z, 30)) continue; slab(x, z, 50 + R() * 70, 40 + R() * 60, -0.03 + i * 0.0004, F[i % 5], 2); }
    S.hills = new T.Mesh(new T.BufferGeometry(), hillsMat()); scene.add(S.hills);
    const m = g.mesh(solid, false); scene.add(m);

    // gotowe kwartały miasta
    const city = [['blok', 0, 0, 0], ['kamienica', 0, 0, 1], ['blok', 0, 0, 2], ['szkola', 0, 0, 3], ['kamienica', 3, 1, 0], ['kamienica', 3, 1, 1], ['pawilon', 3, 1, 2], ['kamienica', 3, 1, 3], ['dom', 2, 2, 0], ['willa', 2, 2, 1], ['dom', 2, 2, 2], ['dom', 2, 2, 3], ['blok', 3, 2, 0], ['garaz', 3, 2, 1], ['blok', 3, 2, 2], ['pawilon', 3, 2, 3]];
    city.forEach(([t, c, r, i], n) => { const [x, z] = bc(c, r), [dx, dz] = [[-14, 14], [14, 14], [-14, -14], [14, -14]][i]; const b = M.finished(t, 500 + n * 17); b.position.set(x + dx, 0, z + dz); b.rotation.y = dz < 0 ? Math.PI : 0; scene.add(b); });
    const inst = (mesh, list) => mesh.children.forEach((q) => { if (!q.geometry.attributes.aP) return; const im = new T.InstancedMesh(q.geometry, q.material, list.length), m4 = new T.Matrix4(), qq = new T.Quaternion(), up = new T.Vector3(0, 1, 0); list.forEach((l, i) => im.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qq.setFromAxisAngle(up, l[2]), new T.Vector3(1, 1, 1)))); im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); });
    const SUB = []; [['dom', 41], ['willa', 43], ['dom', 47]].forEach(([t, sd], k) => { const L = []; for (let i = 0; i < 26; i++) { const side = (i + k) % 4, u = R() * 2 - 1, off = Math.floor(R() * 2) * 30; if (side === 0) L.push([u * 265, -191 - off, 0]); else if (side === 1) L.push([u * 265, 191 + off, Math.PI]); else if (side === 2) L.push([-226 - off, u * 205, Math.PI / 2]); else L.push([226 + off, u * 205, -Math.PI / 2]); } inst(M.finished(t, sd), L.filter((a) => { const ok = !SUB.some((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 30) && !(Math.abs(a[1]) > 180 && [-70, 0, 70].some((v) => Math.abs(v - a[0]) < 20)) && !(Math.abs(a[0]) > 215 && [-105, 0, 105].some((v) => Math.abs(v - a[1]) < 20)) && !inMega(a[0], a[1]); if (ok) SUB.push(a); return ok; })); });

    // park i staw
    const pk = new G(), [px, pz] = bc(3, 0), [wx, wz] = bc(0, 2);
    const path = (x, z, w, d) => pk.quad([x - w / 2, 0.02, z + d / 2], [x + w / 2, 0.02, z + d / 2], [x + w / 2, 0.02, z - d / 2], [x - w / 2, 0.02, z - d / 2], '#d3c6a5');
    path(px, pz, 56, 3); path(px, pz - 15.5, 3, 25); path(px, pz + 15.5, 3, 25); pk.cyl(px, 0, pz, 6, 6, 0.04, 24, '#d3c6a5'); pk.cyl(px, 0, pz, 3, 3, 0.6, 18, '#a9a7a0'); pk.cyl(px, 0.1, pz, 0.5, 0.35, 2.2, 10, '#c9c7c0'); gl.cyl(px, 0.5, pz, 2.7, 2.7, 0.06, 18, '#3fa0b8'); gl.cyl(px, 2.2, pz, 1.1, 1.1, 0.1, 14, '#3fa0b8');
    [-9, 9].forEach((d) => [-1, 1].forEach((s) => { pk.box(px + d, 0.4, pz + s * 2.6, 2, 0.1, 0.5, '#8a5a2b'); pk.box(px + d, 0.5, pz + s * 2.9, 2, 0.5, 0.08, '#8a5a2b'); pk.box(px + d, 0, pz + s * 2.6, 1.6, 0.4, 0.3, '#3d4145'); }));
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, rx = 20 + Math.sin(a * 3) * 2; pk.blob(wx + Math.cos(a) * rx, 0, wz + Math.sin(a) * 15, 0.6 + R() * 0.7, '#8d8f88', 0.6, R); if (i % 3 === 0) for (let k = 0; k < 6; k++) pk.box(wx + Math.cos(a) * (rx - 1.5) + R() * 2, 0, wz + Math.sin(a) * 13.5 + R() * 1.5, 0.07, 1 + R(), 0.07, '#6d8a3c'); }
    gl.cyl(wx, 0, wz, 19.5, 19.5, 0.03, 36, '#3d7f95'); pk.box(wx + 15, 0.5, wz, 12, 0.14, 2, '#a87b45', { p: 2 }); [10, 13, 17, 20].forEach((d) => [-0.9, 0.9].forEach((s) => pk.box(wx + d, 0, wz + s, 0.2, 1.1, 0.2, '#7d5a32')));
    scene.add(pk.mesh(), gl.mesh(glass, false));
    const wat = scene.children[scene.children.length - 1]; const a = wat.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (a.getX(i) < px - 60) a.setZ(i, wz + (a.getZ(i) - wz) * 0.74);

    // drzewa, latarnie
    const tr = [], tp = [];
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) { const [x, z] = bc(c, r); for (let i = 0; i < 4; i++) { const u = -21 + i * 14; tr.push([x - 29.2, z + u, 0.8 + R() * 0.3]); } }
    for (let i = 0; i < 44; i++) { const x = px - 26 + R() * 52, z = pz - 26 + R() * 52; if (Math.abs(x - px) > 3.5 && Math.abs(z - pz) > 4 && Math.hypot(x - px, z - pz) > 9) (R() < 0.3 ? tp : tr).push([x, z, 0.9 + R() * 0.8]); }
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
      im(pg('drzewo_a', 'trunk'), solid, ta); im(pg('drzewo_a', 'crown'), crownMat, ta, true); im(pg('drzewo_b', 'trunk'), solid, tb); im(pg('drzewo_b', 'crown'), crownMat, tb, true);
      im(pg('swierk', 'trunk'), solid, tp); im(pg('swierk', 'needles'), pineMat, tp);
    } else { im(t1, solid, tr); S.crown = im(t2, crownMat, tr, true); im(t3, solid, tp); im(t4, solid, tp); }
    const lp = []; hz.forEach((z) => { for (let c = 0; c < 4; c++) [-14, 14].forEach((d, i) => lp.push([bc(c, 0)[0] + d, z + (i ? 6 : -6), i ? Math.PI : 0])); });
    const l1 = new G(), l2 = new G(); l1.cyl(0, 0, 0, 0.12, 0.07, 6.4, 6, '#4a4f52'); l1.box(0, 6.35, 0.8, 0.1, 0.1, 1.7, '#4a4f52'); l2.box(0, 6.25, 1.5, 0.3, 0.12, 0.8, '#ffffff');
    lampMat = new T.MeshBasicMaterial({ color: '#cfd2d2' }); poolMat = new T.MeshBasicMaterial({ map: glow(), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, color: '#ffbf70' });
    const pl = new T.PlaneGeometry(17, 17); pl.rotateX(-Math.PI / 2); pl.translate(0, 0.16, 1.5);
    districts(SW);
    const LB = M.has('latarnia');
    [[LB ? M.partGeo('latarnia', 'pole', 's') : l1.geo(), solid], [LB ? M.partGeo('latarnia', 'light', 'l') : l2.geo(), lampMat], [pl, poolMat]].forEach(([ge, mt], k) => { const q = new T.InstancedMesh(ge, mt, lp.length), m4 = new T.Matrix4(), qt = new T.Quaternion(); lp.forEach((l, i) => q.setMatrixAt(i, m4.compose(new T.Vector3(l[0], 0, l[1]), qt.setFromAxisAngle(new T.Vector3(0, 1, 0), l[2]), new T.Vector3(1, 1, 1)))); q.frustumCulled = false; q.castShadow = !k; if (k === 2) S.pool = q; scene.add(q); });
  }
  // dzielnice: pole uprawne, dopóki rada miasta jej nie otworzy, potem chodniki, drzewa i działki
  function districts(SW) {
    const R = rng(31), F = ['#b9ad5c', '#8f9f4c', '#c9b76a', '#75914a', '#a8945a'];
    DIST.forEach((D, d) => {
      if (!d) { dg.push(null); return; }
      let sg = null; const op = new G(), lk = new G(), b = new M.B(40 + d), og = grp(scene), lg = grp(scene);
      D.blocks.forEach(([c, r], k) => {
        const [x, z] = bc(c, r);
        op.box(x, 0, z + 29, 60, 0.14, 2, SW, { p: 2 }); op.box(x, 0, z - 29, 60, 0.14, 2, SW, { p: 2 }); op.box(x + 29, 0, z, 2, 0.14, 56, SW, { p: 2 }); op.box(x - 29, 0, z, 2, 0.14, 56, SW, { p: 2 });
        for (let i = 0; i < 4; i++) b.tree(op, x - 29.2, z - 21 + i * 14, 0.8 + R() * 0.3);
        if (D.outer) { // własne ulice wokół kwartału drugiego pierścienia
          const AS = '#55585b', rd = (cx, cz, w, d) => op.quad([cx - w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz + d / 2], [cx + w / 2, 0.004, cz - d / 2], [cx - w / 2, 0.004, cz - d / 2], AS, 9);
          rd(x, z + 35, 80, 10); rd(x, z - 35, 80, 10); rd(x + 35, z, 10, 60); rd(x - 35, z, 10, 60);
          for (let k = -30; k < 30; k += 6) { op.quad([x + k - 1.5, 0.02, z + 35.09], [x + k + 1.5, 0.02, z + 35.09], [x + k + 1.5, 0.02, z + 34.91], [x + k - 1.5, 0.02, z + 34.91], '#ece9df', 9); }
        }
        // pole: dwa pasy upraw w poprzek kwartału i miedza
        const rot = (k + d) % 2, a = F[(d * 2 + k) % 5], e = F[(d * 2 + k + 2) % 5];
        const fq = (x0, z0, x1, z1, cc) => lk.quad([x0, -0.02, z1], [x1, -0.02, z1], [x1, -0.02, z0], [x0, -0.02, z0], cc, 2);
        if (rot) { fq(x - 30, z - 30, x - 1, z + 30, a); fq(x + 1, z - 30, x + 30, z + 30, e); lk.box(x, -0.02, z, 2, 0.06, 60, '#7d9a4d'); } else { fq(x - 30, z - 30, x + 30, z - 1, a); fq(x - 30, z + 1, x + 30, z + 30, e); lk.box(x, -0.02, z, 60, 0.06, 2, '#7d9a4d'); }
        if (R() < 0.6) for (let i = 0; i < 3; i++) lk.cyl(x - 20 + R() * 40, 0.65, z - 20 + R() * 40, 0.65, 0.65, 1.2, 10, '#d9c27a', 'x');
        if (k === 0) { const t = M.sign('TEREN POD ZABUDOWĘ\n' + D.n.toUpperCase(), 7, 2.6, '#f7c600', '#17181a'); t.position.set(x, 2.6, z + 31); lg.add(t); sg = t; lk.box(x - 3.2, 0, z + 30.95, 0.16, 3.9, 0.16, '#3d4145'); lk.box(x + 3.2, 0, z + 30.95, 0.16, 3.9, 0.16, '#3d4145'); }
      });
      og.add(op.mesh()); lg.add(lk.mesh());
      og.visible = false; dg.push({ og, lg, sg, blocks: D.blocks });
    });
  }
  function districtState(n) {
    if (S.dn === n) return; S.dn = n; let bx = 170, bz = 130;
    dg.forEach((g, d) => { if (!g) return; const on = d < n; g.og.visible = on; g.lg.visible = !on; if (on) g.blocks.forEach(([c, r]) => { const [x, z] = bc(c, r); bx = Math.max(bx, Math.abs(x) + 30); bz = Math.max(bz, Math.abs(z) + 30); }); });
    if (n >= RING) { bx = Math.max(bx, 410); bz = Math.max(bz, 370); }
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
    window.ASSETS[name].parts.forEach((pt) => [['s', solid], ['g', glass], ['l', M.lightMat]].forEach(([k, mt]) => {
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
    dg.forEach((q, d) => { if (!q) return; const p = q.sg.position.clone(); q.lg.remove(q.sg); q.sg = M.sign('TEREN POD ZABUDOWĘ\n' + DIST[d].n.toUpperCase(), 7, 2.6, '#f7c600', '#17181a'); q.sg.position.copy(p); q.lg.add(q.sg); });
  }

  // ---------- ulepszenia widoczne na budynku ----------
  // siatka wysokości z gotowej bryły (co metr): gdzie jest dach, a gdzie wolny trawnik
  function heights(b) {
    const N = 28, H = new Float32Array(N * N), NX = new Float32Array(N * N * 3), a = new T.Vector3(), e = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3();
    b.children.forEach((m) => {
      const p = m.geometry && m.geometry.attributes.position; if (!p || !m.geometry.attributes.aP) return;
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); e.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(e).sub(a).cross(u.copy(c).sub(a)); const L = n.length(); if (!L || n.y / L < 0.3) continue; n.divideScalar(L);
        const x0 = Math.max(0, Math.floor(Math.min(a.x, e.x, c.x) + 14)), x1 = Math.min(N - 1, Math.floor(Math.max(a.x, e.x, c.x) + 14)), z0 = Math.max(0, Math.floor(Math.min(a.z, e.z, c.z) + 14)), z1 = Math.min(N - 1, Math.floor(Math.max(a.z, e.z, c.z) + 14)), d = (e.x - a.x) * (c.z - a.z) - (c.x - a.x) * (e.z - a.z); if (!d) continue;
        for (let X = x0; X <= x1; X++) for (let Z = z0; Z <= z1; Z++) { const x = X - 13.5, z = Z - 13.5, s = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, t = ((e.x - a.x) * (z - a.z) - (x - a.x) * (e.z - a.z)) / d; if (s < -0.001 || t < -0.001 || s + t > 1.001) continue; const y = a.y + s * (e.y - a.y) + t * (c.y - a.y), k = Z * N + X; if (y > H[k]) { H[k] = y; NX[k * 3] = n.x; NX[k * 3 + 1] = n.y; NX[k * 3 + 2] = n.z; } }
      }
    });
    const at = (x, z) => { const X = Math.floor(x + 14), Z = Math.floor(z + 14); return X < 0 || Z < 0 || X >= N || Z >= N ? -1 : Z * N + X; };
    return { h: (x, z) => { const k = at(x, z); return k < 0 ? 0 : H[k]; }, n: (x, z) => { const k = at(x, z); return k < 0 ? [0, 1, 0] : [NX[k * 3], NX[k * 3 + 1], NX[k * 3 + 2]]; }, max: (x, z, r) => { let m = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const k = at(x + i, z + j); if (k >= 0) m = Math.max(m, H[k]); else m = 99; } return m; } };
  }
  function extras(b, pl, ry) {
    const I = pl.imp, B = M.building(pl.type, pl.vr), W = B.W, D = B.D, cx = B.cx, o = grp(), g = new G(), gl = new G(), li = new G(), R = rng(pl.vr + 5), F = heights(b), V3 = T.Vector3;
    const e4 = new T.Euler(), q4 = new T.Quaternion(), one = new V3(1, 1, 1), at = (n, x, y, z, rot, sc, tint, lit) => { const m = new T.Matrix4().compose(new V3(x, y, z), rot && rot.isQuaternion ? rot : q4.setFromEuler(e4.set(0, rot || 0, 0)), one.clone().multiplyScalar(sc || 1)); window.ASSETS[n].parts.forEach((p) => { M.putM(g, n, p.n, 's', m, tint); M.putM(gl, n, p.n, 'g', m, tint, lit); M.putM(li, n, p.n, 'l', m, tint); }); };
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
      if (c) { const n = Math.max(1, Math.round((c.h + 0.6) / 3.2)), k = (c.h + 0.6) / (n * 3.2), rot = Math.atan2(c.i, c.j), m = new T.Matrix4(); for (let f = 0; f < n; f++) { m.compose(new V3(c.x, f * 3.2 * k, c.z), q4.setFromEuler(e4.set(0, rot, 0)), new V3(1, k, 1)); const nm = f ? 'winda_seg' : 'winda_dol'; M.putM(g, nm, 'body', 's', m); M.putM(gl, nm, 'body', 'g', m, null, 0.35); } at('winda_gora', c.x, c.h + 0.6, c.z, rot); at('winda_kabina', c.x, 3.2 * k * Math.floor(n * (0.3 + R() * 0.5)) + 0.3, c.z, rot); }
    }
    const used = [];
    if (I.garaz) { const c = [[-10.6, 10], [10.6, 10], [10.6, -10], [-10.6, -10]].map(([x, z], i) => ({ x, z, m: F.max(x, z, 2) + i * 0.05 })).sort((a, e) => a.m - e.m)[0]; used.push([c.x, c.z, 4.2]); at('zjazd', c.x, 0, c.z, c.z > 0 ? 0 : Math.PI); }
    if (I.ogrod) {
      const FL = ['#d4213d', '#f7c600', '#e88ac0', '#8a5ac8'], big = pl.vr % 2 ? 'pergola' : 'fontanna'; let n = 0;
      for (let k = 0; k < 220 && n < 11; k++) {
        const x = (R() - 0.5) * 25, z = (R() - 0.5) * 25, r = n ? 1 : 2; if (F.max(x, z, r) > 0.16 || used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r + 0.4)) { if (!n && k > 90) n = 1; continue; } used.push([x, z, r + 0.4]);
        const f = z > 0 ? 0 : Math.PI; if (!n) at(big, x, 0, z, f, 1, [FL[pl.vr % 4]]); else if (n < 6) { const t = n % 2 ? 'drzewo_a' : 'drzewo_b', sc = 0.8 + R() * 0.4, m = new T.Matrix4().compose(new V3(x, 0, z), q4.setFromEuler(e4.set(0, R() * 6, 0)), new V3(sc, sc, sc)); if (M.has(t)) { M.putM(g, t, 'trunk', 's', m); const a = g.c.length; M.putM(g, t, 'crown', 's', m); const c = new T.Color(n % 3 ? '#5d8c3a' : '#6c9a41'); for (let i = a; i < g.c.length; i += 3) { g.c[i] *= c.r; g.c[i + 1] *= c.g; g.c[i + 2] *= c.b; } } } else if (n < 9) at('rabata', x, 0, z, R() * 6, 0.95, [FL[(n + pl.vr) % 4]]); else at('lawka', x, 0, z, f);
        n++;
      }
    }
    if (I.ilu) {
      // świecące listwy na krawędziach i reflektory przy ziemi
      const C = '#ffe6b0', hs = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => ({ i, j, h: F.h(cx + i * (W / 2 - 0.8), j * (D / 2 - 0.8)) }));
      hs.forEach((q, k) => { if (q.h < 3) return; gl.box(cx + q.i * (W / 2 + 0.12), 0.5, q.j * (D / 2 + 0.12), 0.24, q.h - 0.5, 0.24, C, { p: 1.5 }); at('reflektor', cx + q.i * (W / 2 - 0.6), 0.05, q.j * Math.min(13.4, D / 2 + 1.3), q.j > 0 ? 0 : Math.PI); const e = hs[(k + 1) % 4]; if (Math.abs(e.h - q.h) < 0.3) { const y = q.h - 0.3; if (q.j === e.j) gl.box(cx, y, q.j * (D / 2 + 0.14), W, 0.22, 0.2, C, { p: 1.5 }); else gl.box(cx + q.i * (W / 2 + 0.14), y, 0, 0.2, 0.22, D, C, { p: 1.5 }); } });
    }
    if (!g.empty) o.add(g.mesh()); if (!gl.empty) o.add(gl.mesh(glass, false)); if (!li.empty) o.add(li.mesh(M.lightMat, false)); return o;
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
    U.night.value = smooth(n, 0.25, 0.9); U.snow.value = L.snow; glass.envMapIntensity = lerp(1.15, 0.12, n) * (1 - L.gloom * 0.3); if (seaMat) seaMat.envMapIntensity = glass.envMapIntensity * 0.75; lampMat.color.set('#cfd2d2').lerp(new T.Color('#ffdca0').multiplyScalar(1.6), U.night.value); poolMat.opacity = U.night.value * 0.5; S.pool.visible = poolMat.opacity > 0.01;
    const mo = state ? Sim.dateOf(state.day).getUTCMonth() : 4, cr = mo >= 8 && mo <= 10 ? '#ffc07a' : mo === 11 || mo <= 1 ? '#b9a99a' : mo <= 3 ? '#e6ff9e' : '#ffffff'; crownMat.color.lerp(new T.Color(cr), Math.min(1, dt));
    grass.color.copy(S.tint).lerp(new T.Color('#f4e2b8'), mo >= 9 || mo <= 1 ? 0.5 : 0);
    clouds.children.forEach((c) => { c.position.x += dt * c.userData.v; if (c.position.x > 950) c.position.x = -950; }); clouds.children[0].material.emissiveIntensity = 0.5 * (1 - n * 0.93) * (1 - L.gloom * 0.5); clouds.children[0].material.color.copy(L.hor).lerp(new T.Color('#ffffff'), 0.7 * (1 - n)).multiplyScalar(1 - L.gloom * 0.3 - n * 0.35);
    HU.h.value.copy(L.hor); HU.l.value.copy(L.c).lerp(L.h, 0.45).multiplyScalar(lerp(1.05, 0.16, n) * (1 - L.gloom * 0.35)); HU.k.value = lerp(0.34, 0.5, L.gloom);
    const tx = S.walk ? wk.x : ctl.x, tz = S.walk ? wk.z : ctl.z, ext = S.walk ? 45 : clamp(ctl.d * 0.8, 45, 150), c = sun.shadow.camera;
    if (Math.abs(c.right - ext) > 4) { c.left = c.bottom = -ext; c.right = c.top = ext; c.updateProjectionMatrix(); }
    const st = ext * 2 / sun.shadow.mapSize.x * 4; sun.target.position.set(Math.round(tx / st) * st, 0, Math.round(tz / st) * st); sun.position.copy(sun.target.position).addScaledVector(L.dir, 230); sun.target.updateMatrixWorld();
    const wet = w === 'deszcz' || w === 'burza'; rain.visible = wet && !S.calm; snow.visible = w === 'snieg' && !S.calm;
    [rain, snow].forEach((q, j) => { if (!q.visible) return; q.userData.o = (q.userData.o + dt * (j ? 5 : 48)) % 45; q.position.set(S.walk ? wk.x : cam.position.x * 0.45 + ctl.x * 0.55, -q.userData.o, S.walk ? wk.z : cam.position.z * 0.45 + ctl.z * 0.55); });
  }

  // ---------- baza firmy ----------
  let hq = null, hqSig = '';
  function buildHQ(s) {
    const st = Object.keys(MAT).map((k) => Math.min(5, Math.ceil(s.stock[k] / 14)));
    const parked = s.mach.filter((m) => !m.site).map((m) => m.k);
    const sig = JSON.stringify([s.upg, st, parked, s.name]); if (sig === hqSig) return; hqSig = sig;
    if (hq) dispose(hq); hq = grp(scene); hq.position.set(BASE.x, 0, BASE.z);
    const g = new G(), gl = new G(), b = new M.B(5), u = s.upg, AC = '#f7c600', RG = rng(2);
    g.quad([-28, 0.01, 28], [28, 0.01, 28], [28, 0.01, -28], [-28, 0.01, -28], '#8e8c86'); g.box(-14, 0, 15, 20, 0.06, 17, '#9d9a92');
    for (let i = 0; i < 28; i++) { const q = -27 + i * 2; if (Math.abs(q - 8) > 5) g.box(q, 0, 27.6, 1.9, 1.6, 0.08, '#3d4145', { p: 3 }); g.box(q, 0, -27.6, 1.9, 1.6, 0.08, '#3d4145', { p: 3 }); g.box(27.6, 0, q, 0.08, 1.6, 1.9, '#3d4145', { p: 3 }); g.box(-27.6, 0, q, 0.08, 1.6, 1.9, '#3d4145', { p: 3 }); }
    [3, 13].forEach((x) => g.box(x, 0, 27.6, 0.6, 3.4, 0.6, AC)); g.box(13.5, 0, 25.4, 2.2, 2.6, 2.2, '#f2f2ea'); gl.box(13.5, 1.1, 25.4, 2.3, 1, 2.3, '#22313a'); g.box(13.5, 2.6, 25.4, 2.8, 0.2, 2.8, '#3d4145');
    [[-22, 23, '#b5342b'], [-17, 23, '#d9d7d0'], [-12, 23, '#2c5f9e']].forEach((q) => { const a = M.carMesh(q[2]); a.position.set(q[0], 0.06, q[1]); a.rotation.y = Math.PI / 2; hq.add(a); }); b.tree(g, -25.5, 8, 1); b.tree(g, -25.5, 20, 1.1); b.tree(g, 24.5, 24, 1.2);
    // biuro rośnie z poziomem
    const n = 1 + u.biuro, W = 13, D = 9; b.steps = [];
    const y = b.body({ W, D, n, fh: 3.3, wall: (f, sd) => (f === 0 ? '#3d4145' : sd % 2 ? AC : '#f2f0ea'), fr: '#2b2e30', ops: (sd, f) => (sd === 0 ? (f ? [-4.2, 0, 4.2].map((q) => ({ u: q, w: 3.2, y: 0.7, h: 2 })) : [{ u: -4, w: 3.4, y: 0.4, h: 2.3 }, { u: 0.4, w: 2.2, y: 0.02, h: 2.6 }, { u: 4.3, w: 2.8, y: 0.4, h: 2.3 }]) : sd === 2 ? [-3, 3].map((q) => ({ u: q, w: 2, y: 0.8, h: 1.6 })) : [{ u: 0, w: 3, y: 0.8, h: 1.7 }]) }); b.flat({ W, D, y, h: 0.7, col: '#3d4145' });
    const bo = new G(), bg = new G(); b.steps.forEach((q) => { bo.add(q.s); bg.add(q.g); }); const of = grp(hq); of.position.set(-17, 0, 14); of.add(bo.mesh(), bg.mesh(glass, false));
    const sg = M.sign(s.name.toUpperCase(), 10.5, 1.5, AC, '#17181a'); sg.position.set(0, y + 1.6, D / 2 + 0.05); of.add(sg); bo.p = []; const ps = new G(); [-4, 4].forEach((q) => ps.box(q, y, D / 2 - 0.1, 0.15, 1.4, 0.15, '#3d4145')); of.add(ps.mesh());
    // magazyn
    const mw = 12 + Math.min(4, u.magazyn) * 2.6, mh = 4.4 + u.magazyn * 0.35, mx = -26 + mw / 2 + 0.5; g.box(mx, 0, -18, mw, mh, 13, '#b9bfc1', { p: 3 }); g.box(mx, mh, -18, mw + 0.5, 0.35, 13.5, '#3d4145'); g.box(mx, mh - 0.7, -18, mw + 0.1, 0.5, 13.1, AC); for (let i = 0; i < Math.floor(mw / 5.4); i++) g.box(mx - mw / 2 + 3 + i * 5.2, 0, -11.45, 3.6, 3.2, 0.1, '#e9e7e0', { p: 2 });
    // kontenery socjalne
    for (let i = 0; i <= u.socjal; i++) { const X = 22.5, Z = -21 + (i % 3) * 6.5, Y = Math.floor(i / 3) * 2.7; g.box(X, Y, Z, 7, 2.6, 2.7, i % 2 ? '#2c6fb0' : '#e8e6df', { p: 3 }); gl.box(X - 0.8, Y + 1, Z + 1.36, 1.6, 1, 0.06, '#22313a', { p: 0.8 }); g.box(X + 1.6, Y + 0.1, Z + 1.36, 0.9, 2.1, 0.06, '#3d4145'); }
    if (u.warsztat) { g.box(21, 0, 4, 10, 4.6, 8, '#d9d5ca', { p: 3 }); g.box(21, 4.6, 4, 10.5, 0.3, 8.5, '#c8371e'); g.box(15.95, 0, 4, 0.1, 3.8, 5, '#8d9194', { p: 2 }); }
    // zapasy na placu
    const X0 = [0.5, 4.6, 8.7, 0.5, 4.6, 8.7, 12.8], Z0 = [-21, -21, -21, -14, -14, -14, -21], fx = mx + mw / 2 > -2 ? 3 : 0;
    Object.keys(MAT).forEach((k, i) => { for (let q = 0; q < st[i]; q++) { const x = X0[i] + fx, z = Z0[i] + (q % 2) * 1.8, yy = Math.floor(q / 2) * 1.1; if (k === 'beton') g.cyl(x, 0, z + 1, 1.2, 1.2, 1.2 + q * 0.6, 12, '#c9c7c0'); else if (k === 'stal') for (let j = 0; j < 5; j++) g.box(x - 0.6 + j * 0.25, q * 0.25, z - (q % 2) * 1.8 + 1, 0.12, 0.12, 5, '#7c4a35'); else if (k === 'drewno') for (let j = 0; j < 4; j++) g.box(x - 0.7 + j * 0.45, q * 0.3, z - (q % 2) * 1.8 + 1, 0.4, 0.26, 4.6, shade(M.WOOD, 0.9 + RG() * 0.2)); else { g.box(x, yy, z, 1.5, 0.12, 1.5, '#a87b45'); g.box(x, yy + 0.12, z, 1.4, 0.9, 1.4, { cegla: M.RAW, dach: '#8a3b2b', inst: '#c9dfe6', wyk: '#efe9da' }[k], { p: 1 }); } } });
    hq.add(g.mesh(), gl.mesh(glass, false));
    const mk = { koparka: () => M.excavator(), pompa: () => M.mixer(), tir: () => M.truck('#2c6fb0', 'flat'), zuraw: () => { const q = new G(); for (let i = 0; i < 3; i++) { q.box(0, 0.1 + i * 1.2, 0, 9, 0.2, 0.2, '#f0b310'); q.box(0, 0.1 + i * 1.2, 1.4, 9, 0.2, 0.2, '#f0b310'); for (let j = 0; j < 6; j++) q.box(-4 + j * 1.6, 0.1 + i * 1.2, 0.7, 0.14, 0.14, 1.4, '#f0b310', { ry: 0.5 }); } return q.mesh(); }, ruszt: () => { const q = new G(); for (let i = 0; i < 8; i++) { q.box(0, i * 0.18, 0, 5, 0.1, 1.6, i % 2 ? '#aab0b3' : M.WOOD); } return q.mesh(); } };
    parked.slice(0, 8).forEach((k, i) => { const m = mk[k](); m.position.set(-4 + (i % 4) * 6.4, 0, 3 + Math.floor(i / 4) * 9); m.rotation.y = -Math.PI / 2; if (m.userData.anim) m.userData.anim(m.userData, 0, false); hq.add(m); });
  }

  // brygadzista ma niebieską kamizelkę i biały kask
  const man = (w, i) => (w.fore ? M.person('#2c6fb0', '#ffffff') : M.person(i % 3 ? '#e8601f' : '#d7df2a', TRADE[w.trade].c));
  const withFore = (p, L) => (!p.firm && Sim.foreAt(state, p) ? [{ fore: 1, trade: 'fore' }].concat(L) : L);

  // ---------- plac budowy ----------
  const FH = { willa: 3.1, kamienica: 3.4, szkola: 3.5, blok: 2.95, szpital: 3.4, biurowiec: 3.6, wiezowiec: 3.6, remiza: 3.9, hotel: 3.2, parking: 3, apartamentowiec: 3.1, galeria: 5, kampus: 3.6, rezydencja: 3.1, drapacz: 3.5 };
  class Site {
    constructor(p) {
      this.p = p; this.o = grp(scene); const q = PLOT[p.plot]; this.o.position.set(q.x, 0, q.z); this.o.rotation.y = q.ry;
      this.b = M.building(p.type, p.vr); this.st = {}; this.drop = []; this.men = []; this.mach = {}; this.sig = ''; this.R = rng(p.id);
      const b = this.b, w = b.W + 2.4, d = Math.min(26, b.D + 2.4); this.pw = w; this.pd = d;
      this.rim = flatShape(28, 28, [{ x: b.cx, z: 0, w, d }], dirt); this.full = flatShape(28, 28, [], dirt); this.full.visible = false; this.o.add(this.rim, this.full);
      this.pit = grp(this.o); const g = new G(), c = '#7d6143', W = w / 2, D = d / 2; [[[-W, 0, -D], [W, 0, -D]], [[W, 0, D], [-W, 0, D]], [[W, 0, -D], [W, 0, D]], [[-W, 0, D], [-W, 0, -D]]].forEach(([a, e]) => g.quad([a[0], -1, a[2]], [e[0], -1, e[2]], [e[0], 0, e[2]], [a[0], 0, a[2]], c)); g.quad([-W, -1, D], [W, -1, D], [W, -1, -D], [-W, -1, -D], '#8a6c4a'); this.pit.add(g.mesh(solid, false)); this.pit.position.x = b.cx;
      this.props = M.siteProps(this.R); this.o.add(this.props);
      const t = M.sign((p.own ? 'WŁASNA INWESTYCJA' : 'TABLICA BUDOWY') + '\n' + TYPE[p.type].n + '\nWykonawca: ' + (p.firm || state.name), 2.9, 1.7, p.firm ? '#e9e7e0' : '#f7c600', '#17181a'); t.position.set(11.75, 2.1, 13.3); this.o.add(t);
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
          const a = new G(), b = new G(); all.forEach((x) => { if (!x.raw) { a.add(x.s); b.add(x.g); } }); if (!a.empty) v.g.add(a.mesh()); if (!b.empty) v.g.add(b.mesh(glass, false)); this.b.signs.forEach((q) => { if (q.st === s.k) v.g.add(M.signMesh(q)); });
        } else {
          all.forEach((x, i) => { if (v.m[i] || s.done < x.at + 0.004) return; const g = v.m[i] = grp(v.g); if (!x.s.empty) g.add(x.s.mesh()); if (!x.g.empty) g.add(x.g.mesh(glass, false)); if (!first) { g.position.y = 2.4; this.drop.push({ g, t: 0, k: s.k }); } });
          this.b.signs.forEach((q, i) => { if (q.st === s.k && s.done > q.at && !v.m['s' + i]) v.g.add(v.m['s' + i] = M.signMesh(q)); });
        }
      }
      this.drop = this.drop.filter((d) => { d.t = Math.min(1, d.t + dt * 2.6); const e = 1 - d.t; d.g.position.y = 2.4 * e * e * e; if (d.t >= 1) { puff(this.o, (this.R() - 0.5) * this.b.W, 0.4, this.b.D / 2, 3); return false; } return true; });
      // rekwizyty etapu
      const sg = cur; if (sg !== this.ps) { this.ps = sg; if (this.pl) dispose(this.pl); this.pl = M.pile(cur, TYPE[p.type].cap > 10); if (this.pl) this.o.add(this.pl); }
      const wy = this.stage('wyk').done, sc = TYPE[p.type].scaffold && wy > 0.005 && wy < 0.8; if (sc && !this.sc) { const h = { kamienica: 14, szkola: 11, blok: 21, szpital: 20.5, dom: 4.4, willa: 6.4, przedszkole: 4.4, hotel: 20 }[p.type]; this.sc = M.scaffold(this.b.W, this.b.D, h); this.sc.position.x = this.b.cx; this.o.add(this.sc); } else if (!sc && this.sc) { dispose(this.sc); this.sc = null; }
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
      if (sig !== this.sig) { this.sig = sig; this.men.forEach((m) => dispose(m.o)); this.men = crew.map((w, i) => { const o = man(w, i); const m = { o, x: (this.R() - 0.5) * 22, z: 9 + this.R() * 3, y: 0, w: 0, ph: this.R() * 6, up: false }; o.position.set(m.x, 0, m.z); this.o.add(o); this.aim(m); return m; }); }
      const top = FH[p.type] ? Math.floor(Math.min(0.999, ko) * TYPE[p.type].floors + 0.22) * FH[p.type] + 0.15 : 0.15;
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
    kill() { this.men.forEach((m) => dispose(m.o)); dispose(this.o); }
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
      const t = M.sign('WIELKA INWESTYCJA\n' + TYPE[p.type].n + '\nWykonawca: ' + (p.firm || state.name), 5.2, 3, p.firm ? '#e9e7e0' : '#f7c600', '#17181a'); t.position.set(16, 3.1, D + 0.5); this.o.add(t);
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
      if (sig !== this.sig) { this.sig = sig; this.men.forEach((m) => dispose(m.o)); this.men = crew.map((w, i) => { const o = man(w, i); const m = { o, x: (this.R() - 0.5) * 90, z: (this.R() - 0.5) * 80, ph: this.R() * 6, w: 0 }; o.position.set(m.x, 0, m.z); this.o.add(o); this.aim(m); return m; }); }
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
    kill() { this.men.forEach((m) => dispose(m.o)); dispose(this.o); Object.values(this.mats).forEach((m) => m.dispose()); }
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
  function confetti(i, h) { const q = PLOT[i]; for (let k = 0; k < 150; k++) { const a = Math.random() * 6.28, s = 3 + Math.random() * 7; emitP(q.x, Math.min(h || 8, 60) * 0.8, q.z, [Math.cos(a) * s, 6 + Math.random() * 9, Math.sin(a) * s], CF[k % 5], 3 + Math.random(), 9); } }
  function tickPuffs(dt) { const a = puffs.m.geometry.attributes.position; puffs.a.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.vy -= p.g * dt; const d = p.g ? Math.max(0, 1 - dt * 1.2) : 1; p.vx *= d; p.vz *= d; if (p.vy < -3) p.vy = -3; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.l <= 0) p.y = -99; } a.setXYZ(i, p.x, p.y, p.z); }); a.needsUpdate = true; }

  // ---------- ruch uliczny ----------
  function traffic() {
    const C = ['#b5342b', '#d9d7d0', '#2c5f9e', '#3a3d40', '#e0b13a', '#4d7a5a', '#8d9194']; const R = rng(21);
    const LH = [-105, 105, -35, 35, -105, 105, -175, 175, 105, -105, 35], LV = [-70, 70, 0, -140, 70, -70, 140, 0, 210, -210, 70];
    for (let i = 0; i < 22; i++) { const h = i % 2 === 0, dir = R() < 0.5 ? 1 : -1, o = M.carMesh(C[i % 7]); scene.add(o); const line = h ? LH[(i / 2) | 0] : LV[(i / 2) | 0], lim = (h ? HL(line) : VL(line)) - 6; cars.push({ o, h, dir, line, lim: Math.min(330, lim), u: (R() - 0.5) * 2 * Math.min(330, lim), v: 9 + R() * 4, s: 8, len: 4.4 }); }
    if (M.has('autobus')) [[105, 1], [-70, -1]].forEach(([line, dir], k) => { const o = M.bus(); scene.add(o); cars.push({ o, h: !k, dir, line, lim: 330, u: k * 120 - 60, v: 8.5, s: 8, len: 12.2 }); });
    for (let i = 0; i < 12; i++) { const o = M.person(['#7d5aa6', '#2f6b4c', '#c8476a', '#3a5f8c', '#d8c48f'][i % 5], ['#4a2f20', '#d9b26a', '#1d1d1f'][i % 3], true); scene.add(o); const [x, z] = bc(i % 4, i % 3); peds.push({ o, x, z, u: R() * 232, d: i % 2 ? 1 : -1, ph: i }); }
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
      if (c.truck && c.wait > 0) { const g = c.stop - c.u; if (g < 24) tv = Math.min(tv, Math.max(0, g * 0.8)); if (g < 0.8) { c.wait -= dt; tv = 0; } }
      c.s += clamp(tv - c.s, -22 * dt, 6 * dt); if (c.s < 0) c.s = 0; c.u += c.s * dt;
      const lim = c.lim || 330; if (c.u > lim) { if (c.truck) { dispose(c.o); cars.splice(i, 1); continue; } c.u = -lim; }
      const off = 2.5 * c.dir; if (c.h) { c.o.position.set(c.u * c.dir, 0, c.line + off); c.o.rotation.y = c.dir > 0 ? 0 : Math.PI; } else { c.o.position.set(c.line - off, 0, c.u * c.dir); c.o.rotation.y = c.dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
    }
    peds.forEach((p) => { p.u = (p.u + p.d * dt * 1.3 + 232) % 232; const s = Math.floor(p.u / 58), k = p.u % 58 - 29; const q = [[k, -29, 0], [29, k, -Math.PI / 2], [-k, 29, Math.PI], [-29, -k, Math.PI / 2]][s]; p.o.position.set(p.x + q[0], 0.14, p.z + q[1]); p.o.rotation.y = q[2] + (p.d < 0 ? Math.PI : 0); p.ph += dt * 6; const a = Math.sin(p.ph) * 0.5, u = p.o.userData; u.ll.rotation.z = a; u.lr.rotation.z = -a; u.al.rotation.z = -a; u.ar.rotation.z = a; u.ar.children[1].visible = false; });
  }

  // ---------- synchronizacja ze stanem gry ----------
  function sync(s, dt) {
    setCity(s.city || 'debowiec'); districtState(s.distOpen || 1);
    s.plots.forEach((pl, i) => {
      const p = pl.st === 'site' ? s.projects.find((x) => x.id === pl.pid) : pl.st === 'rival' ? (s.rivals || []).find((x) => x.id === pl.rid) : null;
      const sig = pl.st === 'site' ? 's' + pl.pid : pl.st === 'rival' ? 'r' + pl.rid : pl.st === 'built' ? 'b' + pl.type + pl.vr + (pl.imp ? Object.keys(pl.imp).sort().join('') : '') : pl.st + (pl.vr || '') + (pl.land ? 'L' : '');
      let v = views[i];
      if (!v || v.sig !== sig) {
        if (v) { if (v.site) v.site.kill(); else dispose(v.o); }
        v = views[i] = { sig, h: 5 };
        if (p) { v.site = TYPE[p.type].mega ? new MegaSite(p) : new Site(p); v.h = v.site.b.H; } else {
          const q = PLOT[i]; v.o = grp(scene); v.o.position.set(q.x, 0, q.z); v.o.rotation.y = q.ry;
          if (pl.mega) {
            const pz = flatShape(118, 104, [], grass); pz.position.y = -0.03; v.o.add(pz);
            if (pl.st === 'built') { const b = M.asset(pl.type, { lit: 0.6 }); v.o.add(b); v.h = new T.Box3().setFromObject(b).max.y; }
            else { const g = new G(); [[-57, -50], [57, -50], [-57, 50], [57, 50]].forEach(([x, z]) => { g.box(x, 0, z, 0.25, 1.4, 0.25, '#d4213d'); }); g.box(13.4, 0, 50.4, 0.15, 4.6, 0.15, '#8d9194'); g.box(18.6, 0, 50.4, 0.15, 4.6, 0.15, '#8d9194'); v.o.add(g.mesh()); const t = M.sign('TEREN INWESTYCYJNY MIASTA\n' + TYPE[pl.mega].n, 5.2, 2.2, '#f2f0ea', '#17181a'); t.position.set(16, 3.3, 50.5); v.o.add(t); v.h = 5; }
          } else v.o.add(flatShape(28, 28, [], grass));
          if (pl.mega) { /* gotowe */ } else if (pl.st === 'built') { const b = M.finished(pl.type, pl.vr); v.o.add(b); v.h = b.userData.H; if (pl.imp) v.o.add(extras(b, pl, q.ry)); } else if (pl.st === 'ruin') v.o.add(M.finished('ruin', pl.vr || 1));
          else { const g = new G(), b = new M.B(i + 3); for (let k = 0; k < 9; k++) g.blob(-12 + b.R() * 24, 0, -12 + b.R() * 24, 0.35 + b.R() * 0.5, '#7f9a4d', 0.7, b.R); g.box(9.6, 0, 12, 0.1, 1.9, 0.1, '#8a5a2b'); g.box(12, 0, 12, 0.1, 1.9, 0.1, '#8a5a2b'); v.o.add(g.mesh()); const t = pl.land ? M.sign('TWOJA DZIAŁKA', 2.8, 0.9, '#1f8f6a', '#ffffff') : M.sign('DZIAŁKA ' + (i + 1), 2.8, 0.9, '#f2f0ea', '#17181a'); t.position.set(10.8, 1.6, 12.08); v.o.add(t); if (b.R() < 0.6) { const h = new G(); b.tree(h, -10 + b.R() * 4, -9, 1 + b.R() * 0.5); v.o.add(h.mesh()); } }
        }
      }
      if (v.site && p) { v.site.p = p; v.site.update(dt); }
    });
    for (let i = s.plots.length; i < views.length; i++) { const v = views[i]; if (v) { if (v.site) v.site.kill(); else dispose(v.o); } }
    views.length = Math.min(views.length, s.plots.length);
    buildHQ(s);
  }
  function reset() { S.dn = 0; views.forEach((v) => { if (v.site) v.site.kill(); else dispose(v.o); }); views.length = 0; hqSig = ''; for (let i = cars.length - 1; i >= 0; i--) if (cars[i].truck) { dispose(cars[i].o); cars.splice(i, 1); } }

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
    canvas.addEventListener('pointerdown', (e) => { try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* syntetyczne zdarzenie */ } pt.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button }); moved = 0; last = null; pinch = 0; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); });
    canvas.addEventListener('pointermove', (e) => {
      const p = pt.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') S.hv = [e.clientX, e.clientY]; return; }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; if (S.title) return;
      if (S.walk) { wk.yaw -= dx * 0.0045; wk.pitch = clamp(wk.pitch - dy * 0.0035, -1.2, 1.3); return; }
      if (pt.size === 2) { const [a, b] = [...pt.values()], d = Math.hypot(a.x - b.x, a.y - b.y), an = Math.atan2(a.y - b.y, a.x - b.x); if (pinch) { ctl.gd = clamp(ctl.gd * pinch / d, 22, 260); let q = an - pang; if (Math.abs(q) < 1) ctl.gyaw += q; ctl.gp = clamp(ctl.gp + dy * 0.0015, 0.16, 1.45); } pinch = d; pang = an; return; }
      if (p.b === 2 || p.b === 1 || e.ctrlKey || e.shiftKey) { ctl.gyaw -= dx * 0.006; ctl.gp = clamp(ctl.gp + dy * 0.005, 0.1, 1.5); } else if (moved > 6) panBy(dx, dy);
    });
    const up = (e) => { const p = pt.get(e.pointerId); if (!p) return; pt.delete(e.pointerId); pinch = 0; if (moved < 8 && p.b === 0 && e.type === 'pointerup' && !S.title && !S.walk && S.onPick) S.onPick(pick(e.clientX, e.clientY)); };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { S.hv = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (S.title) return; if (S.walk) { climb(e.deltaY < 0 ? 1 : -1); return; } ctl.gd = clamp(ctl.gd * Math.exp(clamp(e.deltaY, -120, 120) * 0.0013), 22, 260); }, { passive: false });
    const typing = () => { const a = document.activeElement; return a && /INPUT|SELECT|TEXTAREA/.test(a.tagName); };
    addEventListener('keydown', (e) => { if (!typing() && !e.ctrlKey && !e.metaKey && !e.altKey) ctl.keys[e.code] = true; }); addEventListener('keyup', (e) => { ctl.keys[e.code] = false; }); addEventListener('blur', () => { ctl.keys = {}; });
  }
  const climb = (d) => { wk.gy = clamp(wk.gy + d * 1.75, 1.75, 110); };
  function moveCam(dt) {
    const k = ctl.keys, f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (S.pad || 0), r = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), q = (k.KeyQ ? 1 : 0) - (k.KeyE ? 1 : 0);
    if (S.walk) {
      const v = (k.ShiftLeft || k.ShiftRight ? 13 : 5.5) * dt, s = Math.sin(wk.yaw), c = Math.cos(wk.yaw); wk.x = clamp(wk.x + (-s * f + c * r) * v, -S.bx - 40, S.bx + 40); wk.z = clamp(wk.z + (-c * f - s * r) * v, -S.bz - 40, S.bz + 40); if (q) wk.yaw += q * dt * 1.8; wk.y += (wk.gy - wk.y) * Math.min(1, dt * 5);
      const bob = (f || r) && wk.y < 2 ? Math.sin(performance.now() * 0.011) * 0.045 : 0; cam.position.set(wk.x, wk.y + bob, wk.z); cam.rotation.set(wk.pitch, wk.yaw, 0, 'YXZ'); setCam(0.25, 62); return;
    }
    if (S.title) { ctl.gyaw += dt * 0.045; } else { if (f || r) panBy(-r * dt * 900, f * dt * 900); if (q) ctl.gyaw += q * dt * 1.5; if (k.KeyR) ctl.gp = clamp(ctl.gp + dt, 0.1, 1.5); if (k.KeyF) ctl.gp = clamp(ctl.gp - dt, 0.1, 1.5); if (k.Equal || k.NumpadAdd) ctl.gd = clamp(ctl.gd * (1 - dt), 22, 260); if (k.Minus || k.NumpadSubtract) ctl.gd = clamp(ctl.gd * (1 + dt), 22, 260); }
    if (S.tour && !S.title) {
      // przelot kamery: powolny obrót i co kilka sekund kolejna budowa
      ctl.gyaw += dt * 0.09; S.tourT = (S.tourT || 0) - dt;
      if (S.tourT <= 0 && state) {
        S.tourT = 9; const L = state.projects.map((p) => p.plot), list = L.length ? L : state.plots.filter((p) => p.st === 'built').map((p) => p.id);
        if (list.length) { S.tourI = ((S.tourI || 0) + 1) % list.length; const i = list[S.tourI], p = PLOT[i]; ctl.gx = p.x; ctl.gz = p.z; ctl.gd = p.r ? 200 : clamp(60 + (views[i] ? views[i].h : 10) * 1.2, 60, 170); ctl.gp = 0.4; }
      }
    }
    const e = 1 - Math.exp(-dt * (S.tour ? 0.7 : 8)); ctl.x += (ctl.gx - ctl.x) * e; ctl.z += (ctl.gz - ctl.z) * e; ctl.d += (ctl.gd - ctl.d) * e; ctl.yaw += (ctl.gyaw - ctl.yaw) * e; ctl.pitch += (ctl.gp - ctl.pitch) * e;
    const cp = Math.cos(ctl.pitch); cam.position.set(ctl.x + Math.sin(ctl.yaw) * cp * ctl.d, Math.max(1.5, Math.sin(ctl.pitch) * ctl.d + 2), ctl.z + Math.cos(ctl.yaw) * cp * ctl.d); cam.lookAt(ctl.x, 2 + (ctl.ly || 0), ctl.z); setCam(1, 40);
  }
  function setCam(near, fov) { if (cam.near !== near || cam.fov !== fov) { cam.near = near; cam.fov = fov; cam.updateProjectionMatrix(); } }
  function focus(i, d) {
    if (i && typeof i === 'object') { ctl.gx = clamp(i.x, -S.bx, S.bx); ctl.gz = clamp(i.z, -S.bz, S.bz); ctl.gd = d || 190; ctl.gp = 0.75; return; }
    const p = i === 'base' ? BASE : PLOT[i]; ctl.gx = p.x; ctl.gz = p.z; const h = i === 'base' ? 10 : views[i] ? views[i].h : 5; ctl.gd = d || (p.r ? clamp(150 + h * 0.6, 160, 250) : clamp(44 + h * 1.15, 52, 170)); ctl.gp = clamp(0.62 - h * 0.002, 0.42, 0.7);
    if (i !== 'base') { let g = (p.ry ? Math.PI : 0) + 0.5; const n = Math.round((ctl.gyaw - g) / (2 * Math.PI)); ctl.gyaw = g + n * 2 * Math.PI; }
  }
  function walk(on, i) {
    S.walk = on; if (on) { const p = i === undefined || i === 'base' || i < 0 ? { x: BASE.x + 8, z: BASE.z + 14, ry: 0 } : PLOT[i]; const f = p.ry ? -1 : 1; wk.x = p.x + (p.x === BASE.x + 8 ? 0 : 6.8 * f); wk.z = p.z + 15.5 * f; wk.yaw = p.ry; if (p.r) { wk.x = p.x + Math.sin(p.ry) * (p.r - 4); wk.z = p.z + Math.cos(p.ry) * (p.r - 4); } wk.pitch = 0.06; wk.y = wk.gy = 1.75; } else { ctl.gx = ctl.x = wk.x; ctl.gz = ctl.z = wk.z; }
  }
  const pv = new T.Vector3();
  function project(i, up) { const o = i && typeof i === 'object', p = o ? i : i === 'base' ? BASE : PLOT[i]; pv.set(p.x, (o ? 0 : views[i] ? views[i].h : 6) + (up || 3), p.z); const d = pv.distanceTo(cam.position); pv.project(cam); return { x: (pv.x + 1) / 2 * canvas.clientWidth, y: (1 - pv.y) / 2 * canvas.clientHeight, ok: pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05, d }; }

  // ---------- start ----------
  function init(cv) {
    canvas = cv; R3 = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); R3.shadowMap.enabled = true; R3.localClippingEnabled = true; R3.shadowMap.type = T.PCFSoftShadowMap; R3.toneMapping = T.ACESFilmicToneMapping; R3.toneMappingExposure = 0.92;
    scene = new T.Scene(); scene.fog = new T.Fog('#cfe0ea', 260, 760); cam = new T.PerspectiveCamera(40, 1, 1, 1600);
    sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.near = 20; sun.shadow.camera.far = 480; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.12; hemi = new T.HemisphereLight('#cfe0f0', '#8a7a5c', 1.5); scene.add(sun, sun.target, hemi);
    sky = new T.Mesh(new T.SphereGeometry(1200, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new T.Color('#3f87cc') }, hor: { value: new T.Color('#c6deec') }, sd: { value: new T.Vector3(0.4, 0.6, 0.4) }, sc: { value: new T.Color('#fff') } },
      vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 top,hor,sd,sc;void main(){vec3 n=normalize(d);float h=clamp(n.y,0.,1.);vec3 c=mix(hor,top,pow(h,.55));float s=max(dot(n,sd),0.);c+=sc*(pow(s,900.)*3.+pow(s,24.)*.22+pow(s,4.)*.08);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    const es = new T.Scene(); es.add(sky); const ground = new T.Mesh(new T.CircleGeometry(900, 24), new T.MeshBasicMaterial({ color: '#6c6f62' })); ground.rotation.x = -Math.PI / 2; ground.position.y = -8; es.add(ground); const pm = new T.PMREMGenerator(R3); const tm = R3.toneMapping; R3.toneMapping = T.NoToneMapping; glass.envMap = pm.fromScene(es, 0.02, 1, 2000).texture; R3.toneMapping = tm; scene.add(sky);
    clouds = grp(scene); const cm = new T.MeshLambertMaterial({ color: '#fff', emissive: '#ffffff', emissiveIntensity: 0.5, fog: false, transparent: true, opacity: 0.93 }), CR = rng(77);
    for (let i = 0; i < 13; i++) { const g = new G(), n = 4 + Math.floor(CR() * 4); for (let k = 0; k < n; k++) g.blob((k - n / 2) * 13 + CR() * 5, CR() * 4, CR() * 12, 9 + CR() * 9 * (1 - Math.abs(k - n / 2) / n), '#ffffff', 0.55, CR); const m = new T.Mesh(g.geo(), cm); const a = CR() * 6.28, d = 620 + CR() * 330; m.position.set(Math.cos(a) * d, 200 + CR() * 110, Math.sin(a) * d); m.userData.v = 1.2 + CR() * 1.5; clouds.add(m); }
    const mkp = (n, w, line) => { const a = [], R = rng(9); for (let i = 0; i < n; i++) { const x = (R() - 0.5) * w, y = R() * 45, z = (R() - 0.5) * w; [0, 45].forEach((o) => { a.push(x, y + o, z); if (line) a.push(x + 0.12, y + o + 1.5, z); }); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); return g; };
    rain = new T.LineSegments(mkp(1700, 130, true), new T.LineBasicMaterial({ color: '#c8dbe8', transparent: true, opacity: 0.42, fog: false })); snow = new T.Points(mkp(1500, 130), new T.PointsMaterial({ color: '#ffffff', size: 0.42, transparent: true, opacity: 0.9, map: glow(), depthWrite: false })); [rain, snow].forEach((q) => { q.userData.o = 0; q.visible = false; q.frustumCulled = false; scene.add(q); });
    world(); traffic(); initPuffs();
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
  function resize() { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; if (!w || !h) return; R3.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75) * S.q); R3.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  const frame = { n: 0, t: 0 };
  let insNow = 0, insB = 0;
  function render(s, dt, speed) {
    state = s; S.speed = speed; sync(s, dt); tickTraffic(Math.min(0.05, dt)); tickPuffs(dt); moveCam(dt); light(dt);
    insNow += ((S.walk ? 0 : S.inset) - insNow) * Math.min(1, dt * 7); insB += ((S.walk ? 0 : S.insetB) - insB) * Math.min(1, dt * 7); const w = canvas.clientWidth, h = canvas.clientHeight; if (Math.abs(insNow) > 1 || Math.abs(insB) > 1) cam.setViewOffset(w, h, insNow / 2, insB / 2, w, h); else if (cam.view && cam.view.enabled) cam.clearViewOffset();
    cam.updateMatrixWorld();
    if (S.hv && !S.walk && !S.title) { const i = pick(S.hv[0], S.hv[1]); canvas.style.cursor = i === null ? 'grab' : 'pointer'; hover.visible = typeof i === 'number'; if (hover.visible) { hover.position.set(PLOT[i].x, 0.05, PLOT[i].z); hover.scale.setScalar((PLOT[i].r || 14) / 14); } } else { hover.visible = false; canvas.style.cursor = S.walk ? 'move' : 'grab'; }
    S.sel.visible = typeof S.selected === 'number' && !S.walk; if (S.sel.visible) { S.sel.position.set(PLOT[S.selected].x, 0.08, PLOT[S.selected].z); S.sel.scale.setScalar((PLOT[S.selected].r || 14) / 14); }
    // cienie co drugą klatkę: różnicy nie widać, a karta graficzna oddycha
    sun.shadow.autoUpdate = false; S.odd = !S.odd; if (S.odd || S.walk) sun.shadow.needsUpdate = true;
    U.time.value += dt; if (S.deco) S.deco.userData.tick(U.time.value);
    sky.position.set(cam.position.x, 0, cam.position.z); // kopuła nieba zawsze wokół kamery, inaczej daleko od centrum robi się czarna dziura
    draw();
    if (S.snap) { const cb = S.snap; S.snap = null; cb(canvas.toDataURL('image/png')); }
    // automatyczne obniżenie jakości na słabszym sprzęcie
    if (dt < 0.25 && !document.hidden) { frame.n++; frame.t += dt; if (frame.n >= 90) { const f = frame.n / frame.t; S.fps = f; if (f < 26 && PP.on && PP.ok && !PP.auto) { PP.auto = true; PP.on = false; } else if (f < 26 && S.q > 0.6) { S.q = Math.max(0.6, S.q - 0.2); if (S.q < 0.7) sun.shadow.mapSize.set(1024, 1024), sun.shadow.map && (sun.shadow.map.dispose(), sun.shadow.map = null); resize(); } else if (f > 56 && S.q < 1 && (S.ups = (S.ups || 0) + 1) <= 3) { S.q = Math.min(1, S.q + 0.2); resize(); } frame.n = 0; frame.t = 0; } }
  }
  // środek dzielnicy, dla kamery i etykiet
  const distCenter = (d) => { const b = DIST[d].blocks, c = b.map(([q, r]) => bc(q, r)); return { x: c.reduce((a, v) => a + v[0], 0) / c.length, z: c.reduce((a, v) => a + v[1], 0) / c.length, w: Math.max(...c.map((v) => v[0])) - Math.min(...c.map((v) => v[0])) + Math.max(...c.map((v) => v[1])) - Math.min(...c.map((v) => v[1])) }; };
  window.Scene3D = { setCity, post: PP, init, render, reset, focus, walk, climb, project, delivery, confetti, distCenter, S, ctl, wk, views, PLOT, cars, info: () => R3.info.render, get cam() { return cam; } };
})();

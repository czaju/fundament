// Życie miasta: ludzie i zdarzenia wokół gotowych budynków. Tylko obraz, na wynik gry nie wpływa.
// Cały tłum to kilkanaście rysowań: każda część postaci (tułów, noga, głowa...) ma jedną siatkę z wieloma kopiami.
(function () {
  'use strict';
  const T = THREE, M = window.Models, { U, solid, rng } = M, { DIST, TYPE } = window.FD;
  const clamp = T.MathUtils.clamp, R = Math.random, ri = (n) => Math.floor(R() * n), pick = (L) => L[ri(L.length)], rr = (a, b) => a + R() * (b - a);
  let X = null, on = false; // X: dostęp do sceny (scene, PLOT, views, S, ctl, cars, emitP, puff, cam)
  const live = new Map(); let clock = 0, carT = 0, peds = [], pedSig = '';

  // ---------- tłum ----------
  const pools = {}, MAX = 620;
  class Pool {
    constructor(name, part, cap, shadow, kind) {
      const ge = M.partGeo(name, part, kind || 's'); this.m = new T.InstancedMesh(ge, kind === 'l' ? M.lightI : M.solidP, cap); this.cap = cap; this.n = 0;
      this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.m.instanceColor.setUsage(T.DynamicDrawUsage);
      this.m.frustumCulled = false; this.m.castShadow = !!shadow; this.m.receiveShadow = true; this.m.count = 0; this.m.visible = false; this.a = this.m.instanceMatrix.array; this.c = this.m.instanceColor.array; X.scene.add(this.m);
    }
    // c, s: obrót całej postaci, a: wychylenie kończyny, (px, py, pz): miejsce części w postaci
    put(x, y, z, c, s, k, px, py, pz, a, col) {
      if (this.n >= this.cap) return; const e = this.a, i = this.n * 16, ca = a ? Math.cos(a) : 1, sa = a ? Math.sin(a) : 0, j = this.n * 3;
      e[i] = ca * c * k; e[i + 1] = sa * k; e[i + 2] = -ca * s * k; e[i + 3] = 0; e[i + 4] = -sa * c * k; e[i + 5] = ca * k; e[i + 6] = sa * s * k; e[i + 7] = 0; e[i + 8] = s * k; e[i + 9] = 0; e[i + 10] = c * k; e[i + 11] = 0;
      e[i + 12] = x + k * (px * c + pz * s); e[i + 13] = y + k * py; e[i + 14] = z + k * (pz * c - px * s); e[i + 15] = 1;
      if (col) { this.c[j] = col.r; this.c[j + 1] = col.g; this.c[j + 2] = col.b; } else this.c[j] = this.c[j + 1] = this.c[j + 2] = 1; this.n++;
    }
    end() { const v = this.n > 0; this.m.visible = v; this.m.count = this.n; if (v) [[this.m.instanceMatrix, 16], [this.m.instanceColor, 3]].forEach(([q, k]) => { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * k); q.needsUpdate = true; }); this.n = 0; }
  }
  const CO = {}, col = (h) => CO[h] || (CO[h] = new T.Color(h));
  const SHIRT = ['#7d5aa6', '#2f6b4c', '#c8476a', '#3a5f8c', '#d8c48f', '#e8e6df', '#b5342b', '#e0a13a', '#4d7a8a', '#2b2e36', '#6f9a5a', '#d97b4a'], LEGS = ['#2f3d55', '#3a3d40', '#5b4a3a', '#6d7780', '#22262c', '#8a7a60'], KID = ['#f7c600', '#d4213d', '#2f9ae0', '#5ac46a', '#e8721f', '#e88ac0'];
  const look = (o) => Object.assign({ h: ri(5), s: pick(SHIRT), l: pick(LEGS), k: rr(0.94, 1.06), ph: R() * 6 }, o);
  const kid = (o) => look(Object.assign({ s: pick(KID), k: rr(0.58, 0.72), kid: 1 }, o));
  // postać m w punkcie (x, y, z): w: wymach kroku, sit: siedzi, arm: uniesiona prawa ręka, up: obie w górze
  function man(m, x, y, z, ry, w) {
    const c = Math.cos(ry), s = Math.sin(ry), k = m.k, P = pools, sw = Math.sin(m.ph) * w, S = col(m.s), L = col(m.l);
    if (m.sit) y -= 0.38 * k; else y += Math.abs(Math.cos(m.ph)) * 0.035 * w; if (m.y) y += m.y;
    P.tulow.put(x, y, z, c, s, k, 0, 0, 0, 0, S);
    P.noga.put(x, y, z, c, s, k, 0, 0.86, 0.09, m.sit ? 1.45 : sw * 0.62, L); P.noga.put(x, y, z, c, s, k, 0, 0.86, -0.09, m.sit ? 1.35 : -sw * 0.62, L);
    const wet = m.it === 'parasolka', a1 = m.up ? 2.75 + Math.sin(m.ph * 1.7) * 0.25 : wet ? 1.15 : m.arm !== undefined ? m.arm : m.sit ? 0.9 : -sw * 0.45, a2 = m.up ? 2.75 - Math.sin(m.ph * 1.7) * 0.25 : m.arm2 !== undefined ? m.arm2 : m.sit ? 0.8 : sw * 0.5;
    P.reka.put(x, y, z, c, s, k, 0, 1.4, 0.24, a1, S); P.reka.put(x, y, z, c, s, k, 0, 1.4, -0.24, a2, S);
    const hk = m.kid ? k * 1.3 : k, hy = m.kid ? 1.45 * k / hk : 1.45; P['glowa' + m.h].put(x, y, z, c, s, hk, 0, hy, 0, m.nod || 0);
    if (m.helm) P.helm.put(x, y, z, c, s, hk, 0, hy, 0, 0); if (m.cap) P.czapka.put(x, y, z, c, s, hk, 0, hy, 0, 0, col(m.cap));
    if (m.it) { if (m.it === 'plecak') P.r_plecak.put(x, y, z, c, s, k, -0.2, 1.2, 0, 0, col(m.ic)); else P['r_' + m.it].put(x, y, z, c, s, k, Math.sin(a1) * 0.5 - (wet ? 0.22 : 0), 1.4 - Math.cos(a1) * 0.5, 0.24, 0, col(m.ic)); }
  }
  function dog(d, x, y, z, ry, run) { const c = Math.cos(ry), s = Math.sin(ry), C = col(d.s); pools.pies.put(x, y + Math.abs(Math.sin(d.ph * 1.6)) * 0.07 * run, z, c, s, 1, 0, 0, 0, Math.sin(d.ph * 1.6) * 0.1 * run, C); pools.ogon.put(x, y, z, c, s, 1, -0.26, 0.42, 0, Math.sin(clock * 14 + d.ph) * 0.35, C); }

  // ---------- plan działki: gdzie da się przejść ----------
  // siatka co pół metra; przeszkoda to wszystko między kolanem a głową, więc pod daszkiem można stać
  const NW = 56, NH = 60, cell = (x, z) => { const a = Math.floor((x + 14) * 2), b = Math.floor((z + 14) * 2); return a < 0 || b < 0 || a >= NW || b >= NH ? -1 : b * NW + a; }, cx0 = (i) => (i % NW) / 2 - 13.75, cz0 = (i) => Math.floor(i / NW) / 2 - 13.75;
  const DOORX = { kosciol: -9.2, restauracja: 1.7, basen: 3.4, willa: 1.2, willa_b: 1.2, przedszkole: 1, market: 2.5, kamienica: 0, szeregowiec: 1.7, dom: 0 };
  // przeszkody wynikają z samego modelu, a budynki jednego typu mają wspólny model, więc liczymy je raz na typ
  const solidAt = new WeakMap();
  function blocks(b) {
    if (solidAt.has(b)) return solidAt.get(b); const bl = new Uint8Array(NW * NH), gy = new Float32Array(NW * NH);
    b.children.forEach((m) => {
      const g = m.geometry, p = g && g.attributes.position; if (!p || !g.attributes.aP) return; const wat = m.material === M.glass; const ix = g.index, n = ix ? ix.count : p.count, vi = (q) => (ix ? ix.array[q] : q), P = p.array;
      for (let i = 0; i < n; i += 3) {
        const i0 = vi(i) * 3, i1 = vi(i + 1) * 3, i2 = vi(i + 2) * 3, y0 = P[i0 + 1], y1 = P[i1 + 1], y2 = P[i2 + 1], lo = Math.min(y0, y1, y2); if (lo > 1.8) continue;
        const ux = P[i1] - P[i0], uy = y1 - y0, uz = P[i1 + 2] - P[i0 + 2], vx = P[i2] - P[i0], vy = y2 - y0, vz = P[i2 + 2] - P[i0 + 2], nu = Math.max(1, Math.ceil(Math.hypot(ux, uy, uz) / 0.4)), nv = Math.max(1, Math.ceil(Math.hypot(vx, vy, vz) / 0.4));
        for (let q = 0; q <= nu; q++) for (let w = 0; w <= nv; w++) { const s = q / nu, t = w / nv; if (s + t > 1.0001) break; const y = y0 + uy * s + vy * t; if (y > 1.8) continue; const k = cell(P[i0] + ux * s + vx * t, P[i0 + 2] + uz * s + vz * t); if (k < 0) continue; if (y > 0.42 || (wat && y > 0.03)) bl[k] = 1; else if (y > gy[k]) gy[k] = y; }
      }
    });
    const r = { bl, gy }; solidAt.set(b, r); return r;
  }
  function nav(b, type) {
    const { bl, gy } = blocks(b), A = window.ASSETS['b_' + type] || { W: 12, D: 12, cx: 0 };
    // rozlewanie się od chodnika: dokąd w ogóle da się dojść
    const from = new Int32Array(NW * NH).fill(-1), q = []; for (let x = 4; x < NW - 4; x++) { const k = 58 * NW + x; from[k] = k; q.push(k); }
    for (let h = 0; h < q.length; h++) { const k = q[h], x = k % NW, z = (k / NW) | 0; for (const [i, j] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) { const X1 = x + i, Z1 = z + j; if (X1 < 1 || X1 > NW - 2 || Z1 < 1 || Z1 >= NH) continue; const r = Z1 * NW + X1; if (from[r] >= 0 || (bl[r] && Z1 < 56)) continue; from[r] = k; q.push(r); } }
    const los = (x0, z0, x1, z1) => { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25); for (let i = 1; i < n; i++) { const k = cell(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n); if (k < 0 || from[k] < 0) return false; } return true; };
    const dx = type in DOORX ? DOORX[type] : A.cx || 0; let door = -1, bd = 1e9; q.forEach((k) => { const x = cx0(k), z = cz0(k); if (z < A.D / 2 - 0.6 || z > 13.5) return; const v = Math.abs(x - dx) * 1.2 + Math.max(0, z - A.D / 2) * 2; if (v < bd) { bd = v; door = k; } });
    let path = [[dx, 15]]; if (door >= 0) { const raw = []; let k = door; while (from[k] !== k) { raw.push([cx0(k), cz0(k)]); k = from[k]; } raw.push([cx0(k), 15]); raw.reverse(); path = [raw[0]]; let i = 0; while (i < raw.length - 1) { let j = Math.min(raw.length - 1, i + 60); while (j > i + 1 && !los(raw[i][0], raw[i][1], raw[j][0], raw[j][1])) j--; path.push(raw[j]); i = j; } }
    const busy = new Uint8Array(bl); path.forEach((p, i) => { if (!i) return; const o = path[i - 1], n = Math.ceil(Math.hypot(p[0] - o[0], p[1] - o[1]) * 3) + 1; for (let k = 0; k <= n; k++) for (let j = -1; j <= 1; j++) { const r = cell(o[0] + (p[0] - o[0]) * k / n + j * 0.5, o[1] + (p[1] - o[1]) * k / n); if (r >= 0) busy[r] = 1; } });
    const free = q.filter((k) => cz0(k) < 13 && cz0(k) > -13);
    return {
      A, path, los, free, y: (x, z) => { const k = cell(x, z); return k < 0 || z > 14 ? 0.14 : Math.max(gy[k], 0.02); },
      // wolny prostokąt w x d metrów; zone: front, tył albo gdziekolwiek
      spot(w, d, zone) {
        let best = null, bv = 1e9;
        for (const k of free) {
          const x = cx0(k) + 0.25, z = cz0(k) + 0.25; if (Math.abs(x) + w / 2 > 13.4 || Math.abs(z) + d / 2 > 13.7 || (zone === 'front' && z < A.D / 2) || (zone === 'back' && z > -A.D / 2 + 1)) continue;
          const v = (zone === 'front' ? Math.abs(13 - z) + Math.abs(x - dx) * 0.4 : Math.abs(x) * 0.5) + R(); if (v >= bv) continue; let ok = true;
          for (let i = -w / 2 + 0.2; ok && i <= w / 2; i += 0.5) for (let j = -d / 2 + 0.2; j <= d / 2; j += 0.5) { const r = cell(x + i, z + j); if (r < 0 || from[r] < 0 || busy[r]) { ok = false; break; } }
          if (ok) { best = [x, z]; bv = v; }
        }
        if (best) for (let i = -w / 2; i <= w / 2; i += 0.5) for (let j = -d / 2; j <= d / 2; j += 0.5) { const r = cell(best[0] + i, best[1] + j); if (r >= 0) { busy[r] = 1; from[r] = -1; } }
        return best;
      },
      rnd(zone) { for (let i = 0; i < 40; i++) { const k = free[ri(free.length)]; if (k === undefined) return null; const z = cz0(k); if (from[k] < 0 || busy[k] || (zone === 'front' && z < A.D / 2) || (zone === 'back' && z > -A.D / 2)) continue; return [cx0(k), z]; } return null; },
    };
  }

  // ---------- pora dnia i pogoda ----------
  const E = { day: 1, eve: 1, kid: 1, wet: false, snow: false, night: 0 };
  function mood(s) {
    const t = X.S.t, w = s ? s.weather : 'slonce'; E.night = U.night.value; E.wet = w === 'deszcz' || w === 'burza'; E.snow = U.snow.value > 0.35; const f = w === 'burza' ? 0.2 : w === 'deszcz' ? 0.45 : w === 'snieg' ? 0.7 : 1;
    E.day = (t > 0.02 && t < 0.66 ? 1 : t < 0.78 ? 0.6 : 0.12) * f; E.eve = (t > 0.05 && t < 0.3 ? 0.45 : t < 0.9 ? 1 : 0.25) * f; E.kid = E.wet ? 0 : t > 0.04 && t < 0.67 ? 1 : 0; E.warm = !E.wet && !E.snow && w !== 'snieg'; E.all = (0.45 + 0.55 * (1 - E.night)) * f;
  }

  // ---------- klocki scen ----------
  // gość: przychodzi chodnikiem, wchodzi do budynku, po chwili wraca
  class Visitor {
    constructor(sc, path, o) { this.sc = sc; this.path = path; this.o = o || {}; this.st = 0; this.t = R() * (this.o.gap || 14); this.i = 0; this.off = rr(-0.35, 0.35); }
    start(out) { const e = this.o.end || [14.5, 15], sd = R() < 0.5 ? -1 : 1; this.m = look(this.o.kid && R() < this.o.kid ? { k: 0.68, kid: 1, s: pick(KID) } : null); this.v = rr(1.15, 1.6); this.L = [[e[0] * sd, e[1]]].concat(this.path.map((p) => [p[0] + (Math.abs(p[1]) > 13 ? 0 : this.off * 0.6), p[1]])); const it = out ? this.o.out || this.o.it : this.o.it; this.item(it); if (out) this.L.reverse(); this.x = this.L[0][0]; this.z = this.L[0][1]; this.i = 1; }
    item(it) { this.m.it = null; if (it && R() < 0.75) { this.m.it = Array.isArray(it) ? pick(it) : it; this.m.ic = { torba: pick(['#f2efe6', '#e8721f', '#2f9a6a', '#d4213d']), walizka: pick(KID.concat('#2b2e36')), teczka: '#4a3020', balon: pick(KID), aparat: '#ffffff', szalik: this.o.club || '#2c6fb0' }[this.m.it] || pick(KID); } if (E.wet && !this.m.kid) { this.m.it = 'parasolka'; this.m.ic = pick(['#2b2e36', '#d4213d', '#2c6fb0', '#f7c600', '#2f6b4c']); } if (this.o.capc && R() < 0.6) this.m.cap = this.o.capc; }
    tick(dt, dens) {
      if (this.st === 0) { this.t -= dt; if (this.t <= 0) { if (R() < dens) { const out = this.o.burst ? this.o.burst() : R() < 0.35; if (out === null) { this.t = 2; return; } this.start(out); this.st = out ? 3 : 1; } else this.t = rr(3, 8); } return; }
      if (this.st === 2) { this.t -= dt; if (this.t <= 0) { this.start(true); this.st = 3; } return; }
      const g = this.L[this.i], dx = g[0] - this.x, dz = g[1] - this.z, d = Math.hypot(dx, dz), v = this.v * dt;
      if (d < v + 0.05) { this.i++; if (this.i >= this.L.length) { if (this.st === 1) { this.st = 2; this.t = rr(5, 18); } else { this.st = 0; this.t = rr(1, this.o.gap || 12); } return; } } else { this.x += dx / d * v; this.z += dz / d * v; this.ry = Math.atan2(-dz, dx); }
      this.m.ph += dt * 6.4 * this.v; this.sc.man(this.m, this.x, this.z, this.ry || 0, 1);
    }
  }
  // ktoś, kto kręci się po wolnym terenie: dziecko, pies, spacerowicz
  class Roam {
    constructor(sc, m, o) { this.sc = sc; this.m = m; this.o = o; const p = sc.N.rnd(o.zone) || [0, 13]; this.x = p[0]; this.z = p[1]; this.t = R() * 3; this.ry = R() * 6; }
    tick(dt, onn) {
      if (this.t > 0) { this.t -= dt; if (!onn) { this.gone = 1; return; } this.gone = 0; if (this.t <= 0) { for (let i = 0; i < 8; i++) { const p = this.o.to && R() < 0.6 ? [this.o.to.x + rr(-1, 1), this.o.to.z + rr(-1, 1)] : this.sc.N.rnd(this.o.zone); if (p && this.sc.N.los(this.x, this.z, p[0], p[1])) { this.g = p; break; } } if (!this.g) this.t = 1; } }
      let w = 0; if (this.g) { const dx = this.g[0] - this.x, dz = this.g[1] - this.z, d = Math.hypot(dx, dz), v = (this.o.v || 2.2) * dt; if (d < v + 0.1) { this.g = null; this.t = rr(0.4, this.o.rest || 2.5); } else { this.x += dx / d * v; this.z += dz / d * v; this.ry = Math.atan2(-dz, dx); w = 1; } }
      if (this.gone) return; this.m.ph += dt * (w ? 9 : 3);
      if (this.o.dog) dog(this.m, ...this.sc.w3(this.x, this.z), this.ry + this.sc.ry, w); else { if (!w && this.m.kid && this.o.jump) { this.m.y = Math.abs(Math.sin(this.m.ph * 1.6)) * 0.22; this.m.up = 1; } else { this.m.y = 0; this.m.up = 0; } this.sc.man(this.m, this.x, this.z, this.ry, w); }
    }
  }
  const beamGeo = () => { const g = new T.CylinderGeometry(5.5, 0.5, 80, 20, 8, true); g.translate(0, 40, 0); const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const f = Math.pow(1 - p.getY(i) / 80, 1.6); c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = f; } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };

  // scena jednej działki
  class Scene {
    constructor(i, pl, v) {
      this.i = i; this.v = v; this.type = pl.type; const q = X.PLOT[i]; this.px = q.x; this.pz = q.z; this.ry = q.ry; this.c = Math.cos(q.ry); this.s = Math.sin(q.ry); this.o = new T.Group(); this.o.position.set(q.x, 0, q.z); this.o.rotation.y = q.ry; X.scene.add(this.o);
      this.act = []; this.kit = []; this.fx = []; this.text = ''; this.big = !!q.mega; if (!q.mega) this.N = nav(v.b, M.shape(pl.type, pl.vr));
      const f = SC[pl.type]; if (f) f(this); if (this.kit.length) this.o.add(M.kit(this.kit));
    }
    w3(x, z, y) { return [this.px + x * this.c + z * this.s, y !== undefined ? y : this.N ? this.N.y(x, z) : 0.05, this.pz + z * this.c - x * this.s]; }
    man(m, x, z, ry, w, y) { const p = this.w3(x, z, y); man(m, p[0], p[1], p[2], ry + this.ry, w); }
    asset(n, x, y, z, ry, o) { const m = M.asset(n, o); m.position.set(x, y, z); m.rotation.y = ry || 0; this.o.add(m); return m; }
    guests(n, dens, o, path) { const L = Array.from({ length: n }, () => new Visitor(this, path || this.N.path, o)); this.act.push((dt) => { const d = dens(); L.forEach((a) => a.tick(dt, d)); }); return L; }
    roam(n, mk, onn, o) { const L = Array.from({ length: n }, () => new Roam(this, mk(), o)); this.act.push((dt) => { const q = onn(); L.forEach((a) => a.tick(dt, q)); }); return L; }
    // stoi w miejscu i coś robi: f(m, t) ustawia ręce
    stand(x, z, ry, m, onn, f, y) { this.act.push((dt) => { if (!onn()) return; m.ph += dt * 2; m.nod = Math.sin(m.ph * 0.5) * 0.12; if (f) f(m, clock); this.man(m, x, z, ry, 0, y); }); return m; }
    stall(kinds, seller) {
      kinds.forEach((k) => {
        const p = this.N.spot(4, 3.2, 'front'); if (!p) return; const z = p[1] - 0.2; this.kit.push(['stragan_' + k, p[0], this.N.y(p[0], z), z, 0, 1, [pick(['#d4213d', '#2f9a6a', '#2c6fb0', '#e8a31c'])]]);
        const open = () => E.day > 0.4; this.stand(p[0] + 0.3, z - 0.45, -Math.PI / 2, look({ s: seller || '#e8e6df' }), open, (m, t) => { m.arm = 0.6 + Math.sin(t * 2.2 + m.ph) * 0.5; m.arm2 = 0.7; });
        for (let q = 0; q < 2; q++) { const m = look({ it: q ? 'torba' : null, ic: '#f2efe6' }), id = q; this.stand(p[0] - 0.7 + q * 1.3, z + 1.7, Math.PI / 2 + rr(-0.3, 0.3), m, () => E.day > 0.4 && Math.sin(clock * 0.05 + id * 2 + this.i) > -0.4, (a, t) => { a.arm2 = Math.max(0, Math.sin(t * 0.8 + id * 3)) * 1.3; }); }
        this.has = 1;
      });
    }
    truck(cl, dens) {
      const p = this.N ? this.N.spot(7.2, 2.6, 'front') : cl.at; if (!p) return; const y = this.N ? this.N.y(p[0], p[1]) : 0.05; this.kit.push(['foodtruck', p[0], y, p[1], 0, 1, [cl.c]]);
      this.stand(p[0] - 0.9, p[1] + 0.35, -Math.PI / 2, look({ s: '#f2efe6', cap: '#ffffff' }), () => dens() > 0.3, (m, t) => { m.arm = 1.2 + Math.sin(t * 3) * 0.3; m.arm2 = 1.1; }, y + 0.55);
      const n = cl.n || 4; for (let q = 0; q < n; q++) this.stand(p[0] - 0.4 + q * 0.95, p[1] + 1.95 + (q % 2) * 0.12, q ? Math.PI : Math.PI / 2, look(), () => dens() > 0.25 + q / n * 0.6, (m, t) => { m.arm2 = q === 0 ? 1.2 : 0; });
      this.has = 1;
    }
    ball(x, z, y) { const p = this.w3(x, z, y); pools.pilka.put(p[0], p[1], p[2], 1, 0, 1, 0, 0, 0, clock * 6); }
    smoke(x, y, z) { let t = 0; return (dt) => { t -= dt; if (t > 0) return; t = 0.28; const p = this.w3(x, z, y); X.emitP(p[0], p[1], p[2], [rr(-0.1, 0.35), rr(0.5, 0.9), rr(-0.15, 0.15)], '#b9bcbd', 2.2, 0); }; }
    kill() { X.scene.remove(this.o); this.o.traverse((m) => { if (m.geometry) m.geometry.dispose(); }); }
  }

  // ---------- co się dzieje przy którym budynku ----------
  const office = (n) => (sc) => { sc.guests(n, () => E.day, { it: ['teczka', 'teczka', 'torba'] }); sc.truck({ c: pick(['#e8a31c', '#2f9a6a', '#d4213d', '#2c6fb0']) }, () => E.day); sc.say = () => (E.day > 0.5 ? (sc.has ? _('Przerwa na lunch, przy food trucku ustawiła się kolejka.') : _('Pracownicy wchodzą i wychodzą.')) : _('Biura pustoszeją, w oknach gasną światła.')); };
  const homes = (n) => (sc) => { sc.guests(n, () => 0.35 + E.all * 0.6, { it: ['torba', 'torba', 'teczka', 'plecak'], kid: 0.2 }); bench(sc); sc.say = () => (E.night > 0.5 ? _('Mieszkańcy wracają do domów.') : E.day > 0.5 && sc.has ? _('Na ławce jak co dzień omawia się sprawy osiedla.') : _('Mieszkańcy kręcą się przed wejściem.')); };
  function bench(sc) { const p = sc.N.spot(2.4, 1.6, 'front') || sc.N.spot(2.4, 1.6); if (!p) return; sc.kit.push(['lawka', p[0], sc.N.y(p[0], p[1]), p[1], 0]); [-0.45, 0.4].forEach((d) => sc.stand(p[0] + d, p[1] - 0.05, -Math.PI / 2, look({ h: 3, sit: 1, s: pick(['#7d5aa6', '#8a4a5a', '#4d7a8a']) }), () => E.day > 0.4 && E.warm, (m, t) => { m.arm = 0.7 + Math.max(0, Math.sin(t * 1.3 + d * 9)) * 0.8; })); sc.has = 1; }
  const family = (sc) => {
    const p = sc.N.spot(4.4, 4, 'back') || sc.N.spot(4.4, 4), warm = () => E.warm && E.day > 0.4; let sm = null;
    if (p) {
      const G = new T.Group(); G.add(M.kit([['stol_ogrodowy', p[0] + 0.6, 0.03, p[1] + 0.5, 0], ['grill', p[0] - 1.6, 0.03, p[1] - 0.9, 0]])); sc.o.add(G); sm = sc.smoke(p[0] - 1.6, 1.0, p[1] - 0.9);
      sc.stand(p[0] - 0.95, p[1] - 0.9, Math.PI, look({ s: '#d4213d' }), warm, (m, t) => { m.arm = 1.0 + Math.sin(t * 2.4) * 0.35; m.arm2 = 0.5; });
      [[0.1, -0.28], [1.1, -0.28], [0.6, 1.28]].forEach(([a, z], i) => sc.stand(p[0] + a, p[1] + z, i < 2 ? -Math.PI / 2 : Math.PI / 2, look({ sit: 1 }), () => warm() && (i < 2 || sc.i % 2), (m, t) => { m.arm = 0.9 + Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.9; }));
      sc.act.push((dt) => { G.visible = !E.snow; if (warm()) sm(dt); });
    }
    const b = sc.N.spot(1.6, 1.6, 'front') || sc.N.spot(1.6, 1.6); if (b) { const w = sc.asset('balwan', b[0], 0.02, b[1], rr(-0.4, 0.4)); sc.act.push(() => { w.visible = U.snow.value > 0.3; w.scale.setScalar(0.3 + 0.7 * U.snow.value); }); }
    const k = sc.roam(1 + (sc.i % 2), kid, () => E.kid, { v: 2.4, jump: 1 }); if (sc.i % 3) sc.roam(1, () => ({ s: pick(['#8a5a34', '#2b2622', '#d9b98a', '#e8e4da']), ph: R() * 6 }), () => !E.wet, { v: 3, dog: 1, to: k[0], rest: 1.6 });
    sc.guests(1, () => E.all * 0.5, { it: 'torba', gap: 30 });
    sc.say = () => (E.snow ? _('W ogródku stoi bałwan.') : warm() && p ? _('W ogródku pachnie kiełbasą z grilla.') : E.night > 0.5 ? _('Domownicy już śpią.') : _('Spokojny dzień, dzieci bawią się przed domem.'));
  };
  function play(sc, n, zone, teachers) {
    const L = sc.roam(n, kid, () => E.kid, { v: 2.8, jump: 1, zone, rest: 3 }); teachers.forEach((c) => sc.roam(1, () => look({ s: c }), () => E.kid, { v: 0.9, zone, rest: 7 }));
    const B = { x: L[0].x, z: L[0].z, y: 0, k: L[0] }; let t = 0; // piłka krąży między dziećmi
    sc.act.push((dt) => { if (!E.kid) return; t -= dt; if (t <= 0) { t = rr(1.6, 3.4); B.a = [B.x, B.z]; B.k = pick(L); B.p = 0; } B.p = Math.min(1, (B.p || 0) + dt * 1.1); const a = B.a || [B.x, B.z]; B.x = a[0] + (B.k.x + 0.5 - a[0]) * B.p; B.z = a[1] + (B.k.z - a[1]) * B.p; sc.ball(B.x, B.z, 0.06 + Math.sin(B.p * Math.PI) * 1.1); });
  }

  const SC = {
    dom: family, willa: family, szeregowiec: family,
    garaz: (sc) => { sc.guests(1, () => E.all * 0.6, { it: 'torba', gap: 24 }); },
    pawilon: (sc) => { sc.guests(6, () => E.day, { out: 'torba', kid: 0.12 }); sc.stall(['owoce', 'kwiaty']); sc.say = () => (E.day > 0.5 ? (sc.has ? _('Klienci wychodzą z pełnymi torbami, a przed sklepem działa targ.') : _('Klienci wychodzą z pełnymi torbami.')) : _('Sklep już zamknięty.')); },
    kamienica: (sc) => { sc.guests(5, () => 0.3 + E.all * 0.6, { it: ['torba', 'teczka'], kid: 0.15 }); sc.stall([pick(['kwiaty', 'wypieki', 'owoce'])]); if (!sc.has) bench(sc); sc.say = () => (E.day > 0.5 ? _('Przed kamienicą ruch jak na rynku.') : _('Wieczór, w oknach palą się światła.')); },
    market: (sc) => { sc.guests(9, () => E.day, { out: 'torba', kid: 0.15 }); sc.stall(['wypieki']); sc.say = () => (E.day > 0.5 ? _('Tłok przy wejściu, chyba dzień promocji.') : _('Supermarket zamknięty do rana.')); },
    galeria: (sc) => { sc.guests(14, () => E.eve, { out: ['torba', 'torba', 'balon'], kid: 0.2 }); sc.say = () => (E.eve > 0.6 ? _('Klienci wynoszą torby z zakupami.') : _('Galeria świeci pustkami.')); },
    szkola: (sc) => { play(sc, 11, 'front', ['#3a5f8c']); sc.guests(5, () => E.kid * 0.9, { it: 'plecak', kid: 0.8 }); sc.say = () => (E.kid ? _('Dzwonek! Dzieci wybiegły na boisko.') : E.wet ? _('Pada, więc przerwa jest na korytarzu.') : _('Szkoła zamknięta, jutro znowu lekcje.')); },
    przedszkole: (sc) => { play(sc, 8, 'front', ['#c8476a', '#2f9a6a']); const p = sc.N.spot(3.4, 3.4); if (p) { const k = sc.asset('karuzela', p[0], 0.05, p[1]), L = [kid({ sit: 1 }), kid({ sit: 1 })]; let a = 0; sc.act.push((dt) => { if (E.kid) a += dt * 1.1; k.userData.parts.obrot.rotation.y = a; if (E.kid) L.forEach((m, i) => { const q = a + i * Math.PI + 0.4; sc.man(m, p[0] + Math.cos(q) * 0.65, p[1] - Math.sin(q) * 0.65, q + Math.PI / 2, 0, 0.18); }); }); } sc.guests(3, () => E.kid * 0.7, { kid: 0.5, it: 'plecak' }); sc.say = () => (E.kid ? _('Maluchy szaleją na placu zabaw.') : _('Cisza. Pora na leżakowanie.')); },
    szpital: (sc) => { sc.guests(7, () => 0.3 + E.day * 0.6, { it: ['torba', null, 'balon'] }); [[2.2, '#e8f2f0'], [3.4, '#5ab0a8']].forEach(([d, c], i) => sc.roam(1, () => look({ s: c, l: c }), () => !E.wet, { v: 1.2, zone: 'front', rest: 8 })); sc.say = () => _('Karetki kursują po mieście, pod wejściem ruch.'); },
    remiza: (sc) => { sc.roam(3, () => look({ s: '#2b2e36', l: '#2b2e36', helm: 1 }), () => E.all > 0.3, { v: 1.5, zone: 'front', rest: 6 }); sc.say = () => _('Strażacy sprawdzają sprzęt, wóz patroluje miasto.'); },
    komisariat: (sc) => { sc.roam(2, () => look({ s: '#23406e', l: '#22262c', cap: '#23406e' }), () => true, { v: 1.2, zone: 'front', rest: 7 }); sc.guests(3, () => E.day, { it: 'teczka' }); sc.say = () => _('Radiowóz jest na patrolu, w mieście spokojnie.'); },
    hotel: (sc) => { sc.guests(8, () => E.all, { it: 'walizka' }); sc.say = () => (E.night > 0.5 ? _('Ostatni goście meldują się w recepcji.') : _('Goście z walizkami, taksówki pod wejściem.')); },
    parking: (sc) => { sc.guests(4, () => E.day, { it: ['teczka', 'torba'] }); }, stacja: (sc) => { sc.guests(3, () => E.all, { out: 'torba', gap: 10 }); sc.say = () => _('Kierowcy tankują i biorą hot doga na drogę.'); },
    salon: (sc) => { sc.guests(4, () => E.day, {}); sc.roam(1, () => look({ s: '#2b2e36', l: '#22262c' }), () => E.day > 0.4, { v: 1.1, zone: 'front', rest: 6 }); sc.roam(3, look, () => E.day > 0.4, { v: 0.9, zone: 'front', rest: 9 }); sc.say = () => (E.day > 0.4 ? _('Klienci oglądają auta, sprzedawca nie odstępuje ich na krok.') : _('Salon zamknięty, reflektory świecą na nowe modele.')); },
    hala: (sc) => {
      const p = sc.N.spot(9, 3, 'front') || sc.N.spot(3, 7); if (p) { const w = sc.asset('wozek', p[0], 0.06, p[1]), F = w.userData.parts.widly, y0 = F.position.y, L = 3.1; let t = R() * 9; sc.act.push((dt) => { if (E.day < 0.3) return; t = (t + dt) % 14; const k = t < 5 ? T.MathUtils.smoothstep(t, 0.5, 4.5) : t < 7 ? 1 : t < 12 ? 1 - T.MathUtils.smoothstep(t, 7.5, 11.5) : 0; w.position.x = p[0] - L + k * L * 1.4; F.position.y = y0 + (t < 5 ? 0.15 : t < 7 ? 0.15 + Math.sin((t - 5) / 2 * Math.PI) * 1.2 : 0.1); const q = sc.w3(w.position.x - 0.35, p[1]); man(DRV, q[0], 0.35, q[2], sc.ry, 0); }); }
      sc.roam(2, () => look({ s: '#e8721f', cap: '#f7c600' }), () => E.day > 0.3, { v: 1.3, zone: 'front', rest: 5 }); sc.say = () => (E.day > 0.3 ? _('Wózek widłowy przewozi palety na rampę.') : _('Nocna zmiana pakuje w środku.'));
    },
    blok: homes(6), apartamentowiec: homes(6), rezydencja: homes(9), biurowiec: office(8), kampus: office(10), wiezowiec: office(12), drapacz: office(14), finanse: office(16), panorama: homes(10),
    restauracja: (sc) => {
      const eat = () => E.eve * (E.wet || E.snow ? 0 : 1); [[-10.8, -7.8], [-7.4, -7.6], [-4.0, -7.8], [-10.6, -11.3], [-7.2, -11.4], [-3.8, -11.2]].forEach(([x, y], t) => { for (let i = 0; i < 3; i++) { if ((t + i + sc.i) % 4 === 0) continue; const a = i / 3 * 2 * Math.PI + x; sc.stand(x + Math.cos(a) * 0.72, -(y + Math.sin(a) * 0.72), Math.atan2(-Math.sin(a), -Math.cos(a)), look({ sit: 1 }), () => eat() > 0.2 + ((t * 3 + i) % 7) / 10, (m, q) => { m.arm = 0.9 + Math.max(0, Math.sin(q * 0.8 + t + i * 2)) * 1.1; }, 0.17); } });
      const w = look({ s: '#f2efe6', l: '#22262c' }), W = [[-5.6, 6.6], [-5.6, 9.5], [-9, 9.5], [-9, 6.8], [-12, 9.5], [-9, 9.5], [-5.6, 9.5]]; let i = 0, x = -5.6, z = 6.6, h = 0; w.arm = 1.4; sc.act.push((dt) => { if (eat() < 0.3) return; let v = 0; if (h > 0) h -= dt; else { const g = W[i], dx = g[0] - x, dz = g[1] - z, d = Math.hypot(dx, dz); if (d < 0.1) { i = (i + 1) % W.length; h = i % 2 ? 0.2 : 2.5; } else { v = 1; x += dx / d * Math.min(d, 1.7 * dt); z += dz / d * Math.min(d, 1.7 * dt); w.ry = Math.atan2(-dz, dx); } } w.ph += dt * 10 * v; sc.man(w, x, z, w.ry || 0, v, 0.17); });
      sc.guests(4, () => E.eve, {}); sc.say = () => (eat() > 0.5 ? _('Taras pełen gości, kelner nie nadąża.') : E.wet ? _('Pada, więc wszyscy siedzą w środku.') : _('Spokojnie, kilka zajętych stolików.'));
    },
    kino: (sc) => { sc.guests(12, () => E.eve * E.eve, { kid: 0.1, out: 'balon' }); for (let q = 0; q < 5; q++) sc.stand(1.4 + q * 0.9, 11.4, Math.PI, look(), () => E.eve > 0.6 + q * 0.06, null); sc.say = () => (E.eve > 0.6 ? _('Kolejka po bilety sięga chodnika.') : _('Pierwszy seans dopiero po południu.')); },
    kosciol: (sc) => {
      sc.guests(5, () => E.day * 0.8, {}); const d = sc.N.path[sc.N.path.length - 1], A = look({ s: '#f7f5ef', l: '#f7f5ef', h: 1 }), B = look({ s: '#22262c', l: '#22262c', h: 2 }), G = []; for (let i = 0; i < 8; i++) G.push([look({ s: pick(['#e88ac0', '#8fb7d8', '#d8c48f', '#a6c48a', '#5a3a6a']) }), d[0] + (i % 2 ? 1.9 : -1.9), d[1] + 0.6 + (i >> 1) * 1.05, i % 2 ? Math.PI : 0]); let c = sc.i * 31 % 90; let k = 0;
      sc.act.push((dt) => { c = (c + dt) % 130; sc.wed = c < 42 && E.day > 0.5 && E.warm; if (!sc.wed) return; const f = clamp(c / 16, 0, 1), z = d[1] - 0.3 + f * 4.6; [A, B].forEach((m, i) => { m.ph += dt * 6; m.up = f >= 1 && Math.sin(clock * 0.9) > 0.6 ? 1 : 0; sc.man(m, d[0] + (i ? 0.3 : -0.3), Math.min(z, 13), -Math.PI / 2, f < 1 ? 0.6 : 0); }); G.forEach((g, i) => { g[0].ph += dt * 5; g[0].up = 1; sc.man(g[0], g[1], Math.min(g[2], 13), g[3], 0); }); k -= dt; if (k < 0) { k = 0.12; const p = sc.w3(d[0] + rr(-1.5, 1.5), Math.min(z, 13) + rr(-1, 1)); X.emitP(p[0], 2.9, p[2], [rr(-0.5, 0.5), 0.6, rr(-0.5, 0.5)], pick(['#ffffff', '#ffd3e2', '#f7e3b0']), 2.4, 2.2); } });
      sc.say = () => (sc.wed ? _('Ślub! Goście sypią płatkami kwiatów na młodą parę.') : _('Na placu przed kościołem cisza i spokój.'));
    },
    basen: (sc) => {
      const o = () => E.kid && E.warm, L = Array.from({ length: 9 }, () => ({ m: R() < 0.6 ? kid({ s: pick(['#e6b48e', '#ecc09a']) }) : look({ s: pick(['#e6b48e', '#ecc09a', '#2f9ae0', '#d4213d']) }), x: rr(-2.3, 8.7), z: rr(8.9, 11.9), t: 0, gx: 0, gz: 10 }));
      sc.act.push((dt) => { if (!o()) return; L.forEach((a) => { a.t -= dt; if (a.t <= 0) { a.t = rr(3, 8); a.gx = rr(-2.3, 8.7); a.gz = rr(8.9, 11.9); } const dx = a.gx - a.x, dz = a.gz - a.z, d = Math.hypot(dx, dz) || 1, v = Math.min(d, dt * 0.9); a.x += dx / d * v; a.z += dz / d * v; a.m.ph += dt * 5; a.m.up = d < 0.3; if (d > 0.3) a.ry = Math.atan2(-dz, dx); a.m.arm = 1.5 + Math.sin(a.m.ph) * 1.2; a.m.arm2 = 1.5 - Math.sin(a.m.ph) * 1.2; sc.man(a.m, a.x, a.z, a.ry || 0, 0, (a.m.kid ? -0.66 : -1.02) + Math.sin(a.m.ph * 0.6) * 0.05); }); });
      sc.guests(9, () => E.day, { it: 'torba', kid: 0.4 }); sc.say = () => (o() ? _('Pluskanie słychać na całej ulicy.') : E.snow || E.wet ? _('Wszyscy pływają pod dachem.') : _('Aquapark zamknięty na noc.'));
    },
    muzeum: (sc) => { sc.guests(10, () => E.day, { it: ['aparat', 'plecak', null], kid: 0.25 }); for (let q = 0; q < 6; q++) sc.stand(9.4 + (q % 3) * 0.8 - 14, 12.2 + (q > 2 ? 0.8 : 0), Math.PI / 2, look({ it: q % 2 ? 'aparat' : null }), () => E.day > 0.4 + q * 0.07 && !E.wet, (m, t) => { if (m.it) { m.arm = 1.7; m.arm2 = 1.6; } else m.arm2 = Math.max(0, Math.sin(t * 0.7 + q)) * 1.4; }); sc.say = () => (E.day > 0.4 ? _('Wycieczka robi zdjęcia przed wejściem.') : _('Muzeum zamknięte. Podobno nocą eksponaty ożywają.')); },
    domek_a: family, familok: (sc) => { homes(7)(sc); sc.say = () => (E.kid ? _('Dzieci grają w piłkę na podwórku, a z okna pachnie rolada.') : E.night > 0.5 ? _('Na ławce przed familokiem ktoś jeszcze gra na harmonijce.') : _('Sąsiadki plotkują przed wejściem.')); },
    las: homes(9), skret: office(14), blizniaki: office(16),
    warsztat: (sc) => { sc.roam(2, () => look({ s: '#2c5f9e', l: '#2c5f9e', cap: '#2b2e36' }), () => E.day > 0.3, { v: 1.2, zone: 'front', rest: 7 }); sc.guests(3, () => E.day, { gap: 16 }); sc.say = () => (E.day > 0.4 ? _('Mechanik zagląda pod maskę i kręci głową.') : _('Warsztat zamknięty, auta czekają do rana.')); },
    browar: (sc) => { sc.guests(9, () => E.eve, { out: 'torba' }); sc.truck({ c: '#8a5a2c', n: 5 }, () => E.eve * (E.wet ? 0.4 : 1)); sc.say = () => (E.eve > 0.6 ? _('Z kotłów pachnie słodem, przed browarem ustawiła się kolejka.') : _('Piwowar miesza zacier, goście przyjdą po południu.')); },
    palmiarnia: (sc) => { sc.guests(8, () => E.day, { it: ['aparat', null, 'plecak'], kid: 0.3 }); bench(sc); sc.say = () => (E.snow ? _('Na zewnątrz śnieg, a w środku dojrzewają banany.') : E.day > 0.4 ? _('Zwiedzający robią zdjęcia palmom.') : _('Palmiarnia śpi pod szklanym dachem.')); },
    planetarium: (sc) => { sc.guests(11, () => E.day, { it: 'plecak', kid: 0.65 }); sc.say = () => (E.day > 0.4 ? _('Szkolna wycieczka czeka na pokaz gwiazd.') : _('Kopuła otwarta, astronomowie patrzą w niebo.')); },
    filharmonia: (sc) => { sc.guests(13, () => E.eve * E.eve, {}); bench(sc); sc.say = () => (E.eve > 0.7 ? _('Zaraz koncert, elegancka publiczność wchodzi do środka.') : _('Orkiestra ćwiczy przed wieczorem.')); },
    oceanarium: (sc) => { sc.guests(12, () => E.day, { it: ['aparat', 'balon', null], kid: 0.4 }); bench(sc); sc.say = () => (E.day > 0.4 ? _('Dzieci przyklejają nosy do szyby z rekinami.') : _('Rybom zgaszono światło, oceanarium zamknięte.')); },
    pensjonat: (sc) => { sc.guests(6, () => E.all, { it: ['walizka', 'plecak'] }); bench(sc); sc.say = () => (E.snow ? _('Narciarze suszą buty przy piecu, wolnych pokoi brak.') : E.night > 0.5 ? _('Przy kominku słychać góralską muzykę.') : _('Goście ruszają na szlak.')); },
    cieplownia: (sc) => { const f = sc.smoke(3.6, 45, -3.6); sc.act.push(f); sc.roam(2, () => look({ s: '#e8721f', cap: '#f7c600' }), () => E.day > 0.3, { v: 1.2, zone: 'front', rest: 6 }); sc.say = () => (E.snow ? _('Mróz trzyma, więc kotły pracują pełną parą.') : _('Z kominów idzie para, w całej dzielnicy jest ciepła woda.')); },
    stadion, arena, dworzec, wieza,
  };
  const DRV = { h: 0, s: '#e8721f', l: '#2f3d55', k: 0.95, ph: 0, sit: 1, cap: '#f7c600', arm: 1.1, arm2: 1.1 };

  // ---------- wielkie obiekty ----------
  const crowdU = { j: { value: 0 } }; let crowdMat = null;
  const trainMat = (o, planes) => { const m = o.clone(); m.onBeforeCompile = o.onBeforeCompile; m.customProgramCacheKey = () => 'pociag'; m.clippingPlanes = planes; m.clipShadows = true; return m; };
  // siatki, które każą karcie skompilować rzadkie shadery (kibice, pociąg) już na starcie, a nie w środku gry
  function warm(ge) {
    const pl = [new T.Plane(new T.Vector3(1, 0, 0), 1e4), new T.Plane(new T.Vector3(-1, 0, 0), 1e4)], q = new T.InstancedMesh(ge, fansMat(), 1); q.setColorAt(0, col('#ffffff')); q.setMatrixAt(0, new T.Matrix4());
    return [q].concat([solid, M.glass, M.lightMat].map((m) => new T.Mesh(ge, trainMat(m, pl))));
  }
  function fansMat() { if (!crowdMat) { crowdMat = solid.clone(); crowdMat.onBeforeCompile = (sh) => { solid.onBeforeCompile(sh); sh.uniforms.uTime = U.time; sh.uniforms.uJ = crowdU.j; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uJ;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat fp = fract(sin(dot(instanceMatrix[3].xz, vec2(12.98, 78.2))) * 43758.5) * 6.28; transformed.y += abs(sin(uTime * (5. + fp * .3) + fp)) * (.05 + uJ * .5);\n#endif'); }; crowdMat.customProgramCacheKey = () => 'kibic'; } return crowdMat; }
  function fans() {
    fansMat();
    const n = 1500, q = new T.InstancedMesh(M.partGeo('kibic', 'body', 's'), crowdMat, n), m4 = new T.Matrix4(), qt = new T.Quaternion(), up = new T.Vector3(0, 1, 0), one = new T.Vector3(1, 1, 1), H = ['#2c6fb0', '#2c6fb0', '#f7c600', '#f2f2ee'], A = ['#d4213d', '#d4213d', '#f2f2ee'], O = ['#7d5aa6', '#2b2e36', '#6f9a5a', '#d97b4a']; const se = (v) => Math.sign(v) * Math.sqrt(Math.abs(v));
    for (let i = 0; i < n; i++) { const k = ri(13), t = R() * 6.283, a = 40.6 + 1.05 * k, b = 29.6 + 1.05 * k, x = a * se(Math.cos(t)), z = b * se(Math.sin(t)); q.setMatrixAt(i, m4.compose(new T.Vector3(x, 0.6 + 0.95 * (k + 1), z), qt.setFromAxisAngle(up, Math.atan2(z, -x)), one)); q.setColorAt(i, col(R() < 0.18 ? pick(O) : pick(x > 36 ? A : H))); }
    q.frustumCulled = false; q.count = 0; return q;
  }
  const near = (sc) => Math.max(0, 1 - Math.hypot(X.cam.position.x - sc.px, X.cam.position.y * 0.6, X.cam.position.z - sc.pz) / 330);
  function stadion(sc) {
    const HOME = 'LKS ORZEŁ', AWAY = _('GOŚCIE'); // i18n-skip (nazwa klubu zostaje)
    const ON = 120, OFF = 130, c = sc.cyc = { t: ON + OFF - 25, on: false }, crowd = fans(), HM = '#2c6fb0', AW = '#d4213d'; sc.o.add(crowd); sc.score = [0, 0];
    const glow = new T.Mesh(new T.PlaneGeometry(72, 50), new T.MeshBasicMaterial({ color: '#dfe9d0', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false })); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.2; sc.o.add(glow);
    const board = (t) => { if (sc.brd) { sc.o.remove(sc.brd); sc.brd.geometry.dispose(); if (sc.brd.material.map) sc.brd.material.map.dispose(); } sc.brd = M.sign(t, 17, 1.35, '#17181a', '#ffd54a'); sc.brd.position.set(0, 8.4, 47.32); sc.o.add(sc.brd); }; board(_('STADION MIEJSKI'));
    const F = [[-32, 0], [-21, -15], [-23, -5], [-23, 5], [-21, 15], [-8, -11], [-11, 0], [-8, 11], [7, -13], [11, 0], [7, 13]], P = []; [0, 1].forEach((t) => F.forEach(([x, z], i) => P.push({ t, bx: t ? -x : x, bz: z, x: t ? -x : x, z, m: look({ s: i ? (t ? AW : HM) : '#e8a31c', l: t ? '#f2f2ee' : '#1f4f86' }), v: rr(4, 5.4), ry: 0 })));
    const B = { x: 0, z: 0, x0: 0, z0: 0, x1: 0, z1: 0, t: 1, d: 1, h: 0, own: 0, goal: 0 }; let joy = 0, wait = 0, cf = 0;
    const kick = () => {
      B.x0 = B.x; B.z0 = B.z; const at = B.own ? -1 : 1, mates = P.filter((p, i) => p.t === B.own && i % 11 && p !== B.rec);
      if (B.x * at > 14 && R() < 0.42) { B.x1 = at * 35; B.z1 = rr(-5, 5); B.h = 1.2; B.goal = Math.abs(B.z1) < 3.4 && R() < 0.62 ? 1 : 2; B.rec = null; } else { if (R() < 0.16) { B.own = 1 - B.own; B.rec = P.filter((p, i) => p.t === B.own && i % 11).sort((a, b) => Math.hypot(a.x - B.x, a.z - B.z) - Math.hypot(b.x - B.x, b.z - B.z))[0]; } else B.rec = mates.sort((a, b) => (Math.hypot(a.x - B.x - at * 9, a.z - B.z) + R() * 14) - (Math.hypot(b.x - B.x - at * 9, b.z - B.z) + R() * 14))[0]; B.x1 = clamp(B.rec.x + at * rr(0, 5), -33, 33); B.z1 = clamp(B.rec.z + rr(-3, 3), -22, 22); B.goal = 0; B.h = R() < 0.3 ? 4 : 0.4; }
      B.t = 0; B.d = Math.max(0.5, Math.hypot(B.x1 - B.x0, B.z1 - B.z0) / (B.goal ? 27 : 15));
    };
    sc.party = () => { c.t = ON + OFF; };
    sc.act.push((dt) => {
      c.t += dt; if (c.t >= ON + OFF) { c.t = 0; c.on = true; sc.score = [0, 0]; B.x = B.z = 0; B.t = B.d = 1; board(HOME + '  0 : 0  ' + AWAY); } if (c.on && c.t > ON) { c.on = false; board(_('KONIEC MECZU') + '  ' + sc.score.join(' : ')); }
      crowd.count = Math.round(1500 * clamp(c.on ? c.t / 22 : c.t < ON + OFF - 22 ? 1 - (c.t - ON) / 16 : (c.t - ON - OFF + 22) / 60, 0, 1)); crowd.visible = crowd.count > 0; joy = Math.max(0, joy - dt * 0.2); crowdU.j.value = Math.min(1, joy); glow.material.opacity = c.on ? 0.05 + E.night * 0.32 : 0; glow.visible = c.on;
      if (!c.on) return; if (wait > 0) { wait -= dt; if (joy > 0.3) { cf -= dt; if (cf < 0) { cf = 0.03; const a = R() * 6.28, q = sc.w3(Math.cos(a) * 45, Math.sin(a) * 34); X.emitP(q[0], 14, q[2], [rr(-2, 2), rr(2, 6), rr(-2, 2)], pick(['#f7c600', '#2c6fb0', '#ffffff']), 3, 6); } } if (wait <= 0) { B.x = B.z = 0; B.t = B.d = 1; } }
      else if (B.t >= B.d) { B.hold = (B.hold || rr(0.2, 0.9)) - dt; if (B.hold <= 0) { B.hold = 0; kick(); } } else { B.t += dt; const f = Math.min(1, B.t / B.d); B.x = B.x0 + (B.x1 - B.x0) * f; B.z = B.z0 + (B.z1 - B.z0) * f; B.y = Math.sin(f * Math.PI) * B.h; if (f >= 1 && B.goal) { const g = B.goal; B.goal = 0; if (g === 1) { sc.score[B.own]++; joy = B.own ? 0.5 : 1.5; wait = 5; board(_('GOL!') + '  ' + sc.score.join(' : ')); if (window.Sfx && Sfx.cheer) Sfx.cheer(near(sc)); setTimeout(() => { if (c.on && sc.o.parent) board(HOME + '  ' + sc.score.join(' : ') + '  ' + AWAY); }, 4500); } else { joy = Math.max(joy, 0.35); B.own = 1 - B.own; B.x = B.own ? 31 : -31; B.z = 0; B.t = B.d = 1; } } }
      const cel = wait > 0; P.forEach((p, i) => { const g = i % 11 === 0; let tx = p.bx + (g ? 0 : B.x * 0.45), tz = p.bz + (g ? clamp(B.z * 0.25, -3, 3) - p.bz : B.z * 0.35); if (p === B.rec && !cel) { tx = B.x1; tz = B.z1; } else if (cel && p.t === B.own && !g) { tx = (B.own ? -1 : 1) * 27 + (i % 5) * 0.9; tz = -14 + (i % 3) * 0.9; } const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), v = Math.min(d, (p === B.rec ? 7 : p.v) * dt); let w = 0; if (d > 0.4) { p.x += dx / d * v; p.z += dz / d * v; p.ry = Math.atan2(-dz, dx); w = 1.35; } p.m.up = cel && p.t === B.own && d < 3 ? 1 : 0; p.m.ph += dt * (w ? 11 : 4); sc.man(p.m, p.x, p.z, p.ry, w, 0.13); }); sc.ball(B.x + 0.4, B.z, 0.14 + (B.y || 0));
    });
    const go = () => (c.on && c.t < 40 ? 1 : c.on ? 0.05 : c.t < ON + 35 || c.t > ON + OFF - 25 ? 1 : 0.06); sc.guests(34, go, { it: ['szalik', 'szalik', null], club: '#2c6fb0', capc: '#2c6fb0', end: [46, 53], gap: 6, kid: 0.15, burst: () => (c.on ? (c.t < 50 ? false : null) : c.t < ON + 40) }, [[16, 51], [6, 49.4], [2, 47.6]]);
    sc.truck({ c: '#e8a31c', at: [-25, 48.2], n: 5 }, () => (go() > 0.5 ? 1 : 0.3)); sc.truck({ c: '#d4213d', at: [27, 48.2], n: 5 }, () => (go() > 0.5 ? 1 : 0.3)); sc.stand(12, 50, -Math.PI / 2, look({ it: 'balon', ic: '#f7c600', cap: '#d4213d' }), () => go() > 0.5, null);
    sc.say = () => (c.on ? _f('Trwa mecz: LKS Orzeł {0} goście. Trybuny szaleją.', sc.score.join(':')) : c.t < ON + 40 ? _f('Mecz skończył się wynikiem {0}. Kibice wracają do domów.', sc.score.join(':')) : _('Przygotowania do następnego meczu.'));
  }
  function arena(sc) {
    const ON = 110, OFF = 130, c = sc.cyc = { t: ON + OFF - 35, on: false }, geo = beamGeo(), CL = ['#ff5a8a', '#6ab8ff', '#ffd54a', '#8aff9a'], H = [];
    [[-30, 34], [30, 34], [-30, -34], [30, -34]].forEach(([x, z], i) => { const a = sc.asset('szperacz', x, 0.02, z), g = a.userData.parts.glowica, m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: CL[i], vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.y = 0.55; g.add(m); H.push({ g, m, i }); });
    const ring = new T.Mesh(new T.TorusGeometry(36.4, 0.35, 8, 72), new T.MeshBasicMaterial({ color: '#ff5a8a', transparent: true, opacity: 0 })); ring.rotation.x = Math.PI / 2; ring.position.y = 13.1; sc.o.add(ring); let bt = 0;
    sc.party = () => { c.t = ON + OFF; };
    sc.act.push((dt) => { c.t += dt; if (c.t >= ON + OFF) { c.t = 0; c.on = true; } if (c.t > ON) c.on = false; const k = c.on ? clamp(c.t / 4, 0, 1) : 0, p = c.t * 2.1; H.forEach((h) => { h.m.visible = k > 0; h.m.material.opacity = k * (0.05 + E.night * 0.4); h.g.rotation.x = Math.sin(c.t * 0.7 + h.i * 1.7) * 0.5; h.g.rotation.z = Math.cos(c.t * 0.53 + h.i * 2.3) * 0.5; }); ring.visible = k > 0; ring.material.opacity = k * (0.35 + 0.65 * Math.pow(Math.abs(Math.sin(p * Math.PI)), 3)); ring.material.color.set(CL[Math.floor(p / 2) % 4]); if (c.on && window.Sfx && Sfx.beat) { bt -= dt; if (bt <= 0) { bt = 0.476; Sfx.beat(near(sc)); } } });
    const go = () => (c.on ? (c.t < 45 ? 1 : 0.08) : c.t < ON + 40 || c.t > ON + OFF - 35 ? 1 : 0.1), O = { end: [40, 54], gap: 5, it: [null, null, 'torba', 'balon'], burst: () => (c.on ? (c.t < 55 ? false : null) : c.t < ON + 45) };
    sc.guests(18, go, O, [[14, 50], [11, 46], [10.6, 40.4], [6, 39.9], [3, 38.8]]); sc.guests(18, go, O, [[-14, 50], [-11, 46], [-10.6, 40.4], [-6, 39.9], [-3, 38.8]]);
    [-1, 1].forEach((s) => { for (let i = 0; i < 4; i++) sc.kit.push(['barierka', s * 12.4, 0.03, 41.6 + i * 2.4, Math.PI / 2]); }); sc.truck({ c: '#7d5aa6', at: [-26, 43], n: 5 }, () => (go() > 0.5 ? 1 : 0.3)); sc.truck({ c: '#2f9a6a', at: [26, 43], n: 4 }, () => (go() > 0.5 ? 1 : 0.3));
    for (let i = 0; i < 10; i++) sc.stand((i % 2 ? 1 : -1) * (15 + (i >> 1) * 1.4), 45 + (i % 3) * 1.1, Math.PI / 2, look(), () => c.on, (m) => { m.up = Math.sin(clock * 0.7 + i) > -0.3 ? 1 : 0; m.ph += 0.05; });
    sc.say = () => (c.on ? _('Trwa koncert. Bas słychać trzy ulice dalej.') : c.t > ON + OFF - 35 ? _('Zaraz koncert, przed wejściem rośnie kolejka.') : _('Technicy szykują scenę na następny koncert.'));
  }
  function dworzec(sc) {
    const tr = sc.v.b.userData.parts.train, x0 = tr.position.x, C = 84; let t = 20; sc.in = true; // przyjazd, postój, odjazd do tunelu
    const L = 112, planes = [new T.Plane(new T.Vector3(1, 0, 0), 0), new T.Plane(new T.Vector3(-1, 0, 0), 0)], a = sc.w3(-51.2, 0), b = sc.w3(51.2, 0); planes[0].constant = -Math.min(a[0], b[0]); planes[1].constant = Math.max(a[0], b[0]);
    tr.traverse((m) => { if (m.isMesh) m.material = trainMat(m.material, planes); });
    sc.kit.push(['tunel', 50, 0, -26, 0], ['tunel', -50, 0, -26, Math.PI]); [-22, -15.5, 15.5, 22].forEach((x, i) => sc.kit.push(['taksowka', x, 0.05, 40, i % 2 ? 0 : Math.PI, 1, ['#f0b310']]));
    sc.act.push((dt) => { t = (t + dt) % C; const s = T.MathUtils.smoothstep; let d = 0; if (t < 9) { const q = 1 - t / 9; d = -(L + 20) * q * q; } else if (t > 40 && t < 54) { const q = (t - 40) / 14; d = (L + 20) * q * q; } else if (t >= 54) d = L + 60; tr.position.x = x0 + d; tr.visible = t < 54; sc.in = t > 9 && t < 40; });
    const P = [[14, 46], [4, 34], [0, 21.4]], O = { it: ['walizka', 'walizka', 'plecak', 'torba'], end: [36, 53], gap: 5 }; sc.guests(16, () => 0.25 + E.all * 0.4, O, P); sc.guests(20, () => (sc.in ? 1 : 0), Object.assign({}, O, { burst: () => (t > 12 && t < 40 ? true : null) }), [[-14, 46], [-4, 34], [0, 21.4]]);
    [[-24, 41.8], [17, 41.8]].forEach(([x, z]) => sc.stand(x, z, Math.PI / 2, look({ s: '#3a3d40' }), () => true, (m, q) => { m.arm = 0.3 + Math.max(0, Math.sin(q * 0.6 + x)) * 1.2; }));
    sc.say = () => (sc.in ? _('Pociąg stoi na peronie, podróżni wysypują się z dworca.') : t >= 54 ? _('Tory puste, następny pociąg za chwilę.') : t < 9 ? _('Pociąg wjeżdża na stację.') : _('Odjazd! Pociąg rusza w trasę.'));
  }
  function wieza(sc) {
    const o = () => E.eve; sc.guests(14, o, { it: ['aparat', 'plecak', null, 'balon'], end: [44, 54], gap: 8, kid: 0.2 }, [[10, 50], [3, 34], [0, 17.2]]);
    for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.24, r = 27 + (i % 3) * 3, x = Math.sin(a) * r, z = Math.cos(a) * r; let f = R() * 5; sc.stand(x, z, Math.atan2(z, -x), look({ it: i % 3 ? 'aparat' : null }), () => o() > 0.3 + i * 0.05, (m) => { if (!m.it) { m.arm2 = 2.3; m.nod = 0.35; return; } m.arm = 1.9; m.arm2 = 1.85; m.nod = 0.4; f -= 0.016; if (f < 0) { f = rr(3, 8); const p = sc.w3(x * 0.98, z * 0.98); X.emitP(p[0], 1.9, p[2], [0, 0, 0], '#ffffff', 0.18, 0); } }); }
    sc.truck({ c: '#2f9ae0', at: [-20, 40], n: 4 }, o); sc.stand(16, 40, Math.PI / 2, look({ it: 'balon', ic: '#d4213d', cap: '#f7c600' }), () => o() > 0.3, null); sc.say = () => (o() > 0.4 ? _('Turyści fotografują wieżę i czekają na windę.') : _('Ostatni turyści schodzą z tarasu.'));
  }

  // ---------- przechodnie na chodnikach: im więcej zabudowy w kwartale, tym większy ruch ----------
  function walkers(s, dt) {
    const sig = (s.distOpen || 1) + (s.own ? 'w|' : '|') + s.plots.reduce((a, p) => a + (p.st === 'built' ? 1 : 0), 0);
    if (sig !== pedSig) {
      pedSig = sig; const cnt = {}, B = {}; for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) if (c !== 1 || r !== 1) { B[c + ',' + r] = [c, r]; cnt[c + ',' + r] = 1; } DIST.slice(0, s.distOpen || 1).forEach((D) => D.blocks.forEach(([c, r]) => { B[c + ',' + r] = [c, r]; })); if (s.own) DIST.own.blocks.forEach(([c, r]) => { B[c + ',' + r] = [c, r]; cnt[c + ',' + r] = 2; });
      s.plots.forEach((p, i) => { const L = window.FD.LAYOUT[i]; if (p.st === 'built' && L && L.c !== undefined) cnt[L.c + ',' + L.r] = (cnt[L.c + ',' + L.r] || 0) + 1.3; });
      const old = {}; peds.forEach((p) => { (old[p.b] = old[p.b] || []).push(p); }); peds = [];
      Object.keys(B).forEach((b) => { const n = Math.min(7, Math.floor(cnt[b] || 0)), [c, r] = B[b], L = old[b] || []; for (let i = 0; i < n; i++) peds.push(L[i] || { b, x: (c - 1.5) * 70, z: (r - 1) * 70, u: R() * 232, d: R() < 0.5 ? 1 : -1, v: rr(1.1, 1.6), m: look(), q: R(), dog: R() < 0.18 ? { s: pick(['#8a5a34', '#2b2622', '#d9b98a', '#e8e4da']), ph: 0 } : null, kid: R() < 0.16 ? kid() : null, um: pick(['#2b2e36', '#d4213d', '#2c6fb0', '#f7c600']) }); });
    }
    const cp = X.cam.position; peds.forEach((p) => {
      p.u = (p.u + p.d * dt * p.v + 232) % 232; if (p.q > E.all + 0.1) return; const dx = p.x - cp.x, dz = p.z - cp.z; if (dx * dx + dz * dz > 330 * 330) return;
      if (!inView(p.x, p.z, 48)) return;
      const at = (u) => { u = (u + 232) % 232; const s1 = Math.floor(u / 58), k = u % 58 - 29; return [[k, -29, 0], [29, k, -Math.PI / 2], [-k, 29, Math.PI], [-29, -k, Math.PI / 2]][s1]; }, q = at(p.u), t = p.d < 0 ? Math.PI : 0; p.m.ph += dt * 6 * p.v; p.m.it = E.wet ? 'parasolka' : null; p.m.ic = p.um; man(p.m, p.x + q[0], 0.14, p.z + q[1], q[2] + t, 1);
      if (p.dog) { const g = at(p.u + p.d * 1.1); p.dog.ph += dt * 8; dog(p.dog, p.x + g[0] * 0.988, 0.14, p.z + g[1] * 0.988, g[2] + t, 1); } if (p.kid && !E.wet) { const g = at(p.u - p.d * 0.15); p.kid.ph += dt * 9 * p.v; man(p.kid, p.x + g[0] * 0.982, 0.14, p.z + g[1] * 0.982, g[2] + t, 1); }
    });
  }

  // ---------- pojazdy, które pojawiają się z budynkami ----------
  const FLEET = [['karetka', ['szpital'], 12, 5.6], ['woz_strazacki', ['remiza'], 10.5, 8.4], ['radiowoz', ['komisariat'], 11.5, 4.7, ['#f2f2ee']], ['gimbus', ['szkola', 'przedszkole'], 8.5, 8.2], ['taksowka', ['hotel', 'dworzec', 'galeria'], 10, 4.4, ['#f0b310']], ['taksowka', ['hotel', 'arena', 'kino'], 10, 4.4, ['#f0b310']]];
  const fleet = {};
  function vehicles(s, dt) {
    carT -= dt; if (carT <= 0) { carT = 2; FLEET.forEach((F, i) => { const at = s.plots.findIndex((p) => p.st === 'built' && F[1].includes(p.type)); if (at >= 0 && !fleet[i]) { const o = M.asset(F[0], { tint: F[4] || ['#ffffff'] }); X.scene.add(o); const line = X.HZ.reduce((a, z) => (Math.abs(z - X.PLOT[at].road) < Math.abs(a - X.PLOT[at].road) ? z : a), X.HZ[0]), lim = Math.min(330, X.HL(line) - 6), dir = i % 2 ? 1 : -1; const c = { o, h: true, dir, line, lim, u: clamp(X.PLOT[at].x * dir, -lim, lim), v: F[2], v0: F[2], s: 0, len: F[3], life: 1, t: R() * 40, em: i < 3 }; X.cars.push(c); fleet[i] = c; } else if (at < 0 && fleet[i]) { drop(i); } }); }
    for (const i in fleet) { const c = fleet[i], k = c.o.userData.parts.kogut; c.t = (c.t + dt) % 60; if (c.em) { const a = c.t < 22; c.v = a ? c.v0 * 1.35 : c.v0; if (k) k.visible = !a || Math.sin(clock * 15) > 0; } }
  }
  function drop(i) { const c = fleet[i], k = X.cars.indexOf(c); if (k >= 0) X.cars.splice(k, 1); X.scene.remove(c.o); delete fleet[i]; }

  // ---------- pętla ----------
  function init(x) {
    X = x; on = M.has('postac') && M.has('kibic'); if (!on) return false;
    const P = (k, n, p, cap, sh) => { pools[k] = new Pool(n, p, cap, sh); };
    P('tulow', 'postac', 'tulow', MAX, 1); P('noga', 'postac', 'noga', MAX * 2, 1); P('reka', 'postac', 'reka', MAX * 2); for (let i = 0; i < 5; i++) P('glowa' + i, 'postac', 'glowa' + i, 260, 1); P('helm', 'postac', 'helm', 20); P('czapka', 'postac', 'czapka', 120);
    [['torba', 160], ['walizka', 80], ['teczka', 100], ['parasolka', 260], ['balon', 60], ['szalik', 60], ['plecak', 80], ['aparat', 60]].forEach(([k, n]) => P('r_' + k, 'postac', 'r_' + k, n, k === 'parasolka')); P('pies', 'pies', 'body', 60, 1); P('ogon', 'pies', 'ogon', 60); P('pilka', 'pilka', 'body', 30); return true;
  }
  // co jest w kadrze (z zapasem): ludzi poza kadrem nie rysujemy, a ich ruch liczymy rzadziej, za to większym krokiem
  const fr = new T.Frustum(), fm = new T.Matrix4(), ball = new T.Sphere(); let tickN = 0;
  const inView = (x, z, r) => { ball.center.set(x, 2, z); ball.radius = r; return fr.intersectsSphere(ball); };
  function tick(s, dt) {
    if (!on || !s) return; dt = Math.min(dt, 0.1); clock += dt; tickN++; fr.setFromProjectionMatrix(fm.multiplyMatrices(X.cam.projectionMatrix, X.cam.matrixWorldInverse)); mood(s); const cp = X.cam.position, C = X.S.walk ? X.wk : X.ctl; let made = 0;
    s.plots.forEach((pl, i) => {
      const v = X.views[i]; let sc = live.get(i); if (sc && (sc.v !== v || pl.st !== 'built')) { sc.kill(); live.delete(i); sc = null; } if (pl.st !== 'built' || !v || !v.b) return;
      const q = X.PLOT[i], d = Math.hypot(q.x - C.x, q.z - C.z), dc = Math.hypot(q.x - cp.x, cp.y, q.z - cp.z), far = q.mega ? 480 : 300;
      if (!sc) { if (made || d > (q.mega ? 330 : 190) || dc > far) return; made = 1; sc = new Scene(i, pl, v); live.set(i, sc); }
      const vis = dc < far; sc.o.visible = dc < far + 120; if (!vis) return; sc.lag = (sc.lag || 0) + dt; if (!inView(q.x, q.z, q.mega ? 95 : 32) && (tickN + i) % 8) return; const w = Math.min(sc.lag, 0.4); sc.lag = 0; for (const f of sc.act) f(w);
    });
    walkers(s, dt); vehicles(s, dt); for (const k in pools) pools[k].end();
  }
  function reset() { live.forEach((sc) => sc.kill()); live.clear(); peds = []; pedSig = ''; for (const i in fleet) drop(i); }
  // jedno zdanie do karty budynku
  const text = (i) => { const sc = live.get(i); return sc && sc.say ? sc.say() : ''; };
  // wydarzenie w grze uruchamia mecz albo koncert od razu
  function party(type) { live.forEach((sc) => { if (sc.type === type && sc.party) sc.party(); }); }
  window.Life = { init, warm, tick, reset, text, party, live, pools, E, get on() { return on; }, get peds() { return peds; } };
})();

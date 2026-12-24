// Modele 3D budowane z kodu: budynki dzielone na kroki budowy, maszyny, ludzie, rekwizyty.
(function () {
  'use strict';
  const T3 = THREE;
  const cc = {};
  const col = (h) => { if (!cc[h]) { const c = new T3.Color(h); cc[h] = [c.r, c.g, c.b]; } return cc[h]; };
  const shade = (h, f) => '#' + new T3.Color(h).multiplyScalar(f).getHexString();

  function rng(seed) { let s = (seed * 7919 + 13) | 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- materiały ----------
  const U = { night: { value: 0 }, snow: { value: 0 }, time: { value: 0 } };
  const solid = new T3.MeshLambertMaterial({ vertexColors: true });
  solid.onBeforeCompile = (sh) => {
    sh.uniforms.uSnow = U.snow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP;varying float vP;varying vec3 vLP;varying vec3 vLN;varying float vUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aP;vLP=position;vLN=normal;vUp=normalize(mat3(modelMatrix)*normal).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;varying float vP;varying vec3 vLP;varying vec3 vLN;varying float vUp;\nfloat ln(float c,float w){float f=fwidth(c);float d=abs(fract(c)-.5);return smoothstep(.5-w-f,.5-w+f,d)*(1.-smoothstep(.25,.7,f));}')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 an=abs(vLN); float hu=an.x>an.z?vLP.z:vLP.x;
        if(vP>.5&&vP<1.5&&an.y<.5){ float r=vLP.y/.26; float o=mod(floor(r),2.)*.5; diffuseColor.rgb*=1.-.42*max(ln(r+.5,.07),ln(hu/.5+o,.035)); }
        else if(vP>1.5&&vP<2.5){ diffuseColor.rgb*=1.-.3*ln((an.y>.5?vLP.z:vLP.y)/.22,.06); }
        else if(vP>2.5&&vP<3.5&&an.y<.5){ diffuseColor.rgb*=1.-.2*ln(hu/.55,.14); }
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.95),uSnow*smoothstep(.45,.8,vUp)*(vP>8.?.3:.85)); }`);
  };
  const glass = new T3.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.1 });
  glass.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = U.night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aP;varying float vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=aP;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;varying float vP;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vP*uNight*vec3(1.5,.92,.42);');
  };

  // ---------- budowniczy geometrii ----------
  const _e = new T3.Euler(), _m = new T3.Matrix4(), _v = new T3.Vector3();
  class G {
    constructor() { this.p = []; this.n = []; this.c = []; this.l = []; }
    get empty() { return !this.p.length; }
    tri(a, b, c, h, pt) {
      const k = Array.isArray(h) ? h : col(h);
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      for (const q of [a, b, c]) {
        this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz);
        const f = ny < 0.5 && q[1] < 0.06 ? 0.72 : 1; this.c.push(k[0] * f, k[1] * f, k[2] * f); this.l.push(pt || 0);
      }
    }
    quad(a, b, c, d, h, pt) { this.tri(a, b, c, h, pt); this.tri(a, c, d, h, pt); }
    // x,z: środek; y: dół
    box(x, y, z, w, h, d, c, o) {
      o = o || {};
      const a = w / 2, b = h / 2, e = d / 2, cy = y + b;
      let P = [[-a, -b, -e], [a, -b, -e], [a, b, -e], [-a, b, -e], [-a, -b, e], [a, -b, e], [a, b, e], [-a, b, e]];
      if (o.rx || o.ry || o.rz) { _m.makeRotationFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')); P = P.map((q) => { _v.set(q[0], q[1], q[2]).applyMatrix4(_m); return [_v.x, _v.y, _v.z]; }); }
      P = P.map((q) => [q[0] + x, q[1] + cy, q[2] + z]);
      const p = o.p || 0, t = o.top || c;
      this.quad(P[4], P[5], P[6], P[7], c, p); this.quad(P[1], P[0], P[3], P[2], c, p);
      this.quad(P[5], P[1], P[2], P[6], c, p); this.quad(P[0], P[4], P[7], P[3], c, p);
      this.quad(P[7], P[6], P[2], P[3], t, p); if (y > 0.03) this.quad(P[0], P[1], P[5], P[4], c, p);
      return this;
    }
    // walec lub stożek ścięty; axis: 'y' | 'x' | 'z'
    cyl(x, y, z, r0, r1, h, seg, c, axis) {
      const pt = (r, i, t) => {
        const an = i / seg * Math.PI * 2, u = Math.cos(an) * r, v = Math.sin(an) * r;
        return axis === 'x' ? [x + t, y + u, z + v] : axis === 'z' ? [x + v, y + u, z + t] : [x + v, y + t, z + u];
      };
      const a = axis ? -h / 2 : 0, b = axis ? h / 2 : h;
      for (let i = 0; i < seg; i++) {
        this.quad(pt(r0, i, a), pt(r0, i + 1, a), pt(r1, i + 1, b), pt(r1, i, b), c);
        if (r1 > 0.01) this.tri(pt(0, 0, b), pt(r1, i, b), pt(r1, i + 1, b), c);
        if (axis) this.tri(pt(0, 0, a), pt(r0, i + 1, a), pt(r0, i, a), c);
      }
      return this;
    }
    blob(x, y, z, r, c, sq, R) {
      const g = new T3.IcosahedronGeometry(r, 1), a = g.attributes.position, f = R || Math.random;
      const jit = {};
      const at = (i) => { const k = [a.getX(i), a.getY(i), a.getZ(i)], id = k.map((v) => v.toFixed(2)).join(); const j = jit[id] || (jit[id] = 0.86 + f() * 0.28); return [x + k[0] * j, y + k[1] * j * (sq || 1), z + k[2] * j]; };
      for (let i = 0; i < a.count; i += 3) { const A = at(i), B = at(i + 1), C = at(i + 2); const my = (A[1] + B[1] + C[1]) / 3 - y; this.tri(A, B, C, col(shade(c, 0.86 + 0.2 * (my / r)))); }
      return this;
    }
    add(o) { for (const k of ['p', 'n', 'c', 'l']) { const s = o[k], d = this[k]; for (let i = 0; i < s.length; i++) d.push(s[i]); } return this; }
    geo() {
      const g = new T3.BufferGeometry();
      g.setAttribute('position', new T3.Float32BufferAttribute(this.p, 3));
      g.setAttribute('normal', new T3.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new T3.Float32BufferAttribute(this.c, 3));
      g.setAttribute('aP', new T3.Float32BufferAttribute(this.l, 1));
      return g;
    }
    mesh(mat, shadow) { const m = new T3.Mesh(this.geo(), mat || solid); m.castShadow = shadow !== false; m.receiveShadow = true; return m; }
  }

  // napisy na tablicach
  const texCache = {};
  function signCanvas(text, w, h, bg, fg) {
    const c = document.createElement('canvas'), r = 96; c.width = Math.min(1024, w * r); c.height = c.width * h / w;
    const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
    const ls = text.split('\n'); let fs = c.height / ls.length * 0.72;
    const set = () => { x.font = '700 ' + fs + 'px "Barlow Condensed","Arial Narrow",Arial,sans-serif'; };
    set(); const mw = Math.max(...ls.map((l) => x.measureText(l).width)); if (mw > c.width * 0.92) { fs *= c.width * 0.92 / mw; set(); }
    ls.forEach((l, i) => x.fillText(l, c.width / 2, c.height * (i + 0.54) / ls.length));
    return c;
  }
  function sign(text, w, h, bg, fg) {
    const key = [text, w, h, bg, fg].join('|');
    if (!texCache[key]) {
      const t = new T3.CanvasTexture(signCanvas(text, w, h, bg, fg)); t.colorSpace = T3.SRGBColorSpace; t.anisotropy = 4;
      texCache[key] = new T3.MeshLambertMaterial({ map: t, side: T3.DoubleSide });
    }
    return new T3.Mesh(new T3.PlaneGeometry(w, h), texCache[key]);
  }

  // ---------- budynki ----------
  const RAW = '#c4683d', CON = '#a9a7a0', CON2 = '#95938c', WOOD = '#c69a5e', WOOD2 = '#a87b45', STEEL = '#6d7780', FR = '#f3f1ea';
  const GLS = ['#33505f', '#2c4656', '#3b5a69'];

  class B {
    constructor(seed) { this.steps = []; this.R = rng(seed); this.signs = []; this.Y0 = 0.15; }
    step(st, at, o) { const s = Object.assign({ st, at, s: new G(), g: new G() }, o); this.steps.push(s); return s; }
    // ściana z otworami; side 0 przód(+z) 1 prawo(+x) 2 tył 3 lewo
    wall(g, W, D, side, y, h, ops, c, off, th, pat, vary) {
      const L = side % 2 ? D : W, dist = (side % 2 ? W : D) / 2 + off;
      const put = (u0, u1, y0, y1) => {
        if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return;
        const u = (u0 + u1) / 2, w = u1 - u0, k = vary ? shade(c, 0.94 + this.R() * 0.12) : c;
        if (side === 0) g.box(u, y0, dist, w, y1 - y0, th, k, { p: pat });
        else if (side === 2) g.box(-u, y0, -dist, w, y1 - y0, th, k, { p: pat });
        else if (side === 1) g.box(dist, y0, -u, th, y1 - y0, w, k, { p: pat });
        else g.box(-dist, y0, u, th, y1 - y0, w, k, { p: pat });
      };
      const e = off > 0 ? off + th / 2 : 0; let cur = -L / 2 - (side % 2 ? 0 : e);
      const end = L / 2 + (side % 2 ? 0 : e);
      ops.forEach((o) => { put(cur, o.u - o.w / 2, y, y + h); put(o.u - o.w / 2, o.u + o.w / 2, y, y + o.y); put(o.u - o.w / 2, o.u + o.w / 2, y + o.y + o.h, y + h); cur = o.u + o.w / 2; });
      put(cur, end, y, y + h);
    }
    pane(st, W, D, side, y, o, fr, fine) {
      const dist = (side % 2 ? W : D) / 2 - 0.1, R = this.R;
      const bx = (g, u, yy, w, h, th, c, p, dd) => {
        const dd2 = dist + (dd || 0);
        if (side === 0) g.box(u, yy, dd2, w, h, th, c, { p }); else if (side === 2) g.box(-u, yy, -dd2, w, h, th, c, { p });
        else if (side === 1) g.box(dd2, yy, -u, th, h, w, c, { p }); else g.box(-dd2, yy, u, th, h, w, c, { p });
      };
      if (o.door) {
        bx(st.s, o.u, y + o.y, o.w, o.h, 0.1, o.door, o.pat === undefined ? 2 : o.pat);
        if (!o.gate) bx(st.s, o.u + o.w * 0.34, y + o.y + o.h * 0.45, 0.07, 0.22, 0.06, '#d8d8d4', 0, 0.08);
        return;
      }
      bx(st.g, o.u, y + o.y, o.w, o.h, 0.05, GLS[Math.floor(R() * 3)], R() < 0.55 ? 0.5 + R() * 0.6 : 0);
      fr = fr || FR; const t = 0.08;
      if (fine !== false) {
        bx(st.s, o.u - o.w / 2 + t / 2, y + o.y, t, o.h, 0.12, fr); bx(st.s, o.u + o.w / 2 - t / 2, y + o.y, t, o.h, 0.12, fr);
        bx(st.s, o.u, y + o.y, o.w, t, 0.12, fr); bx(st.s, o.u, y + o.y + o.h - t, o.w, t, 0.12, fr);
      }
      if (o.w > 1.1) { const n = Math.max(1, Math.round(o.w / 1.1) - 1); for (let i = 1; i <= n; i++) bx(st.s, o.u - o.w / 2 + o.w * i / (n + 1), y + o.y, 0.06, o.h, 0.1, fr); }
      if (fine !== false && o.y > 0.4) bx(st.s, o.u, y + o.y - 0.07, o.w + 0.2, 0.07, 0.3, '#d9d7d0', 0, 0.18);
    }
    // piętrowy prostopadłościan: stan surowy, okna, elewacja
    body(c) {
      const { W, D, n, fh, ops, wall } = c, Y = c.y || this.Y0, x0 = c.k0 || 0, x1 = c.k1 || 1, rawc = c.raw || RAW;
      const span = (x1 - x0) / n;
      const tmp = this.steps.length;
      for (let f = 0; f < n; f++) {
        const y = Y + f * fh, a = x0 + f * span, O = [0, 1, 2, 3].map((s) => ops(s, f) || []);
        if (c.frame) {
          const s = this.step('konstr', a); const nx = Math.max(2, Math.round(W / 5)), nz = Math.max(2, Math.round(D / 5));
          for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (i % nx === 0 || j % nz === 0 || (i + j) % 2) s.s.box(-W / 2 + 0.35 + (W - 0.7) * i / nx, y, -D / 2 + 0.35 + (D - 0.7) * j / nz, 0.5, fh - 0.25, 0.5, c.col || CON2);
          s.s.box(0, y, 0, W * 0.3, fh, D * 0.3, CON);
        } else {
          const s1 = this.step('konstr', a), s2 = this.step('konstr', a + span * 0.4);
          this.wall(s1.s, W, D, 0, y, fh - 0.22, O[0], rawc, -0.15, 0.3, 1, 1); this.wall(s1.s, W, D, 3, y, fh - 0.22, O[3], rawc, -0.15, 0.3, 1, 1);
          this.wall(s2.s, W, D, 2, y, fh - 0.22, O[2], rawc, -0.15, 0.3, 1, 1); this.wall(s2.s, W, D, 1, y, fh - 0.22, O[1], rawc, -0.15, 0.3, 1, 1);
          s2.s.box(W * 0.12, y, 0, 0.2, fh - 0.22, D - 0.6, shade(rawc, 0.9), { p: 1 }); s2.s.box(-W * 0.2, y, D * 0.08, W * 0.55, fh - 0.22, 0.2, shade(rawc, 0.9), { p: 1 });
        }
        const sl = this.step('konstr', a + span * 0.78);
        sl.s.box(0, y + fh - 0.22, 0, W - 0.02, 0.22, D - 0.02, CON);
        const wi = this.step('inst', 0.15 + 0.75 * f / n);
        O.forEach((os, sd) => os.forEach((o) => this.pane(wi, W, D, sd, y, o, c.fr, c.fine)));
        for (let sd = 0; sd < 4; sd++) {
          const at = n > 3 ? 0.05 + 0.75 * ((n - 1 - f) / n) + sd * 0.15 / n : 0.05 + 0.19 * sd + 0.05 * f;
          const key = 'w' + at.toFixed(3) + (n > 3 ? f : sd), last = this[key + tmp] || (this[key + tmp] = this.step('wyk', at));
          const cl = typeof wall === 'function' ? wall(f, sd) : wall;
          this.wall(last.s, W, D, sd, y, fh, O[sd], cl, 0.06, 0.14, c.pat || 0);
          if (c.trim) O[sd].forEach((o) => { if (!o.door && o.y > 0.3) this.trim(last.s, W, D, sd, y, o, c.trim); });
          if (c.band && (f === n - 1 || c.bandAll)) this.band(last.s, W, D, sd, y + fh - 0.12, c.band);
        }
      }
      return Y + n * fh;
    }
    trim(g, W, D, side, y, o, c) {
      const d = (side % 2 ? W : D) / 2 + 0.17; const f = (u, yy, w, h) => (side === 0 ? g.box(u, yy, d, w, h, 0.1, c) : side === 2 ? g.box(-u, yy, -d, w, h, 0.1, c) : side === 1 ? g.box(d, yy, -u, 0.1, h, w, c) : g.box(-d, yy, u, 0.1, h, w, c));
      f(o.u, y + o.y + o.h, o.w + 0.35, 0.16); f(o.u - o.w / 2 - 0.09, y + o.y, 0.14, o.h); f(o.u + o.w / 2 + 0.09, y + o.y, 0.14, o.h);
    }
    band(g, W, D, side, y, c) { const d = (side % 2 ? W : D) / 2 + 0.2; if (side % 2) g.box(side === 1 ? d : -d, y, 0, 0.35, 0.28, D + 0.75, c); else g.box(0, y, side === 0 ? d : -d, W + 0.75, 0.28, 0.35, c); }
    // dach dwuspadowy z kalenicą wzdłuż x
    gable(c) {
      const { W, D, y, H, tile } = c, ov = c.ov === undefined ? 0.7 : c.ov, cx = c.x || 0, cz = c.z || 0, wl = c.wall || '#eee';
      const a = Math.atan2(H, D / 2), Ls = (D / 2 + ov) / Math.cos(a), n = Math.max(3, Math.round(W / 1.1));
      const g1 = this.step('dach', c.k0 || 0.02);
      [-1, 1].forEach((sx) => { // trójkąty szczytowe
        const x = cx + sx * (W / 2 - 0.15), A = [x, y, cz - D / 2], B2 = [x, y, cz + D / 2], C = [x, y + H, cz];
        g1.s.tri(A, B2, C, RAW, 1); g1.s.tri(B2, A, C, RAW, 1);
        const f = this.step('wyk', sx < 0 ? 0.5 : 0.3), xx = cx + sx * (W / 2 + 0.08);
        const a1 = [xx, y - 0.02, cz - D / 2 - 0.1], b1 = [xx, y - 0.02, cz + D / 2 + 0.1], c1 = [xx, y + H + 0.05, cz];
        f.s.tri(a1, b1, c1, wl); f.s.tri(b1, a1, c1, wl);
        if (H > 2.4) { const wi = this.step('wyk', sx < 0 ? 0.52 : 0.32); wi.s.box(xx + sx * 0.03, y + 0.55, cz, 0.08, 1.35, 1.5, FR); wi.g.box(xx + sx * 0.06, y + 0.65, cz, 0.08, 1.15, 1.3, GLS[0], { p: this.R() < 0.6 ? 0.8 : 0 }); }
      });
      for (let q = 0; q < 4; q++) {
        const s = this.step('dach', 0.08 + q * 0.09);
        for (let i = Math.floor(n * q / 4); i < Math.floor((n + 1) * (q + 1) / 4) && i <= n; i++) {
          const x = cx - W / 2 + 0.1 + (W - 0.2) * i / n;
          [-1, 1].forEach((sz) => s.s.box(x, y + H / 2 - ov * Math.tan(a) / 2 - 0.08, cz + sz * (D / 2 + ov) / 2, 0.1, 0.2, Ls, WOOD, { rx: sz * a }));
        }
        if (q === 3) s.s.box(cx, y + H - 0.25, cz, W, 0.22, 0.16, WOOD2);
      }
      const rows = Math.max(5, Math.round(Ls / 0.55)), grp = 4;
      for (let q = 0; q < grp; q++) [-1, 1].forEach((sz) => {
        const s = this.step('dach', 0.5 + q * 0.1 + (sz > 0 ? 0 : 0.05));
        for (let r = Math.floor(rows * q / grp); r < Math.floor(rows * (q + 1) / grp); r++) {
          const t = (r + 0.5) / rows * Ls, hz = D / 2 + ov - t * Math.cos(a), hy = y - ov * Math.tan(a) + t * Math.sin(a);
          s.s.box(cx, hy + 0.09, cz + sz * hz, W + ov * 1.4, 0.13, Ls / rows + 0.12, shade(tile, 0.92 + this.R() * 0.16), { rx: sz * (a - 0.07) });
        }
      });
      const e = this.step('dach', 0.93); e.s.box(cx, y + H + 0.06, cz, W + ov * 1.45, 0.2, 0.36, shade(tile, 0.8));
      [-1, 1].forEach((sz) => e.s.box(cx, y - ov * Math.tan(a) - 0.05, cz + sz * (D / 2 + ov + 0.06), W + ov * 1.4, 0.14, 0.16, '#5b5f63'));
    }
    // dach czterospadowy z pierścieni; a,b: połówki boków
    hip(c) {
      const { W, D, y, H, tile } = c, ov = c.ov === undefined ? 0.7 : c.ov, a = W / 2 + ov, b = D / 2 + ov, m = c.cut || Math.min(a, b), n = c.rows || Math.round(H / 0.32) + 4, k0 = c.k0 || 0, sp = (c.k1 || 1) - k0;
      for (let q = 0; q < 3; q++) {
        const s = this.step('dach', k0 + sp * (0.05 + q * 0.12));
        for (let i = q; i < 12; i += 3) { const u = -1 + 2 * (i + 0.5) / 12; [-1, 1].forEach((sg) => { this.beam(s.s, [u * a * 0.96, y - 0.12, sg * b * 0.96], [u * (a - m), y + H - 0.2, sg * (b - m)], 0.12, WOOD); if (i % 2) this.beam(s.s, [sg * a * 0.96, y - 0.12, u * b * 0.96], [sg * (a - m), y + H - 0.2, u * (b - m)], 0.12, WOOD); }); }
      }
      const grp = 4;
      for (let q = 0; q < grp; q++) {
        const s = this.step('dach', k0 + sp * (0.45 + q * 0.12));
        for (let r = Math.floor(n * q / grp); r < Math.floor(n * (q + 1) / grp); r++) {
          const t0 = r / n, t1 = (r + 1) / n, A = a - m * t0, Bz = b - m * t0, A1 = a - m * t1, B1 = b - m * t1, y0 = y + H * t0 + 0.1, y1 = y + H * t1 + 0.04, k = shade(tile, 0.92 + this.R() * 0.16);
          s.s.quad([-A, y0, Bz], [A, y0, Bz], [A1, y1, B1], [-A1, y1, B1], k); s.s.quad([A, y0, -Bz], [-A, y0, -Bz], [-A1, y1, -B1], [A1, y1, -B1], k);
          s.s.quad([A, y0, Bz], [A, y0, -Bz], [A1, y1, -B1], [A1, y1, B1], k); s.s.quad([-A, y0, -Bz], [-A, y0, Bz], [-A1, y1, B1], [-A1, y1, -B1], k);
          const dk = shade(tile, 0.7); s.s.box(0, y0 - 0.06, Bz - 0.03, A * 2, 0.07, 0.06, dk); s.s.box(0, y0 - 0.06, -Bz + 0.03, A * 2, 0.07, 0.06, dk); s.s.box(A - 0.03, y0 - 0.06, 0, 0.06, 0.07, Bz * 2, dk); s.s.box(-A + 0.03, y0 - 0.06, 0, 0.06, 0.07, Bz * 2, dk);
        }
        if (q === 0) s.s.box(0, y - 0.08, 0, a * 2, 0.16, b * 2, '#e8e4da');
        if (q === 3) s.s.box(0, y + H - 0.04, 0, Math.max(0.3, (a - m) * 2 + 0.2), 0.16, Math.max(0.3, (b - m) * 2 + 0.2), shade(tile, 0.8));
      }
    }
    beam(g, p, q, t, c) {
      const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], L = Math.hypot(dx, dy, dz);
      g.box((p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - t / 2, (p[2] + q[2]) / 2, t, t, L, c, { ry: Math.atan2(dx, dz), rx: -Math.asin(dy / L) });
    }
    flat(c) {
      const { W, D, y } = c, x = c.x || 0, z = c.z || 0, h = c.h || 0.7, pc = c.col || '#dcd9d1';
      const s0 = this.step('dach', 0.1); s0.s.box(x, y, z, W - 0.4, 0.14, D - 0.4, '#d8b46a');
      for (let q = 0; q < 4; q++) { const s = this.step('dach', 0.3 + q * 0.1); s.s.box(x - W / 2 + (q + 0.5) * W / 4, y + 0.14, z, W / 4 - 0.03, 0.06, D - 0.3, shade('#55585a', 0.95 + this.R() * 0.1)); }
      const p = this.step('dach', 0.72), t = 0.3;
      p.s.box(x, y, z + D / 2 - t / 2 + 0.08, W + 0.16, h, t, pc); p.s.box(x, y, z - D / 2 + t / 2 - 0.08, W + 0.16, h, t, pc);
      p.s.box(x + W / 2 - t / 2 + 0.08, y, z, t, h, D - 0.4, pc); p.s.box(x - W / 2 + t / 2 - 0.08, y, z, t, h, D - 0.4, pc);
      const e = this.step('inst', 0.2); const n = c.units || 2;
      for (let i = 0; i < n; i++) { const ux = x - W * 0.3 + W * 0.6 * (i + 0.5) / n, uz = z + (this.R() - 0.5) * D * 0.4; e.s.box(ux, y + 0.2, uz, 1.8, 1.1, 1.3, '#c9cccd', { p: 3 }); e.s.cyl(ux, y + 1.3, uz, 0.42, 0.42, 0.12, 10, '#4a4f52'); }
    }
    fund(W, D, deep, cx) {
      cx = cx || 0; const k0 = this.steps.length;
      const a = this.step('fund', 0.02, { raw: 1 }), b = this.step('fund', 0.3, { raw: 1, tmp: 'fund' }), c = this.step('fund', 0.55), d = this.step('fund', 0.85);
      const nx = Math.round(W / 1.2), nz = Math.round(D / 1.2), y = -deep;
      for (let i = 0; i <= nx; i++) a.s.box(-W / 2 + W * i / nx, y + 0.12, 0, 0.06, 0.06, D, '#7c4a35');
      for (let i = 0; i <= nz; i++) a.s.box(0, y + 0.18, -D / 2 + D * i / nz, W, 0.06, 0.06, '#7c4a35');
      [[0, D / 2, W, 0.1], [0, -D / 2, W, 0.1], [W / 2, 0, 0.1, D], [-W / 2, 0, 0.1, D]].forEach((q) => b.s.box(q[0] * 1.03, y, q[1] * 1.03, q[2] * 1.03 + 0.1, deep + 0.2, q[3] === D ? D * 1.03 : 0.1, WOOD, { p: 2 }));
      c.s.box(0, y, 0, W, 0.5, D, CON2);
      const w = 0.45; [[0, D / 2 - w / 2, W, w], [0, -D / 2 + w / 2, W, w], [W / 2 - w / 2, 0, w, D], [-W / 2 + w / 2, 0, w, D], [0, 0, w, D]].forEach((q) => c.s.box(q[0], y + 0.5, q[1], q[2], deep - 0.55, q[3], CON));
      d.s.box(0, -0.1, 0, W + 0.1, 0.25, D + 0.1, CON);
      if (cx) this.steps.slice(k0).forEach((s) => { for (let i = 0; i < s.s.p.length; i += 3) s.s.p[i] += cx; });
    }
    sign(st, at, text, x, y, z, w, h, bg, fg, ry) { this.signs.push({ st, at, text, x, y, z, w, h, bg, fg, ry: ry || 0 }); }
    tree(g, x, z, s, kind) {
      const R = this.R; s = s || 1;
      if (kind === 'pine') { g.cyl(x, 0, z, 0.16 * s, 0.1 * s, 1.2 * s, 6, '#6b4a2f'); for (let i = 0; i < 3; i++) g.cyl(x, (0.8 + i * 1.1) * s, z, (1.4 - i * 0.35) * s, 0.02, 1.8 * s, 8, shade('#2f5d3a', 0.9 + i * 0.12)); return; }
      g.cyl(x, 0, z, 0.16 * s, 0.1 * s, 1.6 * s, 6, '#6b4a2f'); g.blob(x, 2.5 * s, z, 1.25 * s, '#5d8c3a', 1.05, R); g.blob(x + 0.6 * s, 2.0 * s, z + 0.3 * s, 0.8 * s, '#6c9a41', 1, R);
    }
    hedge(g, x, z, w, d) { g.box(x, 0, z, w, 0.9, d, '#3f6b34', { top: '#5a8a44' }); }
  }

  const even = (L, n, w, y, h, m) => { const o = []; for (let i = 0; i < n; i++) o.push({ u: -L / 2 + (m || 0) + (L - 2 * (m || 0)) * (i + 0.5) / n, w, y, h }); return o; };
  const PL = ['#f1e6cf', '#e9d2a6', '#d9e0d3', '#f0eee6', '#e3b98f', '#cfd9de', '#e8cfc4'];
  const TL = ['#a63f2b', '#7d3b2c', '#4c4f55', '#8a4a30', '#5b3a33'];

  const MAKE = {
    ruin(b) {
      const W = 9, D = 7, c = '#9b8f80';
      const s = b.step('old', 0);
      const O = [[{ u: -2.4, w: 1.3, y: 0.9, h: 1.2 }, { u: 0.6, w: 1, y: 0, h: 2.1 }], [{ u: 0, w: 1.3, y: 0.9, h: 1.2 }], [{ u: 2, w: 1.3, y: 0.9, h: 1.2 }], []];
      [0, 1, 2, 3].forEach((i) => b.wall(s.s, W, D, i, 0, i === 1 ? 1.9 : 2.9, i === 1 ? [] : O[i], c, -0.15, 0.3, 1, 1));
      for (let i = 0; i < 6; i++) s.s.box(-4 + i * 1.3, 2.9 + (i % 2) * 0.2, 0, 0.14, 0.18, D - 1 - i * 0.6, WOOD2, { rx: 0.1 * (i % 3), rz: 0.08 * i });
      for (let i = 0; i < 26; i++) s.s.box(2 + b.R() * 5, 0, -4 + b.R() * 8, 0.4 + b.R() * 0.7, 0.15 + b.R() * 0.4, 0.3 + b.R() * 0.6, shade(c, 0.8 + b.R() * 0.4), { ry: b.R() * 3 });
      for (let i = 0; i < 9; i++) b.hedge(s.s, -9 + b.R() * 18, -9 + b.R() * 18, 0.8 + b.R(), 0.7 + b.R());
      b.tree(s.s, -8, 6, 1.2); b.tree(s.s, 8.5, -8, 0.9);
      return { W, D, H: 3.5 };
    },
    garaz(b) {
      const W = 8, D = 6.6, w = PL[Math.floor(b.R() * 7)], t = TL[Math.floor(b.R() * 5)], gc = ['#7a5230', '#e9e7e0', '#4a5358'][Math.floor(b.R() * 3)];
      b.fund(W, D, 0.9);
      const y = b.body({ W, D, n: 1, fh: 2.9, wall: w, ops: (s) => (s === 0 ? [{ u: -1.95, w: 2.8, y: 0, h: 2.3, door: gc, gate: 1 }, { u: 1.95, w: 2.8, y: 0, h: 2.3, door: gc, gate: 1 }] : s === 1 ? [{ u: 0, w: 1, y: 0, h: 2.1, door: '#6b4a2f' }] : s === 2 ? [{ u: 0, w: 1.6, y: 1.3, h: 0.8 }] : []) });
      b.gable({ W, D, y, H: 1.9, tile: t, wall: w, ov: 0.5 });
      const s = b.step('wyk', 0.82); s.s.box(0, 0, 8.6, 7.4, 0.07, 10.6, '#a9a59c', { p: 2 }); b.hedge(s.s, -9.5, 3, 0.9, 16); b.tree(s.s, 8.5, -6, 1.1); b.tree(s.s, -7, -9, 0.9, 'pine');
      car(s.s, s.g, 2, 8.4, Math.PI / 2, '#b5342b');
      return { W, D, H: 5 };
    },
    dom(b) {
      const W = 11, D = 9, w = PL[Math.floor(b.R() * 7)], t = TL[Math.floor(b.R() * 5)], dr = ['#6b4a2f', '#2f4a3c', '#3b3f45'][Math.floor(b.R() * 3)];
      b.fund(W, D, 1.2);
      const y = b.body({ W, D, n: 1, fh: 3, wall: w, ops: (s) => (s === 0 ? [{ u: -3.4, w: 1.8, y: 0.9, h: 1.4 }, { u: 0, w: 1.1, y: 0, h: 2.2, door: dr }, { u: 3.3, w: 2, y: 0.9, h: 1.4 }] : s === 2 ? [{ u: -3, w: 2.6, y: 0.1, h: 2.2 }, { u: 2.6, w: 1.4, y: 0.9, h: 1.4 }] : [{ u: -1.8, w: 1.2, y: 0.9, h: 1.4 }, { u: 2, w: 1.2, y: 0.9, h: 1.4 }]) });
      b.gable({ W, D, y, H: 4, tile: t, wall: w });
      const c = b.step('dach', 0.9); c.s.box(2.6, y + 2, -1.3, 0.8, 3, 0.8, '#a8573b', { p: 1 }); c.s.box(2.6, y + 5, -1.3, 1, 0.15, 1, CON2);
      const l = b.step('dach', 0.95); [-2.8, 2.8].forEach((x) => { l.s.box(x, y + 1.25, 3.25, 1.1, 0.12, 1.5, '#3d4145', { rx: 0.726 }); l.g.box(x, y + 1.33, 3.27, 0.85, 0.12, 1.25, GLS[0], { rx: 0.726, p: 0.7 }); });
      const p = b.step('wyk', 0.78); p.s.box(0, 0, 5.4, 3, 0.18, 2, '#b9b3a6'); p.s.box(0, 2.75, 5.3, 3.2, 0.14, 1.9, WOOD2); [-1.35, 1.35].forEach((x) => p.s.box(x, 0.18, 6, 0.16, 2.6, 0.16, WOOD2));
      yard(b, 0.86); return { W, D, H: 8 };
    },
    willa(b) {
      const W = 11, D = 10, w = ['#f4f1ea', '#e6e2d8', '#dfe3e2', '#efe2c8'][Math.floor(b.R() * 4)], t = ['#3f4246', '#4c4f55', '#8a3b2b'][Math.floor(b.R() * 3)], ac = '#8c6239';
      b.fund(W + 4.8, D, 1.3, 2.4);
      const y = b.body({ W, D, n: 2, fh: 3.1, wall: w, fr: '#3d4145', ops: (s, f) => (s === 0 ? (f ? [{ u: -2.9, w: 3.4, y: 0.1, h: 2.3 }, { u: 2.6, w: 2.2, y: 0.9, h: 1.4 }] : [{ u: -2.9, w: 3.4, y: 0.4, h: 2 }, { u: 1.2, w: 1.2, y: 0, h: 2.3, door: '#3d4145' }, { u: 3.8, w: 1, y: 0.4, h: 2 }]) : s === 2 ? [{ u: -2.4, w: 3.6, y: 0.1, h: 2.3 }, { u: 2.8, w: 1.8, y: 0.9, h: 1.4 }] : [{ u: -2.3, w: 1.6, y: 0.9, h: 1.4 }, { u: 2.3, w: 1.2, y: 0.9, h: 1.4 }]) });
      b.hip({ W, D, y, H: 2.6, tile: t, ov: 0.9 });
      // garaż dobudowany z prawej
      const gx = W / 2 + 2.4, g = b.step('konstr', 0.85); g.s.box(gx, 0.15, 0.4, 4.6, 2.9, 7.4, RAW, { p: 1 });
      const gr = b.step('dach', 0.6); gr.s.box(gx, 3.05, 0.4, 5, 0.35, 7.8, '#4b4f53');
      const gf = b.step('wyk', 0.6); gf.s.box(gx + 0.06, 0.15, 0.4, 4.66, 2.9, 7.55, ac, { p: 2 }); gf.s.box(gx, 0.15, 4.22, 3.4, 2.4, 0.1, '#e7e5df', { p: 2 });
      const bl = b.step('wyk', 0.7); bl.s.box(-2.9, 3.1, 5.9, 4.4, 0.2, 1.9, CON); bl.g.box(-2.9, 3.3, 6.8, 4.4, 0.95, 0.05, '#6f929e'); bl.s.box(-2.9, 4.22, 6.8, 4.4, 0.07, 0.1, '#3d4145'); [-4.9, -0.9].forEach((x) => bl.s.box(x, 0, 6.7, 0.2, 3.1, 0.2, '#3d4145'));
      const ch = b.step('dach', 0.95); ch.s.box(-1.5, y + 0.6, -2, 0.9, 3, 0.9, '#5b5f63');
      const so = b.step('inst', 0.8); for (let i = 0; i < 4; i++) so.g.box(gx - 1.6 + i * 1.07, 3.6, 0.4, 0.95, 0.06, 3.4, '#16263a', { rx: 0.2 });
      const s = b.step('wyk', 0.84); s.s.box(gx, 0, 9, 4, 0.07, 9.8, '#a9a59c', { p: 2 }); s.s.box(1.2, 0, 9.4, 1.6, 0.07, 9, '#c2bcae', { p: 2 }); car(s.s, s.g, gx, 9.4, Math.PI / 2, '#2b3138');
      const po = b.step('wyk', 0.88); po.s.box(-3, 0, -9.5, 8.6, 0.12, 4.8, '#d9d3c5'); po.g.box(-3, 0.06, -9.5, 7.2, 0.1, 3.4, '#3fb2c9', { p: 0.25 });
      yard(b, 0.9, 1); return { W: W + 4.8, D, H: 9, cx: 2.4 };
    },
    pawilon(b) {
      const W = 18, D = 12, ac = ['#c8371e', '#1f7a4c', '#1c5fa8'][Math.floor(b.R() * 3)], nm = [_('SPIŻARNIA'), _('SKLEP U ZOSI'), _('DELIKATESY'), _('MARKET')][Math.floor(b.R() * 4)];
      b.fund(W, D, 1.1);
      const y = b.body({ W, D, n: 1, fh: 4.4, wall: (f, s) => (s === 0 ? '#eceae4' : '#e2dfd6'), fr: '#3d4145', ops: (s) => (s === 0 ? [{ u: -5.6, w: 5, y: 0.3, h: 2.8 }, { u: 0, w: 3.2, y: 0.02, h: 3 }, { u: 5.6, w: 5, y: 0.3, h: 2.8 }] : s === 1 ? [{ u: -3, w: 3, y: 0.3, h: 2.6 }] : s === 2 ? [{ u: -5, w: 2.6, y: 0, h: 2.8, door: '#8d9194', gate: 1 }, { u: 2, w: 1, y: 0, h: 2.2, door: '#5b5f63' }] : []) });
      b.flat({ W, D, y, h: 0.8, col: '#d7d4cb' });
      const s = b.step('wyk', 0.7); s.s.box(0, 3.35, 6.5, W + 0.6, 1.25, 0.6, ac); s.s.box(0, 3.2, 7, 5, 0.18, 2.2, '#3d4145');
      b.sign('wyk', 0.75, nm, 0, 3.98, 6.83, 8, 1, ac, '#ffffff');
      const p = b.step('wyk', 0.85); p.s.box(0, 0, 10.1, 26, 0.05, 6.6, '#5a5c5e'); for (let i = 0; i < 9; i++) p.s.box(-12 + i * 3, 0.05, 10.6, 0.12, 0.02, 4.6, '#f2f0ea');
      car(p.s, p.g, -10.5, 10.6, Math.PI / 2, '#d9d7d0'); car(p.s, p.g, -1.5, 10.6, Math.PI / 2, '#2c5f9e'); car(p.s, p.g, 7.5, 10.6, -Math.PI / 2, '#3a3d40');
      b.tree(p.s, -12, -10, 1); b.tree(p.s, 12, -9, 1.2); b.hedge(p.s, 0, -9, 16, 0.9);
      return { W, D, H: 5.4 };
    },
    hala(b) {
      const W = 23, D = 16, H = 7, c = ['#8fa3ad', '#c9ccca', '#6f8796'][Math.floor(b.R() * 3)], ac = ['#1c5fa8', '#d8541f', '#1f7a4c'][Math.floor(b.R() * 3)];
      b.fund(W, D, 1.2);
      const n = 6;
      for (let i = 0; i <= n; i++) {
        const s = b.step('konstr', i / n * 0.55), x = -W / 2 + 0.3 + (W - 0.6) * i / n;
        [-1, 1].forEach((z) => { s.s.box(x, 0.15, z * (D / 2 - 0.3), 0.4, H, 0.4, '#b8452f'); b.beam(s.s, [x, H + 0.1, z * (D / 2)], [x, H + 1.7, 0], 0.4, '#b8452f'); });
      }
      const pu = b.step('konstr', 0.62); for (let i = 0; i < 7; i++) { const z = -D / 2 + D * i / 6; pu.s.box(0, H + 0.4 + 1.6 * (1 - Math.abs(z) / (D / 2)), z, W, 0.16, 0.12, STEEL); }
      const O = (s) => (s === 0 ? [{ u: -8, w: 3.4, y: 0, h: 4, door: '#e9e7e0', gate: 1 }, { u: -2.7, w: 3.4, y: 0, h: 4, door: '#e9e7e0', gate: 1 }, { u: 2.6, w: 3.4, y: 0, h: 4, door: '#e9e7e0', gate: 1 }, { u: 8.2, w: 4, y: 0.9, h: 1.6 }] : s === 1 ? [{ u: 0, w: 9, y: 4.4, h: 1.2 }] : s === 2 ? [{ u: 0, w: 14, y: 4.4, h: 1.2 }] : [{ u: 0, w: 9, y: 4.4, h: 1.2 }]);
      [0, 1, 2, 3].forEach((s) => { const st = b.step('konstr', 0.68 + s * 0.08); b.wall(st.s, W, D, s, 0.15, H, O(s), c, 0, 0.18, 3); const w = b.step('inst', 0.2 + s * 0.15); O(s).forEach((o) => b.pane(w, W, D, s, 0.15, o, '#3d4145')); });
      const a = Math.atan2(1.7, D / 2), L = (D / 2 + 0.4) / Math.cos(a);
      for (let i = 0; i < 6; i++) [-1, 1].forEach((z) => { const s = b.step('dach', 0.1 + i * 0.13 + (z > 0 ? 0.06 : 0)); s.s.box(-W / 2 + (i + 0.5) * W / 6, H + 0.95, z * (D / 2 + 0.4) / 2, W / 6 - 0.02, 0.2, L, shade('#7d868b', 0.95 + b.R() * 0.1), { rx: z * a }); if (i % 2) s.g.box(-W / 2 + (i + 0.5) * W / 6, H + 1.07, z * (D / 2) / 2, 1.2, 0.12, L * 0.6, '#9cc3cf', { rx: z * a }); });
      [-1, 1].forEach((x) => { const s = b.step('dach', 0.05); const X = x * (W / 2), A = [X, H + 0.15, -D / 2], B2 = [X, H + 0.15, D / 2], C = [X, H + 1.85, 0]; s.s.tri(A, B2, C, c); s.s.tri(B2, A, C, c); });
      const t = b.step('wyk', 0.3); t.s.box(0, H - 0.55, D / 2 + 0.12, W + 0.3, 0.7, 0.1, ac); t.s.box(W / 2 + 0.12, H - 0.55, 0, 0.1, 0.7, D + 0.2, ac); t.s.box(-W / 2 - 0.12, H - 0.55, 0, 0.1, 0.7, D + 0.2, ac);
      [-8, -2.7, 2.6].forEach((x) => { t.s.box(x, 0, D / 2 + 0.5, 3.8, 1.1, 0.8, '#3a3d40'); t.s.box(x, 4.2, D / 2 + 0.9, 4, 0.16, 1.6, '#3d4145'); });
      b.sign('wyk', 0.5, _('LOGISTYKA'), 8.2, 4.9, D / 2 + 0.2, 5, 1.2, c, '#1b1d1f');
      const p = b.step('wyk', 0.8); p.s.box(0, 0, 11, 27, 0.05, 5.6, '#5a5c5e'); truckG(p.s, p.g, -8, 11.4, Math.PI / 2, ac, 0.8);
      return { W, D, H: 9 };
    },
    kamienica(b) {
      const W = 18, D = 11, w = ['#e0b26a', '#d98e73', '#b8c7a3', '#e7d3b1', '#a9bccb', '#d7a0a0'][Math.floor(b.R() * 6)], t = ['#8a3b2b', '#5b3a33', '#4c4f55'][Math.floor(b.R() * 3)], tr = '#f5efe1';
      b.fund(W, D, 2);
      const g = b.body({ W, D, n: 1, fh: 4, k1: 0.24, wall: '#8e877c', fr: '#4a3527', ops: (s) => (s === 0 ? [{ u: -6.5, w: 3.4, y: 0.4, h: 2.6 }, { u: -2.4, w: 3, y: 0.4, h: 2.6 }, { u: 0.95, w: 1.7, y: 0, h: 3, door: '#5a3622' }, { u: 4.1, w: 2.8, y: 0.4, h: 2.6 }, { u: 7.3, w: 2, y: 0.4, h: 2.6 }] : s === 2 ? even(W, 6, 1.2, 1, 1.7) : []) });
      const y = b.body({ W, D, n: 3, fh: 3.3, y: g, k0: 0.25, wall: w, trim: tr, band: tr, bandAll: 0, ops: (s) => (s === 0 || s === 2 ? even(W, 7, 1.2, 0.75, 1.9, 0.6) : even(D, 2, 1.1, 0.75, 1.9, 1.2)) });
      b.hip({ W, D, y: y + 0.2, H: 2.5, tile: t, ov: 0.4, cut: 1.3, k1: 0.55 }); const y2 = y + 2.7;
      b.hip({ W: W - 1.8, D: D - 1.8, y: y2, H: 1.7, tile: shade(t, 0.85), ov: 0.1, k0: 0.5 });
      const l = b.step('dach', 0.9); [-6, -2, 2, 6].forEach((x) => { l.s.box(x, y + 0.7, D / 2 - 0.35, 1.5, 1.7, 1.3, tr); l.g.box(x, y + 0.95, D / 2 + 0.31, 1, 1.2, 0.06, GLS[1], { p: b.R() < 0.5 ? 0.8 : 0 }); l.s.box(x, y + 2.4, D / 2 - 0.3, 1.8, 0.18, 1.6, t); });
      [-5, 5].forEach((x) => l.s.box(x, y2, -1.5, 1.4, 2.6, 0.8, '#a8573b', { p: 1 }));
      const s = b.step('wyk', 0.8); s.s.box(0, 3.85, D / 2 + 0.22, W + 0.5, 0.35, 0.5, tr); [-6.4, 6.4].forEach((x) => [1, 2].forEach((f) => { s.s.box(x, g + f * 3.3 - 0.05, D / 2 + 0.6, 2.6, 0.18, 1, tr); for (let i = 0; i < 8; i++) s.s.box(x - 1.2 + i * 0.34, g + f * 3.3 + 0.13, D / 2 + 1.05, 0.05, 0.85, 0.05, '#2c2f31'); s.s.box(x, g + f * 3.3 + 0.95, D / 2 + 1.05, 2.5, 0.06, 0.07, '#2c2f31'); }));
      [['#a8322a', -6.5, 3.6], ['#2f6b4c', -2.4, 3.2], ['#b5862c', 4.1, 3]].forEach((q) => s.s.box(q[1], 3.05, D / 2 + 0.75, q[2], 0.1, 1.3, q[0], { rx: 0.35 }));
      b.sign('wyk', 0.85, _('PIEKARNIA'), -6.5, 3.55, D / 2 + 0.3, 3, 0.5, '#a8322a', '#fff'); b.sign('wyk', 0.87, _('KSIĘGARNIA'), -2.4, 3.55, D / 2 + 0.3, 2.8, 0.5, '#2f6b4c', '#fff');
      const p = b.step('wyk', 0.9); p.s.box(0, 0, 9.7, 26, 0.06, 8, '#b7b0a2', { p: 2 }); [-9, 9].forEach((x) => { p.s.box(x, 0, 11, 1.6, 0.5, 1.6, CON2); b.tree(p.s, x, 11, 1.2); }); b.tree(p.s, -8, -10, 1.3); b.tree(p.s, 5, -10.5, 1.1);
      return { W, D, H: 19 };
    },
    szkola(b) {
      const W = 24, D = 11, ac = ['#e8a31c', '#2f86c9', '#d8541f'][Math.floor(b.R() * 3)];
      b.fund(W, D, 1.6);
      const y = b.body({ W, D, n: 3, fh: 3.5, wall: (f, s) => (s === 1 || s === 3 ? ac : '#f2efe7'), ops: (s) => (s === 0 || s === 2 ? even(W, 8, 2.2, 0.8, 2, 0.4) : even(D, 2, 1.6, 0.8, 2, 1)) });
      b.flat({ W, D, y, h: 0.8, units: 3 });
      const s = b.step('wyk', 0.72); for (let f = 0; f < 3; f++) for (let i = 0; i < 8; i++) if ((i + f) % 2) s.s.box(-W / 2 + 0.4 + (W - 0.8) * i / 8, 0.15 + f * 3.5 + 0.8, D / 2 + 0.15, 0.6, 2, 0.1, ['#e8a31c', '#2f86c9', '#d8541f', '#5a9a48'][(i + f * 3) % 4]);
      s.s.box(0, 3, D / 2 + 2, 7, 0.3, 4, ac); [-3, 3].forEach((x) => s.s.cyl(x, 0, D / 2 + 3.6, 0.18, 0.18, 3, 8, '#e9e7e0')); s.s.box(0, 0, D / 2 + 1.8, 8, 0.2, 3.6, CON);
      b.sign('wyk', 0.8, _('SZKOŁA PODSTAWOWA'), 0, 3.75, D / 2 + 3.9, 7, 0.9, ac, '#ffffff');
      const p = b.step('wyk', 0.86); p.s.box(8.6, 0, 11.4, 8.4, 0.06, 4.6, '#b5502e'); p.s.box(8.6, 0.06, 11.4, 7.6, 0.01, 0.1, '#fff'); [4.8, 12.4].forEach((x) => { p.s.box(x, 0, 11.4, 0.12, 2.8, 0.12, '#ddd'); p.s.box(x, 2.3, 11.4, 0.1, 0.9, 1.4, '#fff'); });
      p.s.box(-9, 0, 11.4, 7, 0.06, 4.6, '#d9b16a'); p.s.box(-10.6, 0, 11.4, 0.15, 2, 0.15, '#c8371e'); p.s.box(-8, 0, 11.4, 0.15, 2, 0.15, '#c8371e'); p.s.box(-9.3, 1.95, 11.4, 2.8, 0.12, 0.12, '#c8371e'); p.s.box(-9.3, 0.5, 11.4, 0.6, 0.06, 0.3, '#2f86c9'); p.s.box(-6.6, 0.4, 11.4, 0.5, 0.1, 3, '#e8a31c', { rx: 0.3 });
      [-11, -4, 4, 11].forEach((x) => b.tree(p.s, x, -10.5, 1 + b.R() * 0.4)); p.s.cyl(3.9, 0, 9.5, 0.07, 0.05, 7, 6, '#ddd'); p.s.box(4.8, 6.1, 9.5, 1.7, 0.45, 0.04, '#ffffff'); p.s.box(4.8, 5.65, 9.5, 1.7, 0.45, 0.04, '#d4213d');
      return { W, D, H: 12 };
    },
    blok(b) {
      const W = 22, D = 11, n = 7, pal = [['#f0ece0', '#e59a5b', '#8fb7a5'], ['#f2efe6', '#6f9fc4', '#e9c46a'], ['#efe9da', '#c96f5a', '#a9b8a0']][Math.floor(b.R() * 3)];
      b.fund(W, D, 2);
      const y = b.body({ W, D, n, fh: 2.95, raw: '#b9b6ae', fine: false, wall: (f, s) => (s % 2 ? (f < 2 ? pal[2] : pal[1]) : f === 0 ? pal[2] : pal[0]), ops: (s, f) => (s === 0 ? (f ? [-9.2, -5.6, -1.9, 1.9, 5.6, 9.2].map((u, i) => ({ u, w: i % 5 ? 2.2 : 1.6, y: i % 5 ? 0.1 : 0.85, h: i % 5 ? 2.2 : 1.45 })) : [-9.2, -5.6, 5.6, 9.2].map((u) => ({ u, w: 1.6, y: 0.85, h: 1.45 })).concat([{ u: 0, w: 2.4, y: 0, h: 2.4 }]).sort((p, q) => p.u - q.u)) : s === 2 ? even(W, 8, 1.5, 0.85, 1.45, 0.3) : [{ u: 0, w: 1.1, y: 0.85, h: 1.45 }]) });
      b.flat({ W, D, y, h: 0.9, units: 3 });
      for (let f = 1; f < n; f++) { const s = b.step('wyk', 0.35 + 0.4 * (n - f) / n); [-5.6, -1.9, 1.9, 5.6].forEach((x, i) => { const yy = 0.15 + f * 2.95; s.s.box(x, yy - 0.15, D / 2 + 0.85, 3, 0.18, 1.5, CON); if (i % 3) s.g.box(x, yy + 0.05, D / 2 + 1.55, 3, 1, 0.06, '#7fa3ad'); else s.s.box(x, yy + 0.03, D / 2 + 1.55, 3, 1, 0.08, pal[1]); s.s.box(x - 1.48, yy, D / 2 + 0.85, 0.06, 1.05, 1.4, '#e6e3da'); s.s.box(x + 1.48, yy, D / 2 + 0.85, 0.06, 1.05, 1.4, '#e6e3da'); }); }
      const s = b.step('wyk', 0.82); s.s.box(0, 2.6, D / 2 + 1, 4, 0.2, 2.2, '#3d4145'); s.s.box(0, 0, 10.6, 2.6, 0.06, 7, '#b7b0a2', { p: 2 });
      const p = b.step('wyk', 0.88); p.s.box(8, 0, 11.2, 10, 0.05, 4.8, '#5a5c5e'); ['#b5342b', '#d9d7d0', '#2c5f9e'].forEach((c, i) => car(p.s, p.g, 4.8 + i * 3, 11.2, Math.PI / 2, c)); b.hedge(p.s, -7.5, 8.6, 9, 0.8); [-11, -7, -3].forEach((x) => b.tree(p.s, x, 11.4, 1.1)); [-9, 0, 9].forEach((x) => b.tree(p.s, x, -10.5, 1.4)); p.s.box(-5, 0.4, 10, 1.8, 0.1, 0.5, WOOD); p.s.box(-5, 0, 10, 1.5, 0.4, 0.3, '#3d4145');
      return { W, D, H: 23 };
    },
    szpital(b) {
      const W = 24, D = 13, n = 6;
      b.fund(W, D, 2.4);
      const y = b.body({ W, D, n, fh: 3.4, raw: '#b9b6ae', fine: false, wall: (f, s) => (f === 0 ? '#5c7f8c' : s % 2 ? '#dfe8e8' : f % 2 ? '#f6f6f2' : '#e6eeee'), ops: (s, f) => (s % 2 ? even(D, 3, 2, 0.9, 1.7, 0.6) : f === 0 && s === 0 ? [{ u: -8, w: 5, y: 0.5, h: 2.3 }, { u: 0, w: 5, y: 0.02, h: 2.8 }, { u: 8, w: 5, y: 0.5, h: 2.3 }] : even(W, 8, 2.3, 0.9, 1.7, 0.2)) });
      b.flat({ W, D, y, h: 0.9, units: 2 });
      const h = b.step('wyk', 0.7); h.s.cyl(5, y + 1.6, 0, 5.4, 5.4, 0.3, 20, '#6b7073'); h.s.cyl(5, y + 0.2, 0, 2, 2.4, 1.4, 10, CON2); h.s.cyl(5, y + 1.9, 0, 4.6, 4.6, 0.02, 24, '#e8c51c'); h.s.cyl(5, y + 1.92, 0, 4.2, 4.2, 0.02, 24, '#6b7073'); [[-1.2, 0.5, 4], [1.2, 0.5, 4]].forEach((q) => h.s.box(5 + q[0], y + 1.95, 0, q[1], 0.02, q[2], '#fff')); h.s.box(5, y + 1.95, 0, 2.4, 0.02, 0.5, '#fff');
      const s = b.step('wyk', 0.75); s.s.box(0, 3.2, D / 2 + 2.4, 9, 0.35, 4.6, '#2c6f86'); [-4, 4].forEach((x) => s.s.box(x, 0, D / 2 + 4.2, 0.4, 3.2, 0.4, '#e9e7e0')); s.s.box(0, 0, D / 2 + 2.4, 10, 0.1, 5, '#8d9194');
      b.sign('wyk', 0.8, _('SZPITAL'), 0, y - 1.5, D / 2 + 0.4, 9, 2, '#2c6f86', '#ffffff'); b.sign('wyk', 0.82, _('IZBA PRZYJĘĆ'), 0, 3.95, D / 2 + 4.7, 7, 0.9, '#c8371e', '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 11.6, 27, 0.05, 3.8, '#5a5c5e'); van(p.s, p.g, 8, 11.6, 0); b.tree(p.s, -11.5, -10.5, 1.2); b.tree(p.s, 11.5, -10.5, 1.2); b.hedge(p.s, 0, -11, 18, 0.9);
      return { W, D, H: 23 };
    },
    przedszkole(b) {
      const W = 17, D = 10, C = ['#f2c14e', '#7cc6c4', '#f08a6c', '#9fd17a'];
      b.fund(W, D, 1.1);
      const y = b.body({ W, D, n: 1, fh: 3.4, wall: (f, s) => (s === 0 ? '#fbf7ec' : '#f3eddc'), fr: '#2f86c9', ops: (s) => (s === 0 ? [{ u: -6, w: 2.6, y: 0.5, h: 2.2 }, { u: -2.6, w: 2.6, y: 0.5, h: 2.2 }, { u: 1, w: 1.4, y: 0, h: 2.5, door: '#2f86c9' }, { u: 4.8, w: 3.6, y: 0.5, h: 2.2 }] : s === 2 ? even(W, 4, 2.4, 0.6, 2) : even(D, 2, 1.8, 0.6, 2, 1)) });
      b.hip({ W, D, y, H: 2.2, tile: '#d8541f', ov: 0.7 });
      const s = b.step('wyk', 0.7); for (let i = 0; i < 6; i++) s.s.box(-W / 2 + 0.6 + i * 3.16, 0.15, D / 2 + 0.17, 0.45, 3.2, 0.06, C[i % 4]);
      s.s.box(1, 2.75, D / 2 + 0.9, 2.4, 0.16, 1.6, C[1]); [0.1, 1.9].forEach((x) => s.s.box(x, 0, D / 2 + 1.5, 0.12, 2.75, 0.12, '#e9e7e0'));
      b.sign('wyk', 0.75, _('PRZEDSZKOLE SŁONECZKO'), -3.6, 2.95, D / 2 + 0.22, 6.4, 0.7, '#2f86c9', '#ffffff');
      const p = b.step('wyk', 0.86); p.s.box(0, 0, 9.6, 25, 0.05, 6.4, '#7fb069');
      p.s.box(-8.5, 0, 10, 3, 0.35, 3, '#c9a46a'); p.s.box(-8.5, 0.3, 10, 2.6, 0.06, 2.6, '#ead49e');
      p.s.box(-3.6, 0, 10, 1.2, 2, 1.2, C[0]); p.s.box(-2.1, 0.95, 10, 3.2, 0.12, 0.9, C[1], { rz: -0.55 }); p.s.box(-4.4, 0, 10, 0.1, 2, 0.6, C[2], { rz: 0.3 });
      [3.4, 6.8].forEach((x) => { p.s.box(x, 0, 9.4, 0.12, 2.4, 0.12, '#c8371e'); p.s.box(x, 0, 10.6, 0.12, 2.4, 0.12, '#c8371e'); }); p.s.box(5.1, 2.3, 10, 3.6, 0.12, 0.12, '#c8371e');
      [4.4, 5.8].forEach((x) => { p.s.box(x, 0.5, 10, 0.5, 0.06, 0.3, '#3d4145'); p.s.box(x, 0.55, 10, 0.03, 1.75, 0.03, '#5b5f63'); });
      for (let i = 0; i < 22; i++) p.s.box(-11.5 + i * 1.1, 0, 12.9, 0.14, 0.9, 0.08, C[i % 4]);
      b.tree(p.s, 10.5, 10, 1.1); b.tree(p.s, -11, -9, 1.2); b.tree(p.s, 10, -9.5, 1); b.hedge(p.s, 0, -11, 20, 0.8);
      return { W, D, H: 7 };
    },
    stacja(b) {
      const W = 12, D = 7, ac = ['#1f7a4c', '#c8371e', '#1c5fa8'][Math.floor(b.R() * 3)], nm = [_('PALIWO 24'), _('TANKUJ'), _('STACJA NA RONDZIE')][Math.floor(b.R() * 3)];
      b.fund(W, D, 1);
      const y = b.body({ W, D, n: 1, fh: 3.6, wall: (f, s) => (s === 0 ? '#f2f2ee' : '#e4e2dc'), fr: '#3d4145', ops: (s) => (s === 0 ? [{ u: -3, w: 4.6, y: 0.3, h: 2.8 }, { u: 1.6, w: 1.8, y: 0.02, h: 2.8 }, { u: 4.4, w: 2.2, y: 0.3, h: 2.8 }] : s === 2 ? [{ u: 3, w: 1, y: 0, h: 2.2, door: '#5b5f63' }] : []) });
      b.flat({ W, D, y, h: 0.6, units: 1 });
      const c1 = b.step('konstr', 0.6); [[-5, 5.6], [5, 5.6], [-5, 10.6], [5, 10.6]].forEach(([x, z]) => c1.s.box(x, 0.15, z, 0.5, 5, 0.5, '#d9d7d0'));
      const c2 = b.step('dach', 0.3); c2.s.box(0, 5.15, 8.1, 14, 0.5, 7.4, '#f2f2ee');
      const c3 = b.step('wyk', 0.5); c3.s.box(0, 5.25, 8.1, 14.1, 0.32, 7.5, ac); c3.s.box(0, 5.12, 8.1, 13, 0.04, 6.4, '#fdf6d8');
      const pu = b.step('inst', 0.5); [-2.5, 2.5].forEach((x) => { pu.s.box(x, 0, 8.1, 1.2, 0.2, 4.4, CON); [7, 9.2].forEach((z) => { pu.s.box(x, 0.2, z, 0.7, 1.7, 0.5, '#e9e7e0'); pu.s.box(x, 1.4, z + 0.26, 0.5, 0.3, 0.02, ac); pu.g.box(x, 1.05, z + 0.26, 0.4, 0.25, 0.02, '#22313a'); }); });
      const sg = b.step('wyk', 0.8); sg.s.box(10.8, 0, 11.6, 0.4, 5.2, 0.4, '#3d4145'); sg.s.box(10.8, 5.2, 11.6, 2.8, 2.4, 0.3, ac);
      b.sign('wyk', 0.85, nm + '\n' + _('ON 6,49') + '\n' + _('PB 6,29'), 10.8, 6.4, 11.78, 2.5, 2.1, ac, '#ffffff');
      b.sign('wyk', 0.82, nm, 0, 5.41, 11.87, 6, 0.4, ac, '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 8.4, 27, 0.05, 9.6, '#5a5c5e'); car(p.s, p.g, -4.2, 8.1, 0, '#b5342b'); car(p.s, p.g, 4.2, 7, Math.PI, '#d9d7d0');
      b.tree(p.s, -11, -9, 1.1); b.tree(p.s, 11, -9, 1.2); b.hedge(p.s, 0, -10.5, 18, 0.8);
      return { W, D, H: 6 };
    },
    remiza(b) {
      const W = 20, D = 12, br = '#b5503c';
      b.fund(W, D, 1.4);
      const g = b.body({ W, D, n: 1, fh: 4.6, k1: 0.45, wall: '#e9e3d6', fr: '#3d4145', ops: (s) => (s === 0 ? [-6, 0, 6].map((u) => ({ u, w: 4, y: 0, h: 3.9, door: '#c8371e', gate: 1 })) : s === 2 ? even(W, 5, 1.6, 1, 1.6) : even(D, 2, 1.4, 1, 1.6, 1)) });
      const y = b.body({ W, D, n: 1, fh: 3.2, y: g, k0: 0.5, wall: br, fr: '#f2efe7', ops: (s) => (s % 2 ? even(D, 2, 1.4, 0.8, 1.6, 1) : even(W, 6, 1.6, 0.8, 1.6, 0.5)) });
      b.flat({ W, D, y, h: 0.6, units: 1 });
      const t = b.step('konstr', 0.92); t.s.box(W / 2 - 1.6, y, -D / 2 + 1.6, 3.2, 6, 3.2, br, { p: 1 });
      const tt = b.step('dach', 0.85); tt.s.box(W / 2 - 1.6, y + 6, -D / 2 + 1.6, 3.8, 0.3, 3.8, '#3d4145'); tt.s.box(W / 2 - 1.6, y + 6.3, -D / 2 + 1.6, 0.12, 2.2, 0.12, '#8d9194'); tt.g.box(W / 2 - 1.6, y + 2, -D / 2 + 3.22, 0.5, 3, 0.05, GLS[0]);
      b.sign('wyk', 0.8, _('STRAŻ POŻARNA'), 0, 4.25, D / 2 + 0.2, 9, 0.6, '#c8371e', '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 9.4, W + 4, 0.06, 6.6, '#9a978f'); truckG(p.s, p.g, 0, 9.8, Math.PI / 2, '#c8371e', 0.85);
      p.s.box(-9, 0, 9.4, 0.14, 7, 0.14, '#d9d7d0'); p.s.box(-8.5, 6.2, 9.4, 1, 0.6, 0.04, '#c8371e'); b.tree(p.s, 11.5, -9, 1.2); b.tree(p.s, -11.5, -9, 1); b.hedge(p.s, 0, -10.6, 18, 0.8);
      return { W, D, H: y + 7 };
    },
    hotel(b) {
      const W = 22, D = 12, ac = ['#8a3b2b', '#2f4a6b', '#3c5a4a'][Math.floor(b.R() * 3)], nm = [_('HOTEL POD LIPAMI'), _('HOTEL CENTRUM'), _('HOTEL RELAKS')][Math.floor(b.R() * 3)];
      b.fund(W, D, 2);
      const g = b.body({ W, D, n: 1, fh: 4.2, k1: 0.2, wall: '#3d4145', fr: '#2b2e30', ops: (s) => (s === 0 ? [{ u: -6.5, w: 6, y: 0.3, h: 3.2 }, { u: 0, w: 4, y: 0.02, h: 3.4 }, { u: 6.5, w: 6, y: 0.3, h: 3.2 }] : s === 2 ? even(W, 4, 2, 1, 2) : even(D, 2, 2, 0.5, 2.6, 1)) });
      const y = b.body({ W, D, n: 5, fh: 3.1, y: g, k0: 0.22, raw: '#b9b6ae', wall: (f, s) => (s % 2 ? '#d9d4c8' : '#efe9dc'), trim: '#ffffff', band: ac, ops: (s) => (s % 2 ? even(D, 2, 1.3, 0.7, 1.8, 1.4) : even(W, 7, 1.5, 0.5, 2.1, 0.6)) });
      b.flat({ W, D, y, h: 0.8, units: 3 });
      for (let f = 0; f < 5; f++) { const s = b.step('wyk', 0.3 + 0.4 * (4 - f) / 5), yy = g + f * 3.1; even(W, 7, 1.5, 0, 0, 0.6).forEach((o, i) => { if (i % 2) return; s.s.box(o.u, yy - 0.12, D / 2 + 0.75, 2.2, 0.15, 1.2, '#e9e7e0'); s.g.box(o.u, yy + 0.03, D / 2 + 1.33, 2.2, 0.9, 0.05, '#7fa3ad'); }); }
      const e = b.step('wyk', 0.82); e.s.box(0, 3.5, D / 2 + 1.8, 6.4, 0.3, 3.4, ac); [-2.8, 2.8].forEach((x) => e.s.box(x, 0, D / 2 + 3.3, 0.2, 3.5, 0.2, '#c9b26a')); e.s.box(0, 0, D / 2 + 1.8, 6.4, 0.1, 3.4, '#8a3b2b');
      b.sign('wyk', 0.9, nm, 0, y + 1.5, D / 2 - 0.1, 10, 1.3, ac, '#ffffff'); const sp = b.step('wyk', 0.88); [-4.5, 4.5].forEach((x) => sp.s.box(x, y + 0.8, D / 2 - 0.2, 0.15, 1.4, 0.15, '#3d4145'));
      const p = b.step('wyk', 0.9); p.s.box(0, 0, -11.2, 22, 0.12, 4.6, '#d9d3c5'); p.g.box(0, 0.06, -11.2, 12, 0.1, 3.2, '#3fb2c9', { p: 0.25 }); [-9, -7.5, 7.5, 9].forEach((x) => p.s.box(x, 0.12, -11.2, 0.8, 0.3, 1.8, '#f2f2ee'));
      p.s.box(0, 0, 11.2, 26, 0.06, 4.2, '#b7b0a2', { p: 2 }); car(p.s, p.g, 8.5, 11.2, 0, '#1d1f21'); b.tree(p.s, -11.5, 11, 1.2); b.tree(p.s, 11.8, -11, 1);
      return { W, D, H: y + 3 };
    },
    market(b) {
      const W = 25, D = 15, ac = ['#e8541f', '#1f7a4c', '#c8371e'][Math.floor(b.R() * 3)], nm = [_('ŚWIEŻY KOSZYK'), _('MARKET POD LASEM'), _('DOBRE ZAKUPY')][Math.floor(b.R() * 3)];
      b.fund(W, D, 1.2);
      const y = b.body({ W, D, n: 1, fh: 6, wall: (f, s) => (s === 0 ? '#e9e7e0' : '#c9ccca'), fr: '#3d4145', pat: 3, ops: (s) => (s === 0 ? [{ u: -6, w: 10, y: 0.3, h: 4.2 }, { u: 2.5, w: 4, y: 0.02, h: 4.4 }, { u: 8.5, w: 5, y: 0.3, h: 4.2 }] : s === 2 ? [{ u: -7, w: 3.6, y: 0, h: 4, door: '#8d9194', gate: 1 }, { u: -2.5, w: 3.6, y: 0, h: 4, door: '#8d9194', gate: 1 }] : []) });
      b.flat({ W, D, y, h: 0.9, units: 4 });
      const s = b.step('wyk', 0.75); s.s.box(0, y - 1.5, D / 2 + 0.16, W + 0.4, 1.5, 0.25, ac); s.s.box(2.5, 4.5, D / 2 + 1.5, 6, 0.25, 3, '#3d4145'); s.g.box(2.5, 4.75, D / 2 + 1.5, 5.6, 0.05, 2.6, '#9cc3cf');
      b.sign('wyk', 0.8, nm, -4, y - 0.75, D / 2 + 0.32, 11, 1.1, ac, '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 10.6, 27, 0.05, 5.6, '#5a5c5e'); for (let i = 0; i < 9; i++) p.s.box(-12 + i * 3, 0.05, 10.8, 0.12, 0.02, 4.4, '#f2f0ea');
      ['#b5342b', '#2c5f9e', '#d9d7d0', '#3a3d40'].forEach((c, i) => car(p.s, p.g, -10.5 + i * 6, 10.8, i % 2 ? Math.PI / 2 : -Math.PI / 2, c));
      p.s.box(9.5, 0, 9.4, 3, 2.2, 1.4, '#c9cccd', { p: 3 }); for (let i = 0; i < 5; i++) p.s.box(8.6 + i * 0.45, 0.2, 9.4, 0.35, 0.6, 1, '#8d9194');
      b.tree(p.s, -12, -10, 1); b.tree(p.s, 12, -10, 1.2); b.hedge(p.s, 0, -10, 20, 0.9);
      return { W, D, H: 8 };
    },
    parking(b) {
      const W = 22, D = 20, n = 5, fh = 3, ac = ['#2c6fb0', '#e8a31c', '#1f7a4c'][Math.floor(b.R() * 3)];
      b.fund(W, D, 1.5);
      const carAt = (st, x, yy, z, ry, c) => { const a = new G(), q = new G(); car(a, q, x, z, ry, c); for (let i = 1; i < a.p.length; i += 3) a.p[i] += yy; for (let i = 1; i < q.p.length; i += 3) q.p[i] += yy; st.s.add(a); st.g.add(q); };
      const CC = ['#b5342b', '#d9d7d0', '#2c5f9e', '#3a3d40', '#e0b13a', '#4d7a5a'];
      for (let f = 0; f < n; f++) {
        const yy = b.Y0 + f * fh, a = f / n;
        const s = b.step('konstr', a * 0.9); for (let i = 0; i <= 4; i++) for (let j = 0; j <= 3; j++) s.s.box(-W / 2 + 1 + (W - 2) * i / 4, yy, -D / 2 + 1 + (D - 2) * j / 3, 0.6, fh - 0.3, 0.6, CON2);
        b.step('konstr', (f + 0.7) / n * 0.9).s.box(0, yy + fh - 0.3, 0, W, 0.3, D, CON);
        const w = b.step('wyk', 0.1 + 0.6 * f / n), top = yy + fh;
        [[0, D / 2 - 0.1, W, 0.2], [0, -D / 2 + 0.1, W, 0.2], [W / 2 - 0.1, 0, 0.2, D], [-W / 2 + 0.1, 0, 0.2, D]].forEach(([x, z, sx, sz]) => { w.s.box(x, top, z, sx, 1, sz, '#e4e2dc'); w.s.box(x, top + 0.8, z, sx + 0.04, 0.16, sz + 0.04, ac); });
        const c = b.step('wyk', 0.15 + 0.6 * f / n), ly = f ? yy : 0.15;
        for (let k = 0; k < 6; k++) { c.s.box(-8.5 + k * 3.3 + 1.6, ly + 0.01, -5.5, 0.1, 0.02, 4.6, '#f2f0ea'); if ((k + f) % 3) carAt(c, -8.5 + k * 3.3, ly, -5.6, Math.PI / 2, CC[(k + f) % 6]); if ((k + f) % 2) carAt(c, -8.5 + k * 3.3, ly, 5.6, -Math.PI / 2, CC[(k + 2 * f) % 6]); }
      }
      const st = b.step('konstr', 0.95); st.s.box(-W / 2 - 1.3, 0.15, -D / 2 + 2.5, 2.6, n * fh + 1.5, 3.4, ac, { p: 3 });
      const r = b.step('dach', 0.6); [-6, 6].forEach((x) => { r.s.box(x, n * fh + 0.15, 0, 0.14, 4, 0.14, '#5b5f63'); r.s.box(x, n * fh + 4.1, 0, 0.6, 0.12, 0.3, '#fdf6d8'); });
      b.sign('wyk', 0.9, 'P  PARKING', 0, n * fh + 1.55, D / 2 + 0.25, 6, 1.1, ac, '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 12.2, 8, 0.06, 3.6, '#5a5c5e'); p.s.box(-3.8, 0, 11.4, 0.6, 1.2, 0.4, '#3d4145'); p.s.box(-1.4, 1, 11.4, 4, 0.12, 0.12, '#d4213d');
      return { W, D, H: n * fh + 3 };
    },
    apartamentowiec(b) { return apt(b, 10, _('APARTAMENTY PARK'), 20, 12); },
    rezydencja(b) { return apt(b, 22, [_('REZYDENCJA OGRODY'), _('WIEŻA SŁONECZNA'), _('APARTAMENTY KORONA')][Math.floor(b.R() * 3)], 20, 14, 2.6); },
    kampus(b) { return tower(b, [[22, 18, 8], [18, 16, 6]], 3.6, ['#3f6f86', '#55706a', '#4a5f7a'][Math.floor(b.R() * 3)], [_('KAMPUS NOVA'), 'TECHPARK', _('BIURA PÓŁNOC')][Math.floor(b.R() * 3)], 2.8); },
    drapacz(b) { return tower(b, [[22, 22, 10], [19, 19, 12], [15, 15, 10], [11, 11, 8]], 3.5, '#24566e', 'SKY TOWER DĘBOWIEC', 3.4, 1); }, // i18n-skip (nazwa własna)
    galeria(b) {
      const W = 26, D = 21, fh = 5, ac = ['#c8371e', '#2c6fb0', '#7d5aa6'][Math.floor(b.R() * 3)], nm = [_f('GALERIA {0}', 'DĘBOWIEC'), _('CENTRUM ZAKUPÓW'), _('GALERIA NOVA')][Math.floor(b.R() * 3)]; // i18n-skip (DĘBOWIEC to nazwa miasta)
      b.fund(W, D, 2.4);
      const y = b.body({ W, D, n: 3, fh, raw: '#b9b6ae', fine: false, fr: '#3d4145', wall: (f, s) => (s === 0 ? (f % 2 ? '#d9d4c8' : '#c9b9a0') : '#cfcac0'), pat: 3, ops: (s, f) => (s === 0 ? (f === 0 ? [{ u: -8, w: 6, y: 0.3, h: 4 }, { u: 0, w: 6, y: 0.02, h: 4.4 }, { u: 8, w: 6, y: 0.3, h: 4 }] : [{ u: -5, w: 12, y: 1, h: 3 }]) : s === 2 ? (f === 0 ? [{ u: -6, w: 4, y: 0, h: 4, door: '#8d9194', gate: 1 }, { u: 6, w: 4, y: 0, h: 4, door: '#8d9194', gate: 1 }] : []) : even(D, 3, 3, 1, 3, 1)) });
      b.flat({ W, D, y, h: 1, units: 5 });
      const at = b.step('konstr', 0.95); for (let i = 0; i < 8; i++) { const q = i / 8 * Math.PI * 2; at.s.box(W / 2 - 4 + Math.cos(q) * 3.6, 0.15, D / 2 - 3 + Math.sin(q) * 3.6, 0.3, y + 1.5, 0.3, '#8d9194'); }
      const ag = b.step('inst', 0.6); ag.g.cyl(W / 2 - 4, 0.15, D / 2 - 3, 3.7, 3.7, y + 1.4, 18, '#5b8a9c'); ag.s.cyl(W / 2 - 4, y + 1.5, D / 2 - 3, 4.1, 0.6, 1.4, 18, '#8d9194');
      const s = b.step('wyk', 0.75); s.s.box(-3, y - 2.6, D / 2 + 0.16, 16, 2.4, 0.25, ac); s.s.box(0, 4.4, D / 2 + 1.6, 7, 0.3, 3, '#3d4145');
      b.sign('wyk', 0.8, nm, -3, y - 1.4, D / 2 + 0.32, 14, 1.9, ac, '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 12.4, 27, 0.06, 3, '#bdb8ac', { p: 2 }); [-11, -5, 5].forEach((x) => { p.s.box(x, 0, 12.4, 1.6, 0.5, 1.6, '#7c7f80'); b.tree(p.s, x, 12.4, 1); });
      return { W, D, H: y + 3 };
    },
    biurowiec(b) { return tower(b, [[18, 15, 11]], 3.6, ['#3f6f86', '#4b7a6f', '#5c6f8c'][Math.floor(b.R() * 3)], ['NORD', 'ATRIUM', _('KWADRAT')][Math.floor(b.R() * 3)], 2.6); },
    wiezowiec(b) { return tower(b, [[20, 20, 8], [17, 17, 9], [13, 13, 8]], 3.5, '#2f6a86', _('WIEŻA PÓŁNOC'), 3, 1); },
  };

  // wieża mieszkalna z balkonami; n pięter
  function apt(b, n, name, W, D, deep) {
      const fh = 3.1, ac = ['#9c7a5b', '#4b5b66', '#b8a27a'][Math.floor(b.R() * 3)];
      b.fund(W, D, deep || 2.4);
      const y = b.body({ W, D, n, fh, raw: '#b9b6ae', fine: false, fr: '#2b2e30', wall: (f, s) => (f === 0 ? '#3d4145' : s % 2 ? ac : '#f6f5f1'), ops: (s, f) => (s % 2 ? even(D, 2, 1.6, 0.3, 2.4, 1.5) : f === 0 && s === 0 ? [{ u: -5, w: 6, y: 0.2, h: 2.6 }, { u: 2, w: 3, y: 0.02, h: 2.8 }, { u: 7, w: 4, y: 0.2, h: 2.6 }] : even(W, 5, 3, 0.15, 2.6, 0.5)) });
      b.flat({ W, D, y, h: 1, units: 2 });
      for (let f = 1; f < n; f++) { const s = b.step('wyk', 0.3 + 0.45 * (n - f) / n), yy = 0.15 + f * fh; even(W, 5, 3, 0, 0, 0.5).forEach((o, i) => { if ((i + f) % 2) return; s.s.box(o.u, yy - 0.15, D / 2 + 0.9, 3.4, 0.2, 1.7, '#e9e7e0'); s.g.box(o.u, yy + 0.05, D / 2 + 1.72, 3.4, 1, 0.05, '#8fb2bd'); }); }
      const ph = b.step('dach', 0.7); ph.s.box(-3, y, -1, 9, 2.8, 7, '#f6f5f1'); ph.g.box(-3, y + 0.2, 2.52, 8.4, 2.3, 0.06, '#2c4656', { p: 0.6 }); ph.s.box(-3, y + 2.8, -1, 10, 0.25, 8, '#3d4145');
      for (let i = 0; i < 4; i++) ph.s.blob(5 + i * 1.2, y + 1.1, 3.5, 0.6, '#5d8c3a', 0.9, b.R);
      b.sign('wyk', 0.85, name, 0, 3.4, D / 2 + 0.2, 7, 0.6, ac, '#ffffff');
      const p = b.step('wyk', 0.88); p.s.box(0, 0, 10.8, 26, 0.06, 5, '#bdb8ac', { p: 2 }); [-10, 10].forEach((x) => { p.s.box(x, 0, 10.8, 1.8, 0.5, 1.8, '#7c7f80'); b.tree(p.s, x, 10.8, 1.2); }); car(p.s, p.g, 5, 11, 0, '#1d1f21'); b.tree(p.s, -9, -10.5, 1.3); b.tree(p.s, 9, -10.5, 1.3);
      return { W, D, H: y + 4 };
    }

  // szklane wieże: lobby + segmenty z uskokami
  function tower(b, segs, fh, tint, name, deep, spire) {
    const [W, D] = segs[0], tot = segs.reduce((a, s) => a + s[2], 0) + 1, R = b.R;
    b.fund(W, D, deep);
    let y = b.Y0, f = 0; const mull = '#c9ced0';
    const fl = (w, d, h, lobby) => {
      const a = f / tot, s = b.step('konstr', a * 0.98), nx = Math.round(w / 4.5);
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nx; j++) if (i % nx === 0 || j % nx === 0) s.s.box(-w / 2 + 0.6 + (w - 1.2) * i / nx, y, -d / 2 + 0.6 + (d - 1.2) * j / nx, 0.55, h - 0.25, 0.55, CON2);
      s.s.box(0, y, 0, w * 0.36, h, d * 0.36, CON);
      b.step('konstr', (f + 0.6) / tot * 0.98).s.box(0, y + h - 0.25, 0, w - 0.3, 0.25, d - 0.3, CON);
      const n = Math.round(w / 1.5), g1 = b.step('inst', 0.05 + 0.85 * a), g2 = b.step('inst', 0.05 + 0.85 * (f + 0.5) / tot), c0 = lobby ? '#4a5d66' : shade(tint, 0.9 + R() * 0.2);
      for (let sd = 0; sd < 4; sd++) {
        const st = sd < 2 ? g1 : g2, L = sd % 2 ? d : w, dist = (sd % 2 ? w : d) / 2, sg = sd < 2 ? 1 : -1;
        const m = Math.round(L / 3);
        for (let i = 0; i < m; i++) { const u = -L / 2 + L * (i + 0.5) / m, p = R() < 0.5 ? 0.35 + R() * 0.5 : 0; if (sd % 2) st.g.box(sg * dist, y + 0.45, u, 0.08, h - 0.45, L / m, c0, { p }); else st.g.box(u, y + 0.45, sg * dist, L / m, h - 0.45, 0.08, c0, { p }); }
        if (sd % 2) st.s.box(sg * dist, y, 0, 0.14, 0.45, L, lobby ? '#3d4145' : '#59666c'); else st.s.box(0, y, sg * dist, L, 0.45, 0.14, lobby ? '#3d4145' : '#59666c');
        const fi = b.step('wyk', 0.05 + 0.7 * a + sd * 0.01);
        for (let i = 0; i <= n; i += lobby ? 3 : 1) { const u = -L / 2 + L * i / n; if (sd % 2) fi.s.box(sg * (dist + 0.1), y, u, 0.22, h, 0.12, mull); else fi.s.box(u, y, sg * (dist + 0.1), 0.12, h, 0.22, mull); }
      }
      y += h; f++;
    };
    fl(W - 1.5, D - 1.5, 5, true);
    segs.forEach((s, i) => {
      for (let k = 0; k < s[2]; k++) fl(s[0], s[1], fh);
      const nx = segs[i + 1], t = b.step(nx ? 'konstr' : 'dach', nx ? f / tot * 0.98 : 0.2);
      t.s.box(0, y, 0, s[0], 0.3, s[1], '#777d80'); const p = b.step(nx ? 'wyk' : 'dach', 0.6); const w = s[0], d = s[1];
      p.s.box(0, y, d / 2, w + 0.3, 1, 0.2, mull); p.s.box(0, y, -d / 2, w + 0.3, 1, 0.2, mull); p.s.box(w / 2, y, 0, 0.2, 1, d, mull); p.s.box(-w / 2, y, 0, 0.2, 1, d, mull);
      if (nx) { const gr = b.step('wyk', 0.85); [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach((q) => gr.s.blob(q[0] * (w / 2 - 0.7), y + 0.8, q[1] * (d / 2 - 0.7), 0.6, '#5d8c3a', 0.9, R)); }
    });
    const r = b.step('dach', 0.75); r.s.box(0, y + 0.3, 0, W * 0.3, 2.6, D * 0.3, '#8d9498', { p: 3 }); r.s.box(W * 0.18, y + 0.3, W * 0.15, 2, 1.4, 2, '#c9cccd', { p: 3 });
    if (spire) { r.s.cyl(0, y + 2.9, 0, 0.9, 0.5, 5, 8, '#b5bcbf'); r.s.cyl(0, y + 7.9, 0, 0.35, 0.05, 10, 6, '#d9dee0'); r.g.box(0, y + 17.5, 0, 0.5, 0.5, 0.5, '#d4213d', { p: 1 }); }
    b.sign('wyk', 0.8, name, 0, spire ? 5.9 : y - 1.4, D / 2 + 0.35, spire ? 11 : 9, spire ? 1.3 : 1.8, '#14323f', '#ffffff');
    const s = b.step('wyk', 0.82); s.s.box(0, 3.4, D / 2 + 1.2, 7, 0.25, 3.4, '#3d4145');
    const p = b.step('wyk', 0.88), z = 11.2; p.s.box(0, 0, 0, 27, 0.06, 27, '#bdb8ac', { p: 2 }); [-11.5, 11.5].forEach((x) => [-9, 0, 9].forEach((q) => { p.s.box(x, 0, q, 1.8, 0.5, 1.8, '#7c7f80'); b.tree(p.s, x, q, 1.1); }));
    p.s.cyl(-5.5, 0, z + 0.8, 1.5, 1.5, 0.5, 16, '#8d9194'); p.g.cyl(-5.5, 0.4, z + 0.8, 1.3, 1.3, 0.14, 16, '#3fa0b8'); p.s.box(5.5, 0, z + 0.8, 2.6, 0.45, 0.6, WOOD);
    return { W, D, H: y + (spire ? 18 : 3) };
  }

  function yard(b, at, noDrive) {
    const s = b.step('wyk', at), f = '#e9e5da', R = b.R;
    if (!noDrive) { s.s.box(0, 0, 10, 1.6, 0.07, 8, '#b9b3a6', { p: 2 }); s.s.box(8, 0, 9, 4, 0.07, 10, '#a9a59c', { p: 2 }); car(s.s, s.g, 8, 9, Math.PI / 2, ['#b5342b', '#2c5f9e', '#d9d7d0', '#3a3d40'][Math.floor(R() * 4)]); }
    const t = b.step('wyk', at + 0.05), e = 13.2;
    for (let i = 0; i < 24; i++) { const u = -e + i * 1.15; if (Math.abs(u) > 1.2 && (u < 5.4 || u > 10.4)) t.s.box(u, 0, e, 0.16, 1, 0.08, f); }
    [[-e / 2 - 0.5, e - 1.2], [3.4, 4]].forEach((q) => t.s.box(q[0], 0.7, e, q[1], 0.09, 0.07, f));
    b.hedge(t.s, -e, 0, 0.9, 26); b.hedge(t.s, e, -3, 0.9, 20); b.hedge(t.s, 0, -e, 26, 0.9);
    b.tree(t.s, -9.5, 9, 1.2); b.tree(t.s, -9, -8, 1.4); b.tree(t.s, 9.5, -9, 1.1, R() < 0.5 ? 'pine' : ''); b.tree(t.s, -10, 1, 0.8, 'pine');
    for (let i = 0; i < 7; i++) t.s.blob(-5 + R() * 3.4, 0.3, 6.2 + R() * 1.4, 0.4, ['#c8476a', '#e0b13a', '#7d5aa6', '#d6e0e6'][Math.floor(R() * 4)], 0.8, R);
  }

  // ---------- pojazdy wtapiane w geometrię ----------
  function rotG(src, dst, x, z, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let i = 0; i < src.p.length; i += 3) { const a = src.p[i], b = src.p[i + 2]; src.p[i] = a * c + b * s + x; src.p[i + 2] = -a * s + b * c + z; const n = src.n[i], m = src.n[i + 2]; src.n[i] = n * c + m * s; src.n[i + 2] = -n * s + m * c; }
    dst.add(src);
  }
  const wheels = (g, xs, z, r) => xs.forEach((x) => [-1, 1].forEach((s) => { g.cyl(x, r, s * z, r, r, 0.26, 12, '#1d1f21', 'z'); g.cyl(x, r, s * (z + 0.02), r * 0.5, r * 0.5, 0.26, 8, '#a9adaf', 'z'); }));
  function car(s, g, x, z, ry, c) {
    const a = new G(), b = new G();
    a.box(0, 0.35, 0, 4, 0.6, 1.75, c); a.box(-0.2, 0.95, 0, 2.2, 0.08, 1.6, c); b.box(-0.2, 0.95, 0, 2.3, 0.48, 1.52, '#22313a'); a.box(-0.2, 1.4, 0, 1.9, 0.07, 1.5, c); a.box(-0.2, 0.95, 0, 0.1, 0.47, 1.56, c);
    a.box(2, 0.6, 0.6, 0.06, 0.16, 0.35, '#fdf6d8'); a.box(2, 0.6, -0.6, 0.06, 0.16, 0.35, '#fdf6d8'); a.box(-2, 0.62, 0.6, 0.06, 0.16, 0.35, '#a81c1c'); a.box(-2, 0.62, -0.6, 0.06, 0.16, 0.35, '#a81c1c'); wheels(a, [-1.25, 1.25], 0.8, 0.33);
    rotG(a, s, x, z, ry); rotG(b, g, x, z, ry);
  }
  function van(s, g, x, z, ry) { const a = new G(), b = new G(); a.box(-0.6, 0.4, 0, 4, 1.9, 2, '#f6f6f2'); a.box(2, 0.4, 0, 1.3, 1, 1.95, '#f6f6f2'); b.box(1.7, 1.35, 0, 1, 0.75, 1.85, '#22313a'); a.box(-0.6, 1, 0, 4.02, 0.35, 2.04, '#d8541f'); a.box(0.6, 2.3, 0, 0.5, 0.2, 1.4, '#2f6bd6'); wheels(a, [-1.7, 1.7], 0.95, 0.4); rotG(a, s, x, z, ry); rotG(b, g, x, z, ry); }
  function truckG(s, g, x, z, ry, c, k) { const a = new G(), b = new G(); truckBody(a, b, c, 'box'); if (k) for (let i = 0; i < a.p.length; i++) a.p[i] *= k; if (k) for (let i = 0; i < b.p.length; i++) b.p[i] *= k; rotG(a, s, x, z, ry); rotG(b, g, x, z, ry); }
  function truckBody(a, b, c, kind) {
    a.box(-0.4, 0.75, 0, 8, 0.3, 1.1, '#2b2e30'); a.box(3.4, 0.6, 0, 1.9, 2.3, 2.4, c); b.box(4.3, 1.75, 0, 0.16, 0.95, 2.1, '#22313a'); b.box(3.6, 1.8, 0, 1, 0.8, 2.44, '#22313a');
    a.box(4.42, 0.6, 0, 0.14, 0.5, 2.4, '#e8e6df'); a.box(4.46, 0.85, 0.85, 0.12, 0.24, 0.4, '#fdf6d8'); a.box(4.46, 0.85, -0.85, 0.12, 0.24, 0.4, '#fdf6d8');
    wheels(a, [3.3, -1.6, -2.9], 1.1, 0.52);
    if (kind === 'box') a.box(-1, 1.05, 0, 6.4, 2.7, 2.5, '#eceae4', { p: 3 });
    if (kind === 'flat') { a.box(-1, 1.05, 0, 6.4, 0.16, 2.5, WOOD2, { p: 2 }); a.box(2.2, 1.05, 0, 0.12, 1, 2.5, '#5b5f63'); for (let i = 0; i < 4; i++) a.box(-3.2 + i * 1.45, 1.21, 0, 1.2, 1, 2, [RAW, '#d8c48f', RAW, '#c9cccd'][i], { p: 1 }); }
  }

  // ---------- maszyny z ruchomymi częściami ----------
  const YEL = '#f0b310', DK = '#2b2e30';
  const grp = (p, x, y, z) => { const g = new T3.Group(); g.position.set(x || 0, y || 0, z || 0); if (p) p.add(g); return g; };
  function excavator() {
    const r = grp(); const t = new G();
    [-1, 1].forEach((s) => { t.box(0, 0, s * 1.05, 3.6, 0.8, 0.6, DK); t.cyl(1.5, 0.42, s * 1.05, 0.42, 0.42, 0.64, 10, '#45494c', 'z'); t.cyl(-1.5, 0.42, s * 1.05, 0.42, 0.42, 0.64, 10, '#45494c', 'z'); for (let i = 0; i < 12; i++) t.box(-1.7 + i * 0.31, 0.8, s * 1.05, 0.12, 0.06, 0.66, '#45494c'); });
    t.box(0, 0.5, 0, 1.8, 0.4, 1.7, '#3a3d40'); r.add(t.mesh());
    const top = grp(r, 0, 0.95, 0), b = new G(), g = new G();
    b.cyl(0, -0.1, 0, 0.8, 0.8, 0.2, 14, DK); b.box(-0.5, 0.1, 0, 3.2, 0.9, 2.3, YEL); b.box(-1.8, 0.1, 0, 0.9, 1.25, 2.3, YEL); b.box(-1.4, 1, 0.5, 0.5, 0.5, 0.5, DK); b.box(0.5, 1, -0.68, 1.3, 1.45, 0.9, YEL); g.box(0.52, 1.25, -0.68, 1.34, 1, 0.94, '#22313a'); b.box(0.5, 2.4, -0.68, 1.4, 0.1, 1, YEL);
    top.add(b.mesh(), g.mesh(glass)); const boom = grp(top, 0.9, 0.7, 0.35), bg = new G(); bg.box(1.4, 0, 0, 3, 0.45, 0.35, YEL, { rz: 0.12 }); bg.box(1, 0.45, 0, 1.4, 0.14, 0.14, '#c9cccd', { rz: 0.35 }); boom.add(bg.mesh());
    const arm = grp(boom, 2.85, 0.35, 0), ag = new G(); ag.box(0.95, -0.15, 0, 2.2, 0.34, 0.28, YEL); ag.box(0.5, 0.2, 0, 1, 0.12, 0.12, '#c9cccd'); arm.add(ag.mesh());
    const bk = grp(arm, 1.95, 0, 0), kg = new G(); kg.box(0.2, -0.8, 0, 0.12, 0.9, 0.95, '#5b5f63'); kg.box(-0.15, -0.85, 0, 0.8, 0.12, 0.95, '#5b5f63'); [-1, 1].forEach((s) => kg.box(-0.15, -0.8, s * 0.45, 0.75, 0.75, 0.07, '#4a4e51')); for (let i = 0; i < 4; i++) kg.box(-0.62, -0.88, -0.36 + i * 0.24, 0.25, 0.08, 0.1, '#c9cccd'); bk.add(kg.mesh());
    r.userData = { top, boom, arm, bk, t: Math.random() * 9 };
    r.userData.anim = (u, dt, on) => { if (on) u.t += dt; const p = (u.t * 0.32) % 1, e = (a, b) => T3.MathUtils.smoothstep(p, a, b); const dig = e(0, 0.22) - e(0.3, 0.45) + 0.35 * (e(0.55, 0.68) - e(0.75, 0.95)); u.top.rotation.y = (e(0.4, 0.58) - e(0.78, 0.98)) * 1.7; u.boom.rotation.z = 0.55 - dig * 0.85; u.arm.rotation.z = -1.5 + e(0, 0.18) * 0.5 - e(0.18, 0.34) * 0.75 + e(0.55, 0.95) * 0.25; u.bk.rotation.z = 0.5 - e(0.18, 0.34) * 1.2 + e(0.58, 0.7) * 1.2; };
    return r;
  }
  function mixer() {
    const r = grp(), a = new G(), b = new G(); truckBody(a, b, '#e8541f'); r.add(a.mesh(), b.mesh(glass));
    const d = grp(r, -0.9, 2.45, 0); d.rotation.z = -0.2; const g = new G(); g.cyl(0.9, 0, 0, 1.35, 0.9, 1.6, 12, '#eceae4', 'x'); g.cyl(-1.2, 0, 0, 0.7, 1.35, 2.6, 12, '#eceae4', 'x'); for (let i = 0; i < 6; i++) { const q = i / 6 * Math.PI * 2; g.box(-0.2, Math.cos(q) * 1.2 - 0.1, Math.sin(q) * 1.2, 2.6, 0.2, 0.2, i % 2 ? '#e8541f' : '#1f6fd6'); } d.add(g.mesh());
    const c = new G(); c.box(-3.9, 1.2, 0, 0.4, 1.9, 1.2, DK); c.box(-4.6, 1, 0, 1.8, 0.12, 0.5, '#8d9194', { rz: 0.5 }); r.add(c.mesh());
    // ramię pompy
    const p = grp(r, 1.9, 2.9, 0), q = new G(); q.box(0, -1.9, 0, 0.5, 2.2, 0.5, DK); q.box(-2.2, 1.35, 0, 5, 0.24, 0.24, '#e8541f', { rz: -0.55 }); q.box(-6.3, 1.4, 0, 4.4, 0.2, 0.2, '#e8541f', { rz: 0.6 }); q.box(-8.2, -2.2, 0, 0.16, 2.6, 0.16, DK); p.add(q.mesh());
    r.userData = { d, p, t: 0, anim: (u, dt, on) => { if (on) { u.t += dt; u.d.rotation.x += dt * 1.6; u.p.rotation.y = Math.sin(u.t * 0.35) * 0.35; } } };
    return r;
  }
  function crane(H) {
    const r = grp(), g = new G(), n = Math.ceil(H / 2), a = 0.85; g.box(0, 0, 0, 4.4, 0.6, 4.4, CON2);
    for (let i = 0; i < n; i++) { const y = 0.6 + i * 2; [[-a, -a], [a, -a], [a, a], [-a, a]].forEach((p, k, A) => { const q = A[(k + 1) % 4]; g.box(p[0], y, p[1], 0.2, 2, 0.2, YEL); B.prototype.beam(g, [p[0], y + 0.05, p[1]], [q[0], y + 1.95, q[1]], 0.1, YEL); }); }
    r.add(g.mesh()); const y = 0.6 + n * 2, top = grp(r, 0, y, 0), t = new G();
    t.box(0, 0, 0, 2.2, 0.5, 2.2, DK); t.box(0, 0.5, 0, 1, 4.6, 1, YEL); t.box(1.1, 0.2, 1.2, 1.3, 1.6, 1.1, '#eceae4');
    const J = 21; for (let i = 0; i < J; i += 1.5) { t.box(1 + i + 0.75, 1, 0.5, 1.5, 0.14, 0.14, YEL); t.box(1 + i + 0.75, 1, -0.5, 1.5, 0.14, 0.14, YEL); t.box(1 + i + 0.75, 2, 0, 1.5, 0.14, 0.14, YEL); B.prototype.beam(t, [1 + i, 1.05, 0.5], [1.75 + i, 2.05, 0], 0.09, YEL); B.prototype.beam(t, [1.75 + i, 2.05, 0], [2.5 + i, 1.05, -0.5], 0.09, YEL); }
    t.box(-4, 1, 0, 7, 0.2, 1, YEL); t.box(-6.4, -0.4, 0, 2, 1.9, 1.3, CON2); B.prototype.beam(t, [0, 5, 0], [14, 2.1, 0], 0.07, DK); B.prototype.beam(t, [0, 5, 0], [-6.5, 1.2, 0], 0.07, DK); t.box(23.2, 1, 0, 0.4, 0.4, 0.4, '#d4213d'); top.add(t.mesh());
    const tro = grp(top, 10, 0.9, 0), h = new G(); h.box(0, 0, 0, 0.9, 0.2, 1.1, DK); tro.add(h.mesh());
    const rope = new T3.Mesh(new T3.BoxGeometry(0.06, 1, 0.06), new T3.MeshBasicMaterial({ color: '#222' })); tro.add(rope);
    const load = grp(tro), l = new G(); l.box(0, -0.2, 0, 0.3, 0.5, 0.3, '#d4213d'); l.box(0, -1.4, 0, 2.4, 0.5, 1.1, RAW, { p: 1 }); l.box(0, -1.5, 0, 2.5, 0.1, 1.2, WOOD); B.prototype.beam(l, [0, -0.2, 0], [1.1, -0.9, 0], 0.04, DK); B.prototype.beam(l, [0, -0.2, 0], [-1.1, -0.9, 0], 0.04, DK); load.add(l.mesh());
    r.userData = { top, tro, rope, load, t: Math.random() * 20, H: y, tgt: 4, anim: (u, dt, on) => { if (on) u.t += dt; const p = u.t * 0.16, s = T3.MathUtils.smoothstep; const c = p % 2; const go = s(c, 0.15, 0.75) - s(c, 1.15, 1.75); u.top.rotation.y = u.base0 + go * u.sweep; u.tro.position.x = 8 + go * 5 + 2 * Math.sin(p * 2.1); const low = Math.max(s(c, 0.85, 0.95) * (1 - s(c, 1.05, 1.15)), c < 0.1 ? 1 - s(c, 0, 0.1) : s(c, 1.85, 2)); const L = 3 + low * Math.max(2, u.H - u.tgt - 5); u.rope.scale.y = L; u.rope.position.y = -L / 2; u.load.position.y = -L; } };
    r.userData.base0 = 0; r.userData.sweep = 2;
    return r;
  }
  function truck(c, kind) { const r = grp(), a = new G(), b = new G(); truckBody(a, b, c, kind); r.add(a.mesh(), b.mesh(glass)); return r; }
  function carMesh(c) { const r = grp(), a = new G(), b = new G(); car(a, b, 0, 0, 0, c); r.add(a.mesh(), b.mesh(glass)); return r; }

  function person(vest, hat) {
    const r = grp(), b = new G(); b.box(0, 0.85, 0, 0.3, 0.62, 0.48, vest); b.box(0, 1.0, 0, 0.31, 0.07, 0.49, '#f2f2ea'); b.box(0, 1.5, 0, 0.24, 0.26, 0.24, '#e0ac86'); b.cyl(0, 1.72, 0, 0.19, 0.13, 0.14, 8, hat); b.box(0.06, 1.7, 0, 0.42, 0.04, 0.36, hat); r.add(b.mesh());
    const limb = (z, y, l, c, w) => { const p = grp(r, 0, y, z), g = new G(); g.box(0, -l, 0, w, l, w, c); p.add(g.mesh()); return p; };
    const al = limb(0.31, 1.43, 0.6, vest, 0.13), ar = limb(-0.31, 1.43, 0.6, vest, 0.13), ll = limb(0.12, 0.86, 0.86, '#2f3d55', 0.18), lr = limb(-0.12, 0.86, 0.86, '#2f3d55', 0.18);
    const tg = new G(); tg.box(0.18, -0.66, 0, 0.5, 0.07, 0.07, WOOD2); tg.box(0.4, -0.72, 0, 0.12, 0.2, 0.12, '#5b5f63'); ar.add(tg.mesh());
    r.userData = { al, ar, ll, lr }; return r;
  }


  // ---------- modele z Blendera (js/assets.js, skrypt blender/modele.py) ----------
  // Pozycje są skwantowane do int16, normalne do int8, kolory sRGB z wypaloną okluzją.
  // Kanał alfa koloru mówi, czy wierzchołek barwi się kolorem A (255) albo B (128).
  const AS = window.ASSETS || null, gcache = {};
  const unb = (t) => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
  const lin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const LUT = new Float32Array(256); for (let i = 0; i < 256; i++) LUT[i] = lin(i / 255);
  const has = (n) => !!(AS && AS[n]);
  const partOf = (n, pn) => AS[n].parts.find((q) => q.n === pn);
  // geometria jednej części; tints = [kolor A, kolor B], lit = świecenie szyb nocą
  function partGeo(n, pn, gk, tints, lit) {
    const key = n + '|' + pn + '|' + gk + '|' + (tints || []).join() + '|' + (lit || 0);
    if (gcache[key]) return gcache[key];
    const pt = partOf(n, pn), d = pt && pt[gk]; if (!d) return null;
    const S = AS[n].s, P = new Int16Array(unb(d.v)), N = new Int8Array(unb(d.n)), C = new Uint8Array(unb(d.c)), I = d.w === 2 ? new Uint16Array(unb(d.i)) : new Uint32Array(unb(d.i));
    const nv = P.length / 3, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), co = new Float32Array(nv * 3), ap = new Float32Array(nv).fill(lit || 0);
    const tA = tints && tints[0] ? new T3.Color(tints[0]) : null, tB = tints && tints[1] ? new T3.Color(tints[1]) : null;
    for (let i = 0; i < nv; i++) {
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = P[i * 3 + k] * S; nor[i * 3 + k] = N[i * 3 + k] / 127; }
      const m = C[i * 4 + 3], t = m >= 200 ? tA : m >= 100 ? tB : null; if (gk === 's' && m) ap[i] = m === 255 || m === 128 ? 0 : m % 100; // wzór: 1 cegła, 2 deski, 3 blacha
      co[i * 3] = LUT[C[i * 4]] * (t ? t.r : 1); co[i * 3 + 1] = LUT[C[i * 4 + 1]] * (t ? t.g : 1); co[i * 3 + 2] = LUT[C[i * 4 + 2]] * (t ? t.b : 1);
    }
    const g = new T3.BufferGeometry(); g.dispose = () => {}; // wspólna geometria z pamięci podręcznej: zwolnienie i ponowne użycie gubiło bufory i model znikał
    g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.BufferAttribute(nor, 3)); g.setAttribute('color', new T3.BufferAttribute(co, 3)); g.setAttribute('aP', new T3.BufferAttribute(ap, 1)); g.setIndex(new T3.BufferAttribute(I, 1));
    g.computeBoundingSphere(); g.userData.C4 = C;
    return (gcache[key] = g);
  }
  const lightMat = new T3.MeshBasicMaterial({ vertexColors: true }), lightI = lightMat.clone();
  // cały model jako drzewo grup; zwraca korzeń z userData.parts
  function asset(n, o) {
    o = o || {};
    const root = grp(), parts = {}, mats = o.mats || {};
    AS[n].parts.forEach((pt) => {
      if (o.skip && o.skip.includes(pt.n)) return;
      const par = pt.p ? parts[pt.p] : root; if (!par) return;
      const g = grp(par, pt.o[0], pt.o[1], pt.o[2]); g.name = pt.n; parts[pt.n] = g;
      [['s', mats.s || solid], ['g', mats.g || glass], ['l', mats.l || lightMat]].forEach(([k, mt]) => {
        const ge = partGeo(n, pt.n, k, o.tint, k === 'g' ? o.lit : 0); if (!ge) return;
        const m = new T3.Mesh(ge, mt); m.castShadow = k === 's' && o.shadow !== false; m.receiveShadow = true; g.add(m);
      });
    });
    root.userData.parts = parts; return root;
  }
  // to samo z pełną macierzą i wyborem siatki (s: bryła, g: szkło, l: światło)
  const _m3 = new T3.Matrix3();
  function putM(g, n, pn, k, m, tint, lit) {
    const ge = partGeo(n, pn, k, tint); if (!ge) return;
    const P = ge.attributes.position.array, N = ge.attributes.normal.array, C = ge.attributes.color.array, A = ge.attributes.aP.array, I = ge.index.array; _m3.getNormalMatrix(m);
    for (let t = 0; t < I.length; t++) {
      const i = I[t] * 3; _v3.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m); _n3.set(N[i], N[i + 1], N[i + 2]).applyMatrix3(_m3).normalize();
      g.p.push(_v3.x, _v3.y, _v3.z); g.n.push(_n3.x, _n3.y, _n3.z); g.c.push(C[i], C[i + 1], C[i + 2]); g.l.push(k === 's' ? A[I[t]] : lit || 0);
    }
  }
  // budynek z Blendera rozłożony na kroki budowy
  const CROWN = ['#5d8c3a', '#6c9a41', '#55843a', '#76a047'].map((c) => new T3.Color(c));
  const UP = new T3.Vector3(0, 1, 0), WHT = new T3.Color('#ffffff');
  // części jednego modelu wstawione w dane miejsce; tint: [kolor A, kolor B], sc: liczba albo [x, y, z]
  function parts(n, x, y, z, ry, sc, tint, crown) {
    if (!AS || !AS[n]) return [];
    const k = Array.isArray(sc) ? sc : [sc || 1, sc || 1, sc || 1], m = new T3.Matrix4().compose(new T3.Vector3(x, y, z), new T3.Quaternion().setFromAxisAngle(UP, ry || 0), new T3.Vector3(k[0], k[1], k[2])), c = (tint || []).map((q) => new T3.Color(q));
    return AS[n].parts.map((pt) => ({ n, pn: pt.n, m: pt.o[0] || pt.o[1] || pt.o[2] ? m.clone().multiply(new T3.Matrix4().makeTranslation(pt.o[0], pt.o[1], pt.o[2])) : m, tA: c[0] || WHT, tB: c[1] || c[0] || WHT, mul: pt.n === 'crown' ? crown || CROWN[Math.abs(Math.round(x * 7 + z * 3)) % 4] : null }));
  }
  // napisy z modeli (assets3.js) tłumaczone linia po linii; klucze w js/i18n/main.js
  const signTxt = (t) => t.split('\n').map((l) => _(l)).join('\n');
  // Wieża z kreatora: podstawa, piętra i dach to modele b_k_*, a tutaj powstaje z nich zwykły budynek z krokami budowy.
  // Dodatkowe pola kroku: z którego modelu jest część, skala i obrót
  function towerAsset(key) {
    const T = window.FD.tower(key.slice(2)); if (!T || !AS || !AS.b_k_p1) return null;
    const W = window.FD.WIE, w = T.wie, N = T.N, st = [], P = 'b_k_p' + ('kpgm'.indexOf(w.pod) + 1), B = AS[P];
    const add = (src, y, sc, sy, ry, at) => AS[src].steps.forEach(([k, a, pn, , , , raw]) => st.push([k, at ? at(k, a) : a, pn, 0, y, 0, raw || 0, src, [sc, sy, sc], ry]));
    B.steps.forEach((q) => st.push([...q.slice(0, 7), P, [1, 1, 1], 0]));
    if (w.pod !== 'g') add('b_k_o', B.H, B.W / 20, 1, 0, (k, a) => (k === 'konstr' ? 0.05 : 0.6 + a * 0.2));
    let y = B.H + 0.3, i = 0, sc = 1, ry = 0; const turn = w.ksz === '4' ? Math.min(2.6, 120 / N) * Math.PI / 180 : 0;
    w.seg.forEach(([s, n], q) => {
      for (let j = 0; j < n; j++, i++, y += 3.5) {
        const f = (i + 1) / (N + 1); sc = W.scale(w, i, q, N); ry = turn * i;
        add('b_k_s' + s, y, sc, 1, ry + ((s === 3 || s === 5) && j % 2 ? Math.PI / 2 : 0), (k, a) => (k === 'konstr' ? (i + 1 + a * 0.6) / (N + 1) * 0.98 : k === 'inst' ? 0.05 + 0.85 * f : 0.05 + 0.7 * f + a * 0.04));
      }
      if (q < 2 && w.ksz === '1') { const f = (i + 1) / (N + 1); add('b_k_o', y, sc, 1, 0, (k, a) => (k === 'konstr' ? f * 0.98 : 0.05 + 0.7 * f + a * 0.1)); }
    });
    const R = 'b_k_r' + w.top; add(R, y, sc, Math.max(0.75, sc), ry);
    return { W: B.W, D: B.D, H: y + AS[R].H * Math.max(0.75, sc), cx: 0, A: [W.A[w.a][0]], B: [W.B[w.b][0]], parts: [], steps: st, props: B.props, signs: B.signs.map((q) => { const z = q.slice(); z[2] = [w.name.toUpperCase()]; return z; }) };
  }
  // model budynku po nazwie; wieżę z kreatora składamy przy pierwszym użyciu
  const modelOf = (key) => (AS && AS[key]) || (key.startsWith('b_t_') && ((v) => (v ? Object.defineProperty(AS, key, { value: v, enumerable: false, configurable: true })[key] : null))(towerAsset(key))) || null;
  // części kroku: przesunięcie albo pełne ustawienie ze skalą i obrotem
  const stepM = (x, y, z, sc, ry) => (sc ? new T3.Matrix4().compose(new T3.Vector3(x, y, z), new T3.Quaternion().setFromAxisAngle(UP, ry || 0), new T3.Vector3(sc[0], sc[1], sc[2])) : new T3.Matrix4().makeTranslation(x, y, z));
  // ostatni taki budynek zniknął z miasta: zwalniamy jego bryłę, bo projektów może być dowolnie dużo
  function forget(key) { const g = shared[key]; if (g) { if (g.s) g.s.dispose(); if (g.g) g.g.dispose(); delete shared[key]; } if (key.startsWith('b_t_')) delete AS[key]; }
  // podgląd w kreatorze: nie trzymamy opisu wieży, której nie ma w mieście
  function unused(key) { if (!shared[key]) delete AS[key]; }
  function height(key) { const had = !!AS[key], h = modelOf(key).H; if (!had) unused(key); return h; }
  function describe(key, seed) {
    const A = modelOf(key), R = rng(seed + 5), pk = (L) => (L.length ? L[Math.floor(R() * L.length)] : '#ffffff'), a = pk(A.A), c = pk(A.B), tA = new T3.Color(a), tB = new T3.Color(c), city = ((window.FD && window.FD.cityName) || 'Dębowiec').toUpperCase(); // i18n-skip (nazwa miasta)
    const signs = A.signs.map(([st, at, tx, x, y, z, w, h, bg, fg, ry]) => ({ st, at, text: signTxt(tx[Math.floor(R() * tx.length)]).replace('{CITY}', city), x, y, z, w, h, bg: bg === 'A' ? a : bg === 'B' ? c : bg, fg, ry }));
    const ents = A.steps.map(([st, at, pn, x, y, z, raw, src, sc, ry]) => ({ st, at, raw, n: src || key, pn, m: stepM(x, y, z, sc, ry), tA, tB, win: 1 }));
    A.props.forEach(([st, at, n, x, y, z, ry, sc, cl]) => parts(n, x, y, z, ry, sc, cl.map((q) => (q === 'A' ? a : q === 'B' ? c : q)), CROWN[Math.floor(R() * 4)]).forEach((e) => ents.push(Object.assign(e, { st, at, prop: 1 }))));
    return { ents, signs, meta: A };
  }
  const winLit = (seed) => { const R = rng(seed + 77); return () => (R() < 0.52 ? 0.4 + R() * 0.6 : 0); };
  // bryła jako lista części z Blendera: dopiero mesh() skleja je w siatkę z indeksami. Zastępuje G w krokach budowy,
  // bo rozpisane trójkąt po trójkącie kroki jednego wieżowca zajmowały dziesiątki MB i zacinały grę przy każdym etapie
  class Bits {
    constructor(kinds, lit) { this.e = []; this.k = kinds; this.lit = lit; }
    get empty() { return !this.e.length; }
    push(e) { if (this.k.some((k) => { const pt = partOf(e.n, e.pn); return pt && pt[k]; })) this.e.push(e); }
    add(o) { for (const e of o.e) this.e.push(e); return this; }
    mesh(mat, shadow) { const m = new T3.Mesh(fuseGeo(this.e, this.k, this.lit), mat || solid); m.castShadow = shadow !== false; m.receiveShadow = true; return m; }
  }
  // kilka brył tego samego rodzaju w jednej siatce
  const joined = (L, mat, shadow) => { L = L.filter((x) => !x.empty); if (!L.length) return null; const a = L[0] instanceof Bits ? new Bits(L[0].k, L[0].lit) : new G(); L.forEach((x) => a.add(x)); return a.mesh(mat, shadow); };
  function fromBlender(b, key, seed) {
    const d = describe(key, seed), S = {}, lit = winLit(seed);
    d.ents.forEach((e) => { const k = e.prop ? e.st + e.at : 0, s = k && S[k] ? S[k] : b.step(e.st, e.at, Object.assign({ s: new Bits(['s']), g: new Bits(['g', 'l'], lit) }, e.raw === 1 ? { raw: 1 } : null)); if (k) S[k] = s; s.s.push(e); s.g.push(e); });
    d.signs.forEach((q) => b.signs.push(q));
    return { W: d.meta.W, D: d.meta.D, H: d.meta.H, cx: d.meta.cx };
  }
  // wiele części w jednej siatce z indeksami: szybkie wczytywanie i mniej pamięci niż trójkąt po trójkącie
  function fuseGeo(ents, kinds, lit) {
    const L = []; let nv = 0, ni = 0;
    ents.forEach((e) => kinds.forEach((k) => { const ge = partGeo(e.n, e.pn, k); if (!ge) return; L.push([e, k, ge]); nv += ge.attributes.position.count; ni += ge.index.count; }));
    if (!ni) return null;
    const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), c = new Float32Array(nv * 3), a = new Float32Array(nv), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let v0 = 0, i0 = 0;
    L.forEach(([e, k, ge]) => {
      const P = ge.attributes.position.array, N = ge.attributes.normal.array, C = ge.attributes.color.array, M4 = ge.userData.C4, A = ge.attributes.aP.array, X = ge.index.array, m = e.m.elements, q = P.length / 3; _m3.getNormalMatrix(e.m); const f = _m3.elements, pure = f[1] === 0 && f[2] === 0 && f[0] === 1 && f[4] === 1;
      for (let v = 0; v < q; v++) {
        const i = v * 3, o = (v0 + v) * 3, x = P[i], y = P[i + 1], z = P[i + 2], nx = N[i], ny = N[i + 1], nz = N[i + 2], w = M4[v * 4 + 3], t = e.mul || (w >= 200 ? e.tA : w >= 100 ? e.tB : null);
        p[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
        if (pure) { n[o] = nx; n[o + 1] = ny; n[o + 2] = nz; } else { const a1 = f[0] * nx + f[3] * ny + f[6] * nz, b1 = f[1] * nx + f[4] * ny + f[7] * nz, c1 = f[2] * nx + f[5] * ny + f[8] * nz, l = Math.hypot(a1, b1, c1) || 1; n[o] = a1 / l; n[o + 1] = b1 / l; n[o + 2] = c1 / l; }
        if (t) { c[o] = C[i] * t.r; c[o + 1] = C[i + 1] * t.g; c[o + 2] = C[i + 2] * t.b; } else { c[o] = C[i]; c[o + 1] = C[i + 1]; c[o + 2] = C[i + 2]; }
        a[v0 + v] = k === 's' ? A[v] : k === 'l' ? 1.5 : e.lit || 0;
      }
      let lv = 0; const w = k === 'g' && e.win && lit;
      for (let t = 0; t < X.length; t++) { if (w && t % 36 === 0) lv = lit(); I[i0 + t] = X[t] + v0; if (w) a[v0 + X[t]] = lv; }
      v0 += q; i0 += X.length;
    });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('normal', new T3.BufferAttribute(n, 3)); g.setAttribute('color', new T3.BufferAttribute(c, 3)); g.setAttribute('aP', new T3.BufferAttribute(a, 1)); g.setIndex(new T3.BufferAttribute(I, 1)); return g;
  }
  // ---------- wspólne bryły: jeden model na typ budynku, a kolory, drzewa i światła w oknach osobno dla każdej kopii ----------
  // aT: czym barwić wierzchołek (0 niczym, 1 kolor A, 2 kolor B, 3+j korona j-tego drzewa); aP poniżej zera to numer okna
  const CG = CROWN.map((c) => `vec3(${c.r.toFixed(5)},${c.g.toFixed(5)},${c.b.toFixed(5)})`);
  const copyMat = (mat, key) => {
    const m = mat.clone(), base = mat.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      base.call(m, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aT;attribute vec4 iA,iB;')
        .replace('#include <color_vertex>', '#include <color_vertex>\nif(aT>2.5){float q=iB.w;for(int i=3;i<int(aT+.5);i++)q=floor(q*.25);q=mod(q,4.);vColor.rgb*=q<.5?' + CG[0] + ':q<1.5?' + CG[1] + ':q<2.5?' + CG[2] + ':' + CG[3] + ';}else if(aT>1.5)vColor.rgb*=iB.rgb;else if(aT>.5)vColor.rgb*=iA.rgb;')
        .replace('vP=aP;', 'vP=aP;if(aP<-.5){float h=fract(sin(dot(vec2(aP,iA.w*97.),vec2(12.9898,78.233)))*43758.5453);vP=h<.52?.4+h*1.15:0.;}');
    };
    m.customProgramCacheKey = () => key; return m;
  };
  // osobne materiały dla siatek z kopiami: gdy ten sam materiał rysował raz zwykłą siatkę, a raz kopie, three.js co klatkę dobierało shader od nowa
  const twin = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; return c; };
  const solidI = twin(solid), solidP = twin(solid), glassI = twin(glass);
  const solidC = copyMat(solid, 'kopia-s'), glassC = copyMat(glass, 'kopia-g');
  // napisy na budynkach: wycinki wspólnych arkuszy, iU to prostokąt na arkuszu
  const sheetMat = (tex) => { const m = new T3.MeshLambertMaterial({ map: tex, side: T3.DoubleSide }); m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iU;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=iU.xy+uv*iU.zw;'); }; m.customProgramCacheKey = () => 'arkusz'; return m; };
  // bryła z częściami oznaczonymi do barwienia; ents: { n, pn, m, a, b, crown, win }, a i b to 1, 2 albo gotowy kolor
  function markGeo(ents, kinds) {
    const L = []; let nv = 0, ni = 0;
    ents.forEach((e) => kinds.forEach((k) => { const ge = partGeo(e.n, e.pn, k); if (!ge) return; L.push([e, k, ge]); nv += ge.attributes.position.count; ni += ge.index.count; }));
    if (!ni) return null;
    const p = new Float32Array(nv * 3), n = new Int8Array(nv * 4), c = new Float32Array(nv * 3), a = new Float32Array(nv), w = new Float32Array(nv), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v3 = new T3.Vector3(), nm = new T3.Matrix3(); let v0 = 0, i0 = 0, win = 0;
    L.forEach(([e, k, ge]) => {
      const P = ge.attributes.position, N = ge.attributes.normal, C = ge.attributes.color.array, M4 = ge.userData.C4, A = ge.attributes.aP.array, X = ge.index.array; nm.getNormalMatrix(e.m);
      for (let v = 0; v < P.count; v++) {
        const o = v0 + v, q = M4[v * 4 + 3], t = e.crown !== undefined ? 3 + e.crown : q >= 200 ? e.a : q >= 100 ? e.b : 0, f = t && t.isColor ? t : null;
        v3.fromBufferAttribute(P, v).applyMatrix4(e.m); p[o * 3] = v3.x; p[o * 3 + 1] = v3.y; p[o * 3 + 2] = v3.z;
        v3.fromBufferAttribute(N, v).applyMatrix3(nm).normalize(); n[o * 4] = Math.round(v3.x * 127); n[o * 4 + 1] = Math.round(v3.y * 127); n[o * 4 + 2] = Math.round(v3.z * 127);
        c[o * 3] = C[v * 3] * (f ? f.r : 1); c[o * 3 + 1] = C[v * 3 + 1] * (f ? f.g : 1); c[o * 3 + 2] = C[v * 3 + 2] * (f ? f.b : 1); w[o] = f ? 0 : t || 0; a[o] = k === 's' ? A[v] : k === 'l' ? 1.5 : 0;
      }
      for (let t = 0; t < X.length; t++) { if (k === 'g' && e.win) { if (t % 36 === 0) win++; a[v0 + X[t]] = -win; } I[i0 + t] = X[t] + v0; }
      v0 += P.count; i0 += X.length;
    });
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(p, 3)); g.setAttribute('normal', new T3.BufferAttribute(n, 4, true)); g.setAttribute('color', new T3.BufferAttribute(c, 3)); g.setAttribute('aP', new T3.BufferAttribute(a, 1)); g.setAttribute('aT', new T3.BufferAttribute(w, 1)); g.setIndex(new T3.BufferAttribute(I, 1)); g.computeBoundingSphere(); return g;
  }
  const shared = {};
  function typeGeo(key) {
    if (shared[key]) return shared[key];
    const A = modelOf(key), E = [], one = new T3.Vector3(1, 1, 1), sym = (q) => (q === 'A' ? 1 : q === 'B' ? 2 : new T3.Color(q)); let cr = 0;
    A.steps.forEach(([st, at, pn, x, y, z, raw, src, sc, ry]) => { if (!raw && st !== 'fund') E.push({ n: src || key, pn, m: stepM(x, y, z, sc, ry), a: 1, b: 2, win: 1 }); });
    A.props.forEach(([st, at, n, x, y, z, ry, sc, cl]) => { const L = parts(n, x, y, z, ry, sc, [], WHT), has = L.some((e) => e.mul), id = has ? cr++ : 0; if (st === 'fund') return; const a = cl.length ? sym(cl[0]) : 0, b = cl.length > 1 ? sym(cl[1]) : a; L.forEach((e) => E.push({ n: e.n, pn: e.pn, m: e.m, a, b, crown: e.mul ? id : undefined })); });
    // zaślepka do planu działki i siatki wysokości: sama bryła, nierysowana
    const s = markGeo(E, ['s']), g = markGeo(E, ['g', 'l']), body = grp(); if (s) body.add(new T3.Mesh(s, solid)); if (g) body.add(new T3.Mesh(g, glass)); body.userData.H = A.H;
    return (shared[key] = { s, g, body, H: A.H });
  }
  // dane jednej kopii: kolory, wylosowane drzewa, ziarno okien i napisy
  function copyOf(type, seed) {
    const key = 'b_' + shape(type, seed), A = modelOf(key); if (!A) return null;
    const d = describe(key, seed), st = d.ents.find((e) => e.win); let cr = 0, k = 1, last = null;
    d.ents.forEach((e) => { if (!e.mul || e.m === last) return; last = e.m; cr += CROWN.indexOf(e.mul) * k; k *= 4; });
    return { key, g: typeGeo(key), a: st ? st.tA : WHT, b: st ? st.tB : WHT, cr, sd: rng(seed + 77)(), signs: d.signs, H: A.H };
  }
  // robotnik jako kopie części: [nazwa, miejsce w postaci, geometria]
  const crewParts = () => (has('robotnik') ? AS.robotnik.parts.filter((q) => q.s).map((q) => { const I = new T3.Matrix4(); return { n: q.n, o: q.n === 'tool' ? partOf('robotnik', 'ar').o : q.o, g: markGeo([{ n: 'robotnik', pn: q.n, m: I, a: 1, b: 2 }], ['s']) }; }) : null);
  function fuse(ents, lit, noShadow) {
    const o = grp(), s = fuseGeo(ents, ['s']), g = fuseGeo(ents, ['g', 'l'], lit);
    if (s) { const m = new T3.Mesh(s, solid); m.castShadow = !noShadow; m.receiveShadow = true; o.add(m); } if (g) { const m = new T3.Mesh(g, glass); m.receiveShadow = true; o.add(m); } return o;
  }
  // [nazwa, x, y, z, obrót, skala, kolory] -> jedna bryła
  const kit = (L, noShadow) => fuse(L.flatMap((q) => parts(...q)), null, noShadow);
  // doklejenie części modelu do budowniczego G (jedna siatka na plac budowy)
  const _v3 = new T3.Vector3(), _n3 = new T3.Vector3();
  function put(g, n, pn, x, y, z, ry, sc, tint) {
    const ge = partGeo(n, pn, 's', tint); if (!ge) return;
    const P = ge.attributes.position.array, N = ge.attributes.normal.array, C = ge.attributes.color.array, I = ge.index.array, c = Math.cos(ry || 0), s = Math.sin(ry || 0), k = sc || 1;
    for (let t = 0; t < I.length; t++) {
      const i = I[t] * 3, px = P[i] * k, pz = P[i + 2] * k, nx = N[i], nz = N[i + 2];
      g.p.push(px * c + pz * s + x, P[i + 1] * k + y, -px * s + pz * c + z); g.n.push(nx * c + nz * s, N[i + 1], -nx * s + nz * c); g.c.push(C[i], C[i + 1], C[i + 2]); g.l.push(0);
    }
  }
  // słupek masztu powtórzony n razy jako jedna geometria
  function mastGeo(n) {
    const key = 'mast' + n; if (gcache[key]) return gcache[key];
    const b = partGeo('zuraw', 'seg', 's'), P = b.attributes.position.array, I = b.index.array, nv = P.length / 3;
    const pos = new Float32Array(P.length * n), nor = new Float32Array(P.length * n), co = new Float32Array(P.length * n), ap = new Float32Array(nv * n), idx = new Uint32Array(I.length * n);
    for (let k = 0; k < n; k++) {
      pos.set(P, k * P.length); nor.set(b.attributes.normal.array, k * P.length); co.set(b.attributes.color.array, k * P.length);
      for (let i = 0; i < nv; i++) pos[k * P.length + i * 3 + 1] += k * 2;
      for (let i = 0; i < I.length; i++) idx[k * I.length + i] = I[i] + k * nv;
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.BufferAttribute(pos, 3)); g.setAttribute('normal', new T3.BufferAttribute(nor, 3)); g.setAttribute('color', new T3.BufferAttribute(co, 3)); g.setAttribute('aP', new T3.BufferAttribute(ap, 1)); g.setIndex(new T3.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    return (gcache[key] = g);
  }
  const CARS = ['auto_sedan', 'auto_hatch', 'auto_kombi', 'auto_sedan', 'auto_hatch'];
  let carN = 0;
  function carB(c, kind) { const n = kind || CARS[carN++ % CARS.length]; return asset(n, { tint: [c] }); }
  function truckB(c, kind) { return asset('ciezarowka', { tint: [c], skip: kind === 'box' ? ['flat', 'load'] : ['box'] }); }
  function mixerB() {
    const r = asset('betoniarka', { tint: ['#e8541f'] }), P = r.userData.parts;
    P.drum.rotation.order = 'ZYX'; P.drum.rotation.z = -0.12;
    r.userData = { parts: P, d: P.drum, p: P.pump, t: 0, anim: (u, dt, on) => { if (on) { u.t += dt; u.d.rotation.x += dt * 1.6; u.p.rotation.y = Math.sin(u.t * 0.35) * 0.35; } } };
    return r;
  }
  function excavatorB() {
    const r = asset('koparka'), P = r.userData.parts;
    r.userData = { parts: P, top: P.top, boom: P.boom, arm: P.arm, bk: P.bk, t: Math.random() * 9 };
    r.userData.anim = (u, dt, on) => { if (on) u.t += dt; const p = (u.t * 0.32) % 1, e = (a, b) => T3.MathUtils.smoothstep(p, a, b); const dig = e(0, 0.22) - e(0.3, 0.45) + 0.35 * (e(0.55, 0.68) - e(0.75, 0.95)); u.top.rotation.y = (e(0.4, 0.58) - e(0.78, 0.98)) * 1.7; u.boom.rotation.z = 0.55 - dig * 0.85; u.arm.rotation.z = -1.5 + e(0, 0.18) * 0.5 - e(0.18, 0.34) * 0.75 + e(0.55, 0.95) * 0.25; u.bk.rotation.z = 0.5 - e(0.18, 0.34) * 1.2 + e(0.58, 0.7) * 1.2; };
    return r;
  }
  function craneB(H) {
    const r = grp(), n = Math.ceil(H / 2), y = 0.6 + n * 2;
    const base = asset('zuraw', { skip: ['seg', 'top', 'tro', 'load'] }); r.add(base);
    const mast = new T3.Mesh(mastGeo(n), solid); mast.position.y = 0.6; mast.castShadow = true; mast.receiveShadow = true; r.add(mast);
    const t = asset('zuraw', { skip: ['base', 'seg'] }); t.position.y = y; r.add(t);
    const P = t.userData.parts, top = t, tro = P.tro, load = P.load;
    const rope = new T3.Mesh(new T3.BoxGeometry(0.06, 1, 0.06), new T3.MeshBasicMaterial({ color: '#222' })); tro.add(rope);
    r.userData = { top, tro, rope, load, t: Math.random() * 20, H: y, tgt: 4, base0: 0, sweep: 2, anim: (u, dt, on) => { if (on) u.t += dt; const p = u.t * 0.16, s = T3.MathUtils.smoothstep; const c = p % 2; const go = s(c, 0.15, 0.75) - s(c, 1.15, 1.75); u.top.rotation.y = u.base0 + go * u.sweep; u.tro.position.x = 8 + go * 5 + 2 * Math.sin(p * 2.1); const low = Math.max(s(c, 0.85, 0.95) * (1 - s(c, 1.05, 1.15)), c < 0.1 ? 1 - s(c, 0, 0.1) : s(c, 1.85, 2)); const L = 3 + low * Math.max(2, u.H - u.tgt - 5); u.rope.scale.y = L; u.rope.position.y = -L / 2; u.load.position.y = -L; } };
    return r;
  }
  function personB(vest, hat, civ) {
    const r = asset(civ ? 'przechodzien' : 'robotnik', { tint: [vest, hat] }), P = r.userData.parts;
    r.userData = { al: P.al, ar: P.ar, ll: P.ll, lr: P.lr }; return r;
  }

  // ---------- składanie ----------
  const cache = {};
  // numer wyglądu od 100000 oznacza drugą bryłę tego samego typu
  const shape = (type, seed) => (seed >= 100000 && AS && AS['b_' + type + '_b'] ? type + '_b' : type);
  function building(type, seed) {
    const key = type + '|' + seed + '|' + (window.FD ? window.FD.cityName : ''); if (cache[key]) return cache[key];
    const b = new B(seed), sh = shape(type, seed), d = modelOf('b_' + sh) ? fromBlender(b, 'b_' + sh, seed) : MAKE[type](b); const r = { type, steps: b.steps.filter((s) => !s.s.empty || !s.g.empty), signs: b.signs, W: d.W, D: d.D, H: d.H, cx: d.cx || 0, deep: { garaz: 0.9, dom: 1.2, willa: 1.3, pawilon: 1.1, hala: 1.2, kamienica: 2, szkola: 1.6, blok: 2, szpital: 2.4, biurowiec: 2.6, wiezowiec: 3, przedszkole: 1.1, stacja: 1, remiza: 1.4, hotel: 2, market: 1.2, parking: 1.5, apartamentowiec: 2.4, galeria: 2.4, kampus: 2.8, rezydencja: 2.6, drapacz: 3.4, szeregowiec: 1.2, restauracja: 1.1, komisariat: 1.4, kosciol: 1.6, salon: 1.2, kino: 1.6, basen: 2, muzeum: 2, panorama: 3.2, finanse: 3.6, domek_a: 1, warsztat: 1.1, browar: 1.8, palmiarnia: 1.4, planetarium: 1.8, cieplownia: 2, filharmonia: 2.4, las: 3, skret: 3.4, blizniaki: 3.4, familok: 1.6, pensjonat: 1.8, oceanarium: 2.2 }[type] || (type.startsWith('t_') ? 3.4 : 0) };
    const ks = Object.keys(cache); if (ks.length > 14) delete cache[ks[0]];
    return (cache[key] = r);
  }
  function signMesh(s) { const m = sign(s.text, s.w, s.h, s.bg, s.fg); m.position.set(s.x, s.y, s.z); m.rotation.y = s.ry; return m; }
  // gotowy budynek jako dwie siatki
  function finished(type, seed) {
    if (modelOf('b_' + type)) {
      const d = describe('b_' + shape(type, seed), seed), r = fuse(d.ents.filter((e) => !e.raw && e.st !== 'fund'), winLit(seed));
      d.signs.forEach((q) => r.add(signMesh(q))); r.userData.H = d.meta.H; return r;
    }
    const b = building(type, seed), s = new G(), g = new G(); b.steps.forEach((x) => { if (x.raw) return; s.add(x.s); g.add(x.g); });
    const r = grp(); r.add(s.mesh()); if (!g.empty) { const m = g.mesh(glass, false); r.add(m); } b.signs.forEach((q) => r.add(signMesh(q))); r.userData.H = b.H; return r;
  }
  function scaffold(W, D, H) {
    if (has('rusztowanie')) {
      const L = [], lv = Math.max(1, Math.floor(H / 2)), run = (len, dist, ry) => { const n = Math.max(1, Math.round(len / 2.6)), k = len / n / 2.6, c = Math.cos(ry), s = Math.sin(ry); for (let i = 0; i < n; i++) for (let l = 0; l < lv; l++) { const u = -len / 2 + (i + 0.5) * len / n, x = u * c + dist * s, z = -u * s + dist * c; L.push(['rusztowanie', x, l * 2, z, ry, [k, 1, 1]]); if (i === 0 && ry === 0) L.push(['drabina', x + (l % 2 ? 0.6 : -0.6), l * 2, z - 0.2, ry, 1]); } };
      run(W + 2.6, D / 2 + 1.25, 0); run(W + 2.6, D / 2 + 1.25, Math.PI); run(D + 1.2, W / 2 + 1.25, Math.PI / 2); run(D + 1.2, W / 2 + 1.25, -Math.PI / 2); return kit(L);
    }
    const g = new G(), o = 1, w = W / 2 + o, d = D / 2 + o, lv = Math.max(1, Math.floor(H / 2)); const P = '#aab0b3';
    const run = (L, put) => { const n = Math.max(2, Math.round(L / 2.6)); for (let i = 0; i <= n; i++) { const u = -L / 2 + L * i / n; put(u, 0, 0.09, lv * 2 + 1, 0.09, P); put(u, 0, 0.09, lv * 2 + 1, 0.09, P, 0.8); } for (let l = 1; l <= lv; l++) { put(0, l * 2 - 0.1, L, 0.08, 0.8, WOOD, 0.4); put(0, l * 2 + 0.95, L, 0.06, 0.06, '#d8541f', 0.8); } };
    run(W + 2, (u, y, a, h, b, c, k) => { g.box(u, y, d - 0.4 + (k || 0), a, h, b, c); g.box(u, y, -d + 0.4 - (k || 0), a, h, b, c); });
    run(D + 2, (u, y, a, h, b, c, k) => { g.box(w - 0.4 + (k || 0), y, u, b, h, a, c); g.box(-w + 0.4 - (k || 0), y, u, b, h, a, c); });
    return g.mesh();
  }
  // ogrodzenie, kontener, toaleta, tablica
  function siteProps(R) {
    if (has('ogrodzenie')) {
      const L = [], e = 13.6, st = e * 2 / 12; for (let i = 0; i < 12; i++) { const u = -e + (i + 0.5) * st, c = [i % 4 === 1 ? '#e8541f' : '#d5d8d8']; L.push(['ogrodzenie', u, 0, -e, Math.PI, 1, c], ['ogrodzenie', -e, 0, u, -Math.PI / 2, 1, c], ['ogrodzenie', e, 0, u, Math.PI / 2, 1, c]); if (i < 8 || i > 9) L.push(['ogrodzenie', u, 0, e, 0, 1, c]); }
      L.push(['kontener', -10.6, 0, -11.7, Math.PI], ['toaleta', -6.6, 0, -12.2, Math.PI], ['pacholek', 4.2, 0, 12.4], ['pacholek', 6.4, 0, 12.6], ['pacholek', 8.6, 0, 12.4]);
      const r = kit(L), g = new G(); g.box(10.6, 0, 13.2, 0.12, 2.9, 0.12, '#8d9194'); g.box(12.9, 0, 13.2, 0.12, 2.9, 0.12, '#8d9194'); r.add(g.mesh()); return r;
    }
    const r = grp(), g = new G(), e = 13.6;
    for (let i = 0; i < 12; i++) { const u = -e + (i + 0.5) * e / 6; const p = (x, z, ry) => { const c = i % 4 === 1 ? '#e8541f' : '#d5d8d8'; if (ry) { g.box(x, 0.25, z, 0.05, 1.5, e / 6 - 0.1, c, { p: 3 }); g.box(x, 0, z - e / 12, 0.5, 0.25, 0.3, '#6d6f70'); } else { g.box(x, 0.25, z, e / 6 - 0.1, 1.5, 0.05, c, { p: 3 }); g.box(x - e / 12, 0, z, 0.3, 0.25, 0.5, '#6d6f70'); } }; p(u, -e, 0); p(-e, u, 1); p(e, u, 1); if (i < 8 || i > 9) p(u, e, 0); }
    if (has('kontener')) {
      put(g, 'kontener', 'body', -10.6, 0, -11.7, Math.PI); put(g, 'toaleta', 'body', -6.6, 0, -12.2, Math.PI);
      [[4.2, 12.4], [6.4, 12.6], [8.6, 12.4]].forEach(([x, z]) => put(g, 'pacholek', 'body', x, 0, z, 0));
    } else {
      g.box(-10.6, 0.15, -11.7, 4.8, 2.4, 2.3, '#2c6fb0', { p: 3 }); g.box(-11.6, 0.2, -10.5, 0.9, 2, 0.08, '#e9e7e0'); g.box(-9.7, 1, -10.5, 1.5, 1, 0.08, '#22313a'); g.box(-10.6, 2.55, -11.7, 4.9, 0.1, 2.4, '#e9e7e0');
      g.box(-6.6, 0, -12.2, 1.2, 2.3, 1.2, '#1f8f6a'); g.box(-6.6, 2.3, -12.2, 1.3, 0.15, 1.3, '#f2f2ea'); g.box(-6.6, 0.1, -11.58, 0.8, 1.9, 0.05, '#f2f2ea');
    }
    g.box(10.6, 0, 13.2, 0.12, 2.9, 0.12, '#8d9194'); g.box(12.9, 0, 13.2, 0.12, 2.9, 0.12, '#8d9194'); r.add(g.mesh()); return r;
  }
  // sterta materiału zależna od etapu
  function pile(stage, big) {
    if (has('zapas_stal')) {
      const L = [], row = (nm, k, z0, dz, x) => { for (let i = 0; i < k; i++) L.push([nm, (x || 10.5) + (i % 2) * 1.6, 0, z0 + Math.floor(i / 2) * dz, (i % 3) * 0.06]); };
      if (stage === 'ziemne' || stage === 'rozb') L.push(['zapas_ziemia', 11, 0, -1, 0.4]);
      if (stage === 'fund') L.push(['zapas_stal', 11.2, 0, -4], ['zapas_drewno', 11.2, 0, 3]);
      if (stage === 'konstr') { row('paleta', big ? 10 : 6, -7, 1.6); L.push(['zapas_drewno', 11.2, 0, big ? 5.4 : 2.6]); }
      if (stage === 'dach') { L.push(['zapas_drewno', 11.2, 0, -5]); row('zapas_dach', big ? 8 : 4, 0, 1.6); }
      if (stage === 'inst') { L.push(['zapas_rury', 11.2, 0, -5.5]); row('zapas_okna', big ? 6 : 4, -1.6, 1.8); }
      if (stage === 'wyk') row('zapas_wyk', big ? 8 : 5, -5, 1.6);
      return L.length ? kit(L) : null;
    }
    const g = new G(), R = rng(7), n = big ? 2 : 1;
    if (stage === 'ziemne' || stage === 'rozb') { g.blob(11, 0, -3, 2.4, '#7a5b3c', 0.75, R); g.blob(11.4, 0, 0.4, 1.8, '#86664a', 0.7, R); }
    if (stage === 'fund') { for (let i = 0; i < 9 * n; i++) g.box(11.4 - (i % 3) * 0.12, 0.1 + Math.floor(i / 3) * 0.12, -3, 0.08, 0.08, 6, '#7c4a35'); for (let i = 0; i < 6; i++) g.box(10.6 + (i % 2) * 0.1, i * 0.14, 3, 1.4, 0.12, 3, WOOD, { p: 2 }); }
    if (stage === 'konstr' && has('paleta')) for (let i = 0; i < 6 * n; i++) put(g, 'paleta', 'body', 10.4 + (i % 2) * 1.5, 0, -6 + Math.floor(i / 2) * 1.6, (i % 3) * 0.08);
    else if (stage === 'konstr') for (let i = 0; i < 6 * n; i++) { const x = 10.4 + (i % 2) * 1.7, z = -6 + Math.floor(i / 2) * 1.9; g.box(x, 0, z, 1.2, 0.14, 1.2, WOOD2); g.box(x, 0.14, z, 1.15, 1 + (i % 3) * 0.25, 1.15, shade(RAW, 0.9 + R() * 0.2), { p: 1 }); }
    if (stage === 'dach') { for (let i = 0; i < 14; i++) g.box(10.4 + (i % 5) * 0.28, Math.floor(i / 5) * 0.24, -3, 0.2, 0.2, 6, shade(WOOD, 0.9 + R() * 0.2)); for (let i = 0; i < 4; i++) g.box(10.8 + (i % 2) * 1.3, 0, 2 + Math.floor(i / 2) * 1.5, 1.1, 1, 1.1, '#8a4a30', { p: 2 }); }
    if (stage === 'inst') { g.cyl(11, 1, -4, 0.95, 0.95, 0.9, 14, '#2b2e30', 'x'); [-0.5, 0.5].forEach((x) => g.cyl(11 + x, 1, -4, 1.05, 1.05, 0.12, 14, WOOD, 'x')); for (let i = 0; i < 7; i++) g.cyl(10.4 + (i % 4) * 0.35, 0.18 + Math.floor(i / 4) * 0.3, 0.5, 0.15, 0.15, 4.6, 8, '#d8c9a8', 'z'); g.box(11, 0, 5, 0.2, 2, 2.6, '#c9dfe6'); }
    if (stage === 'wyk') { for (let i = 0; i < 5; i++) { g.box(10.4 + (i % 2) * 1.5, 0, -5 + Math.floor(i / 2) * 1.6, 1.2, 0.12, 1.2, WOOD2); g.box(10.4 + (i % 2) * 1.5, 0.12, -5 + Math.floor(i / 2) * 1.6, 1.1, 0.8 + (i % 3) * 0.3, 1.1, ['#f2f2ea', '#e2dfd6', '#f0d9a0'][i % 3], { p: 2 }); } for (let i = 0; i < 5; i++) g.cyl(10.5 + (i % 3) * 0.5, 0, 1.4 + Math.floor(i / 3) * 0.5, 0.2, 0.22, 0.4, 8, ['#f2f2ea', '#2c6fb0', '#e8541f'][i % 3]); }
    return g.empty ? null : g.mesh();
  }

  const B3 = has('koparka');
  window.Models = { G, B, rng, shade, solid, glass, U, sign, building, finished, signMesh, scaffold, siteProps, pile, RAW, CON, WOOD,
    excavator: B3 ? excavatorB : excavator, mixer: B3 ? mixerB : mixer, crane: B3 ? craneB : crane, truck: B3 ? truckB : truck, carMesh: B3 ? carB : carMesh, person: B3 ? personB : person,
    asset, partGeo, put, Bits, joined, copyOf, forget, unused, height, solidC, glassC, sheetMat, solidI, solidP, glassI, lightI, twin, signCanvas, crewParts, putM, kit, has, shape, lightMat, bus: () => asset('autobus', { tint: ['#d4213d'] }) };
})();

/* ZPie — «Пирог, который прожил четыре секунды». Праздничная комедия, 20 секунд.

   window.ZPie = { mount(canvas), draw(seconds), destroy() }

   Холст 1600×900, 2D, полностью прозрачный. Рисуется только полоса x < 710, правее
   не остаётся ни одной точки. Фон (стол, свечи) и меню справа добавляет интегратор.
   Одинаковый t всегда даёт одинаковый кадр: своих часов, случайности и обработчиков
   нет, перемотка и пауза работают в любую сторону. После 20 с финал держится.

     0–1,35      тарелка с пирогом въезжает слева, тормозит трением, докручивается
     1,35–6      журнальный кадр: пар, блики свечей
     6–12,99     пустые вилочки крадутся слева, сверху и снизу, одна робеет
     13–16,95    ограбление: семь кусков из восьми, всё быстрее
     16,95–20    последний кусок, две вежливые вилочки, столкновение, смущение

   Пирог, тарелка и вилки один раз считаются по карте высот: нормаль, тень, блик.
   Свет тёплый, слева сверху.                                                        */

(function () {
  'use strict';

  const W = 1600, H = 900, EDGE = 710, CX = 355, CY = 450, PLATE = 277.5, PIE = 197, SS = 1.5;
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
  const seg = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const back = k => 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
  const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';

  function dice(seed) {                                   // случайность с зерном
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      let r = Math.imul(seed ^ seed >>> 15, 1 | seed);
      r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r;
      return ((r ^ r >>> 14) >>> 0) / 4294967296;
    };
  }
  function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }

  /* Гладкий шум на решётке 64×64, значения −1…1. */
  function grain(seed) {
    const rnd = dice(seed), g = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) g[i] = rnd() * 2 - 1;
    return function (x, y) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = (j & 63) << 6, q = (j + 1 & 63) << 6, r = i & 63, s = i + 1 & 63;
      const m = g[p + r] + (g[p + s] - g[p + r]) * a, n = g[q + r] + (g[q + s] - g[q + r]) * a;
      return m + (n - m) * b;
    };
  }

  /* Свет: слева сверху, и половинный вектор для бликов при взгляде строго сверху. */
  const LX = -0.537, LY = -0.596, LZ = 0.596, HX = -0.301, HY = -0.334, HZ = 0.894;

  /* Палитра по опорным точкам: отражение металла, цвет корочки. */
  function ramp(keys, v) {
    if (v <= keys[0][0]) return keys[0];
    for (let i = 1; i < keys.length; i++) if (v < keys[i][0]) {
      const a = keys[i - 1], b = keys[i], k = (v - a[0]) / (b[0] - a[0]);
      return [0, mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k)];
    }
    return keys[keys.length - 1];
  }
  const SILVER = [[-1, 50, 40, 38], [-0.62, 88, 82, 86], [-0.3, 146, 150, 160], [-0.04, 196, 201, 210], [0.16, 236, 239, 244], [0.42, 255, 254, 248], [0.6, 240, 222, 194], [0.8, 180, 154, 124], [1, 112, 92, 78]];
  const GOLD = [[-1, 70, 38, 12], [-0.5, 138, 86, 28], [-0.05, 206, 150, 64], [0.3, 250, 214, 132], [0.55, 255, 246, 208], [0.8, 228, 170, 84], [1, 150, 96, 38]];
  const DOUGH = [[0, 252, 218, 156], [0.28, 242, 184, 100], [0.54, 220, 138, 54], [0.8, 172, 86, 30], [1, 110, 48, 20]];

  /* Мягкая тень силуэта: три прохода размытия, цвет почти чёрный, тёплый. */
  function shadowOf(src, w, h, blur) {
    const k = 0.5, pad = blur * 2.6, c = sheet((w + pad * 2) * k, (h + pad * 2) * k), q = c.getContext('2d', { willReadFrequently: true }), n = c.width, m = c.height;
    q.drawImage(src, pad * k, pad * k, w * k, h * k);
    const im = q.getImageData(0, 0, n, m), d = im.data, r = Math.max(1, Math.round(blur * k * 0.62));
    let A = new Float32Array(n * m), B = new Float32Array(n * m);
    for (let i = 0; i < A.length; i++) A[i] = d[i * 4 + 3];
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < m; y++) { let s = 0; for (let x = -r; x < n; x++) { if (x + r < n) s += A[y * n + x + r]; if (x - r - 1 >= 0) s -= A[y * n + x - r - 1]; if (x >= 0) B[y * n + x] = s / (r * 2 + 1); } }
      for (let x = 0; x < n; x++) { let s = 0; for (let y = -r; y < m; y++) { if (y + r < m) s += B[(y + r) * n + x]; if (y - r - 1 >= 0) s -= B[(y - r - 1) * n + x]; if (y >= 0) A[y * n + x] = s / (r * 2 + 1); } }
    }
    for (let i = 0; i < A.length; i++) { d[i * 4] = 16; d[i * 4 + 1] = 7; d[i * 4 + 2] = 4; d[i * 4 + 3] = A[i]; }
    q.putImageData(im, 0, 0);
    return { c, pad, w: w + pad * 2, h: h + pad * 2 };
  }

  /* ── Пирог ─────────────────────────────────────────────────────────────────
     Высоты в точках экрана: вишни в сиропе, переплетённые полоски теста, витой борт,
     восемь надрезов ножом. Возвращает картинку, живой блик свечи и места искорок.     */

  function bakePie() {
    const S = SS, R = PIE + 7, n = Math.ceil(R * 2 * S), c = n / 2, N1 = grain(11), N2 = grain(12), rnd = dice(5);
    const Z = new Float32Array(n * n), kind = new Uint8Array(n * n), edge = new Float32Array(n * n), cover = new Float32Array(n * n), fruit = new Float32Array(n * n), tone = new Float32Array(n * n), knife = new Float32Array(n * n);
    for (let j = -8; j <= 8; j++) for (let i = -7; i <= 7; i++) {
      const x = (i + (j & 1) / 2) * 27 + (rnd() - 0.5) * 9, y = j * 23.4 + (rnd() - 0.5) * 9, rr = 13 + rnd() * 3.4, base = 3.4 + rnd() * 3, hue = rnd(), da = rnd() * TAU, dx = x + Math.cos(da) * rr * 0.4, dy = y + Math.sin(da) * rr * 0.4;
      if (Math.hypot(x, y) > 170) continue;
      for (let Y = Math.floor((y - rr) * S + c); Y <= (y + rr) * S + c; Y++) for (let X = Math.floor((x - rr) * S + c); X <= (x + rr) * S + c; X++) {
        const u = (X + 0.5 - c) / S, v = (Y + 0.5 - c) / S, d = rr * rr - (u - x) * (u - x) - (v - y) * (v - y);
        if (d <= 0) continue;
        const z = base + Math.sqrt(d) * 0.74 - 2.2 * Math.exp(-((u - dx) * (u - dx) + (v - dy) * (v - dy)) / 6), o = Y * n + X;
        if (z > fruit[o]) { fruit[o] = z; tone[o] = hue; }
      }
    }
    const ca = Math.cos(-27 * RAD), sa = Math.sin(-27 * RAD), P = 47;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const px = (x + 0.5 - c) / S, py = (y + 0.5 - c) / S, r = Math.hypot(px, py);
      if (r > R) continue;
      const o = y * n + x, th = Math.atan2(py, px), lobe = 0.5 + 0.5 * Math.cos(33 * th + (r - 181) * 0.13 + 0.9 * N1(th * 3 + 9, 2.5));
      const out = PIE - 4 + 3.8 * lobe + 1.7 * N1(th * 5 + 20, 7.5), a = clamp((out - r) * S + 0.5, 0, 1);
      if (!a) continue;
      cover[o] = a;
      let z = 8.6 + 1.0 * N1(px * 0.05 + 30, py * 0.05 + 4), k = 0, e = 0;
      if (fruit[o] > z) { z = fruit[o]; k = 1; }
      const puff = step(0.34, 0.82, N2(px * 0.17 + 40, py * 0.17));                                // пузырьки печёного теста
      if (r < 178) {
        const u = px * ca - py * sa, v = px * sa + py * ca;
        for (let f = 0; f < 2; f++) {                       // две семьи полосок, одна через одну сверху
          const along = f ? v : u, cross = f ? u : v, q = Math.round(cross / P), w = 11.9 + 1.8 * N2(along * 0.026 + q * 7.7, q * 1.9 + f * 9), d = Math.abs(cross - q * P - 3.2 * N1(along * 0.019 + q * 5.3, q * 3.1 + f * 17)) / w;
          if (d >= 1) continue;
          const zz = 16 + (f ? -3.7 : 3.7) * Math.cos(Math.PI * (along / P + q)) + 7.8 * Math.sqrt(1 - Math.pow(d, 2.6)) + 0.9 * N2(along * 0.07 + q * 3, cross * 0.12) + 0.16 * N2(along * 0.4, cross * 0.5) + 1.1 * puff;
          if (zz > z) { z = zz; k = 2; e = d; }
        }
      }
      const m = Math.abs(r - 180.5) / (16.8 + 1.4 * N1(th * 4, 30));
      if (m < 1) { const zz = 27 * Math.sqrt(1 - m * m) * (0.66 + 0.34 * Math.pow(lobe, 0.55)) + 0.5 * N2(px * 0.2, py * 0.2) + 0.8 * puff; if (zz > z) { z = zz; k = 3; e = m; } }
      if (k < 2 && r > 176) { k = 3; e = 1; z = Math.min(z, 5); }
      const f = th / RAD - 22.5, cut = r * Math.abs(Math.sin((f - 45 * Math.round(f / 45)) * RAD));  // след ножа
      knife[o] = Math.max(0, 1 - cut / 2.8);
      Z[o] = z - 3.8 * Math.max(0, 1 - cut / 1.35); kind[o] = k; edge[o] = e;
    }
    // размытая высота — закрытость углублений
    const low = new Float32Array(n * n), tmp = new Float32Array(n * n), br = 9;
    for (let y = 0; y < n; y++) { let s = 0; for (let x = -br; x < n; x++) { if (x + br < n) s += Z[y * n + x + br]; if (x - br > 0) s -= Z[y * n + x - br - 1]; if (x >= 0) tmp[y * n + x] = s / (br * 2 + 1); } }
    for (let x = 0; x < n; x++) { let s = 0; for (let y = -br; y < n; y++) { if (y + br < n) s += tmp[(y + br) * n + x]; if (y - br > 0) s -= tmp[(y - br - 1) * n + x]; if (y >= 0) low[y * n + x] = s / (br * 2 + 1); } }

    const img = sheet(n, n), g = img.getContext('2d'), im = g.createImageData(n, n), D = im.data, shine = sheet(n, n), h = shine.getContext('2d'), sm = h.createImageData(n, n), E = sm.data;
    const slope = LZ / Math.hypot(LX, LY), ux = LX / Math.hypot(LX, LY), uy = LY / Math.hypot(LX, LY), best = {};
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const o = y * n + x;
      if (!cover[o]) continue;
      const px = (x + 0.5 - c) / S, py = (y + 0.5 - c) / S, z = Z[o], k = kind[o], e = edge[o];
      let nx = -(Z[o + 1] - Z[o - 1]) * S / 2, ny = -(Z[o + n] - Z[o - n]) * S / 2;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), nz = l; nx *= l; ny *= l;
      let hide = 0;
      for (let q = 1; q <= 11; q++) { const t = q * 2, X = x + ux * t * S | 0, Y = y + uy * t * S | 0; if (X < 0 || Y < 0 || X >= n || Y >= n) break; const v = Z[Y * n + X] - z - t * slope - 0.4; if (v > hide) hide = v; }
      const sun = 1 - clamp(hide * 0.24, 0, 0.78), ao = clamp(1.04 - (low[o] - z) * 0.05, 0.38, 1.07), dif = Math.max(0, nx * LX + ny * LY + nz * LZ) * sun, hv = Math.max(0, nx * HX + ny * HY + nz * HZ), h2 = Math.max(0, nx * -0.398 + ny * 0.138 + nz * 0.907);
      let R0, G0, B0, glow;
      if (k >= 2) {                                         // тесто: золотистое, на рёбрах и пузырьках темнее, сверху яичная глазурь
        let b = 0.40 + 0.18 * N1(px * 0.04 + 3, py * 0.04) + 0.11 * N2(px * 0.11, py * 0.11 + 8) + 0.24 * step(0.34, 0.82, N2(px * 0.17 + 40, py * 0.17)) + 0.035 * N1(px * 0.9, py * 0.9);
        b += k === 2 ? (z - 22) * 0.032 + 0.30 * Math.pow(e, 4) : 0.13 + 0.24 * Math.pow(e, 1.6) - 0.15 * (1 - e);
        const t = ramp(DOUGH, clamp(b - 0.34 * knife[o], 0, 1)), lit = (0.40 + 1.0 * dif) * ao, warm = clamp(dif * 1.7, 0, 1), gl = Math.pow(hv, 16) * 0.20 * sun + Math.pow(hv, 60) * 0.40 * sun;
        R0 = t[1] * lit + 255 * gl; G0 = t[2] * lit * (0.85 + 0.14 * warm) + 224 * gl; B0 = t[3] * lit * (0.70 + 0.28 * warm) + 168 * gl; glow = Math.pow(h2, 34) * 0.42 * ao;
      } else {                                              // вишня в сиропе: просвечивает с дальней от света стороны
        const v = k ? tone[o] : 0.45, lit = (0.38 + 0.94 * dif) * ao, thru = clamp(-(nx * LX + ny * LY) * 1.6, 0, 1) * (k ? 1 : 0.45) * ao, rim = Math.pow(1 - nz, 2) * 0.5 * ao;
        const gl = (Math.pow(hv, 110) * 1.35 + Math.pow(hv, 16) * 0.17) * sun + Math.pow(Math.max(0, nx * 0.34 - ny * 0.22 + nz * 0.914), 190) * 0.5 * ao;
        R0 = mix(146, 190, v) * lit * 1.14 + 214 * thru * 0.56 + 150 * rim + 255 * gl; G0 = mix(6, 18, v) * lit + 26 * thru * 0.5 + 24 * rim + 230 * gl; B0 = mix(24, 38, v) * lit + 28 * thru * 0.5 + 34 * rim + 212 * gl; glow = (Math.pow(h2, 120) + Math.pow(h2, 14) * 0.10) * ao;
        if (k && gl > 1 && !knife[o]) { const q = Math.round(px / 52) + ':' + Math.round(py / 52); if (!best[q] || best[q][2] < gl) best[q] = [px, py, gl]; }
      }
      // Сахарная пудра: облаками, держится на верхушках теста, на сиропе тает
      const veil = 1.05 * Math.exp(-((px + 50) * (px + 50) + (py + 60) * (py + 60)) / 5200) + 0.98 * Math.exp(-((px - 104) * (px - 104) + (py - 4) * (py - 4)) / 4200) + 0.85 * Math.exp(-((px + 34) * (px + 34) + (py - 112) * (py - 112)) / 3400);
      const w = step(0.16, 1.22, 0.10 + veil + 0.95 * (rnd() - 0.5) + 0.26 * N1(px * 0.05 + 7, py * 0.05) + 0.34 * N2(px * 0.42, py * 0.42)) * (k >= 2 ? 0.80 * clamp((z - 11) / 9, 0.2, 1) * clamp(nz * 1.7 - 0.55, 0, 1) : 0.20) * (1 - 0.7 * knife[o]), wh = 0.60 + 0.62 * dif;
      D[o * 4] = mix(R0, 254 * wh, w); D[o * 4 + 1] = mix(G0, 247 * wh, w); D[o * 4 + 2] = mix(B0, 236 * wh, w); D[o * 4 + 3] = 255 * cover[o];
      E[o * 4] = 255; E[o * 4 + 1] = 204; E[o * 4 + 2] = 136; E[o * 4 + 3] = 235 * Math.min(1, glow * (1 - w)) * cover[o];
    }
    g.putImageData(im, 0, 0); h.putImageData(sm, 0, 0);
    img.size = n / S;
    return { img, shine, sparks: Object.keys(best).sort().map(q => best[q]).filter((q, i) => i % 4 === 1) };
  }

  /* Кусок k: сектор 45°. Под ним толщина: сам пирог, притемнённый и сдвинутый вниз,
     на срезе — начинка с ягодами.                                                     */
  function sector(g, k, inset, r) {
    const a = k * 45 * RAD, h = 22.5 * RAD, d = inset / Math.sin(h), e = inset / r;
    g.beginPath(); g.moveTo(Math.cos(a) * d, Math.sin(a) * d); g.arc(0, 0, r, a - h + e, a + h - e); g.closePath();
  }
  function cutPie(pie) {
    const s = pie.size, list = [], rnd = dice(808), LAY = 9;
    for (let k = 0; k < 8; k++) {
      let x0 = 0, y0 = 0, x1 = 0, y1 = 0;
      for (let i = -6; i <= 6; i++) { const a = (k * 45 + i * 3.75) * RAD, x = Math.cos(a) * 205, y = Math.sin(a) * 205; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      x0 = Math.floor(x0 - 6); y0 = Math.floor(y0 - 6); x1 = x0 + 2 * Math.ceil((x1 + 8 - x0) / 2); y1 = y0 + 2 * Math.ceil((y1 + 16 - y0) / 2);
      const c = sheet((x1 - x0) * SS, (y1 - y0) * SS), g = c.getContext('2d');
      g.setTransform(SS, 0, 0, SS, -x0 * SS, -y0 * SS);
      for (let i = 0; i < LAY; i++) {
        const d = (LAY - i) * 1.02, v = i / (LAY - 1);
        g.save(); g.translate(d * 0.24, d); sector(g, k, 0.15, 206); g.clip(); g.drawImage(pie, -s / 2, -s / 2, s, s);
        g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(62,22,8,' + mix(0.70, 0.26, v).toFixed(3) + ')'; g.fillRect(-210, -210, 420, 420);
        if (i > 1 && i < LAY - 1) { sector(g, k, 0.15, 172); g.fillStyle = 'rgba(' + (mix(96, 172, v) | 0) + ',' + (mix(4, 16, v) | 0) + ',' + (mix(18, 38, v) | 0) + ',.84)'; g.fill(); }
        g.restore();
      }
      const a = k * 45 * RAD;
      g.save(); g.globalCompositeOperation = 'source-atop';
      [-1, 1].forEach(m => {                                 // ягоды на срезе
        const A = a + 22.5 * RAD * m;
        for (let q = 0; q < 11; q++) {
          const r = 20 + q * 13.6 + rnd() * 6, x = Math.cos(A) * r + 1.2, y = Math.sin(A) * r + 4.6 + rnd() * 1.4, h = rnd();
          g.fillStyle = 'rgb(' + (150 + h * 60 | 0) + ',' + (8 + h * 18 | 0) + ',' + (28 + h * 16 | 0) + ')'; g.beginPath(); g.ellipse(x, y, 5.6, 2.9, A, 0, TAU); g.fill();
          if (rnd() < 0.6) { g.fillStyle = 'rgba(255,190,176,' + (0.25 + 0.45 * rnd()).toFixed(2) + ')'; g.beginPath(); g.ellipse(x - 2.4 + rnd() * 2, y - 1.1, 0.8 + rnd() * 1.4, 0.6, A, 0, TAU); g.fill(); }
        }
      });
      g.restore();
      g.save(); sector(g, k, 0.15, 206); g.clip(); g.drawImage(pie, -s / 2, -s / 2, s, s); g.restore();
      list.push({ c, x: x0, y: y0, w: x1 - x0, h: y1 - y0, sh: shadowOf(c, x1 - x0, y1 - y0, 7), mid: a });
    }
    return list;
  }


  /* ── Тарелка ───────────────────────────────────────────────────────────── */

  function bakePlate() {
    const S = SS, n = Math.ceil(282 * 2 * S), c = n / 2, img = sheet(n, n), g = img.getContext('2d'), im = g.createImageData(n, n), D = im.data, N = grain(3);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const px = (x + 0.5 - c) / S, py = (y + 0.5 - c) / S, r = Math.hypot(px, py), a = clamp((PLATE - r) * S + 0.5, 0, 1);
      if (!a) continue;
      const cx = px / (r || 1), cy = py / (r || 1), o = (y * n + x) * 4, t = clamp((r - 264) / 13.5, 0, 1);
      const dh = r < 184 ? 0 : r < 216 ? 0.43 * Math.sin((r - 184) / 32 * Math.PI) : r < 264 ? 0.11 : 0.11 * (1 - t) - 1.8 * t * t;
      let nx = -dh * cx, ny = -dh * cy, nz = 1;
      const l = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= l; ny *= l; nz *= l;
      const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), hv = Math.max(0, nx * HX + ny * HY + nz * HZ);
      let lit = 0.50 + 0.66 * dif - 0.05 * step(206, 184, r) * step(150, 184, r) - (px + py) * 0.00022 + 0.008 * N(px * 0.03, py * 0.03); const gl = Math.pow(hv, 46) * 0.22;
      if (lit > 0.96) lit = 0.96 + (lit - 0.96) * 0.35;
      let R0 = 250 * lit + 255 * gl, G0 = 243 * lit + 244 * gl, B0 = 230 * lit + 222 * gl;
      [[270.8, 3.9], [259.6, 2]].forEach(q => {            // двойной золотой кант
        const v = (r - q[0]) / q[1];
        if (v > -1.25 && v < 1.25) {
          const m = clamp((1 - Math.abs(v)) * q[1] * S + 0.5, 0, 1), th = Math.atan2(py, px), s = v * 0.8 * (cx * -0.67 + cy * -0.743) + 0.24 * Math.sin(th * 5 + 0.7) + 0.13 * Math.sin(th * 11 + 2) + 0.22, w = ramp(GOLD, s);
          R0 = mix(R0, w[1], m); G0 = mix(G0, w[2], m); B0 = mix(B0, w[3], m);
        }
      });
      D[o] = R0; D[o + 1] = G0; D[o + 2] = B0; D[o + 3] = 255 * a;
    }
    g.putImageData(im, 0, 0);
    return img;
  }

  /* Кобальтовая роспись по борту: лоза, цветы, завитки «қошқар мүйіз», кружево. */
  function bakePattern() {
    const n = Math.ceil(282 * 2 * SS), c = sheet(n, n), g = c.getContext('2d');
    g.translate(n / 2, n / 2); g.scale(SS, SS); g.lineCap = 'round'; g.lineJoin = 'round';
    const deep = 'rgb(17,36,120)', mid = 'rgb(44,76,176)', pale = 'rgba(122,154,224,.8)';
    const ring = (r, w, col) => { g.beginPath(); g.arc(0, 0, r, 0, TAU); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
    const dot = (x, y, r, col) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = col; g.fill(); };
    const petal = (x, y, l, w, a, c0, c1) => { g.save(); g.translate(x, y); g.rotate(a); const q = g.createLinearGradient(0, -w * 0.6, l, w * 0.7); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.22, -w, l * 0.82, -w, l, 0); g.bezierCurveTo(l * 0.82, w, l * 0.22, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(12,26,92,.6)'; g.lineWidth = 0.55; g.stroke(); g.restore(); };
    ring(254.4, 1.5, deep); ring(251.6, 0.7, mid); ring(217, 1.5, deep); ring(220, 0.7, mid);
    for (let i = 0; i < 80; i++) { g.save(); g.rotate(i * TAU / 80); g.beginPath(); g.arc(0, -220, 5.6, Math.PI, 0); g.strokeStyle = mid; g.lineWidth = 0.9; g.stroke(); dot(0, -223, 1, deep); dot(8.65, -249, 0.9, mid); g.restore(); }
    [[3, pale], [1.5, deep]].forEach(s => { g.beginPath(); for (let i = 0; i <= 320; i++) { const a = i / 320 * TAU, r = 236.5 + 7.6 * Math.sin(8 * a + 0.4); i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.strokeStyle = s[1]; g.lineWidth = s[0]; g.stroke(); });
    for (let k = 0; k < 16; k++) {
      g.save(); g.rotate(k * TAU / 16); g.translate(0, -236.5);
      if (k % 2) {
        g.strokeStyle = deep; g.lineWidth = 2.5;
        [-1, 1].forEach(m => { g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(m * 1, 0, m * 4, -11, m * 13, -10); g.bezierCurveTo(m * 22, -8, m * 21, 5, m * 13, 4); g.bezierCurveTo(m * 8, 3, m * 9, -4, m * 13.5, -3); g.stroke(); petal(m * 21, 5, 11, 3.2, m > 0 ? 0.35 : Math.PI - 0.35, deep, pale); });
        petal(0, -3, 12, 4, -Math.PI / 2, deep, pale); dot(0, 13, 2.2, deep); dot(-6, 9.5, 1.2, mid); dot(6, 9.5, 1.2, mid);
      } else {
        for (let i = 0; i < 8; i++) petal(Math.cos(i * TAU / 8) * 2.6, Math.sin(i * TAU / 8) * 2.6, 11.6, 4.5, i * TAU / 8, deep, i % 2 ? 'rgb(150,178,238)' : 'rgb(92,124,212)');
        dot(0, 0, 3.5, 'rgb(238,242,255)'); dot(0, 0, 2.1, deep);
        [-1, 1].forEach(m => { petal(m * 15, 4, 17, 4.4, m > 0 ? 0.5 : Math.PI - 0.5, mid, pale); petal(m * 15, -4, 15, 4, m > 0 ? -0.55 : Math.PI + 0.55, deep, pale); dot(m * 33, -9, 1.5, deep); dot(m * 36, 9, 1.3, mid); });
      }
      g.restore();
    }
    return c;
  }

  /* Ёлка для отражений: ветки короткими мазками, гирлянда, звезда. */
  function paintTree() {
    const big = sheet(240, 336), q = big.getContext('2d'), rnd = dice(24), lamps = [], half = v => 8 + 98 * v;
    q.lineCap = 'round';
    for (let i = 0; i < 1300; i++) {
      const v = Math.pow(rnd(), 0.7), s = rnd() * 2 - 1, w = half(v) * (0.58 + 0.42 * (v * 6 % 1)), x = 120 + s * w, y = 36 + v * 262 + Math.abs(s) * w * 0.20, l = 8 + rnd() * 12;
      q.strokeStyle = 'rgba(' + (12 + rnd() * 34 | 0) + ',' + (66 + rnd() * 60 | 0) + ',' + (46 + rnd() * 36 | 0) + ',.8)'; q.lineWidth = 3 + rnd() * 3.5; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.sign(s) * l * 0.8, y + l * 0.6); q.stroke();
    }
    const spot = (x, y, r, col) => { const z = q.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, 'rgb(255,250,230)'); z.addColorStop(0.3, rgba(col, 0.95)); z.addColorStop(1, rgba(col, 0)); q.fillStyle = z; q.fillRect(x - r, y - r, r * 2, r * 2); };
    for (let j = 0; j < 7; j++) for (let i = 0, m = 2 + (j * 0.75 | 0); i < m; i++) {
      const v = (j + 0.9) / 7.4, e = (i + 0.5 * (j & 1) + 0.25) / (m + 0.25) * 2 - 1, x = 120 + e * half(v) * 0.84, y = 40 + v * 262 - (1 - e * e) * 8, red = (i + j) % 3 === 0;
      spot(x, y, 15, red ? [255, 96, 78] : [255, 196, 96]); lamps.push([x / 240, y / 336, red]);
    }
    spot(120, 24, 24, [255, 214, 120]);
    const tiny = sheet(60, 84), h = tiny.getContext('2d', { willReadFrequently: true }); h.imageSmoothingQuality = 'high'; h.drawImage(big, 0, 0, 60, 84);
    return { d: h.getImageData(0, 0, 60, 84).data, lamps };
  }

  /* Блики глазури и отражение ёлки: на борту оно вытянуто вдоль дуги, на дне — целиком. */
  const RIM = { a0: -45, a1: 1, r0: 213, r1: 267 }, WELL = { x: 4, y: -6, w: 216, h: 300, turn: -0.22 };
  const onRim = (u, v) => { const a = mix(RIM.a0, RIM.a1, v) * RAD, r = mix(RIM.r0, RIM.r1, u); return [Math.cos(a) * r, Math.sin(a) * r]; };
  const onWell = (u, v) => { const x = (u - 0.5) * WELL.w, y = (v - 0.5) * WELL.h, c = Math.cos(WELL.turn), s = Math.sin(WELL.turn); return [WELL.x + x * c - y * s, WELL.y + x * s + y * c]; };
  function bakeGloss(tree) {
    const S = SS, n = Math.ceil(282 * 2 * S), c = n / 2, img = sheet(n, n), g = img.getContext('2d'), im = g.createImageData(n, n), D = im.data, T = tree.d, q = [0, 0, 0, 0], cw = Math.cos(WELL.turn), sw = Math.sin(WELL.turn);
    const tap = (u, v) => {                                  // мягкая выборка, цвет умножен на прозрачность
      q[0] = q[1] = q[2] = q[3] = 0;
      if (u < 0 || v < 0 || u > 1 || v > 1) return q;
      const x = clamp(u * 60 - 0.5, 0, 58.999), y = clamp(v * 84 - 0.5, 0, 82.999), i = x | 0, j = y | 0, a = x - i, b = y - j;
      for (let m = 0; m < 4; m++) { const o = ((j + (m >> 1)) * 60 + i + (m & 1)) * 4, w = (m & 1 ? a : 1 - a) * (m >> 1 ? b : 1 - b) * T[o + 3] / 255; q[0] += T[o] * w; q[1] += T[o + 1] * w; q[2] += T[o + 2] * w; q[3] += w; }
      return q;
    };
    const band = (r, d, r0, hw, sr, a0, a1, sa) => step(hw + sr, hw, Math.abs(r - r0)) * step(a0 - sa, a0 + sa, d) * step(a1 + sa, a1 - sa, d);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const px = (x + 0.5 - c) / S, py = (y + 0.5 - c) / S, r = Math.hypot(px, py);
      if (r > 269) continue;
      let R0 = 0, G0 = 0, B0 = 0, A = 0;
      const put = (cr, cg, cb, a) => { R0 = R0 * (1 - a) + cr * a; G0 = G0 * (1 - a) + cg * a; B0 = B0 * (1 - a) + cb * a; A = A * (1 - a) + a; }, tr = k => { R0 = R0 * (1 - q[3] * k) + q[0] * k; G0 = G0 * (1 - q[3] * k) + q[1] * k; B0 = B0 * (1 - q[3] * k) + q[2] * k; A = A * (1 - q[3] * k) + q[3] * k; };
      if (r < 200) {
        const f = step(196, 160, r), X = px - WELL.x, Y = py - WELL.y;
        tap((X * cw + Y * sw) / WELL.w + 0.5, (-X * sw + Y * cw) / WELL.h + 0.5); if (q[3]) tr(0.37 * f);
      } else {
        const d = Math.atan2(py, px) / RAD, v = band(r, d, 240, 20, 9, -52, 10, 7);
        if (v) put(255, 246, 232, 0.34 * v);
        tap((r - RIM.r0) / (RIM.r1 - RIM.r0), (d - RIM.a0) / (RIM.a1 - RIM.a0)); if (q[3]) tr(0.74);
        const w = 0.66 * band(r, d, 240, 7, 7, -165, -131, 3) + 0.60 * band(r, d, 240, 7, 7, -126, -112, 3) + 0.20 * band(r, d, 243, 4, 6, 146, 172, 6);
        if (w) put(255, 250, 238, w);
      }
      if (A > 0.003) { const o = (y * n + x) * 4; D[o] = R0 / A; D[o + 1] = G0 / A; D[o + 2] = B0 / A; D[o + 3] = 255 * A; }
    }
    g.putImageData(im, 0, 0);
    return img;
  }


  /* ── Серебряная вилочка ────────────────────────────────────────────────────
     Локально: черенок в x = 0, концы зубцов в x = 340. Отражение считается под тот
     угол, с которого вилка входит в кадр, поэтому свет у всех общий.                  */

  const FORK = 340, FORK_H = 46;
  function bakeFork(angle) {
    const S = SS, w = Math.ceil((FORK + 6) * S), h = Math.ceil(FORK_H * S), c = sheet(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), D = im.data;
    const lx = -0.67 * Math.cos(angle) - 0.743 * Math.sin(angle), ly = 0.67 * Math.sin(angle) - 0.743 * Math.cos(angle);
    const half = x => x < 14 ? 12.8 * Math.sqrt(Math.max(0, 1 - (14 - x) * (14 - x) / 196)) : x < 200 ? mix(12.8, 4.3, Math.pow((x - 14) / 186, 0.74)) : x < 214 ? 4.3 + 2.4 * Math.exp(-(x - 207) * (x - 207) / 12) : x < 254 ? mix(4.3, 17.6, soft(212, 254, x)) : 17.6;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) / S, y = (j + 0.5) / S - FORK_H / 2;
      let a, nx = 0, ny = 0;
      if (x < 268) {
        const q = half(x), v = y / (q || 1);
        a = (q - Math.abs(y)) * S + 0.5;
        if (x > 261) for (const s of [-9.6, 0, 9.6]) { const o = 1.9 * Math.sqrt(Math.max(0, 1 - Math.pow((268 - x) / 7, 2))); a = Math.min(a, (Math.abs(y - s) - o) * S + 0.5); }
        if (a <= 0) continue;
        if (x < 214) {
          ny = Math.sign(v) * Math.pow(Math.abs(v), 1.7) * 0.92;
          if (x < 14) nx = -(14 - x) / 14 * 0.8;
          const b = Math.abs(y) - (q - 3.3);                                                    // гравированный ободок
          if (x > 8 && x < 178) ny += Math.sign(y) * -b * Math.exp(-b * b * 1.3) * 1.5;
          if (x > 16 && x < 104 && Math.abs(y) < q - 4.4) { const f = step(16, 26, x) * step(104, 84, x), u = x * 0.21, s = Math.sin(u) * 3.1 * (q / 12); ny += 0.62 * f * Math.sin((y - s) * 1.5) * Math.exp(-Math.pow((y - s) / 3, 2)); nx += 0.34 * f * Math.cos(u * 2 + y * 0.5); }
        } else { ny = -v * 0.5 * step(214, 246, x) + Math.sign(v) * Math.pow(Math.abs(v), 6) * 0.95; nx = 0.28 * Math.sin((x - 214) / 54 * Math.PI); }
      } else {
        const k = (x - 268) / 72; a = -1;
        for (const s of [-14.5, -4.85, 4.85, 14.5]) { const m = s * (1 - 0.05 * k * k), t = 2.95 * (1 - 0.5 * k * k) * (x > 334 ? Math.sqrt(Math.max(0, 1 - Math.pow((x - 334) / 6, 2))) : 1), e = (t - Math.abs(y - m)) * S + 0.5; if (e > a) { a = e; ny = (y - m) / (t || 1) * 0.84; } }
        if (a <= 0) continue;
        nx = -0.42 * k;
      }
      const t = nx * lx * 1.1 + ny * ly * 1.1 - 0.17 + 0.13 * Math.sin(x * 0.046 + 1.1) + 0.05 * Math.sin(x * 0.13 + y * 0.12), p = ramp(SILVER, clamp(t * 1.08, -1, 1)), o = (j * w + i) * 4;
      D[o] = p[1]; D[o + 1] = p[2]; D[o + 2] = p[3]; D[o + 3] = 255 * clamp(a, 0, 1);
    }
    g.putImageData(im, 0, 0);
    const blush = sheet(w, h), q = blush.getContext('2d'), l = q.createLinearGradient(200 * S, 0, 300 * S, 0);
    l.addColorStop(0, 'rgba(255,120,116,0)'); l.addColorStop(0.45, 'rgba(255,120,116,.34)'); l.addColorStop(1, 'rgba(255,130,120,0)'); q.fillStyle = l; q.fillRect(0, 0, w, h);
    for (const s of [-1, 1]) { const x = 245 * S, y = (FORK_H / 2 + s * 9.2) * S, z = q.createRadialGradient(x, y, 0, x, y, 11 * S); z.addColorStop(0, 'rgba(255,92,108,.80)'); z.addColorStop(0.45, 'rgba(255,104,114,.52)'); z.addColorStop(1, 'rgba(255,120,124,0)'); q.fillStyle = z; q.fillRect(0, 0, w, h); }
    q.globalCompositeOperation = 'destination-in'; q.drawImage(c, 0, 0);
    return { c, blush, sh: shadowOf(c, w / S, FORK_H, 5) };
  }


  /* ── Крошки, капли, свет ───────────────────────────────────────────────── */

  /* Крошка корочки или капля джема: маленькая карта высот под тем же светом. */
  const LUMP = 44;
  function bakeLump(seed, jam) {
    const n = LUMP, c = sheet(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), D = im.data, N = grain(seed), Z = new Float32Array(n * n), A = new Float32Array(n * n), R = 16.5;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x + 0.5 - n / 2) / R, v = (y + 0.5 - n / 2) / R, r = Math.hypot(u, v), cx = u / r, cy = v / r;
      const lim = jam ? 0.98 + 0.16 * N(cx * 1.2 + 9, cy * 1.2 + 4) : 0.84 + 0.34 * N(cx * 1.5 + 9, cy * 1.5 + 4) + 0.07 * N(cx * 3.6 + 30, cy * 3.6), q = r / lim, o = y * n + x;
      A[o] = clamp((1 - q) * lim * R + 0.5, 0, 1);
      if (q < 1) Z[o] = jam ? 8 * Math.sqrt(1 - q * q) : 6.5 * Math.pow(1 - q * q, 0.44) + 2.2 * N(u * 1.6 + 3, v * 1.6) + 0.9 * N(u * 3.8, v * 3.8 + 8);
    }
    for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
      const o = y * n + x; if (!A[o]) continue;
      let nx = -(Z[o + 1] - Z[o - 1]) / 2, ny = -(Z[o + n] - Z[o - n]) / 2; const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), nz = l; nx *= l; ny *= l;
      const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), hv = Math.max(0, nx * HX + ny * HY + nz * HZ), u = x / 9, v = y / 9, red = jam || (seed % 4 === 0 && N(u + 5, v + 2) > 0.22);
      if (red) { const lit = 0.40 + 0.9 * dif, th = clamp(-(nx * LX + ny * LY) * 1.6, 0, 1), gl = Math.pow(hv, 60) * 1.25 + Math.pow(hv, 12) * 0.14; D[o * 4] = 172 * lit + 120 * th + 255 * gl; D[o * 4 + 1] = 12 * lit + 14 * th + 232 * gl; D[o * 4 + 2] = 32 * lit + 16 * th + 216 * gl; }
      else { const t = ramp(DOUGH, clamp(0.26 + 0.30 * N(u + 11, v) + 0.12 * N(u * 3, v * 3), 0, 1)), lit = (0.50 + 0.76 * dif) * (0.78 + 0.22 * Math.min(1, Z[o] / 6)), gl = Math.pow(hv, 26) * 0.06; D[o * 4] = t[1] * lit + 255 * gl; D[o * 4 + 1] = t[2] * lit + 226 * gl; D[o * 4 + 2] = t[3] * lit + 176 * gl; }
      D[o * 4 + 3] = 255 * A[o];
    }
    g.putImageData(im, 0, 0);
    return { c, sh: shadowOf(c, n, n, 6) };
  }

  /* Положить крошку: size — поперечник в точках экрана, lift — высота полёта. */
  function crumb(g, s, x, y, size, turn, lift, a) {
    const u = size / 32, w = LUMP * u, p = s.sh;
    g.globalAlpha = 0.70 * a * (1 - Math.min(0.6, lift * 0.02));
    g.drawImage(p.c, x - p.w * u / 2 + 0.8 + size * 0.10 + lift * 0.45, y - p.h * u / 2 + 1 + size * 0.14 + lift * 0.6, p.w * u, p.h * u);
    g.globalAlpha = a;
    g.translate(x, y); g.rotate(turn); g.drawImage(s.c, -w / 2, -w / 2, w, w); g.rotate(-turn); g.translate(-x, -y);
  }

  /* Что остаётся на дне: лужицы джема с хвостами туда, куда тянули кусок, и крошки. */
  function bakeMess() {
    const S = SS, n = 400 * S, c = n / 2, img = sheet(n, n), g = img.getContext('2d'), im = g.createImageData(n, n), D = im.data, F = new Float32Array(n * n), T = new Float32Array(n * n), N = grain(41), rnd = dice(1312), spots = [];
    const ball = (x, y, r, amp) => {
      const R = r * 2.1 + 3;
      for (let Y = Math.max(0, (y - R) * S + c | 0); Y <= Math.min(n - 1, (y + R) * S + c); Y++) for (let X = Math.max(0, (x - R) * S + c | 0); X <= Math.min(n - 1, (x + R) * S + c); X++) {
        const px = (X - c) / S, py = (Y - c) / S, u = px - x + 2.2 * N(px * 0.085, py * 0.085), v = py - y + 2.2 * N(px * 0.085 + 23, py * 0.085 + 9);
        F[Y * n + X] += amp * Math.exp(-(u * u + v * v) / (r * r));
      }
    };
    CREW.forEach((f, i) => {
      const m = f.k * 45, ox = -Math.cos(f.a * RAD), oy = -Math.sin(f.a * RAD), at = (r, o) => [Math.cos((m + o) * RAD) * r, Math.sin((m + o) * RAD) * r];
      for (let b = 0; b < 2 + (i % 2); b++) {
        const p = at(44 + rnd() * 100, (rnd() - 0.5) * 24), r = b ? 4.5 + rnd() * 3.5 : 9 + rnd() * 5.5, len = 3 + (rnd() * 6 | 0);
        ball(p[0], p[1], r, 1.15); ball(p[0] + (rnd() - 0.5) * r * 1.7, p[1] + (rnd() - 0.5) * r * 1.7, r * 0.6, 0.95);
        for (let q = 1; q <= len; q++) ball(p[0] + ox * q * r * 0.42, p[1] + oy * q * r * 0.42, r * Math.max(0.17, 0.60 - 0.07 * q), 0.95 - 0.05 * q);
      }
      for (let b = 0; b < 6; b++) { const p = at(30 + rnd() * 140, (rnd() - 0.5) * 36); ball(p[0], p[1], 1.7 + rnd() * 2.2, 1.1); }
      for (let b = 0; b < 26; b++) { const p = at(18 + 158 * Math.sqrt(rnd()), (rnd() - 0.5) * 42); spots.push([p[0], p[1], b < 1 ? 11 + rnd() * 4 : b < 6 ? 5.5 + rnd() * 3.5 : 1.8 + rnd() * 2.4, rnd() * 12 | 0, rnd() - 0.5]); }
    });
    for (let i = 0; i < T.length; i++) if (F[i] > 0.42) T[i] = 7.5 * Math.pow(Math.min(1.6, (F[i] - 0.42) / 1.05), 0.66);
    for (let y = 4; y < n - 1; y++) for (let x = 4; x < n - 1; x++) {
      const o = y * n + x, f = F[o], sh = step(0.36, 0.56, F[o - 4 * n - 3]);
      if (f < 0.14 && !sh) continue;
      const px = (x - c) / S, py = (y - c) / S, core = step(0.39, 0.47, f), film = 0.40 * step(0.13, 0.42, f) * (0.7 + 0.3 * N(px * 0.5, py * 0.5));
      let nx = -(T[o + 1] - T[o - 1]) * S / 2, ny = -(T[o + n] - T[o - n]) * S / 2; const l = 1 / Math.sqrt(nx * nx + ny * ny + 1), nz = l; nx *= l; ny *= l;
      const dif = Math.max(0, nx * LX + ny * LY + nz * LZ), hv = Math.max(0, nx * HX + ny * HY + nz * HZ), th = clamp(-(nx * LX + ny * LY) * 1.5, 0, 1), deep = clamp((f - 0.42) / 0.9, 0, 1), lit = 0.46 + 0.86 * dif, gl = Math.pow(hv, 48) * 1.15 * step(0.03, 0.09, 1 - nz) + Math.pow(hv, 9) * 0.10;
      const R0 = mix(206, 138, deep) * lit + 120 * th + 255 * gl, G0 = mix(28, 6, deep) * lit + 18 * th + 232 * gl, B0 = mix(44, 24, deep) * lit + 18 * th + 216 * gl;
      let A = 0.36 * sh, r0 = 40 * A, g0 = 12 * A, b0 = 9 * A;
      r0 = r0 * (1 - film) + 200 * film; g0 = g0 * (1 - film) + 36 * film; b0 = b0 * (1 - film) + 50 * film; A = A * (1 - film) + film;
      r0 = r0 * (1 - core) + Math.min(255, R0) * core; g0 = g0 * (1 - core) + Math.min(255, G0) * core; b0 = b0 * (1 - core) + Math.min(255, B0) * core; A = A * (1 - core) + core;
      D[o * 4] = r0 / A; D[o * 4 + 1] = g0 / A; D[o * 4 + 2] = b0 / A; D[o * 4 + 3] = 255 * A;
    }
    g.putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high'; g.translate(c, c); g.scale(S, S);
    spots.sort((p, q) => p[2] - q[2]).forEach(p => { if (p[2] < 4 || F[Math.round(p[1] * S + c) * n + Math.round(p[0] * S + c)] < 0.2) crumb(g, art.crumbs[p[3]], p[0], p[1], p[2], p[4], 0, 1); });
    return img;
  }

  function halo(c0) { const c = sheet(64, 64), g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, rgba(c0, 1)); q.addColorStop(0.3, rgba(c0, 0.55)); q.addColorStop(0.65, rgba(c0, 0.14)); q.addColorStop(1, rgba(c0, 0)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return c; }

  /* ── Постановка ────────────────────────────────────────────────────────── */

  /* Кто какой кусок берёт. Углы: 0° вправо, 90° вниз. Кусок 0 (справа) останется.
     a — куда смотрит вилка, bow — изгиб пути, out — путь до края экрана с куском.     */
  const CREW = [
    { k: 4, a: 3,    bow: 30,  t0: 6.0,  t1: 12.25, n: 8, far: 216, out: 450 },          // слева, на цыпочках
    { k: 6, a: 84,   bow: -70, t0: 6.55, t1: 12.35, n: 7, far: 314, out: 560 },          // сверху, оглядывается
    { k: 2, a: -98,  bow: 84,  t0: 7.2,  t1: 12.3,  n: 6, far: 318, out: 530 },          // снизу, по дуге
    { k: 5, a: 50,   bow: -60, t0: 7.9,  t1: 12.4,  n: 5, far: 402, out: 690 },          // из левого верхнего угла
    { k: 3, a: -46,  bow: 48,  shy: true, far: 372, out: 650 },                          // робкая, слева снизу
    { k: 7, a: 106,  dash: true, far: 370, out: 570 }, { k: 1, a: -106, dash: true, far: 370, out: 570 }
  ];
  const GRAB = [13, 13.75, 14.42, 15, 15.5, 15.94, 16.33], LONG = [1.10, 0.98, 0.86, 0.76, 0.69, 0.64, 0.62];
  const HOVER = 40, GRIP = 112;

  /* Шаги на цыпочках: движение и замирание. */
  function stride(u, n) { const q = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(q)); return (i + soft(0, 0.6, q - i)) / n; }

  function shyWay(t) {
    if (t < 8.5) return 0.62 * stride(seg(6.35, 8.5, t), 4);
    if (t < 8.95) return 0.62;
    if (t < 9.7) return mix(0.62, 0.14, soft(8.95, 9.7, t));                              // отступила
    if (t < 10.55) return 0.14 + 0.07 * Math.sin(seg(9.95, 10.55, t) * Math.PI);          // выглянула
    return mix(0.14, 1, stride(seg(10.55, 12.42, t), 5));                                 // догнала темп
  }

  /* Поза вилки i: концы зубцов x, y, угол, высота над столом z, доля увода q, несёт ли кусок. */
  function pose(i, t, p) {
    const F = CREW[i], g0 = GRAB[i], u = (t - g0) / LONG[i], ang = F.a * RAD, dx = Math.cos(ang), dy = Math.sin(ang), m = F.k * 45 * RAD, gx = CX + Math.cos(m) * GRIP, gy = CY + Math.sin(m) * GRIP;
    p.on = false; p.carry = false; p.q = 0; p.blush = 0; p.dx = dx; p.dy = dy; p.gx = gx; p.gy = gy; p.swing = 0;
    if (u >= 1) return p;
    if (u >= 0) {                                                                         // поднять точно, потом тянуть всё быстрее
      const up = back(seg(0, 0.34, u)), q = seg(0.24, 1, u), run = Math.pow(q, 2.1) * F.out, sway = Math.sin(u * 10) * 0.10 * (1 - q * 0.6);
      p.on = p.carry = true; p.z = up; p.q = q; p.swing = -sway; p.x = gx - dx * run; p.y = gy - dy * run; p.a = ang + sway * 0.35;
      return p;
    }
    const dive = seg(-0.30, -0.02, t - g0), push = dive * dive;
    let way, wob = 0, lift = 0;
    if (F.dash) { if (t < g0 - 0.8) return p; way = 1 - Math.pow(1 - seg(g0 - 0.8, g0 - 0.26, t), 2.4); }
    else if (F.shy) { if (t < 6.3) return p; way = shyWay(t); wob = 0.035 * Math.sin(t * 21) * step(8.45, 8.7, t) * step(9.9, 9.5, t); }
    else {
      if (t < F.t0) return p;
      way = stride(seg(F.t0, F.t1, t), F.n);
      const f = seg(F.t0, F.t1, t) * F.n % 1; lift = f < 0.6 ? Math.sin(f / 0.6 * Math.PI) * 0.35 : 0;
      if (i === 1) wob = 0.11 * Math.sin(t * 2.6) * step(0.98, 0.7, way) * step(0.05, 0.25, way);   // оглядывается
    }
    const itch = !F.dash && t > 12.3 ? step(12.3, 13, t) * 1.1 * Math.sin(t * 17 + i * 2) : 0;       // нетерпение
    const gap = HOVER * (1 - push) + itch, back0 = F.far * (1 - way), side = (F.bow || 0) * Math.sin(way * Math.PI);
    p.on = true; p.x = gx - dx * (gap + back0) - dy * side; p.y = gy - dy * (gap + back0) + dx * side;
    p.a = ang + wob + (F.bow || 0) * 0.0042 * Math.cos(way * Math.PI) * step(1, 0.75, way);
    p.z = (1 + lift) * (1 - push);
    return p;
  }

  /* Две вежливые вилочки над последним куском. d — сколько до точки встречи. Поворот
     идёт вокруг конца черенка: столкнулись, отскочили, отвернулись, кивают друг другу. */
  const MEET = 18.2;
  function polite(j, t, p) {
    p.on = t > 17.02 + j * 0.09; p.carry = false; p.blush = 0; p.q = 0;
    if (!p.on) return p;
    const s = j ? -1 : 1, a = t - MEET, T = t - j * 0.09 * step(MEET, 17.3, t);
    let d, kick = 0, look = 0;
    if (a < 0) d = T < 17.78 ? mix(500, 112, 1 - Math.pow(1 - seg(17.02, 17.78, T), 2.6)) : mix(112, 5, Math.pow(seg(17.92, MEET, t), 2));
    else {
      const c = t < 19.12 ? 0 : (t - 19.12) % 3.6, nod = Math.sin(seg(j * 0.3, 0.5 + j * 0.3, c) * Math.PI);          // «нет-нет, прошу вас»
      d = 5 + 120 * (1 - Math.exp(-8.5 * a)) + 15 * Math.exp(-3.4 * a) * Math.sin(a * 12) - 17 * nod;
      kick = 0.27 * Math.exp(-3 * a) * Math.sin(a * 13);
      look = 0.17 * soft(0.32, 0.9, a) * (1 - 0.8 * nod);
      p.blush = step(0.06, 0.6, a) * (0.88 + 0.10 * Math.sin(t * 2.4 + j));
    }
    const h = 103 * s * RAD + kick * s, x = 470 + (j ? 5 : -5) - Math.cos(h) * (d + FORK), y = CY - 2 - Math.sin(h) * (d + FORK);
    p.a = h + look * s; p.x = x + Math.cos(p.a) * FORK; p.y = y + Math.sin(p.a) * FORK;
    p.z = a < 0 ? mix(1, 0.7, seg(17.9, MEET, t)) : mix(0.7, 1, step(0, 0.3, a));
    return p;
  }

  /* Крошки и капли, которые срываются с кусков. Полёт — функция времени, а не счётчик. */
  function buildDebris() {
    const rnd = dice(1695), list = [], p = {};
    for (let i = 0; i < 7; i++) for (let c = 0; c < 28; c++) {
      const drop = c > 23, born = GRAB[i] + LONG[i] * (0.05 + 0.68 * Math.pow(rnd(), 1.2)); pose(i, born, p);
      const r = rnd() * 72, a = rnd() * TAU, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, go = 14 + rnd() * 62;
      const X = x - p.dx * go + (rnd() - 0.5) * 44, Y = y - p.dy * go + (rnd() - 0.5) * 44, far = Math.hypot(X - CX, Y - CY), own = (Math.round(Math.atan2(Y - CY, X - CX) / RAD / 45) + 8) % 8;
      const d = { born, x, y, X, Y, plate: far < PLATE, fly: 0.24 + rnd() * 0.18, h: 14 + rnd() * 16, size: drop ? 3.4 + rnd() * 5 : c < 2 ? 9 + rnd() * 5 : c < 9 ? 5 + rnd() * 3.5 : 1.8 + rnd() * 2.6, k: rnd() * 12 | 0, turn: rnd() - 0.5, spin: (rnd() - 0.5) * 9, drop };
      if (X < 8 || X > 640 || Y < 8 || Y > 892) continue;
      if (far < 204 && (own === 0 || CREW.findIndex(f => f.k === own) > i)) continue;       // не на чужой ещё целый кусок
      list.push(d);
    }
    return list;
  }

  /* Толчок тарелки, когда выдёргивают кусок: затухающая пружина. */
  function jolt(t, out) {
    let x = 0, y = 0, a = 0;
    for (let i = 0; i < 7; i++) { const u = t - GRAB[i] - 0.05; if (u > 0 && u < 1.4) { const w = Math.exp(-u * 7.5) * Math.sin(u * 21) * (1.7 + i * 0.42), r = CREW[i].a * RAD; x -= Math.cos(r) * w; y -= Math.sin(r) * w; a += (i % 2 ? 1 : -1) * w * 0.0011; } }
    out.x = x; out.y = y; out.a = a;
    return out;
  }

  /* ── Кадр ──────────────────────────────────────────────────────────────── */

  let g = null, art = null, target = null;
  const P = {}, J = {};

  function shade(s, x, y, a, turn, zoom) {                        // мягкая тень спрайта s, левый верх в x, y
    g.globalAlpha = a;
    if (turn || zoom) { g.save(); g.scale(zoom || 1, zoom || 1); g.drawImage(s.c, x - s.pad, y - s.pad, s.w, s.h); g.restore(); } else g.drawImage(s.c, x - s.pad, y - s.pad, s.w, s.h);
  }

  /* Тень тарелки на столе: плотное касание и широкая полутень вниз-вправо. */
  function tableShadow(g) {
    const z = g.createRadialGradient(13, 18, 236, 13, 18, 312); z.addColorStop(0, 'rgba(12,5,3,.74)'); z.addColorStop(0.42, 'rgba(12,5,3,.50)'); z.addColorStop(0.72, 'rgba(12,5,3,.18)'); z.addColorStop(1, 'rgba(12,5,3,0)');
    g.fillStyle = z; g.fillRect(-306, -302, 636, 640);
    const q = g.createRadialGradient(4, 6, 266, 4, 6, 289); q.addColorStop(0, 'rgba(8,3,2,.72)'); q.addColorStop(1, 'rgba(8,3,2,0)');
    g.fillStyle = q; g.fillRect(-290, -290, 590, 590);
  }

  function putFork(p, f) {                                        // вилка с тенью; высота z раздвигает тень и чуть увеличивает
    const z = p.z, zoom = 1 + 0.045 * z, hide = p.carry ? 24 : 24 * step(0.42, 0.02, z), len = FORK - hide, k = zoom;
    g.save(); g.translate(p.x + 5 + 11 * z, p.y + 7 + 15 * z); g.rotate(p.a); g.scale(k, k); shade(f.sh, -FORK, -FORK_H / 2, 0.56 - 0.13 * Math.min(1.3, z)); g.restore();
    g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.scale(k, k); g.globalAlpha = 1;
    if (hide > 1) { g.fillStyle = 'rgba(52,8,8,' + (0.62 * hide / 24).toFixed(3) + ')'; for (const s of [-14.5, -4.85, 4.85, 14.5]) { g.beginPath(); g.ellipse(-hide + 1, s, 4.4, 3.6, 0, 0, TAU); g.fill(); } }
    g.drawImage(f.c, 0, 0, len * SS, f.c.height, -FORK, -FORK_H / 2, len, FORK_H);
    if (p.blush > 0.01) { g.globalAlpha = p.blush; g.drawImage(f.blush, -FORK, -FORK_H / 2, f.c.width / SS, FORK_H); }
    g.restore();
  }

  function drawCarried(i, p, t) {                                 // кусок на вилке: выше — тень дальше и мягче
    const s = art.slices[CREW[i].k], z = Math.max(0, p.z), ox = p.gx - CX, oy = p.gy - CY, zoom = 1 + 0.10 * z + 0.05 * p.q;
    g.save(); g.translate(p.x + 6 + 17 * z, p.y + 9 + 23 * z); g.rotate(p.swing); g.scale(zoom, zoom); shade(s.sh, s.x - ox, s.y - oy, 0.60 - 0.18 * z); g.restore();
    // Тянется сироп: нити лопаются в первые мгновения
    const u = (t - GRAB[i]) / LONG[i];
    if (u < 0.36) {
      const k = 1 - u / 0.36; g.lineCap = 'round';
      for (let q = 0; q < 8; q++) { const m = s.mid + (q % 2 ? 1 : -1) * 22.5 * RAD, r = 46 + (q >> 1) * 33 + q * 3, bx = CX + Math.cos(m) * r, by = CY + Math.sin(m) * r, tx = p.x + (Math.cos(m) * r - ox) * zoom, ty = p.y + (Math.sin(m) * r - oy) * zoom; g.globalAlpha = 0.85 * k; g.strokeStyle = 'rgb(150,10,30)'; g.lineWidth = 0.6 + 3 * k * k; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo((bx + tx) / 2 + 2, (by + ty) / 2 + 3, tx, ty); g.stroke(); }
      g.lineCap = 'butt';
    }
    g.save(); g.translate(p.x, p.y); g.rotate(p.swing); g.scale(zoom, zoom); g.globalAlpha = 1; g.drawImage(s.c, s.x - ox, s.y - oy, s.w, s.h); g.restore();
  }

  function drawDebris(t, air) {
    for (const d of art.debris) {
      const a = (t - d.born) / d.fly;
      if (a < 0 || (a < 1.6) !== air) continue;
      let x = d.X, y = d.Y, h = 0, turn = d.turn, size = d.size;
      if (a < 1) { x = mix(d.x, d.X, a); y = mix(d.y, d.Y, a); h = d.h * (1 - a * a); turn += d.spin * (a - 1); if (d.drop) size *= 0.62; }
      else if (a < 1.6) { if (d.drop) size *= mix(0.8, 1, back(seg(1, 1.5, a))); else h = 4.5 * Math.sin((a - 1) / 0.6 * Math.PI); }
      if (d.plate && a >= 1) { x += J.x; y += J.y; }
      crumb(g, (d.drop ? art.drops : art.crumbs)[d.drop ? d.k % 5 : d.k], x, y, size * (1 + h * 0.012), turn, h, 1);
    }
  }

  /* Завитки пара: каждый — пучок шёлковых нитей, которые расходятся складками и
     закручиваются на конце. Направление нити задано углом, поэтому линия гладкая.      */
  const FADE = [[0, 0.68, 1], [0.68, 0.80, 0.68], [0.80, 0.91, 0.38], [0.91, 1, 0.15]];
  function drawSteam(t, power, cx, cy, size, shift) {
    if (power < 0.01) return;
    const n = 34, X = [], Y = [];
    g.lineCap = 'butt'; g.lineJoin = 'round';
    for (let w = 0; w < 5; w++) {
      const life = 5 + w * 0.45, T = t + shift + w * 2.3, turn = Math.floor(T / life), q = T / life - turn, h = turn * 2.4 + w * 1.7, side = (w + turn) & 1 ? 1 : -1, a = Math.pow(Math.sin(q * Math.PI), 1.2) * power;
      if (a < 0.01) continue;
      const L = (430 + 85 * Math.sin(h * 3.1)) * size, x0 = cx + (Math.sin(h * 1.9) * 118) * size, y0 = cy + (4 + 46 * Math.cos(h * 2.7) - 104 * q) * size, z = g.createLinearGradient(0, y0, 0, y0 - L * 0.95), col = v => 'rgba(255,250,241,' + (v * a).toFixed(4) + ')';
      z.addColorStop(0, col(0)); z.addColorStop(0.20, col(0.16)); z.addColorStop(0.66, col(0.25)); z.addColorStop(1, col(0));
      g.strokeStyle = z;
      for (let s = 0; s < 13; s++) {
        const e = s / 6 - 1; let x = x0 + e * 7 * size, y = y0;
        X[0] = x; Y[0] = y;
        for (let i = 1; i <= n; i++) {
          const v = i / n, b = -Math.PI / 2 + (0.45 + 0.55 * v) * 0.82 * Math.sin(5.3 * v + h - t * 0.8 + e * 0.55 * v) + side * (5.2 + e * 0.8) * Math.pow(v, 3.3);
          x += Math.cos(b) * L / n; y += Math.sin(b) * L / n; X[i] = x; Y[i] = y;
        }
        g.lineWidth = (s === 6 ? 17 : 2.4 + 3.2 * (1 - Math.abs(e))) * size;
        const jog = (s * 5 % 13) / 13 * 0.06 - 0.03;
        for (const f of FADE) {
          const i0 = f[0] ? Math.round((f[0] + jog) * n) : 0, i1 = f[1] < 1 ? Math.round((f[1] + jog) * n) : n;
          g.globalAlpha = f[2] * (s === 6 ? 0.55 : 1); g.beginPath(); g.moveTo(X[i0], Y[i0]);
          for (let i = i0 + 1; i <= i1; i++) g.lineTo(X[i], Y[i]);
          g.stroke();
        }
      }
    }
    g.globalAlpha = 1;
  }

  /* Тёплые искорки: золото канта и настоящие блики вишен. */
  const GOLDS = [[-128, 271, 0], [-96, 271, 1.9], [-151, 260, 3.1], [-62, 271, 4.4], [150, 271, 2.6], [104, 271, 5.2]];
  function glint(x, y, r, a) {
    if (a < 0.02) return;
    g.globalAlpha = a * 0.75; g.drawImage(art.warm, x - r * 1.5, y - r * 1.5, r * 3, r * 3);
    g.globalAlpha = a; g.fillStyle = 'rgb(255,244,214)'; g.beginPath();
    for (let i = 0; i < 8; i++) { const w = i * TAU / 8 + 0.2, q = i % 2 ? r * 0.09 : i % 4 ? r * 0.55 : r; g.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q); }
    g.fill();
  }

  function frame(t) {
    // Скольжение с трением: скорость падает равномерно, вращение гаснет позже
    const k = 1 - seg(0, 1.2, t), s = 1 - seg(0, 1.35, t), px = CX - 700 * k * k, turn = -36 * RAD * s * s, robbed = t >= GRAB[0];
    const flick = clamp(0.5 + 0.5 * Math.sin(t * 2.3) * Math.sin(t * 1.37 + 1) + 0.12 * Math.sin(t * 9.1), 0, 1), flick2 = 0.5 + 0.5 * Math.sin(t * 1.7 + 2) * Math.sin(t * 0.93);
    jolt(t, J);

    g.save(); g.translate(px + J.x, CY + J.y); g.globalAlpha = 1;
    if (turn) {                                                   // узор крутится, свет и отражения стоят на месте
      tableShadow(g); g.drawImage(art.plate, -282, -282, 564, 564);
      g.rotate(turn); g.drawImage(art.pattern, -282, -282, 564, 564); g.rotate(-turn);
      g.drawImage(art.gloss, -282, -282, 564, 564);
    } else g.drawImage(art.still, -320, -320);
    if (robbed) { g.rotate(J.a); g.drawImage(art.mess, -200, -200, 400, 400); }
    g.restore();
    if (robbed) drawDebris(t, false);

    g.save(); g.translate(px + J.x, CY + J.y); g.rotate(turn + J.a); g.globalAlpha = 1;
    if (!robbed) { if (turn) g.drawImage(art.whole, -230, -230, 460, 460); else g.drawImage(art.whole1, -230, -230); }
    else {
      const rest = art.order.filter(i => !CREW.some((F, m) => F.k === i && t >= GRAB[m]));
      for (const i of rest) { const c = art.slices[i]; shade(c.sh, c.x + 6, c.y + 9, 0.60); }
      for (const i of rest) {
        const c = art.slices[i], a = t - MEET; g.globalAlpha = 1;
        if (i === 0 && a > 0) { g.save(); g.translate(GRIP, 0); g.rotate(0.036 * Math.exp(-3.6 * a) * Math.sin(a * 15)); g.translate(-GRIP, 0); g.drawImage(c.c, c.x, c.y, c.w, c.h); g.restore(); } else g.drawImage(c.c, c.x, c.y, c.w, c.h);
      }
    }
    // Дыхание свечей: блики на вишнях и глазури, тёплый отсвет на тарелке
    const live = (0.16 + 0.5 * flick2) * step(0.9, 1.8, t);
    g.globalCompositeOperation = 'lighter';
    if (t < 13) { g.globalAlpha = live * step(13, 12.4, t); if (g.globalAlpha > 0.01) g.drawImage(art.shine, -230, -230, 460, 460); }
    else if (t > 16.95) { g.globalAlpha = live * step(16.95, 17.8, t); if (g.globalAlpha > 0.01) g.drawImage(art.shineLast, -230, -230, 460, 460); }
    g.rotate(-turn - J.a); g.globalAlpha = 0.10 + 0.07 * flick; g.drawImage(art.candle, -282, -282);
    g.globalCompositeOperation = 'source-over'; g.restore();

    // Огоньки ёлки в отражении: на борту всегда, на дне — когда пирог унесли
    const deep = step(16.6, 17.7, t), ox = px + J.x, oy = CY + J.y;
    for (let i = 0; i < art.lamps.length; i++) {
      const L = art.lamps[i], v = Math.pow(0.5 + 0.5 * Math.sin(t * (1.1 + i % 3 * 0.35) + i * 2.1), 3), c = L.red ? art.rose : art.warm;
      g.globalAlpha = 0.75 * v; g.drawImage(c, ox + L.rim[0] - 6, oy + L.rim[1] - 6, 12, 12);
      if (deep > 0.01 && L.open) { g.globalAlpha = 0.50 * v * deep; g.drawImage(c, ox + L.well[0] - 12, oy + L.well[1] - 12, 24, 24); }
    }
    const cosy = step(1.2, 2, t) * mix(1, 0.45, step(5.6, 7, t));
    for (const q of GOLDS) { const w = q[0] * RAD, v = Math.pow(Math.max(0, Math.sin(t * 0.9 + q[2])), 14); glint(ox + Math.cos(w) * q[1], oy + Math.sin(w) * q[1], 9 + 9 * v, v * cosy * 0.9); }
    if (t < 13) art.sparks.forEach((q, i) => { const v = Math.pow(Math.max(0, Math.sin(t * 0.8 + i * 2.4)), 18); glint(ox + q[0], oy + q[1], 6 + 8 * v, v * cosy * 0.85 * step(13, 12.5, t)); });

    // Вилки: сначала ждущие, потом те, что уже уносят
    if (t > 5.9 && t < 17) {
      for (let i = 0; i < 7; i++) if (pose(i, t, P).on && !P.carry) putFork(P, art.forks[i]);
      drawDebris(t, true);
      for (let i = 0; i < 7; i++) if (pose(i, t, P).on && P.carry) { drawCarried(i, P, t); putFork(P, art.forks[i]); }
    } else if (t >= 17) {
      drawDebris(t, true);
      for (let j = 0; j < 2; j++) if (polite(j, t, P).on) putFork(P, art.forks[7 + j]);
      const a = t - MEET;
      if (a >= 0 && a < 0.42) {                                    // «дзынь» без звука
        const u = a / 0.42; glint(470, CY, 13 + 9 * u, 0.9 * (1 - u));
        g.globalAlpha = 0.85 * (1 - u); g.strokeStyle = 'rgb(255,214,132)'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath();
        for (let i = 0; i < 8; i++) { const w = i * TAU / 8 + 0.39, r = 24 + 20 * Math.sqrt(u); g.moveTo(470 + Math.cos(w) * r, CY + Math.sin(w) * r); g.lineTo(470 + Math.cos(w) * (r + 11), CY + Math.sin(w) * (r + 11)); }
        g.stroke(); g.lineCap = 'butt';
      }
    }

    drawSteam(t, step(1.1, 2.4, t) * mix(1, 0.55, step(5.8, 7.4, t)) * step(13.6, 12.7, t), px, CY, 1, 0);
    drawSteam(t, 0.85 * step(16.95, 18, t), CX + 118, CY + 4, 0.52, 1.1);
    g.globalAlpha = 1;
  }

  function prepare() {
    const a = art = {}, comp = (n, k) => { const c = sheet(n * k, n * k), q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.translate(n * k / 2, n * k / 2); q.scale(k, k); return [c, q]; };
    a.crumbs = []; for (let i = 0; i < 12; i++) a.crumbs.push(bakeLump(60 + i, false));
    a.drops = []; for (let i = 0; i < 5; i++) a.drops.push(bakeLump(90 + i, true));
    const tree = paintTree(), pie = bakePie();
    a.plate = bakePlate(); a.pattern = bakePattern(); a.gloss = bakeGloss(tree); a.sparks = pie.sparks;
    a.lamps = tree.lamps.map(l => { const well = onWell(l[0], l[1]), r = Math.hypot(well[0], well[1]), w = Math.atan2(well[1], well[0]) / RAD; return { red: l[2], rim: onRim(l[0], l[1]), well, open: r < 165 && (r < 1 || Math.abs(w) > 30) }; });
    { const [c, q] = comp(640, 1); tableShadow(q); [a.plate, a.pattern, a.gloss].forEach(i => q.drawImage(i, -282, -282, 564, 564)); a.still = c; }
    a.slices = cutPie(pie.img);
    a.order = [6, 5, 7, 4, 0, 3, 1, 2];                             // сверху вниз: толщину закрывает нижний сосед
    [SS, 1].forEach(k => { const [c, q] = comp(460, k); q.globalAlpha = 0.60; a.order.forEach(i => { const s = a.slices[i]; q.drawImage(s.sh.c, s.x + 6 - s.sh.pad, s.y + 9 - s.sh.pad, s.sh.w, s.sh.h); }); q.globalAlpha = 1; a.order.forEach(i => { const s = a.slices[i]; q.drawImage(s.c, s.x, s.y, s.w, s.h); }); a[k === 1 ? 'whole1' : 'whole'] = c; });
    { const s = pie.img.size; [[a, 'shine'], [a, 'shineLast']].forEach((w, i) => { const [c, q] = comp(460, SS); if (i) { sector(q, 0, 0.5, 206); q.clip(); } q.drawImage(pie.shine, -s / 2, -s / 2, s, s); w[0][w[1]] = c; }); }
    a.warm = halo([255, 178, 92]); a.rose = halo([255, 92, 74]);
    { const [c, q] = comp(564, 1); q.beginPath(); q.arc(0, 0, PLATE - 1, 0, TAU); q.clip(); q.drawImage(a.warm, -470, -500, 700, 700); a.candle = c; }
    a.mess = bakeMess();
    a.forks = CREW.map(F => bakeFork(F.a * RAD)).concat([103, -103].map(d => bakeFork(d * RAD)));
    a.debris = buildDebris();
  }

  window.ZPie = {
    mount(canvas) { target = canvas.getContext('2d'); if (!art) prepare(); },
    draw(seconds) {
      if (!target || !art) return;
      const c = target.canvas, t = clamp(+seconds || 0, 0, 1e6);
      g = target; g.save();
      try {
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowColor = 'transparent';
        if ('filter' in g) g.filter = 'none';
        g.clearRect(0, 0, c.width, c.height);
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);
        g.beginPath(); g.rect(0, 0, EDGE, H); g.clip();
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        frame(t);
      } finally { g.restore(); g = null; }
    },
    destroy() { if (target) { target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.clearRect(0, 0, target.canvas.width, target.canvas.height); target.restore(); } art = null; target = null; }
  };
})();

/* ZCurtain — «Первое место». Большой театральный занавес, 12 секунд.

   window.ZCurtain = { mount(canvas), draw(seconds), destroy() }

   Холст 1600×900, 2D. Одинаковый t всегда даёт одинаковый кадр: своих часов,
   случайности и обработчиков нет, перемотка и пауза работают в любую сторону.

     0–8        занавес закрыт сплошь. Два прожектора ищут друг друга по складкам,
                за тканью кто-то ходит, волны бегут по бархату
     7,1–8      свет сошёлся на узле с кистями, всё замерло, кисти дрожат
     8,0        последний закрытый кадр, на нём можно ждать сколько угодно
     8–9,5      ткань рвётся от центра к краям, за ней чистая прозрачность
                (8,72 — открыты центральные 68 %, 9,5 — по краям не больше 4 %)
     10–12      драпировки гаснут и уходят за край, с 12,0 холст пустой

   Зона титров x 290–1310, y 240–660 темнее краёв. Букв и цифр в сцене нет.

   Как устроено. Ткань — поверхность: складки заданы картой высот, волны и инерция
   посчитаны в mount как висящее полотно с натяжением от собственного веса и записаны
   покадрово. На каждый кадр освещение считается по нормалям в координатах ткани,
   затем раскладывается по экрану попиксельно. Кисти — маятники на той же опоре.    */

(function () {
  'use strict';

  const W = 1600, H = 900, MID = 800, TAU = Math.PI * 2, OPEN = 8, END = 12;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
  const f32 = n => new Float32Array(n);
  const rgba = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  function sheet(w, h, read) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', read ? { willReadFrequently: true } : undefined); return g; }

  function dice(seed) {                                   // случайность с зерном
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      let r = Math.imul(seed ^ seed >>> 15, 1 | seed);
      r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r;
      return ((r ^ r >>> 14) >>> 0) / 4294967296;
    };
  }

  /* Кубический сплайн с непрерывным ускорением: по нему ходят прожекторы. */
  function spline(x, y) {
    const n = x.length, m = new Array(n).fill(0), u = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) { const s = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p; u[i] = (6 * ((y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1])) / (x[i + 1] - x[i - 1]) - s * u[i - 1]) / p; }
    m[n - 1] = 0; for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
    return v => { v = clamp(v, x[0], x[n - 1]); let i = 0; while (i < n - 2 && v > x[i + 1]) i++; const h = x[i + 1] - x[i], a = (x[i + 1] - v) / h, b = 1 - a; return a * y[i] + b * y[i + 1] + ((a * a * a - a) * m[i] + (b * b * b - b) * m[i + 1]) * h * h / 6; };
  }

  /* Палитры: тон 0…1 → цвет. Рубин, тот же бархат под бронзовым светом, золотая нить. */
  const RUBY = [[0, 7, 1, 4], [0.10, 19, 2, 8], [0.22, 46, 4, 15], [0.36, 84, 6, 24], [0.50, 126, 11, 34], [0.64, 166, 21, 45], [0.78, 202, 45, 60], [0.90, 228, 90, 82], [1, 244, 146, 114]];
  const BRONZE = [[0, 8, 1, 3], [0.10, 21, 3, 7], [0.22, 50, 6, 13], [0.36, 92, 12, 21], [0.50, 138, 22, 30], [0.64, 180, 44, 40], [0.78, 212, 84, 54], [0.90, 234, 136, 82], [1, 247, 184, 124]];
  const GOLD = [[0, 14, 4, 3], [0.15, 44, 17, 9], [0.35, 106, 52, 23], [0.55, 168, 98, 42], [0.72, 214, 146, 70], [0.88, 242, 196, 114], [1, 252, 226, 168]];
  function ramp(keys, v) {
    for (let i = 1; i < keys.length; i++) if (v <= keys[i][0] || i === keys.length - 1) { const a = keys[i - 1], b = keys[i], k = clamp((v - a[0]) / (b[0] - a[0]), 0, 1); return [mix(a[1], b[1], k), mix(a[2], b[2], k), mix(a[3], b[3], k)]; }
  }
  const pack = (r, g, b) => (255 << 24 | Math.min(255, b) << 16 | Math.min(255, g) << 8 | Math.min(255, r)) >>> 0;

  /* Экспозиция: линейный свет → тон. Плавное плечо, пересвета не бывает. */
  const tone = v => Math.sqrt(v / (v + 0.36));

  /* ── Ткань ─────────────────────────────────────────────────────────────────
     Каждая половина живёт в своих координатах: U = −64…800 точек от края сцены к шву,
     правая — зеркально. Складка — сечение с высотой h, к зрителю положительной.        */

  const U0 = -64, SEG = 12, DU = 8, FINE = SEG / DU, K = 108, N = K * SEG, ROWS = 26, RH = 36, BAND = 9, BANDS = 100;
  const UK = f32(K + 1); for (let k = 0; k <= K; k++) UK[k] = U0 + k * DU;

  function weave(seed) {
    const rnd = dice(seed), M = 12, w = [], edge = [0], D = [], skew = [], dent = [], at = [];
    for (let i = 0; i < M; i++) w.push(i === M - 1 ? 46 : 54 + 40 * rnd());
    const s = 864 / w.reduce((a, b) => a + b);
    for (let i = 0; i < M; i++) { w[i] *= s; edge.push(edge[i] + w[i]); D.push(25 + (w[i] - 54) * 0.36 + 7 * rnd()); skew.push((rnd() - 0.5) * 0.8); dent.push(rnd() < 0.5 ? 0.10 + 0.16 * rnd() : 0); at.push(0.36 + 0.28 * rnd()); }
    const n = N + 2, p = { h0: f32(n), h1: f32(n), s0: f32(n), s1: f32(n), a0: f32(n), a1: f32(n), ho: f32(n), hi: f32(n), vi: new Uint8Array(n), M };
    for (let j = 0, i = 0; j < n; j++) {
      const U = Math.min(863.9, j / FINE); while (U >= edge[i + 1]) i++;
      const q = (U - edge[i]) / w[i], c = i === M - 1 ? q * 0.60 : q, v = c + skew[i] * Math.sin(TAU * c) / TAU;
      let b = Math.pow(0.5 - 0.5 * Math.cos(TAU * v), 0.74);
      if (dent[i]) b *= 1 - dent[i] * Math.exp(-Math.pow((v - at[i]) / 0.08, 2));
      const left = v < 0.5, d = left ? v : 1 - v, g = Math.exp(-d * d / 0.013), Dn = left ? (D[i - 1] || D[i]) : (D[i + 1] || D[i]);
      p.h0[j] = D[i] * b; p.h1[j] = g * 0.29 * (D[i] + Dn); p.vi[j] = left ? i : i + 1;
      p.a0[j] = 0.05 + 0.95 * Math.pow(Math.min(1, b / 0.82), 0.95); p.a1[j] = g * 0.46;
    }
    for (let j = 1; j < n - 1; j++) { p.s0[j] = (p.h0[j + 1] - p.h0[j - 1]) * FINE / 2; p.s1[j] = (p.h1[j + 1] - p.h1[j - 1]) * FINE / 2; }
    // Горизонт: насколько соседняя складка закрывает боковой свет
    for (let j = 0; j < n; j++) { let a = 0, b = 0; for (let d = 4; d < 112; d += 3) { const l = d / FINE, x = p.h0[Math.max(0, j - d)] - p.h0[j], y = p.h0[Math.min(n - 1, j + d)] - p.h0[j]; if (x > a * l) a = x / l; if (y > b * l) b = y / l; } p.ho[j] = a; p.hi[j] = b; }
    return p;
  }

  /* Отражение бархата по наклону: ворс ярче всего вскользь, прямо на зрителя — тёмный. */
  const DARK = 40, SPAN = 935;                            // запас под ворс, чтобы тон не вышел за палитру
  const TO = f32(1024), TI = f32(1024), TF = f32(1024), TA = f32(1024), TONE = f32(4097);
  function velvetTables() {
    for (let q = 0; q < 1024; q++) {
      const s = (q - 512) / 128, nz = 1 / Math.sqrt(1 + s * s), rim = Math.pow(1 - nz, 1.35), out = Math.max(0, 0.77 * s + 0.64) * nz, inn = Math.max(0, -0.77 * s + 0.64) * nz, pile = 0.34 + 1.25 * rim;
      TO[q] = Math.pow(out, 1.15) * pile + 0.16 * Math.pow(out, 14); TI[q] = Math.pow(inn, 1.15) * pile + 0.16 * Math.pow(inn, 14);
      TF[q] = 0.36 * nz + 0.62 * rim; TA[q] = 0.42 * nz + 0.80 * rim;
    }
    for (let i = 0; i <= 4096; i++) TONE[i] = DARK + SPAN * tone(i / 1024);
  }

  /* ── Занавес во времени ────────────────────────────────────────────────── */

  const PACK = 0.225;                                     // во сколько собирается ткань у края
  function lead(T) {                                      // ведущая кромка: рывок, торможение, отдача, уход
    if (T <= 0) return MID;
    let x = MID - 754 * (1 - Math.exp(-Math.pow(T / 0.485, 1.74)));
    if (T > 0.95) x += 6 * Math.exp(-0.8 * (T - 0.95)) * Math.sin(4.6 * (T - 0.95));
    return T > 2 ? x - 98 * Math.pow((T - 2) / 1.93, 3.3) : x;
  }
  /* Складки сминаются от кромки к краю: внешние стоят, пока до них не дойдёт. */
  function base(U, T) {
    if (T <= 0) return U;
    const b = lead(T) - (MID - U) * PACK, d = U - b, e = 46 * Math.min(1, T / 0.18);
    return 0.5 * (U + b - Math.sqrt(d * d + e * e));
  }
  const lag = y => 0.078 * Math.pow(y / H, 1.35);         // низ тяжелее и запаздывает

  /* Кто-то ходит за тканью: толчки [t0, t1, x0, x1, y, сила]. */
  const PUSH = [[1.35, 2.35, 250, 430, 540, 1900], [2.65, 3.6, 1370, 1190, 610, 2100], [4.05, 4.95, 470, 640, 500, 1700], [4.35, 5.25, 1130, 960, 520, 1800], [5.2, 6.45, 550, 765, 560, 1450], [5.3, 6.5, 1050, 835, 560, 1450], [6.3, 6.8, 800, 800, 500, 700]];

  /* Висящее полотно: натяжение растёт к верху, волна внизу медленнее и шире. */
  const C = 19, J = 11, DX = 864 / 18, DY = 90, FPS = 60, FRAMES = 721, NODES = 2 * C * J;
  function simulate() {
    const z = f32(NODES), vz = f32(NODES), s = f32(NODES), vs = f32(NODES), Z = f32(FRAMES * NODES), S = f32(FRAMES * NODES), Fz = f32(NODES), Fs = f32(NODES), dt = 1 / FPS, G = 1500, L = 1060, cz = 430 * 430 / (DX * DX), cs = 620 * 620 / (DX * DX);
    const wide = PUSH.map(p => { const a = f32(J); for (let j = 0; j < J; j++) { const l = j * DY - p[4]; a[j] = Math.exp(-l * l / 62000); } return a; }), up = f32(J), dn = f32(J), puff = f32(J), heavy = f32(J), a0 = f32(C), v0 = f32(C), e = 0.004;
    for (let j = 1; j < J; j++) { const y = j / (J - 1); up[j] = G * (L - (j - 0.5) * DY) / (DY * DY); dn[j] = j < J - 1 ? G * (L - (j + 0.5) * DY) / (DY * DY) : 0; heavy[j] = 0.34 * y * Math.sqrt(y); puff[j] = 0.0015 * Math.sin(Math.PI * Math.min(1, y * 0.86 + 0.06)); }
    for (let q = 0; q < FRAMES; q++) {
      const t = q * dt, T = t - OPEN, b = T > 0;
      if (t < PUSH[0][0]) continue;
      Z.set(z, q * NODES); S.set(s, q * NODES); Fz.fill(0); Fs.fill(0);
      for (let n = 0; n < PUSH.length; n++) {
        const p = PUSH[n], tall = wide[n]; if (t <= p[0] || t >= p[1]) continue;
        const k = (t - p[0]) / (p[1] - p[0]), A = p[5] * Math.sin(k * Math.PI), X = mix(p[2], p[3], k * k * (3 - 2 * k));
        for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) { const u = U0 + c * DX, d = (h ? W - u : u) - X, a = A * Math.exp(-d * d / 19000), m = (h ? 1 : -1) * d * 0.0042; if (a < 1) continue; for (let j = 1, i = (h * C + c) * J + 1; j < J; j++, i++) { const f = a * tall[j]; Fz[i] += f; Fs[i] += f * m; } }
      }
      if (b) for (let c = 0; c < C; c++) { const u = U0 + c * DX, m = base(u, T), l = base(u, T - e), r = base(u, T + e), a = (l - 2 * m + r) / (e * e), v = (r - l) / (2 * e); for (let h = 0; h < 2; h++) for (let j = 1, i = (h * C + c) * J + 1; j < J; j++, i++) { Fs[i] -= a * heavy[j]; Fz[i] += v * v * puff[j]; } }
      const ks = b ? 58 : 16, gs = b ? 4.6 : 2.4, gz = b ? 3.2 : 1.8;
      for (let h = 0; h < 2; h++) for (let c = 0; c < C; c++) {
        const o = (h * C + c) * J, l = c ? -J : 0, free = c === C - 1, r = free ? (b ? 0 : ((1 - h) * C + c) * J - o) : J, r2 = free ? 0 : J, wall = !b && free ? 0 : cs;
        for (let j = 1, i = o + 1; j < J; j++, i++) {
          const zi = z[i], si = s[i], d = j < J - 1 ? i + 1 : i;
          vz[i] += (up[j] * (z[i - 1] - zi) + dn[j] * (z[d] - zi) + cz * (z[i + l] + z[i + r] - 2 * zi) - gz * vz[i] - 3 * zi + Fz[i]) * dt;
          vs[i] += (up[j] * (s[i - 1] - si) + dn[j] * (s[d] - si) + wall * (s[i + l] + s[i + r2] - 2 * si) - gs * vs[i] - ks * si + Fs[i]) * dt;
        }
      }
      for (let i = 0; i < NODES; i++) { z[i] += vz[i] * dt; s[i] += vs[i] * dt; }
    }
    return { Z, S };
  }

  /* Кисти: шнур и юбка — два связанных маятника на движущейся опоре. */
  const TIES = [2, 267, 533, 775], TN = 8;
  function swing() {
    const out = f32(FRAMES * TN * 2), dt = 1 / FPS, e = 0.004, lim = (v, m) => m * Math.tanh(v / m), pull = TIES.map(U => { const a = f32(FRAMES); for (let q = OPEN * FPS; q < FRAMES; q++) { const T = q * dt - OPEN; a[q] = 0.8 * (base(U, T - e) - 2 * base(U, T) + base(U, T + e)) / (e * e); } return a; });
    for (let i = 0; i < TN; i++) {
      const h = i >> 2, acc = pull[i & 3], dir = h ? -1 : 1, x = h ? W - TIES[i & 3] : TIES[i & 3]; let th = 0, w = 0, ph = 0, u = 0;
      for (let q = 0; q < FRAMES; q++) {
        const t = q * dt, o = (q * TN + i) * 2, open = t >= OPEN; out[o] = lim(th, 1.2); out[o + 1] = lim(ph, 1.3);
        let a = 34 * Math.sin(t * 1.9 + i * 1.7) + dir * acc[q];
        if (!open) for (const p of PUSH) if (t > p[0] && t < p[1] + 0.2) { const k = (t - p[0]) / (p[1] - p[0]), d = x - mix(p[2], p[3], k); a += 250 * Math.exp(-d * d / 26000) * Math.sin(t * 5.1 + i) * Math.sin(Math.min(1, k) * Math.PI); }
        const fr = open ? 3.6 + 4 * step(8.5, 9.2, t) : 2.2 + 3.4 * step(6.5, 7.1, t);
        const w1 = -37 * Math.sin(th) - a / 46 * Math.cos(th) - fr * w + 9 * (ph - th), w2 = -18.5 * Math.sin(ph) - (a + 32 * w1) / 92 * Math.cos(ph) - fr * u + 14 * (th - ph);
        w += w1 * dt; u += w2 * dt; th += w * dt; ph += u * dt;
      }
    }
    return out;
  }
  const shiver = (i, t) => 0.016 * step(6.95, 7.2, t) * (i % 4 === 3 ? 1.6 : 1) * (Math.sin(t * 58 + i * 2.1) + 0.6 * Math.sin(t * 41 + i));       // дрожь перед рывком

  /* ── Вышивка, кайма, ламбрекен ─────────────────────────────────────────── */

  /* Рисунок нитью → маска и рельеф стежка. */
  function stitch(w, h, paint) {
    const g = sheet(w, h, true); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff'; paint(g);
    const d = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h), r = new Uint8Array(w * h), at = (x, y) => d[((y + h) % h * w + (x + w) % w) * 4 + 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; m[o] = at(x, y); r[o] = clamp(16 + (at(x + 1, y + 1) - at(x - 1, y - 1)) * 0.05 + ((x + y * 2) % 5 < 2 ? 2.5 : -1.5), 0, 31); }
    return { m, r, w, h };
  }
  /* Отрезки, где в строке есть нить: пустой бархат между ними не перебирается. */
  function runs(m, w, h) { const L = []; for (let y = 0; y < h; y++) { const a = []; for (let x = 0, on = -1; x <= w; x++) { const v = x < w && m[y * w + x] > 8; if (v && on < 0) on = x; if (!v && on >= 0) { a.push(on, x); on = -1; } } L.push(Int16Array.from(a)); } return L; }
  const horn = (g, x, y, k, turn, w) => {                 // «қошқар мүйіз» — бараний рог
    g.save(); g.translate(x, y); g.rotate(turn); g.scale(k, k); g.lineWidth = w / k;
    for (const m of [-1, 1]) { g.beginPath(); g.moveTo(0, 12); g.bezierCurveTo(m, 0, m * 4, -11, m * 13, -10); g.bezierCurveTo(m * 22, -8, m * 21, 5, m * 13, 4); g.bezierCurveTo(m * 8, 3, m * 9, -4, m * 13.5, -3); g.stroke(); }
    g.restore();
  };
  const gem = (g, x, y, a, b, w) => { g.beginPath(); g.moveTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.lineTo(x - a, y); g.closePath(); if (w) { g.lineWidth = w; g.stroke(); } else g.fill(); };

  const BW = 104, BT = 168;                               // боковая полоса: ширина и шаг узора
  const bakeBand = () => { const t = stitch(BW, BT, g => {
    const c = BW / 2;
    g.fillRect(2, 0, 2.5, BT); g.fillRect(BW - 4.5, 0, 2.5, BT);
    for (let y = 7; y < BT; y += 14) for (const m of [-1, 1]) { g.beginPath(); g.moveTo(c + m * 45, y - 4.5); g.lineTo(c + m * 38.5, y); g.lineTo(c + m * 45, y + 4.5); g.fill(); }
    for (const y of [0, BT]) { gem(g, c, y, 9, 13, 2.6); gem(g, c, y, 3.5, 5); }
    gem(g, c, 84, 13, 17, 3); gem(g, c, 84, 5.5, 7.5);
    horn(g, c, 45, 1.42, 0, 4.4); horn(g, c, 123, 1.42, Math.PI, 4.4); horn(g, c - 20, 84, 0.62, -Math.PI / 2, 3); horn(g, c + 20, 84, 0.62, Math.PI / 2, 3);
  }); t.runs = runs(t.m, BW, BT); return t; };

  /* Кайма низа: шнур, узор, галун, бахрома. Строка 0 — на высоте HEM. */
  const HW = 160, HH = 106, HEM = 750;
  const bakeHem = () => {
    const rnd = dice(31), t = stitch(HW, HH, g => {
      g.fillRect(0, 1, HW, 3); g.fillRect(0, 60, HW, 2.5);
      for (let x = 5; x < HW; x += 10) { g.beginPath(); g.arc(x, 7.5, 1.3, 0, TAU); g.fill(); g.beginPath(); g.arc(x, 56, 1.3, 0, TAU); g.fill(); }
      const c = 32;
      gem(g, 80, c, 12, 10, 2.8); gem(g, 80, c, 5, 4.2); horn(g, 104, c, 0.95, Math.PI / 2, 3.6); horn(g, 56, c, 0.95, -Math.PI / 2, 3.6);
      for (const x of [0, HW]) { gem(g, x, c, 5, 5); horn(g, x, c - 9.5, 0.82, 0, 3.2); horn(g, x, c + 9.5, 0.82, Math.PI, 3.2); }
      g.fillRect(0, 68, HW, 14);
    });
    for (let x = 0; x < HW; x++) {
      const len = 19 + 3 * rnd(), lit = rnd() * 12 - 5, gap = x % 4 === 3;
      for (let y = 68; y < HH; y++) {
        const o = y * HW + x;
        if (y < 82) { const e = (y - 75) / 7; t.m[o] = 255; t.r[o] = clamp(16 - e * 9 + 7 * Math.sin((x + y * 1.1) * TAU / 10), 0, 31); }                 // витой галун
        else { const e = (y - 82) / len; t.m[o] = e < 1 ? (gap ? 150 : 255) * (e > 0.9 ? (1 - e) * 10 : 1) : 0; t.r[o] = clamp(13 + lit - 9 * e + (y < 85 ? -9 : 0), 0, 31); }
      }
    }
    const m = new Uint8Array(HW * (HH + 1)), r = new Uint8Array(HW * (HH + 1));      // по столбцам: так быстрее ложится на складки
    for (let x = 0; x < HW; x++) for (let y = 0; y < HH; y++) { m[x * (HH + 1) + y] = t.m[y * HW + x] * (y < 66 ? 0.80 : 1); r[x * (HH + 1) + y] = t.r[y * HW + x]; }
    const pick = (m, w) => runs(m, HH + 1, w).map(a => a.filter((v, i) => a[i & ~1] < 66)), n = HH + 1, w4 = HW >> 2, m4 = new Uint8Array(w4 * n), r4 = new Uint8Array(w4 * n);
    for (let x = 0; x < w4; x++) for (let y = 0; y < n; y++) { let a = 0, b = 0; for (let k = 0; k < 4; k++) { a += m[(x * 4 + k) * n + y]; b += r[(x * 4 + k) * n + y]; } m4[x * n + y] = a >> 2; r4[x * n + y] = b >> 2; }       // для собранной ткани
    return [{ m, r, runs: pick(m, HW) }, { m: m4, r: r4, runs: pick(m4, w4) }];
  };

  const SW = 40;                                          // шитая звезда с гранями
  const bakeStar = () => {
    const t = { m: new Uint8Array(SW * SW), r: new Uint8Array(SW * SW), w: SW, h: SW };
    for (let y = 0; y < SW; y++) for (let x = 0; x < SW; x++) {
      const u = x + 0.5 - SW / 2, v = y + 0.5 - SW / 2, r = Math.hypot(u, v), a = Math.atan2(v, u) / TAU * 8 + 8, k = Math.abs(a % 1 - 0.5) * 2, long = Math.round(a) % 2 === 0 ? 19 : 12.5;
      const f = a - Math.round(a), lim = 6.2 * long / (6.2 + (long - 6.2) * Math.abs(f) * 2), o = y * SW + x;
      t.m[o] = 255 * clamp(lim - r + 0.5, 0, 1); t.r[o] = clamp(16 + (f > 0 ? 8 : -7) * (r > 2.4 ? 1 : 0.2) + ((x + y) % 4 < 2 ? 1.6 : -1.6), 0, 31);
    }
    return t;
  };

  /* Фестон ламбрекена: складки провисают дугами между узлами. Отклики на четыре
     источника записаны заранее, на кадре остаётся сложить их с текущей яркостью.     */
  const FW = 268, FH = 178, sag = X => 44 + 92 * Math.pow(Math.max(0, 1 - X * X), 0.84);
  function bakeSwag() {
    const n = FW * FH, z = f32(n), dip = f32(n), code = new Uint8Array(n), O = new Uint8Array(n), I = new Uint8Array(n), F = new Uint8Array(n), A = new Uint8Array(n), rnd = dice(8), top = new Int16Array(FW), hair = [], len = [], wave = f32(513), pile = f32(257);
    for (let i = 0; i <= 512; i++) wave[i] = Math.pow(0.5 - 0.5 * Math.cos(TAU * i / 512), 0.75); for (let i = 0; i <= 256; i++) pile[i] = Math.pow(i / 256, 1.15);
    for (let x = 0; x < FW; x++) { hair.push((rnd() - 0.5) * 1.6); len.push(18 + 4 * rnd()); }
    for (let x = 0; x < FW; x++) {
      const X = (x + 0.5) / FW * 2 - 1, e = 1 - X * X, b = sag(X), bend = 0.20 * Math.sin(2.3 * X + 0.5), deep = 15.5 * (0.42 + 0.58 * e); let edge = 0; top[x] = Math.ceil(b);
      for (let y = 0; y < FH; y++) {
        const o = y * FW + x;
        if (y < b) { const k = (y + 26) / (b + 26), f = 5.1 * k * (0.90 + 0.10 * k) + bend + 1, w = wave[(f - (f | 0)) * 512 | 0]; dip[o] = w; z[o] = edge = deep * w + 46 * e * Math.sin(Math.PI * Math.min(1, 0.08 + k * 0.80)); code[o] = 1; }
        else if (y < b + 9) { const q = (y - b - 4.5) / 4.5; z[o] = edge + 5 * Math.sqrt(Math.max(0, 1 - q * q)) + 1.6 * Math.sin((x * 0.8 + y) * TAU / 8); code[o] = 2; }
        else { const q = (y - b - 9) / len[x]; if (q < 1) { z[o] = edge - 4; code[o] = q > 0.85 ? 3 + ((1 - q) * 1600 | 0) : x % 4 === 3 ? 170 : 2; } else break; }      // 3…250 — прозрачность кончиков бахромы
      }
    }
    for (let x = 0; x < FW; x++) {
      const X = (x + 0.5) / FW * 2 - 1, near = 0.55 + 0.45 * Math.min(1, (1 - X * X) * 2.6), b = sag(X), l = x ? 1 : 0, r = x < FW - 1 ? 1 : 0;
      for (let y = 0; y < FH; y++) {
        const o = y * FW + x, c = code[o]; if (!c) break;
        const v = c === 1, th = y - b - 9, a = y && y !== top[x] ? o - FW : o, d = y < FH - 1 && y + 1 !== top[x] ? o + FW : o;
        let nx = th > 0 ? hair[x] : (z[o - l] - z[o + r]) / (l + r), ny = th > 0 || a === d ? 0 : (z[a] - z[d]) * FW / (d - a);
        const nz = 1 / Math.sqrt(nx * nx + ny * ny + 1), ao = v ? (0.10 + 0.90 * Math.min(1, dip[o] * 1.25)) * near : th > 0 ? 0.85 - 0.45 * th / 22 : 1, rim = v ? 0.34 + 1.25 * Math.pow(1 - nz, 1.35) : 0;
        nx *= nz; ny *= nz;
        const q = k => { k = k > 0 ? k < 1 ? k : 1 : 0; const u = v ? pile[k * 256 | 0] * rim : 0.30 * k + 0.95 * k * k * k * k * k; return 235 * Math.min(1, u * ao); }, sky = Math.max(0, 0.89 * nz - 0.45 * ny);
        O[o] = q(-0.70 * nx + 0.22 * ny + 0.68 * nz); I[o] = q(0.70 * nx + 0.22 * ny + 0.68 * nz); F[o] = q(0.78 * ny + 0.62 * nz); A[o] = 235 * Math.min(1, (v ? 0.40 * sky + 0.44 * (rim - 0.34) : 0.42 * sky + 0.10) * ao);
      }
    }
    const span = t => { t.c0 = new Int16Array(FH); t.c1 = new Int16Array(FH); t.v0 = new Int16Array(FH); t.v1 = new Int16Array(FH); for (let y = 0; y < FH; y++) { const o = y * t.w, m = t.w >> 1, solid = x => t.code[o + x] === 1 || t.code[o + x] === 2; let a = 0, b = t.w; while (a < b && !t.code[o + a]) a++; while (b > a && !t.code[o + b - 1]) b--; t.c0[y] = a; t.c1[y] = b; a = b = m; while (a > 0 && solid(a - 1)) a--; while (b < t.w && solid(b)) b++; t.v0[y] = a; t.v1[y] = b; } t.S = new Int32Array(t.w * FH); t.B = new Int32Array(t.w * FH); return t; };
    const w = FW >> 2, thin = a => { const b = new Uint8Array(w * FH); for (let y = 0; y < FH; y++) for (let x = 0; x < w; x++) { const o = y * FW + x * 4; b[y * w + x] = (a[o] + a[o + 1] + a[o + 2] + a[o + 3]) >> 2; } return b; }, code4 = new Uint8Array(w * FH);       // для собранной ткани
    for (let y = 0; y < FH; y++) for (let x = 0; x < w; x++) code4[y * w + x] = code[y * FW + x * 4 + 1];
    return [span({ w: FW, k: 1, O, I, F, A, code }), span({ w, k: 0.25, O: thin(O), I: thin(I), F: thin(F), A: thin(A), code: code4 })];
  }

  /* Кисть: шнур, шапочка с сеткой, юбка из нитей. Рисуется вдвое крупнее и читается
     как карта: непрозрачность, яркость в тени, яркость под светом слева.              */
  const QW = 56, QH = 148;
  function bakeTassel() {
    const make = lit => {
      const g = sheet(QW * 2, QH * 2, true), rnd = dice(77); g.scale(2, 2); g.lineCap = 'round';
      const gray = v => { const c = clamp(v, 0, 1) * 255 | 0; return 'rgb(' + c + ',' + c + ',' + c + ')'; };
      g.lineWidth = 4.6; g.strokeStyle = gray(lit ? 0.30 : 0.22); g.beginPath(); g.moveTo(28, 1); g.lineTo(28, 24); g.stroke();
      g.lineWidth = 1.4; g.strokeStyle = gray(lit ? 0.85 : 0.34); for (let y = 0; y < 22; y += 4) { g.beginPath(); g.moveTo(26.4, y + 3); g.lineTo(29.4, y); g.stroke(); }
      g.translate(0, 20);
      for (let p = 0; p < 2; p++) for (let i = 0; i < 46; i++) {
        const u = (i + 0.5) / 46 * 2 - 1, n = rnd(), s = lit ? Math.pow(Math.max(0, 0.92 - 0.86 * Math.abs(u + 0.40)), 1.3) : 0.34 + 0.22 * (1 - u * u), len = 116 + 8 * rnd() - 5 * u * u;
        g.strokeStyle = gray(s * (p ? 0.50 + 0.75 * n : 0.62)); g.lineWidth = p ? 0.9 : 1.9; g.beginPath(); g.moveTo(28 + u * 9.5, 38); g.bezierCurveTo(28 + u * 15, 52, 28 + u * 18, 80, 28 + u * (19 + 2 * n), len); g.stroke();
      }
      const ball = (x, y, rx, ry, k) => { const z = g.createRadialGradient(x - (lit ? rx * 0.42 : 0), y - ry * 0.22, 0, x, y, rx * 1.12); if (lit) { z.addColorStop(0, gray(1)); z.addColorStop(0.42, gray(0.62)); z.addColorStop(1, gray(0.03)); } else { z.addColorStop(0, gray(0.62 * k)); z.addColorStop(1, gray(0.24 * k)); } g.fillStyle = z; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); };
      ball(28, 8, 6, 6, 1); ball(28, 23, 12, 12.5, 1); ball(28, 37.5, 11.5, 4, 1.1);
      g.lineWidth = 1; g.strokeStyle = lit ? 'rgba(255,255,255,.42)' : 'rgba(0,0,0,.5)'; g.save(); g.beginPath(); g.ellipse(28, 23, 12, 12.5, 0, 0, TAU); g.clip();
      for (let i = -5; i < 6; i++) { g.beginPath(); g.moveTo(28 + i * 5 - 14, 9); g.lineTo(28 + i * 5 + 14, 37); g.moveTo(28 + i * 5 + 14, 9); g.lineTo(28 + i * 5 - 14, 37); g.stroke(); }
      g.restore();
      return g.getImageData(0, 0, QW * 2, QH * 2).data;
    };
    return chart(make(false), make(true), QW * 2, QH * 2);
  }
  function chart(d, l, w, h) { const n = w * h, a = new Uint8Array(n), s = new Uint8Array(n), t = new Uint8Array(n), deep = new Uint8Array(256); for (let i = 0; i < 256; i++) deep[i] = 255 * Math.pow(i / 255, 1.75); for (let i = 0; i < n; i++) { a[i] = d[i * 4 + 3]; s[i] = deep[d[i * 4]]; t[i] = deep[l[i * 4]]; } return { a, s, t, w, h }; }
  const RQ = 36;                                          // розетка, на которой висит кисть
  function bakeRosette() {
    const make = lit => {
      const g = sheet(RQ * 2, RQ * 2, true); g.scale(2, 2); g.translate(RQ / 2, RQ / 2);
      const gray = v => { const c = clamp(v, 0, 1) * 255 | 0; return 'rgb(' + c + ',' + c + ',' + c + ')'; };
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12, k = lit ? Math.max(0, -Math.cos(a) * 0.55 - Math.sin(a) * 0.18 + 0.40) : 0.30; g.save(); g.rotate(a); const z = g.createLinearGradient(3, 0, 16, 0); z.addColorStop(0, gray(k * 0.35)); z.addColorStop(0.7, gray(k * 1.15)); z.addColorStop(1, gray(k * 0.6)); g.fillStyle = z; g.beginPath(); g.moveTo(3, 0); g.quadraticCurveTo(10, -5.4, 15.5, -3); g.quadraticCurveTo(17.5, 0, 15.5, 3); g.quadraticCurveTo(10, 5.4, 3, 0); g.fill(); g.restore(); }
      const z = g.createRadialGradient(lit ? -2.4 : 0, -1.4, 0, 0, 0, 6.4); z.addColorStop(0, gray(lit ? 1 : 0.6)); z.addColorStop(0.5, gray(lit ? 0.5 : 0.42)); z.addColorStop(1, gray(lit ? 0.02 : 0.2)); g.fillStyle = z; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill();
      return g.getImageData(0, 0, RQ * 2, RQ * 2).data;
    };
    return chart(make(false), make(true), RQ * 2, RQ * 2);
  }

  function halo(c) { const g = sheet(64, 64), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, rgba(c, 1)); q.addColorStop(0.22, rgba(c, 0.62)); q.addColorStop(0.55, rgba(c, 0.16)); q.addColorStop(1, rgba(c, 0)); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return g.canvas; }
  function sized(img, w, h) { const g = sheet(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); return g.canvas; }      // точный размер — дешёвая отрисовка
  function flare() {                                      // крупная звёздочка: четыре мягких луча
    const g = sheet(96, 96); g.translate(48, 48);
    for (const [a, l, w] of [[0, 47, 3.4], [Math.PI / 2, 47, 3.4], [Math.PI / 4, 22, 2.6], [-Math.PI / 4, 22, 2.6]]) { g.save(); g.rotate(a); const q = g.createLinearGradient(-l, 0, l, 0); q.addColorStop(0, 'rgba(255,214,140,0)'); q.addColorStop(0.5, 'rgba(255,240,206,.95)'); q.addColorStop(1, 'rgba(255,214,140,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -w, l, 0); g.quadraticCurveTo(0, w, -l, 0); g.fill(); g.restore(); }
    return g.canvas;
  }
  const LW = 92, LH = 46;
  function bakeLamp() {                                   // раковина рампы, видна с тыла, свет уходит на ткань
    const g = sheet(LW, LH); g.translate(LW / 2, LH + 2);
    const q = g.createRadialGradient(0, -34, 2, 0, -8, 44); q.addColorStop(0, 'rgb(206,132,60)'); q.addColorStop(0.4, 'rgb(98,52,24)'); q.addColorStop(1, 'rgb(24,10,7)');
    g.fillStyle = q; g.beginPath(); g.moveTo(-33, 0); g.bezierCurveTo(-35, -26, -20, -36, 0, -36); g.bezierCurveTo(20, -36, 35, -26, 33, 0); g.fill();
    for (let i = -4; i <= 4; i++) { g.strokeStyle = 'rgba(20,8,4,.55)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(i * 3, 2); g.quadraticCurveTo(i * 7.2, -18, i * 6.9, -35 + i * i * 0.55); g.stroke(); g.strokeStyle = 'rgba(255,190,104,.20)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(i * 3 + 1.6, 2); g.quadraticCurveTo(i * 7.2 + 1.8, -18, i * 6.9 + 1.7, -35 + i * i * 0.55); g.stroke(); }
    g.lineWidth = 2.6; g.strokeStyle = 'rgb(255,216,140)'; g.lineCap = 'round'; g.beginPath(); g.moveTo(-31, -14); g.bezierCurveTo(-27, -30, -15, -35.5, 0, -35.5); g.bezierCurveTo(15, -35.5, 27, -30, 31, -14); g.stroke();
    return g.canvas;
  }

  /* ── Партитура света ───────────────────────────────────────────────────── */

  const KT = [0, 1.1, 2.3, 3.4, 4.4, 5.3, 6.2, 7.0, 8];
  const AX = spline(KT, [30, 165, 500, 930, 1150, 905, 655, 800, 800]), AY = spline(KT, [650, 470, 190, 165, 450, 735, 590, 168, 166]);
  const BX = spline(KT, [1570, 1445, 1130, 690, 450, 640, 935, 800, 800]), BY = spline(KT, [330, 600, 745, 765, 520, 190, 330, 168, 166]);
  const POOL = f32(1200); for (let i = 0; i < 1200; i++) { const e = i / 128; POOL[i] = (Math.exp(-0.8 * Math.pow(e, 1.8)) + 0.13 * Math.exp(-0.45 * e)) * step(5, 1.6, e); }
  const spot = () => ({ x: 0, y: 0, ax: 1, ay: 0, ia: 0, ib: 0, p: 0, sx: 0, sy: 0, w: 0, len: 1, air: 0 });
  const Q = { t: 0, T: 0, amb: 0, foot: 0, mask: 0, wing: 1, tint: 0, floor: 1, a: spot(), b: spot() };

  function aim(s, x, y, sx, sy, r, long, p, turn) {
    const dx = x - sx, dy = y - sy, l = Math.hypot(dx, dy), a = turn === undefined ? Math.atan2(dy, dx) : turn;
    s.x = x; s.y = y; s.sx = sx; s.sy = sy; s.len = l; s.w = r; s.ax = Math.cos(a); s.ay = Math.sin(a); s.ia = 1 / (r * long); s.ib = 1 / r; s.p = p;
  }
  const pool = (s, x, y) => { const dx = x - s.x, dy = y - s.y, u = (dx * s.ax + dy * s.ay) * s.ia, v = (dy * s.ax - dx * s.ay) * s.ib, e = (u * u + v * v) * 128; return e < 640 ? s.p * POOL[e | 0] : 0; };
  /* Луч в воздухе: конус от фонаря до пятна, как в театральной дымке. */
  const RAY = f32(400); for (let i = 0; i < 400; i++) RAY[i] = Math.exp(-1.2 * Math.pow(Math.abs(i - 200) / 100, 2.6));
  function air(s, x, y) {
    if (s.air < 0.01) return 0;
    const dx = x - s.sx, dy = y - s.sy, ux = (s.x - s.sx) / s.len, uy = (s.y - s.sy) / s.len, l = (dx * ux + dy * uy) / s.len;
    if (l <= 0 || l > 1.15) return 0;
    const d = (dy * ux - dx * uy) / (12 + (s.w * 0.80 - 12) * l) * 100 + 200;
    return d < 0 || d >= 400 ? 0 : s.air * RAY[d | 0] * (1 - 0.36 * l) * (l > 0.86 ? step(1.13, 0.86, l) : 1);
  }
  const title = (x, y) => step(655, 475, Math.abs(x - MID)) * step(340, 205, Math.abs(y - 450));     // зона титров темнее краёв

  function cue(t) {
    const q = Q, T = t - OPEN, on = 0.25 + 0.75 * step(0, 1.2, t), hush = step(5.6, 7.1, t);
    q.t = t; q.T = T;
    if (T <= 0) {
      const beat = 0.12 * Math.sin((t - 5) * 5.2) * step(4.8, 5.6, t) * step(7.0, 6.5, t), breath = 1 + 0.03 * Math.sin(t * 6) * step(7, 7.3, t) * step(8, 7.7, t), r = mix(172, 150, hush);
      aim(q.a, AX(t), AY(t), -170, 1010, r, 1.35, (1.02 + 0.10 * hush) * on * breath); aim(q.b, BX(t), BY(t), W + 170, 1010, r, 1.35, (1.02 + 0.10 * hush) * on * breath);
      q.a.air = q.b.air = on; q.mask = 0.64; q.amb = 0.050 - 0.024 * hush; q.wing = 1 - 0.40 * hush; q.foot = (0.42 + 0.30 * step(0, 1.4, t)) * (1 - 0.55 * hush) * (1 + beat); q.tint = 0; q.floor = 1;
    } else {                                                                              // свет едет вместе с кромками
      const e = lead(T), k = soft(0, 0.34, T), x = Math.max(-40, e - 40 * k), y = mix(166, 420, k), r = mix(150, 190, k), p = 1.12 - 0.30 * step(0.05, 0.4, T) - 0.16 * step(0.6, 1.5, T) - 0.26 * step(1.9, 3.6, T), turn = mix(-0.7216, -Math.PI / 2, k);
      aim(q.a, x, y, -170, 1010, r, mix(1.35, 3.0, k), p, turn); aim(q.b, W - x, y, W + 170, 1010, r, mix(1.35, 3.0, k), p, Math.PI - turn);
      q.a.air = q.b.air = 1 - step(0, 0.13, T); q.mask = 0.64 * (1 - step(0, 0.14, T)); q.amb = mix(0.026, 0.058, k); q.wing = 0.60 + 0.40 * k; q.foot = 0.324 * (1 - step(0.25, 1.1, T)); q.tint = 0.85 * step(0.13, 0.45, T); q.floor = 1 - step(0, 0.22, T);
    }
  }

  /* ── Кадр ткани ────────────────────────────────────────────────────────── */

  const up = v => Math.ceil(v) | 0, down = v => Math.floor(v) | 0;       // целые без «минус нуля»
  let art = null, g = null, target = null;
  const NX = f32(K + 1), NZ = f32(K + 1), CZ = f32(C + 2), CS = f32(C + 2), GZ = f32(2 * (C + 2) * (J + 2)), GS = f32(GZ.length);
  const KC = new Int32Array(K + 1), KW = f32((K + 1) * 4), PIN = f32(K + 1);
  for (let k = 0; k <= K; k++) { const c = k * DU / DX, i = Math.min(C - 2, c | 0), f = c - i, m = 1 - f; KC[k] = i; KW[k * 4] = m * m * m / 6; KW[k * 4 + 1] = (3 * f * f * f - 6 * f * f + 4) / 6; KW[k * 4 + 2] = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6; KW[k * 4 + 3] = f * f * f / 6; PIN[k] = step(600, MID, UK[k]); }

  /* Плечо за тканью: в месте касания бархат натянут, складки разглажены. След — в физике. */
  const TOUCH = PUSH.map(p => ({ p, a: 0, x: 0, g: [f32(K + 1), f32(K + 1)] })), BZ = f32(K + 1); let touching = 0;
  function touch(t) {
    touching = 0;
    for (const c of TOUCH) {
      const p = c.p, k = (t - p[0] + 0.12) / (p[1] - p[0] + 0.30); c.a = k > 0 && k < 1 ? p[5] * 0.043 * Math.pow(Math.sin(k * Math.PI), 0.8) : 0; if (c.a < 0.4) { c.a = 0; continue; }
      touching++; c.x = mix(p[2], p[3], k * k * (3 - 2 * k));
      for (let h = 0; h < 2; h++) for (let i = 0; i <= K; i++) { const d = (h ? W - UK[i] : UK[i]) - c.x; c.g[h][i] = c.a * Math.exp(-d * d / 9200); }
    }
  }
  /* Положение полотна на момент t: запись физики между двумя кадрами. */
  function pose(t) {
    touch(t);
    const q = clamp(t * FPS, 0, FRAMES - 1.001), i = q | 0, f = q - i, a = i * NODES, b = a + NODES, Z = art.sim.Z, S = art.sim.S, R = J + 2;
    for (let h = 0, o = 0; h < 2; h++) {
      const p = h * (C + 2) * R;
      for (let c = 0; c < C; c++) {
        const d = p + (c + 1) * R + 1;
        for (let j = 0; j < J; j++, o++) { GZ[d + j] = Z[a + o] + (Z[b + o] - Z[a + o]) * f; GS[d + j] = S[a + o] + (S[b + o] - S[a + o]) * f; }
        GZ[d - 1] = -GZ[d + 1]; GS[d - 1] = -GS[d + 1]; GZ[d + J] = 2 * GZ[d + J - 1] - GZ[d + J - 2]; GS[d + J] = 2 * GS[d + J - 1] - GS[d + J - 2];
      }
      for (let j = 0; j < R; j++) { GZ[p + j] = 2 * GZ[p + R + j] - GZ[p + 2 * R + j]; GS[p + j] = 2 * GS[p + R + j] - GS[p + 2 * R + j]; const e = p + (C + 1) * R + j; GZ[e] = 2 * GZ[e - R] - GZ[e - 2 * R]; GS[e] = 2 * GS[e - R] - GS[e - 2 * R]; }
    }
  }
  /* Линия полотна на высоте y: где на экране каждый узел и насколько он выгнут. */
  function row(h, y, T) {
    const R = J + 2, v = y / DY, j = Math.min(J - 2, v | 0), f = v - j, m = 1 - f, w0 = m * m * m / 6, w1 = (3 * f * f * f - 6 * f * f + 4) / 6, w2 = (-3 * f * f * f + 3 * f * f + 3 * f + 1) / 6, w3 = f * f * f / 6, p = h * (C + 2) * R + j;
    for (let c = 0; c < C + 2; c++) { const o = p + c * R; CZ[c] = w0 * GZ[o] + w1 * GZ[o + 1] + w2 * GZ[o + 2] + w3 * GZ[o + 3]; CS[c] = w0 * GS[o] + w1 * GS[o + 1] + w2 * GS[o + 2] + w3 * GS[o + 3]; }
    const wig = art.wig, wo = (h * (BANDS + 1) + (y / BAND + 0.5 | 0)) * (K + 1);
    if (touching) { BZ.fill(0); for (const c of TOUCH) if (c.a) { const d = y - c.p[4], gy = Math.exp(-d * d / 30000), G = c.g[h]; for (let k = 0; k <= K; k++) BZ[k] += G[k] * gy; } }
    const e = (1 - h) * (C + 2) * R + j + C * R, sig = (CZ[C] - (w0 * GZ[e] + w1 * GZ[e + 1] + w2 * GZ[e + 2] + w3 * GZ[e + 3])) * 0.10;       // шов чуть гуляет вместе с волной
    if (T <= 0) {
      for (let k = 0, q = 0; k <= K; k++, q += 4) {
        const c = KC[k], a = KW[q], b = KW[q + 1], d = KW[q + 2], i = KW[q + 3], z = a * CZ[c] + b * CZ[c + 1] + d * CZ[c + 2] + i * CZ[c + 3] + (touching ? BZ[k] : 0), s = a * CS[c] + b * CS[c + 1] + d * CS[c + 2] + i * CS[c + 3], pk = PIN[k], U = UK[k];
        NZ[k] = z; NX[k] = U + (U - MID) * z * 0.0004 + (s + wig[wo + k]) * (1 - pk) + sig * pk;
      }
    } else {
      const Tl = T - lag(y), le = Tl > 0 ? lead(Tl) : MID, round = 46 * clamp(Tl / 0.18, 0, 1), r2 = round * round, calm = 1 - step(0, 0.3, T), pin = 1 - step(0, 0.14, T), curl = 1 - 0.5 * step(0, 0.5, T), run = 25 * step(0, 0.16, T) * Math.exp(-1.15 * T) * Math.sin(y * 0.0098 - T * 12.5 + 0.5) * (0.2 + 0.8 * y / H);        // по кромке бежит волна
      for (let k = 0, q = 0; k <= K; k++, q += 4) {
        const c = KC[k], a = KW[q], b = KW[q + 1], d = KW[q + 2], i = KW[q + 3], pk = PIN[k], U = UK[k], u = le - (MID - U) * PACK, v = U - u;
        const z = NZ[k] = a * CZ[c] + b * CZ[c + 1] + d * CZ[c + 2] + i * CZ[c + 3];
        NX[k] = 0.5 * (U + u - Math.sqrt(v * v + r2)) + (U - MID) * z * 0.0004 * calm + sig * pk * calm + (a * CS[c] + b * CS[c + 1] + d * CS[c + 2] + i * CS[c + 3] + wig[wo + k] * curl) * (1 - pk * pin) + run * pk;
      }
    }
    for (let k = K - 1; k >= 0; k--) { const l = NX[k + 1] - 0.9; if (NX[k] > l) NX[k] = l; }
  }

  const NY = f32(K + 1);
  function tilt(h, y) {                                   // наклон волны по вертикали: низ выпуклости смотрит на рампу
    const R = J + 2, v = y / DY, j = Math.min(J - 2, v | 0), f = v - j, m = 1 - f, w0 = -m * m / 2 / DY, w1 = (3 * f * f - 4 * f) / 2 / DY, w2 = (-3 * f * f + 2 * f + 1) / 2 / DY, w3 = f * f / 2 / DY, p = h * (C + 2) * R + j;
    for (let c = 0; c < C + 2; c++) { const o = p + c * R; CS[c] = w0 * GZ[o] + w1 * GZ[o + 1] + w2 * GZ[o + 2] + w3 * GZ[o + 3]; }
    for (let k = 0, q = 0; k <= K; k++, q += 4) { const c = KC[k]; NY[k] = KW[q] * CS[c] + KW[q + 1] * CS[c + 1] + KW[q + 2] * CS[c + 2] + KW[q + 3] * CS[c + 3]; }
    if (touching) for (const c of TOUCH) if (c.a) { const d = y - c.p[4], gy = -d / 15000 * Math.exp(-d * d / 30000), G = c.g[h]; for (let k = 0; k <= K; k++) NY[k] += G[k] * gy; }
  }

  const M1 = N + 2, AT = [f32(ROWS * M1), f32(ROWS * M1)], IO = f32(K + 2), II = f32(K + 2), FO = f32(K + 2), AM = f32(K + 2), VO = f32(16);
  /* Освещение в координатах ткани: наклон складки плюс наклон волны, тень соседней
     складки, сдвиг пятна по глубине — луч ложится на рельеф, а не на плоскость.       */
  function shade(r0, r1) { for (let r = r0; r < r1; r++) { shadeRow(0, r); shadeRow(1, r); } }
  function shadeRow(h, r) {
    const q = Q, T = q.T, P = art.cloth[h], so = h ? q.b : q.a, si = h ? q.a : q.b;
    const y = r * RH, v = y / H, fy = q.foot * (Math.exp(-(842 - y) / 112) + 0.20 * Math.exp(-(842 - y) / 320)), dim = art.title, tr = r * 201, sr = r * (K + 1); row(h, y, T); tilt(h, y);
    for (let i = 0; i <= P.M; i++) VO[i] = clamp(0.38 + 0.9 * Math.sin(i * 2.4 + v * 2.3 + h * 1.3), 0, 1);
    for (let k = 0; k <= K; k++) {
      const X = NX[k], x = h ? W - X : X, c = x < 0 ? 0 : x > W ? 200 : x >> 3, tm = q.mask * dim[tr + c], vs = art.shadow[sr + k], z = NZ[k], face = -NY[k], swell = z > 0 ? z : 0, m = (1 - tm) * (0.45 + 0.55 * vs) * clamp(1 + 1.3 * face, 0.55, 1.5);
      IO[k] = pool(so, x, y) * m; II[k] = pool(si, x, y) * m; FO[k] = fy * art.footX[c] * (1 - 0.35 * tm) * clamp(1 + 3 * face + 0.004 * swell, 0.35, 2.3); AM[k] = (q.amb + art.wing[c] * q.wing) * vs * (1 - 0.45 * tm) * clamp(1 + 1.6 * face + 0.0035 * swell, 0.5, 2);
    }
    lightRow(AT[h], r * M1, P.h0, P.h1, P.s0, P.s1, P.a0, P.a1, P.ho, P.hi, P.vi);
  }
  function lightRow(A, o, h0, h1, s0, s1, a0, a1, ho, hi, vi) {
    for (let k = 0, j = 0; k < K; k++) {
      if (NX[k + 1] < -2) { j += SEG; continue; }
      const wide = NX[k + 1] - NX[k], inv = wide > 1.3 ? DU / wide : 6.15, zx = clamp((NZ[k + 1] - NZ[k]) * inv * 0.125, -0.9, 0.9), par = 0.148 * inv, io = IO[k], di = IO[k + 1] - io, ii = II[k], dn = II[k + 1] - ii, fo = FO[k], df = (FO[k + 1] - fo) / SEG, am = AM[k], sh = 0.78 * inv, bz = touching ? BZ[k] : 0, fit = 1 - Math.min(0.62, bz * 0.0085), si2 = inv * fit, lift = (1 - fit) * 0.75;
      if (io + ii + IO[k + 1] + II[k + 1] === 0) {                                       // сюда прожекторы не достают
        for (let m = 0; m < SEG; m++, j++) {
          const b = VO[vi[j]]; let n = ((s0[j] + b * s1[j]) * si2 + zx) * 128 + 512 | 0, ao = a0[j] + b * a1[j]; ao += (1 - ao) * lift; n = n < 0 ? 0 : n > 1023 ? 1023 : n; ao = ao > 1 ? 1 : ao;
          const I = ao * (am * TA[n] + (fo + df * m) * TF[n]) * 1024; A[o + j] = TONE[I < 4096 ? I | 0 : 4096];
        }
        continue;
      }
      for (let m = 0; m < SEG; m++, j++) {
        const b = VO[vi[j]], d = (h0[j] + b * h1[j]) * par, f = m / SEG;
        let n = ((s0[j] + b * s1[j]) * si2 + zx) * 128 + 512 | 0; n = n < 0 ? 0 : n > 1023 ? 1023 : n;
        let l = io + di * (f + d), e = ii + dn * (f - d), u = 1.22 - ho[j] * sh, w = 1.22 - hi[j] * sh, ao = a0[j] + b * a1[j]; ao += (1 - ao) * lift;
        l = l < 0 ? 0 : l > 1.4 ? 1.4 : l; e = e < 0 ? 0 : e > 1.4 ? 1.4 : e; u = u < 0 ? 0 : u > 1 ? 1 : u; w = w < 0 ? 0 : w > 1 ? 1 : w; ao = ao > 1 ? 1 : ao;
        const I = (ao * (am * TA[n] + (fo + df * m) * TF[n]) + (0.12 + 0.88 * ao) * (l * TO[n] * u + e * TI[n] * w)) * 1024;
        A[o + j] = TONE[I < 4096 ? I | 0 : 4096];
      }
    }
    A[o + N] = A[o + N - 1];
  }

  const V = [new Int16Array(W + 4), new Int16Array(W + 4)], HB = new Int32Array(W >> 2), EDGE = [[MID, MID], [MID, MID]];
  /* Строка ткани: из координат полотна — на экран, с ворсом. */
  function weaveRow(h, b, T, out) {
    row(h, b * BAND, T);
    const y = b * BAND / RH, r = Math.min(ROWS - 2, y | 0), f = y - r, A = AT[h], a0 = r * M1, a1 = a0 + M1, G = art.nap, n0 = b * M1, lim = MID + 30, d = h ? -1 : 1;
    let last = DARK * 32, end = 0;
    for (let k = 0; k < K; k++) {
      const x0 = NX[k], x1 = NX[k + 1]; if (x1 <= 0.5) continue;
      let i = up(x0 - 0.5), e = up(x1 - 0.5); if (i < 0) i = 0; if (e > lim) e = lim; if (e <= i) continue;
      const s = SEG / (x1 - x0); let p = k * SEG + (i + 0.5 - x0) * s, o = h ? W - 1 - i : i;
      for (; i < e; i++, p += s, o += d) { const j = p | 0, v = A[a0 + j]; last = (v + (A[a1 + j] - v) * f + G[n0 + j]) * 32 | 0; out[o] = last; }
      end = e;
    }
    for (let i = end, o = h ? W - 1 - i : i; i < end + 90 && i < lim; i++, o += d) out[o] = last;
    return NX[K];
  }

  let PIX = null, LUT = null, VLIN = null, GLIN = null;
  const over = (c, q, m) => { const b = 256 - m; return c & 0xff000000 | (Math.imul(q & 0xff00ff, m) + Math.imul(c & 0xff00ff, b)) >>> 8 & 0xff00ff | (Math.imul(q >>> 8 & 255, m) + Math.imul(c >>> 8 & 255, b)) & 0xff00; };
  /* Нить поверх бархата берёт яркость складки под собой, поэтому живёт в том же свете. */
  function thread(o, m, r) { const c = PIX[o]; PIX[o] = over(c, art.gild[(c & 255) >> 2 << 5 | r], m); }

  /* Полосы по три строки: ткань вертикальна, ворс тоже, глаз ступеней не видит. */
  function spread(o, a, b, f, x0, x1) {                   // тон хранится целым, 1/32 ступени
    const L = LUT, P = PIX, H0 = HB, n = f * 128 | 0, m = 128 - n; let x = x0;
    for (; x < x1 && x & 3; x++) P[o + x] = L[H0[x >> 2] + (Math.imul(a[x], m) + Math.imul(b[x], n) >> 12)];
    for (; x + 3 < x1; x += 4) {
      const h = H0[x >> 2], p = o + x;
      P[p] = L[h + (Math.imul(a[x], m) + Math.imul(b[x], n) >> 12)]; P[p + 1] = L[h + (Math.imul(a[x + 1], m) + Math.imul(b[x + 1], n) >> 12)];
      P[p + 2] = L[h + (Math.imul(a[x + 2], m) + Math.imul(b[x + 2], n) >> 12)]; P[p + 3] = L[h + (Math.imul(a[x + 3], m) + Math.imul(b[x + 3], n) >> 12)];
    }
    for (; x < x1; x++) P[o + x] = L[H0[x >> 2] + (Math.imul(a[x], m) + Math.imul(b[x], n) >> 12)];
  }

  function between(o, a, b, f, y) {                       // только просветы между фестонами
    const t = art.swag[0], c0 = Math.max(t.v0[y], t.v0[y + 1], t.v0[y + 2]), c1 = Math.min(t.v1[y], t.v1[y + 1], t.v1[y + 2], 267); if (c1 - c0 < 24) { spread(o, a, b, f, 0, W); return; }
    let x = 0; for (let i = 0; i < 6; i++) { const l = i < 3 ? i * 267 + c0 : W - (5 - i) * 267 - c1, r = Math.min(l + c1 - c0, i === 2 ? MID : W); if (l > x) spread(o, a, b, f, x, l); if (r > x) x = r; }
    if (x < W) spread(o, a, b, f, x, W);
  }

  const SIDE0 = 99, SIDE1 = HEM + 6;
  function cloth(n0, n1) {
    const q = Q, T = q.T, shut = T <= 0; let a = V[0], b = V[1];
    EDGE[0][0] = weaveRow(0, n0, T, a); EDGE[1][0] = weaveRow(1, n0, T, a);
    const foggy = q.a.air > 0.01; if (foggy) mist(); else HB.fill(0);
    if (shut) for (let y = 0; y < n0 * BAND; y += BAND) { swag(0, y, MID); swag(1, y, MID); }       // верх закрыт фестонами целиком
    for (let n = n0; n < n1; n++) {
      const y = n * BAND, sewn = y >= SIDE0 && y < SIDE1, e0 = EDGE[0][0], r0 = EDGE[1][0], e1 = weaveRow(0, n + 1, T, b); if (sewn) sideMap(0);
      const r1 = weaveRow(1, n + 1, T, b); if (sewn) sideMap(1);
      for (let k = 0; k < 3; k++) {
        const f = (k + 0.5) / 3, o = (y + k * 3) * W;
        if (foggy) haze(y + k * 3 + 1.5);
        if (shut) { if (y < 144) between(o, a, b, f, y + k * 3); else spread(o, a, b, f, 0, W); }
        else { const l = clamp(up(Math.max(e0, e1)), 0, W), r = W - clamp(up(Math.max(r0, r1)), 0, W); spread(o, a, b, f, 0, l); spread(o, a, b, f, r, W); if (l < r) PIX.fill(0, o + l, o + r); }
        PIX.copyWithin(o + W, o, o + W); PIX.copyWithin(o + 2 * W, o, o + W);
      }
      if (sewn) { sideBand(0, y); sideBand(1, y); }
      const t0 = edgeTone(0, e0, y), t1 = edgeTone(0, e1, y + BAND), u0 = edgeTone(1, r0, y), u1 = edgeTone(1, r1, y + BAND);
      for (let k = 0; k < BAND; k++) { const f = (k + 0.5) / BAND, l = e0 + (e1 - e0) * f, r = r0 + (r1 - r0) * f; trim(y + k, l, 1, t0 + (t1 - t0) * f, shut, W - up(r)); trim(y + k, r, -1, u0 + (u1 - u0) * f, shut, W - up(l)); }
      if (y < FH) { swag(0, y, shut ? MID : Math.min(e0, e1)); swag(1, y, shut ? MID : Math.min(r0, r1)); }
      const s = a; a = b; b = s; EDGE[0][0] = e1; EDGE[1][0] = r1;
    }
  }

  const SIN = f32(256); for (let i = 0; i < 256; i++) SIN[i] = Math.sin(i / 256 * TAU);
  /* Кромка: витой кант. В полёте она отворачивается и показывает золотую подкладку. */
  function edgeTone(h, e, y) { const q = Q, x = h ? W - e : e, r = Math.min(ROWS - 1, y / RH | 0), k = q.mask * art.title[r * 201 + 100], m = (1 - k) * (1 - 0.7 * k); return tone((pool(q.a, x, y) + pool(q.b, x, y)) * 0.34 * m + q.amb * 0.55 + 0.30 * q.foot * Math.exp(-(842 - y) / 112)); }
  function trim(y, e, dir, t, shut, stop) {
    if (e < -1) return;
    const o = y * W, n0 = up(e);
    let turn = 0;
    if (!shut) {
      for (let X = Math.max(0, n0); X < n0 + 9 && X < stop; X++) PIX[o + (dir > 0 ? X : W - 1 - X)] = 0;       // чистится только ничейное, не соседняя половина
      const T = Q.T, s = Math.sin(y * 0.0074 - T * 7.6 + 1.1) * 0.75 + Math.sin(y * 0.0151 - T * 4.1) * 0.35; turn = s > 0 ? s * (50 * step(0.02, 0.22, T) - 36 * step(0.45, 1.3, T)) : 0;
      const lit = 0.40 + 0.62 * t, n = up(turn);
      for (let i = 1; i <= n; i++) { const X = n0 - i, d = e - X - 0.5; if (X < 0 || X >= W || d > turn) continue; const k = d / turn, c = art.gold[clamp(lit * (0.40 + 0.60 * SIN[k * 96 + 14 & 255] + 0.13 * SIN[(y * 0.62 + d * 2.6 + 40) & 255]) * 255, 0, 236) | 0], a = d < 0.5 && X < stop - 1 ? clamp(d + 0.5, 0, 1) : 1; PIX[o + (dir > 0 ? X : W - 1 - X)] = a === 1 ? c : c & 0xffffff | a * 255 << 24; }
      const cast = 175 * step(0, 16, turn);
      if (cast > 4) for (let i = 0; i < 18; i++) { const X = down(e - turn - 8) - i; if (X < 0 || X >= W) continue; const p = o + (dir > 0 ? X : W - 1 - X); if (PIX[p]) PIX[p] = over(PIX[p], 0x0a0308, (1 - i / 18) * cast | 0); }          // тень от отворота
    }
    const c0 = e - turn, n = up(c0), edge = turn < 0.6;
    for (let i = 1; i <= 9; i++) {
      const X = n - i, d = c0 - X - 0.5; if (X < 0 || X >= W || d > 8.4) continue;
      const body = SIN[Math.min(127, d * 15 + 8 | 0)], w = SIN[(y + d * 1.5) * 23.3 & 255], c = art.gold[clamp((t * (0.60 + 0.46 * body + 0.22 * w * body) + 0.02) * 255, 0, 255) | 0], a = d < 0.5 && X < stop - 1 ? clamp(d + 0.5, 0, 1) : 1, p = o + (dir > 0 ? X : W - 1 - X);
      PIX[p] = a === 1 || shut || !edge ? c : c & 0xffffff | a * 255 << 24;
    }
  }

  const HG = f32(ROWS * 101);
  function mist() {                                       // свет луча в воздухе перед тканью, крупной сеткой
    for (let r = 0; r < ROWS; r++) for (let i = 0; i <= 100; i++) { const x = i * 16, y = r * RH; HG[r * 101 + i] = Math.min(63, (air(Q.a, x, y) + air(Q.b, x, y)) * 58 * (1 - 0.46 * art.title[r * 201 + i * 2])); }
  }
  function haze(y) {
    const r = Math.min(ROWS - 2, y / RH | 0), f = y / RH - r, p = r * 101; let v = HG[p] + (HG[p + 101] - HG[p]) * f;
    for (let i = 1, x = 0; i <= 100; i++) { const w = HG[p + i] + (HG[p + i + 101] - HG[p + i]) * f, d = (w - v) * 0.25; for (let k = 0; k < 4; k++, x++, v += d) HB[x] = (v | 0) << 10; v = w; }
  }

  /* Боковая вышивка: столбцы экрана → столбцы узора с точностью до половины нити. */
  const BAND0 = 36, SB = [new Int16Array(MID), new Int16Array(MID)], SX = [new Int16Array(BW + 2), new Int16Array(BW + 2)];
  function sideMap(h) {
    const m = SB[h], X = SX[h], k0 = (BAND0 - U0) / DU | 0, k1 = up((BAND0 + BW - U0) / DU), j0 = (BAND0 - U0) * FINE; let u = 0, i = 0;
    for (let k = k0; k < k1; k++) { const x0 = NX[k], x1 = NX[k + 1], s = SEG / (x1 - x0), e = Math.min(MID, up(x1 - 0.5)); for (i = Math.max(0, up(x0 - 0.5)); i < e; i++) { const j = (k * SEG + (i + 0.5 - x0) * s | 0) - j0; if (j < 0) continue; if (j >= BW * FINE - 1) break; m[i] = j; while (u <= (j / FINE | 0)) X[u++] = i; } }
    while (u < BW + 2) X[u++] = i;
  }
  function sideBand(h, y0) {
    const m = SB[h], X = SX[h], M = art.band.m, R = art.band.r, sewn = art.sewn, a = X[8], dense = X[BW - 8] - a, soft = 0.68 * clamp(dense / (BW - 16) * 2.2 - 0.35, 0, 1); if (soft < 0.02) return;
    for (let y = y0; y < y0 + BAND; y++) {
      const t = (y + 34) % BT, p = t * BW, o = y * W, L = art.band.runs[t];
      for (let n = 0; n < L.length; n += 2) for (let i = X[L[n]], e = X[L[n + 1]]; i < e; i++) { const j = m[i], c = p + (j / FINE | 0), v = M[c], w = o + (h ? W - 1 - i : i); if (v > 232 && soft > 0.67) PIX[w] = sewn[(PIX[w] & 255) >> 2 << 5 | R[c]]; else thread(w, v * soft | 0, R[c]); }
    }
  }

  const GA = f32(104), GB = f32(104), GP = f32(104), GN = f32(104), UX = new Int16Array(MID + 60);
  function footing(part) {                                    // рассеянный свет фестона одинаков для всех шести
    blendSwag(art.swag[0], part); if (Q.T > 0) blendSwag(art.swag[1], part);
  }
  function blendSwag(t, part) {
    const f = Q.foot * 0.30 * 4 * 1024 / 235 * 64 | 0, a = (Q.amb * 1.9 + 0.012) * 4 * 1024 / 235 * 64 | 0, n = part ? t.S.length >> 2 : t.S.length, S = t.S, B = t.B, F = t.F, A = t.A, code = t.code;
    for (let i = 0; i < n; i++) { const c = code[i]; if (c === 0) continue; const v = Math.imul(F[i], f) + Math.imul(A[i], a) >> 8; S[i] = v; B[i] = c === 1 ? VLIN[v] : GLIN[v]; }
  }
  function spanMap(h, y) {                                // столбцы экрана → столбцы фестона
    const M = art.swagX; let end = 0; row(h, y, Q.T);
    for (let k = 0; k < K; k++) { const x0 = NX[k], x1 = NX[k + 1], s = SEG / (x1 - x0), e = Math.min(MID + 40, up(x1 - 0.5)); for (let i = Math.max(0, up(x0 - 0.5)); i < e; i++) { UX[i] = M[k * SEG + (i + 0.5 - x0) * s | 0]; end = i + 1; } }
    for (let i = end; i < end + 20 && i < MID + 60; i++) UX[i] = FW - 1;
  }
  function swag(h, y0, end) {
    const q = Q, so = h ? q.b : q.a, si = h ? q.a : q.b, shut = q.T <= 0, kO = 1024 / 235, P = PIX, d = h ? -1 : 1, full = art.swag[0], thin = art.swag[1];
    end = Math.min(MID + 20, up(end)); if (end <= 0) return;
    for (let i = 0; i <= 52; i++) { const X = i * 16, x = h ? W - X : X; GA[i] = pool(so, x, y0) * kO; GB[i] = pool(si, x, y0) * kO; GP[i] = pool(so, x, y0 + BAND) * kO - GA[i]; GN[i] = pool(si, x, y0 + BAND) * kO - GB[i]; }
    if (!shut) spanMap(h, y0 + 4);
    for (let y = y0; y < y0 + BAND && y < FH; y++) {
      const o = y * W + (h ? W - 1 : 0), f = (y - y0) / BAND, c0 = full.c0[y], c1 = full.c1[y];
      for (let s = 0; s < (shut ? 3 : 1); s++) {
        const x0 = shut ? s * 267 + c0 : 0, x1 = shut ? Math.min(MID, s * 267 + Math.min(c1, s === 2 ? FW : 267)) : end, shift = y * FW - s * 267;
        for (let X = x0; X < x1;) {
          const c = X >> 4, e = Math.min(x1, c + 1 << 4), l0 = GA[c] + GP[c] * f, n0 = GB[c] + GN[c] * f, dl = (GA[c + 1] + GP[c + 1] * f - l0) * 0.0625, dn = (GB[c + 1] + GN[c + 1] * f - n0) * 0.0625, dark = l0 + n0 + dl + dn === 0; let l = l0 + dl * (X & 15), n = n0 + dn * (X & 15), w = o + X * d;
          if (shut) {
            if (dark) { const B = full.B, code = full.code; for (let m = shift + X; X < e; X++, m++, w += d) { const k = code[m]; if (k === 0) continue; P[w] = k < 3 ? B[m] : over(P[w], B[m], k); } continue; }
            const O = full.O, I = full.I, S = full.S, code = full.code;
            for (let m = shift + X; X < e; X++, m++, l += dl, n += dn, w += d) {
              const k = code[m]; if (k === 0) continue;
              let v = O[m] * l + I[m] * n + S[m] | 0; if (v > 4095) v = 4095;
              if (k === 1) { const z = VLIN[v]; P[w] = z; if (X + 1 < e && code[m + 1] === 1) { X++; m++; l += dl; n += dn; w += d; P[w] = z; } }       // бархат гладок по горизонтали: точки парами
              else P[w] = k === 2 ? GLIN[v] : over(P[w], GLIN[v], k);
            }
          } else {                                        // собранная ткань читает сжатую копию, чтобы бахрома не рябила
            const small = Math.abs(UX[e - 1] - UX[X]) > 2.4 * (e - 1 - X), t = small ? thin : full, z = small ? 2 : 0, p = y * t.w, O = t.O, I = t.I, S = t.S, code = t.code;
            for (; X < e; X++, l += dl, n += dn, w += d) {
              const m = p + (UX[X] >> z), k = code[m]; if (k === 0) continue;
              let v = O[m] * l + I[m] * n + S[m] | 0; if (v > 4095) v = 4095;
              if (k === 1) P[w] = VLIN[v]; else if (k === 2) P[w] = GLIN[v]; else P[w] = P[w] ? over(P[w], GLIN[v], k) : GLIN[v] & 0xffffff | k << 24;
            }
          }
        }
      }
    }
  }

  /* Низ: вышитая кайма, галун, бахрома и отражение в лакированном полу. По столбцам:
     у каждого своя высота — складка, вышедшая к зрителю, висит на экране ниже.        */
  const VELVET = 93;                                      // полос бархата, ниже — галун, бахрома, пол
  function hem(part) {
    const T = Q.T, floor = Q.floor * 255 | 0;
    if (T > 0) PIX.fill(0, VELVET * BAND * W, H * W);
    for (let h = 0; h < 2; h++) {
      let lum = 0; row(h, T > 0 ? 834 : 798, T); const h0 = art.cloth[h].h0, cord = NX[K] - 9, lim = T > 0 ? MID + 20 : MID + 10;
      for (let k = part ? 88 : 0; k < K; k++) {
        const x0 = NX[k], x1 = NX[k + 1], s = SEG / (x1 - x0), z = 3 + clamp(NZ[k], -30, 60) * 0.11, e = Math.min(lim, up(x1 - 0.5)), small = s > 2.3 * FINE, tex = small ? art.hem4 : art.hem, per = FINE * (small ? 4 : 1), period = small ? HW >> 2 : HW;
        for (let i = Math.max(0, up(x0 - 0.5)); i < e; i++) { const j = k * SEG + (i + 0.5 - x0) * s | 0, off = z + h0[j] * 0.20, d = off | 0, u = (j / per | 0) % period, o = (HEM + d) * W + (h ? W - 1 - i : i), c = PIX[o + 62 * W]; if (c !== 0) lum = (c & 255) >> 2 << 5; hemline(tex.m, tex.r, tex.runs[u], u * (HH + 1), o, (off - d) * 256 | 0, floor, lum, i < cord, i & 1 ? (h ? 1 : -1) : 0); }
      }
    }
  }
  function hemline(M, R, L, c, o, f, floor, lum, sewn, twin) {
    const P = PIX, G = art.gild, S = art.sewn, n = 256 - f, all = W * H, dark = floor << 24 | 0x060309;
    if (sewn) for (let r = 0; r < L.length; r += 2) for (let v = L[r], b = L[r + 1]; v <= b; v++) { const p = c + v, m = M[p] * n + (v ? M[p - 1] * f : 0) >> 8, w = o + v * W; if (P[w] === 0) continue; if (m > 196) P[w] = S[(P[w] & 255) >> 2 << 5 | R[p]]; else if (m > 6) thread(w, m, R[p]); }
    let w = o + 67 * W, v = 67;
    for (; v < 83; v++, w += W) { const p = c + v, m = M[p] * n + M[p - 1] * f >> 8; P[w] = m > 250 ? G[lum | R[p]] : over(v < 74 ? P[w] : dark | 0xff000000, G[lum | R[p]], m); }
    for (; v < HH && w < all; v++, w += W) { const p = c + v, m = M[p] * n + M[p - 1] * f >> 8, q = over(dark, G[lum | R[p]], m); P[w] = floor === 255 ? q : q & 0xffffff | (m > floor ? m : floor) << 24; }
    if (floor === 0) return;                              // ниже — пол, точки парами
    if (twin) { for (; w < all; w += W) P[w] = P[w + twin]; return; }
    for (let a = w - 9 * W, g = 920; w < all; w += W, a -= W, g -= 22) { const q = P[a], b = g > 0 ? g / 10 | 0 : 0; P[w] = floor << 24 | (Math.imul(q & 0xff00ff, b) >>> 8 & 0xff00ff) + 0x050008 | (Math.imul(q >>> 8 & 255, b) & 0xff00) + 0x200; }
  }

  function stars(part) {
    const t = art.star;
    for (const s of art.stars) {
      if (part && s.y > 300) continue;
      row(s.h, s.y, Q.T); const k = (s.U - 20 - U0) / DU, e = Math.min(K - 0.01, (s.U + 20 - U0) / DU), a = k | 0, b = e | 0, x0 = NX[a] + (NX[a + 1] - NX[a]) * (k - a), x1 = NX[b] + (NX[b + 1] - NX[b]) * (e - b), m = SW / (x1 - x0);
      s.x = s.h ? W - (x0 + x1) / 2 : (x0 + x1) / 2; if (x1 < 0) continue;
      for (let y = 0; y < SW; y++) for (let X = Math.max(0, up(x0)); X < x1; X++) { const c = (s.h ? x1 - X : X - x0) * m | 0, p = y * SW + (c < 0 ? 0 : c > SW - 1 ? SW - 1 : c), q = t.m[p]; if (q) thread((s.y - 20 + y) * W + (s.h ? W - 1 - X : X), q * 0.92 | 0, t.r[p]); }
    }
  }

  /* Кусок карты под углом: пишет золото под двумя прожекторами прямо в кадр. */
  function stamp(t, px, py, r, v0, v1, w, L, R, amb) {
    const c = Math.cos(r), s = Math.sin(r), n = v1 - v0 + 0.6, hw = w / 2, a = -hw * c, b = hw * c, e = n * s, i = hw * s, j = n * c, A = t.a, S = t.s, B = t.t, tw = t.w, end = Math.min(tw * t.h, v1 * 2 * tw + tw), k = 1024 / 255;
    const y0 = Math.max(0, down(py - Math.abs(i) + Math.min(0, j))), y1 = Math.min(H - 1, up(py + Math.abs(i) + Math.max(0, j))), du = c * 2, dv = s * 2, v2 = Math.min(n * 2, (end / tw | 0) - v0 * 2) - 0.001, left = px + Math.min(a, b) + Math.min(0, e), right = px + Math.max(a, b) + Math.max(0, e);
    amb *= k; L *= k; R *= k;
    for (let y = y0; y <= y1; y++) {                      // строка: только точки внутри куска
      const dy = y + 0.5 - py, u0 = (hw - dy * s) * 2, w0 = dy * c * 2; let lo = left - px, hi = right - px;
      if (du > 1e-4) { lo = Math.max(lo, -u0 / du); hi = Math.min(hi, (tw - 0.001 - u0) / du); }
      if (dv > 1e-4) { lo = Math.max(lo, -w0 / dv); hi = Math.min(hi, (v2 - w0) / dv); } else if (dv < -1e-4) { lo = Math.max(lo, (v2 - w0) / dv); hi = Math.min(hi, -w0 / dv); } else if (w0 < 0 || w0 > v2) continue;
      const x0 = Math.max(0, up(px + lo - 0.5)), x1 = Math.min(W - 1, down(px + hi - 0.5)), o = y * W; let u = u0 + (x0 + 0.5 - px) * du, v = w0 + (x0 + 0.5 - px) * dv + v0 * 2;
      for (let x = x0; x <= x1; x++, u += du, v += dv) {
        const q = u | 0, l = (v | 0) * tw, m = A[l + q]; if (m < 8) continue;
        let I = S[l + q] * amb + B[l + q] * L + B[l + tw - 1 - q] * R | 0; if (I > 4095) I = 4095;
        const z = GLIN[I], g = PIX[o + x]; PIX[o + x] = m > 250 ? z : g ? over(g, z, m) : z & 0xffffff | m << 24;
      }
    }
  }
  const CUT = [0, 20, 60, 80, 100, 120, 148];
  function tassels(part) {
    const f = clamp(Q.t * FPS, 0, FRAMES - 1.001), i0 = f | 0, m = f - i0, S = art.swing, T = Q.T, t = T > 0 ? OPEN : Q.t;
    for (let i = part ? 3 : 0; i < TN; i += part ? 4 : 1) {
      const h = i >> 2, X = fabricX(h, TIES[i & 3], 42), x = h ? W - X : X; if (X < -100) continue;
      const a = (i0 * TN + i) * 2, b = a + TN * 2, sh = shiver(i, t) * (T > 0 ? 1 - step(0, 0.1, T) : 1), th = mix(S[a], S[b], m) + sh * 0.6, ph = mix(S[a + 1], S[b + 1], m) + sh, L = Math.min(1.1, pool(Q.a, x, 115)) * 0.95, R = Math.min(1.1, pool(Q.b, x, 115)) * 0.95, amb = 0.15 + Q.amb * 2.2 + Q.foot * 0.26;
      let px = x, py = 42;
      for (let k = 0; k < 6; k++) { const r = k === 0 ? th : k === 1 ? mix(th, ph, 0.5) : ph + (ph - th) * 0.16 * (k - 2), n = CUT[k + 1] - CUT[k], lap = k > 1 ? 4 : 0, sn = Math.sin(r), cs = Math.cos(r); stamp(art.tassel, px - sn * lap, py - cs * lap, r, CUT[k] - lap, CUT[k + 1], QW, L, R, amb); px += sn * n; py += cs * n; }       // секции внахлёст: на изгибе нет щелей
      stamp(art.rosette, x, 42 - RQ / 2, 0, 0, RQ, RQ, L, R, amb);
    }
  }

  /* ── Поверх ткани: рампа, огоньки, пыль, искры ─────────────────────────── */

  function fabricX(h, U, y) { row(h, y, Q.T); const v = clamp((U - U0) / DU, 0, K - 0.001), i = v | 0; return NX[i] + (NX[i + 1] - NX[i]) * (v - i); }
  function glow(img, x, y, w, h, a) { if (a > 0.008) { g.globalAlpha = a > 1 ? 1 : a; g.drawImage(img, x - w / 2, y - h / 2, w, h); } }
  function dab(img, x, y, a) { if (a > 0.008) { g.globalAlpha = a > 1 ? 1 : a; g.drawImage(img, x - img.width / 2 | 0, y - img.height / 2 | 0); } }       // готовый размер, целые точки

  function ramplights() {
    const q = Q, T = q.T, edge = T > 0 ? lead(T - 0.06) : MID;
    for (const x of art.lamps) {
      const X = Math.min(x, W - x), alive = T <= 0 ? 1 : Math.max(step(X + 46, X + 120, edge), 1 - step(0, 0.08, T)) * step(1.2, 0.85, T); if (alive <= 0) continue;
      const p = Math.min(1.1, q.foot / 0.66) * alive * (0.94 + 0.06 * Math.sin(q.t * 3.1 + x));
      g.globalCompositeOperation = 'lighter'; dab(art.lampGlow, x, 852, 0.62 * p);
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = alive; g.drawImage(art.lamp, x - LW / 2, H - LH + 4 + ((1 - alive) * 30 | 0));
      g.globalCompositeOperation = 'lighter'; dab(art.lampSlit, x, 862, 0.90 * p);
    }
  }

  /* Огоньки по кайме ламбрекена. */
  function garland() {
    const q = Q, dim = q.T > 0 ? 1 - step(2.2, 3.5, q.T) : 1 - 0.35 * step(6, 7.1, q.t);
    for (let h = 0; h < 2; h++) for (let r = 0; r < 7; r++) {
      row(h, 60 + r * 14, q.T);
      for (const b of art.bulbs[r]) { const v = (b.U - U0) / DU, i = Math.min(K - 1, v | 0), X = q.T > 0 ? NX[i] + (NX[i + 1] - NX[i]) * (v - i) : b.U; if (X < -8) continue; const p = dim * (0.56 + 0.34 * Math.sin(q.t * (1.3 + b.k) + b.f + h)) * step(0, 0.9, q.t + b.f * 0.06), x = h ? W - X : X; dab(art.bulbGlow, x, b.y, 0.62 * p); dab(art.bulbCore, x, b.y, p); }
    }
  }

  function dust() {
    const q = Q, t = q.t; if (q.T > 0.1) return;
    for (const d of art.dust) {
      const x = ((d.x + t * d.vx + 14 * Math.sin(t * d.f + d.p)) % W + W) % W, y = ((d.y - t * d.vy + 10 * Math.cos(t * d.f * 0.8 + d.p)) % H + H) % H, l = air(q.a, x, y) + air(q.b, x, y);
      if (l > 0.02) glow(art.white, x, y, d.r, d.r, l * d.a * (0.75 + 0.35 * Math.sin(t * d.f * 3 + d.p)) * (1 - 0.35 * title(x, y)) * (q.T > 0 ? 1 - q.T * 10 : 1));
    }
  }

  /* Шитые звёзды отвечают на луч крупной искрой. */
  function glints() {
    for (const s of art.stars) { const l = pool(Q.a, s.x, s.y) + pool(Q.b, s.x, s.y), k = step(0.42, 0.95, l) * (0.72 + 0.28 * Math.sin(Q.t * 2.6 + s.U)); if (k > 0.02 && s.x > -60 && s.x < W + 60) { const r = 58 + 34 * k; glow(art.flare, s.x - (s.h ? -2 : 2), s.y - 2, r, r, 0.80 * k); } }
  }

  /* Граница, за которую в части Б не выходит ни одна точка. */
  const reach = T => T <= 0 ? MID : T < 0.72 ? mix(MID + 60, 255, Math.pow(T / 0.72, 1.9)) : mix(255, 63, step(0.84, 1.49, T));

  function sparks() {
    const T = Q.T; if (T <= 0.02) return;
    const lim = reach(T);
    for (const s of art.sparks) {
      const a = (T - s.b) / s.l; if (a <= 0 || a >= 1) continue;
      const y = s.y - s.up * (1 - Math.exp(-2.6 * a)) / 0.93, X = fabricX(s.h, s.U, clamp(y, 0, H)) + s.d * Math.sin(a * 5 + s.p), room = clamp((lim - X) / 16, 0, 1), k = Math.min(1, a * 9) * Math.pow(1 - a, 1.3) * room * (0.72 + 0.28 * Math.sin(T * 23 + s.p)); if (k < 0.02 || X < -30) continue;
      const x = s.h ? W - X : X; if (s.big) glow(art.flare, x, y, s.r, s.r, k); else { glow(art.warm, x, y, s.r * 3.2, s.r * 3.2, k * 0.85); glow(art.white, x, y, s.r, s.r, k); }
    }
  }

  function prepare() {
    const a = art = {}, rnd = dice(20);
    velvetTables();
    a.cloth = [weave(5), weave(12)];
    a.sim = simulate();
    a.swing = swing();
    a.wig = f32(2 * (BANDS + 1) * (K + 1));
    for (let h = 0; h < 2; h++) for (let b = 0; b <= BANDS; b++) for (let k = 0; k <= K; k++) { const U = UK[k], v = b / BANDS; a.wig[(h * (BANDS + 1) + b) * (K + 1) + k] = v * (7.5 * Math.sin(U * 0.0125 + v * 3.1 + h * 2) + 4 * Math.sin(U * 0.034 - v * 5 + h)); }
    // Ворс: вертикальные волокна и мягкие заломы
    a.nap = f32((BANDS + 1) * M1);
    { const w = 48, rows = 20, wide = f32(rows * M1), fine = f32(M1); let seed = 9;
      for (let r = 0; r < rows; r++) { const c = []; for (let i = 0; i < w; i++) c.push(rnd() * 34 - 17); for (let j = 0; j < M1; j++) { const u = j / 35, i = u | 0, e = u - i; wide[r * M1 + j] = c[i] + (c[i + 1] - c[i]) * e * e * (3 - 2 * e); } }
      for (let b = 0; b <= BANDS; b++) {
        const v = b / 6, r = (v | 0) * M1, f = v - (v | 0), m = f * f * (3 - 2 * f), o = b * M1;
        for (let j = 0; j < M1; j++) { seed = Math.imul(seed, 1664525) + 1013904223 | 0; const n = fine[j] = fine[j] * 0.62 + (seed >> 8) * 6.55e-8; a.nap[o + j] = 11 * n + wide[r + j] + (wide[r + M1 + j] - wide[r + j]) * m; }
      } }
    a.lamps = []; for (let i = 0; i < 7; i++) a.lamps.push(62 + i * 113, W - 62 - i * 113);
    a.footX = f32(201); for (let i = 0; i <= 200; i++) { let s = 0; for (const x of a.lamps) s += Math.exp(-Math.pow((i * 8 - x) / 44, 2)); a.footX[i] = 0.58 + 0.42 * s; }
    a.swagX = new Int16Array(M1); for (let j = 0; j < M1; j++) { const U = Math.max(0, U0 + j / FINE), i = Math.min(2, U / 267 | 0); a.swagX[j] = Math.min(FW - 1, U - i * 267 | 0); }
    a.shadow = f32(ROWS * (K + 1));
    for (let r = 0; r < ROWS; r++) for (let k = 0; k <= K; k++) { const U = clamp(UK[k], 0, 799), X = (U % 267) / 133.5 - 1, y = sag(X) + 22; a.shadow[r * (K + 1) + k] = 0.16 + 0.84 * step(y - 18, y + 92, r * RH); }
    a.title = f32(ROWS * 201); for (let r = 0; r < ROWS; r++) for (let i = 0; i <= 200; i++) a.title[r * 201 + i] = title(i * 8, r * RH);
    a.wing = f32(201); for (let i = 0; i <= 200; i++) { const x = Math.min(i, 200 - i) * 8; a.wing[i] = 0.055 * Math.exp(-x * x / 26000); }
    a.band = bakeBand();
    [a.hem, a.hem4] = bakeHem();
    a.star = bakeStar();
    a.swag = bakeSwag();
    a.tassel = bakeTassel(); a.rosette = bakeRosette();
    a.lamp = bakeLamp(); a.flare = flare();
    a.warm = halo([255, 168, 80]); a.white = halo([255, 234, 196]);
    a.lampGlow = sized(a.warm, 150, 84); a.lampSlit = sized(a.white, 64, 18); a.bulbGlow = sized(a.warm, 30, 30); a.bulbCore = sized(a.white, 8, 8);
    // Цвет: тон → рубин или бронза, к рубину прибавлена дымка луча
    const back = f32(256), at = (keys, v) => { const c = ramp(keys, v); return pack(c[0], c[1], c[2]); };
    a.lut = new Int32Array(64 * 1024); a.lutB = new Int32Array(1024);
    for (let i = 0; i < 1024; i++) { const v = clamp((i - DARK) / SPAN, 0, 1), c = ramp(RUBY, v); for (let k = 0; k < 64; k++) a.lut[k * 1024 + i] = pack(c[0] + k * 0.82, c[1] + k * 0.54, c[2] + k * 0.30); a.lutB[i] = at(BRONZE, v); back[Math.min(255, c[0] | 0)] = v; }
    for (let i = 1; i < 256; i++) if (back[i] < back[i - 1]) back[i] = back[i - 1];
    a.gold = new Int32Array(256); for (let i = 0; i < 256; i++) a.gold[i] = at(GOLD, i / 255);
    a.gild = new Int32Array(64 * 32); for (let i = 0; i < 64; i++) for (let r = 0; r < 32; r++) { const v = back[i * 4 + 2]; a.gild[i << 5 | r] = at(GOLD, clamp(v * 0.98 + 0.07 + (r - 16) / 16 * 0.30 * (0.25 + v), 0, 1)); }
    a.sewn = new Int32Array(64 * 32); for (let i = 0; i < 64; i++) { const c = ramp(RUBY, back[i * 4 + 2]), v = pack(c[0], c[1], c[2]) | 0; for (let r = 0; r < 32; r++) a.sewn[i << 5 | r] = over(v, a.gild[i << 5 | r], 184); }       // нить, уже смешанная с бархатом
    a.vlin = new Int32Array(4096); a.vlinB = new Int32Array(4096); a.glin = new Int32Array(4096);
    for (let i = 0; i < 4096; i++) { const v = tone(i / 1024); a.vlin[i] = at(RUBY, v); a.vlinB[i] = at(BRONZE, v); a.glin[i] = at(GOLD, v); }
    a.mixV = new Int32Array(4096); a.mixL = new Int32Array(1024);
    a.stars = [];
    for (let h = 0; h < 2; h++) for (const s of [[206, 312], [250, 498], [188, 664], [330, 702], [452, 203], [604, 706], [688, 206]]) a.stars.push({ h, U: s[0], y: s[1], x: 0 });
    a.bulbs = [[], [], [], [], [], [], []];
    for (let i = 0; i < 3; i++) for (let m = 0; m < 9; m++) { const u = (m + 0.5) / 9 * 267, y = sag(u / 133.5 - 1) + 5; a.bulbs[clamp(Math.round((y - 60) / 14), 0, 6)].push({ U: i * 267 + u, y, f: rnd() * TAU, k: rnd() * 1.4 }); }
    a.dust = []; for (let i = 0; i < 90; i++) { const big = rnd() < 0.14; a.dust.push({ x: rnd() * W, y: rnd() * H, vx: 6 + rnd() * 16, vy: 4 + rnd() * 14, f: 0.4 + rnd() * 0.8, p: rnd() * TAU, r: big ? 16 + rnd() * 14 : 4.5 + rnd() * 5, a: big ? 0.42 : 1.5 }); }
    a.sparks = []; for (let i = 0; i < 260; i++) { const big = rnd() < 0.09, b = 0.02 + 1.10 * Math.pow(rnd(), 1.6); a.sparks.push({ h: i & 1, U: MID - 6 - 300 * Math.pow(rnd(), 1.5), y: 150 + rnd() * 740, up: 150 + 330 * rnd(), b, l: 0.6 + 0.9 * rnd(), d: 4 + 9 * rnd(), p: rnd() * TAU, big, r: big ? 26 + rnd() * 26 : 3.4 + rnd() * 4.6 }); }
    a.img = new ImageData(W, H); a.pix = new Int32Array(a.img.data.buffer); a.buf = null;
  }

  function tint(k) {                                      // переход рубина в бронзу
    const a = art; if (k <= 0) { LUT = a.lut; VLIN = a.vlin; return; }
    const m = k * 256 | 0, n = 256 - m, blend = (x, y, o, c) => { for (let i = 0; i < c; i++) { const p = x[i], q = y[i]; o[i] = 0xff000000 | (Math.imul(p & 0xff00ff, n) + Math.imul(q & 0xff00ff, m)) >>> 8 & 0xff00ff | (Math.imul(p >>> 8 & 255, n) + Math.imul(q >>> 8 & 255, m)) & 0xff00; } };
    blend(a.lut, a.lutB, a.mixL, 1024); blend(a.vlin, a.vlinB, a.mixV, 4096); LUT = a.mixL; VLIN = a.mixV;
  }

  function paint(t, part) {                               // весь растр ткани, без холста; part — короткая репетиция
    cue(t); pose(t); PIX = art.pix; GLIN = art.glin; tint(Q.tint); footing(part);
    const shut = Q.T <= 0;
    if (part) { shade(3, 6); cloth(13, 13 + part); } else { shade(shut ? 1 : 0, ROWS - 1); cloth(shut ? 4 : 0, VELVET); }
    hem(part); stars(part); tassels(part);
  }
  function frame(t) {
    paint(t);
    const c = g.canvas, shut = Q.T <= 0, n = shut ? MID : Math.min(MID, Math.ceil(reach(Q.T)));
    if (c.width === W && c.height === H) { if (n === MID) g.putImageData(art.img, 0, 0); else { g.putImageData(art.img, 0, 0, 0, 0, n, H); g.putImageData(art.img, 0, 0, W - n, 0, n, H); } }
    else { if (!art.buf) art.buf = sheet(W, H, true); art.buf.putImageData(art.img, 0, 0); g.drawImage(art.buf.canvas, 0, 0); }      // холст другого размера
    if (!shut) { g.beginPath(); g.rect(0, 0, n, H); g.rect(W - n, 0, n, H); g.clip(); }
    overlay();
  }
  function overlay() { g.globalCompositeOperation = 'lighter'; garland(); ramplights(); dust(); glints(); sparks(); }
  function rehearse() {                                   // прогрев: код обеих частей готов до первого кадра
    g = sheet(64, 36); g.scale(0.04, 0.04);
    for (const t of [3.4, 8.5, 6.4, 8.05, 2.2, 8.2, 7.4]) { paint(t, 6); overlay(); }
    g = null;
  }

  window.ZCurtain = {
    mount(canvas) { target = canvas.getContext('2d'); if (art) return; prepare(); rehearse(); },
    draw(seconds) {
      if (!target || !art) return;
      const c = target.canvas, t = clamp(+seconds || 0, 0, 1e6);
      g = target; g.save();
      try {
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowColor = 'transparent'; if ('filter' in g) g.filter = 'none';
        g.clearRect(0, 0, c.width, c.height);
        if (t >= END) return;
        g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0); g.lineCap = 'round'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low';
        frame(t);
      } finally { g.restore(); g = null; }
    },
    destroy() { if (target) { target.save(); target.setTransform(1, 0, 0, 1, 0, 0); target.clearRect(0, 0, target.canvas.width, target.canvas.height); target.restore(); } art = null; target = null; PIX = LUT = VLIN = GLIN = null; }
  };
})();

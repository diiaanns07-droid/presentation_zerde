/* ZRailNight — «Новогодний экспресс». Визуальная поэма, 15 секунд.

   window.ZRailNight = { mount(canvas), draw(seconds), destroy() }

   mount(canvas)  холст 1600×900, контекст 2D. Готовит кэши один раз.
   draw(t)        рисует кадр для секунды t. Своих часов нет: один и тот же t всегда
                  даёт один и тот же кадр, перемотка и пауза работают в любую сторону.
                  После 15 с финальный кадр продолжает жить: поезд идёт к городу, салют
                  повторяется, камера почти стоит.
   destroy()      освобождает кэши.

   Левые 44 % ширины и верхние 64 % высоты — тихое тёмно-синее небо под заголовок.
   Букв, внешних файлов, сети, звука и обработчиков нет. Состояние контекста холста
   после draw() возвращается к исходному.

   Как устроено. Это настоящая перспектива: у каждой точки есть место в метрах, камера
   летит по сплайнам, а вертикали остаются вертикалями (как у камеры со сдвигом), поэтому
   борта вагонов кладутся на экран столбцами, а снег — строками.

     0,0–3,2   луч: состав выходит из поворота, прожектор метёт степь
     3,2–7,4   вагоны: камера идёт вровень с окнами
     7,4–11,0  мост: арки с огнями, искры падают на лёд
     11,0–15   взлёт: река, город на горизонте, салют                                */

(function () {
  'use strict';

  /* ── Числа и помощники ─────────────────────────────────────────────────── */

  const W = 1600, H = 900, CX = 800;
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const ZONE_X = 704, ZONE_Y = 576;            // тихая зона под заголовок

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mix = (a, b, k) => a + (b - a) * k;
  const step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const soft = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
  const wrap = (v, n) => { v %= n; return v < 0 ? v + n : v; };
  const rgb = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';

  /* Случайность с зерном: никаких Math.random, кадр повторяем. */
  function dice(seed) {
    return function () {
      seed = seed + 0x6D2B79F5 | 0;
      let r = Math.imul(seed ^ seed >>> 15, 1 | seed);
      r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r;
      return ((r ^ r >>> 14) >>> 0) / 4294967296;
    };
  }

  function sheet(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  /* Кубический сплайн: скорость и ускорение камеры непрерывны, рывков нет. */
  function spline(ts, vs) {
    const n = ts.length, h = [], al = [0], l = [1], mu = [0], z = [0];
    const b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n);
    for (let i = 0; i < n - 1; i++) h[i] = ts[i + 1] - ts[i];
    for (let i = 1; i < n - 1; i++) {
      al[i] = 3 * ((vs[i + 1] - vs[i]) / h[i] - (vs[i] - vs[i - 1]) / h[i - 1]);
      l[i] = 2 * (ts[i + 1] - ts[i - 1]) - h[i - 1] * mu[i - 1];
      mu[i] = h[i] / l[i];
      z[i] = (al[i] - h[i - 1] * z[i - 1]) / l[i];
    }
    for (let j = n - 2; j >= 0; j--) {
      c[j] = z[j] - mu[j] * c[j + 1];
      b[j] = (vs[j + 1] - vs[j]) / h[j] - h[j] * (c[j + 1] + 2 * c[j]) / 3;
      d[j] = (c[j + 1] - c[j]) / (3 * h[j]);
    }
    return function (t) {
      if (t >= ts[n - 1]) return vs[n - 1];
      let i = 0;
      while (i < n - 2 && t > ts[i + 1]) i++;
      const u = t - ts[i];
      return vs[i] + u * (b[i] + u * (c[i] + u * d[i]));
    };
  }


  /* ── Путь, поезд, камера ───────────────────────────────────────────────────
     Ось X вправо, Y вверх, Z вперёд, метры. s — расстояние вдоль пути.          */

  const SPEED = 45, HEAD0 = -150;              // скорость состава и место носа при t = 0
  const CAR = 25.6, GAP = 0.9, CARS = 20, NOSE = 5.4;
  const BR0 = 166, SPAN = 64, SPANS = 4, BR1 = BR0 + SPAN * SPANS;   // мост
  const ICE = -9;                              // уровень льда
  const BANK_A = BR0 - 7, BANK_B = BR0 + 9, BANK_C = BR1 - 9, BANK_D = BR1 + 7;

  const headAt = t => HEAD0 + SPEED * t;

  /* Курс пути: правый поворот из степи, прямая, мост с лёгким изгибом, S-образный выход к городу. */
  const heading = s => -125 * RAD * (1 - soft(-185, 24, s)) - 0.42 * soft(292, 470, s) + 0.74 * soft(500, 780, s);

  const S0 = -900, S1 = 4200, pathX = new Float32Array(S1 - S0 + 1), pathZ = new Float32Array(S1 - S0 + 1);
  (function () {
    const o = 20 - S0;
    pathX[o] = 0; pathZ[o] = 20;
    let x = 0, z = 20;
    for (let i = o; i < S1 - S0; i++) { const a = heading(S0 + i + 0.5); pathX[i + 1] = x += Math.sin(a); pathZ[i + 1] = z += Math.cos(a); }
    x = 0; z = 20;
    for (let i = o; i > 0; i--) { const a = heading(S0 + i - 0.5); pathX[i - 1] = x -= Math.sin(a); pathZ[i - 1] = z -= Math.cos(a); }
  })();

  /* Точка в стороне o (вправо от пути) на расстоянии s. */
  const at = { x: 0, z: 0 };
  function track(s, o) {
    const u = clamp(s - S0, 0, S1 - S0 - 1.001), i = u | 0, k = u - i, a = heading(s);
    at.x = pathX[i] + (pathX[i + 1] - pathX[i]) * k + Math.cos(a) * o;
    at.z = pathZ[i] + (pathZ[i + 1] - pathZ[i]) * k - Math.sin(a) * o;
    return at;
  }

  const KT = [0, 0.8, 1.6, 2.4, 3.2, 4.2, 5.4, 6.6, 7.6, 8.6, 9.7, 11.1, 12.8, 15, 20];
  const fly = {
    x: spline(KT, [6, 2.5, -0.5, -5, -8.4, -8.2, -6.9, -6.6, -9.5, -16.5, -22, -25.5, -27.5, -28, -28]),
    z: spline(KT, [-176, -140, -101, -62, -29, 3, 44, 88, 125, 159, 189, 212, 223, 228, 229.5]),
    h: spline(KT, [5.0, 4.6, 4.0, 3.4, 3.0, 2.7, 2.55, 2.65, 2.7, 1.5, -1.3, 3.6, 12.0, 14.6, 14.9]),
    a: spline(KT, [25, 26, 22, 12.5, 8.0, 6.8, 5.4, 4.4, 3.8, 3.2, 2.0, 0.2, -1.8, -2.6, -2.6]),
    y: spline(KT, [604, 604, 605, 607, 609, 610, 611, 611, 610, 607, 604, 602, 600, 600, 600]),
    f: spline(KT, [1160, 1150, 1130, 1100, 1080, 1080, 1080, 1080, 1080, 1080, 1080, 1080, 1080, 1080, 1080])
  };

  function lens(t, c) {
    // Воздушный удар, когда нос проходит рядом: камеру качнуло, и она успокоилась
    const hit = Math.max(0, t - 2.55), gust = hit > 0 ? Math.exp(-hit * 1.7) * Math.sin(hit * 9.5) : 0;
    const a = fly.a(t) * RAD + gust * 0.0035 + Math.sin(t * 0.9) * 0.0012;
    c.x = fly.x(t); c.z = fly.z(t);
    c.h = fly.h(t) + gust * 0.10 + Math.sin(t * 1.7) * 0.012;
    c.y = fly.y(t) - gust * 3; c.f = fly.f(t);
    c.a = a; c.s = Math.sin(a); c.c = Math.cos(a);
    return c;
  }

  const cam = {}, was = {};                    // камера сейчас и на выдержку раньше
  const SHUTTER = 1 / 48;

  /* Проекция. Возвращает глубину, экранные координаты в sx, sy. */
  let sx = 0, sy = 0;
  function eye(x, y, z, c) {
    const dx = x - c.x, dz = z - c.z, d = dx * c.s + dz * c.c;
    if (d > 0.3) { sx = CX + c.f * (dx * c.c - dz * c.s) / d; sy = c.y + c.f * (c.h - y) / d; }
    return d;
  }

  /* Дымка: насколько предмет на глубине d ещё виден. */
  const clear = (d, near, far) => 1 - step(near, far, d);

  /* ── Кэш: пятна света, небо, снег ──────────────────────────────────────── */

  let art = null;

  function blob(size, stops) {
    const c = sheet(size, size), g = c.getContext('2d'), r = size / 2;
    const q = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(s => q.addColorStop(s[0], s[1]));
    g.fillStyle = q;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const halo = (c, k) => blob(128, [[0, rgb(c, 0.95 * k)], [0.12, rgb(c, 0.62 * k)], [0.34, rgb(c, 0.2 * k)], [0.66, rgb(c, 0.05 * k)], [1, rgb(c, 0)]]);

  /* Периодический шум: клеток nx×ny на лист w×h. */
  function noise(w, h, nx, ny, rnd, out, power) {
    const grid = new Float32Array(nx * ny);
    for (let i = 0; i < grid.length; i++) grid[i] = rnd() * 2 - 1;
    const ix = new Int32Array(w), jx = new Int32Array(w), fx = new Float32Array(w);
    for (let x = 0; x < w; x++) { const u = x / w * nx, i = u | 0, k = u - i; ix[x] = i; jx[x] = (i + 1) % nx; fx[x] = k * k * (3 - 2 * k); }
    for (let y = 0; y < h; y++) {
      const v = y / h * ny, j = v | 0, k = v - j, fy = k * k * (3 - 2 * k), a = j * nx, b = (j + 1) % ny * nx;
      for (let x = 0; x < w; x++) {
        const p = grid[a + ix[x]] + (grid[a + jx[x]] - grid[a + ix[x]]) * fx[x];
        const q = grid[b + ix[x]] + (grid[b + jx[x]] - grid[b + ix[x]]) * fx[x];
        out[y * w + x] += (p + (q - p) * fy) * power;
      }
    }
  }

  /* Снег под луной: рельеф из шума, свет слева. Лист повторён дважды по ширине,
     чтобы строка любой длины бралась одним куском.                               */
  function snow(size, seed, bands, relief, tint) {
    const rnd = dice(seed), hgt = new Float32Array(size * size);
    bands.forEach(b => noise(size, size, b[0], b[1], rnd, hgt, b[2]));
    const c = sheet(size * 2, size), g = c.getContext('2d'), im = g.createImageData(size, size), d = im.data;
    const m = size - 1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const slope = hgt[y * size + (x + 1 & m)] - hgt[y * size + (x - 1 & m)];
      const face = hgt[(y + 1 & m) * size + x] - hgt[(y - 1 & m) * size + x];
      const v = clamp(0.44 + slope * relief + face * relief * 0.35 + hgt[i] * 0.12, 0, 1), k = v * v * (3 - 2 * v), o = i * 4;
      for (let n = 0; n < 3; n++) d[o + n] = v < 0.5 ? mix(tint[0][n], tint[1][n], v * 2) : mix(tint[1][n], tint[2][n], (v - 0.5) * 2) + k * 3;
      d[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    g.putImageData(im, size, 0);
    return c;
  }

  /* Небо: холодный градиент с едва заметными облаками справа. Зерно ±1 уровень
     нужно только против полос на тёмном градиенте.                              */
  function paintSky() {
    const w = 800, h = 330, c = sheet(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, rnd = dice(3);
    const cloud = new Float32Array(w * h);
    noise(w, h, 5, 4, rnd, cloud, 0.55); noise(w, h, 13, 9, rnd, cloud, 0.28); noise(w, h, 34, 21, rnd, cloud, 0.12);
    const keys = [[0, 6, 14, 35], [0.3, 9, 21, 49], [0.62, 14, 33, 69], [0.86, 23, 50, 89], [1, 37, 70, 110]];
    for (let y = 0; y < h; y++) {
      const v = y / (h - 1);
      let n = 1;
      while (v > keys[n][0]) n++;
      const a = keys[n - 1], b = keys[n], k = (v - a[0]) / (b[0] - a[0]);
      for (let x = 0; x < w; x++) {
        const u = x / w, o = (y * w + x) * 4, right = step(0.42, 0.95, u);
        const lift = 0.86 + 0.14 * right, fog = (cloud[y * w + x] + 0.15) * 9 * right * step(0.05, 0.4, v) * (1 - 0.4 * v);
        const q = rnd() - 0.5;
        for (let m = 0; m < 3; m++) d[o + m] = mix(a[m + 1], b[m + 1], k) * lift + fog * [0.7, 1, 1.25][m] + q;
        d[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  /* Клуб снежной пыли. */
  function paintPuff(seed, c0, c1) {
    const n = 192, rnd = dice(seed), f = new Float32Array(n * n), c = sheet(n, n), g = c.getContext('2d'), im = g.createImageData(n, n), d = im.data;
    noise(n, n, 4, 4, rnd, f, 0.6); noise(n, n, 9, 9, rnd, f, 0.34); noise(n, n, 21, 21, rnd, f, 0.16);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, r = Math.hypot(x - n / 2, y - n / 2) / (n / 2), k = clamp(1.05 - r - (0.5 - f[i] * 0.62) * r * 1.35, 0, 1), light = clamp(0.5 + f[i] * 0.4 - (y / n - 0.5) * 0.6, 0, 1);
      for (let m = 0; m < 3; m++) d[i * 4 + m] = mix(c0[m], c1[m], light);
      d[i * 4 + 3] = 255 * k * k * (3 - 2 * k) * 0.9;
    }
    g.putImageData(im, 0, 0);
    return c;
  }

  /* ── Кэш: вагон ────────────────────────────────────────────────────────────
     Три слоя на разной глубине: наружный борт с вырезанными окнами, пассажиры в
     полуметре за стеклом и тёплый салон за ними. При движении камеры они смещаются
     друг относительно друга, поэтому за окнами настоящий объём.                  */

  const PPM = 120, SIDE_Y0 = 0.5, SIDE_Y1 = 4.1;         // борт: метры от рельса
  const ROOM_Y0 = 1.45, ROOM_Y1 = 3.35;
  const WIN = { n: 8, from: 2.3, pitch: 2.62, w: 2.06, y0: 1.80, y1: 2.96 };

  function box(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function fall(g, y0, y1, stops) {
    const q = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach(s => q.addColorStop(s[0], typeof s[1] === 'string' ? s[1] : rgb(s[1], s[2] == null ? 1 : s[2])));
    return q;
  }

  /* Уменьшенные копии: далёкие вагоны не рябят. */
  function shrink(c, levels) {
    const list = [c];
    for (let i = 1; i < levels; i++) {
      const a = list[i - 1], b = sheet(Math.max(2, a.width >> 1), Math.max(2, a.height >> 1)), g = b.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(a, 0, 0, b.width, b.height);
      list.push(b);
    }
    return list;
  }

  function paintSide(seed) {
    const w = CAR * PPM, h = (SIDE_Y1 - SIDE_Y0) * PPM, c = sheet(w, h), g = c.getContext('2d'), rnd = dice(seed);
    const Y = y => (SIDE_Y1 - y) * PPM, X = x => x * PPM;
    box(g, 2, 0, w - 4, h, 20);
    g.fillStyle = fall(g, 0, h, [[0, [58, 78, 116]], [0.035, [128, 154, 194]], [0.075, [158, 182, 218]], [0.17, [122, 146, 186]], [0.32, [108, 132, 174]],
      [0.64, [98, 120, 162]], [0.8, [70, 89, 128]], [0.885, [40, 54, 84]], [0.9, [18, 26, 44]], [1, [8, 12, 22]]]);
    g.fill();
    g.save(); g.clip();

    // Лента: гранат и золото, по ней орнамент «қошқар мүйіз»
    const r0 = Y(1.66), r1 = Y(1.34);
    g.fillStyle = fall(g, r0, r1, [[0, [176, 42, 58]], [0.5, [150, 30, 46]], [1, [104, 18, 32]]]);
    g.fillRect(0, r0, w, r1 - r0);
    g.fillStyle = 'rgb(214,170,92)'; g.fillRect(0, r0 - 5, w, 4); g.fillRect(0, r1 + 2, w, 4);
    g.strokeStyle = 'rgba(232,190,112,.92)'; g.lineWidth = 2.6; g.lineCap = 'round';
    const my = (r0 + r1) / 2;
    g.beginPath();
    for (let x = 30; x < w; x += 58) {
      g.moveTo(x, my + 11); g.lineTo(x, my - 3);
      g.moveTo(x, my - 3); g.bezierCurveTo(x - 3, my - 15, x - 20, my - 14, x - 19, my - 3); g.bezierCurveTo(x - 18, my + 6, x - 8, my + 4, x - 10, my - 2);
      g.moveTo(x, my - 3); g.bezierCurveTo(x + 3, my - 15, x + 20, my - 14, x + 19, my - 3); g.bezierCurveTo(x + 18, my + 6, x + 8, my + 4, x + 10, my - 2);
      g.moveTo(x + 29 - 4, my); g.lineTo(x + 29, my - 5); g.lineTo(x + 29 + 4, my); g.lineTo(x + 29, my + 5); g.closePath();
    }
    g.stroke();

    // Остекление одной чёрной глянцевой полосой
    const b0 = Y(3.08), b1 = Y(1.71);
    g.fillStyle = fall(g, b0, b1, [[0, [38, 52, 82]], [0.06, [14, 21, 38]], [0.6, [8, 12, 24]], [1, [16, 24, 42]]]);
    g.fillRect(0, b0, w, b1 - b0);
    g.fillStyle = 'rgba(170,196,232,.55)'; g.fillRect(0, b0 - 2, w, 2);

    // Двери по концам
    [[0.42, 1], [CAR - 1.52, -1]].forEach(d => {
      const x = X(d[0]), dw = X(1.1);
      g.fillStyle = fall(g, Y(3.5), Y(0.98), [[0, [132, 156, 196]], [0.5, [104, 127, 168]], [1, [56, 73, 110]]]);
      box(g, x, Y(3.5), dw, Y(0.98) - Y(3.5), 12); g.fill();
      g.strokeStyle = 'rgba(14,20,36,.9)'; g.lineWidth = 4; g.stroke();
      g.fillStyle = fall(g, Y(2.95), Y(1.9), [[0, [255, 214, 150]], [1, [206, 126, 66]]]);
      box(g, x + X(0.3), Y(2.95), X(0.5), Y(1.85) - Y(2.95), 14); g.fill();
      g.strokeStyle = 'rgba(12,18,32,.95)'; g.lineWidth = 6; g.stroke();
      g.fillStyle = 'rgb(222,180,104)'; g.fillRect(d[1] > 0 ? x + dw + 8 : x - 13, Y(2.35), 5, Y(1.2) - Y(2.35));
      g.fillStyle = 'rgba(255,214,150,.9)'; g.fillRect(x + 18, Y(1.0), dw - 36, 4);
    });

    // Швы, решётки, заклёпки света по кромке крыши
    g.strokeStyle = 'rgba(16,24,44,.42)'; g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i <= WIN.n; i++) { const x = X(WIN.from + i * WIN.pitch - 0.28); g.moveTo(x, Y(3.72)); g.lineTo(x, b0); g.moveTo(x, r1 + 8); g.lineTo(x, Y(0.92)); }
    g.moveTo(0, Y(3.72)); g.lineTo(w, Y(3.72));
    g.stroke();
    for (let i = 0; i < 4; i++) {
      const x = X(4.4 + i * 5.2);
      g.fillStyle = 'rgba(12,18,34,.6)';
      for (let k = 0; k < 7; k++) g.fillRect(x + k * 15, Y(1.2), 8, 24);
    }
    // Иней и наметённый снег снизу
    for (let i = 0; i < 300; i++) {
      const x = rnd() * w, y = Y(0.56 + rnd() * rnd() * 0.8), l = 16 + rnd() * 90;
      g.fillStyle = rgb([172, 200, 232], 0.03 + rnd() * 0.07);
      g.fillRect(x, y, l * 2, 2 + rnd() * 6);
    }
    g.fillStyle = 'rgba(206,226,248,.82)';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 26) g.lineTo(x, h - 7 - 9 * Math.abs(Math.sin(x * 0.013) * Math.cos(x * 0.0041 + seed)) - rnd() * 5);
    g.lineTo(w, h); g.fill();
    // Снежная шапка по кромке крыши
    g.fillStyle = 'rgba(214,230,250,.9)';
    g.beginPath(); g.moveTo(0, 0);
    for (let x = 0; x <= w; x += 30) g.lineTo(x, 7 + 7 * Math.sin(x * 0.0093 + seed) * Math.sin(x * 0.021) + rnd() * 3);
    g.lineTo(w, 0); g.fill();
    // Гирлянда под крышей
    for (let i = 0; i < 40; i++) {
      const x = X(0.34 + i * 0.64), y = Y(3.62) + 5 * Math.sin(i * 1.1), q = g.createRadialGradient(x, y, 0, x, y, 17);
      const hue = i % 5 === 2 ? [255, 120, 92] : [255, 206, 122];
      q.addColorStop(0, rgb([255, 240, 206], 1)); q.addColorStop(0.2, rgb(hue, 0.85)); q.addColorStop(1, rgb(hue, 0));
      g.fillStyle = q; g.fillRect(x - 17, y - 17, 34, 34);
    }

    // Окна: вырезаем стекло, потом рамка и тонкий холодный блик
    for (let i = 0; i < WIN.n; i++) {
      const x = X(WIN.from + i * WIN.pitch), y = Y(WIN.y1), ww = X(WIN.w), hh = Y(WIN.y0) - Y(WIN.y1);
      g.globalCompositeOperation = 'destination-out';
      box(g, x, y, ww, hh, 20); g.fillStyle = '#000'; g.fill();
      g.globalCompositeOperation = 'source-over';
      g.save(); g.clip();
      const q = g.createLinearGradient(x, y, x + ww, y + hh);
      q.addColorStop(0, 'rgba(120,164,220,.20)'); q.addColorStop(0.32, 'rgba(120,164,220,.03)'); q.addColorStop(0.62, 'rgba(120,164,220,.07)'); q.addColorStop(1, 'rgba(120,164,220,.02)');
      g.fillStyle = q; g.fillRect(x, y, ww, hh);
      // Изморозь в нижних углах
      const f = g.createRadialGradient(x + ww, y + hh, 4, x + ww, y + hh, 62);
      f.addColorStop(0, 'rgba(214,232,250,.6)'); f.addColorStop(1, 'rgba(214,232,250,0)');
      g.fillStyle = f; g.fillRect(x, y, ww, hh);
      g.restore();
      box(g, x, y, ww, hh, 20);
      g.strokeStyle = 'rgba(4,7,15,.95)'; g.lineWidth = 7; g.stroke();
      box(g, x + 4, y + 4, ww - 8, hh - 8, 17);
      g.strokeStyle = 'rgba(255,196,120,.34)'; g.lineWidth = 1.6; g.stroke();
    }
    g.restore();
    return c;
  }

  function paintRoom(seed) {
    const w = CAR * PPM, h = (ROOM_Y1 - ROOM_Y0) * PPM, c = sheet(w, h), g = c.getContext('2d'), rnd = dice(seed);
    const Y = y => (ROOM_Y1 - y) * PPM, X = x => x * PPM;
    g.fillStyle = fall(g, 0, h, [[0, [255, 226, 172]], [0.1, [255, 214, 152]], [0.3, [238, 176, 108]], [0.62, [204, 128, 70]], [0.82, [134, 70, 42]], [1, [74, 34, 26]]]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,244,216,.95)'; g.fillRect(0, Y(3.2), w, 9);
    for (let i = 0; i < WIN.n + 1; i++) {
      const x = X(WIN.from + (i - 0.5) * WIN.pitch), ww = X(1.5);
      g.fillStyle = fall(g, Y(2.92), Y(1.95), [[0, [30, 46, 84]], [1, [52, 74, 118]]]);
      box(g, x, Y(2.92), ww, Y(1.98) - Y(2.92), 12); g.fill();
      g.strokeStyle = 'rgba(110,58,34,.9)'; g.lineWidth = 6; g.stroke();
      g.fillStyle = 'rgba(150,32,44,.92)';                                    // шторы
      g.beginPath(); g.moveTo(x - 10, Y(3)); g.lineTo(x + 44, Y(3)); g.quadraticCurveTo(x + 34, Y(2.5), x + 14, Y(1.92)); g.lineTo(x - 10, Y(1.92)); g.fill();
      g.beginPath(); g.moveTo(x + ww + 10, Y(3)); g.lineTo(x + ww - 44, Y(3)); g.quadraticCurveTo(x + ww - 34, Y(2.5), x + ww - 14, Y(1.92)); g.lineTo(x + ww + 10, Y(1.92)); g.fill();
      const lx = x + ww + X(0.56), q = g.createRadialGradient(lx, Y(2.62), 2, lx, Y(2.62), 92);   // бра
      q.addColorStop(0, 'rgba(255,246,218,1)'); q.addColorStop(0.16, 'rgba(255,226,166,.75)'); q.addColorStop(1, 'rgba(255,206,130,0)');
      g.fillStyle = q; g.fillRect(lx - 92, 0, 184, h);
    }
    // Хвойная гирлянда под потолком с огоньками
    g.strokeStyle = 'rgba(30,74,54,.95)'; g.lineWidth = 9; g.beginPath();
    for (let x = 0; x <= w; x += 12) { const y = Y(3.04) + 12 * Math.abs(Math.sin(x * 0.0112)); x ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    for (let x = 10; x < w; x += 27) {
      const y = Y(3.04) + 12 * Math.abs(Math.sin(x * 0.0112)) + 3;
      g.fillStyle = ['rgb(255,238,190)', 'rgb(255,120,96)', 'rgb(255,214,120)', 'rgb(150,232,196)'][rnd() * 4 | 0];
      g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill();
    }
    return c;
  }

  /* Кто где сидит, окна от хвоста вагона к голове. Во втором вагоне рассадка под камеру:
     на 5,6 с у ближнего окна пара, на 5,9 с — ребёнок с ладошками на стекле.          */
  const SEATS = [
    [['reader'], ['cup', 'bun'], ['pair'], ['child', 'dreamer'], ['gift', 'reader'], ['bun', 'cup'], ['dreamer'], ['reader', 'gift']],
    [['cup', 'bun'], ['child'], ['pair'], ['reader', 'gift'], ['dreamer'], ['bun', 'reader'], ['cup', 'child'], ['gift']],
    [['dreamer', 'bun'], ['gift', 'cup'], ['reader'], ['pair'], ['cup', 'dreamer'], ['child', 'reader'], ['bun', 'gift'], ['cup']]
  ];

  /* Пассажиры. Единица — метр, силуэт тёплый, по верхнему краю лёгкий контур от ламп. */
  function paintPeople(car) {
    const w = CAR * PPM, h = (ROOM_Y1 - ROOM_Y0) * PPM, c = sheet(w, h), g = c.getContext('2d'), rnd = dice(car * 11 + 3);
    g.setTransform(PPM, 0, 0, -PPM, 0, ROOM_Y1 * PPM);
    const dark = 'rgb(62,27,22)', edge = 'rgb(255,190,118)';
    const twice = draw => { g.save(); g.translate(-0.012, 0.016); g.fillStyle = g.strokeStyle = edge; draw(); g.restore(); g.fillStyle = g.strokeStyle = dark; draw(); };
    const ell = (x, y, a, b, r) => { g.beginPath(); g.ellipse(x, y, a, b, r || 0, 0, TAU); g.fill(); };
    const body = (x, y0, k) => { const y = y0 + 0.085; g.beginPath(); g.moveTo(x - 0.27 * k, 1.4); g.bezierCurveTo(x - 0.27 * k, y - 0.1 * k, x - 0.17 * k, y, x - 0.05 * k, y + 0.05 * k); g.lineTo(x + 0.05 * k, y + 0.05 * k); g.bezierCurveTo(x + 0.17 * k, y, x + 0.27 * k, y - 0.1 * k, x + 0.27 * k, 1.4); g.fill(); g.beginPath(); g.moveTo(x - 0.075 * k, y - 0.02); g.lineTo(x - 0.05 * k, y + 0.24 * k); g.lineTo(x + 0.07 * k, y + 0.24 * k); g.lineTo(x + 0.085 * k, y - 0.02); g.fill(); };

    const cast = {
      reader(x) {
        twice(() => { body(x, 2.12, 1); ell(x + 0.05, 2.36, 0.1, 0.125, 0.35); g.beginPath(); g.moveTo(x + 0.13, 2.4); g.lineTo(x + 0.185, 2.35); g.lineTo(x + 0.13, 2.32); g.fill(); ell(x - 0.015, 2.42, 0.105, 0.09, 0.4); });
        g.fillStyle = 'rgb(255,236,200)'; g.beginPath(); g.moveTo(x + 0.2, 2.02); g.lineTo(x + 0.37, 2.13); g.lineTo(x + 0.54, 2.03); g.lineTo(x + 0.54, 1.86); g.lineTo(x + 0.37, 1.95); g.lineTo(x + 0.2, 1.85); g.fill();
        g.fillStyle = dark; g.fillRect(x + 0.362, 1.95, 0.016, 0.18); g.lineWidth = 0.08; g.lineCap = 'round'; g.strokeStyle = dark; g.beginPath(); g.moveTo(x + 0.16, 1.9); g.lineTo(x + 0.3, 1.86); g.stroke();
      },
      child(x) {
        twice(() => { body(x, 1.98, 0.74); ell(x, 2.19, 0.1, 0.112); });
        g.fillStyle = 'rgb(198,52,62)'; g.beginPath(); g.moveTo(x - 0.115, 2.21); g.quadraticCurveTo(x - 0.1, 2.39, x, 2.38); g.quadraticCurveTo(x + 0.1, 2.39, x + 0.115, 2.21); g.closePath(); g.fill();
        g.fillStyle = 'rgb(255,240,214)'; g.fillRect(x - 0.12, 2.19, 0.24, 0.04); ell(x, 2.41, 0.04, 0.04);
        g.fillStyle = 'rgb(236,170,124)'; ell(x, 2.135, 0.066, 0.05);
        [-0.2, 0.2].forEach(o => { g.fillStyle = 'rgb(236,170,124)'; ell(x + o, 2.1, 0.036, 0.046); for (let i = -1; i < 2; i++) ell(x + o + i * 0.024, 2.15, 0.011, 0.028); });
      },
      pair(x) {
        twice(() => { body(x - 0.17, 2.14, 1); ell(x - 0.12, 2.42, 0.1, 0.122, -0.22); body(x + 0.2, 2.06, 0.9); ell(x + 0.1, 2.33, 0.095, 0.115, 0.3); ell(x + 0.15, 2.33, 0.115, 0.14, 0.3); });
      },
      cup(x) {
        twice(() => { body(x, 2.12, 1); ell(x, 2.4, 0.1, 0.122); ell(x - 0.03, 2.47, 0.11, 0.075); g.lineWidth = 0.09; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 0.2, 1.84); g.lineTo(x + 0.33, 2.02); g.lineTo(x + 0.24, 2.18); g.stroke(); });
        g.fillStyle = 'rgb(255,244,222)'; g.fillRect(x + 0.17, 2.17, 0.1, 0.1); g.fillStyle = 'rgb(176,44,58)'; g.fillRect(x + 0.17, 2.2, 0.1, 0.03);
      },
      dreamer(x) {
        twice(() => { body(x, 2.06, 1); ell(x + 0.13, 2.29, 0.1, 0.122, -0.5); ell(x + 0.08, 2.35, 0.11, 0.085, -0.6); });
        g.strokeStyle = 'rgb(214,168,96)'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(x - 0.1, 2.1); g.quadraticCurveTo(x + 0.03, 2.02, x + 0.15, 2.12); g.stroke();
      },
      bun(x) {
        twice(() => { body(x, 2.12, 0.92); ell(x + 0.02, 2.4, 0.095, 0.12); ell(x - 0.02, 2.44, 0.108, 0.1); ell(x - 0.12, 2.5, 0.055, 0.052); g.beginPath(); g.moveTo(x + 0.1, 2.43); g.lineTo(x + 0.148, 2.385); g.lineTo(x + 0.1, 2.36); g.fill(); });
      },
      gift(x) {
        twice(() => { body(x, 2.1, 1); ell(x, 2.38, 0.1, 0.12); g.beginPath(); g.moveTo(x - 0.13, 2.4); g.quadraticCurveTo(x, 2.62, x + 0.13, 2.4); g.fill(); });
        g.fillStyle = 'rgb(188,48,62)'; g.fillRect(x + 0.16, 1.82, 0.32, 0.26); g.fillStyle = 'rgb(236,196,119)'; g.fillRect(x + 0.3, 1.82, 0.045, 0.26); g.fillRect(x + 0.16, 1.93, 0.32, 0.04); ell(x + 0.27, 2.12, 0.055, 0.032, 0.5); ell(x + 0.37, 2.12, 0.055, 0.032, -0.5);
      }
    };
    for (let i = 0; i < WIN.n; i++) {
      const x0 = WIN.from + i * WIN.pitch;
      // Спинки кресел и столик
      [0.02, 2.36].forEach(o => { g.fillStyle = 'rgb(104,28,34)'; g.beginPath(); g.moveTo(x0 + o - 0.16, 1.4); g.lineTo(x0 + o - 0.13, 2.3); g.quadraticCurveTo(x0 + o, 2.46, x0 + o + 0.13, 2.3); g.lineTo(x0 + o + 0.16, 1.4); g.fill(); g.fillStyle = 'rgba(255,206,136,.55)'; g.fillRect(x0 + o - 0.1, 2.32, 0.2, 0.022); });
      g.fillStyle = 'rgb(122,66,38)'; g.fillRect(x0 + 0.78, 1.80, 0.62, 0.045);
      if (rnd() < 0.7) { g.fillStyle = 'rgb(240,136,40)'; ell(x0 + 1.02, 1.885, 0.045, 0.043); ell(x0 + 1.12, 1.885, 0.045, 0.043); }
      SEATS[car][i].forEach((who, k, all) => {
        // Камера смотрит вдоль борта, поэтому места сдвинуты к голове: так фигуры встают в середину окна
        const o = who === 'pair' ? 1.42 : all.length > 1 ? [0.80, 1.96][k] : who === 'child' ? 1.46 : 1.0 + 0.7 * (i & 1), x = x0 + o + (rnd() - 0.5) * 0.08;
        g.save();
        if (k || (all.length < 2 && i & 1)) { g.translate(x * 2, 0); g.scale(-1, 1); }              // сидят лицом друг к другу
        cast[who](x);
        g.restore();
      });
    }
    return c;
  }

  /* ── Кэш: сосны и город ────────────────────────────────────────────────── */

  const PINE_W = 420, PINE_H = 760;

  function paintPine(seed, kind) {
    const c = sheet(PINE_W, PINE_H), g = c.getContext('2d'), rnd = dice(seed), mid = PINE_W / 2;
    g.lineCap = 'round';
    const lean = (rnd() - 0.5) * 16, X = y => mid + lean * Math.sin((PINE_H - y) / PINE_H * 2.4);
    // ствол
    for (let y = PINE_H; y > 60; y -= 8) {
      const w = 3 + 15 * Math.pow(y / PINE_H, 1.5), red = 0.5;
      g.strokeStyle = rgb([44 + 34 * red, 34 + 8 * red, 38], 1); g.lineWidth = w; g.beginPath(); g.moveTo(X(y), y); g.lineTo(X(y - 9), y - 9); g.stroke();
      g.strokeStyle = rgb([120, 142, 176], 0.5); g.lineWidth = w * 0.24; g.beginPath(); g.moveTo(X(y) - w * 0.34, y); g.lineTo(X(y - 9) - w * 0.34, y - 9); g.stroke();
    }
    const needles = (x, y, dx, dy, n, len) => {
      for (let q = 0; q < 3; q++) {
        g.strokeStyle = ['rgb(9,25,34)', 'rgb(16,42,49)', 'rgb(30,66,70)'][q]; g.lineWidth = 2.1;
        g.beginPath();
        for (let i = 0; i < n / 3; i++) {
          const u = rnd(), a = Math.atan2(dy, dx) + (rnd() - 0.5) * 2.5 + 0.35 * Math.sign(dx), l = len * (0.55 + rnd() * 0.7);
          const px = x + dx * u + (rnd() - 0.5) * 6, py = y + dy * u + (rnd() - 0.5) * 9;
          g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l + l * 0.28);
        }
        g.stroke();
      }
    };
    const cap = (x, y, dx, dy, thick) => {                        // снег лежит на лапе
      const n = 5 + Math.abs(dx) / 16 | 0;
      for (let pass = 0; pass < 2; pass++) {
        g.fillStyle = pass ? 'rgb(178,205,236)' : 'rgb(92,122,166)';
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const u = 0.1 + 0.92 * i / n, r = thick * (0.55 + 0.6 * Math.sin(u * Math.PI)) * (0.75 + ((i * 7 + seed) % 5) * 0.12) * (pass ? 0.72 : 1);
          const px = x + dx * u - (pass ? 1.6 : 0), py = y + dy * u + dy * 0.25 * u * u - thick * 0.34 - (pass ? thick * 0.2 : 0);
          g.moveTo(px + r * 1.25, py); g.ellipse(px, py, r * 1.25, r * 0.62, Math.atan2(dy, dx) * 0.8, 0, TAU);
        }
        g.fill();
      }
    };
    {                                                              // густая, лапы до самого снега
      const rows = 25;
      for (let i = 0; i < rows; i++) {
        const k = i / (rows - 1), y = 716 - 650 * k, wide = [192, 158, 176][kind] * Math.pow(1 - k, 0.86) * (0.84 + rnd() * 0.26) + 8;
        for (let j = 0; j < 7; j++) {
          const side = (j + i) % 2 ? 1 : -1, reach = side * wide * (j < 2 ? 0.8 + rnd() * 0.24 : j < 4 ? 0.5 + rnd() * 0.24 : 0.14 + rnd() * 0.26), droop = Math.abs(reach) * (0.18 + 0.16 * rnd()) + (j > 3 ? 13 : 0), y1 = y + (rnd() - 0.5) * 24;
          needles(X(y1), y1, reach, droop, 26 + Math.abs(reach) * 0.62, 17 - 7 * k);
          if (rnd() < 0.93) cap(X(y1), y1, reach, droop, (13.5 - 8 * k) * (0.8 + rnd() * 0.5));
        }
      }
      cap(X(50) - 5, 52, 10, 2, 6);
    }
    // Луна слева, низ уходит в тень
    g.globalCompositeOperation = 'source-atop';
    const q = g.createLinearGradient(0, 0, PINE_W, 0);
    q.addColorStop(0, 'rgba(150,190,236,.20)'); q.addColorStop(0.45, 'rgba(20,36,66,.05)'); q.addColorStop(1, 'rgba(5,12,28,.56)');
    g.fillStyle = q; g.fillRect(0, 0, PINE_W, PINE_H);
    g.fillStyle = fall(g, 0, PINE_H, [[0, [10, 20, 42], 0.02], [0.6, [8, 18, 38], 0.18], [1, [8, 18, 38], 0.5]]); g.fillRect(0, 0, PINE_W, PINE_H);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  function tinted(src, colour, a) {
    const c = sheet(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = rgb(colour, a); g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  /* Смаз выдержки для сосен, пролетающих у самого объектива. */
  function smeared(src, spread, soft) {
    const k = 0.5, w = src.width * k, h = src.height * k, c = sheet(w + spread * 2, h), g = c.getContext('2d'), n = 44, tiny = shrink(src, 4)[soft];
    g.imageSmoothingQuality = 'high';
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / n;
    for (let i = 0; i < n; i++) g.drawImage(tiny, spread + (i / (n - 1) * 2 - 1) * spread, 0, w, h);
    return c;
  }

  const CITY_W = 1480, CITY_H = 470, CITY_Y = 440;

  function paintCity() {
    const c = sheet(CITY_W, CITY_H), g = c.getContext('2d'), rnd = dice(1998);
    const wall = (x, y, w, h, tone) => { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, rgb([tone[0] * 1.5, tone[1] * 1.5, tone[2] * 1.45], 1)); q.addColorStop(0.35, rgb(tone, 1)); q.addColorStop(1, rgb([tone[0] * 0.6, tone[1] * 0.6, tone[2] * 0.66], 1)); g.fillStyle = q; g.fillRect(x, y, w, h); };
    const lamps = (x, y, w, h, dx, dy, chance, tints) => { for (let a = x + 4; a < x + w - 4; a += dx) for (let b = y + 6; b < y + h - 6; b += dy) if (rnd() < chance) { g.fillStyle = tints[rnd() * tints.length | 0]; g.globalAlpha = 0.45 + rnd() * 0.55; g.fillRect(a, b, dx * 0.55, dy * 0.5); } g.globalAlpha = 1; };
    const warm = ['rgb(255,214,142)', 'rgb(255,190,104)', 'rgb(255,234,190)', 'rgb(190,224,255)'], teal = ['rgb(130,232,226)', 'rgb(200,255,240)', 'rgb(255,220,150)'];
    const base = CITY_Y;
    // задний ряд и предместья
    for (let x = 0; x < CITY_W; x += 26 + rnd() * 26) { const e = Math.sin(x / CITY_W * Math.PI), h = (24 + rnd() * 74) * (0.35 + 0.75 * e), w = 22 + rnd() * 30; wall(x, base - h, w, h, [26, 42, 72]); lamps(x, base - h, w, h, 7, 9, 0.42, warm); }
    // золотые башни-конусы
    [[318, 168], [368, 156]].forEach(t => { const q = g.createLinearGradient(t[0] - 20, 0, t[0] + 20, 0); q.addColorStop(0, 'rgb(150,104,42)'); q.addColorStop(0.36, 'rgb(255,216,132)'); q.addColorStop(0.6, 'rgb(214,152,66)'); q.addColorStop(1, 'rgb(92,58,28)'); g.fillStyle = q; g.beginPath(); g.moveTo(t[0] - 17, base); g.quadraticCurveTo(t[0] - 21, base - t[1] * 0.6, t[0] - 13, base - t[1]); g.lineTo(t[0] + 13, base - t[1] + 9); g.quadraticCurveTo(t[0] + 21, base - t[1] * 0.6, t[0] + 17, base); g.fill(); });
    // дворец с голубым куполом и шпилем
    wall(424, base - 52, 128, 52, [150, 164, 188]); lamps(424, base - 50, 128, 50, 9, 14, 0.75, warm); g.fillStyle = 'rgb(196,212,232)'; for (let i = 0; i < 9; i++) g.fillRect(428 + i * 15, base - 52, 4, 52);
    { const q = g.createLinearGradient(456, 0, 520, 0); q.addColorStop(0, 'rgb(104,206,224)'); q.addColorStop(0.45, 'rgb(48,140,186)'); q.addColorStop(1, 'rgb(20,62,104)'); g.fillStyle = q; g.beginPath(); g.ellipse(488, base - 62, 31, 34, 0, Math.PI, TAU); g.fill(); g.fillRect(457, base - 63, 62, 12); g.strokeStyle = 'rgb(255,214,134)'; g.lineWidth = 3; g.beginPath(); g.moveTo(488, base - 94); g.lineTo(488, base - 142); g.stroke(); g.fillStyle = 'rgb(255,226,158)'; g.beginPath(); g.arc(488, base - 140, 5, 0, TAU); g.fill(); }
    // «Северное сияние»: три волнистые башни
    [[742, 226], [788, 202], [832, 176]].forEach((t, i) => { const q = g.createLinearGradient(0, base - t[1], 0, base); q.addColorStop(0, 'rgb(84,196,190)'); q.addColorStop(0.5, 'rgb(34,108,120)'); q.addColorStop(1, 'rgb(20,58,78)'); g.fillStyle = q; g.beginPath(); g.moveTo(t[0] - 17, base); for (let k = 0; k <= 12; k++) g.lineTo(t[0] - 17 + 6 * Math.sin(k * 0.62 + i), base - t[1] * k / 12); g.lineTo(t[0] + 17 + 6 * Math.sin(7.4 + i), base - t[1] - 12); for (let k = 12; k >= 0; k--) g.lineTo(t[0] + 17 + 6 * Math.sin(k * 0.62 + i), base - t[1] * k / 12); g.fill(); lamps(t[0] - 14, base - t[1] + 8, 28, t[1] - 8, 6, 9, 0.4, teal); });
    // высотка со ступенчатым верхом
    wall(902, base - 262, 44, 262, [44, 66, 104]); wall(908, base - 334, 32, 74, [56, 80, 122]); wall(946, base - 196, 38, 196, [36, 56, 92]); wall(870, base - 150, 32, 150, [32, 50, 84]);
    lamps(902, base - 262, 44, 262, 6, 8, 0.52, warm); lamps(908, base - 330, 32, 70, 6, 8, 0.6, warm); lamps(946, base - 196, 38, 196, 6, 8, 0.46, warm); lamps(870, base - 150, 32, 150, 6, 9, 0.44, warm);
    g.fillStyle = 'rgb(255,106,92)'; g.beginPath(); g.arc(924, base - 338, 3.4, 0, TAU); g.fill();
    // наклонные башни
    [[1016, 206, 8], [1058, 178, -8]].forEach(t => { g.fillStyle = 'rgb(30,74,92)'; g.beginPath(); g.moveTo(t[0] - 16, base); g.lineTo(t[0] - 16 + t[2], base - t[1]); g.lineTo(t[0] + 16 + t[2], base - t[1] - 18 * Math.sign(t[2])); g.lineTo(t[0] + 16, base); g.fill(); lamps(t[0] - 12, base - t[1] + 14, 26, t[1] - 16, 6, 9, 0.42, teal); });
    // мечеть: белые купола и минареты
    { const m = 1146; wall(m - 58, base - 46, 116, 46, [186, 200, 220]); lamps(m - 56, base - 42, 112, 40, 12, 16, 0.7, warm); const q = g.createLinearGradient(m - 34, 0, m + 34, 0); q.addColorStop(0, 'rgb(240,246,255)'); q.addColorStop(0.5, 'rgb(188,204,228)'); q.addColorStop(1, 'rgb(96,116,150)'); g.fillStyle = q; g.beginPath(); g.ellipse(m, base - 46, 34, 44, 0, Math.PI, TAU); g.fill(); [-44, 44].forEach(o => { g.beginPath(); g.ellipse(m + o, base - 46, 13, 17, 0, Math.PI, TAU); g.fill(); }); [-72, 72, -92, 92].forEach((o, i) => { g.fillStyle = 'rgb(214,226,244)'; g.fillRect(m + o - 3, base - 122 + (i > 1 ? 14 : 0), 6, 122); g.fillStyle = 'rgb(255,220,146)'; g.beginPath(); g.arc(m + o, base - 124 + (i > 1 ? 14 : 0), 4, 0, TAU); g.fill(); }); g.strokeStyle = 'rgb(255,222,150)'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(m, base - 90); g.lineTo(m, base - 108); g.stroke(); }
    // шатёр со светящейся тканью и наклонной мачтой
    { const x = 1310; const q = g.createLinearGradient(0, base - 204, 0, base); q.addColorStop(0, 'rgb(255,236,190)'); q.addColorStop(0.34, 'rgb(248,184,120)'); q.addColorStop(0.7, 'rgb(172,98,126)'); q.addColorStop(1, 'rgb(70,58,112)'); g.fillStyle = q; g.beginPath(); g.moveTo(x - 124, base); g.quadraticCurveTo(x - 34, base - 44, x + 18, base - 196); g.quadraticCurveTo(x + 48, base - 46, x + 122, base); g.fill(); g.strokeStyle = 'rgba(255,246,222,.42)'; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i <= 12; i++) { const u = x - 124 + 246 * i / 12; g.moveTo(x + 18, base - 196); g.quadraticCurveTo(x + 18 + (u - x - 18) * 0.34, base - 58, u, base); } g.stroke(); g.strokeStyle = 'rgb(255,240,206)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x + 4, base - 150); g.lineTo(x + 26, base - 236); g.stroke(); }
    // Байтерек: светлый ствол раскрывается чашей, в ней золотой шар
    { const x = 638, top = base - 292; g.strokeStyle = 'rgb(226,238,252)'; g.lineCap = 'round'; for (let i = -3; i <= 3; i++) { g.lineWidth = 2.6; g.beginPath(); g.moveTo(x + i * 6.2, base); g.bezierCurveTo(x + i * 2.1, base - 150, x + i * 2.1, base - 190, x + i * 12.6, top + 8 + Math.abs(i) * -5); g.stroke(); } g.lineWidth = 1.6; g.strokeStyle = 'rgba(206,224,246,.8)'; for (let k = 0; k < 9; k++) { const y = base - 24 - k * 23, r = 17 - Math.min(11, k * 2.2) + Math.max(0, k - 6) * 3; g.beginPath(); g.ellipse(x, y, r, 3, 0, 0, TAU); g.stroke(); }
      const q = g.createRadialGradient(x - 9, top - 14, 3, x, top - 4, 30); q.addColorStop(0, 'rgb(255,250,224)'); q.addColorStop(0.3, 'rgb(255,216,122)'); q.addColorStop(0.75, 'rgb(214,140,48)'); q.addColorStop(1, 'rgb(128,74,30)'); g.fillStyle = q; g.beginPath(); g.arc(x, top - 4, 27, 0, TAU); g.fill(); }
    // передний ряд
    for (let x = 60; x < CITY_W - 60; x += 34 + rnd() * 30) { const h = 14 + rnd() * 34, w = 30 + rnd() * 34; wall(x, base - h, w, h, [20, 32, 58]); lamps(x, base - h, w, h, 8, 9, 0.5, warm); }
    // основание тонет в морозной дымке
    g.globalCompositeOperation = 'source-atop'; g.fillStyle = fall(g, base - 130, base, [[0, [52, 84, 124], 0], [0.7, [58, 88, 126], 0.3], [1, [74, 104, 142], 0.72]]); g.fillRect(0, 0, CITY_W, CITY_H);
    g.globalCompositeOperation = 'destination-in'; g.fillStyle = fall(g, base - 4, base + 14, [[0, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, CITY_W, CITY_H);
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  /* ── Рисование ─────────────────────────────────────────────────────────── */

  let g = null;                                // контекст холста на время кадра
  let now = 0;

  let baseX = 1, baseY = 1;                    // масштаб холста относительно 1600×900

  /* Стоячая плоскость от A (u0) до B (u1), высота y0…y1. Картинка ложится полосами,
     каждая со своим наклоном по перспективе, поэтому линии борта гладкие.
     mask — столбцы, которые нужны; c0…c1 — какая часть картинки по высоте.          */
  const NEAR = 1.4;
  function wallStrip(ax, az, bx, bz, y0, y1, mips, u0, u1, stepX, alpha, mask, c0, c1) {
    const da = (ax - cam.x) * cam.s + (az - cam.z) * cam.c, db = (bx - cam.x) * cam.s + (bz - cam.z) * cam.c;
    if (da < NEAR && db < NEAR) return;
    const la = (ax - cam.x) * cam.c - (az - cam.z) * cam.s, lb = (bx - cam.x) * cam.c - (bz - cam.z) * cam.s, dd = db - da, ll = lb - la, cut = (NEAR - da) / dd;
    const xa = da < NEAR ? CX + cam.f * (la + ll * cut) / NEAR : CX + cam.f * la / da, xb = db < NEAR ? CX + cam.f * (la + ll * cut) / NEAR : CX + cam.f * lb / db;
    const x0 = Math.max(0, Math.floor(Math.min(xa, xb))), x1 = Math.min(W, Math.ceil(Math.max(xa, xb)));
    if (x1 <= x0) return;
    c0 = c0 || 0; c1 = c1 || 1;
    const full = mips[0], span = u1 - u0, top = cam.h - y1, tall = y1 - y0;
    const uAt = X => { const q = (X - CX) / cam.f; return clamp((q * da - la) / (ll - q * dd), 0, 1); };
    g.globalAlpha = alpha == null ? 1 : alpha;
    let X = x0, u = uAt(X), k = cam.f / (da + dd * u);
    while (X < x1) {
      const w = Math.min(stepX - X % stepX, x1 - X), v = uAt(X + w), kv = cam.f / (da + dd * v);
      if (!mask || mask[X >> 3]) {
        const t0 = cam.y + k * top, t1 = cam.y + kv * top, b0 = t0 + k * tall, b1 = t1 + kv * tall, lean = (t1 + b1 - t0 - b0) / 2 / w, hh = (b0 - t0 + b1 - t1) / 2, y = (t0 + t1) / 2 - lean * w / 2;
        let lv = 0, th = full.height * (c1 - c0);
        while (lv < mips.length - 1 && th > hh * 1.35) { lv++; th *= 0.5; }
        const t = mips[lv], kw = t.width, len = Math.max(1, Math.abs(v - u) * span * kw), a = Math.min(kw - len, (u0 + span * Math.min(u, v)) * kw);
        // Состав уходит к точке схода, и картинка внутри полосы идёт справа налево
        if (v < u) g.setTransform(-baseX, -lean * baseY, 0, baseY, (X + w) * baseX, (y + lean * w) * baseY);
        else g.setTransform(baseX, lean * baseY, 0, baseY, X * baseX, y * baseY);
        g.drawImage(t, a, t.height * c0, len, t.height * (c1 - c0), 0, 0, w, hh);
      }
      X += w; u = v; k = kv;
    }
    g.setTransform(baseX, 0, 0, baseY, 0, 0);
    g.globalAlpha = 1;
  }

  /* Берег: та же линия, но с мысами и затонами. Точки слева направо через 32 px. */
  function shore(zw, Y, amp, seed) {
    const out = [];
    for (let X = 0; X <= W; X += 32) {
      const q = (X - CX) / cam.f, k = cam.c - q * cam.s;
      let d = (zw - cam.z) / k;
      const x = cam.x + d * (cam.s + q * cam.c), z = zw + amp * (Math.sin(x * 0.043 + seed) + 0.55 * Math.sin(x * 0.117 + seed * 2.3) + 0.25 * Math.sin(x * 0.31 + seed));
      d = Math.max(1.2, (z - cam.z) / k);
      out.push(X, cam.y + cam.f * (cam.h - Y) / d);
    }
    return out;
  }
  function between(A, B) {                                        // контур между двумя линиями берега
    g.beginPath(); g.moveTo(A[0], A[1]);
    for (let i = 2; i < A.length; i += 2) g.lineTo(A[i], A[i + 1]);
    for (let i = B.length - 2; i >= 0; i -= 2) g.lineTo(B[i], B[i + 1]);
    g.closePath();
  }
  const FLOOR = [0, H + 4, W, H + 4];

  /* Горизонтальная плоскость: каждая строка экрана — своя глубина. Собирается в
     буфере половинного размера: снегу мягкость идёт на пользу, а кадр дешевле.    */
  function floorRows(yFrom, yTo, Y, layers) {
    const up = cam.h - Y;
    if (up < 0.15) return;
    const r0 = Math.max(Math.ceil((cam.y + 1.5) / 2), Math.floor(yFrom / 2)), r1 = Math.min(H / 2, Math.ceil(yTo / 2)), q = art.floor.getContext('2d');
    if (r1 <= r0) return;
    q.globalAlpha = 1; q.clearRect(0, 0, W / 2, r1 - r0 + 1);
    for (let r = r0; r < r1; r++) {
      const d = cam.f * up / (r * 2 + 1 - cam.y), wide = W * d / cam.f;
      const left = cam.x + d * cam.s - wide / 2 * cam.c, z = cam.z + d * cam.c;
      for (const L of layers) {
        const a = L.fade(d), n = L.img.height, w = wide * cam.c * L.ppm;
        if (a <= 0.006 || w > n) continue;
        q.globalAlpha = a;
        q.drawImage(L.img, wrap((left - L.vx * now) * L.ppm, n), wrap((z - L.vz * now) * L.ppm, n - 1), w, 1, 0, r - r0, W / 2, 1);
      }
    }
    g.globalAlpha = 1;
    g.drawImage(art.floor, 0, 0, W / 2, r1 - r0, 0, r0 * 2, W, (r1 - r0) * 2);
  }

  function quad(ax, ay, bx, by, cx, cy, dx, dy) {
    g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(cx, cy); g.lineTo(dx, dy); g.closePath();
  }

  function spot(img, x, y, r, a, ry) {
    if (a <= 0.004 || x + r < 0 || x - r > W || y + (ry || r) < 0 || y - (ry || r) > H) return;
    g.globalAlpha = a > 1 ? 1 : a;
    g.drawImage(img, x - r, y - (ry || r), r * 2, (ry || r) * 2);
  }


  /* ── Небо, холмы, город, салют ─────────────────────────────────────────── */

  function drawSky(t) {
    g.drawImage(art.sky, 0, Math.round(cam.y) + 14 - art.sky.height);
    // Звёзды стоят в мире, над заголовком почти гаснут
    for (const s of art.stars) {
      const q = s.a - cam.a;
      if (q < -0.72 || q > 0.72) continue;
      const x = CX + cam.f * Math.tan(q), y = cam.y - cam.f * s.e / Math.cos(q);
      if (y < 0) continue;
      const calm = 0.10 + 0.90 * step(ZONE_X - 60, ZONE_X + 260, x);
      g.globalAlpha = s.b * calm * (0.8 + 0.2 * Math.sin(t * s.w + s.p));
      g.fillStyle = s.c;
      g.fillRect(x, y, s.r, s.r);
    }
    g.globalAlpha = 1;
  }

  /* Город далеко: стоит на своём азимуте, чуть растёт, пока камера летит к нему. */
  const CITY_AZ = 13.6 * RAD, CITY_K = 0.455;
  function cityPlace(t) {
    return { x: CX + cam.f * Math.tan(CITY_AZ - cam.a) + 26, y: cam.y + 3, k: 0.40 + 0.055 * soft(8.5, 15, t) };
  }

  function drawHills(t) {
    const lay = (amp, base, seed, col) => {
      g.fillStyle = col;
      g.beginPath(); g.moveTo(0, cam.y + 6);
      for (let x = 0; x <= W; x += 20) {
        const a = cam.a + Math.atan((x - CX) / cam.f);
        g.lineTo(x, cam.y - base - amp * (0.5 + 0.28 * Math.sin(a * 9 + seed) + 0.16 * Math.sin(a * 23 + seed * 2) + 0.07 * Math.sin(a * 61 + seed)));
      }
      g.lineTo(W, cam.y + 6); g.fill();
    };
    lay(17, 1, 1.3, 'rgb(27,54,90)');
    lay(9, 0, 4.1, 'rgb(22,46,79)');
  }

  /* Город проступает синим силуэтом из морозной дымки, затем загораются огни. */
  function drawCity(t) {
    const mist = step(9.9, 10.9, t), on = step(10.6, 11.9, t);
    if (mist <= 0) return;
    const p = cityPlace(t), k = p.k / CITY_K, c = art.cityLit, put = (img, a) => { g.globalAlpha = a; g.drawImage(img, p.x - c.width / 2 * k, p.y - c.base * k, c.width * k, c.height * k); };
    if (on < 1) put(art.cityMist, mist * (1 - on * 0.9));
    if (on > 0) put(c, on);
    // Живые огни: шар Байтерека дышит, шатёр светится
    g.globalCompositeOperation = 'lighter';
    spot(art.gold, p.x + (638 - 740) * p.k, p.y - 296 * p.k, 34, on * (0.62 + 0.12 * Math.sin(t * 1.6)));
    spot(art.gold, p.x + (1318 - 740) * p.k, p.y - 90 * p.k, 70, on * 0.26);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }


  /* ── Снежная степь, река ───────────────────────────────────────────────── */

  const HAZE = [36, 68, 108];
  function drawGround(t) {
    const base = y0 => { const q = g.createLinearGradient(0, y0, 0, H); q.addColorStop(0, rgb(HAZE, 1)); q.addColorStop(0.12, 'rgb(43,76,120)'); q.addColorStop(0.45, 'rgb(50,86,134)'); q.addColorStop(1, 'rgb(40,70,114)'); return q; };
    const see = clear(BANK_A - cam.z, 70, 250), valley = see > 0.01 && BANK_D > cam.z;
    g.fillStyle = base(cam.y); g.fillRect(0, cam.y, W, H - cam.y);
    if (!valley) { floorRows(0, H, 0, art.land); return; }

    const tone = (c, k) => rgb([mix(HAZE[0], c[0], k * see), mix(HAZE[1], c[1], k * see), mix(HAZE[2], c[2], k * see)], 1);
    const brow = shore(BANK_D, 0, 3.2, 1.1), foot = shore(BANK_C, ICE, 4.2, 2.4);
    const lowest = L => { let m = 0; for (let i = 1; i < L.length; i += 2) if (L[i] > m) m = L[i]; return m; }, highest = L => { let m = 1e9; for (let i = 1; i < L.length; i += 2) if (L[i] < m) m = L[i]; return m; };
    // Порядок слоёв вместо масок: дальняя степь, лёд, поверх стыка — склон берега
    const edge = BANK_A > cam.z + 5 && cam.h > 0.2 ? shore(BANK_A, 0, 1.4, 0.7) : null, deep = edge ? Math.min(H, lowest(edge) + 3) : H;
    if (cam.h > 0.4) floorRows(0, lowest(brow) + 2, 0, art.land.slice(0, 2));
    const y0 = highest(foot), ice = g.createLinearGradient(0, y0, 0, H);
    ice.addColorStop(0, tone([31, 60, 102], 1)); ice.addColorStop(0.35, tone([25, 51, 91], 1)); ice.addColorStop(1, tone([18, 39, 73], 1));
    if (deep > y0) { g.fillStyle = ice; g.fillRect(0, y0 - 1, W, deep - y0 + 1); floorRows(y0 - 1, deep, ICE, art.ice); drawMirror(t); }
    // Склон дальнего берега: лунный свет по бровке, внизу синяя тень
    const q = g.createLinearGradient(0, highest(brow), 0, lowest(foot));
    q.addColorStop(0, tone([122, 156, 204], 1)); q.addColorStop(0.2, tone([82, 117, 168], 1)); q.addColorStop(0.75, tone([38, 67, 111], 1)); q.addColorStop(1, tone([26, 49, 87], 1));
    g.fillStyle = q; between(brow, foot); g.fill();
    drawIslands();
    // Опоры и балки ниже уровня степи: ближний берег должен их закрыть
    if (bridgeSeen()) { drawGirder(ARCH_O, false); drawPiers(); drawGirder(-ARCH_O, true); }
    // Ближний берег
    if (edge) {
      if (highest(edge) < H) {
        g.save(); between(edge, FLOOR); g.clip();
        g.fillStyle = base(cam.y); g.fillRect(0, cam.y, W, H - cam.y);
        floorRows(highest(edge) - 2, H, 0, art.land);
        g.restore();
        g.strokeStyle = 'rgba(178,206,240,' + (0.34 * see).toFixed(3) + ')'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(edge[0], edge[1]); for (let i = 2; i < edge.length; i += 2) g.lineTo(edge[i], edge[i + 1]); g.stroke();
      }
    }
  }

  /* Острова на реке: пологие заснеженные холмы, на них стоят сосны. */
  const ISLES = [[-86, 346, 24, 13], [-58, 292, 13, 8], [-150, 372, 30, 12]];
  function drawIslands() {
    for (const I of ISLES) {
      const d = eye(I[0], ICE, I[1], cam);
      if (d < 16 || d > 320) continue;
      const u = cam.f / d, a = clear(d, 200, 320), cx = sx, cy = sy, squash = Math.max(0.05, (cam.h - ICE) / d) * I[3] * u * 1.05, wide = I[2] * u;
      spot(art.dark, cx + wide * 0.16, cy + squash * 0.18, wide * 1.7, 0.55 * a, squash * 1.9);
      const lift = 1.5 * u, body = (k, up, fill) => {
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const w = i / 40 * TAU, r = k * (1 + 0.05 * Math.sin(w * 3 + I[0]) + 0.03 * Math.sin(w * 7 + 1)), x = cx + Math.cos(w) * wide * r, y = cy - up - Math.sin(w) * squash * r * (Math.sin(w) > 0 ? 1.06 : 0.9);
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.fillStyle = fill; g.fill();
      };
      const q = g.createLinearGradient(cx - wide, cy - squash - lift, cx + wide * 0.7, cy + squash);
      q.addColorStop(0, 'rgb(134,168,214)'); q.addColorStop(0.45, 'rgb(94,130,180)'); q.addColorStop(1, 'rgb(48,80,128)');
      g.globalAlpha = a; body(1, 0, q);
      spot(art.snowy, cx - wide * 0.16, cy - squash * 0.2 - lift * 0.4, wide * 0.92, 0.62 * a, squash * 0.92 + lift * 0.5);
      g.globalAlpha = 1;
    }
  }

  /* Отражения во льду: окна поезда, огни арок, отсветы салюта. */
  function drawMirror(t) {
    g.globalCompositeOperation = 'lighter';
    const head = headAt(t);
    for (let k = 0; k < CARS; k++) for (let i = 0; i < WIN.n; i += 2) {
      const s = head - k * (CAR + GAP) - CAR + WIN.from + WIN.w + i * WIN.pitch;
      if (s < BANK_B || s > BANK_C) continue;
      const p = track(s, -1.5), d = eye(p.x, 2 * ICE - 2.4, p.z, cam);
      if (d < 12 || d > 320) continue;
      const u = cam.f / d;
      spot(art.warm, sx, sy + u * 0.8, u * 2.9, 0.44 * clear(d, 170, 330), u * 5.4);
    }
    for (const b of art.bulbs) {
      const d = eye(b.x, 2 * ICE - b.y, b.z, cam);
      if (d < 10 || d > 300) continue;
      const u = cam.f / d;
      spot(art.gold, sx, sy, u * 0.62 + 2, 0.36 * clear(d, 140, 310), u * 3.2 + 4);
    }
    salute(t, (S, a, x, y) => {
      const l = S.light(a);                                       // широкая цветная дорожка на льду
      if (l > 0.06) spot(S.glow, x - 110, 846, 300, 0.40 * l, 120);
    });
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* ── Поезд ─────────────────────────────────────────────────────────────── */

  /* Нос: оболочка из сечений. e — метры от кончика назад. Ряды сетки совпадают с
     границами окраски (лента, остекление, фары), поэтому линии остаются чистыми.  */
  const NOSE_E = [0, 0.04, 0.1, 0.2, 0.34, 0.54, 0.8, 1.08, 1.38, 1.7, 2.04, 2.4, 2.78, 3.18, 3.6, 4.04, 4.5, 4.96, NOSE];
  const noseTop = e => 1.10 + 3.0 * Math.pow(1 - Math.pow(1 - e / NOSE, 1.95), 0.74);
  const noseHalf = e => Math.max(0.3, 1.5 * Math.pow(1 - Math.pow(1 - e / NOSE, 2.7), 0.44));

  const GLASS = 7, CROWN = 8;                  // рядов сетки в остеклении и на темени
  function buildNose() {
    const ring = e => {
      const top = noseTop(e), half = noseHalf(e), low = 0.5 + 0.16 * Math.pow(1 - e / NOSE, 3), mid = Math.min(1.72, top * 0.62), pts = [];
      const pw = 2.7 + 15 * Math.pow(step(2.2, NOSE, e), 1.4);      // у вагона сечение почти прямоугольное, к кончику круглое
      const width = y => y > mid ? half * Math.pow(Math.max(0, 1 - Math.pow((y - mid) / (top - mid), pw)), 1 / pw) : half * Math.pow(Math.max(0, 1 - Math.pow((mid - y) / (mid - low + 0.22), 5)), 1 / 5);
      const yA = Math.min(top, mix(2.02, 1.72, step(0.9, 4.2, e))), yB = Math.min(top, Math.max(yA, 1.7 + (top - 1.7) * mix(0.95, 0.575, step(2.0, 5.0, e))));
      [low, 0.92, 1.31, 1.35, 1.65, 1.69].forEach(y => { y = clamp(y, low, top); pts.push([e, width(y), y]); });
      pts.push([e, width(yA), yA]);
      for (let i = 1; i <= GLASS; i++) { const y = mix(yA, yB, i / GLASS); pts.push([e, width(y), y]); }
      for (let i = 1; i <= CROWN; i++) { const k = 1 - Math.pow(1 - i / CROWN, 2), y = mix(yB, top, k); pts.push([e, i === CROWN ? 0 : width(y), y]); }
      return pts;
    };
    //            юбка           борт низ        золото              лента            золото              фары/полоса
    const rows = [[14, 20, 36, 0.2], [112, 136, 178, 0.6], [226, 180, 98, 0.5], [172, 34, 52, 0.6], [226, 180, 98, 0.5]];
    const rings = NOSE_E.map(ring), faces = [];
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < rings[i].length - 1; j++) [-1, 1].forEach(side => {
      const p = [rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]].map(q => [q[0], q[1] * side, q[2]]);
      // нормаль через диагонали, всегда наружу
      const ax = p[2][0] - p[0][0], ay = p[2][1] - p[0][1], az = p[2][2] - p[0][2], bx = p[3][0] - p[1][0], by = p[3][1] - p[1][1], bz = p[3][2] - p[1][2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz);
      if (l < 1e-6) return;
      const e = (p[0][0] + p[1][0]) / 2, y = (p[0][2] + p[2][2]) / 2, x = (p[0][1] + p[2][1]) / 2;
      const out = nx * -0.4 + ny * x + nz * (y - 1.3) >= 0 ? 1 / l : -1 / l;
      let c = [146, 170, 210, 0.8], glow = 0;
      if (j < 5) c = rows[j];
      else if (j === 5) { if (e > 0.2 && e < 1.25) { c = [255, 236, 200, 0]; glow = 1; } else c = [146, 170, 210, 0.8]; }
      else if (j < 6 + GLASS && e > 0.8) c = [10, 16, 31, 1.6];
      faces.push({ p, n: [nx * out, ny * out, nz * out], c, glow });
    });
    // Нормали усредняем по вершинам: корпус круглый, а не гранёный
    const near = {}, key = q => q.map(v => v.toFixed(3)).join();
    faces.forEach(f => f.p.forEach(q => { const k = key(q), v = near[k] || (near[k] = [0, 0, 0]); for (let m = 0; m < 3; m++) v[m] += f.n[m]; }));
    faces.forEach(f => { const v = [0, 0, 0]; f.p.forEach(q => { const w = near[key(q)], l = Math.hypot(w[0], w[1], w[2]) || 1; for (let m = 0; m < 3; m++) v[m] += w[m] / l; }); const l = Math.hypot(v[0], v[1], v[2]) || 1; f.s = v.map(q => q / l); });
    return faces;
  }

  /* Луна слева сзади от камеры. */
  const MOON = (function () { const v = [-0.62, 0.56, -0.55], l = Math.hypot(v[0], v[1], v[2]); return v.map(q => q / l); })();

  function drawNose(ox, oz, dx, dz) {                             // основание носа и ось головного вагона
    const far = eye(ox + dx * NOSE, 1.5, oz + dz * NOSE, cam);
    if (far < NEAR) return;
    g.lineWidth = 0.9; g.lineJoin = 'round';
    const list = [];
    for (const f of art.nose) {
      // e отсчитывается от кончика назад, поэтому нормаль вдоль оси меняет знак
      const nx = -f.n[0] * dx + f.n[1] * dz, nz = -f.n[0] * dz - f.n[1] * dx, ny = f.n[2];
      const m = f.p[0], mx = ox + dx * (NOSE - m[0]) + dz * m[1], mz = oz + dz * (NOSE - m[0]) - dx * m[1];
      if ((cam.x - mx) * nx + (cam.h - m[2]) * ny + (cam.z - mz) * nz <= 0) continue;
      let ok = true, depth = 0;
      const q = new Array(8);
      for (let i = 0; i < 4; i++) {
        const v = f.p[i], b = NOSE - v[0], d = eye(ox + dx * b + dz * v[1], v[2], oz + dz * b - dx * v[1], cam);
        if (d < NEAR) { ok = false; break; }
        q[i * 2] = sx; q[i * 2 + 1] = sy; depth += d;
      }
      if (ok) list.push([depth, q, f.c, -f.s[0] * dx + f.s[1] * dz, f.s[2], -f.s[0] * dz - f.s[1] * dx, f.glow]);
    }
    list.sort((p, q) => q[0] - p[0]);
    for (const L of list) {
      const c = L[2], light = Math.max(0, L[3] * MOON[0] + L[4] * MOON[1] + L[5] * MOON[2]), sky = 0.5 + 0.5 * L[4];
      const k = L[6] ? 1 : 0.42 + 0.60 * light + 0.16 * sky, glint = Math.pow(light, 14) * 70 * c[3] + c[3] * 12 * sky;
      const col = 'rgb(' + (c[0] * k + glint * 0.8 | 0) + ',' + (c[1] * k + glint * 0.92 | 0) + ',' + (c[2] * k + glint | 0) + ')';
      g.fillStyle = g.strokeStyle = col;
      const q = L[1];
      quad(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]); g.fill(); g.stroke();
    }
  }

  /* Фары. Свет ярче, когда нос смотрит на нас, но кадр никогда не белеет. */
  function drawLamps(head) {
    const a = heading(head - 1), dx = Math.sin(a), dz = Math.cos(a), o = track(head - 0.8, 0), ox = o.x, oz = o.z;
    const face = (cam.x - ox) * dx + (cam.z - oz) * dz, far = Math.hypot(cam.x - ox, cam.z - oz) || 1, turn = face / far;
    const show = 0.25 + 0.75 * step(-0.8, 0.1, turn);
    g.globalCompositeOperation = 'lighter';
    [[-0.8, 1.86, 0.02, 1], [0.8, 1.86, 0.02, 1], [0, 3.62, -2.4, 0.55]].forEach(L => {
      const d = eye(ox + dx * L[2] + dz * L[0], L[1], oz + dz * L[2] - dx * L[0], cam);
      if (d < NEAR) return;
      // Лампа видна, только если смотрит в нашу сторону
      const lx = cam.x - ox, lz = cam.z - oz, seen = step(-0.12, 0.3, ((dx * 0.75 + dz * 0.66 * Math.sign(L[0])) * lx + (dz * 0.75 - dx * 0.66 * Math.sign(L[0])) * lz) / far);
      const u = cam.f / d, glare = (0.22 + 0.78 * step(0.1, 1, turn)) * show * L[3] * seen;
      spot(art.lamp, sx, sy, 24 + u * 2.4, 0.50 * glare);
      spot(art.ray, sx, sy, 120 + u * 5, 0.30 * glare * step(0.25, 0.9, turn));
      spot(art.lamp, sx, sy, 5 + u * 0.42, 0.95 * show * L[3] * seen);
      spot(art.lamp, sx, sy, 40 + u * 4.4, 0.20 * glare, 3 + u * 0.16);          // анаморфный штрих объектива
    });
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* Луч прожектора: объём из мягких срезов конуса и пятно на снегу под ним. */
  const beam = { x: 0, z: 0, dx: 0, dz: 1 };
  function aimBeam(head) { const a = heading(head), o = track(head, 0); beam.x = o.x; beam.z = o.z; beam.dx = Math.sin(a); beam.dz = Math.cos(a); }

  function drawBeam(power) {
    const swing = Math.atan2(beam.dx, beam.dz) - cam.a, side = Math.abs(Math.sin(swing)), along = Math.abs(Math.cos(swing));
    const toCam = ((cam.x - beam.x) * beam.dx + (cam.z - beam.z) * beam.dz) / (Math.hypot(cam.x - beam.x, cam.z - beam.z) || 1);
    const kind = power * (1 - 0.62 * step(0.55, 1, toCam));
    g.globalCompositeOperation = 'lighter';
    let e = 1.4;
    for (let i = 0; i < 34; i++) {
      const gap = e * 0.16, r = 0.6 + e * 0.205, x = beam.x + beam.dx * e, z = beam.z + beam.dz * e, fade = Math.exp(-e / 92);
      let d = eye(x, 0.03, z, cam);
      if (d > 2.4) {
        const u = cam.f / d, rx = u * (r * along + gap * 1.6 * side + r * 0.22), q = r * side + gap * 1.6 * along, ry = Math.max(2, u * Math.max(0.2, cam.h) * q / d), near = step(2.4, 16, d);
        spot(art.ray, sx, sy, rx * 1.3, 0.30 * kind * fade * near, Math.min(ry * 1.45, 230));
        const v = Math.min(2.7, 0.55 + e * 0.036);                // объём в морозной пыли, не выше горизонта
        d = eye(x, 1.25 + v * 0.12, z, cam);
        spot(art.ray, sx, sy, rx * 1.02, 0.20 * kind * fade * near, u * v * 1.15);
      }
      e += gap;
      if (e > 260) break;
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* Насколько точка освещена лучом. */
  function inBeam(x, z) {
    const vx = x - beam.x, vz = z - beam.z, e = vx * beam.dx + vz * beam.dz;
    if (e < 1) return 0;
    const off = Math.abs(vx * beam.dz - vz * beam.dx) / (0.6 + e * 0.205);
    return Math.exp(-off * off * 1.7) * Math.exp(-e / 78);
  }

  let limA = 0, limB = W;

  function drawTrain(t) {
    const head = headAt(t), cars = [];
    for (let k = 0; k < CARS; k++) {
      const s1 = head - k * (CAR + GAP), s0 = s1 - CAR, m = track((s0 + s1) / 2, 0), d = Math.hypot(m.x - cam.x, m.z - cam.z);
      if (d < 520) cars.push([d, k, s0, s1]);
    }
    cars.sort((p, q) => q[0] - p[0]);
    const facing = (cam.x - beam.x) * beam.dx + (cam.z - beam.z) * beam.dz > 0;
    if (!facing) drawBeam(1);
    for (const c of cars) drawCar(t, c[1], c[2], c[3], c[0]);
    if (facing) drawBeam(1);
    drawLamps(head);
  }

  function drawCar(t, k, s0, s1, dist) {
    const nose = k === 0, sEnd = nose ? s1 - NOSE : s1, uEnd = nose ? (CAR - NOSE) / CAR : 1;
    let p = track(s0, 0); const x0 = p.x, z0 = p.z;
        p = track(sEnd, 0); const x1 = p.x, z1 = p.z, nl = Math.hypot(x1 - x0, z1 - z0), nx = (x1 - x0) / nl, nz = (z1 - z0) / nl;
    const rx = nz, rz = -nx;
    const side = (cam.x - (x0 + x1) / 2) * rx + (cam.z - (z0 + z1) / 2) * rz > 0 ? 1 : -1, o = 1.5 * side;
    const ax = x0 + rx * o, az = z0 + rz * o, bx = x1 + rx * o, bz = z1 + rz * o;

    // Крыша видна, когда камера выше состава
    if (cam.h > SIDE_Y1 + 0.02) roof(x0, z0, x1, z1, rx, rz, side, dist);

    const da = (ax - cam.x) * cam.s + (az - cam.z) * cam.c, db = (bx - cam.x) * cam.s + (bz - cam.z) * cam.c, dn = Math.max(NEAR, Math.min(da, db));
    if (Math.max(da, db) < NEAR) { if (nose) drawNose(x1, z1, nx, nz); return; }
    const tall = cam.f / dn * (SIDE_Y1 - SIDE_Y0), v = k % 3;

    // Торцы и гармошка между вагонами. Что ближе к камере, то рисуется позже
    const behind = (cam.x - x0) * nx + (cam.z - z0) * nz < 0;
    const wallEnd = (x, z) => {
      const q = [];
      for (const v of [[-1.42, 0.75], [1.42, 0.75], [1.42, 3.92], [-1.42, 3.92]]) { if (eye(x + rx * v[0], v[1], z + rz * v[0], cam) < 1.2) return; q.push(sx, sy); }
      const l = g.createLinearGradient(0, q[7], 0, q[1]); l.addColorStop(0, 'rgb(44,60,94)'); l.addColorStop(0.5, 'rgb(20,29,51)'); l.addColorStop(1, 'rgb(9,14,28)');
      g.fillStyle = l; quad(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]); g.fill();
    };
    const link = () => {
      if (k >= CARS - 1 || tall < 26) return;
      const q = track(s0 - GAP, 0), gx = q.x + rx * o * 0.88, gz = q.z + rz * o * 0.88;
      wallStrip(gx, gz, x0 + rx * o * 0.88, z0 + rz * o * 0.88, 0.8, 3.86, art.gap, 0, 1, 4, 1);
    };
    if (!behind) { link(); if (!nose && tall > 26) wallEnd(x1, z1); }

    if (tall < 74) {
      wallStrip(ax, az, bx, bz, SIDE_Y0, SIDE_Y1, art.whole[v], 0, uEnd, 4, 1);
    } else {
      // Салон и пассажиры глубже борта: при движении они смещаются за рамами окон
      const r = o - side * 1.75, q = o - side * 0.5;
      span(ax, az, bx, bz, uEnd);
      clipStrip(x0 + rx * r, z0 + rz * r, x1 + rx * r, z1 + rz * r, ROOM_Y0, ROOM_Y1, art.room, uEnd, 8);
      clipStrip(x0 + rx * q, z0 + rz * q, x1 + rx * q, z1 + rz * q, ROOM_Y0, ROOM_Y1, art.people[v], uEnd, 8);
      // Борт тремя поясами: у крыши, окон и юбки разный наклон к точке схода
      const c = y => (SIDE_Y1 - y) / (SIDE_Y1 - SIDE_Y0);
      for (const b of [[SIDE_Y0, 1.30, 8], [3.10, SIDE_Y1, 8], [1.28, 3.12, 4]]) wallStrip(ax, az, bx, bz, b[0], b[1], art.side, 0, uEnd, b[2], 1, null, c(b[1]), c(b[0]));
      // Отражения степи скользят по стеклу навстречу ходу
      const shift = wrap((s0 * 0.42) / 40, 1), len = (sEnd - s0) / 40;
      g.globalCompositeOperation = 'lighter';
      wallStrip(ax, az, bx, bz, 1.74, 3.04, art.glass, shift * 0.5, shift * 0.5 + len * 0.5, 16, 0.5);
      g.globalCompositeOperation = 'source-over';
    }

    if (behind) { if (tall > 26) wallEnd(x0, z0); link(); }

    // Кромка крыши и порог: гладкие линии поверх столбцов
    edgeLine(ax, az, bx, bz, SIDE_Y1 - 0.02, 'rgba(196,218,246,.75)', 0.05, 1);
    edgeLine(ax, az, bx, bz, SIDE_Y0 + 0.02, 'rgba(8,14,28,.8)', 0.07, 1);

    // Дымка расстояния
    const mist = 0.62 * step(70, 430, dist);
    if (mist > 0.01 && da > NEAR && db > NEAR) {
      eye(ax, SIDE_Y0, az, cam); const X0 = sx, Y0 = sy; eye(ax, SIDE_Y1, az, cam); const Y1 = sy;
      eye(bx, SIDE_Y1, bz, cam); const X1 = sx, Y2 = sy; eye(bx, SIDE_Y0, bz, cam); const Y3 = sy;
      g.fillStyle = rgb([38, 72, 112], mist); quad(X0, Y0, X0, Y1, X1, Y2, X1, Y3); g.fill();
    }
    if (nose) drawNose(x1, z1, nx, nz);
    if (tall < 90 && dist > 60) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { const m = (i + 0.5) / 4, d = eye(mix(ax, bx, m), 2.3, mix(az, bz, m), cam); if (d > 20) spot(art.warm, sx, sy, 4.2 * cam.f / d, 0.24 * clear(d, 260, 520), 2.7 * cam.f / d); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
  }

  /* Экранные границы борта и столбцы, за которыми есть окно: салон нужен только там. */
  const winMask = new Uint8Array(W / 8 + 2);
  function span(ax, az, bx, bz, uEnd) {
    const da = (ax - cam.x) * cam.s + (az - cam.z) * cam.c, db = (bx - cam.x) * cam.s + (bz - cam.z) * cam.c, la = (ax - cam.x) * cam.c - (az - cam.z) * cam.s, lb = (bx - cam.x) * cam.c - (bz - cam.z) * cam.s;
    const e = (l, d, l2, d2) => { if (d < NEAR) { const k = (NEAR - d) / (d2 - d); l += (l2 - l) * k; d = NEAR; } return CX + cam.f * l / d; };
    const p = e(la, da, lb, db), q = e(lb, db, la, da); limA = Math.max(0, Math.min(p, q)); limB = Math.min(W, Math.max(p, q));
    const open = X => { const k = (X - CX) / cam.f, w = clamp((k * da - la) / (lb - la - k * (db - da)), 0, 1) * uEnd * CAR - WIN.from + 0.05; return w > 0 && w < WIN.n * WIN.pitch && w % WIN.pitch < WIN.w + 0.1; };
    let past = open((limA >> 3) * 8);
    for (let i = limA >> 3; i <= limB >> 3; i++) { const next = open(i * 8 + 8); winMask[i] = past || next || open(i * 8 + 4) ? 1 : 0; past = next; }
  }
  function clipStrip(ax, az, bx, bz, y0, y1, mips, uEnd, stepX) {
    g.save(); g.beginPath(); g.rect(limA, 0, limB - limA, H); g.clip();
    wallStrip(ax, az, bx, bz, y0, y1, mips, 0, uEnd, stepX, 1, winMask);
    g.restore();
  }

  /* Отрезок в пространстве с отсечением по ближней плоскости. */
  function seg3(ax, ay, az, bx, by, bz) {
    let da = (ax - cam.x) * cam.s + (az - cam.z) * cam.c, db = (bx - cam.x) * cam.s + (bz - cam.z) * cam.c;
    if (da < 1 && db < 1) return 0;
    if (da < 1) { const k = (1 - da) / (db - da); ax += (bx - ax) * k; ay += (by - ay) * k; az += (bz - az) * k; }
    else if (db < 1) { const k = (1 - db) / (da - db); bx += (ax - bx) * k; by += (ay - by) * k; bz += (az - bz) * k; }
    da = eye(ax, ay, az, cam); const x = sx, y = sy; db = eye(bx, by, bz, cam);
    seg3.x0 = x; seg3.y0 = y; seg3.x1 = sx; seg3.y1 = sy;
    return Math.min(da, db) + Math.abs(da - db) * 0.3;
  }
  function edgeLine(ax, az, bx, bz, y, colour, thick, least) {
    const d = seg3(ax, y, az, bx, y, bz);
    if (!d) return;
    g.strokeStyle = colour; g.lineWidth = clamp(thick * cam.f / d, least, 9);
    g.beginPath(); g.moveTo(seg3.x0, seg3.y0); g.lineTo(seg3.x1, seg3.y1); g.stroke();
  }

  function roof(x0, z0, x1, z1, rx, rz, side, dist) {
    const y = SIDE_Y1 - 0.03, P = [[x0 - rx * 1.46, z0 - rz * 1.46], [x1 - rx * 1.46, z1 - rz * 1.46], [x1 + rx * 1.46, z1 + rz * 1.46], [x0 + rx * 1.46, z0 + rz * 1.46]], q = [];
    for (const v of P) { if (eye(v[0], y, v[1], cam) < 1.2) return; q.push(sx, sy); }
    const l = g.createLinearGradient(q[0], q[1], q[6], q[7]);
    l.addColorStop(0, 'rgb(168,196,232)'); l.addColorStop(0.5, 'rgb(132,162,204)'); l.addColorStop(1, 'rgb(84,110,152)');
    g.fillStyle = l; quad(q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]); g.fill();
    if (dist < 230) {                                             // блоки кондиционеров из-под снега
      g.fillStyle = 'rgba(40,58,92,.75)';
      for (let i = 0; i < 4; i++) {
        const u = 0.12 + i * 0.22, w = 0.1, b = [];
        for (const e of [[u, -0.7], [u + w, -0.7], [u + w, 0.7], [u, 0.7]]) { eye(mix(x0, x1, e[0]) + rx * e[1], y + 0.12, mix(z0, z1, e[0]) + rz * e[1], cam); b.push(sx, sy); }
        quad(b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7]); g.fill();
      }
    }
  }

  /* Тёплый свет окон на снегу вдоль состава. */
  function drawWindowGlow(t) {
    const head = headAt(t);
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < CARS; k++) {
      const s1 = head - k * (CAR + GAP), m = track(s1 - CAR / 2, 0), dist = Math.hypot(m.x - cam.x, m.z - cam.z);
      if (dist > 300) continue;
      const a = heading(s1 - CAR / 2), side = (cam.x - m.x) * Math.cos(a) - (cam.z - m.z) * Math.sin(a) > 0 ? 1 : -1, few = dist > 90 ? 3 : 1;
      const swing = a - cam.a, across = Math.abs(Math.cos(swing)), along = Math.abs(Math.sin(swing));
      for (let i = 0; i < WIN.n; i += few) {
        const s = s1 - CAR + WIN.from + WIN.w / 2 + i * WIN.pitch;
        if (s > s1 - 2 || (s > BANK_A && s < BANK_D)) continue;
        const p = track(s, side * 4.1), d = eye(p.x, 0.04, p.z, cam);
        if (d < 2.2) continue;
        const u = cam.f / d, rx = u * (2.9 * across + 1.6 * few * along), ry = Math.max(1, u * Math.max(0.2, cam.h) * (2.9 * along + 1.7 * few * across) / d);
        spot(art.warm, sx, sy, rx, 0.20 * step(2.2, 6, d) * clear(d, 140, 300), Math.min(ry, 160));
      }
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* ── Полотно, провода, мост ────────────────────────────────────────────── */

  /* Лента вдоль пути между отступами o0 и o1 на высотах y0, y1. Край за камерой
     отсекается по ближней плоскости, а не бросается.                              */
  const CUT = 1.05;
  function trace(sa, sb, o, y) {
    const out = [];
    let px = 0, pz = 0, pd = -1;
    for (let s = sa; s <= sb; s += Math.max(3, Math.abs(s - art.near) * 0.05)) {
      const p = track(s, o), x = p.x, z = p.z, d = eye(x, y, z, cam), X = sx, Y = sy;
      if (d >= CUT) {
        if (pd < CUT && s > sa) { const k = (CUT - pd) / (d - pd); eye(px + (x - px) * k, y, pz + (z - pz) * k, cam); out.push(sx, sy); }
        out.push(X, Y);
      } else if (pd >= CUT) { const k = (pd - CUT) / (pd - d); eye(px + (x - px) * k, y, pz + (z - pz) * k, cam); out.push(sx, sy); if (out.length > 6) break; }
      px = x; pz = z; pd = d;
    }
    return out;
  }
  function ribbon(sa, sb, o0, y0, o1, y1, fill) {
    const A = trace(sa, sb, o0, y0), B = trace(sa, sb, o1, y1);
    if (A.length < 4 || B.length < 4) return;
    g.beginPath(); g.moveTo(A[0], A[1]);
    for (let i = 2; i < A.length; i += 2) g.lineTo(A[i], A[i + 1]);
    for (let i = B.length - 2; i >= 0; i -= 2) g.lineTo(B[i], B[i + 1]);
    g.closePath(); g.fillStyle = fill; g.fill();
  }

  /* Ближайшая к камере точка пути: нужна, чтобы не считать километры впустую. */
  function nearest() {
    let s = now < 4 ? mix(-260, 20, now / 4) : cam.z, best = 1e9, at0 = s;
    for (let q = -300; q < 560; q += 12) { const p = track(q, 0), d = Math.hypot(p.x - cam.x, p.z - cam.z); if (d < best) { best = d; at0 = q; } }
    return at0;
  }

  function drawBed(s0) {
    const parts = [[Math.max(-420, s0 - 300), Math.min(BANK_A, s0 + 300)], [Math.max(BANK_D, s0 - 40), BANK_D - cam.z < 250 ? s0 + 430 : 0]];
    for (const p of parts) {
      if (p[1] <= p[0] + 4 || p[0] > s0 + 300) continue;
      // Насыпь: освещённый откос, затенённая полка у рельсов
      for (let i = 0; i < 6; i++) ribbon(p[0], p[1], -9.2 + i * 1.05, 0, -2.6, 0.32, 'rgba(158,192,236,.052)');
      ribbon(p[0], p[1], -3.1, 0.33, -1.9, 0.30, 'rgba(182,210,246,.20)');
      ribbon(p[0], p[1], -1.9, 0.30, 1.9, 0.30, 'rgba(12,24,48,.55)');
      ribbon(p[0], p[1], 1.9, 0.30, 6.2, 0, 'rgba(112,146,194,.22)');
      ribbon(p[0], p[1], -0.80, 0.36, -0.70, 0.36, 'rgba(176,204,240,.75)');
      ribbon(p[0], p[1], 0.70, 0.36, 0.80, 0.36, 'rgba(176,204,240,.75)');
    }
  }

  /* Приглушает высокие предметы, если их вынесло в зону заголовка. */
  const quiet = x => step(ZONE_X + 2, ZONE_X + 74, x);

  function drawWires(s0) {
    const line = (y, sag, alpha) => {
      let px = 0, py = 0, on = false;
      for (let s = s0 - 40; s < s0 + 330; s += Math.abs(s - s0) < 44 ? 2 : 6.5) {
        const p = track(s, 0.1), u = wrap(s, 52) / 52, d = eye(p.x, y - sag * 4 * u * (1 - u), p.z, cam);
        if (d < 1.4) { on = false; continue; }
        if (on && Math.min(px, sx) < W + 80) {
          const a = alpha * clear(d, 60, 300) * quiet(sx);
          if (a > 0.01) { g.strokeStyle = 'rgba(150,182,224,' + a.toFixed(3) + ')'; g.lineWidth = clamp(0.035 * cam.f / d, 0.7, 3); g.beginPath(); g.moveTo(px, py); g.lineTo(sx, sy); g.stroke(); }
        }
        px = sx; py = sy; on = true;
      }
    };
    line(5.75, 0.05, 0.75); line(7.05, 0.95, 0.6);
    for (let i = Math.floor((s0 - 40) / 52); i < (s0 + 330) / 52; i++) {
      const s = i * 52;
      if (s > BR0 - 6 && s < BR1 + 6) continue;
      const p = track(s, 3.7), x = p.x, z = p.z, d = eye(x, 0, z, cam);
      if (d < 1.5 || d > 330 || sx < -60 || sx > W + 60) continue;
      const X = sx, Y = sy, u = cam.f / d, q = track(s, 0.1), ex = q.x, ez = q.z;
      eye(ex, 6.9, ez, cam);
      const a = clear(d, 120, 330) * quiet(Math.min(X, sx));        // консоль тоже не заходит под заголовок
      if (a < 0.02) continue;
      g.globalAlpha = a; g.strokeStyle = 'rgb(46,66,102)'; g.lineWidth = clamp(0.2 * u, 1, 22);
      eye(x, 7.5, z, cam); g.beginPath(); g.moveTo(X, Y); g.lineTo(sx, sy); g.stroke();
      g.strokeStyle = 'rgba(150,182,226,.6)'; g.lineWidth = clamp(0.045 * u, 0.6, 5); g.beginPath(); g.moveTo(X - 0.08 * u, Y); g.lineTo(sx - 0.08 * u, sy); g.stroke();
      g.strokeStyle = 'rgb(74,98,140)'; g.lineWidth = clamp(0.07 * u, 0.8, 8);
      eye(x, 7.0, z, cam); const ax = sx, ay = sy; eye(ex, 6.9, ez, cam); const bx = sx, by = sy; eye(x, 5.7, z, cam);
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(sx, sy); g.stroke();
      g.globalAlpha = 1;
    }
  }

  const archY = u => 1.1 + 9.6 * 4 * u * (1 - u);
  const ARCH_O = 3.5;

  function buildBulbs() {
    const list = [];
    for (const o of [ARCH_O, -ARCH_O]) for (let k = 0; k < SPANS; k++) for (let i = 1; i < 18; i++) {
      const u = i / 18, s = BR0 + SPAN * (k + u), p = track(s, o);
      list.push({ x: p.x, y: archY(u) + 0.34, z: p.z, s, o, n: i + k * 18 });
    }
    return list;
  }

  const bridgeSeen = () => cam.z > -40 && BANK_D > cam.z - 5;

  function drawPiers() {
    for (let k = SPANS; k >= 0; k--) {
      const s = BR0 + SPAN * k, fade = clear(Math.abs(s - cam.z), 170, 330);
      if (fade < 0.02) continue;
      const L = [];
      for (const v of [[-1.4, -3.4], [1.4, -3.4], [-1.4, 3.4]]) { const p = track(s + v[0], v[1]); const d = eye(p.x, -1.4, p.z, cam); const x = sx, y = sy; eye(p.x, ICE, p.z, cam); L.push(d, x, y, sx, sy); }
      if (L[0] < 1.6 || L[5] < 1.6 || L[10] < 1.6) continue;
      g.globalAlpha = fade;
      g.fillStyle = 'rgb(22,34,60)'; quad(L[1], L[2], L[11], L[12], L[13], L[14], L[3], L[4]); g.fill();
      const q = g.createLinearGradient(0, L[2], 0, L[4]); q.addColorStop(0, 'rgb(48,68,106)'); q.addColorStop(1, 'rgb(90,120,164)');
      g.fillStyle = q; quad(L[1], L[2], L[6], L[7], L[8], L[9], L[3], L[4]); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* Балка под рельсами: тёмный борт, светлая бровка, тёплая нитка огней. */
  function drawGirder(o, near) {
    const lo = trace(BR0 - 10, BR1 + 9, o, -1.45), hi = trace(BR0 - 10, BR1 + 9, o, -0.05);
    if (lo.length < 4 || hi.length < 4) return;
    const poly = (A, B, fill) => { g.beginPath(); g.moveTo(A[0], A[1]); for (let i = 2; i < A.length; i += 2) g.lineTo(A[i], A[i + 1]); for (let i = B.length - 2; i >= 0; i -= 2) g.lineTo(B[i], B[i + 1]); g.closePath(); g.fillStyle = fill; g.fill(); };
    poly(lo, hi, near ? 'rgb(33,51,87)' : 'rgb(20,34,62)');
    if (!near) return;
    poly(hi, trace(BR0 - 10, BR1 + 9, o, -0.24), 'rgba(168,200,240,.72)');
    poly(trace(BR0 - 10, BR1 + 9, o, -0.98), trace(BR0 - 10, BR1 + 9, o, -1.06), 'rgba(110,142,190,.35)');
    poly(trace(BR0 - 10, BR1 + 9, o, -1.34), lo, 'rgba(255,186,104,.34)');
  }

  /* Арка и подвески с одной стороны пути. Тело арки — единый контур с холодным
     верхом от луны и тёплым низом от огней.                                       */
  function drawArch(o, near) {
    const rim = near ? 'rgba(178,208,246,' : 'rgba(120,150,196,', body = near ? 'rgb(35,53,90)' : 'rgb(24,39,70)';
    for (let k = SPANS - 1; k >= 0; k--) {
      const s0 = BR0 + SPAN * k;
      for (let i = 13; i > 0; i--) {
        const u = i / 14, p = track(s0 + SPAN * u, o), px = p.x, pz = p.z, d = eye(px, 0, pz, cam);
        if (d < 1.6 || d > 360 || sx < -40 || sx > W + 40) continue;
        const X = sx, Y = sy, a = clear(d, 150, 360) * quiet(sx), w = clamp(0.13 * cam.f / d, 0.6, 14);
        if (a < 0.02) continue;
        eye(px, archY(u), pz, cam);
        g.globalAlpha = a; g.strokeStyle = body; g.lineWidth = w; g.beginPath(); g.moveTo(X, Y); g.lineTo(sx, sy); g.stroke();
        g.strokeStyle = rim + '.7)'; g.lineWidth = w * 0.28; g.beginPath(); g.moveTo(X - w * 0.36, Y); g.lineTo(sx - w * 0.36, sy); g.stroke();
      }
      const P = [];
      for (let i = 0; i <= 40; i++) { const u = i / 40, p = track(s0 + SPAN * u, o), d = eye(p.x, archY(u), p.z, cam); if (d > 1.7) P.push([sx, sy, clamp(0.66 * cam.f / d, 1.3, 230), d]); }
      if (P.length < 3) continue;
      const mid = P[P.length >> 1][3], a = clear(mid, 170, 370) * quiet(Math.min(P[0][0], P[P.length - 1][0]) + 20);
      if (a < 0.02) continue;
      for (let i = 0; i < P.length; i++) { const q = P[Math.max(0, i - 1)], r = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; let nx = -(r[1] - q[1]) / l, ny = (r[0] - q[0]) / l; if (ny > 0) { nx = -nx; ny = -ny; } P[i].push(nx, ny); }
      const stripe = (f0, f1, fill) => { g.beginPath(); P.forEach((q, i) => { const x = q[0] + q[4] * q[2] * f0, y = q[1] + q[5] * q[2] * f0; i ? g.lineTo(x, y) : g.moveTo(x, y); }); for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; g.lineTo(q[0] + q[4] * q[2] * f1, q[1] + q[5] * q[2] * f1); } g.closePath(); g.fillStyle = fill; g.fill(); };
      g.globalAlpha = a;
      stripe(-0.5, 0.5, body); stripe(0.32, 0.5, rim + '.9)'); stripe(0.08, 0.13, rim + '.22)'); stripe(-0.5, -0.36, 'rgba(255,190,112,.5)');
    }
    g.globalAlpha = 1;
  }

  /* Поперечные связи между арками. */
  function drawTies() {
    for (let k = SPANS - 1; k >= 0; k--) for (let i = 9; i >= 5; i--) {
      const u = i / 14, s = BR0 + SPAN * (k + u), p = track(s, -ARCH_O), ax = p.x, az = p.z, q = track(s, ARCH_O), y = archY(u), d = seg3(ax, y, az, q.x, y, q.z);
      if (!d || d > 300) continue;
      g.globalAlpha = clear(d, 120, 300) * quiet(Math.min(seg3.x0, seg3.x1));
      g.strokeStyle = 'rgb(28,43,76)'; g.lineWidth = clamp(0.3 * cam.f / d, 0.8, 40); g.beginPath(); g.moveTo(seg3.x0, seg3.y0); g.lineTo(seg3.x1, seg3.y1); g.stroke();
    }
    g.globalAlpha = 1;
  }

  /* Огни на арках: по ним от берега к берегу бежит мягкая волна. */
  function drawBulbs(t, near) {
    g.globalCompositeOperation = 'lighter';
    for (const b of art.bulbs) {
      if ((b.o < 0) !== near) continue;
      const d = eye(b.x, b.y, b.z, cam);
      if (d < 3 || d > 340 || sx < -60 || sx > W + 60) continue;
      const u = cam.f / d, a = clear(d, 160, 340) * quiet(sx) * step(3, 9, d) * (0.74 + 0.26 * Math.sin(b.n * 0.55 - t * 3.1)) * (near ? 1 : 0.7);
      spot(art.gold, sx, sy, 5 + u * 1.25, 0.78 * a);
      spot(art.lamp, sx, sy, 2 + u * 0.24, a);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* ── Сосны, снег, искры ────────────────────────────────────────────────── */

  /* Лес расставлен один раз. Дерево, которое хоть раз зашло бы в зону заголовка,
     не сажаем вовсе: проверяем весь пролёт заранее.                              */
  function plant() {
    const rnd = dice(416), list = [], views = [], road = [];
    for (let t = 0; t <= 17; t += 0.12) views.push(lens(t, {}));
    for (let s = -420; s < 1100; s += 4) { const p = track(s, 0), a = heading(s); road.push([p.x, p.z, Math.cos(a), -Math.sin(a)]); }
    const intrudes = (x, z, h, y0) => views.some(c => {
      const d = eye(x, h + y0, z, c);
      if (d < 1 || d > 340) return false;
      const w = 0.3 * h * c.f / d;
      return sx - w < ZONE_X + 8 && sx + w > 0 && sy < ZONE_Y + 2;
    });
    const put = (x, z, h, low, y0) => {
      y0 = y0 || 0;
      let best = 1e9, side = 1;
      for (const r of road) { const dx = x - r[0], dz = z - r[1], q = dx * dx + dz * dz; if (q < best) { best = q; side = dx * r[2] + dz * r[3]; } }
      if (best < (low ? 40 : 46)) return;
      if (!y0 && z > BANK_A - 1 && z < BANK_D + 1) return;
      for (const c of views) if (Math.hypot(x - c.x, z - c.z) < (low ? 2.4 : 3.2)) return;
      if (intrudes(x, z, h, y0)) return;
      if (side < 0 && !low && !y0 && z < -20) for (let t = 0; t < 2.6; t += 0.1) {
        const c = lens(t, {}), n = track(headAt(t) - 2, 0), dn = eye(n.x, 2, n.z, c), nx = sx, d = eye(x, 0, z, c);
        if (d > 13 && d < dn && Math.abs(sx - nx) < 0.3 * h * c.f / d + 60 + 900 / dn * 6) return;
      }
      list.push({ x, z, h, y: y0, k: rnd() * 3 | 0, front: side < 0, low: !!low, flip: rnd() < 0.5 });
    };
    // передний план у поворота: проносятся между камерой и составом
    [[33, -128, 8.5], [41, -108, 10.5], [30, -92, 7.6], [52, -118, 11], [27, -78, 7.2], [23, -104, 6.4], [62, -100, 9]].forEach(p => put(p[0], p[1], p[2]));
    for (let i = 0; i < 26; i++) put(22 + rnd() * 90, -168 + rnd() * 92, 6 + rnd() * 5);
    // лес за насыпью: бежит над крышами вагонов
    for (let i = 0; i < 118; i++) put(11 + Math.pow(rnd(), 1.5) * 92, -44 + rnd() * 202, 6.5 + rnd() * 6.5);
    for (let i = 0; i < 40; i++) put(-10 + rnd() * 190, -20 - rnd() * 60, 6 + rnd() * 6);
    // дальний берег и дорога к городу
    for (let c = 0; c < 34; c++) {                                // группами, как растут на самом деле
      const x = -230 + rnd() * 430, z = BANK_D + 6 + Math.pow(rnd(), 1.5) * 240, tall = x > 5 ? 5.5 + rnd() * 5 : 3 + rnd() * 1.5, n = 3 + rnd() * 7 | 0;
      for (let i = 0; i < n; i++) put(x + (rnd() - 0.5) * 26, z + (rnd() - 0.5) * 18, tall * (0.7 + rnd() * 0.45));
    }
    // острова на реке — передний план финала
    ISLES.forEach((I, j) => { for (let i = 0; i < [11, 6, 9][j]; i++) { const w = rnd() * TAU, r = Math.sqrt(rnd()) * 0.66; put(I[0] + Math.cos(w) * I[2] * r, I[1] + Math.sin(w) * I[3] * r, [8.6, 8.8, 7.4][j] * (0.66 + rnd() * 0.42), false, ICE + 1.1); } });
    // у входа на мост: разделяют камеру и поезд, когда она отходит от вагонов
    [[-6.6, 137, 7.4], [-7.4, 149, 8.6], [-12.4, 154, 6.2]].forEach(p => put(p[0], p[1], p[2]));
    // молодые сосны у самого объектива: ниже камеры, поэтому горизонт не заслоняют
    for (let t = 0.15; t < 2.3; t += 0.17) { const c = lens(t + 0.35, {}); put(c.x + 4.8 + rnd() * 9, c.z + 4 + rnd() * 11, Math.min(4.1, c.h - 0.35) * (0.78 + rnd() * 0.2), true); }
    for (let t = 3.4; t < 7.7; t += 0.26) { const c = lens(t + 0.2, {}); put(c.x - 3.4 - rnd() * 4.6, c.z + 6 + rnd() * 7, (c.h - 0.4) * (0.72 + rnd() * 0.26), true); }
    // молодые сосенки и кусты слева, все ниже линии горизонта
    for (let i = 0; i < 150; i++) put(-9 - Math.pow(rnd(), 1.3) * 84, -196 + rnd() * 350, 0.7 + rnd() * 1.25, true);
    for (let i = 0; i < 46; i++) put(6 + rnd() * 40, -190 + rnd() * 110, 0.7 + rnd() * 1.4, true);
    return list;
  }

  function drawPines(front) {
    const seen = [];
    for (const p of art.pines) {
      if (p.front !== front) continue;
      const d = eye(p.x, p.y, p.z, cam);
      if (d < 1.9 || d > 340) continue;
      const hh = p.h * cam.f / d, ww = hh * PINE_W / PINE_H;
      if (sx + ww < 0 || sx - ww > W || sy - hh > H) continue;
      seen.push([d, p, sx, sy, hh, ww]);
    }
    seen.sort((a, b) => b[0] - a[0]);
    for (const q of seen) {
      const d = q[0], p = q[1], x = q[2], y = q[3], hh = q[4], ww = q[5];
      eye(p.x, p.y, p.z, was);
      const speed = Math.abs(x - sx), fade = clear(d, 190, 335) * step(1.9, 4.6, d);
      if (fade < 0.02) continue;
      const far = step(60, 230, d);
      const put = (img, a, w) => { g.globalAlpha = a; g.drawImage(img, x - w / 2, y - hh * 0.985, w, hh); };
      if (speed > 7 && speed > ww * 0.05) {                       // пролетает рядом: смаз длиной в путь за выдержку
        const s = art.smear[speed > ww * 0.17 ? 1 : 0][p.k];
        put(s, 0.97 * fade, ww * s.width / (PINE_W / 2));
      } else {
        const m = art.pine[p.k]; let lv = 0, th = PINE_H;
        while (lv < m.length - 1 && th > hh * 1.3) { lv++; th /= 2; }
        put(m[lv], fade, ww);
        if (far > 0.03) put(art.pineFar[p.k], fade * far * 0.72, ww);
      }
      // Луч и окна подсвечивают снег на лапах
      const lit = inBeam(p.x, p.z);
      if (lit > 0.03) { g.globalCompositeOperation = 'lighter'; put(art.pineLit[p.k], Math.min(0.85, lit * 1.25) * fade, ww); g.globalCompositeOperation = 'source-over'; }
    }
    g.globalAlpha = 1;
  }

  /* Снежный след. Пыль рождается у колёс, закручивается за составом и отстаёт.
     Положение каждого клуба — функция места и времени, а не накопленное состояние. */
  function drawDust(t) {
    const head = headAt(t), tail = head - CARS * (CAR + GAP);
    const s0 = Math.max(tail - 60, art.near - 60), s1 = Math.min(head + 2, art.near + 330), P = 1.3, seen = [];
    for (let i = Math.floor(s0 / 4); i < s1 / 4; i++) {
      const s = i * 4, h1 = wrap(i * 0.618034, 1), h2 = wrap(i * 0.754878, 1), since = (head - s) / SPEED, gone = (tail - s) / SPEED;
      if (since < 0) continue;
      const near = Math.abs(s - art.near);
      if (near > 110 && i & 1) continue;
      for (let j = 0; j < 2; j++) {
        const age = wrap(t / P + h1 + j * 0.5, 1), a = age * P, calm = gone > 0 ? Math.exp(-gone * 0.9) : 1;
        const bow = Math.exp(-since * 2.6), side = -1;
        const o = side * (1.8 + a * (1.4 + 2.2 * h2 + 1.3 * bow)), y = 0.35 + a * (0.62 + 0.85 * h1) + bow * a * 0.7 + (gone > 0 ? gone * 0.5 : 0), r = (0.7 + a * 1.65) * (1 + bow * 1.2) * (gone > 0 ? 1 + gone * 0.6 : 1);
        const p = track(s + a * 6, o), d = eye(p.x, y, p.z, cam);
        if (d < 3.4 || d > 320 || (s > BANK_A && s < BANK_D && y > 1.6)) continue;
        const rr = Math.min(190, r * 1.1 * cam.f / d);
        if (sx + rr < 0 || sx - rr > W || sy - rr > H) continue;
        const w = Math.sin(age * Math.PI), hush = sy - rr * 0.7 < ZONE_Y ? step(ZONE_X + rr * 0.1, ZONE_X + rr * 0.95, sx) : 1;
        seen.push([d, sx, sy, rr, Math.pow(w, 1.5) * (1.12 - 0.62 * age) * calm * (0.60 + 0.30 * bow) * step(3.4, 11, d) * clear(d, 150, 320) * hush, i + j & 1]);
      }
    }
    seen.sort((a, b) => b[0] - a[0]);
    for (const q of seen) spot(q[5] ? art.puff : art.puffWarm, q[1], q[2], q[3], q[4], q[3] * 0.72);
    g.globalAlpha = 1;
  }

  /* Искры на мосту: летят от тележек, падают мимо балки на лёд и гаснут. */
  function buildSparks() {
    const rnd = dice(815), list = [];
    while (list.length < 1300) {
      const te = 7.95 + 3.5 * rnd(), bogie = (rnd() * 9 | 0) * (CAR + GAP) + (rnd() < 0.5 ? 3.4 : 22.2), s = headAt(te) - bogie, ahead = s - fly.z(te);
      if (ahead < 10 || ahead > 120 || rnd() > Math.exp(-(ahead - 10) / 62) || s < BR0 + 2 || s > BR1 - 4 || rnd() > step(7.9, 8.5, te) * (1 - step(10.5, 11.4, te))) continue;
      const near = Math.pow(rnd(), 1.8);
      list.push({ te, s, v: SPEED * (0.22 + 0.42 * rnd()), o: -(0.8 + 5.6 * near), up: 0.8 + 5.4 * rnd(), life: 1.05 + 1.25 * rnd(), w: 0.7 + rnd() * 1.1, hot: rnd() });
    }
    return list;
  }

  function sparkAt(q, a, c, mirror) {
    const drag = (1 - Math.exp(-0.75 * a)) / 0.75, p = track(q.s + q.v * drag, -1.15 + q.o * drag);
    let y = 0.28 + q.up * a - 4.9 * a * a;
    if (y < ICE) y = ICE + Math.abs(Math.sin((ICE - y) * 0.8)) * 0.4;
    return eye(p.x, mirror ? 2 * ICE - y : y, p.z, c);
  }

  function drawSparks(t) {
    if (t < 7.9 || t > 13.6) return;
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const q of art.sparks) {
      const a = t - q.te;
      if (a <= 0.01 || a >= q.life) continue;
      const d0 = sparkAt(q, Math.max(0, a - SHUTTER * 3), was), x = sx, y = sy;
      if (d0 < 2) continue;
      const d = sparkAt(q, a, cam);
      if (d < 2) continue;
      const k = a / q.life, u = cam.f / d;
      g.globalAlpha = Math.min(0.9, 1.05 * (1 - k)) * quiet(sx) * step(9, 30, d) * mix(0.45, 1, step(0, 0.2, k));
      g.strokeStyle = k < 0.16 ? 'rgb(255,226,160)' : k < 0.55 ? 'rgb(255,184,84)' : 'rgb(255,118,46)';
      g.lineWidth = clamp(0.038 * u * q.w, 1, 3.1);
      g.beginPath(); g.moveTo(x, y); g.lineTo(sx + 0.01, sy); g.stroke();
      if (q.hot > 0.4) spot(art.gold, sx, sy, 4 + 0.46 * u, 0.46 * (1 - k) * quiet(sx));
      if (q.hot < 0.45 && sparkAt(q, a, cam, true) > 8) spot(art.gold, sx, sy, 2 + 0.12 * cam.f / d, 0.30 * (1 - k), 5 + 0.7 * cam.f / d);
    }
    // Место контакта под тележками и отсвет искр на льду
    const on = step(7.95, 8.5, t) * (1 - step(10.6, 11.5, t));
    if (on > 0.08) { const p = track(cam.z + 62, -5), d = eye(p.x, ICE, p.z, cam); if (d > 10) spot(art.gold, sx, sy, 20 * cam.f / d, 0.34 * on * (0.86 + 0.14 * Math.sin(t * 13)), 5.2 * cam.f / d); }
    if (on > 0) for (let j = 0; j < 9; j++) for (const b of [3.4, 22.2]) {
      const s = headAt(t) - j * (CAR + GAP) - b;
      if (s < BR0 || s > BR1) continue;
      const p = track(s, -1.2), d = eye(p.x, 0.3, p.z, cam);
      if (d < 4 || d > 160) continue;
      const beat = 0.62 + 0.38 * Math.sin(t * 27 + j * 2.3 + b);
      spot(art.gold, sx, sy, 8 + 2.2 * cam.f / d, 0.62 * on * beat * clear(d, 60, 160) * step(8, 24, d));
      spot(art.lamp, sx, sy, 3 + 0.36 * cam.f / d, 0.6 * on * beat * clear(d, 60, 160) * step(8, 24, d));
    }
    g.lineCap = 'butt'; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* Снегопад: объём вокруг камеры замкнут сам на себя, хлопья остаются на своих местах в мире. */
  const FALL = { x: 64, y: 26, z: 76 };
  function drawSnow(t) {
    const mx = was.x - cam.x, my = was.h - cam.h, mz = was.z - cam.z;
    for (let layer = 0; layer < 3; layer++) {
      g.beginPath();
      g.strokeStyle = 'rgb(206,224,248)'; g.lineCap = 'round';
      g.globalAlpha = [0.17, 0.25, 0.30][layer]; g.lineWidth = [1.1, 1.8, 2.8][layer];
      const quietPath = [];
      for (const f of art.flakes) {
        const rx = wrap(f[0] - 2.4 * t + 0.5 * Math.sin(t * f[3] + f[4]) - cam.x, FALL.x) - FALL.x / 2, ry = wrap(f[1] - 1.7 * t - cam.h, FALL.y) - FALL.y * 0.42, rz = wrap(f[2] - 3.4 * t - cam.z, FALL.z) - FALL.z / 2;
        const d = rx * cam.s + rz * cam.c;
        if (d < 3.2 || (d > 24 ? 0 : d > 9 ? 1 : 2) !== layer || ry + cam.h < (cam.z > BANK_A ? ICE : 0)) continue;
        const l = rx * cam.c - rz * cam.s, x = CX + cam.f * l / d, y = cam.y - cam.f * ry / d;
        if (x < -40 || x > W + 40 || y < -40 || y > H + 40) continue;
        const qx = rx - mx, qy = ry - my, qz = rz - mz, e = Math.max(2.4, qx * was.s + qz * was.c);
        let px = CX + was.f * (qx * was.c - qz * was.s) / e, py = was.y - was.f * qy / e;
        const len = Math.hypot(px - x, py - y);
        const cut = 11 + 10 * layer;
        if (len > cut) { px = x + (px - x) * cut / len; py = y + (py - y) * cut / len; }
        if (Math.min(x, px) < ZONE_X + 24 && y < ZONE_Y + 40) { quietPath.push(px, py, x, y); continue; }
        g.moveTo(px, py); g.lineTo(x + 0.1, y);
      }
      g.stroke();
      if (quietPath.length) {                                     // под заголовком снег почти не виден
        g.globalAlpha *= 0.16;
        g.beginPath();
        for (let i = 0; i < quietPath.length; i += 4) { g.moveTo(quietPath[i], quietPath[i + 1]); g.lineTo(quietPath[i + 2] + 0.1, quietPath[i + 3]); }
        g.stroke();
      }
    }
    // Хлопья в луче вспыхивают тёплым
    g.globalCompositeOperation = 'lighter';
    for (const f of art.motes) {
      const e = 3 + wrap(f[0] - t * 3 / 130, 1) * 130, r = (0.7 + e * 0.15) * f[1], x = beam.x + beam.dx * e + beam.dz * r, z = beam.z + beam.dz * e - beam.dx * r, y = 0.4 + wrap(f[2] - t * 0.35, 1) * (1.6 + e * 0.05), d = eye(x, y, z, cam);
      if (d < 3 || sx < 0 || sx > W) continue;
      spot(art.lamp, sx, sy, clamp(0.05 * cam.f / d, 1.3, 7), 0.75 * Math.exp(-e / 80) * (0.5 + 0.5 * Math.sin(t * 5 + f[3])) * (sx < ZONE_X && sy < ZONE_Y ? 0.1 : 1));
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.lineCap = 'butt';
  }


  /* ── Салют ─────────────────────────────────────────────────────────────── */

  const TONES = [
    { c: [255, 206, 120], h: [255, 240, 206], glow: 'gold' }, { c: [255, 92, 88], h: [255, 206, 190], glow: 'rose' }, { c: [96, 226, 214], h: [214, 255, 246], glow: 'teal' },
    { c: [255, 218, 158], h: [255, 240, 212], glow: 'gold' }, { c: [255, 138, 176], h: [255, 224, 232], glow: 'rose' }, { c: [150, 236, 160], h: [228, 255, 226], glow: 'teal' }
  ];

  /* Залп номер n. Первые поставлены вручную под финальный кадр, дальше идёт тихий повтор. */
  const SHOTS = [
    // секунда, сдвиг от города, высота, радиус, тон, вид: 0 пион, 1 ива, 2 пион с сердцевиной
    [11.05, 90, 250, 140, 0, 2], [11.65, 262, 330, 165, 1, 0], [12.15, -86, 300, 145, 2, 2], [12.65, 160, 372, 190, 0, 1], [13.05, 352, 270, 140, 3, 0], [13.4, 10, 262, 135, 4, 2],
    [13.8, 250, 366, 200, 0, 1], [14.02, -104, 338, 158, 1, 2], [14.26, 84, 318, 178, 2, 2], [14.5, 380, 346, 160, 3, 0], [14.68, 232, 226, 120, 4, 0]
  ];
  const LOOP0 = 15.2, LOOP = 0.58;

  function shot(n) {
    if (n < SHOTS.length) { const s = SHOTS[n]; return { t0: s[0], x: s[1], y: s[2], r: s[3], tone: TONES[s[4]], kind: s[5], n }; }
    const j = n - SHOTS.length, a = wrap(j * 0.618034 + 0.31, 1), b = wrap(j * 0.754878 + 0.12, 1), c = wrap(j * 0.569840 + 0.57, 1);
    return { t0: LOOP0 + j * LOOP + 0.2 * c, x: -90 + 460 * a, y: 240 + 130 * b, r: 125 + 70 * c, tone: TONES[j * 5 % 6], kind: [0, 1, 2, 0, 2][j % 5], n };
  }

  function salute(t, each) {
    if (t < 10.2) return;
    const last = t > LOOP0 - 1 ? SHOTS.length + Math.ceil((t + 1 - LOOP0) / LOOP) : SHOTS.length, first = Math.max(0, last - 14), p = cityPlace(t);
    for (let n = first; n < last; n++) {
      const s = shot(n), a = t - s.t0;
      if (a < -0.95 || a > 3.1) continue;
      each({ glow: art[s.tone.glow], light: q => q <= 0 ? 0 : (1 - Math.exp(-q * 5)) * Math.exp(-q * 1.35), s }, a, p.x + s.x, cam.y - s.y);
    }
  }

  function drawSalute(t) {
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt';
    salute(t, (S, a, x, y) => {
      const s = S.s, c = s.tone.c, h = s.tone.h;
      if (a < 0) {                                                // ракета поднимается и тормозит
        const u = 1 + a / 0.95, f = v => 1 - Math.pow(1 - clamp(v, 0, 1), 2.2), Y = v => mix(cam.y - 26, y, f(v)), X = v => x + (1 - f(v)) * 26 * Math.sin(s.n * 2.4);
        g.strokeStyle = rgb([255, 214, 150], 0.7); g.lineWidth = 1.7; g.beginPath(); g.moveTo(X(u - 0.1), Y(u - 0.1)); g.lineTo(X(u), Y(u)); g.stroke();
        spot(art.gold, X(u), Y(u), 9, 0.6);
        return;
      }
      const willow = s.kind === 1, life = willow ? 2.9 : 1.95, k = willow ? 1.9 : 2.7, fall = willow ? 30 : 21;
      { const l = 0.82 * S.light(a); if (l > 0.05) spot(S.glow, x, y, s.r * mix(0.6, 1.22, step(0, 0.5, a)), l); }
      const smoke = step(0.25, 0.9, a) * (1 - step(1.6, 3.1, a));
      for (let i = 0; i < 2; i++) spot(art.puff, x + (i - 0.5) * s.r * 0.7 + a * 9, y + s.r * 0.12 * (i ? -1 : 1) + a * 6, s.r * (0.46 + 0.16 * a), 0.085 * smoke);
      if (a > life) return;
      const dirs = art.burst, n = dirs.length / 3, turn = s.n * 1.7, ct = Math.cos(turn), st = Math.sin(turn);
      const fade = Math.pow(1 - a / life, 1.15) * mix(0.10, 1, step(0.02, 0.34, a)), young = 0.62 * step(0.7, 0.2, a);
      const tone = [mix(c[0], h[0], young), mix(c[1], h[1], young), mix(c[2], h[2], young)];
      //            начало и конец хвоста в секундах, толщина, яркость
      const tails = willow ? [[0.62, 0.28, 1.3, 0.28], [0.28, 0.09, 1.9, 0.52], [0.1, 0, 2.7, 1]] : [[0.36, 0.16, 1.3, 0.28], [0.16, 0.055, 2, 0.58], [0.06, 0, 2.9, 1]];
      const shell = (R, colour, from, every) => {
        const e = tails.map(T => [Math.max(0, a - T[0]), Math.max(0, a - T[1])].map(q => [R * (1 - Math.exp(-k * q)), fall * q * q]));
        g.strokeStyle = rgb(colour, 1);
        tails.forEach((T, m) => {
          const groups = m === 2 && a > life * 0.45 ? 3 : 1;      // мерцают только головки и только на излёте
          g.lineCap = m === 2 && a < 0.8 ? 'round' : 'butt';
          for (let grp = 0; grp < groups; grp++) {
            g.globalAlpha = clamp(T[3] * fade * (groups > 1 ? 0.62 + 0.38 * Math.sin(a * 17 + grp * 2.1) : 1), 0, 1); g.lineWidth = T[2];
            g.beginPath();
            for (let i = from + grp * every; i < n; i += groups * every) {
              const X = dirs[i * 3] * ct - dirs[i * 3 + 2] * st, Y = dirs[i * 3 + 1], p0 = e[m][0], p1 = e[m][1];
              g.moveTo(x + X * p0[0], y - Y * p0[0] + p0[1]); g.lineTo(x + X * p1[0] + 0.01, y - Y * p1[0] + p1[1]);
            }
            g.stroke();
          }
        });
      };
      shell(s.r, tone, 0, 1);
      if (s.kind === 2) shell(s.r * 0.52, [255, 222, 150], 1, 3);
    });
    g.lineCap = 'butt'; g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* Отсветы салюта на снегу, крышах и морозной дымке. */
  function drawSaluteLight(t) {
    g.globalCompositeOperation = 'lighter';
    salute(t, (S, a, x) => { const l = S.light(a); if (l > 0.12) spot(S.glow, x - 40, cam.y + 62, 380, 0.18 * l, 80); });
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  /* ── Сборка кэшей и кадр ───────────────────────────────────────────────── */

  function prepare() {
    const a = {}, rnd = dice(77);
    { const c = sheet(W, 640); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(paintSky(), 0, 0, W, 640); a.sky = c; }
    a.floor = sheet(W / 2, H / 2);
    a.gold = halo([255, 188, 96], 0.8); a.warm = halo([255, 172, 88], 0.8); a.lamp = halo([255, 236, 204], 1);
    a.ray = blob(128, [[0, 'rgba(255,232,190,.62)'], [0.3, 'rgba(255,226,182,.36)'], [0.62, 'rgba(236,222,206,.12)'], [1, 'rgba(210,216,226,0)']]);
    a.dark = halo([6, 16, 38], 1); a.snowy = halo([176, 206, 244], 0.8); a.rose = halo([255, 104, 96], 0.75); a.teal = halo([92, 220, 208], 0.7);
    a.puff = paintPuff(5, [98, 130, 178], [216, 232, 252]); a.puffWarm = paintPuff(9, [130, 152, 192], [240, 240, 246]);

    const land = [[24, 46, 86], [52, 88, 138], [134, 168, 214]];
    const near = snow(512, 21, [[26, 5, 0.8], [58, 9, 0.5], [120, 18, 0.26]], 1.5, land), mid = snow(512, 22, [[9, 5, 1], [21, 11, 0.55], [52, 25, 0.24]], 2.6, land), far = snow(512, 23, [[11, 7, 1], [27, 13, 0.5], [60, 24, 0.2]], 2.4, land);
    const drift = paintWisps(), wisps = [
      { img: drift, ppm: 1.9, vx: -2.6, vz: -11, fade: d => 0.34 * step(26, 60, d) * clear(d, 90, 176) },
      { img: drift, ppm: 5, vx: -2.6, vz: -11, fade: d => 0.42 * step(3, 13, d) * clear(d, 26, 66) }
    ];
    a.land = [
      { img: far, ppm: 1, vx: 0, vz: 0, fade: d => d < 34 ? 0 : 0.85 * clear(d, 130, 330) },
      { img: mid, ppm: 4, vx: 0, vz: 0, fade: d => d < 8 ? 0 : clear(d, 38, 84) },
      { img: near, ppm: 16, vx: 0, vz: 0, fade: d => 0.9 * clear(d, 9, 21) }, wisps[0], wisps[1]
    ];
    a.ice = [
      { img: paintIce(false), ppm: 1.7, vx: 0, vz: 0, fade: d => 0.40 * step(24, 46, d) * clear(d, 90, 196) },
      { img: paintIce(true), ppm: 5, vx: 0, vz: 0, fade: d => 0.42 * clear(d, 26, 66) }, wisps[0], wisps[1]
    ];

    const sides = shrink(paintSide(1), 7), rooms = shrink(paintRoom(2), 6), people = [0, 1, 2].map(i => shrink(paintPeople(i), 6));
    a.side = sides; a.room = rooms; a.people = people;
    a.whole = [0, 1, 2].map(i => {
      const c = sheet(sides[1].width, sides[1].height), q = c.getContext('2d'), k = 0.5, y = (SIDE_Y1 - ROOM_Y1) * PPM * k;
      q.drawImage(rooms[1], 0, y); q.drawImage(people[i][1], 0, y); q.drawImage(sides[1], 0, 0);
      q.globalCompositeOperation = 'destination-in';              // за контур борта салон не выходит
      box(q, 1, 0, c.width - 2, c.height, 10); q.fillStyle = '#000'; q.fill();
      return shrink(c, 6);
    });
    { const c = sheet(8, 64), q = c.getContext('2d'); q.fillStyle = fall(q, 0, 64, [[0, [34, 46, 74]], [0.3, [14, 20, 36]], [1, [6, 9, 18]]]); q.fillRect(0, 0, 8, 64); q.fillStyle = 'rgba(60,80,120,.6)'; q.fillRect(1, 0, 1, 64); q.fillRect(4, 0, 1, 64); q.fillRect(6, 0, 1, 64); a.gap = [c]; }
    a.glass = [paintGlass()];
    a.nose = buildNose();

    const pines = [paintPine(12, 0), paintPine(31, 1), paintPine(58, 2)];
    a.pine = pines.map(p => shrink(p, 5));
    a.pineFar = pines.map(p => tinted(shrink(p, 3)[2], [40, 74, 114], 1));
    a.pineLit = pines.map(p => tinted(shrink(p, 2)[1], [255, 224, 176], 0.42));
    a.smear = [pines.map(p => smeared(p, 11, 1)), pines.map(p => smeared(p, 34, 2))];
    dressCity(a, paintCity());

    a.stars = [];
    for (let i = 0; i < 420; i++) { const b = Math.pow(rnd(), 2.6); a.stars.push({ a: (-46 + rnd() * 116) * RAD, e: 0.03 + rnd() * 0.56, b: 0.18 + 0.72 * b, r: 1 + b * 1.3, w: 0.7 + rnd() * 2, p: rnd() * TAU, c: ['rgb(214,228,255)', 'rgb(255,240,214)', 'rgb(190,212,255)'][rnd() * 3 | 0] }); }
    a.flakes = [];
    for (let i = 0; i < 520; i++) a.flakes.push([rnd() * FALL.x, rnd() * FALL.y, rnd() * FALL.z, 0.6 + rnd() * 1.4, rnd() * TAU]);
    a.motes = [];
    for (let i = 0; i < 90; i++) a.motes.push([rnd(), rnd() * 2 - 1, rnd(), rnd() * TAU]);
    a.burst = new Float32Array(108 * 3);                          // равномерно по сфере
    for (let i = 0; i < 108; i++) { const y = 1 - 2 * (i + 0.5) / 108, r = Math.sqrt(1 - y * y), q = i * 2.399963, m = 0.86 + rnd() * 0.2; a.burst.set([Math.cos(q) * r * m, y * m, Math.sin(q) * r * m], i * 3); }

    a.bulbs = buildBulbs();
    a.sparks = buildSparks();
    a.pines = plant();
    a.grade = paintGrade();
    return a;
  }

  /* Город в размере кадра: силуэт, огни и зарево над крышами одной картинкой. */
  function dressCity(a, city) {
    const w = CITY_W * CITY_K, h = CITY_H * CITY_K, pad = 190, lit = sheet(w + pad * 2, h + pad + 70), q = lit.getContext('2d'), base = pad + CITY_Y * CITY_K, cx = lit.width / 2;
    const small = shrink(city, 2)[1];
    q.imageSmoothingQuality = 'high';
    const glow = (img, x, y, rx, ry, k) => { q.globalAlpha = k; q.drawImage(img, x - rx, y - ry, rx * 2, ry * 2); };
    glow(a.gold, cx + 50, base - 18, 470, 185, 0.40); glow(a.rose, cx + 150, base - 60, 330, 170, 0.24); glow(a.teal, cx + 24, base - 54, 130, 110, 0.22);
    q.globalAlpha = 1; q.drawImage(small, pad, pad, w, h);
    lit.base = base;
    const mist = sheet(lit.width, lit.height), m = mist.getContext('2d');
    m.imageSmoothingQuality = 'high'; m.drawImage(small, pad, pad, w, h);
    m.globalCompositeOperation = 'source-atop'; m.fillStyle = 'rgb(35,66,106)'; m.fillRect(0, 0, mist.width, mist.height);
    a.cityLit = lit; a.cityMist = mist;
  }

  /* Позёмка: полупрозрачные струи, вытянутые вдоль пути. */
  function paintWisps() {
    const n = 512, one = sheet(n, n), q = one.getContext('2d'), im = q.createImageData(n, n), d = im.data, f = new Float32Array(n * n), rnd = dice(33), c = sheet(n * 2, n), g2 = c.getContext('2d');
    noise(n, n, 17, 4, rnd, f, 0.52); noise(n, n, 47, 8, rnd, f, 0.46); noise(n, n, 110, 15, rnd, f, 0.24);
    for (let i = 0; i < n * n; i++) { const k = step(0.08, 0.78, f[i]); d[i * 4] = 186; d[i * 4 + 1] = 210; d[i * 4 + 2] = 242; d[i * 4 + 3] = 190 * k; }
    q.putImageData(im, 0, 0);
    g2.drawImage(one, 0, 0); g2.drawImage(one, n, 0);
    return c;
  }

  function paintIce(cracks) {
    const n = 512, c = sheet(n * 2, n), g2 = c.getContext('2d'), rnd = dice(8), f = new Float32Array(n * n), one = sheet(n, n), q = one.getContext('2d'), im = q.createImageData(n, n), d = im.data;
    noise(n, n, 7, 5, rnd, f, 0.7); noise(n, n, 19, 13, rnd, f, 0.4); noise(n, n, 46, 30, rnd, f, 0.2);
    for (let i = 0; i < n * n; i++) { const k = step(0.12, 0.62, f[i]); d[i * 4] = mix(18, 118, k); d[i * 4 + 1] = mix(40, 152, k); d[i * 4 + 2] = mix(74, 198, k); d[i * 4 + 3] = 40 + 200 * k; }
    q.putImageData(im, 0, 0);
    q.lineCap = 'round';                                          // трещины
    for (let i = 0; i < (cracks ? 15 : 0); i++) { let x = rnd() * n, y = rnd() * n, a = rnd() * TAU; q.strokeStyle = 'rgba(176,208,244,' + (0.12 + rnd() * 0.18) + ')'; q.lineWidth = 1.2 + rnd() * 1.6; q.beginPath(); q.moveTo(x, y); for (let j = 0; j < 9; j++) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 24; y += Math.sin(a) * 24; q.lineTo(x, y); } q.stroke(); }
    g2.drawImage(one, 0, 0); g2.drawImage(one, n, 0);
    return c;
  }

  /* Что отражается в стёклах: просветы неба между соснами. Повторяется каждые полширины. */
  function paintGlass() {
    const w = 1024, h = 96, c = sheet(w * 2, h), q = c.getContext('2d'), rnd = dice(64);
    for (let i = 0; i < 46; i++) {
      const x = rnd() * w, b = 8 + rnd() * 54, a = 0.10 + rnd() * 0.34;
      [x, x - w, x + w, x + 2 * w].forEach(X => { const l = q.createLinearGradient(X, 0, X + b, 0); l.addColorStop(0, 'rgba(86,132,196,0)'); l.addColorStop(0.5, 'rgba(110,158,222,' + a + ')'); l.addColorStop(1, 'rgba(86,132,196,0)'); q.fillStyle = l; q.beginPath(); q.moveTo(X, 0); q.lineTo(X + b, 0); q.lineTo(X + b * 0.72, h); q.lineTo(X + b * 0.28, h); q.fill(); });
    }
    return c;
  }

  function paintGrade() {
    const c = sheet(W, H), q = c.getContext('2d'), l = q.createRadialGradient(W * 0.571, H * 0.444, H * 0.444, W * 0.526, H * 0.476, W * 0.741);
    l.addColorStop(0, 'rgba(3,8,20,0)'); l.addColorStop(0.55, 'rgba(3,8,20,.05)'); l.addColorStop(1, 'rgba(3,8,20,.5)');
    q.fillStyle = l; q.fillRect(0, 0, W, H);
    return c;
  }

  function frame(t) {
    now = t;
    lens(t, cam); lens(Math.max(0, t - SHUTTER), was);
    if (t < SHUTTER) lens(0, was);
    aimBeam(headAt(t));
    const s0 = nearest();
    art.near = s0;

    g.fillStyle = 'rgb(9,20,46)'; g.fillRect(0, 0, W, H);          // ничего от прошлого кадра
    drawSky(t);
    drawHills(t);
    drawSalute(t);
    drawCity(t);
    drawGround(t);
    drawSaluteLight(t);
    drawPines(false);
    drawBed(s0);
    drawWindowGlow(t);
    drawWires(s0);
    if (bridgeSeen()) { drawArch(ARCH_O, false); drawTies(); drawBulbs(t, false); }
    drawTrain(t);
    drawDust(t);
    drawSparks(t);
    if (bridgeSeen()) { drawArch(-ARCH_O, true); drawBulbs(t, true); }
    drawPines(true);
    drawSnow(t);
    g.globalAlpha = 1;
    g.drawImage(art.grade, 0, 0);
  }

  let target = null;

  window.ZRailNight = {
    mount(canvas) {
      target = canvas.getContext('2d');
      if (art) return;
      art = prepare();
      const warm = sheet(W, H);                                   // прогрев: первый кадр в эфире идёт без запинки
      g = warm.getContext('2d'); baseX = baseY = 1;
      [0.4, 5.2, 9.4, 14.4].forEach(frame);
      g = null;
    },
    draw(seconds) {
      if (!target || !art) return;
      const t = Math.max(0, +seconds || 0), c = target.canvas;
      g = target;
      g.save();
      baseX = c.width / W; baseY = c.height / H;
      g.setTransform(baseX, 0, 0, baseY, 0, 0);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowBlur = 0; g.shadowColor = 'transparent';
      if ('filter' in g) g.filter = 'none';
      g.imageSmoothingEnabled = true;
      g.beginPath(); g.rect(0, 0, W, H); g.clip();
      try { frame(t); } finally { g.restore(); g = null; }
    },
    destroy() { art = null; target = null; g = null; }
  };
})();

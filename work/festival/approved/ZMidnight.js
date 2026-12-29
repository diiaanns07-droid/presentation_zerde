/*
  ZMidnight — полночь над Астаной. Сцена на 31 секунду, холст 1600×900, 2D.

    ZMidnight.mount(canvas)   один раз и заранее: строит кэши, на холсте пока ничего не меняет
    ZMidnight.draw(seconds)   кадр на любой секунде, в любом порядке
    ZMidnight.destroy()       освобождает кэши; последний кадр остаётся на холсте

  Кадр — чистая функция времени: своих часов, обработчиков, случайных чисел,
  сети, шрифтов и звука нет. Пауза и перемотка дают тот же самый кадр.
  Состояние контекста после draw такое же, как до него.

   0,0–4,0    стеклянные часы крупно, стрелки сходятся на двенадцати
   4,0        первый удар; дальше ещё одиннадцать, каждые 0,45 с до 8,95
   4,2–9,8    камера уходит назад, с каждым ударом загорается новая часть города
   9,3–13,6   кометы от краёв к Байтереку, золотые и вишнёвые пионы
  13,7–18,9   хризантемы, кресты, пионы в две и три ступени
  19,5–22,9   три золотые ивы, под ними низкие вишнёвые пионы
  23,3–25,9   тишина, одна комета
  25,95       огромный золотой салют; с 26,9 его искры встают в 2027
  31,0        финал. Если рисовать дальше, он живёт: вода, искры, редкие дальние залпы

  Место под тост: x 80–832, y 180–612 — здесь темно всё время показа.
*/
(function () {
  'use strict';

  const W = 1600;
  const H = 900;

  /* ───────────── Счёт ───────────── */

  const PI = Math.PI;
  const TAU = PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const mix = (a, b, k) => a + (b - a) * k;
  const span = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = k => k * k * (3 - 2 * k);
  const smoother = k => k * k * k * (k * (k * 6 - 15) + 10);
  const ease = (t, a, b) => smooth(span(t, a, b));
  const step = (a, b, v) => smooth(clamp((v - a) / (b - a), 0, 1));
  const outCubic = k => 1 - Math.pow(1 - k, 3);

  // одинаковые «случайные» числа на любой машине
  function hash(n, m) {
    let h = (Math.imul(n | 0, 374761393) + Math.imul(m | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function dice(seed) {
    let i = 0;
    return (a, b) => {
      const v = hash(seed, ++i);
      return a == null ? v : a + (b - a) * v;
    };
  }
  function noise(x, y, seed) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = smooth(x - i);
    const v = smooth(y - j);
    const s = seed * 7919;
    const at = (a, b) => hash(a + s, b);
    return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
  }
  function fbm(x, y, seed, n) {
    let v = 0;
    let a = 0.5;
    for (let i = 0; i < n; i++) {
      v += a * noise(x, y, seed + i);
      x *= 2.03;
      y *= 2.03;
      a *= 0.5;
    }
    return v / (1 - Math.pow(0.5, n));
  }

  /* ───────────── Холсты-кэши ───────────── */

  let S = null; // всё состояние установленной сцены

  function sheet(w, h, temp) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    if (S && !temp) S.sheets.push(c);
    return c;
  }
  const pen = c => c.getContext('2d');

  // чёрно-белый рисунок → поле высот 0…1
  function field(w, h, draw) {
    const c = sheet(w, h, true);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    draw(g);
    const d = g.getImageData(0, 0, w, h).data;
    const out = new Float32Array(w * h);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
    c.width = c.height = 1;
    return out;
  }

  // мягкое размытие поля: три прохода скользящим средним
  function soften(src, w, h, r) {
    let a = Float32Array.from(src);
    let b = new Float32Array(w * h);
    const k = 1 / (2 * r + 1);
    for (let pass = 0; pass < 3; pass++) {
      for (let y = 0; y < h; y++) {
        const o = y * w;
        let s = 0;
        for (let i = -r; i <= r; i++) s += a[o + clamp(i, 0, w - 1)];
        for (let x = 0; x < w; x++) {
          b[o + x] = s * k;
          s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let i = -r; i <= r; i++) s += b[x + clamp(i, 0, h - 1) * w];
        for (let y = 0; y < h; y++) {
          a[y * w + x] = s * k;
          s += b[x + Math.min(h - 1, y + r + 1) * w] - b[x + Math.max(0, y - r) * w];
        }
      }
    }
    return a;
  }

  // попиксельная отрисовка: shade пишет в P линейный цвет и прозрачность
  const P = { r: 0, g: 0, b: 0, a: 1 };
  const CURVE = new Uint8ClampedArray(8193); // плёночная кривая: гамма и мягкий контраст
  for (let i = 0; i <= 8192; i++) {
    const v = Math.pow(1 - Math.exp((-i / 8192) * 8 * 1.12), 1 / 2.2);
    CURVE[i] = 255 * mix(v, smooth(v), 0.5);
  }
  const film = v => CURVE[v <= 0 ? 0 : v >= 8 ? 8192 : (v * 1024) | 0];
  const plain = v => (v <= 0 ? 0 : v >= 1 ? 255 : v * 255); // для слоёв, которые прибавляются
  function paint(w, h, shade, curve) {
    const tone = curve || film;
    const c = sheet(w, h);
    const g = pen(c);
    const img = g.createImageData(c.width, c.height);
    const d = img.data;
    let o = 0;
    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++, o += 4) {
        P.a = 1;
        shade(x, y, y * c.width + x);
        if (P.a <= 0) continue;
        d[o] = tone(P.r);
        d[o + 1] = tone(P.g);
        d[o + 2] = tone(P.b);
        d[o + 3] = P.a * 255;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  /* ───────────── Свет: что отражается в стекле и золоте ─────────────
     Пятна света вокруг сцены. x вправо, y вверх, z к зрителю.
     [направление, резкость, цвет] */

  const LOBES = (function () {
    const list = [
      [-0.5, 0.64, 0.58, 46, 10, 7.8, 5.2], // главный тёплый свет слева сверху
      [-0.5, 0.64, 0.58, 5, 0.62, 0.42, 0.26],
      [0.8, 0.22, -0.52, 11, 0.3, 0.6, 1.45], // холодный контровой справа
      [-0.72, -0.1, -0.62, 9, 1.1, 0.5, 0.2], // тёплый контровой слева
      [0.46, -0.66, 0.4, 8, 1.5, 0.5, 0.18], // золото от воды снизу
      [0.3, 0.42, 0.85, 30, 1.5, 1.2, 0.95], // малый заполняющий
      [-0.12, 0.3, 0.94, 3, 0.15, 0.11, 0.08],
      [0, 1, 0, 2.2, 0.03, 0.055, 0.13] // ночное небо
    ];
    const out = [];
    list.forEach(l => {
      const m = Math.hypot(l[0], l[1], l[2]);
      out.push(l[0] / m, l[1] / m, l[2] / m, l[3], l[4], l[5], l[6]);
    });
    return new Float64Array(out);
  })();
  const E = { r: 0, g: 0, b: 0 };
  function env(x, y, z, soft) {
    let r = 0.012;
    let g = 0.014;
    let b = 0.026;
    for (let i = 0; i < LOBES.length; i += 7) {
      const s = LOBES[i + 3];
      const k = 1 / (1 + soft * s);
      const d = (x * LOBES[i] + y * LOBES[i + 1] + z * LOBES[i + 2] - 1) * s * k;
      if (d < -8) continue;
      const e = Math.exp(d) * k;
      r += e * LOBES[i + 4];
      g += e * LOBES[i + 5];
      b += e * LOBES[i + 6];
    }
    // полоса городских огней у горизонта
    const q = (y + 0.2) / (0.09 + soft);
    if (q > -3 && q < 3) {
      const a = Math.atan2(x, z) * 9;
      const e = Math.exp(-q * q) * (soft < 0.05 ? 0.35 + 1.3 * Math.pow(noise(a * 2.2, y * 14, 5), 3) * 2.2 : 0.5);
      r += e * 0.95;
      g += e * 0.52;
      b += e * 0.26;
    }
    E.r = r;
    E.g = g;
    E.b = b;
  }
  // окно тёплой комнаты: направление на него — поворот az и угол phi от зрителя
  function frame(az, phi, a, b) {
    const c = Math.cos(az);
    const s = Math.sin(az);
    const u = Math.sin(phi);
    const v = Math.cos(phi);
    return [u * c, u * s, v, -s, c, 0, v * c, v * s, -u, a, b];
  }
  // насколько луч попадает в окно: четыре стекла и переплёт
  function pane(x, y, z, f, soft) {
    const d = x * f[0] + y * f[1] + z * f[2];
    if (d < 0.2) return 0;
    const u = Math.abs((x * f[3] + y * f[4] + z * f[5]) / d);
    const v = Math.abs((x * f[6] + y * f[7] + z * f[8]) / d);
    if (u > f[9] + soft || v > f[10] + soft) return 0;
    const bar = 0.028;
    return step(f[9] + soft, f[9] - soft, u) * step(f[10] + soft, f[10] - soft, v) * step(bar - soft, bar + soft, u) * step(bar - soft, bar + soft, v);
  }
  // отражение металла: нормаль n, зритель по оси z
  const GOLD = [1, 0.64, 0.2];
  const ROSE = [1, 0.54, 0.32];
  function metal(nx, ny, nz, soft, f, power) {
    const m = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
    nx *= m;
    ny *= m;
    nz *= m;
    env(2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1, soft);
    const edge = Math.pow(1 - clamp(nz, 0, 1), 5);
    P.r = E.r * mix(f[0], 1, edge) * power;
    P.g = E.g * mix(f[1], 1, edge) * power;
    P.b = E.b * mix(f[2], 1, edge) * power;
  }
  const css = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')';

  /* ───────────── Стеклянные часы: кэши ─────────────
     Шар, рельеф и металл посчитаны попиксельно, поэтому блики лежат по форме.
     Вращается только то, что вращается в настоящем механизме. */

  const TR = 430; // радиус шара
  const DR = 300; // радиус циферблата
  const AR = 170; // окно с механизмом
  const gray = v => 'rgb(' + [v, v, v].map(q => (255 * q) | 0).join() + ')';

  // обводка с круглым профилем: будущий рельеф
  function bead(g, w, top) {
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.globalCompositeOperation = 'lighten';
    for (let i = 0; i < 7; i++) {
      const k = (i + 0.4) / 7;
      g.lineWidth = w * (1 - k);
      g.strokeStyle = gray(top * Math.sqrt(1 - (1 - k) * (1 - k)));
      g.stroke();
    }
  }
  // қошқар мүйіз: пара завитков
  function horns(g, s) {
    g.beginPath();
    for (const m of [-1, 1]) {
      g.moveTo(0, 0.7 * s);
      g.bezierCurveTo(m * 0.02 * s, 0.1 * s, m * 0.08 * s, -0.36 * s, m * 0.42 * s, -0.4 * s);
      g.bezierCurveTo(m * 0.82 * s, -0.42 * s, m * 0.84 * s, 0.16 * s, m * 0.5 * s, 0.16 * s);
      g.bezierCurveTo(m * 0.24 * s, 0.16 * s, m * 0.22 * s, -0.14 * s, m * 0.45 * s, -0.13 * s);
    }
  }
  const torus = (r, c, w) => {
    const q = (r - c) / w;
    return q * q < 1 ? Math.sqrt(1 - q * q) : 0;
  };

  // вишнёвое стекло, посеребрённое изнутри: цветное зеркало под прозрачным слоем
  const WINDOW = frame(2.3, 1.96, 0.36, 0.2);
  const WINDOW2 = frame(-0.62, 2.12, 0.18, 0.12);
  function buildBall() {
    const n = TR * 2 + 8;
    const c = n / 2;
    const ball = paint(n, n, (px, py) => {
      const x = (px + 0.5 - c) / TR;
      const y = (c - py - 0.5) / TR;
      const q = x * x + y * y;
      if (q > 1.01) {
        P.a = 0;
        return;
      }
      if (q < 0.42) {
        P.r = 0.002;
        P.g = 0.003;
        P.b = 0.006;
        return;
      }
      const r = Math.sqrt(q);
      const z = Math.sqrt(Math.max(0.0004, 1 - q));
      const dx = 2 * z * x;
      const dy = 2 * z * y;
      const dz = 2 * z * z - 1;
      const edge = 0.07 + 0.93 * Math.pow(1 - z, 5);
      // резкое отражение снаружи
      env(dx, dy, dz, 0.004);
      const w1 = pane(dx, dy, dz, WINDOW, 0.016) * 3.3 + pane(dx, dy, dz, WINDOW2, 0.03) * 1.1;
      const oR = E.r + w1;
      const oG = E.g + w1 * 0.8;
      const oB = E.b + w1 * 0.55;
      // цветное — от серебра под стеклом, чуть сдвинуто и мягче
      const s = 0.965;
      const zz = Math.sqrt(1 - q * s * s);
      const mx = 2 * zz * x * s;
      const my = 2 * zz * y * s;
      const mz = 2 * zz * zz - 1;
      env(mx, my, mz, 0.03);
      const w2 = pane(mx, my, mz, WINDOW, 0.05) * 0.9 + pane(mx, my, mz, WINDOW2, 0.06) * 0.6;
      const lum = 0.5 * E.r + 0.4 * E.g + 0.3 * E.b + w2;
      // свет, собранный стеклом с противоположной стороны
      const g1 = Math.exp(9 * (x * 0.52 - y * 0.6 + z * 0.62 - 1));
      const g2 = Math.exp(4 * (-x * 0.78 - y * 0.16 + z * 0.6 - 1));
      const deep = 0.012 + 0.5 * g1 + 0.11 * g2 + lum * 0.62;
      const wall = step(0.86, 0.985, r); // у края взгляд идёт сквозь толщу стекла
      const dim = 1 - 0.62 * wall;
      P.r = deep * dim + oR * edge;
      P.g = (deep * deep * 0.035 + lum * 0.006) * dim + oG * edge;
      P.b = (deep * deep * 0.05 + lum * 0.022 + 0.0015) * dim + oB * edge;
      P.a = clamp((1 - r) * TR + 0.5, 0, 1);
    });
    // город и ветка вокруг шара сжимаются у его края в россыпь огней
    const g = pen(ball);
    g.translate(c, c);
    g.globalCompositeOperation = 'lighter';
    const d = dice(77);
    for (let i = 0; i < 150; i++) {
      const top = i < 34;
      const side = d() < 0.5 ? 0 : PI;
      const az = top ? d(0.32, 2.82) : side + d(-0.3, 0.16) * (side ? -1 : 1);
      const phi = top ? d(1.78, 2.45) : d(1.76, 2.8);
      mirrorSpot(g, az, phi, top ? d(0.05, 0.1) : d(0.018, 0.055), S.spot[top ? i % 3 : (d() * 1.7) | 0], top ? 0.95 : d(0.3, 0.9));
    }
    return ball;
  }
  // отражение маленького огня в шаре: место и сжатие по форме сферы
  function mirrorSpot(g, az, phi, size, img, alpha) {
    const r = Math.sin(phi / 2) * TR;
    const c = Math.cos(phi / 2);
    g.save();
    g.rotate(-az);
    g.translate(r, 0);
    const w = size * c * 0.5 * TR * 3.4;
    const h = ((size * 0.5) / Math.max(0.2, c)) * TR * 3.4;
    g.globalAlpha = alpha;
    g.drawImage(img, -w / 2, -h / 2, w, h);
    g.restore();
  }

  // золотой ободок и роспись по стеклу
  function buildTrim() {
    const n = TR * 2 + 8;
    const c = n / 2;
    const hgt = field(n, n, g => {
      g.translate(c, c);
      const N = 18;
      for (let i = 0; i < N; i++) {
        g.save();
        g.rotate((i / N) * TAU);
        g.translate(0, -TR * 0.862);
        g.scale(1, 0.74);
        horns(g, 47);
        bead(g, 6.5, 0.9);
        // росток над завитками
        g.beginPath();
        g.moveTo(0, 6);
        g.quadraticCurveTo(-9, -16, 0, -33);
        g.quadraticCurveTo(9, -16, 0, 6);
        bead(g, 5, 0.9);
        g.restore();
        g.save();
        g.rotate(((i + 0.5) / N) * TAU);
        for (const [d, w] of [[0.812, 8], [0.846, 11], [0.883, 7.5], [0.912, 5]]) {
          g.beginPath();
          g.moveTo(0, -TR * d);
          g.lineTo(0.01, -TR * d);
          bead(g, w, 0.9);
        }
        g.restore();
      }
      for (let i = 0; i < 108; i++) {
        const a = (i / 108) * TAU;
        g.beginPath();
        g.moveTo(Math.cos(a) * TR * 0.951, Math.sin(a) * TR * 0.951);
        g.lineTo(Math.cos(a) * TR * 0.951 + 0.01, Math.sin(a) * TR * 0.951);
        bead(g, 5.2, 0.85);
      }
    });
    const far = soften(hgt, n, n, 2);
    return paint(n, n, (px, py, i) => {
      const dx = px + 0.5 - c;
      const dy = c - py - 0.5;
      const x = dx / TR;
      const y = dy / TR;
      const r = Math.hypot(x, y);
      P.a = 0;
      if (r > 0.99 || r < 0.67) return;
      const a = Math.atan2(y, x);
      const big = torus(r, 0.744, 0.031);
      const thin = torus(r, 0.703, 0.0125);
      if (big > 0 || thin > 0) {
        const rc = big > 0 ? 0.744 : 0.703;
        const w = big > 0 ? 0.031 : 0.0125;
        const q = (r - rc) / w;
        // витой ободок
        const ph = a * 90 + q * 1.7;
        const twist = big > 0 ? 0.62 * Math.cos(ph) : 0;
        const nx = (x / r) * q - (y / r) * twist;
        const ny = (y / r) * q + (x / r) * twist;
        metal(nx, ny, Math.max(0.12, big + thin), 0.014, GOLD, 0.95);
        const ao = big > 0 ? 0.5 + 0.5 * smooth(0.5 + 0.5 * Math.sin(ph + 0.9)) : 0.85;
        P.r = P.r * ao + 0.014;
        P.g = P.g * ao + 0.006;
        P.b = P.b * ao + 0.0008;
        P.a = clamp((1 - Math.abs(q)) * w * TR, 0, 1);
        return;
      }
      const m = step(0.1, 0.42, hgt[i]);
      if (m > 0.004) {
        const z = Math.sqrt(1 - Math.min(0.98, r * r));
        const k = 5;
        const gx = (far[i + 1] - far[i - 1]) * k;
        const gy = (far[i - n] - far[i + n]) * k;
        metal(x - gx * 1.2, y - gy * 1.2, z, 0.05, GOLD, 1.25);
        P.r += 0.05;
        P.g += 0.022;
        P.b += 0.003;
        P.a = m;
        return;
      }
      // мягкая тень от ободка и завитков на стекле
      const drop = Math.max(0, 1 - Math.abs(r - 0.744) / 0.066) * 0.85;
      P.r = P.g = P.b = 0;
      P.a = Math.max(drop * drop, 0.6 * far[clamp(i - 4 - 5 * n, 0, far.length - 1)]);
    });
  }

  // рельефный циферблат: синяя полночная эмаль по гильошу и накладное золото
  function dialRelief() {
    const n = DR * 2 + 8;
    const c = n / 2;
    const hgt = field(n, n, g => {
      g.translate(c, c);
      g.globalCompositeOperation = 'lighten';
      for (let i = 0; i < 12; i++) {
        g.save();
        g.rotate((i * PI) / 6);
        const main = i % 3 === 0;
        // гранёные метки часов, у двенадцати — пара
        for (const s of i ? [0] : [-11, 11]) {
          const w = i ? (main ? 11 : 7.5) : 8.5;
          const top = -DR * 0.868;
          const low = -DR * (main ? 0.68 : 0.712);
          for (let k = 0; k < 9; k++) {
            const e = k / 9;
            g.fillStyle = gray(0.2 + 0.8 * e);
            g.beginPath();
            g.moveTo(s - w * (1 - e), top + w * e);
            g.lineTo(s, top - w * 0.9 * (1 - e) + w * e);
            g.lineTo(s + w * (1 - e), top + w * e);
            g.lineTo(s + w * 0.72 * (1 - e), low - w * e);
            g.lineTo(s, low + w * 0.8 * (1 - e) - w * e);
            g.lineTo(s - w * 0.72 * (1 - e), low - w * e);
            g.fill();
          }
        }
        // завитки между метками
        g.rotate(PI / 12);
        g.translate(0, -DR * 0.772);
        horns(g, 29);
        bead(g, 5.6, 0.85);
        g.beginPath();
        g.moveTo(0, -19);
        g.lineTo(0.01, -19);
        bead(g, 7, 0.9);
        g.restore();
      }
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        const w = i % 5 ? 6.4 : 12;
        g.beginPath();
        g.moveTo(Math.sin(a) * DR * 0.924, -Math.cos(a) * DR * 0.924);
        g.lineTo(Math.sin(a) * DR * 0.924 + 0.01, -Math.cos(a) * DR * 0.924);
        bead(g, w, 0.95);
      }
    });
    for (let y = 0, i = 0; y < n; y++) {
      for (let x = 0; x < n; x++, i++) {
        const r = Math.hypot(x + 0.5 - c, y + 0.5 - c) / DR;
        hgt[i] = Math.max(hgt[i], torus(r, 0.977, 0.022), torus(r, 0.587, 0.026), 0.7 * torus(r, 0.632, 0.009), 0.7 * torus(r, 0.886, 0.008));
      }
    }
    return { n, c, hgt: soften(hgt, n, n, 1), low: soften(hgt, n, n, 5) };
  }
  function buildDial(rel, turn) {
    const { n, c, hgt, low } = rel;
    const co = Math.cos(turn);
    const si = Math.sin(turn);
    return paint(n, n, (px, py, i) => {
      const x = (px + 0.5 - c) / DR;
      const y = (c - py - 0.5) / DR;
      const r = Math.hypot(x, y);
      const cover = clamp((1 - r) * DR + 0.5, 0, 1) * clamp((r - 0.561) * DR + 0.5, 0, 1);
      P.a = cover;
      if (cover <= 0) return;
      const h = hgt[i];
      const gold = step(0.1, 0.24, h);
      let gr = 0;
      let gg = 0;
      let gb = 0;
      if (gold > 0) {
        const k = 4.4;
        const nx = (hgt[i - 1] - hgt[i + 1]) * k;
        const ny = (hgt[i + n] - hgt[i - n]) * k;
        metal(nx * co + si, ny + 0.05, co - nx * si, 0.03, GOLD, 1.12);
        const ao = clamp(1.1 - 1.15 * Math.max(0, low[i] - h * 0.7), 0.22, 1);
        gr = P.r * ao + 0.026;
        gg = P.g * ao + 0.012;
        gb = P.b * ao + 0.0016;
      }
      if (gold < 1) {
        // гильош: тонкая волна лучами; эмаль глубокая, вспыхивает только на гранях
        const a = Math.atan2(y, x);
        const ph = a * 108 + 3.1 * Math.sin(r * 38);
        const s = Math.cos(ph);
        const wob = Math.cos(r * 38);
        const ts = 0.42 * s;
        const rs = 0.3 * s * wob;
        const cx = x / r;
        const cy = y / r;
        metal(cx * rs - cy * ts + si, cy * rs + cx * ts + 0.03, co, 0.045, [0.01, 0.045, 0.28], 1.1);
        const groove = 0.55 + 0.45 * Math.sin(ph + 1.2);
        // шёлковый луч по кругу бежит при повороте часов
        const ray = Math.pow(Math.abs(Math.cos(a - 2.25 + si * 2.4)), 14) + 0.5 * Math.pow(Math.abs(Math.cos(a - 0.62 + si * 2.4)), 26);
        const R = P.r * (0.34 + 1.2 * ray) + 0.0007 + 0.005 * ray;
        const G = P.g * (0.34 + 1.2 * ray) + 0.0024 * groove + 0.026 * ray * groove;
        const B = P.b * (0.38 + 1.2 * ray) + 0.0135 * groove + 0.135 * ray * groove;
        // тени от накладного золота и от ободка
        const drop = 1 - 0.86 * step(0.08, 0.5, low[clamp(i - 5 - 6 * n, 0, low.length - 1)]);
        const wall = 1 - 0.8 * step(0.91, 1.05, Math.hypot(x - 0.045, y + 0.062));
        const sh = drop * wall;
        P.r = mix(R * sh, gr, gold);
        P.g = mix(G * sh, gg, gold);
        P.b = mix(B * sh, gb, gold);
      } else {
        P.r = gr;
        P.g = gg;
        P.b = gb;
      }
      P.a = cover;
    });
  }

  // стенка колодца: золотой конус между циферблатом и механизмом
  function buildWell() {
    const n = DR * 1.2;
    const c = n / 2;
    return paint(n, n, (px, py) => {
      const x = (px + 0.5 - c) / DR;
      const y = (c - py - 0.5) / DR;
      const r = Math.hypot(x, y);
      P.a = clamp((0.572 - r) * DR, 0, 1) * clamp((r - 0.522) * DR + 0.5, 0, 1);
      if (P.a <= 0) return;
      const q = (r - 0.522) / 0.05;
      const a = Math.atan2(y, x);
      const notch = 0.24 * Math.cos(a * 120);
      metal((-x / r) * 0.8 - (y / r) * notch, (-y / r) * 0.8 + (x / r) * notch, 0.62, 0.05, GOLD, 0.95);
      const shade = 0.24 + 0.76 * (0.3 + 0.7 * step(0.5, -0.9, (-x * 0.5 + y * 0.8) / r)) * (0.55 + 0.45 * q);
      P.r = (P.r + 0.012) * shade;
      P.g = (P.g + 0.005) * shade;
      P.b = P.b * shade;
    });
  }

  // выпуклое стекло над циферблатом: только отражения, прибавляются к картинке
  function buildCrystal() {
    const n = DR * 2 + 12;
    const c = n / 2;
    const win = frame(2.3, 1.14, 0.3, 0.24);
    const low = frame(-0.72, 1.32, 0.13, 0.1);
    return paint(n, n, (px, py) => {
      const x = (px + 0.5 - c) / DR;
      const y = (c - py - 0.5) / DR;
      const r = Math.hypot(x, y);
      if (r > 1) {
        P.a = 0;
        return;
      }
      const k = 0.8;
      const z = Math.sqrt(1 - k * k * r * r);
      const dx = 2 * z * x * k;
      const dy = 2 * z * y * k;
      const dz = 2 * z * z - 1;
      const f = 0.03 + 0.5 * Math.pow(1 - z, 3);
      // окно: у верхнего края ярче, к низу тает
      const fade = 0.45 + 0.55 * step(-0.5, 0.75, (-x * 0.68 + y * 0.73));
      const w = pane(dx, dy, dz, win, 0.012) * 0.2 * fade + pane(dx, dy, dz, low, 0.02) * 0.075;
      env(dx, dy, dz, 0.02);
      // фаска: тонкая светлая линия по краю
      const lit = Math.pow(Math.max(0, (-x * 0.6 + y * 0.78) / r), 3) + 0.4 * Math.pow(Math.max(0, (x * 0.7 - y * 0.7) / r), 5);
      const bevel = Math.exp(-Math.pow((r - 0.975) / 0.009, 2)) * (0.05 + 0.75 * lit);
      const rim = step(0.72, 1, r) * 0.05 * (0.3 + lit);
      P.r = Math.max(0, E.r * f - 0.012) + w * 1.05 + bevel + rim;
      P.g = Math.max(0, E.g * f - 0.012) + w * 0.92 + bevel * 0.84 + rim * 0.8;
      P.b = Math.max(0, E.b * f - 0.012) + w * 0.74 + bevel * 0.62 + rim * 0.7;
      P.a = clamp((1 - r) * DR, 0, 1);
    }, plain);
  }

  /* ── Механизм ── */

  // деталь, которая вращается под неподвижным светом: лицо, две кромки и тень
  function part(half, shape, tone) {
    const n = Math.ceil(half * 2 + 10);
    const draw = (fill, k) => {
      const c = sheet(n * k, n * k);
      const g = pen(c);
      g.scale(k, k);
      g.translate(n / 2, n / 2);
      g.fillStyle = fill;
      g.beginPath();
      shape(g);
      g.fill('evenodd');
      return c;
    };
    const face = draw(css(tone[0]), 1);
    const g = pen(face);
    g.setTransform(1, 0, 0, 1, n / 2, n / 2);
    g.globalCompositeOperation = 'source-atop';
    for (let r = 1; r < half; r += 1.3) {
      const v = hash(r * 10, half | 0);
      g.strokeStyle = v > 0.5 ? 'rgba(255,240,205,' + (v - 0.5) * 0.3 + ')' : 'rgba(30,12,0,' + (0.5 - v) * 0.42 + ')';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    }
    return { n, half, face, lite: draw(css(tone[1]), 1), dark: draw(css(tone[2]), 1), drop: draw('#000', 0.22) };
  }
  const BRASS = [[150, 96, 30], [255, 218, 140], [30, 13, 2]];
  const COPPER = [[140, 70, 38], [255, 196, 156], [30, 10, 4]];
  const IRON = [[92, 102, 124], [222, 234, 255], [10, 12, 20]];

  function wheel(r, teeth, spokes, tone, sharp) {
    const deep = Math.max(4.5, r * 0.1);
    return part(r, g => {
      for (let i = 0; i < teeth; i++) {
        const p = (i / teeth) * TAU;
        const w = TAU / teeth;
        const at = (k, q) => [Math.cos(p + w * k) * q, Math.sin(p + w * k) * q];
        const list = sharp ? [at(0, r - deep * 1.5), at(0.42, r), at(0.5, r), at(0.56, r - deep * 1.5)] : [at(0, r - deep), at(0.16, r - deep * 0.25), at(0.26, r), at(0.44, r), at(0.54, r - deep * 0.25), at(0.7, r - deep)];
        list.forEach(([x, y], j) => (i || j ? g.lineTo(x, y) : g.moveTo(x, y)));
      }
      g.closePath();
      const out = r - deep - Math.max(5, r * 0.13);
      const hub = Math.max(8, r * 0.24);
      for (let i = 0; i < spokes; i++) {
        const a = (i / spokes) * TAU;
        const b = ((i + 1) / spokes) * TAU;
        const w1 = (r * 0.055 + 1.6) / out;
        const w2 = (r * 0.055 + 1.6) / hub;
        g.moveTo(Math.cos(a + w1) * out, Math.sin(a + w1) * out);
        g.arc(0, 0, out, a + w1, b - w1);
        g.arc(0, 0, hub, b - w2, a + w2, true);
        g.closePath();
      }
    }, tone);
  }
  function balance(r) {
    return part(r + 4, g => {
      g.arc(0, 0, r, 0, TAU);
      g.closePath();
      g.moveTo(r - 8, 0);
      g.arc(0, 0, r - 8, 0, TAU, true);
      g.closePath();
      for (const a of [0, PI / 2, PI, PI * 1.5]) {
        const x = Math.cos(a);
        const y = Math.sin(a);
        g.moveTo(-y * 2.6, x * 2.6);
        g.lineTo(x * (r - 7) - y * 2.6, y * (r - 7) + x * 2.6);
        g.lineTo(x * (r - 7) + y * 2.6, y * (r - 7) - x * 2.6);
        g.lineTo(y * 2.6, -x * 2.6);
        g.closePath();
      }
      for (let i = 0; i < 16; i++) {
        const a = ((i + 0.5) / 16) * TAU;
        g.moveTo(Math.cos(a) * r + 3.4, Math.sin(a) * r);
        g.arc(Math.cos(a) * r, Math.sin(a) * r, 3.4, 0, TAU);
      }
    }, BRASS);
  }
  // шёлковый блеск кругового шлифа: стоит на месте, пока колесо вертится
  function buildSheen() {
    const n = 220;
    const c = sheet(n, n);
    const g = pen(c);
    const img = g.createImageData(n, n);
    for (let y = 0, o = 0; y < n; y++) {
      for (let x = 0; x < n; x++, o += 4) {
        const a = Math.atan2(y - n / 2, x - n / 2);
        const u = Math.pow(Math.abs(Math.cos(a - 0.78)), 9) + 0.55 * Math.pow(Math.abs(Math.cos(a - 2.1)), 22) + 0.25 * Math.pow(Math.abs(Math.cos(a - 0.1)), 40);
        const v = u * 1.15 - 0.42;
        img.data[o] = v > 0 ? 255 : 14;
        img.data[o + 1] = v > 0 ? 234 : 6;
        img.data[o + 2] = v > 0 ? 186 : 2;
        img.data[o + 3] = 255 * clamp(v > 0 ? v * 0.8 : -v * 1.35, 0, 0.85);
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // платина с кольцевым зерном, на ней всё стоит
  function buildPlate() {
    const n = AR * 2 + 12;
    const c = n / 2;
    return paint(n, n, (px, py) => {
      const x = px + 0.5 - c;
      const y = c - py - 0.5;
      const r = Math.hypot(x, y);
      if (r > AR + 4) {
        P.a = 0;
        return;
      }
      const row = Math.round(y / 13);
      const col = Math.round(x / 15 - (row & 1) / 2) + (row & 1) / 2;
      const a = Math.atan2(y - row * 13, x - col * 15);
      const d = Math.hypot(y - row * 13, x - col * 15) / 9;
      const v = 0.35 + 0.65 * Math.pow(Math.abs(Math.cos(a - 2.2)), 3) * (0.7 + 0.3 * Math.sin(d * 14));
      const deep = 0.4 + 0.6 * step(1.06, 0.72, Math.hypot(x - 14, y + 20) / AR);
      P.r = 0.034 * v * deep;
      P.g = 0.036 * v * deep;
      P.b = 0.056 * v * deep;
    });
  }
  const AXES = {
    barrel: [-104, -72, 82],
    centre: [0, 0, 60],
    third: [80, -58, 45],
    fourth: [118, 8, 33],
    escape: [92, 62, 27],
    small: [-108, 26, 31],
    balance: [-22, 96, 56]
  };
  // мосты: золотые пластины с фаской, волной и рубинами
  function buildBridges() {
    const n = AR * 2 + 12;
    const c = n / 2;
    const arms = [
      [[-170, -112], [-104, -72], [0, 0]],
      [[0, 0], [80, -58], [150, -96]],
      [[-22, 96], [-70, 132], [-120, 140]],
      [[92, 62], [140, 74], [176, 84]],
      [[118, 8], [176, 14]]
    ];
    const hgt = field(n, n, g => {
      g.translate(c, c);
      g.lineCap = g.lineJoin = 'round';
      g.globalCompositeOperation = 'lighten';
      [[27, 0.3], [25.4, 0.55], [23.8, 0.8], [22, 1]].forEach(([w, v]) => {
        g.lineWidth = w;
        g.strokeStyle = gray(v);
        arms.forEach(l => {
          g.beginPath();
          l.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
          g.stroke();
        });
      });
    });
    const soft = soften(hgt, n, n, 1);
    const wide = soften(hgt, n, n, 5);
    const gems = [['centre', 9], ['barrel', 9], ['third', 7.5], ['escape', 6.5], ['fourth', 6.5], ['balance', 8]].map(([k, r]) => [AXES[k][0], -AXES[k][1], r]);
    const screws = [[-140, 94], [120, 78], [-98, -137], [150, -78], [-52, 36]].map(p => [p[0], p[1], 6]);
    return paint(n, n, (px, py, i) => {
      const x = px + 0.5 - c;
      const y = c - py - 0.5;
      const r = Math.hypot(x, y);
      P.a = 0;
      if (r > AR + 4) return;
      const m = step(0.12, 0.4, soft[i]);
      if (m <= 0.01) {
        P.r = P.g = P.b = 0;
        P.a = 0.75 * wide[clamp(i - 5 - 7 * n, 0, wide.length - 1)]; // тень моста
        return;
      }
      for (const q of gems) {
        const dx = (x - q[0]) / q[2];
        const dy = (y - q[1]) / q[2];
        const d = Math.hypot(dx, dy);
        if (d > 1.75) continue;
        if (d > 1.05) {
          const e = (d - 1.4) / 0.35;
          metal((dx / d) * e, (dy / d) * e, Math.sqrt(Math.max(0.02, 1 - e * e)), 0.02, GOLD, 1.15);
        } else {
          const z = Math.sqrt(Math.max(0, 1 - d * d * 0.8));
          env(2 * z * dx * 0.8, 2 * z * dy * 0.8, 2 * z * z - 1, 0.01);
          const glow = Math.exp(4 * (dx * 0.4 - dy * 0.55 + z * 0.7 - 1));
          P.r = 0.05 + 0.75 * glow + E.r * 0.16;
          P.g = 0.002 + 0.02 * glow + E.g * 0.09;
          P.b = 0.012 + 0.11 * glow + E.b * 0.09;
        }
        P.a = 1;
        return;
      }
      for (const q of screws) {
        const dx = (x - q[0]) / q[2];
        const dy = (y - q[1]) / q[2];
        const d = Math.hypot(dx, dy);
        if (d > 1) continue;
        const slot = Math.abs(dx * 0.8 + dy * 0.6) < 0.17;
        const e = d > 0.78 ? 0.7 : 0;
        metal((dx / (d + 0.01)) * e, (dy / (d + 0.01)) * e + 0.22, 1, 0.04, [0.16, 0.32, 1], slot ? 0.12 : 1.5);
        P.a = 1;
        return;
      }
      const k = 4;
      const wave = Math.sin((x * 0.5 + y * 0.86) * 0.42);
      metal((soft[i - 1] - soft[i + 1]) * k, (soft[i + n] - soft[i - n]) * k + 0.24 * wave + 0.12, 1, 0.07, GOLD, 1.2);
      P.r += 0.012;
      P.g += 0.005;
      P.b += 0.0006;
      P.a = m;
    });
  }

  /* ── Колпачок и витой шнур ── */

  function buildCap() {
    const w = 232;
    const h = 214;
    const c = w / 2;
    const base = 206; // низ юбки
    return paint(w, h, (px, py) => {
      const x = px + 0.5 - c;
      const y = base - py;
      P.a = 0;
      // кольцо, за которое держит шнур
      const ringY = 156;
      const d = Math.hypot(x, y - ringY);
      const t = (d - 25) / 5.5;
      if (t * t < 1) {
        metal((x / d) * t, ((y - ringY) / d) * t, Math.sqrt(1 - t * t), 0.012, GOLD, 1.1);
        P.r += 0.03;
        P.g += 0.016;
        P.a = clamp((1 - Math.abs(t)) * 5.5, 0, 1);
        if (y > 128) return;
      }
      if (y < 0 || y > 134) return;
      // тело вращения: юбка с каннелюрами, поясок, купол
      let half;
      let slope = 0;
      if (y < 62) {
        half = 82 - 7 * smooth(y / 62);
        const scallop = 7 * Math.abs(Math.sin(Math.asin(clamp(x / half, -1, 1)) * 9));
        if (y < 8 - scallop + 6 * (1 - Math.sqrt(1 - Math.min(1, (x * x) / (half * half))))) return;
      } else if (y < 74) {
        half = 79 + 3 * Math.sqrt(Math.max(0, 1 - Math.pow((y - 68) / 6, 2)));
        slope = (y - 68) / 7;
      } else if (y < 116) {
        const q = (y - 74) / 42;
        half = 74 * Math.sqrt(1 - q * q * 0.93);
        slope = 0.25 + q * 1.4;
      } else {
        half = 14;
        slope = 0.1;
      }
      if (Math.abs(x) > half) return;
      const nx = x / half;
      const nz = Math.sqrt(Math.max(0.01, 1 - nx * nx));
      const turn = Math.asin(clamp(nx, -1, 1));
      const flute = y < 62 ? 0.42 * Math.sin(turn * 18) : y < 74 ? 0.5 * Math.sin(turn * 46) : 0.1 * Math.sin(turn * 9);
      metal(nx + flute * nz, slope, nz - flute * nx, 0.025, GOLD, 1.08);
      const ao = (y < 62 ? 0.75 + 0.25 * Math.cos(turn * 18 + 0.9) : 1) * (0.55 + 0.45 * step(0, 20, y));
      P.r = P.r * ao + 0.03;
      P.g = P.g * ao + 0.016;
      P.b = P.b * ao + 0.004;
      P.a = clamp(half - Math.abs(x) + 0.4, 0, 1);
    });
  }
  function buildCord() {
    return paint(18, 480, (px, py) => {
      const q = (px + 0.5 - 9) / 6.6;
      P.a = 0;
      if (q * q > 1.1) return;
      const ph = py * 0.42 + q * 2.1;
      const s = Math.sin(ph);
      const red = Math.sin(ph / 2) > 0.2;
      metal(q * 0.9, 0.62 * Math.cos(ph), Math.sqrt(Math.max(0.05, 1 - q * q * 0.8)), 0.16, red ? [0.75, 0.05, 0.12] : GOLD, 1.5);
      const ao = 0.62 + 0.38 * Math.abs(s);
      P.r = P.r * ao + (red ? 0.05 : 0.04);
      P.g = P.g * ao + (red ? 0.002 : 0.02);
      P.b = P.b * ao + 0.005;
      P.a = clamp((1.05 - Math.abs(q)) * 6, 0, 1);
    });
  }

  function buildToy() {
    const T = {};
    T.ball = buildBall();
    T.trim = buildTrim();
    const rel = dialRelief();
    T.dialA = buildDial(rel, -0.1);
    T.dialB = buildDial(rel, 0.1);
    T.crystal = buildCrystal();
    T.well = buildWell();
    T.sheen = buildSheen();
    T.plate = buildPlate();
    T.bridges = buildBridges();
    T.cap = buildCap();
    T.cord = buildCord();
    T.barrel = wheel(82, 44, 0, BRASS);
    T.centre = wheel(60, 34, 5, COPPER);
    T.third = wheel(45, 26, 4, BRASS);
    T.fourth = wheel(33, 20, 4, IRON);
    T.escape = wheel(27, 15, 3, IRON, true);
    T.small = wheel(31, 18, 3, COPPER);
    T.balance = balance(56);
    T.mech = sheet(AR * 2 + 12, AR * 2 + 12);
    T.temp = sheet(190, 190);
    T.stud = paint(44, 44, (px, py) => {
      const x = (px + 0.5 - 22) / 18;
      const y = (22 - py - 0.5) / 18;
      const d = Math.hypot(x, y);
      P.a = 0;
      if (d > 1) return;
      const e = d < 0.42 ? d / 0.42 : (d - 0.71) / 0.29;
      metal((x / (d + 0.001)) * e, (y / (d + 0.001)) * e, Math.sqrt(Math.max(0.03, 1 - e * e)), 0.015, d < 0.42 ? [1, 0.12, 0.2] : GOLD, 1.1);
      P.r += 0.03;
      P.g += 0.01;
      P.a = clamp((1 - d) * 18, 0, 1);
    });
    S.toy = T;
  }

  /* ───────────── Стеклянные часы: движение и кадр ───────────── */

  const STRIKE = 4; // первый удар
  const BEAT = 0.45; // шаг между ударами
  const STRIKES = 12;

  // цвет металлической грани в текущем свете
  function tone(nx, ny, nz, soft, f, power, lift) {
    metal(nx, ny, nz, soft, f, power);
    const k = lift || 0.03;
    return 'rgb(' + film(P.r + k) + ',' + film(P.g + k * 0.55) + ',' + film(P.b + k * 0.14) + ')';
  }


  // углы стрелок: без пяти двенадцать → двенадцать ровно в 4,00
  function handAngles(t) {
    const deg = PI / 180;
    let m = -30;
    for (let i = 0; i < 5; i++) {
      const x = t - (0.8 * i + 0.62);
      // замах, щелчок и дрожь: последний щелчок попадает в 4,00
      if (x > 0) m += 6 * (x < 0.18 ? smooth(x / 0.18) * 1.0 : 1 + 0.16 * Math.exp(-9 * (x - 0.18)) * Math.sin(34 * (x - 0.18)));
      else if (x > -0.12) m -= 0.35 * smooth(1 + x / 0.12);
    }
    const h = -2.5 + 2.5 * ease(t, 0, STRIKE);
    let s;
    if (t < STRIKE) {
      const k = t / STRIKE;
      s = -360 + 360 * (k + 0.1 * Math.sin(TAU * k) * 0.6);
    } else {
      const x = t - STRIKE;
      s = 2.2 * Math.exp(-5 * x) * Math.sin(26 * x) + 6 * Math.max(0, x - 0.6);
    }
    if (t > STRIKE) m += 0.1 * Math.max(0, t - STRIKE);
    return [h * deg, m * deg, s * deg];
  }

  // сколько ударов прозвучало и сколько прошло от последнего
  function strikes(t) {
    const n = clamp(Math.floor((t - STRIKE) / BEAT) + 1, 0, STRIKES);
    return [n, n ? t - STRIKE - (n - 1) * BEAT : -1];
  }
  // отклик на удары: быстрый подъём и мягкое затухание, без вспышек
  function pulse(t, fall) {
    let v = 0;
    for (let i = 0; i < STRIKES; i++) {
      const x = t - STRIKE - i * BEAT;
      if (x <= 0) break;
      v += (1 - Math.exp(-x * 16)) * Math.exp(-x * fall) * (i ? 0.62 : 1);
    }
    return v;
  }
  // маятник на шнуре: лёгкое покачивание и толчок от каждого удара
  function swing(t) {
    let a = 0.0125 * Math.sin(t * 1.35 + 0.6) + 0.006 * Math.sin(t * 2.17 + 2);
    for (let i = 0; i < STRIKES; i++) {
      const x = t - STRIKE - i * BEAT;
      if (x <= 0) break;
      a += (i % 2 ? -1 : 1) * (i ? 0.006 : 0.017) * Math.exp(-0.7 * x) * Math.sin(3.5 * x);
    }
    return a;
  }
  function yaw(t) {
    let a = 0.055 * Math.sin(t * 0.83 - 1.1) + 0.02 * Math.sin(t * 1.9);
    const x = t - STRIKE;
    if (x > 0) a += 0.05 * Math.exp(-0.5 * x) * Math.sin(2.3 * x);
    return a;
  }

  // колесо: вращается только металл, свет и тень стоят
  function spin(g, w, x, y, a, gloss) {
    const c = S.toy.temp;
    const k = pen(c);
    const m = 95;
    k.setTransform(1, 0, 0, 1, 0, 0);
    k.globalCompositeOperation = 'source-over';
    k.globalAlpha = 1;
    k.clearRect(0, 0, 190, 190);
    const put = (img, dx, dy) => {
      k.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), m + dx, m + dy);
      k.drawImage(img, -w.n / 2, -w.n / 2, w.n, w.n);
    };
    put(w.dark, 1.5, 1.8);
    put(w.lite, -1.1, -1.4);
    put(w.face, 0, 0);
    k.setTransform(1, 0, 0, 1, m, m);
    k.globalCompositeOperation = 'source-atop';
    k.globalAlpha = gloss;
    k.drawImage(S.toy.sheen, -w.half, -w.half, w.half * 2, w.half * 2);
    g.save();
    g.translate(x + 4, y + 6);
    g.rotate(a);
    g.globalAlpha = 0.62;
    g.drawImage(w.drop, -w.n / 2, -w.n / 2, w.n, w.n);
    g.restore();
    g.drawImage(c, x - m, y - m);
  }

  function drawMech(t) {
    const T = S.toy;
    const g = pen(T.mech);
    const c = T.mech.width / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.clearRect(0, 0, T.mech.width, T.mech.height);
    g.drawImage(T.plate, 0, 0);
    g.translate(c, c);
    const A = AXES;
    const [hit, since] = strikes(t);

    // ход: баланс качается, анкер отпускает по зубу, колёса идут мягкими шагами
    const beat = t * 2.5;
    const n = Math.floor(beat);
    const go = n + smooth(clamp((beat - n) * 2.6, 0, 1));
    const run = mix(beat, go, 0.55);
    // бой раскручивает пружинный барабан
    const wound = hit ? (hit - 1 + smooth(clamp(since / 0.3, 0, 1))) * 0.24 : 0;
    const bal = 2.3 * Math.sin(beat * PI);

    // гонг: стальная струна по кругу
    const ring = since >= 0 ? Math.exp(-since * 5) * Math.sin(since * 90) * 0.9 : 0;
    for (const [w, col, d] of [[4.2, 'rgba(0,0,0,.55)', 2.4], [3.4, '#5a6378', 0], [1.3, '#dfe8ff', -0.8]]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.arc(d, d, AR - 21 + ring, 0.35, 5.6);
      g.stroke();
    }

    spin(g, T.barrel, A.barrel[0], A.barrel[1], run * 0.045 + wound, 0.95);
    spin(g, T.fourth, A.fourth[0], A.fourth[1], -run * 0.21, 0.9);
    spin(g, T.escape, A.escape[0], A.escape[1], go * (TAU / 30), 0.8);
    spin(g, T.small, A.small[0], A.small[1], -run * 0.12 - wound * 2.6, 0.95);
    spin(g, T.centre, A.centre[0], A.centre[1], -run * 0.068, 1);
    spin(g, T.third, A.third[0], A.third[1], run * 0.12, 0.95);
    g.drawImage(T.bridges, -c, -c);

    // баланс с дышащей спиралью поверх мостов
    const bx = A.balance[0];
    const by = A.balance[1];
    spin(g, T.balance, bx, by, bal, 1);
    g.lineCap = 'round';
    for (const [d, col, w] of [[1.6, 'rgba(0,0,0,.45)', 1.6], [0, '#46649e', 1.5], [-0.4, 'rgba(190,214,255,.75)', 0.6]]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i <= 150; i++) {
        const k = i / 150;
        const a = k * 6.2 * TAU + bal * (1 - k) * 0.9;
        const r = 7 + 26 * k * (1 + 0.045 * Math.sin(bal) * Math.sin(k * PI));
        const x = bx + d + Math.cos(a) * r;
        const y = by + d + Math.sin(a) * r;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    g.drawImage(T.stud, bx - 13, by - 13, 26, 26);

    // молоточек бьёт по гонгу ровно на ударе
    let lift = 0;
    for (let i = 0; i < STRIKES; i++) {
      const x = t - STRIKE - i * BEAT;
      if (x > -0.24 && x <= 0) lift = Math.max(lift, x < -0.05 ? smooth((x + 0.24) / 0.19) : 1 - Math.pow((x + 0.05) / 0.05, 2));
      if (x > 0 && x < 0.4) lift = Math.max(lift, 0.16 * Math.exp(-9 * x) * Math.abs(Math.sin(22 * x)));
    }
    g.save();
    g.translate(47, 92);
    g.rotate(0.62 - lift * 0.5);
    for (const [d, col] of [[3, 'rgba(0,0,0,.5)'], [1.1, '#12151d'], [-0.8, '#eaf1ff'], [0, '#76809a']]) {
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(d - 5, d - 4);
      g.lineTo(d + 34, d + 3);
      g.lineTo(d + 37, d - 9);
      g.lineTo(d + 52, d - 5);
      g.lineTo(d + 46, d + 19);
      g.lineTo(d + 32, d + 15);
      g.lineTo(d + 33, d + 9);
      g.lineTo(d - 5, d + 5);
      g.arc(d, d, 6.4, PI * 0.7, PI * 1.25);
      g.fill();
    }
    g.restore();
    g.drawImage(T.stud, 47 - 9, 92 - 9, 18, 18);

    // глубина: тень от края циферблата
    const v = g.createRadialGradient(9, 13, AR * 0.74, 0, 0, AR + 5);
    v.addColorStop(0, 'rgba(2,4,14,0)');
    v.addColorStop(0.6, 'rgba(2,4,14,.4)');
    v.addColorStop(1, 'rgba(1,2,8,.95)');
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = v;
    g.fillRect(-c, -c, c * 2, c * 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
  }

  /* ── Стрелки ── */

  // половина гранёного стержня (m = ±1) и половина острия
  function halfShaft(g, m, h) {
    const e = -h.len * 0.55;
    g.moveTo(0, h.len * 0.2);
    g.lineTo(m * h.w * 0.66, h.len * 0.15);
    g.lineTo(m * h.w * 0.5, 0);
    g.lineTo(m * h.w * 0.27, e);
    g.lineTo(0, e);
    g.closePath();
  }
  function halfSpear(g, m, h) {
    g.moveTo(0, -h.len * 0.6);
    g.quadraticCurveTo(m * h.w * 0.95, -h.len * 0.66, m * h.w * 0.66, -h.len * 0.75);
    g.quadraticCurveTo(m * h.w * 0.22, -h.len * 0.88, 0, -h.len);
    g.closePath();
  }
  const HANDS = [
    { len: 186, w: 23, s: 40, line: 7.4, z: 1 },
    { len: 262, w: 17, s: 31, line: 5.8, z: 1.7 }
  ];
  // завитки қошқар мүйіз на стрелке
  function curls(g, h) {
    g.save();
    g.translate(0, -h.len * 0.555);
    horns(g, h.s);
    g.restore();
  }
  function buildHandShadows() {
    S.toy.shade = HANDS.map(h => {
      const w = 110;
      const n = Math.ceil(h.len * 1.2 + 50);
      const f = field(w, n, g => {
        g.translate(w / 2, h.len + 24);
        g.fillStyle = g.strokeStyle = '#fff';
        g.lineWidth = h.line;
        g.lineCap = 'round';
        for (const m of [-1, 1]) {
          g.beginPath();
          halfShaft(g, m, h);
          halfSpear(g, m, h);
          g.fill();
        }
        curls(g, h);
        g.stroke();
      });
      const s = soften(f, w, n, Math.round(1.8 + h.z * 1.4));
      return paint(w, n, (_x, _y, i) => {
        P.r = P.g = P.b = 0;
        P.a = 0.88 * s[i];
      });
    });
  }
  function drawHands(g, t, dx) {
    const T = S.toy;
    const a = handAngles(t);
    // тени: чем выше стрелка, тем дальше и мягче
    HANDS.forEach((h, i) => {
      g.save();
      g.translate(4 + 5 * h.z, 5 + 8 * h.z);
      g.rotate(a[i]);
      g.drawImage(T.shade[i], -55, -h.len - 24);
      g.restore();
    });
    g.save();
    g.translate(15, 23);
    g.rotate(a[2]);
    g.strokeStyle = 'rgba(0,0,0,.34)';
    g.lineWidth = 3.6;
    g.beginPath();
    g.moveTo(0, 74);
    g.lineTo(0, -272);
    g.stroke();
    g.restore();

    HANDS.forEach((h, i) => {
      const c = Math.cos(a[i]);
      const s = Math.sin(a[i]);
      g.save();
      g.translate(dx * h.z, 0);
      g.rotate(a[i]);
      g.lineCap = g.lineJoin = 'round';
      // сдвиг в экранных координатах: кромки освещены сверху слева при любом угле
      const shift = (x, y) => [c * x + s * y, -s * x + c * y];
      const [bx, by] = shift(1.7, 2.6);
      const [lx, ly] = shift(-0.9, -1.3);
      // толщина металла
      g.save();
      g.translate(bx, by);
      g.fillStyle = g.strokeStyle = '#2c1303';
      g.lineWidth = h.line + 0.6;
      for (const m of [-1, 1]) {
        g.beginPath();
        halfShaft(g, m, h);
        halfSpear(g, m, h);
        g.fill();
      }
      curls(g, h);
      g.stroke();
      g.restore();
      // завитки: тело, скат в тени, блик по верху
      for (const [ox, oy, w, col] of [[0, 0, h.line, '#8a4d10'], [lx * 0.5, ly * 0.5, h.line * 0.72, '#d79335'], [lx, ly, h.line * 0.3, '#fff0c4']]) {
        g.save();
        g.translate(ox, oy);
        curls(g, h);
        g.restore();
        g.strokeStyle = col;
        g.lineWidth = w;
        g.stroke();
      }
      for (const m of [-1, 1]) {
        // нормаль грани в координатах экрана (y вверх)
        const nx = m * c * 0.6;
        const ny = -m * s * 0.6;
        const grd = g.createLinearGradient(0, h.len * 0.2, 0, -h.len);
        for (let k = 0; k <= 6; k++) {
          const q = k / 6;
          const bend = (q - 0.5) * 0.7 + 0.12 * Math.sin(q * 9);
          grd.addColorStop(q, tone(nx + s * bend, ny + c * bend, 0.8, 0.06, GOLD, 1.7, 0.05));
        }
        g.fillStyle = grd;
        g.beginPath();
        halfShaft(g, m, h);
        halfSpear(g, m, h);
        g.fill();
        // светлая фаска по кромке, обращённой к свету
        const lit = clamp(0.2 + 1.1 * (-0.6 * nx + 0.78 * ny), 0, 1);
        g.strokeStyle = 'rgba(255,236,184,' + (0.12 + 0.75 * lit).toFixed(3) + ')';
        g.lineWidth = 1;
        g.stroke();
      }
      g.restore();
    });

    // секундная: тонкая игла с рубином
    g.save();
    g.translate(dx * 2.3, 0);
    g.rotate(a[2]);
    const lit = tone(Math.cos(a[2]) * -0.5, Math.sin(a[2]) * 0.5, 0.8, 0.1, ROSE, 1.7, 0.16);
    for (const [ox, w, col] of [[0.9, 4, '#2a0d04'], [0, 2.4, lit]]) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(ox, 52);
      g.lineTo(ox, -276);
      g.stroke();
      g.lineWidth = w + 1.6;
      g.beginPath();
      g.arc(ox, 66, 12, -PI * 0.36, PI * 1.36);
      g.stroke();
    }
    g.fillStyle = '#c0142f';
    g.beginPath();
    g.arc(0, -206, 6.4, 0, TAU);
    g.fill();
    g.strokeStyle = lit;
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = 'rgba(255,214,206,.9)';
    g.beginPath();
    const [px, py] = [Math.cos(a[2]) * -2 + Math.sin(a[2]) * -2.2, Math.sin(a[2]) * 2 + Math.cos(a[2]) * -2.2];
    g.arc(px, -206 + py, 1.5, 0, TAU);
    g.fill();
    g.restore();
    g.drawImage(T.stud, dx * 2.4 - 24, -24, 48, 48);
  }

  /* ── Огоньки рядом с часами: ветка и их отражения в стекле ── */

  // направление на огонёк: поворот по кругу, угол от зрителя, размер, цвет
  const NEARBY = [
    [0.55, 1.9, 0.15, 0], [0.95, 2.05, 0.12, 1], [1.35, 1.86, 0.16, 2], [1.72, 2.15, 0.12, 0], [2.75, 2.0, 0.13, 1],
    [3.55, 1.9, 0.12, 0], [4.1, 2.1, 0.11, 2], [5.1, 1.95, 0.12, 0], [5.9, 2.08, 0.13, 1]
  ];
  const WARM = [[255, 184, 84], [255, 92, 70], [255, 222, 156]];
  const glim = (t, i) => 0.62 + 0.38 * Math.sin(t * (0.9 + 0.23 * (i % 4)) + i * 2.4);

  function drawToy(g, t, x, y, R, tilt, turn) {
    const T = S.toy;
    const k = R / TR;
    drawMech(t);
    g.save();
    // качается вокруг ветки, за которую держит шнур
    g.translate(x, y - HOOK * R);
    g.rotate(tilt);
    g.scale(k, k);
    g.translate(0, HOOK * TR);
    g.imageSmoothingQuality = 'medium';
    const cord = HOOK * TR - TR - 150;
    g.drawImage(T.cord, 0, 0, 18, cord, -9, -HOOK * TR, 18, cord);
    g.drawImage(T.ball, -TR - 4, -TR - 4);
    const hold = pulse(t, 3.4);
    const face = turn * 0.66 * TR; // лицевая сторона уходит вбок при повороте

    // отражения огоньков ветки скользят по стеклу
    g.globalCompositeOperation = 'lighter';
    NEARBY.forEach((q, i) => mirrorSpot(g, q[0] - tilt * 1.5 - turn * 0.8 * Math.sin(q[0]), q[1] + turn * 1.6 * Math.cos(q[0]), q[2], S.spot[q[3]], 0.95 * glim(t, i)));
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';

    // лицевая часть: глубже — механизм, выше — циферблат, стрелки, ободок
    g.save();
    g.translate(face, 0);
    g.beginPath();
    g.arc(0, 0, DR * 0.99, 0, TAU);
    g.fillStyle = '#02040c';
    g.fill();
    g.drawImage(T.mech, -turn * 70 - T.mech.width / 2, -T.mech.height / 2);
    g.drawImage(T.well, -turn * 22 - T.well.width / 2, -T.well.height / 2);
    g.drawImage(T.dialA, -DR - 4, -DR - 4);
    g.globalAlpha = clamp(0.5 + turn * 6 + tilt * 6, 0, 1);
    g.drawImage(T.dialB, -DR - 4, -DR - 4);
    g.globalAlpha = 1;
    if (hold > 0.004) {
      // золото разгорается от удара изнутри
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, hold * 0.42);
      g.drawImage(S.halo, -DR * 1.02, -DR * 1.02, DR * 2.04, DR * 2.04);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    drawHands(g, t, turn * 13);
    g.restore();
    g.save();
    g.translate(face * 0.98, 0);
    g.drawImage(T.trim, -TR - 4, -TR - 4);
    g.restore();
    g.globalCompositeOperation = 'lighter';
    g.drawImage(T.crystal, face * 1.12 - DR - 6, -DR - 6);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(T.cap, -116, -TR + 22 - 206);
    g.restore();
  }

  /* ───────────── Ночная Астана: кэши планов ─────────────
     Каждый план — отдельный холст со своей глубиной c: чем дальше,
     тем меньше он сдвигается, когда камера отъезжает. */

  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const add = (c, d, k) => [Math.min(255, c[0] + d[0] * k), Math.min(255, c[1] + d[1] * k), Math.min(255, c[2] + d[2] * k)];
  function ramp(g, x0, y0, x1, y1, stops) {
    const l = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([k, c]) => l.addColorStop(k, c));
    return l;
  }
  function ball(g, x, y, r, stops) {
    const l = g.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([k, c]) => l.addColorStop(k, c));
    g.fillStyle = l;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // план города: рисунок в мировых координатах на холсте с запасом чёткости q
  function plane(c, x, y, w, h, q, draw) {
    const img = sheet(w * q, h * q);
    const g = pen(img);
    g.scale(q, q);
    g.translate(-x, -y);
    draw(g);
    return { img, c, x, y, w, h, q };
  }
  // уменьшенная размытая копия: свечение и расфокус
  function haze(src, k, r) {
    const w = Math.ceil(src.width / k);
    const h = Math.ceil(src.height / k);
    const c = sheet(w, h);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h);
    const img = g.getImageData(0, 0, w, h);
    const d = img.data;
    const n = w * h;
    const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = d[o + 3] / 255;
      ch[0][i] = d[o] * a;
      ch[1][i] = d[o + 1] * a;
      ch[2][i] = d[o + 2] * a;
      ch[3][i] = a;
    }
    const s = ch.map(f => soften(f, w, h, r));
    for (let i = 0, o = 0; i < n; i++, o += 4) {
      const a = s[3][i];
      if (a < 0.002) {
        d[o + 3] = 0;
        continue;
      }
      d[o] = s[0][i] / a;
      d[o + 1] = s[1][i] / a;
      d[o + 2] = s[2][i] / a;
      d[o + 3] = a * 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // прибавить к плану его собственное свечение
  function bloomInto(img, k, r, a) {
    const b = haze(img, k, r);
    const g = pen(img);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = a;
    g.drawImage(b, 0, 0, img.width, img.height);
    g.restore();
    return b;
  }

  // светящаяся линия: ореол и нить
  function neon(g, pts, col, w, a) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    for (const [k, o] of [[6, 0.07], [3, 0.16], [1, 0.9]]) {
      g.strokeStyle = css(col, o * a);
      g.lineWidth = w * k;
      g.stroke();
    }
    g.restore();
  }

  const PANES = [[255, 196, 116], [255, 172, 84], [255, 216, 158], [255, 186, 100], [205, 220, 255]];
  // окна: этажи живут по-разному, где-то горит весь ряд
  function windows(g, d, x, y, w, h, cw, ch, on, dim) {
    const cols = Math.floor(w / cw);
    const rows = Math.floor(h / ch);
    const px = (w - cols * cw) / 2;
    for (let r = 0; r < rows; r++) {
      const mood = d();
      const p = mood > 0.93 ? 0.95 : on * (0.45 + 1.1 * mood);
      for (let c = 0; c < cols; c++) {
        const v = d();
        const tint = d();
        const lum = d(0.35, 1);
        if (v > p) continue;
        g.fillStyle = css(PANES[tint > 0.93 ? 4 : (tint * 4.3) | 0], lum * dim);
        g.fillRect(x + px + c * cw + cw * 0.2, y + r * ch + ch * 0.22, cw * 0.58, ch * 0.52);
      }
    }
  }

  // дом: лицевая и боковая грани, тёплый отсвет улицы у земли
  const GROUND = 664;
  function block(g, d, lit, x, w, top, o) {
    const side = w * (o.side == null ? 0.27 : o.side);
    const fx = o.left ? x + side : x;
    const fw = w - side;
    const wall = o.wall || [22, 27, 54];
    const glow = lit ? 1 : 0.4;
    const h = GROUND - top;
    const paintFace = (px, pw, k) => {
      g.fillStyle = ramp(g, 0, top, 0, GROUND, [
        [0, css(mul(wall, 0.42 * k))],
        [0.55, css(mul(wall, 0.72 * k))],
        [1, css(add(mul(wall, k), [84, 48, 20], glow * k))]
      ]);
      g.fillRect(px, top, pw, h);
    };
    paintFace(fx, fw, 1);
    if (side > 1) paintFace(o.left ? x : x + fw, side, 0.45);
    const cw = o.cw || 3.4;
    const ch = o.ch || 4.4;
    // простенки и косые отблески неба на стекле
    g.fillStyle = 'rgba(6,8,22,.3)';
    for (let i = cw * 2; i < fw - 2; i += cw * 2) g.fillRect(fx + i, top + 3, 0.8, h);
    for (let i = 0; i < 3; i++) {
      g.fillStyle = 'rgba(132,152,220,' + d(0.02, 0.09) + ')';
      g.fillRect(fx + d(0, 0.8) * fw, top, d(0.06, 0.2) * fw, h * d(0.4, 0.85));
    }
    const on = (o.on == null ? 0.42 : o.on) * (lit ? 1 : 0.42);
    windows(g, d, fx + 1.4, top + 4, fw - 2.8, h - 14, cw, ch, on, lit ? 0.95 : 0.6);
    if (side > 5) windows(g, d, (o.left ? x : x + fw) + 1, top + 5, side - 2, h - 14, cw * 0.72, ch, on * 0.7, lit ? 0.5 : 0.3);
    // лестничная клетка и свет в холле
    const st = fx + fw * d(0.3, 0.7);
    g.fillStyle = css([255, 236, 204], lit ? 0.42 : 0.16);
    for (let y = top + 6; y < GROUND - 14; y += ch) g.fillRect(st, y, 1.1, ch * 0.62);
    g.fillStyle = 'rgba(190,206,250,.34)';
    g.fillRect(fx - 0.4, top - 0.7, fw + 0.8, 1.2);
    if (lit && o.led) {
      neon(g, [[fx + 0.6, top + 1], [fx + 0.6, GROUND - 22]], o.led, 0.7, 0.42);
      neon(g, [[fx + fw - 0.6, top + 1], [fx + fw - 0.6, GROUND - 22]], o.led, 0.7, 0.42);
      neon(g, [[fx, top + 0.6], [fx + fw, top + 0.6]], o.led, 0.9, 0.6);
    }
    if (o.mast) {
      g.fillStyle = css(mul(wall, 1.1));
      g.fillRect(fx + fw * 0.5 - 0.6, top - o.mast, 1.2, o.mast);
      S.beacons.push([fx + fw * 0.5, top - o.mast]);
    }
  }
  // отблески на стеклянной башне: внутри текущего контура
  function sheen(g, d, x, y, w, h, n, a) {
    for (let i = 0; i < n; i++) {
      const v = d(0.3, 1);
      g.fillStyle = 'rgba(160,196,255,' + a * v + ')';
      const px = x + d(0, 0.92) * w;
      const pw = d(0.02, 0.09) * w;
      g.fillRect(px, y + d(0, 0.2) * h, pw, h * d(0.3, 0.8));
    }
    g.fillStyle = 'rgba(4,6,18,.28)';
    for (let i = y; i < y + h; i += 3.9) g.fillRect(x, i, w, 0.8);
  }

  /* ── Узнаваемые силуэты ── */

  // «Нұр Әлем» — стеклянный шар
  function nurAlem(g, lit, cx, cy, r) {
    const n = Math.ceil(r * 2 * 1.5) + 4;
    const img = paint(n, n, (px, py) => {
      const x = (px + 0.5 - n / 2) / (r * 1.5);
      const y = (n / 2 - py - 0.5) / (r * 1.5);
      const q = x * x + y * y;
      P.a = 0;
      if (q > 1) return;
      const z = Math.sqrt(1 - q);
      const lat = Math.asin(y);
      const lon = Math.atan2(x, z);
      const grid = Math.max(step(0.86, 1, Math.abs(Math.cos(lat * 11))), step(0.9, 1, Math.abs(Math.cos(lon * 9))));
      const band = 0.5 + 0.5 * Math.sin(lat * 7 + 0.7);
      env(2 * z * x, 2 * z * y, 2 * z * z - 1, 0.05);
      const l = lit ? 1 : 0.3;
      const core = (0.16 + 0.5 * z * band) * l;
      P.r = E.r * 0.12 + core * (0.24 + 0.22 * band) + grid * 0.03;
      P.g = E.g * 0.12 + core * (0.2 + 0.1 * band) + grid * 0.03;
      P.b = E.b * 0.16 + core * 0.72 + grid * 0.06;
      const line = 1 - 0.55 * grid;
      P.r *= line;
      P.g *= line;
      P.b *= line;
      P.a = clamp((1 - Math.sqrt(q)) * r * 1.5, 0, 1);
    });
    g.drawImage(img, cx - n / 3, cy - n / 3, n / 1.5, n / 1.5);
    // крыло павильона вокруг шара
    for (const m of [-1, 1]) {
      g.fillStyle = ramp(g, 0, 628, 0, GROUND, [[0, '#262a52'], [1, lit ? '#8a5f3a' : '#33304c']]);
      g.beginPath();
      g.moveTo(cx + m * r * 0.9, GROUND);
      g.quadraticCurveTo(cx + m * r * 1.1, 632, cx + m * r * 1.9, 634);
      g.quadraticCurveTo(cx + m * r * 2.7, 637, cx + m * r * 3, GROUND);
      g.fill();
      if (lit) neon(g, [0, 0.25, 0.5, 0.75, 1].map(k => [cx + m * r * mix(1.05, 2.9, k), 646 - 13 * Math.sin(PI * clamp(k * 0.9 + 0.12, 0, 1))]), [150, 130, 255], 0.8, 0.6);
    }
  }

  // «Хан Шатыр» — светящийся шатёр с мачтой
  function khanShatyr(g, lit, cx, top, half) {
    const base = 658;
    const ax = cx + 7;
    const shape = () => {
      g.beginPath();
      g.moveTo(ax, top + 6);
      g.bezierCurveTo(ax - half * 0.2, top + 52, cx - half * 0.62, base - 34, cx - half, base - 8);
      g.quadraticCurveTo(cx - half * 0.6, base + 6, cx, base + 6);
      g.quadraticCurveTo(cx + half * 0.6, base + 6, cx + half * 0.94, base - 8);
      g.bezierCurveTo(cx + half * 0.6, base - 32, ax + half * 0.17, top + 50, ax, top + 6);
      g.closePath();
    };
    shape();
    const k = lit ? 0.86 : 0.3;
    g.fillStyle = ramp(g, 0, top, 0, base, [
      [0, css(mul([210, 170, 150], k))],
      [0.2, css(mul([126, 74, 132], k))],
      [0.55, css(mul([70, 42, 128], k))],
      [0.82, css(mul([122, 58, 110], k))],
      [1, css(mul([232, 138, 84], k))]
    ]);
    g.fill();
    g.save();
    shape();
    g.clip();
    // свет изнутри и тени по бокам делают шатёр объёмным
    g.globalCompositeOperation = 'lighter';
    g.save();
    g.translate(cx + 4, base - 6);
    g.scale(1, 0.8);
    ball(g, 0, 0, half * 0.92, [[0, css([255, 170, 96], 0.6 * k)], [0.45, css([210, 90, 130], 0.3 * k)], [1, 'rgba(120,60,160,0)']]);
    g.restore();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = ramp(g, cx - half, 0, cx + half, 0, [[0, 'rgba(6,6,28,.8)'], [0.4, 'rgba(6,6,28,.08)'], [0.62, 'rgba(6,6,28,0)'], [1, 'rgba(6,6,28,.72)']]);
    g.fillRect(cx - half, top, half * 2, 130);
    for (let i = 0; i <= 18; i++) {
      const q = (i / 18) * 2 - 1;
      g.strokeStyle = 'rgba(255,226,206,' + (lit ? 0.24 : 0.1) + ')';
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(ax, top + 6);
      g.quadraticCurveTo(ax + q * half * 0.24, top + 62, cx + q * half, base - 2 + 6 * (1 - q * q));
      g.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const y = mix(top + 26, base - 6, Math.pow(i / 6, 0.8));
      g.strokeStyle = 'rgba(255,220,200,' + (lit ? 0.16 : 0.06) + ')';
      g.beginPath();
      g.ellipse(cx, y - 6, half * Math.pow(i / 6, 1.5) + 8, 5, 0, 0, PI);
      g.stroke();
    }
    g.restore();
    g.strokeStyle = lit ? '#ffe9c8' : '#6a6684';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(ax - 3, top + 40);
    g.lineTo(ax + 3, top - 9);
    g.stroke();
    S.beacons.push([ax + 3, top - 9]);
  }

  // мечеть «Хазрет Сұлтан»: купола и четыре минарета
  function mosque(g, lit, cx) {
    const k = lit ? 0.62 : 0.26;
    const stone = [[0, css(mul([196, 206, 236], k * 0.7))], [0.5, css(mul([226, 224, 236], k * 0.85))], [1, css(mul([255, 222, 178], k))]];
    const dome = (x, y, r, tall) => {
      g.fillStyle = ramp(g, x - r, 0, x + r, 0, [[0, css(mul([110, 128, 178], k))], [0.38, css(mul([246, 246, 255], k))], [1, css(mul([84, 98, 146], k))]]);
      g.beginPath();
      g.moveTo(x - r, y);
      g.bezierCurveTo(x - r * 1.06, y - r * 0.8, x - r * 0.4, y - r * 1.1 * tall, x, y - r * 1.36 * tall);
      g.bezierCurveTo(x + r * 0.4, y - r * 1.1 * tall, x + r * 1.06, y - r * 0.8, x + r, y);
      g.fill();
      g.fillStyle = css(mul([255, 206, 110], k));
      g.fillRect(x - 0.45, y - r * 1.36 * tall - 5, 0.9, 5.4);
    };
    for (const [x, t] of [[-40, 588], [40, 588], [-27, 580], [27, 580]]) {
      g.fillStyle = ramp(g, 0, t, 0, 660, stone);
      g.fillRect(cx + x - 1.9, t, 3.8, 80);
      g.fillRect(cx + x - 2.9, t + 16, 5.8, 1.8);
      g.fillRect(cx + x - 2.9, t + 34, 5.8, 1.8);
      dome(cx + x, t, 2.3, 1.7);
      if (lit) neon(g, [[cx + x, t + 2], [cx + x, 648]], [150, 190, 255], 0.6, 0.2);
    }
    g.fillStyle = ramp(g, 0, 618, 0, 660, stone);
    g.fillRect(cx - 34, 631, 68, 30);
    g.fillRect(cx - 14, 622, 28, 34);
    g.fillStyle = css(mul([255, 190, 104], k));
    for (let i = -4; i <= 4; i++) {
      g.beginPath();
      g.arc(cx + i * 7, 645, 2, PI, 0);
      g.rect(cx + i * 7 - 2, 645, 4, 9);
      g.fill();
    }
    dome(cx - 22, 631, 6.4, 1);
    dome(cx + 22, 631, 6.4, 1);
    g.fillStyle = css(mul([206, 212, 234], k));
    g.fillRect(cx - 13, 617, 26, 7);
    dome(cx, 618, 14, 1.06);
  }

  // Дворец мира и согласия — пирамида
  function pyramid(g, lit, cx, half, top) {
    const base = 658;
    const k = lit ? 1 : 0.36;
    g.fillStyle = ramp(g, 0, top, 0, base, [[0, css(mul([255, 226, 150], k))], [0.24, css(mul([116, 124, 176], k * 0.8))], [1, css(mul([120, 96, 104], k * 0.75))]]);
    g.beginPath();
    g.moveTo(cx - half, base);
    g.lineTo(cx, top);
    g.lineTo(cx + half * 0.42, base);
    g.fill();
    g.fillStyle = ramp(g, 0, top, 0, base, [[0, css(mul([210, 170, 110], k))], [0.24, css(mul([54, 60, 108], k * 0.8))], [1, css(mul([60, 50, 76], k * 0.75))]]);
    g.beginPath();
    g.moveTo(cx + half * 0.42, base);
    g.lineTo(cx, top);
    g.lineTo(cx + half, base);
    g.fill();
    g.strokeStyle = 'rgba(255,236,200,' + 0.3 * k + ')';
    g.lineWidth = 0.6;
    g.beginPath();
    for (let i = 1; i < 6; i++) {
      const q = i / 6;
      const y = mix(top, base, q);
      g.moveTo(cx - half * q, y);
      g.lineTo(cx + half * 0.42 * q, y);
      g.lineTo(cx + half * q, y);
      for (const m of [-1, 0.42, 1]) {
        g.moveTo(cx + half * m * q, y);
        g.lineTo(cx + half * m * (q - 0.5), base);
      }
    }
    g.stroke();
    if (lit) neon(g, [[cx - half, base], [cx, top], [cx + half, base]], [255, 214, 140], 0.7, 0.5);
  }

  // Ақорда: белый фасад, синий купол, золотой шпиль
  function akOrda(g, lit, cx) {
    const k = lit ? 0.72 : 0.28;
    const wall = [[0, css(mul([206, 204, 222], k * 0.72))], [1, css(mul([255, 224, 176], k))]];
    g.fillStyle = ramp(g, 0, 630, 0, 660, wall);
    g.fillRect(cx - 54, 636, 108, 24);
    g.fillRect(cx - 22, 626, 44, 34);
    g.fillStyle = css(mul([92, 96, 140], k));
    g.fillRect(cx - 55, 634.6, 110, 1.8);
    g.fillRect(cx - 23, 624.6, 46, 1.9);
    g.fillStyle = css(mul([70, 54, 60], k));
    for (let i = -11; i <= 11; i++) if (Math.abs(i) > 4) g.fillRect(cx + i * 4.7 - 0.9, 640, 1.8, 15);
    g.fillStyle = css(mul([255, 184, 92], k));
    for (let i = -4; i <= 4; i++) g.fillRect(cx + i * 4.7 - 1.1, 632, 2.2, 23);
    g.fillStyle = css(mul([190, 190, 214], k));
    g.fillRect(cx - 11, 616, 22, 9);
    g.fillStyle = ramp(g, cx - 12, 0, cx + 12, 0, [[0, css(mul([20, 50, 120], k))], [0.36, css(mul([120, 178, 255], k))], [1, css(mul([14, 36, 96], k))]]);
    g.beginPath();
    g.moveTo(cx - 11.5, 616);
    g.bezierCurveTo(cx - 12, 604, cx - 4, 601, cx, 599);
    g.bezierCurveTo(cx + 4, 601, cx + 12, 604, cx + 11.5, 616);
    g.fill();
    g.fillStyle = css(mul([255, 206, 104], k));
    g.beginPath();
    g.moveTo(cx - 1.5, 600);
    g.lineTo(cx, 580);
    g.lineTo(cx + 1.5, 600);
    g.fill();
    g.beginPath();
    g.arc(cx, 581, 1.9, 0, TAU);
    g.fill();
  }

  // золотые башни-близнецы
  function goldTower(g, d, lit, cx, top) {
    const k = lit ? 0.8 : 0.34;
    const w0 = 13;
    const w1 = 10;
    g.beginPath();
    g.moveTo(cx - w1, top + 5);
    g.lineTo(cx + w1, top - 4);
    g.lineTo(cx + w0, GROUND);
    g.lineTo(cx - w0, GROUND);
    g.closePath();
    g.fillStyle = ramp(g, cx - w0, 0, cx + w0, 0, [[0, css(mul([70, 38, 12], k))], [0.3, css(mul([240, 176, 78], k))], [0.45, css(mul([255, 214, 130], k))], [0.7, css(mul([150, 88, 26], k))], [1, css(mul([48, 24, 10], k))]]);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = 'rgba(30,12,2,.45)';
    for (let y = top; y < GROUND; y += 3.6) g.fillRect(cx - w0, y, w0 * 2, 1);
    windows(g, d, cx - w0 + 1, top + 6, w0 * 2 - 2, 70, 3, 3.6, lit ? 0.4 : 0.14, 0.95);
    g.restore();
  }

  // арка «ҚазМұнайГаз»
  function arch(g, d, lit, cx) {
    const k = lit ? 0.74 : 0.3;
    const wall = [[0, css(mul([92, 72, 88], k * 0.8))], [0.6, css(mul([168, 118, 92], k * 0.9))], [1, css(mul([240, 170, 104], k))]];
    g.fillStyle = ramp(g, 0, 580, 0, 662, wall);
    g.beginPath();
    g.moveTo(cx - 62, 662);
    g.lineTo(cx - 62, 612);
    g.lineTo(cx - 44, 612);
    g.lineTo(cx - 44, 596);
    g.lineTo(cx - 28, 596);
    g.lineTo(cx - 28, 582);
    g.lineTo(cx + 28, 582);
    g.lineTo(cx + 28, 596);
    g.lineTo(cx + 44, 596);
    g.lineTo(cx + 44, 612);
    g.lineTo(cx + 62, 612);
    g.lineTo(cx + 62, 662);
    g.lineTo(cx + 14, 662);
    g.lineTo(cx + 14, 624);
    g.arc(cx, 624, 14, 0, PI, true);
    g.lineTo(cx - 14, 662);
    g.closePath();
    g.fill();
    for (const [x, y, w, h] of [[-60, 615, 42, 38], [18, 615, 42, 38], [-42, 599, 24, 15], [18, 599, 24, 15], [-26, 585, 52, 20]]) windows(g, d, cx + x, y, w, h, 3.2, 4.4, lit ? 0.5 : 0.18, 0.9);
    if (lit) {
      const pts = [[cx - 14, 660], [cx - 14, 624]];
      for (let i = 0; i <= 10; i++) pts.push([cx - 14 * Math.cos((i / 10) * PI), 624 - 14 * Math.sin((i / 10) * PI)]);
      pts.push([cx + 14, 660]);
      neon(g, pts, [255, 206, 130], 1, 0.9);
      neon(g, [[cx - 28, 582], [cx + 28, 582]], [255, 196, 120], 1, 0.7);
    }
  }

  // изумрудные башни: раскрытые книги из зелёного стекла
  function emerald(g, d, lit, x, w, top) {
    const k = lit ? 1 : 0.42;
    for (const [m, a, b] of [[0, 0, 0.56], [1, 0.52, 1]]) {
      const x0 = x + w * a;
      const x1 = x + w * b;
      g.beginPath();
      g.moveTo(x0, m ? top + 26 : top);
      g.lineTo(x1, m ? top + 6 : top + 22);
      g.lineTo(x1, GROUND);
      g.lineTo(x0, GROUND);
      g.closePath();
      g.fillStyle = ramp(g, 0, top, 0, GROUND, [[0, css(mul(m ? [8, 34, 42] : [18, 66, 70], k))], [0.7, css(mul(m ? [9, 28, 42] : [15, 46, 60], k))], [1, css(mul([92, 72, 52], k))]]);
      g.fill();
      g.save();
      g.clip();
      sheen(g, d, x0, top, x1 - x0, GROUND - top, 5, m ? 0.08 : 0.16);
      windows(g, d, x0 + 1, top + 6, x1 - x0 - 2, GROUND - top - 16, 2.8, 3.9, lit ? 0.5 : 0.17, 0.95);
      g.restore();
      if (lit) neon(g, [[m ? x1 : x0, GROUND - 14], [m ? x1 : x0, m ? top + 6 : top], [m ? x0 : x1, m ? top + 26 : top + 22]], [84, 236, 184], 0.7, 0.55);
    }
  }

  // «Северное сияние»: башни-волны
  function northern(g, d, lit, x, w, top, ph) {
    const k = lit ? 1 : 0.42;
    const bend = y => 3.4 * Math.sin((y - top) * 0.042 + ph);
    g.beginPath();
    for (let y = top; y <= GROUND; y += 4) g.lineTo(x + bend(y), y + (y === top ? 5 : 0));
    for (let y = GROUND; y >= top; y -= 4) g.lineTo(x + w + bend(y + 14), y);
    g.closePath();
    g.fillStyle = ramp(g, x, 0, x + w, 0, [[0, css(mul([14, 32, 58], k))], [0.45, css(mul([40, 88, 118], k))], [1, css(mul([9, 20, 44], k))]]);
    g.fill();
    g.save();
    g.clip();
    sheen(g, d, x - 4, top, w + 8, GROUND - top, 5, 0.12);
    windows(g, d, x - 4, top + 8, w + 8, GROUND - top - 18, 2.8, 3.7, lit ? 0.5 : 0.16, 0.95);
    g.restore();
    if (lit) {
      const e = [];
      for (let y = top; y <= GROUND - 14; y += 5) e.push([x + bend(y), y]);
      neon(g, e, [110, 206, 255], 0.7, 0.45);
    }
  }

  // «Триумф Астаны»: ступени и шпиль в тёплой подсветке
  function triumph(g, d, lit, cx) {
    const k = lit ? 0.8 : 0.3;
    const tier = (w, top, bottom) => {
      g.fillStyle = ramp(g, 0, top, 0, bottom, [[0, css(mul([92, 60, 52], k * 0.75))], [0.45, css(mul([156, 104, 70], k * 0.86))], [1, css(mul([255, 192, 112], k))]]);
      g.fillRect(cx - w / 2, top, w, bottom - top);
      g.fillStyle = ramp(g, cx - w / 2, 0, cx + w / 2, 0, [[0, 'rgba(20,10,30,.42)'], [0.35, 'rgba(20,10,30,0)'], [0.62, 'rgba(20,10,30,0)'], [1, 'rgba(14,8,30,.62)']]);
      g.fillRect(cx - w / 2, top, w, bottom - top);
      g.fillStyle = 'rgba(40,20,26,.34)';
      for (let x = 3; x < w; x += 4.6) g.fillRect(cx - w / 2 + x, top + 3, 1.2, bottom - top - 3);
      windows(g, d, cx - w / 2 + 1, top + 4, w - 2, bottom - top - 6, 4.6, 5, lit ? 0.42 : 0.15, 0.9);
      g.fillStyle = css(mul([255, 226, 172], k));
      g.fillRect(cx - w / 2 - 1, top - 1, w + 2, 2);
    };
    tier(98, 606, GROUND);
    tier(70, 578, 606);
    tier(46, 548, 578);
    for (const x of [-47, 47, -33, 33]) {
      g.fillStyle = css(mul([255, 214, 150], k));
      const y = Math.abs(x) > 40 ? 605 : 577;
      g.beginPath();
      g.moveTo(cx + x - 2, y);
      g.lineTo(cx + x, y - 13);
      g.lineTo(cx + x + 2, y);
      g.fill();
    }
    tier(28, 522, 548);
    g.fillStyle = css(mul([255, 210, 132], k));
    g.beginPath();
    g.moveTo(cx - 9, 521);
    g.lineTo(cx - 2, 505);
    g.lineTo(cx, 482);
    g.lineTo(cx + 2, 505);
    g.lineTo(cx + 9, 521);
    g.fill();
    S.beacons.push([cx, 482]);
  }

  // «Абу-Даби Плаза»: самая высокая башня города
  function plaza(g, d, lit, x) {
    block(g, d, lit, x - 26, 34, 560, { wall: [30, 40, 78], on: 0.45, left: true, led: [255, 206, 140] });
    block(g, d, lit, x + 44, 38, 540, { wall: [32, 42, 80], on: 0.45, led: [255, 206, 140] });
    const k = lit ? 1 : 0.42;
    const top = 426;
    g.beginPath();
    g.moveTo(x, top + 20);
    g.quadraticCurveTo(x + 14, top - 4, x + 34, top);
    g.quadraticCurveTo(x + 46, top + 4, x + 50, top + 26);
    g.lineTo(x + 50, GROUND);
    g.lineTo(x, GROUND);
    g.closePath();
    g.fillStyle = ramp(g, x, 0, x + 50, 0, [[0, css(mul([10, 16, 42], k))], [0.34, css(mul([38, 56, 108], k))], [0.62, css(mul([18, 28, 66], k))], [1, css(mul([7, 11, 32], k))]]);
    g.fill();
    g.save();
    g.clip();
    sheen(g, d, x, top, 50, GROUND - top, 9, 0.12);
    windows(g, d, x + 1, top + 14, 48, GROUND - top - 26, 2.8, 3.9, lit ? 0.52 : 0.18, 0.95);
    g.fillStyle = ramp(g, 0, 600, 0, GROUND, [[0, 'rgba(255,176,96,0)'], [1, 'rgba(255,176,96,' + 0.36 * k + ')']]);
    g.fillRect(x, 600, 50, 64);
    g.restore();
    if (lit) {
      neon(g, [[x, GROUND - 16], [x, top + 20]], [176, 200, 255], 0.7, 0.45);
      neon(g, [[x + 50, GROUND - 16], [x + 50, top + 26]], [176, 200, 255], 0.7, 0.32);
      const c = [];
      for (let i = 0; i <= 12; i++) {
        const q = i / 12;
        const u = 1 - q;
        c.push(q < 0.66 ? [x + 34 * Math.pow(q / 0.66, 1), top + 20 * Math.pow(1 - q / 0.66, 2)] : [x + 34 + 16 * ((q - 0.66) / 0.34), top + 26 * Math.pow((q - 0.66) / 0.34, 2)]);
        if (u < 0) break;
      }
      neon(g, c, [255, 206, 124], 1.1, 0.85);
      for (let y = top + 44; y < 640; y += 34) neon(g, [[x + 1, y], [x + 49, y]], [176, 200, 255], 0.5, 0.2);
    }
    S.beacons.push([x + 34, top - 2]);
  }

  // дальние кварталы: дымка и мелкие огни
  function farCity(g) {
    const d = dice(501);
    for (let pass = 0; pass < 2; pass++) {
      for (let x = -80; x < 1700; ) {
        const w = d(12, 34);
        const h = d(8, pass ? 30 : 46) * (0.7 + 0.5 * noise(x * 0.008, 3, 9));
        const top = 652 - h;
        g.fillStyle = ramp(g, 0, top, 0, 652, pass ? [[0, '#1c2146'], [1, '#54404c']] : [[0, '#1a1f45'], [1, '#3d3450']]);
        g.fillRect(x, top, w, h + 6);
        windows(g, d, x + 1, top + 2, w - 2, h - 2, 2.6, 3.2, 0.24, pass ? 0.62 : 0.4);
        x += w * d(0.7, 1.1);
      }
    }
  }

  function mainCity(g, lit) {
    const d = dice(901);
    // рядовая застройка
    const row = (from, to, lo, hi, wall, seed) => {
      const q = dice(seed);
      for (let x = from; x < to; ) {
        const w = q(17, 34);
        const top = 654 - q(lo, hi);
        const o = { wall: wall[(q() * wall.length) | 0], on: q(0.3, 0.55), left: x > 1216, side: q(0.16, 0.34) };
        block(g, q, lit, x, w, top, o);
        x += w + q(-2, 5);
      }
    };
    const W1 = [[20, 25, 52], [25, 28, 58], [32, 28, 50], [22, 32, 60]];
    row(-90, 60, 30, 58, W1, 11);
    row(190, 250, 22, 40, W1, 12);
    row(376, 440, 20, 42, W1, 13);
    row(500, 650, 22, 44, W1, 14);
    row(836, 1016, 58, 112, W1, 15);
    row(996, 1300, 56, 118, W1, 16);
    row(1330, 1700, 70, 150, W1, 17);
    // дымка отделяет задний ряд
    const veil = a => {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = ramp(g, 0, 500, 0, 660, [[0, 'rgba(30,30,74,' + 0.34 * a + ')'], [1, 'rgba(120,70,60,' + (lit ? 0.44 : 0.26) * a + ')']]);
      g.fillRect(-200, 400, 2000, 300);
      g.globalCompositeOperation = 'source-over';
    };
    veil(1);
    row(860, 1010, 28, 62, W1, 25);
    row(1010, 1290, 26, 66, W1, 26);
    row(1330, 1700, 34, 84, W1, 27);
    row(-90, 250, 12, 26, W1, 28);
    row(360, 860, 10, 24, W1, 29);
    veil(0.55);

    nurAlem(g, lit, 138, 618, 35);
    khanShatyr(g, lit, 318, 546, 84);
    mosque(g, lit, 466);
    pyramid(g, lit, 566, 34, 612);
    goldTower(g, d, lit, 652, 580);
    goldTower(g, d, lit, 816, 580);
    akOrda(g, lit, 734);
    arch(g, d, lit, 930);
    emerald(g, d, lit, 1022, 34, 496);
    emerald(g, d, lit, 1062, 30, 520);
    northern(g, d, lit, 1108, 16, 540, 0.3);
    northern(g, d, lit, 1130, 17, 520, 1.6);
    triumph(g, d, lit, 1306);
    plaza(g, d, lit, 1384);
    block(g, d, lit, 1494, 40, 556, { wall: [34, 36, 70], on: 0.5, left: true, mast: 14 });
    block(g, d, lit, 1548, 46, 584, { wall: [30, 34, 66], on: 0.5, left: true, led: [255, 180, 120] });
    // тёплый воздух над улицами
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = ramp(g, 0, 606, 0, 660, [[0, 'rgba(255,168,92,0)'], [1, 'rgba(255,150,76,' + (lit ? 0.2 : 0.1) + ')']]);
    g.fillRect(-200, 600, 2000, 80);
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = ramp(g, 0, 646, 0, 662, [[0, 'rgba(0,0,0,0)'], [1, '#000']]);
    g.fillRect(-200, 646, 2000, 40);
    g.globalCompositeOperation = 'source-over';
  }

  function buildSky() {
    // запас по краям: в финале небо ложится точка в точку
    const c = sheet(W + 40, H + 28);
    const g = pen(c);
    g.scale(c.width / W, c.height / H);
    g.fillStyle = ramp(g, 0, 0, 0, 670, [[0, '#030514'], [0.3, '#060b26'], [0.56, '#0f163a'], [0.76, '#221f46'], [0.9, '#432c45'], [1, '#6c4038']]);
    g.fillRect(0, 0, W, H);
    // тонкие облака, снизу их греют огни
    const cloud = paint(400, 170, (x, y) => {
      const v = fbm(x * 0.012 + 3, y * 0.075 + 1, 61, 5);
      const m = step(0.42, 0.86, v) * step(0, 60, y) * (0.25 + 0.75 * step(40, 165, y)) * (0.45 + 0.55 * step(150, 260, x));
      const low = y / 170;
      P.r = mix(0.05, 0.36, low * low);
      P.g = mix(0.06, 0.17, low * low);
      P.b = mix(0.13, 0.17, low);
      P.a = m * 0.42;
    });
    g.imageSmoothingQuality = 'high';
    g.drawImage(cloud, 0, 0, W, 668);
    // тёплое зарево города неровное, гуще справа
    g.globalCompositeOperation = 'lighter';
    ball(g, 1240, 690, 620, [[0, 'rgba(150,76,30,.42)'], [0.4, 'rgba(96,44,40,.2)'], [1, 'rgba(40,20,50,0)']]);
    ball(g, 330, 700, 460, [[0, 'rgba(96,50,40,.26)'], [1, 'rgba(30,16,50,0)']]);
    g.globalCompositeOperation = 'source-over';
    const d = dice(321);
    for (let i = 0; i < 420; i++) {
      const x = d(0, W);
      const y = 560 * Math.pow(d(), 1.5);
      const m = Math.pow(d(), 5);
      const k = (0.12 + 0.6 * m) * (1 - y / 620);
      g.fillStyle = css(d() > 0.7 ? [255, 224, 190] : [196, 212, 255], k);
      const r = 0.45 + 0.85 * m;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    }
    return c;
  }

  /* ───────────── Байтерек ───────────── */

  const BX = 1216; // ось
  const BY = 384; // центр золотого шара
  const BR = 31.5; // его радиус
  const BASE = 657;
  const CROWN = 368; // острия кроны
  // половина ширины ствола на высоте v: корни, талия, крона
  const TRUNK = [[0, 34], [0.05, 27], [0.13, 20], [0.26, 15.5], [0.42, 13.2], [0.58, 13.8], [0.7, 16.5], [0.79, 21.5], [0.86, 28.5], [0.92, 37], [0.965, 44], [1, 51]];
  function girth(v) {
    let i = 0;
    while (i < TRUNK.length - 2 && v > TRUNK[i + 1][0]) i++;
    const p = TRUNK;
    const h = p[i + 1][0] - p[i][0];
    const k = (v - p[i][0]) / h;
    const slope = j => (j <= 0 ? (p[1][1] - p[0][1]) / (p[1][0] - p[0][0]) : j >= p.length - 1 ? (p[j][1] - p[j - 1][1]) / (p[j][0] - p[j - 1][0]) : (p[j + 1][1] - p[j - 1][1]) / (p[j + 1][0] - p[j - 1][0]));
    const k2 = k * k;
    const k3 = k2 * k;
    return p[i][1] * (2 * k3 - 3 * k2 + 1) + slope(i) * h * (k3 - 2 * k2 + k) + p[i + 1][1] * (3 * k2 - 2 * k3) + slope(i + 1) * h * (k3 - k2);
  }

  // золотой шар: стеклянные панели, свет изнутри, рёбра каркаса
  function goldSphere(q, lit) {
    const n = Math.ceil((BR * 2 + 4) * q);
    const R = BR * q;
    return paint(n, n, (px, py) => {
      const x = (px + 0.5 - n / 2) / R;
      const y = (n / 2 - py - 0.5) / R;
      const w = x * x + y * y;
      P.a = 0;
      if (w > 1) return;
      const z = Math.sqrt(1 - w);
      const lat = Math.asin(clamp(y * 0.98 + z * 0.17, -1, 1));
      const lon = Math.atan2(x, z * 0.98 - y * 0.17);
      const a = (lat / PI) * 15;
      const b = (lon / TAU) * 30;
      const fa = a - Math.floor(a);
      const fb = b - Math.floor(b);
      const wide = Math.max(0.25, Math.cos(lat));
      const rib = Math.min(1, step(0.09, 0.02, Math.min(fa, 1 - fa)) + step(0.09, 0.02, Math.min(fb, 1 - fb) * wide));
      // каждая панель чуть наклонена и отражает своё
      const t1 = (hash(Math.floor(a) + 40, Math.floor(b) + 90) - 0.5) * 0.2;
      const t2 = (hash(Math.floor(a) + 140, Math.floor(b) + 190) - 0.5) * 0.2;
      const nx = x + t1 + (fb - 0.5) * 0.12 * wide;
      const ny = y + t2 + (fa - 0.5) * 0.12;
      const m = 1 / Math.hypot(nx, ny, z);
      env(2 * z * m * nx * m, 2 * z * m * ny * m, 2 * z * m * z * m - 1, 0.035);
      const inner = (0.12 + 0.62 * Math.pow(z, 1.7) * (0.72 + 0.28 * y) + 1.1 * t1 * z) * lit;
      P.r = E.r * 0.8 + inner;
      P.g = E.g * 0.32 + inner * 0.2;
      P.b = E.b * 0.07 + inner * 0.014;
      const edge = 0.45 + 0.55 * step(0, 0.5, z);
      const k = edge * (1 - 0.5 * rib);
      const off = lit < 0.5 ? 0.34 : 1;
      P.r = (P.r * k + rib * 0.1 * lit) * off;
      P.g = (P.g * k + rib * 0.05 * lit) * off;
      P.b *= k * off;
      P.a = clamp((1 - Math.sqrt(w)) * R, 0, 1);
    });
  }

  function baiterek(g, lit) {
    const q = 2.5;
    const y = v => mix(BASE, CROWN, v);
    const l = lit ? 1 : 0.34;
    // освещение ствола: прожекторы снизу и шар сверху
    const light = v => 0.66 + 0.42 * Math.exp(-v * 3.4) + 0.5 * Math.pow(v, 4) + 0.06 * Math.sin(v * 9);
    const hue = v => add([226, 230, 246], [30, -6, -86], Math.min(1, Math.exp(-v * 6) + 0.9 * Math.pow(v, 5)));
    const N = 13;
    const pipe = (front, dir, i) => {
      const f0 = (i / N) * TAU;
      let prev = null;
      for (let s = 0; s <= 58; s++) {
        const v = s / 58;
        const a = f0 + dir * (1.5 * v + 0.35 * v * v * v);
        const c = Math.cos(a);
        const p = [BX + Math.sin(a) * girth(v), y(v) - c * girth(v) * 0.05 * (v * 1.6 + 0.2)];
        if (prev && c > 0 === front) {
          const side = 0.66 + 0.34 * Math.sin(a - 0.6);
          const k = light(v) * l * (front ? side : 0.42);
          g.strokeStyle = css(mul(hue(v), Math.min(1, k)), front ? 1 : 0.8);
          g.lineWidth = (front ? 1.95 : 1.2) * (1 + 0.5 * Math.pow(v, 4) + 0.3 * Math.exp(-v * 7));
          g.beginPath();
          g.moveTo(prev[0], prev[1]);
          g.lineTo(p[0], p[1]);
          g.stroke();
        }
        prev = p;
      }
    };
    const rings = front => {
      for (let i = 1; i < 17; i++) {
        const v = i / 17;
        const r = girth(v);
        g.strokeStyle = css(mul(hue(v), light(v) * l * (front ? 0.8 : 0.34)), front ? 0.9 : 0.7);
        g.lineWidth = front ? 0.9 : 0.7;
        g.beginPath();
        g.ellipse(BX, y(v), r, r * (0.06 + 0.1 * v), 0, front ? PI : 0, front ? TAU : PI);
        g.stroke();
      }
    };
    g.lineCap = 'round';

    // круглый стилобат: заснеженная кровля и тёплый стеклянный пояс
    const drum = (rx, ry, y0, h0, lamp) => {
      g.fillStyle = ramp(g, BX - rx, 0, BX + rx, 0, [[0, css(mul([40, 32, 48], l))], [0.3, css(mul(lamp, l))], [0.6, css(mul(lamp, l * 0.82))], [1, css(mul([30, 24, 44], l))]]);
      g.beginPath();
      g.ellipse(BX, y0, rx, ry, 0, 0, PI);
      g.lineTo(BX - rx, y0 - h0);
      g.ellipse(BX, y0 - h0, rx, ry, 0, PI, 0, true);
      g.closePath();
      g.fill();
      for (let i = -11; i <= 11; i++) {
        const a = (i / 11.6) * (PI / 2);
        g.fillStyle = css([30, 18, 26], 0.55);
        g.fillRect(BX + Math.sin(a) * rx - 0.35, y0 - h0 + Math.cos(a) * ry, 0.7, h0);
      }
      g.fillStyle = ramp(g, BX - rx, 0, BX + rx, 0, [[0, css(mul([52, 58, 100], l))], [0.42, css(mul([176, 180, 216], l))], [1, css(mul([44, 48, 90], l))]]);
      g.beginPath();
      g.ellipse(BX, y0 - h0, rx + 1.4, ry + 0.4, 0, 0, TAU);
      g.fill();
    };
    drum(56, 5.4, 656, 4.4, [236, 160, 86]);
    drum(42, 4, 650.4, 5.6, [255, 188, 104]);

    // задняя половина решётки, шар, стержень, передняя половина
    rings(false);
    for (let i = 0; i < N; i++) {
      pipe(false, 1, i);
      pipe(false, -1, i);
    }
    const shaft = ramp(g, BX - 8, 0, BX + 8, 0, [[0, css(mul([60, 66, 104], l))], [0.35, css(mul([236, 232, 240], l))], [0.6, css(mul([170, 168, 196], l))], [1, css(mul([44, 48, 84], l))]]);
    g.fillStyle = shaft;
    g.beginPath();
    g.moveTo(BX - 9, BASE - 6);
    g.lineTo(BX - 6.4, y(0.4));
    g.lineTo(BX - 7.4, y(0.86));
    g.lineTo(BX + 7.4, y(0.86));
    g.lineTo(BX + 6.4, y(0.4));
    g.lineTo(BX + 9, BASE - 6);
    g.fill();
    for (let i = 0; i < 24; i++) {
      g.fillStyle = css([255, 206, 130], (0.35 + 0.5 * hash(i, 71)) * l);
      g.fillRect(BX - 1.2, mix(BASE - 16, y(0.84), i / 23), 2.4, 3.4);
    }
    const s = goldSphere(q, lit ? 1 : 0.1);
    g.drawImage(s, BX - s.width / q / 2, BY - s.height / q / 2, s.width / q, s.height / q);
    // шар подсвечивает крону изнутри
    if (lit) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      ball(g, BX, y(0.9), 48, [[0, 'rgba(255,160,56,.24)'], [1, 'rgba(255,130,40,0)']]);
      g.restore();
    }
    rings(true);
    for (let i = 0; i < N; i++) {
      pipe(true, 1, i);
      pipe(true, -1, i);
    }
    // острия кроны
    for (let i = 0; i < N * 2; i++) {
      const a = (i / (N * 2)) * TAU + 1.85;
      const c = Math.cos(a);
      if (c < -0.25) continue;
      const x0 = BX + Math.sin(a) * girth(0.985);
      const tip = 7 + 5 * (i % 2);
      g.strokeStyle = css(mul([255, 236, 206], l * (0.75 + 0.25 * c)));
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(x0, y(0.985) - c * 4);
      g.lineTo(BX + Math.sin(a) * (girth(1) + 3), CROWN - c * 4 - tip);
      g.stroke();
    }
  }

  /* ───────────── Набережная: фонари, гирлянды, световые фигуры ───────────── */

  const WATER = 668; // урез воды в финальном кадре
  const GLOW = { gold: [255, 190, 96], cherry: [255, 78, 92], ice: [150, 206, 255], leaf: [96, 232, 160], cream: [255, 232, 196], lilac: [196, 160, 255] };

  // точки вдоль ломаной через равные промежутки
  function along(pts, gap) {
    const out = [];
    let left = 0;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const l = Math.hypot(x1 - x0, y1 - y0);
      let s = left;
      while (s < l) {
        out.push([mix(x0, x1, s / l), mix(y0, y1, s / l)]);
        s += gap;
      }
      left = s - l;
    }
    return out;
  }
  const curve = (p0, p1, p2, p3, n) => {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const m = 1 - k;
      out.push([0, 1].map(j => m * m * m * p0[j] + 3 * m * m * k * p1[j] + 3 * m * k * k * p2[j] + k * k * k * p3[j]));
    }
    return out;
  };
  const circle = (x, y, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
    const a = mix(a0, a1, i / n);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });

  /* Фигуры собраны из линий в своей системе: ноль внизу по центру, y вверх,
     высота около 100. Каждая линия — [цвет, точки]. */
  const FIGURES = {
    deer(m) {
      const f = list => list.map(([x, y]) => [x * m, y]);
      return [
        ['cream', f([[-26, 0], [-24, 22], [-27, 34], [-22, 46], [-4, 48], [14, 50], [20, 62], [22, 74], [32, 74], [40, 68], [38, 64], [30, 63], [27, 54], [24, 42], [20, 34], [20, 18], [22, 0]])],
        ['cream', f([[-16, 0], [-15, 20], [-12, 32], [8, 32], [12, 18], [11, 0]])],
        ['gold', f([[24, 74], [20, 84], [10, 90], [8, 100]])],
        ['gold', f([[20, 84], [22, 94], [20, 102]])],
        ['gold', f([[28, 75], [32, 86], [28, 96], [32, 104]])],
        ['gold', f([[32, 86], [41, 92], [44, 100]])],
        ['cream', f([[-26, 44], [-33, 48]])]
      ];
    },
    flake() {
      const out = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + PI / 2;
        const p = (r, s) => [Math.cos(a) * r - Math.sin(a) * s, 50 + Math.sin(a) * r + Math.cos(a) * s];
        out.push(['ice', [p(4, 0), p(48, 0)]]);
        out.push(['cream', [p(36, 13), p(24, 0), p(36, -13)]]);
        out.push(['ice', [p(24, 9), p(14, 0), p(24, -9)]]);
      }
      return out;
    },
    star() {
      const pts = [];
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * TAU + PI / 2;
        const r = i % 4 === 0 ? 50 : i % 2 === 0 ? 34 : 18;
        pts.push([Math.cos(a) * r, 50 + Math.sin(a) * r]);
      }
      return [['gold', pts], ['cherry', circle(0, 50, 9, 0, TAU, 14)]];
    },
    // шаңырақ — круглый верх юрты
    shanyrak() {
      const out = [['gold', circle(0, 50, 48, 0, TAU, 40)], ['gold', circle(0, 50, 40, 0, TAU, 36)]];
      for (const s of [-12, 0, 12]) {
        const h = Math.sqrt(1600 - s * s);
        out.push(['cherry', [[s, 50 - h], [s * 0.4, 50], [s, 50 + h]]]);
        out.push(['cherry', [[-h, 50 + s], [0, 50 + s * 0.4], [h, 50 + s]]]);
      }
      return out;
    },
    yurt() {
      const out = [
        ['cream', [[-52, 0], [-50, 40], [-22, 70], [22, 70], [50, 40], [52, 0], [-52, 0]]],
        ['gold', [[-50, 40], [50, 40]]],
        ['gold', curve([-22, 70], [-14, 82], [14, 82], [22, 70], 10)],
        ['cherry', [[-12, 0], [-12, 32], [12, 32], [12, 0]]]
      ];
      for (const m of [-1, 1]) {
        out.push(['cherry', curve([m * 31, 10], [m * 27, 24], [m * 16, 34], [m * 19, 20], 8)]);
        out.push(['cherry', curve([m * 31, 10], [m * 35, 24], [m * 46, 34], [m * 43, 20], 8)]);
        out.push(['gold', [[m * 50, 40], [m * 34, 48], [m * 22, 70]]]);
      }
      return out;
    },
    // ворота с завитками қошқар мүйіз
    gate() {
      const out = [
        ['gold', [[-60, 0], [-60, 62]]],
        ['gold', [[60, 0], [60, 62]]],
        ['cream', [[-50, 0], [-50, 58]]],
        ['cream', [[50, 0], [50, 58]]],
        ['gold', circle(0, 62, 60, 0, PI, 26)],
        ['cream', circle(0, 58, 50, 0, PI, 24)]
      ];
      for (const m of [-1, 1]) {
        out.push(['cherry', curve([0, 122], [m * 3, 142], [m * 10, 156], [m * 26, 152], 10).concat(curve([m * 26, 152], [m * 40, 146], [m * 34, 128], [m * 23, 135], 8))]);
        out.push(['leaf', curve([m * 36, 112], [m * 46, 122], [m * 62, 122], [m * 62, 106], 9).concat(curve([m * 62, 106], [m * 60, 94], [m * 48, 98], [m * 52, 107], 7))]);
      }
      return out;
    },
    gift() {
      return [
        ['cherry', [[-34, 0], [-34, 46], [34, 46], [34, 0], [-34, 0]]],
        ['cherry', [[-38, 46], [-38, 60], [38, 60], [38, 46], [-38, 46]]],
        ['gold', [[-6, 0], [-6, 60]]],
        ['gold', [[6, 0], [6, 60]]],
        ['gold', curve([0, 60], [-12, 92], [-40, 84], [0, 60], 14)],
        ['gold', curve([0, 60], [12, 92], [40, 84], [0, 60], 14)]
      ];
    },
    cone() {
      const out = [];
      const pts = [];
      for (let i = 0; i <= 90; i++) {
        const k = i / 90;
        pts.push([Math.sin(k * TAU * 6.5) * 34 * (1 - k), k * 96 + 3 * Math.cos(k * TAU * 6.5)]);
      }
      out.push(['leaf', pts]);
      out.push(['leaf', [[-35, 2], [0, 100], [35, 2]]]);
      const s = [];
      for (let i = 0; i <= 10; i++) s.push([Math.cos((i / 10) * TAU + PI / 2) * (i % 2 ? 4 : 10), 104 + Math.sin((i / 10) * TAU + PI / 2) * (i % 2 ? 4 : 10)]);
      out.push(['gold', s]);
      return out;
    },
    // домбыра
    dombra() {
      return [
        ['gold', curve([0, 0], [-34, 2], [-26, 44], [-4, 54], 14).concat([[-4, 108], [-7, 122], [7, 122], [4, 108], [4, 54]]).concat(curve([4, 54], [26, 44], [34, 2], [0, 0], 14))],
        ['cherry', circle(0, 24, 5, 0, TAU, 12)],
        ['cream', [[-1.5, 8], [-1.5, 116]]],
        ['cream', [[1.5, 8], [1.5, 116]]]
      ];
    }
  };

  // где что стоит: фигура, место, высота, яркость, поворот
  const SHOW = [
    ['shanyrak', 84, 40, 0.62], ['yurt', 236, 40, 0.62], ['flake', 392, 36, 0.6], ['deer', 498, 38, 0.62, 1], ['deer', 534, 32, 0.58, -1],
    ['star', 668, 34, 0.62], ['gift', 742, 26, 0.7], ['cone', 846, 44, 0.85], ['gate', 912, 42, 1], ['cone', 978, 44, 1],
    ['dombra', 1040, 44, 1], ['deer', 1100, 50, 1, 1], ['deer', 1146, 40, 1, 1], ['shanyrak', 1290, 46, 1], ['gift', 1344, 26, 1], ['gift', 1370, 19, 1],
    ['star', 1566, 42, 0.9]
  ];

  function bulb(list, x, y, col, size, amp) {
    list.push([x, y, col, size, amp]);
  }
  function drawBank(g) {
    const d = dice(4040);
    const wall = [40, 42, 66];
    // деревья аллеи в инее с огоньками
    g.imageSmoothingQuality = 'high';
    for (let x = -30; x < 1660; x += d(30, 52)) {
      const h = d(23, 35);
      const T = S.wood[(d() * 4) | 0];
      const w = (h * T.w) / T.h;
      g.globalAlpha = x > 850 ? 0.95 : 0.6;
      g.drawImage(T.img, x - w / 2, 655.5 - h, w, h);
    }
    g.globalAlpha = 1;

    // гранит, снежная шапка, балюстрада
    g.fillStyle = ramp(g, 0, 648, 0, WATER, [[0, css(mul(wall, 1.1))], [0.45, css(mul(wall, 0.62))], [1, '#090a16']]);
    g.fillRect(-80, 654, 1780, WATER - 654 + 1);
    for (let x = -80; x < 1700; x += 23) {
      g.fillStyle = 'rgba(4,5,14,.4)';
      g.fillRect(x, 656.5, 0.6, 12);
    }
    g.fillStyle = 'rgba(4,5,14,.32)';
    g.fillRect(-80, 661.6, 1780, 0.6);
    g.fillStyle = css(mul([140, 146, 188], 0.62));
    for (let x = -78; x < 1700; x += 5.8) g.fillRect(x, 648.4, 1.5, 5.8);
    g.fillRect(-80, 647.2, 1780, 1.5);
    g.fillStyle = 'rgba(206,216,250,.62)';
    g.beginPath();
    g.moveTo(-80, 648);
    for (let x = -80; x <= 1700; x += 4) g.lineTo(x, 646.4 - 0.9 * noise(x * 0.09, 1, 3));
    g.lineTo(1700, 648);
    g.fill();
    g.beginPath();
    g.moveTo(-80, 655.6);
    for (let x = -80; x <= 1700; x += 4) g.lineTo(x, 653.8 - 1.1 * noise(x * 0.07, 4, 3));
    g.lineTo(1700, 655.6);
    g.fill();

    // фонари и провесы гирлянд между ними
    const posts = [];
    for (let i = 0; i <= 14; i++) posts.push(-14 + i * 118);
    posts.forEach((x, i) => {
      const near = x > 850 ? 1 : 0.66;
      // свет на снегу и граните
      g.save();
      g.globalCompositeOperation = 'lighter';
      g.translate(x, 655);
      g.scale(1, 0.24);
      ball(g, 0, 0, 58, [[0, css([255, 186, 104], 0.5 * near)], [0.4, css([255, 150, 70], 0.16 * near)], [1, 'rgba(255,140,60,0)']]);
      g.restore();
      g.strokeStyle = '#15162a';
      g.lineWidth = 1.7;
      g.beginPath();
      g.moveTo(x, 654);
      g.lineTo(x, 611);
      g.stroke();
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 7, 612);
      g.quadraticCurveTo(x - 6, 617, x, 617);
      g.quadraticCurveTo(x + 6, 617, x + 7, 612);
      g.stroke();
      g.fillStyle = '#15162a';
      g.fillRect(x - 2, 648, 4, 7);
      for (const [dx, dy] of [[-7, 609], [7, 609], [0, 605]]) S.lamps.push([x + dx, dy, 2.5, near]);
      if (i === posts.length - 1) return;
      const nx = posts[i + 1];
      const sag = q => 617 + 15 * (1 - Math.pow(2 * q - 1, 2));
      g.strokeStyle = 'rgba(16,16,32,.9)';
      g.lineWidth = 0.5;
      g.beginPath();
      for (let k = 0; k <= 20; k++) g.lineTo(mix(x, nx, k / 20), sag(k / 20));
      g.stroke();
      for (let k = 1; k < 24; k++) {
        const q = k / 24;
        bulb(S.bulbs, mix(x, nx, q), sag(q) + 1, [GLOW.gold, GLOW.cherry, GLOW.gold, GLOW.leaf, GLOW.gold, GLOW.ice][k % 6], 0.95, near * 0.95);
      }
    });

    // люди у парапета — масштаб и жизнь
    for (let i = 0; i < 88; i++) {
      const cluster = [905, 1004, 1088, 1196, 1262, 1322, 1420, 1530, 300, 600][i % 10];
      const x = cluster + d(-36, 36);
      const child = d() > 0.84;
      const h = d(9.4, 11.8) * (child ? 0.64 : 1);
      const foot = 654.6 + d(-0.5, 0.4);
      const coat = [[19, 18, 34], [46, 20, 32], [24, 32, 54], [54, 36, 30], [36, 30, 50]][(d() * 5) | 0];
      const u = v => foot - h * v;
      const lean = d(-0.03, 0.03) * h;
      const body = () => {
        g.beginPath();
        g.moveTo(x - h * 0.1, u(0.8));
        g.quadraticCurveTo(x, u(0.86), x + h * 0.1, u(0.8));
        g.lineTo(x + h * 0.14, u(0.62));
        g.lineTo(x + h * 0.125, u(0.33));
        g.lineTo(x - h * 0.125, u(0.33));
        g.lineTo(x - h * 0.14, u(0.62));
        g.closePath();
      };
      g.lineCap = 'round';
      g.strokeStyle = css(mul(coat, 0.6));
      g.lineWidth = h * 0.075;
      g.beginPath();
      g.moveTo(x - h * 0.05, u(0.36));
      g.lineTo(x - h * 0.06, u(0.02));
      g.moveTo(x + h * 0.05, u(0.36));
      g.lineTo(x + h * 0.07, u(0.02));
      g.stroke();
      g.fillStyle = css(coat);
      body();
      g.fill();
      // кто-то поднял руку к небу
      if (d() > 0.62) {
        const m = d() < 0.5 ? -1 : 1;
        g.strokeStyle = css(coat);
        g.lineWidth = h * 0.06;
        g.beginPath();
        g.moveTo(x + m * h * 0.09, u(0.76));
        g.lineTo(x + m * h * 0.2, u(0.86));
        g.lineTo(x + m * h * 0.22, u(1.04));
        g.stroke();
      }
      g.fillStyle = css(mul([196, 140, 108], 0.6));
      g.beginPath();
      g.arc(x + lean, u(0.905), h * 0.062, 0, TAU);
      g.fill();
      g.fillStyle = css([[120, 30, 44], [40, 44, 78], [150, 118, 74], [64, 30, 40]][(d() * 4) | 0]);
      g.beginPath();
      g.arc(x + lean, u(0.925), h * 0.072, PI, 0);
      g.fill();
      // тёплая кромка от огней
      g.strokeStyle = 'rgba(255,184,112,.3)';
      g.lineWidth = 0.35;
      g.beginPath();
      g.moveTo(x + h * 0.1, u(0.8));
      g.lineTo(x + h * 0.14, u(0.62));
      g.lineTo(x + h * 0.125, u(0.33));
      g.stroke();
    }
  }

  // светящиеся фигуры: нити гирлянд на каркасе
  function drawFigures(g) {
    SHOW.forEach(([name, x, size, amp, m]) => {
      const k = size / 100;
      const list = FIGURES[name](m || 1);
      g.save();
      g.globalCompositeOperation = 'lighter';
      ball(g, x, 654 - size * 0.5, size * 1.15, [[0, css(GLOW[list[0][0]], 0.09 * amp)], [1, css(GLOW[list[0][0]], 0)]]);
      g.restore();
      list.forEach(([col, pts]) => {
        const p = pts.map(([a, b]) => [x + a * k, 654 - b * k]);
        neon(g, p, GLOW[col], 0.62, 0.42 * amp);
        along(p, 2.9).forEach(([a, b]) => bulb(S.bulbs, a, b, GLOW[col], 0.6, amp * 0.72));
      });
    });
  }

  // огни трёх фаз: гирлянды переливаются без перерисовки каждой лампы
  function buildBulbs(list, x, y, w, h, q) {
    return [0, 1, 2].map(ph => plane(0, x, y, w, h, q, g => {
      g.globalCompositeOperation = 'lighter';
      list.forEach(([bx, by, col, r, a], i) => {
        if ((i + (i >> 3)) % 3 !== ph) return;
        for (const [k, o] of [[4.6, 0.045], [2.2, 0.13], [1, 0.95]]) {
          g.fillStyle = css(k === 1 ? add(col, [255, 240, 210], 0.22) : col, o * a);
          g.beginPath();
          g.arc(bx, by, r * k, 0, TAU);
          g.fill();
        }
      });
    }).img);
  }

  /* ───────────── Главная ёлка столицы ─────────────
     Одна и та же ёлка в трёх масштабах: от веток у стекла до целого дерева. */

  const TX = 1480;
  const TOP = 414;
  const FOOT = 656;
  const HOME = { x: 1424, y: 566, R: 4.6 }; // где на ней висят часы
  const HOOK = 2.35; // длина подвеса в радиусах шара

  /* ── Хвоя: веточный рисунок, которым выложены все ярусы ── */

  const NEEDLES = [[4, 13, 13], [9, 30, 25], [17, 50, 37], [36, 80, 56], [74, 118, 84], [128, 164, 126]];

  // побеги: ось, боковые, мелкие боковые
  function shoots(d, x0, y0, x1, y1, sag, pairs, reach, wide) {
    const out = [];
    const a = Math.atan2(y1 - y0, x1 - x0);
    const at = k => [mix(x0, x1, k), mix(y0, y1, k) + sag * 4 * k * (1 - k)];
    for (let i = 0; i < pairs * 2; i++) {
      const k = 0.05 + (0.9 * (i + d(0, 0.7))) / (pairs * 2);
      const m = i & 1 ? 1 : -1;
      const l = reach * (0.3 + 0.7 * Math.sin(PI * Math.min(1, k * 1.05 + 0.2))) * (1 - 0.42 * k) * d(0.82, 1.12);
      const [x, y] = at(k);
      const b = a + m * wide * d(0.8, 1.15);
      const ex = x + Math.cos(b) * l;
      const ey = y + Math.sin(b) * l + l * 0.07;
      const n = l > reach * 0.5 ? 2 : 1;
      for (let j = 0; j < n * 2; j++) {
        const q = 0.25 + (0.6 * j) / (n * 2);
        const c = b + (j & 1 ? 1 : -1) * d(0.5, 0.75);
        const w = l * d(0.28, 0.42) * (1 - 0.4 * q);
        const sx = mix(x, ex, q);
        const sy = mix(y, ey, q);
        out.push([sx, sy, sx + Math.cos(c) * w, sy + Math.sin(c) * w, w * 0.04, 0]);
      }
      out.push([x, y, ex, ey, l * 0.05, 1]);
    }
    out.push([x0, y0, x1, y1, sag, 2]);
    return out;
  }
  function spray(g, seed, list, nl, nw, gap, snowy) {
    const d = dice(seed);
    const layer = Array.from({ length: 18 }, () => new Path2D());
    const stems = new Path2D();
    list.forEach(([x0, y0, x1, y1, sag, rank]) => {
      const l = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.max(4, Math.round(l / gap));
      stems.moveTo(x0, y0);
      stems.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1);
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const x = mix(x0, x1, k);
        const y = mix(y0, y1, k) + sag * 4 * k * (1 - k);
        const dir = Math.atan2(y1 - y0 + sag * 4 * (1 - 2 * k), x1 - x0);
        const m = i & 1 ? 1 : -1;
        const a = dir + m * d(0.42, 0.98) * (1 - 0.55 * Math.pow(k, 6));
        const w = nl * d(0.7, 1.08) * (1 - 0.3 * k * k);
        const up = -Math.sin(a); // верхние иглы ловят свет
        const z = clamp(Math.floor(d(0, 1.6) + rank * 0.5), 0, 2);
        const v = clamp(Math.floor(1.1 + z * 0.9 + up * 1.15 + d(-0.7, 1.05)), 0, 5);
        const p = layer[z * 6 + v];
        p.moveTo(x, y);
        p.quadraticCurveTo(x + Math.cos(a) * w * 0.55, y + Math.sin(a) * w * 0.55, x + Math.cos(a - m * 0.14) * w, y + Math.sin(a - m * 0.14) * w);
      }
    });
    g.lineCap = 'round';
    for (let z = 0; z < 3; z++) {
      // тень слоя на нижних иглах
      g.save();
      g.translate(nw * 0.9, nw * 2.2);
      g.strokeStyle = 'rgba(1,5,6,.42)';
      g.lineWidth = nw * 1.7;
      for (let v = 1; v < 6; v += 2) g.stroke(layer[z * 6 + v]);
      g.restore();
      if (z === 1) {
        g.strokeStyle = '#2b1a10';
        g.lineWidth = nw * 1.9;
        g.stroke(stems);
      }
      g.lineWidth = nw;
      for (let v = 0; v < 6; v++) {
        g.strokeStyle = css(NEEDLES[v]);
        g.stroke(layer[z * 6 + v]);
      }
    }
    // снег лежит сверху валиками
    if (!snowy) return;
    const lumps = [];
    list.forEach(([x0, y0, x1, y1, sag, rank], j) => {
      if (rank < 1) return;
      const l = Math.hypot(x1 - x0, y1 - y0);
      const n = Math.round(l / (nl * 0.085));
      for (let i = 0; i < n; i++) {
        const k = i / n;
        const v = noise(k * (l / nl) * 0.55, j * 3.7, seed) * 0.72 + noise(k * (l / nl) * 1.9, j * 5.1, seed + 3) * 0.28;
        if (v < 0.5) continue;
        const r = nl * Math.min(0.17, 0.02 + 0.62 * (v - 0.5)) * (rank === 2 ? 1.3 : 1) * d(0.6, 1.25);
        lumps.push([mix(x0, x1, k) + d(-0.09, 0.09) * nl, mix(y0, y1, k) + sag * 4 * k * (1 - k) - r * 0.55 - nl * 0.03 + d(-0.05, 0.05) * nl, r]);
      }
    });
    if (snowy === 'near') {
      snowOn(g, lumps);
      return;
    }
    // издали хватает четырёх тонов: тень, тело, свет, блик
    for (const [dx, dy, q, col] of [[0.1, 0.16, 1.05, 'rgba(66,82,136,.85)'], [0, 0, 0.92, 'rgba(138,154,206,.9)'], [-0.14, -0.26, 0.62, 'rgba(204,216,250,.85)'], [-0.22, -0.42, 0.3, 'rgba(244,247,255,.8)']]) {
      g.fillStyle = col;
      g.beginPath();
      lumps.forEach(([x, y, r]) => {
        g.moveTo(x + dx * r + r * q * 1.2, y + dy * r);
        g.ellipse(x + dx * r, y + dy * r, r * q * 1.2, r * q, 0, 0, TAU);
      });
      g.fill();
    }
  }
  // снег у самого стекла: валики сливаются в одно поле высот, свет скользит по нему
  function snowOn(g, lumps) {
    const { width: w, height: h } = g.canvas;
    const m = g.getTransform();
    const drop = sheet(64, 64, true);
    ball(pen(drop), 32, 32, 32, [[0, 'rgba(255,255,255,.62)'], [0.45, 'rgba(255,255,255,.34)'], [1, 'rgba(255,255,255,0)']]);
    const f = soften(field(w, h, k => {
      k.setTransform(m);
      k.globalCompositeOperation = 'lighter';
      lumps.forEach(([x, y, r]) => k.drawImage(drop, x - r * 1.9, y - r * 1.5, r * 3.8, r * 3));
    }), w, h, 2);
    const wide = soften(f, w, h, 9);
    const snow = paint(w, h, (x, y, i) => {
      P.a = 0;
      const v = f[i];
      if (v < 0.24 || x < 2 || y < 2 || x > w - 3 || y > h - 3) return;
      const nx = (f[i - 2] - f[i + 2]) * 5 + (wide[i - 2] - wide[i + 2]) * 9 + (noise(x * 0.21, y * 0.21, 81) - 0.5) * 0.34;
      const ny = (f[i - 2 * w] - f[i + 2 * w]) * 5 + (wide[i - 2 * w] - wide[i + 2 * w]) * 9 + (noise(x * 0.21, y * 0.21, 82) - 0.5) * 0.34;
      const k = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const key = Math.max(0, (-0.42 * nx - 0.72 * ny + 0.55) * k); // свет сверху слева
      const low = Math.max(0, (0.3 * nx + 0.8 * ny + 0.1) * k); // тёплый отсвет гирлянд снизу
      const gleam = hash(i, 505) > 0.9965 ? 0.7 * key : 0;
      P.r = 0.05 + 0.66 * key * key + 0.14 * low + gleam;
      P.g = 0.07 + 0.72 * key * key + 0.066 * low + gleam;
      P.b = 0.15 + 0.88 * key * key + 0.03 * low + gleam;
      P.a = step(0.24, 0.4, v);
    });
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    // мягкая тень на иглах под снегом
    const shade = sheet(w, h, true);
    const q = pen(shade);
    q.drawImage(snow, 0, 0);
    q.globalCompositeOperation = 'source-in';
    q.fillStyle = 'rgba(1,5,10,.5)';
    q.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-atop';
    g.drawImage(shade, 5, 13);
    g.globalCompositeOperation = 'source-over';
    g.drawImage(snow, 0, 0);
    g.restore();
    snow.width = snow.height = shade.width = shade.height = drop.width = drop.height = 1;
  }

  // набор веток: боковые и смотрящие на нас, на свету и в глубине
  function buildSprigs() {
    const make = (w, h, seed, list, nl) => {
      const c = sheet(w, h);
      spray(pen(c), seed, list, nl, 2.7, 3.4, true);
      const dark = sheet(w, h);
      const g = pen(dark);
      g.drawImage(c, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(2,8,10,.6)';
      g.fillRect(0, 0, w, h);
      return [c, dark];
    };
    const side = [1, 2, 3].map(i => {
      const d = dice(300 + i);
      return make(1040, 620, 310 + i, shoots(d, 30, 290, 960, 350 + i * 8, -34, 15, 300, 0.78), 47);
    });
    const front = [1, 2].map(i => {
      const d = dice(330 + i);
      const list = [];
      for (let j = 0; j < 9; j++) {
        const a = PI / 2 + ((j * 5) % 9 - 4) * 0.27 + d(-0.08, 0.08);
        const l = d(330, 420) * (1 - 0.28 * Math.abs(Math.cos(a)));
        shoots(d, 400 + Math.cos(a) * 20, 60, 400 + Math.cos(a) * l, 60 + Math.sin(a) * l, -10, 6, 130, 0.72).forEach(q => list.push(q));
      }
      return make(800, 560, 340 + i, list, 45);
    });
    return { side, front };
  }
  function stamp(g, b, i) {
    const T = S.tree;
    const dark = b.depth < 0.12 ? 1 : 0;
    const steep = Math.abs(b.y1 - b.y0) > Math.abs(b.x1 - b.x0) * 0.95;
    g.save();
    g.translate(b.x0, b.y0);
    if (steep) {
      const img = T.sprigs.front[i % 2][dark];
      const k = (b.len * 1.5) / 400;
      g.rotate(clamp((b.x0 - b.x1) / b.len, -0.6, 0.6) * 0.8);
      g.scale(k * (i & 2 ? -1 : 1) * 1.05, k);
      g.drawImage(img, -400, -90);
    } else {
      const img = T.sprigs.side[i % 3][dark];
      const m = b.x1 < b.x0 ? -1 : 1;
      const k = b.len / 900;
      g.scale(m, 1);
      g.rotate(Math.atan2(b.y1 - b.y0, Math.abs(b.x1 - b.x0)) - 0.07);
      g.scale(k * 1.08, k * 1.08);
      g.drawImage(img, -30, -290);
    }
    g.restore();
  }

  // геометрия веток: снизу вверх, в ярусе — от дальних к ближним
  function treeBoughs() {
    const out = [];
    const T = 16;
    for (let i = 0; i < T; i++) {
      const u = i / (T - 1);
      const d = dice(7000 + i);
      const y = mix(FOOT - 17, TOP + 9, Math.pow(u, 0.93));
      const r = mix(90, 8, Math.pow(u, 0.88));
      const n = 13 - Math.floor(u * 6);
      const tier = [];
      for (let j = 0; j < n; j++) {
        const a = mix(-1.75, 1.75, (j + d(0.2, 0.8)) / n);
        const depth = Math.cos(a);
        const l = r * d(0.88, 1.1);
        const x1 = TX + Math.sin(a) * l;
        const y1 = y + l * (0.13 + 0.3 * Math.max(0, depth)) + d(-1.5, 1.5);
        const x0 = TX + Math.sin(a) * l * 0.1;
        const y0 = y - l * 0.1;
        tier.push({ x0, y0, x1, y1, len: Math.max(r * 0.42, Math.hypot(x1 - x0, y1 - y0)), depth });
      }
      tier.sort((p, q) => p.depth - q.depth);
      out.push(...tier);
    }
    return out;
  }
  const HERO = { x: HOME.x - 0.6, y: HOME.y - HOOK * HOME.R - 0.3 }; // кончик ветки, где висят часы

  // стеклянный шарик: простой, но с настоящим бликом
  function bauble(col, n) {
    const R = n / 2 - 2;
    const f = frame(2.3, 1.2, 0.34, 0.24);
    return paint(n, n, (px, py) => {
      const x = (px + 0.5 - n / 2) / R;
      const y = (n / 2 - py - 0.5) / R;
      const q = x * x + y * y;
      P.a = 0;
      if (q > 1) return;
      const z = Math.sqrt(1 - q);
      env(2 * z * x, 2 * z * y, 2 * z * z - 1, 0.02);
      const w = pane(2 * z * x, 2 * z * y, 2 * z * z - 1, f, 0.03) * 2.2;
      const g1 = 0.7 * Math.exp(4 * (x * 0.5 - y * 0.6 + z * 0.62 - 1));
      const l = 0.05 + g1 + (E.r + E.g) * 0.42 + w * 0.5;
      const e = 0.06 + 0.9 * Math.pow(1 - z, 5);
      P.r = l * col[0] + (E.r + w) * e;
      P.g = l * col[1] + (E.g + w * 0.8) * e;
      P.b = l * col[2] + (E.b + w * 0.55) * e;
      P.a = clamp((1 - Math.sqrt(q)) * R, 0, 1);
    });
  }

  function treeDecor() {
    const d = dice(6060);
    const lights = [];
    const balls = [];
    const edge = y => 88 * Math.pow(clamp((y - TOP) / (FOOT - 8 - TOP), 0, 1), 0.94);
    // огни идут по спирали
    for (let i = 0; i < 210; i++) {
      const k = Math.pow((i + 0.5) / 210, 0.62);
      const y = mix(TOP + 12, FOOT - 12, k);
      const a = i * 0.41 + k * 3;
      if (Math.cos(a) < -0.12) continue;
      lights.push({ x: TX + Math.sin(a) * edge(y) * 0.95, y: y + Math.cos(a) * 7 + d(-2, 2), c: [0, 0, 1, 2, 0][(hash(i, 91) * 5) | 0], f: d(0, TAU), v: d(0.7, 1.7) });
    }
    for (let i = 0; i < 74; i++) {
      const k = Math.pow(d(), 0.6);
      const y = mix(TOP + 20, FOOT - 10, k);
      const a = d(-1.35, 1.35);
      const x = TX + Math.sin(a) * edge(y) * 0.92;
      if (Math.hypot(x - HOME.x, y - HOME.y) < 13) continue;
      balls.push({ x, y: y + Math.cos(a) * 9, r: d(2.1, 3.7), k: (d() * 4) | 0 });
    }
    return { lights, balls };
  }

  function drawTree(g, box) {
    const T = S.tree;
    const out = (x, y, m) => box && (x < box[0] - m || x > box[2] + m || y < box[1] - m || y > box[3] + m);
    g.imageSmoothingQuality = 'high';
    if (!box) {
      g.fillStyle = '#17100f';
      g.fillRect(TX - 5, FOOT - 24, 10, 26);
    }
    // тёмная масса внутри кроны
    g.fillStyle = 'rgba(2,8,9,.97)';
    g.beginPath();
    g.moveTo(TX, TOP + 6);
    g.quadraticCurveTo(TX + 30, 540, TX + 62, FOOT - 14);
    g.quadraticCurveTo(TX, FOOT + 2, TX - 62, FOOT - 14);
    g.quadraticCurveTo(TX - 30, 540, TX, TOP + 6);
    g.fill();
    T.boughs.forEach((b, i) => {
      if (!out((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, b.len)) stamp(g, b, i);
    });
    // огни освещают иглы вокруг себя, но не воздух за веткой
    const c = g.canvas;
    const keep = sheet(c.width, c.height, true);
    pen(keep).drawImage(c, 0, 0);
    g.save();
    g.globalCompositeOperation = 'color-dodge';
    T.decor.lights.forEach(l => {
      if (out(l.x, l.y, 14)) return;
      ball(g, l.x, l.y, 9.5, [[0, css(WARM[l.c], 0.5)], [0.3, css(WARM[l.c], 0.22)], [0.65, css(WARM[l.c], 0.06)], [1, css(WARM[l.c], 0)]]);
    });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(keep, 0, 0);
    g.restore();
    keep.width = keep.height = 1;
    T.decor.balls.forEach(b => {
      if (out(b.x, b.y, 8)) return;
      g.fillStyle = 'rgba(0,4,6,.4)';
      g.beginPath();
      g.arc(b.x + b.r * 0.3, b.y + b.r * 0.4, b.r * 1.06, 0, TAU);
      g.fill();
      g.strokeStyle = 'rgba(214,170,90,.8)';
      g.lineWidth = b.r * 0.06;
      g.beginPath();
      g.moveTo(b.x, b.y - b.r);
      g.lineTo(b.x + b.r * 0.1, b.y - b.r * 2);
      g.stroke();
      g.fillStyle = '#c8913c';
      g.fillRect(b.x - b.r * 0.2, b.y - b.r * 1.24, b.r * 0.4, b.r * 0.32);
      g.drawImage(T.balls[b.k], b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    });
  }

  // кончик ветки, на котором висят часы: виден крупно, поэтому нарисован отдельно
  function drawHero(g, near) {
    const d = dice(777);
    const list = shoots(d, HERO.x + 34, HERO.y - 8.5, HERO.x, HERO.y, 2.6, 11, 11, 0.7);
    spray(g, 778, list, 2.7, 0.13, 0.125, near ? 'near' : true);
  }

  function buildTree() {
    const T = (S.tree = { boughs: treeBoughs(), decor: treeDecor(), sprigs: buildSprigs() });
    T.balls = [[1, 0.5, 0.1], [1, 0.03, 0.06], [0.95, 0.72, 0.42], [0.06, 0.62, 0.34]].map(c => bauble(c, 128));
    // дерево целиком
    T.far = plane(0, TX - 116, TOP - 22, 232, FOOT - TOP + 34, 4.4, g => {
      drawTree(g);
      drawHero(g);
    });
    // ветки вокруг часов
    const x = HOME.x - 26;
    const y = HOME.y - 50;
    T.mid = plane(0.004, x, y, 92, 92, 13, g => drawTree(g, [x, y, x + 92, y + 92]));
    T.blur = haze(T.mid.img, 6, 5);
    const g = pen(T.blur);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(3,14,13,.5)';
    g.fillRect(0, 0, T.blur.width, T.blur.height);
    T.near = plane(0, HERO.x - 5, HERO.y - 24, 40, 38, 26, g => drawHero(g, true));
    // заготовки веток больше не нужны
    T.sprigs.side.concat(T.sprigs.front).forEach(p => p.forEach(c => { c.width = c.height = 1; }));
    // звезда-солнце на макушке
    T.star = paint(160, 160, (px, py) => {
      const x = (px - 79.5) / 74;
      const y = (79.5 - py) / 74;
      const r = Math.hypot(x, y);
      const a = Math.atan2(y, x);
      const w = Math.abs(((a / TAU) * 8 + 8.5) % 1 - 0.5) * 2; // 0 на луче
      const long = Math.abs(((a / TAU) * 4 + 8.5) % 1 - 0.5) * 2 < 0.25 ? 1 : 0.7;
      const lim = long * (1 - w) * 0.98 + 0.3 * w;
      P.a = 0;
      if (r > lim) return;
      const side = ((a / TAU) * 8 + 8) % 1 < 0.5 ? 1 : -1;
      const b = a + (side * PI) / 2;
      metal(Math.cos(b) * 0.55 + x * 0.3, Math.sin(b) * 0.55 + y * 0.3, 0.8, 0.08, GOLD, 1.6);
      P.r += 0.5 * (1 - r) + 0.12;
      P.g += 0.24 * (1 - r) + 0.05;
      P.b += 0.05 * (1 - r) + 0.008;
      P.a = clamp((lim - r) * 40, 0, 1);
    });
  }

  /* ───────────── Камера ─────────────
     Одна настоящая камера: отъезжает от часов и сдвигается вбок. План на
     глубине c (в долях итогового расстояния до ёлки) получает свой масштаб
     и сдвиг, поэтому параллакс честный. */

  const VX = 800; // точка схода: взгляд на горизонт
  const VY = 640;
  const PULL = [4.22, 9.75];

  function camera(t) {
    let x;
    let y;
    let R;
    if (t < PULL[0]) {
      const k = smooth(span(t, 0, 3.9));
      x = mix(1336, 1226, k);
      y = mix(446, 440, k);
      R = mix(500, 345, k);
    } else {
      const u = span(t, PULL[0], PULL[1]);
      // разгон короткий, торможение долгое
      const e = smoother(Math.pow(u, 0.86));
      const w = Math.pow(e, 1.7);
      x = mix(1226, HOME.x, w);
      y = mix(440, HOME.y, w);
      R = Math.exp(mix(Math.log(345), Math.log(HOME.R), e));
    }
    // после отъезда камера дышит: медленный проход вдоль набережной
    const g = ease(t, 7.6, 15);
    const drift = g * (13 * Math.sin((t - 9) * 0.17) + 5 * Math.sin((t - 9) * 0.071 + 1));
    // к финалу кран медленно поднимается, большой залп отдаётся лёгким толчком
    const lift = ease(t, 22.6, 28);
    const hit = Math.max(0, t - BIG.t - 0.32);
    const kick = 2.6 * Math.exp(-2.4 * hit) * Math.sin(9.5 * hit);
    const s = (R / HOME.R) * (1 + 0.012 * g * Math.sin((t - 9) * 0.13) + 0.014 * lift);
    return {
      s,
      ax: (x - VX) / (R / HOME.R) - (HOME.x - VX) + drift,
      ay: (y - VY) / (R / HOME.R) - (HOME.y - VY) - g * 1.2 * Math.sin((t - 9) * 0.11) + 5 * lift + kick,
      k: 1,
      x: 0,
      y: 0,
      on: true
    };
  }
  // проекция плана: экран = мир · k + (x, y)
  function look(cam, c) {
    const far = c + 1 / cam.s;
    cam.on = far > 0.002;
    if (!cam.on) return cam;
    const f = 1 / (1 + c);
    cam.k = (c + 1) / far;
    cam.x = VX + (cam.ax * f - VX) * cam.k;
    cam.y = VY + (cam.ay * f - VY) * cam.k;
    return cam;
  }
  function put(g, cam, p, img) {
    look(cam, p.c);
    if (!cam.on) return;
    const x = p.x * cam.k + cam.x;
    const y = p.y * cam.k + cam.y;
    const w = p.w * cam.k;
    const h = p.h * cam.k;
    if (x < W && y < H && x + w > 0 && y + h > 0) g.drawImage(img || p.img, x, y, w, h);
  }

  // волна света расходится от ёлки с каждым ударом
  const WAVE = [0, 46, 84, 130, 190, 262, 350, 460, 590, 740, 920, 1140, 2300];
  function reach(t) {
    if (t <= STRIKE) return 0;
    const x = (t - STRIKE) / BEAT;
    const n = Math.min(STRIKES, Math.floor(x) + 1);
    const k = n === STRIKES ? clamp((x - 11) / 1.6, 0, 1) : clamp(x - n + 1, 0, 1);
    return mix(WAVE[n - 1], WAVE[n], outCubic(k));
  }

  /* ───────────── Река Есіль ───────────── */

  const RIVER = H - WATER;
  function buildWater() {
    // гребни волн: вытянутая рябь, ближе к зрителю крупнее; бесшовная по x
    const w = W + 1024;
    const make = (seed, amp) => {
      const c = sheet(w, RIVER);
      const g = pen(c);
      const img = g.createImageData(w, RIVER);
      const lattice = (x, y, per, s) => {
        const i = Math.floor(x);
        const j = Math.floor(y);
        const u = smooth(x - i);
        const v = smooth(y - j);
        const at = (a, b) => hash((((a % per) + per) % per) + s * 991, b);
        return mix(mix(at(i, j), at(i + 1, j), u), mix(at(i, j + 1), at(i + 1, j + 1), u), v);
      };
      for (let y = 0, o = 0; y < RIVER; y++) {
        const z = 26 * Math.log(1 + y * 0.085); // строки сгущаются к горизонту
        for (let x = 0; x < w; x++, o += 4) {
          const q = y / RIVER;
          const f = q < 0.33 ? 1 : 1 - ease(q, 0.33, 0.8) * 0.5;
          const u = x / 1024;
          const a = lattice(u * 46, z * 1.05, 46, seed);
          const b = lattice(u * 20, z * 0.62 + 40, 20, seed + 1);
          const e = lattice(u * 96, z * 2.1 + 90, 96, seed + 2);
          const v = clamp((a * 0.5 * f + b * 0.34 + e * 0.24 * f) * 1.9 - 0.42, 0, 1);
          img.data[o] = 2;
          img.data[o + 1] = 4;
          img.data[o + 2] = 14;
          img.data[o + 3] = 255 * amp * (1 - smooth(v));
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    };
    S.ripA = make(31, 0.8);
    S.ripB = make(57, 0.62);
    S.mirror = sheet(W / 2, 336);
    S.smear = sheet(W / 4, 42);
  }

  function drawWater(g, t, yw, show, orb0) {
    if (yw >= H) return;
    const top = Math.max(0, yw - 672);
    // копия сцены над водой: чёткая и сильно смазанная по вертикали
    const m = pen(S.mirror);
    m.globalCompositeOperation = 'copy';
    m.drawImage(S.canvas, 0, top, W, yw - top, 0, 0, W / 2, 336);
    // вода темнее неба и теплит жёлтое: без этого золото в синеве зеленеет
    m.globalCompositeOperation = 'multiply';
    m.fillStyle = 'rgb(236,186,196)';
    m.fillRect(0, 0, W / 2, 336);
    if (orb0 && orb0[2] > 0) {
      // отражение шара гуще и оранжевее самого шара
      const x = orb0[0] / 2;
      const y = ((orb0[1] - top) / (yw - top)) * 336;
      const r = 27 * orb0[3];
      ball(m, x, y, r, [[0, 'rgb(255,176,104)'], [0.72, 'rgb(255,182,112)'], [1, '#fff']]);
    }
    const s = pen(S.smear);
    s.globalCompositeOperation = 'copy';
    s.imageSmoothingQuality = 'high';
    s.drawImage(S.mirror, 0, 0, W / 2, 336, 0, 0, W / 4, 42);

    const span0 = yw - top;
    const line = Math.round(yw);
    const deep = H - line;
    const rest = H + 1 - yw; // с запасом: последняя строка закрыта целиком
    g.save();
    g.beginPath();
    g.rect(0, yw, W, rest);
    g.clip();
    g.fillStyle = '#050714';
    g.fillRect(0, yw, W, rest);
    const pass = (src, sw, sh, h, amp, ph, a) => {
      g.globalAlpha = a;
      for (let y = 0; y < deep; y += h) {
        const d = y + h / 2;
        const wob = Math.sin(d * 0.31 - t * 2.1 + ph) * 0.5 + Math.sin(d * 0.127 + t * 1.3 + ph * 2) * 0.32 + Math.sin(d * 0.71 - t * 3.3) * 0.18;
        const up = rise(d) + wob * (0.6 + d * 0.035);
        const sy = ((span0 - up) / span0) * sh;
        const hh = (h * (1.2 + 0.014 * d) * sh) / span0;
        const dx = wob * amp * (0.7 + d * 0.052);
        g.drawImage(src, 0, clamp(sy, 0, sh - hh), sw, hh, dx - 14, line + y, W + 28, h);
      }
      g.globalAlpha = 1;
    };
    pass(S.smear, W / 4, 42, 4, 0.7, 0.4, 1);
    pass(S.mirror, W / 2, 336, 2, 1.5, 1.7, 0.52);
    // салют ложится на воду длинными цветными столбами
    if (show) {
      const rows = composeLake(t, yw, deep);
      g.globalCompositeOperation = 'screen';
      g.drawImage(S.glow.lake.c, 0, 0, S.glow.w2, rows, AIR.x, line, AIR.w, rows * 2);
      g.globalCompositeOperation = 'source-over';
    }
    // золотой шар Байтерека дрожит в воде тёплой дорожкой
    if (orb0 && orb0[2] > 0) {
      const d = 133 * orb0[3];
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const y = d * (0.72 + 0.075 * i);
        const r = (15 + 3 * i) * orb0[3];
        g.globalAlpha = orb0[2] * 0.5 * Math.sin(((i + 1) / 10) * PI);
        g.drawImage(S.aura, orb0[0] - r * 1.7 + Math.sin(t * 2.3 + i * 1.9) * (1.5 + i * 0.5), line + y - r * 0.28, r * 3.4, r * 0.56);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
    // рябь дробит отражения на блики
    const k = Math.max(1, rest / RIVER);
    for (const [img, v] of [[S.ripA, 13], [S.ripB, -21]]) {
      g.drawImage(img, (((t * v) % 1024) + 1024) % 1024, 0, W, RIVER, 0, yw, W, RIVER * k);
    }
    g.fillStyle = ramp(g, 0, yw, 0, yw + RIVER, [[0, 'rgba(4,5,16,.18)'], [0.1, 'rgba(4,5,16,0)'], [0.6, 'rgba(4,5,18,.1)'], [1, 'rgba(3,4,12,.5)']]);
    g.fillRect(0, yw, W, rest);
    g.restore();
  }

  /* ───────────── Световая плёнка ─────────────
     Огни складываются в буфере с запасом яркости и проявляются мягкой
     кривой: самое плотное место салюта — тёплое золото, а не белое пятно,
     и оттенок не плывёт. Сияние, свет на дыме и отражения берутся оттуда же. */

  const PEAK = [255, 216, 150]; // ярче этого салют не бывает
  const HALO = [255, 200, 138]; // предел мягкого сияния
  const LAKE = [255, 160, 74]; // то же в тёмной воде: теплее, иначе золото сереет
  const SOFT = 1024; // шагов кривой на единицу яркости
  const TONE = [PEAK, HALO, LAKE].map(p => p.map(top => {
    const a = new Float32Array(SOFT * 8);
    for (let i = 0; i < a.length; i++) a[i] = top * (1 - Math.exp((-i / SOFT) * 1.5));
    return a;
  }));
  const BYTES = TONE[0].map(a => Uint8Array.from(a, v => v + 0.5));
  const LAST = SOFT * 8 - 1;
  const BLACK = 0xff000000;
  // цвет → числа плёнки: слабый огонь выходит ровно того оттенка, который задан
  const ink = c => [c[0] / PEAK[0], c[1] / PEAK[1], c[2] / PEAK[2]];

  function filmOf(x, y, w, h) {
    const c = sheet(w, h);
    const g = c.getContext('2d', { willReadFrequently: true });
    const img = g.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer);
    px.fill(BLACK);
    g.putImageData(img, 0, 0);
    const cols = Math.ceil(w / 16);
    const tiles = cols * Math.ceil(h / 16);
    // lit и was — плитки 16×16, засвеченные сейчас и кадром раньше
    return { x, y, w, h, c, g, img, px, cols, buf: new Float32Array(w * h * 3), lit: new Uint8Array(tiles), was: new Uint8Array(tiles) };
  }

  // искрение: редкие яркие крупинки среди ровного свечения
  const GRIT = Float32Array.from({ length: 2048 }, (_, i) => 0.42 + 2.3 * Math.pow(hash(i, 8080), 3));

  // мазок света от хвоста к голове: w — полуширина, A и B — цвет, e — яркость концов;
  // n0…n1 — номера крупинок вдоль мазка, h — сдвиг их мерцания
  function streak(F, x0, y0, x1, y1, w0, w1, A, B, e0, e1, n0, n1, h) {
    x0 -= F.x;
    x1 -= F.x;
    y0 -= F.y;
    y1 -= F.y;
    const flat = Math.abs(x1 - x0) > Math.abs(y1 - y0);
    let a0 = flat ? x0 : y0;
    let a1 = flat ? x1 : y1;
    let b0 = flat ? y0 : x0;
    let b1 = flat ? y1 : x1;
    if (a0 > a1) {
      let q = a0;
      a0 = a1;
      a1 = q;
      q = b0;
      b0 = b1;
      b1 = q;
      q = w0;
      w0 = w1;
      w1 = q;
      q = A;
      A = B;
      B = q;
      q = e0;
      e0 = e1;
      e1 = q;
      q = n0;
      n0 = n1;
      n1 = q;
    }
    const n = a1 - a0;
    if (n < 0.01) return;
    const slope = (b1 - b0) / n;
    const lean = Math.sqrt(1 + slope * slope);
    const from = Math.max(0, Math.ceil(a0));
    const to = Math.min(flat ? F.w : F.h, Math.ceil(a1));
    const last = (flat ? F.h : F.w) - 1;
    const sa = flat ? 3 : F.w * 3;
    const sb = flat ? F.w * 3 : 3;
    const { buf, lit, cols } = F;
    const ta = flat ? 1 : cols;
    const tb = flat ? cols : 1;
    const dr = B[0] - A[0];
    const dg = B[1] - A[1];
    const db = B[2] - A[2];
    for (let a = from; a < to; a++) {
      const u = (a - a0) / n;
      const hw = (w0 + (w1 - w0) * u) * lean;
      const m = b0 + (a - a0) * slope;
      let lo = m - hw;
      let hi = m + hw;
      if (hi < 0 || lo > last) continue;
      lo = lo < 0 ? 0 : (lo | 0) + 1;
      hi = hi > last ? last : hi | 0;
      let e = e0 + (e1 - e0) * u;
      if (h !== undefined) {
        const c = n0 + (n1 - n0) * u;
        e *= GRIT[c & 2047] * (0.6 + 0.45 * GRIT[(c * 0.7 + h) & 2047]);
      }
      const r = (A[0] + dr * u) * e;
      const g = (A[1] + dg * u) * e;
      const b = (A[2] + db * u) * e;
      const inv = 1 / hw;
      lit[(a >> 4) * ta + (lo >> 4) * tb] = lit[(a >> 4) * ta + (hi >> 4) * tb] = 1;
      for (let j = lo, o = a * sa + lo * sb; j <= hi; j++, o += sb) {
        const q = (j - m) * inv;
        const k = 1 - q * q;
        const v = k * k;
        buf[o] += r * v;
        buf[o + 1] += g * v;
        buf[o + 2] += b * v;
      }
    }
  }
  // мягкая точка радиуса r
  function dot(F, x, y, r, C, e) {
    x -= F.x;
    y -= F.y;
    const x0 = Math.max(0, Math.ceil(x - r));
    const x1 = Math.min(F.w - 1, Math.floor(x + r));
    const y0 = Math.max(0, Math.ceil(y - r));
    const y1 = Math.min(F.h - 1, Math.floor(y + r));
    if (x0 > x1 || y0 > y1) return;
    const k = 1 / (r * r);
    const R = C[0] * e;
    const G = C[1] * e;
    const B = C[2] * e;
    const { buf, lit, cols } = F;
    for (let j = y0 >> 4; j <= y1 >> 4; j++) for (let i = x0 >> 4; i <= x1 >> 4; i++) lit[j * cols + i] = 1;
    for (let j = y0; j <= y1; j++) {
      const v = 1 - (j - y) * (j - y) * k;
      for (let i = x0, o = (j * F.w + x0) * 3; i <= x1; i++, o += 3) {
        let q = v - (i - x) * (i - x) * k;
        if (q <= 0) continue;
        q *= q;
        buf[o] += R * q;
        buf[o + 1] += G * q;
        buf[o + 2] += B * q;
      }
    }
  }

  // проявка: засвеченные плитки → холст, яркость клеток 4×4 → в сияние, и плёнка снова чистая
  function develop(F, low) {
    const [R, G, B] = BYTES;
    const { buf, w, h, px, cols, lit, was } = F;
    const q = low.q;
    const qx = (F.x - AIR.x) / 4;
    const qy = (F.y - AIR.y) / 4;
    let top = h;
    let end = 0;
    let any = false;
    for (let k = 0; k < lit.length; k++) {
      if (!lit[k] && !was[k]) continue;
      if (lit[k]) any = true;
      was[k] = lit[k];
      lit[k] = 0;
      const x0 = (k % cols) * 16;
      const y0 = ((k / cols) | 0) * 16;
      const x1 = Math.min(w, x0 + 16);
      const y1 = Math.min(h, y0 + 16);
      if (y0 < top) top = y0;
      if (y1 > end) end = y1;
      for (let y = y0; y < y1; y++) {
        let p = (((y >> 2) + qy) * low.w + qx + (x0 >> 2)) * 3;
        for (let x = x0, o = y * w + x0, i = o * 3; x < x1; x += 4, p += 3) {
          let sr = 0;
          let sg = 0;
          let sb = 0;
          for (let n = 0; n < 4; n++, o++, i += 3) {
            const g = buf[i + 1];
            if (g === 0) {
              px[o] = BLACK;
              continue;
            }
            const r = buf[i];
            const b = buf[i + 2];
            buf[i] = buf[i + 1] = buf[i + 2] = 0;
            const ir = (r * SOFT) | 0;
            const ig = (g * SOFT) | 0;
            const ib = (b * SOFT) | 0;
            px[o] = BLACK | (B[ib > LAST ? LAST : ib] << 16) | (G[ig > LAST ? LAST : ig] << 8) | R[ir > LAST ? LAST : ir];
            sr += r > 3 ? 3 : r;
            sg += g > 3 ? 3 : g;
            sb += b > 3 ? 3 : b;
          }
          if (sg > 0) {
            q[p] += sr;
            q[p + 1] += sg;
            q[p + 2] += sb;
          }
        }
      }
    }
    if (end > top) F.g.putImageData(F.img, 0, 0, 0, top, w, end - top);
    return any;
  }

  /* ── Сияние, карта света, дым и отражение в реке ──
     Мягкое считается на грубой сетке 8×8 и плавно растягивается. */

  function buildGlow() {
    const w = AIR.w / 4;
    const h = AIR.h / 4;
    const w2 = w / 2;
    const h2 = h / 2;
    const f = n => new Float32Array(n);
    const G = { w, h, w2, h2, q: f(w * h * 3), tmp: f(w * h * 3), row: new Float64Array(w * 3), up: f(w * h2 * 3), sum: f(w2 * (h2 + 1) * 3), calm: f(w * h), grain: f(w * h) };
    ['near', 'wide', 'lamp', 'soft'].forEach(k => { G[k] = f(w2 * h2 * 3); });
    G.fume = f(w2 * h2);
    const board = (a, b) => {
      const c = sheet(a, b);
      const g = c.getContext('2d', { willReadFrequently: true });
      const img = g.createImageData(a, b);
      return { c, g, img, px: new Uint32Array(img.data.buffer) };
    };
    G.halo = board(w, h);
    G.lake = board(w2, 128);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        G.calm[i] = Math.pow(step(AIR.x, 1050, x * 4 + 2 + AIR.x), 1.4) * SOFT; // к месту тоста сияние сходит на нет
        G.grain[i] = hash(i, 4141); // прячет ступеньки градиента
      }
    }
    // форма зарева по квадрату расстояния
    G.fall = Float32Array.from({ length: 257 }, (_, i) => Math.pow(1 - i / 256, 2) / (1 + (8 * i) / 256));
    S.glow = G;
  }
  // скользящее среднее по строкам, потом по столбцам, три канала
  function smear(a, tmp, w, h, r) {
    const k = 1 / (2 * r + 1);
    const n = w * 3;
    const q = r * 3;
    for (let y = 0; y < h; y++) {
      const o = y * n;
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let i = c; i <= q + c; i += 3) v += a[o + i];
        for (let i = c; i < n; i += 3) {
          tmp[o + i] = v * k;
          if (i + q + 3 < n) v += a[o + i + q + 3];
          if (i >= q) v -= a[o + i - q];
        }
      }
    }
    const { row } = S.glow;
    for (let i = 0; i < n; i++) {
      let v = 0;
      for (let y = 0; y <= r; y++) v += tmp[y * n + i];
      row[i] = v;
    }
    for (let y = 0; y < h; y++) {
      const o = y * n;
      const p = y + r + 1 < h ? o + (r + 1) * n : -1;
      const m = y >= r ? o - r * n : -1;
      if (p >= 0 && m >= 0) {
        for (let i = 0; i < n; i++) {
          const v = row[i];
          a[o + i] = v * k;
          row[i] = v + tmp[p + i] - tmp[m + i];
        }
      } else {
        for (let i = 0; i < n; i++) {
          a[o + i] = row[i] * k;
          row[i] += (p >= 0 ? tmp[p + i] : 0) - (m >= 0 ? tmp[m + i] : 0);
        }
      }
    }
  }

  function composeGlow(t, lights) {
    const G = S.glow;
    const { w, h, w2, h2, q, tmp, near, wide, lamp, fume, soft, sum, up } = G;
    for (let y = 0, o = 0; y < h2; y++) {
      for (let x = 0, i = y * 2 * w * 3; x < w2; x++, i += 3) {
        for (let c = 0; c < 3; c++, i++, o++) near[o] = (q[i] + q[i + 3] + q[i + w * 3] + q[i + 3 + w * 3]) * (0.25 / 16);
      }
    }
    smear(q, tmp, w, h, 1);
    smear(near, tmp, w2, h2, 1);
    smear(near, tmp, w2, h2, 2);
    wide.set(near);
    smear(wide, tmp, w2, h2, 6);
    smear(wide, tmp, w2, h2, 6);

    // карта света от разрывов; дымка у горизонта ловит тот же свет
    lamp.fill(0);
    const shine = (x, y, rx, ry, C, a) => {
      const X = (V.x + x * V.k - AIR.x) / 8 - 0.5;
      const Y = (V.y + y * V.k) / 8 - 0.5;
      rx = 8 / rx;
      ry = 8 / ry;
      const [r, g, b] = [C[0] * a, C[1] * a, C[2] * a];
      const x0 = Math.max(0, Math.ceil(X - 1 / rx));
      const x1 = Math.min(w2 - 1, Math.floor(X + 1 / rx));
      const y1 = Math.min(h2 - 1, Math.floor(Y + 1 / ry));
      for (let j = Math.max(0, Math.ceil(Y - 1 / ry)); j <= y1; j++) {
        const v = (j - Y) * ry * (j - Y) * ry;
        for (let i = x0, o = (j * w2 + x0) * 3; i <= x1; i++, o += 3) {
          const u = (i - X) * rx;
          const d = v + u * u;
          if (d >= 1) continue;
          const f = G.fall[(d * 256) | 0];
          lamp[o] += r * f;
          lamp[o + 1] += g * f;
          lamp[o + 2] += b * f;
        }
      }
    };
    lights.forEach(([x, y, r, c, a]) => {
      if (a < 0.004) return;
      shine(x, y, r, r, TINT[c].sky, a);
      shine(x, 646, r * 1.5, 84, TINT[c].sky, a * 0.5);
    });

    // дым: клубы ложатся одним каналом плотности
    fume.fill(0);
    S.smoke.forEach(p => {
      const x = t - p.t;
      if (x <= 0 || x > p.L) return;
      const r = (p.r * (0.62 + 0.5 * reachOf(0.6, x))) / 8;
      const a = 0.7 * p.p * (1 - Math.exp(-x * 1.6)) * Math.pow(1 - x / p.L, 1.3);
      if (a < 0.01) return;
      const X = (V.x + (p.x + p.v * x) * V.k - AIR.x) / 8 - 0.5;
      const Y = (V.y + (p.y + p.u * x) * V.k) / 8 - 0.5;
      const co = (Math.cos(p.a + p.w * x) * 32) / r;
      const si = (Math.sin(p.a + p.w * x) * 32) / r;
      const T = S.puff[p.i];
      const x0 = Math.max(0, Math.ceil(X - r));
      const x1 = Math.min(w2 - 1, Math.floor(X + r));
      const y1 = Math.min(h2 - 1, Math.floor(Y + r));
      for (let j = Math.max(0, Math.ceil(Y - r)); j <= y1; j++) {
        for (let i = x0; i <= x1; i++) {
          const u = (32 + (i - X) * co + (j - Y) * si) | 0;
          const v = (32 - (i - X) * si + (j - Y) * co) | 0;
          if (((u | v) & ~63) === 0) fume[j * w2 + i] += T[v * 64 + u] * a;
        }
      }
    });

    // мягкий свет одной суммой; столбцы для воды копятся сверху вниз
    const next = w2 * 3;
    for (let n = 0, o = 0; n < w2 * h2; n++) {
      const s = fume[n];
      for (let c = 0; c < 3; c++, o++) {
        const lit = lamp[o];
        const far = wide[o];
        soft[o] = near[o] * 0.6 + far * 0.75 + lit * 0.27 + s * (0.02 + (lit + far) * 0.75);
        sum[o + next] = sum[o] + near[o] * 3 + far * 2.2 + lit * 0.18;
      }
    }
    for (let y = 0, o = 0; y < h2; y++) {
      for (let x = 0; x < w; x++) {
        const k = x >> 1;
        let i = (y * w2 + k) * 3;
        let j = (y * w2 + clamp(x & 1 ? k + 1 : k - 1, 0, w2 - 1)) * 3;
        for (let c = 0; c < 3; c++) up[o++] = soft[i++] * 0.75 + soft[j++] * 0.25;
      }
    }
    const [R, M, B] = TONE[1];
    const { px } = G.halo;
    for (let y = 0, n = 0, o = 0; y < h; y++) {
      const k = y >> 1;
      let i = k * w * 3;
      let j = clamp(y & 1 ? k + 1 : k - 1, 0, h2 - 1) * w * 3;
      for (let x = 0; x < w; x++, n++, o += 3, i += 3, j += 3) {
        const m = G.calm[n];
        const s = G.grain[n];
        const r = ((q[o] * 0.034 + up[i] * 0.75 + up[j] * 0.25) * m) | 0;
        const g = ((q[o + 1] * 0.034 + up[i + 1] * 0.75 + up[j + 1] * 0.25) * m) | 0;
        const b = ((q[o + 2] * 0.034 + up[i + 2] * 0.75 + up[j + 2] * 0.25) * m) | 0;
        px[n] = BLACK | (((B[b > LAST ? LAST : b] + s) | 0) << 16) | (((M[g > LAST ? LAST : g] + s) | 0) << 8) | ((R[r > LAST ? LAST : r] + s) | 0);
      }
    }
    G.halo.g.putImageData(G.halo.img, 0, 0);
  }

  // салют в реке: те же клетки, перевёрнутые и вытянутые рябью в дорожки
  const rise = d => d * (1.2 + 0.007 * d); // чем ближе к зрителю, тем выше заглядывает отражение
  function composeLake(t, yw, deep) {
    const G = S.glow;
    const { w2, h2, sum, grain } = G;
    const { px, g, img } = G.lake;
    const rows = Math.min(128, Math.ceil(deep / 2) + 1); // лишний ряд уходит за нижний край
    const [R, M, B] = TONE[2];
    for (let y = 0, n = 0; y < rows; y++) {
      const z = y * 2 + 1;
      const wob = Math.sin(z * 0.36 - t * 2.6) * 0.6 + Math.sin(z * 0.151 + t * 1.7) * 0.4;
      const mid = (yw - rise(z) - wob * (2 + z * 0.07)) / 8;
      const r = 0.5 + z * 0.016;
      const b = clamp(mid + r, 1, h2 - 0.01);
      const a = clamp(mid - r, 0, b - 1);
      const a0 = a | 0;
      const b0 = b | 0;
      const fa = a - a0;
      const fb = b - b0;
      const side = wob * (0.2 + z * 0.011);
      const s0 = Math.floor(side);
      const f = side - s0;
      const next = w2 * 3;
      const at = i => (sum[b0 * next + i] * (1 - fb) + sum[(b0 + 1) * next + i] * fb - sum[a0 * next + i] * (1 - fa) - sum[(a0 + 1) * next + i] * fa) / (b - a);
      for (let x = 0; x < w2; x++, n++) {
        const i = clamp(x + s0, 0, w2 - 1) * 3;
        const j = Math.min(i + 3, next - 3);
        const m = step(0, 52, x) * SOFT;
        const s = grain[n];
        const cr = ((at(i) * (1 - f) + at(j) * f) * m) | 0;
        const cg = ((at(i + 1) * (1 - f) + at(j + 1) * f) * m) | 0;
        const cb = ((at(i + 2) * (1 - f) + at(j + 2) * f) * m) | 0;
        px[n] = BLACK | (((B[cb > LAST ? LAST : cb] + s) | 0) << 16) | (((M[cg > LAST ? LAST : cg] + s) | 0) << 8) | ((R[cr > LAST ? LAST : cr] + s) | 0);
      }
    }
    g.putImageData(img, 0, 0, 0, 0, w2, rows);
    return rows;
  }

  /* ───────────── Парк между ёлкой и городом ─────────────
     Виден только на отъезде: заснеженная земля, деревья в огнях, фонари.
     Каждое дерево стоит на своей глубине — они проплывают мимо камеры. */

  // высота земли на глубине c в координатах плана
  const earth = c => VY + (WATER - VY) / (1 + c);

  function frosted(seed, col) {
    const w = 260;
    const h = 240;
    const c = sheet(w, h);
    const g = pen(c);
    const d = dice(seed);
    const tips = [];
    const grow = (x, y, a, l, r) => {
      const ex = x + Math.cos(a) * l;
      const ey = y + Math.sin(a) * l;
      g.strokeStyle = r > 3 ? '#221c2c' : css([[42, 44, 78], [66, 72, 116], [104, 112, 162]][(d() * 3) | 0], 0.9);
      g.lineWidth = r;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo((x + ex) / 2 + d(-0.1, 0.1) * l, (y + ey) / 2, ex, ey);
      g.stroke();
      if (r < 2.2) tips.push([ex, ey]);
      if (r < 0.95) return;
      const n = r > 3 ? 4 : 3;
      for (let i = 0; i < n; i++) grow(ex, ey, a + (i - (n - 1) / 2) * d(0.4, 0.58) + d(-0.12, 0.12), l * d(0.6, 0.76), r * 0.62);
    };
    g.lineCap = 'round';
    grow(w / 2, h - 3, -PI / 2, 60, 6.4);
    g.globalCompositeOperation = 'lighter';
    ball(g, w / 2, h * 0.42, 100, [[0, css(col, 0.1)], [1, css(col, 0)]]);
    tips.forEach(([x, y], i) => {
      if (hash(seed, i) > 0.3) return;
      const r = 1.5 + 0.9 * hash(seed + 1, i);
      ball(g, x, y, r * 3.4, [[0, css(add(col, [70, 60, 50], 1), 1)], [0.2, css(col, 0.85)], [0.45, css(col, 0.2)], [1, css(col, 0)]]);
    });
    return { img: c, soft: haze(c, 5, 5), w, h };
  }

  function buildWood() {
    S.wood = [frosted(21, GLOW.gold), frosted(22, GLOW.cream), frosted(23, GLOW.ice), frosted(24, GLOW.gold)];
    S.mist = sheet(8, 128);
    const g = pen(S.mist);
    g.fillStyle = ramp(g, 0, 0, 0, 128, [[0, 'rgba(120,74,66,0)'], [0.3, 'rgba(124,76,66,.3)'], [0.5, 'rgba(120,74,68,.62)'], [0.7, 'rgba(84,56,66,.34)'], [1, 'rgba(50,40,62,0)']]);
    g.fillRect(0, 0, 8, 128);
  }
  function buildPark() {
    const d = dice(1919);
    const all = [];
    for (let i = 0; i < 74; i++) {
      const c = 0.1 + 1.9 * Math.pow((i + d()) / 74, 1.5);
      const x = d(-160, W + 160);
      if (Math.abs(x - BX) < 74 && c < 1.1) continue; // аллея к Байтереку свободна
      const post = i % 4 === 0;
      all.push({ c, x, post, k: (d() * 4) | 0, h: (post ? 40 : d(34, 50)) / (1 + c), m: d() < 0.5 ? -1 : 1, q: d(), col: [0, 0, 2, 1, 5, 3][(d() * 6) | 0] });
    }
    S.park = all.sort((a, b) => b.c - a.c);
  }

  // земля: у горизонта тёплая дымка, ближе — синий снег
  function drawGround(g, cam, yw) {
    const h = WATER - VY + cam.ay;
    const y = c => VY + h / (c + 1 / cam.s);
    if (y(3) > H) return;
    const last = Math.max(y(0.02), VY + 4);
    const top = VY - 1;
    const stops = [[6, [74, 47, 56]], [2.2, [58, 41, 60]], [1.2, [40, 34, 62]], [0.6, [27, 27, 56]], [0.25, [17, 19, 44]], [0.02, [10, 12, 31]]];
    const soft = Math.min(0.3, 9 / (last - top)); // верх земли тает в дымке: никакой линии горизонта
    g.fillStyle = ramp(g, 0, top, 0, last, [[0, css(stops[0][1], 0)]].concat(stops.map(([c, col]) => [Math.max(soft, clamp((y(c) - top) / (last - top), 0, 1)), css(col)])));
    g.fillRect(0, top, W, Math.min(H, yw + 2) - top);
    // дымка скрывает линию горизонта
    g.globalAlpha = 0.85;
    g.drawImage(S.mist, 0, VY - 46, W, 92 + (y(2.2) - VY));
    g.globalAlpha = 1;
  }
  function drawPark(g, cam, f) {
    S.park.forEach(p => {
      look(cam, p.c);
      if (!cam.on) return;
      const x = p.x * cam.k + cam.x;
      const y = earth(p.c) * cam.k + cam.y;
      const h = p.h * cam.k;
      if (x < -h || x > W + h || y - h > H || h < 2) return;
      const sharp = clamp(f * 1.15 - clamp((h - 220) / 500, 0, 0.6), 0, 1);
      // свет на снегу
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.2 * (0.15 + 0.85 * sharp);
      const q = h * 1.15;
      g.drawImage(S.spot[0], x - q, y - q * 0.17, q * 2, q * 0.34);
      g.globalCompositeOperation = 'source-over';
      if (p.post) {
        g.globalAlpha = 0.9 * sharp;
        g.fillStyle = '#12132a';
        g.fillRect(x - h * 0.018, y - h, h * 0.036, h);
        g.globalCompositeOperation = 'lighter';
        const r = h * 0.3;
        g.globalAlpha = 0.85 * sharp;
        g.drawImage(S.spot[2], x - r, y - h - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over';
      } else {
        const T = S.wood[p.k];
        const w = (h * T.w) / T.h;
        g.save();
        g.translate(x, y);
        g.scale(p.m, 1);
        if (sharp < 1) {
          g.globalAlpha = 1 - sharp * sharp;
          g.drawImage(T.soft, -w / 2, -h, w, h);
        }
        g.globalAlpha = sharp;
        if (sharp > 0) g.drawImage(T.img, -w / 2, -h, w, h);
        g.restore();
      }
      // в расфокусе огни раскрываются в диски
      if (sharp < 0.98) {
        g.globalCompositeOperation = 'lighter';
        const b = 1 - sharp;
        const r = (13 + 15 * p.q) * (0.6 + 0.4 * cam.k) * Math.pow(b, 1.1);
        for (let i = 0; i < (p.post ? 1 : 3); i++) {
          const a = p.q * 9 + i * 2.1;
          g.globalAlpha = b * 0.34;
          g.drawImage(S.disc[p.post ? 2 : p.col], x + Math.cos(a) * h * 0.26 * (p.post ? 0 : 1) - r, y - h * (p.post ? 1 : 0.62 + 0.26 * Math.sin(a)) - r, r * 2, r * 2);
        }
        g.globalCompositeOperation = 'source-over';
      }
    });
    g.globalAlpha = 1;
  }

  /* ───────────── Салют ─────────────
     Звезда летит по точной формуле: разлёт с сопротивлением воздуха и
     падение. Хвост — та же формула в прошлом, поэтому перемотка точна. */

  const AIR = { x: 640, y: 0, w: 960, h: 672 }; // окно неба, где идёт показ

  // рождение, расцвет, угасание, отсвет на небе
  const TINT = {
    gold: [[255, 220, 146], [255, 166, 58], [204, 74, 16], [255, 146, 58]],
    cherry: [[255, 150, 130], [240, 26, 62], [122, 6, 32], [244, 36, 92]],
    cream: [[255, 230, 176], [255, 196, 112], [206, 104, 38], [255, 166, 92]]
  };
  Object.keys(TINT).forEach(k => {
    const c = TINT[k];
    TINT[k] = { hot: ink(c[0]), main: ink(c[1]), cold: ink(c[2]), warm: ink(mix3(c[1], c[0], 0.5)), sky: c[3].map((v, i) => v / HALO[i]), rgb: c };
  });
  function mix3(a, b, k) {
    return [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
  }

  // k — сопротивление, g — вес, L — жизнь, tail — длина хвоста в секундах из m звеньев
  const KIND = {
    peony: { k: 2.4, g: 56, L: 2.4, tail: 0.3, m: 1, w: 1.9 },
    mum: { k: 1.9, g: 54, L: 3.1, tail: 1, m: 4, w: 1.7 },
    willow: { k: 1.5, g: 66, L: 5.2, tail: 2.6, m: 8, w: 1.5, strand: true, glitter: 0.09, live: 1.8 },
    crown: { k: 1.3, g: 60, L: 7.8, tail: 3.4, m: 10, w: 1.6, strand: true, glitter: 0.08, live: 2.4 }
  };

  /* Постановка: время, место, радиус, вид, цвет, число звёзд, ступени */
  const SHOW_FIRE = [
    // акт первый: пионы
    [10.5, 1062, 280, 152, 'peony', 'gold', 130, { turn: 'cherry' }],
    [11.05, 1408, 238, 166, 'peony', 'cherry', 120, { two: { at: 0.95, r: 40, c: 'gold', n: 9 } }],
    [11.45, 916, 452, 62, 'peony', 'cream', 60],
    [11.85, 1216, 178, 184, 'peony', 'gold', 130, { two: { at: 1, r: 46, c: 'cherry', n: 9 } }],
    [12.4, 1534, 410, 80, 'peony', 'gold', 74],
    [12.65, 954, 400, 94, 'peony', 'cherry', 82],
    [13.2, 1076, 198, 166, 'peony', 'cherry', 124, { two: { at: 0.9, r: 44, c: 'gold', n: 9 } }],
    [13.55, 1366, 392, 84, 'peony', 'cream', 74],
    // акт второй: хризантемы
    [14.4, 1352, 210, 216, 'mum', 'gold', 140, { core: 'cherry' }],
    [15.1, 1024, 236, 192, 'mum', 'cherry', 128, { core: 'gold' }],
    [15.6, 1532, 430, 66, 'peony', 'cherry', 60],
    [15.95, 1222, 158, 142, 'peony', 'cream', 72, { two: { at: 0.8, r: 62, c: 'gold', n: 4 } }],
    [16.55, 1446, 230, 184, 'peony', 'gold', 126, { two: { at: 1, r: 48, c: 'cherry', n: 9, spark: true } }],
    [16.95, 908, 440, 72, 'peony', 'gold', 66],
    [17.25, 1052, 204, 206, 'mum', 'cream', 132, { core: 'cherry' }],
    [17.75, 1306, 424, 72, 'peony', 'cherry', 66],
    [18.1, 1396, 186, 194, 'peony', 'cherry', 128, { two: { at: 0.95, r: 48, c: 'gold', n: 9, spark: true } }],
    [18.5, 978, 398, 88, 'peony', 'gold', 76],
    // акт третий: ивы
    [19.5, 1014, 214, 186, 'willow', 'gold', 118],
    [20.25, 1450, 184, 200, 'willow', 'cream', 122],
    [20.7, 1170, 424, 70, 'peony', 'cherry', 64],
    [21.1, 1226, 132, 236, 'willow', 'gold', 146],
    [21.6, 1536, 420, 72, 'peony', 'cherry', 66],
    [22.1, 928, 440, 64, 'peony', 'cherry', 60]
  ];
  // после 31-й секунды вдали изредка раскрываются малые залпы: финал живёт, сколько нужно
  const ECHO = { from: 31.4, every: 2.5, list: [[988, 420, 74, 'willow', 'gold', 54], [1424, 404, 70, 'peony', 'cherry', 60], [1110, 444, 62, 'mum', 'cream', 54], [1530, 396, 78, 'willow', 'gold', 56], [906, 452, 56, 'peony', 'cherry', 50], [1336, 430, 66, 'mum', 'gold', 56]] };
  const BIG = { t: 25.95, x: 1216, y: 236, R: 455, up: 1.8 };

  // веера комет с набережной: время, место, наклон, высота, цвет
  const FANS = [];
  (function () {
    const fan = (t, x, list, h, c) => list.forEach((a, i) => FANS.push({ t: t + Math.abs(a) * 0.5, x, a, h: h * (1 - Math.abs(a) * 0.5) * (0.94 + 0.12 * hash(x, i)), c }));
    // от краёв к Байтереку: крайние кометы наклонены внутрь
    [[9.3, 1556, -1], [9.3, 884, 1], [9.56, 1444, -1], [9.56, 990, 1], [9.82, 1336, -1], [9.82, 1096, 1]].forEach(([t, x, m]) => fan(t, x, [-0.06 * m, 0.16 * m, 0.38 * m], 350, 'gold'));
    [[13.7, 1150], [13.7, 1282]].forEach(([t, x], i) => fan(t, x, i ? [0.08, 0.3, 0.52] : [-0.08, -0.3, -0.52], 350, 'cream'));
    [[18.1, 906], [18.26, 1010], [18.42, 1120], [18.58, 1312], [18.74, 1422], [18.9, 1532]].forEach(([t, x]) => fan(t, x, [-0.13, 0.13], 290, 'cherry'));
    [[22.4, 1572], [22.4, 872], [22.65, 1462], [22.65, 970], [22.9, 1352], [22.9, 1080]].forEach(([t, x]) => fan(t, x, [0], 270, 'gold'));
  })();

  /* ── Заряды ── */

  function cloudOf(n, seed, rough) {
    // ровная россыпь по сфере с лёгкой живостью
    const d = dice(seed);
    const f = () => new Float32Array(n);
    const s = { n, x: f(), y: f(), z: f(), l: f(), e: f(), f: f(), w: f(), h: f(), j: f() };
    const turn = d(0, TAU);
    const tilt = d(-0.5, 0.5);
    for (let i = 0; i < n; i++) {
      const z0 = 1 - (2 * (i + 0.5)) / n;
      const r = Math.sqrt(1 - z0 * z0);
      const a = i * 2.39996 + turn;
      const x = r * Math.cos(a) + d(-0.07, 0.07);
      const y0 = r * Math.sin(a) + d(-0.07, 0.07);
      const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt);
      const z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
      const v = d(1 - (rough || 0.08), 1.03) * (1 + z * 0.08);
      s.x[i] = x * v;
      s.y[i] = y * v;
      s.z[i] = 0.72 + 0.28 * z; // ближние крупнее и ярче
      s.l[i] = d(0.8, 1.08);
      s.e[i] = d(0.5, 0.8); // когда остывает
      s.f[i] = d() < 0.35 ? d(0.3, 0.6) : 0.08; // сколько мерцает
      s.w[i] = d(11, 24);
      s.h[i] = d();
      s.j[i] = d();
    }
    return s;
  }

  function buildFire() {
    const load = ([t, x, y, R, kind, c, n, more], i) => {
      const s = Object.assign({ t, x, y, R, kind: KIND[kind], c, set: cloudOf(n, 5000 + i), seed: 5000 + i, wind: 9, p: 0.16 + R / 460 }, more);
      if (s.two) s.sub = cloudOf(s.two.n, 5400 + i, 0.25);
      if (s.core) s.pistil = { R: R * 0.38, set: cloudOf(Math.round(n * 0.4), 5800 + i) };
      s.rise = 0.95 + R / 420;
      s.x0 = x + (hash(i, 60) - 0.5) * 90;
      return s;
    };
    S.fire = SHOW_FIRE.map(load);
    S.echo = ECHO.list.map((q, i) => load([0].concat(q), 100 + i));
    // финальный заряд: две оболочки золота и вишнёвое сердце
    const big = (R, n, c, seed, k) => ({ t: BIG.t, x: BIG.x, y: BIG.y, R, kind: Object.assign({}, KIND.crown, k), c, set: cloudOf(n, seed, 0.12), seed, wind: 5, big: true });
    S.big = [
      big(BIG.R, 290, 'gold', 6101, {}),
      big(BIG.R * 0.68, 140, 'cream', 6102, { L: 6.6, k: 1.4, tail: 2.6, m: 7, w: 1.4 }),
      big(BIG.R * 0.34, 80, 'cherry', 6103, { L: 3.4, k: 1.9, tail: 0.6, m: 2, strand: false, glitter: 0 })
    ];
    S.big[2].dim = 0.5; // вишнёвое сердце только угадывается: салют золотой
    // две плёнки: небо за городом и кометы перед ним
    S.sky2 = filmOf(AIR.x, AIR.y, AIR.w, AIR.h);
    S.near2 = filmOf(840, 240, 760, 432);
    // клуб дыма: рваный край, мягкое нутро
    S.puff = [1, 2, 3].map(k => Float32Array.from({ length: 4096 }, (_, i) => {
      const x = i % 64;
      const y = i >> 6;
      const r = Math.hypot(x - 31.5, y - 31.5) / 32;
      return smooth(clamp((1 - r) * 1.25, 0, 1)) * clamp((fbm(x * 0.082, y * 0.082, 700 + k * 9, 4) - 0.3) * 2, 0, 1);
    }));
    S.smoke = [];
    const puffs = (s, n, k) => {
      const d = dice(s.seed + 77);
      for (let i = 0; i < n; i++) {
        const a = d(0, TAU);
        const r = s.R * d(0.15, 0.82) * k;
        S.smoke.push({ t: s.t + d(0.1, 0.5), x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r * 0.9 + 14, r: s.R * d(0.42, 0.8) * k, L: d(5, 8), v: d(9, 19), u: d(-3, 6), i: (d() * 3) | 0, w: d(-0.1, 0.1), a: d(0, TAU), p: s.big ? 1.4 : 1 });
      }
    };
    S.fire.forEach(s => puffs(s, 9, 1));
    puffs(S.big[0], 34, 0.86);
    buildGlow();
    buildDigits();
  }

  // 0 над местом тоста, 1 там, где идёт показ
  function calm(x, y) {
    if (x > 930) return 1;
    const band = step(70, 200, y) * (1 - step(600, 664, y));
    return step(mix(648, 772, band), mix(840, 925, band), x);
  }
  // за цифрами нити тускнеют, чтобы 2027 читалось сразу
  const plate = (x, y, age) => ease(age, 1.6, 3.2) * step(0, 90, 370 - Math.abs(x - 1216)) * step(0, 70, 165 - Math.abs(y - 210));

  // затухание разлёта и накопленное падение
  const reachOf = (k, x) => 1 - Math.exp(-k * x);
  const dropOf = (k, g, x) => (g / k) * (x - (1 - Math.exp(-k * x)) / k);

  const V = { k: 1, x: 0, y: 0 }; // план салюта на экране
  const NA = new Float32Array(12);
  const NX = new Float32Array(12);
  const NY = new Float32Array(12);

  // разлёт одной оболочки
  function drawStars(F, s, x, K, R, set, c) {
    if (x <= 0 || x > K.L * 1.1) return;
    const m = K.m;
    const len = Math.min(K.tail, x);
    for (let j = 0; j <= m; j++) {
      const back = len * (1 - j / m);
      const q = x - back;
      NA[j] = reachOf(K.k, q) * R * V.k;
      NX[j] = V.x + (s.x + s.wind * q + 5 * back) * V.k;
      NY[j] = V.y + (s.y + dropOf(K.k, K.g, q) + 3 * back + 1.4 * back * back) * V.k;
    }
    // пока звёзды тесно, каждая светит слабее: рождение мягкое, без вспышки
    const open = smooth(clamp(x / 0.12, 0, 1)) * clamp(NA[m] / (set.n * 0.42), 0.09, 1);
    const T0 = TINT[c];
    const T1 = s.turn ? TINT[s.turn] : T0;
    for (let i = 0; i < set.n; i++) {
      const stop = s.two ? s.two.at + set.j[i] * 0.26 : 0;
      if (stop && x > stop + 0.1) continue;
      const a = x / (K.L * set.l[i]);
      if (a >= 1) continue;
      const hx = NX[m] + set.x[i] * NA[m];
      const hy = NY[m] + set.y[i] * NA[m];
      const z = set.z[i];
      let e = open * z * Math.pow(1 - a, 0.7) * calm(hx, hy);
      if (stop) e *= 1 - clamp((x - stop) / 0.1, 0, 1);
      e *= 1 - set.f[i] * (0.5 + 0.5 * Math.sin(x * set.w[i] + i));
      if (s.big) e *= (s.dim || 1) * (1 - 0.55 * plate(hx, hy, x));
      if (e < 0.012) continue;
      // остывание: сначала цвет второй ступени, потом угли
      const T = s.turn && a > set.e[i] - 0.28 ? T1 : T0;
      const late = clamp((a - set.e[i]) / 0.18, 0, 1);
      const w = K.w * (0.55 + 0.6 * z);
      let px = NX[0] + set.x[i] * NA[0];
      let py = NY[0] + set.y[i] * NA[0];
      let pe = 0;
      for (let j = 1; j <= m; j++) {
        const u = j / m;
        const qx = NX[j] + set.x[i] * NA[j];
        const qy = NY[j] + set.y[i] * NA[j];
        const q = e * (K.strand ? 1.25 : 1) * Math.pow(u, K.strand ? 1 : 1.4) * (1 - 0.45 * late);
        // нить искрит: крупинки висят в воздухе там, где родились, и мерцают
        const n1 = (x - len * (1 - u)) * 62 + i * 37;
        streak(F, px, py, qx, qy, w * (0.55 + (0.45 * (j - 1)) / m), w * (0.55 + 0.45 * u), u < 0.6 ? T.cold : T.main, late > 0.5 ? T.cold : T.main, pe, q, n1 - (len / m) * 62, n1, K.strand ? 700 + i * 11 + x * 16 : undefined);
        px = qx;
        py = qy;
        pe = q;
      }
      dot(F, hx, hy, (K.strand ? 1.9 : 2.5) * (0.55 + 0.6 * z), late > 0.5 ? T.main : T.hot, e * (K.strand ? 1.7 : 2.3) * (1 - 0.6 * late));
      dot(F, hx, hy, (K.strand ? 5 : 8) * (0.55 + 0.6 * z), late > 0.5 ? T.cold : T.main, e * 0.3);
    }
  }

  // мерцающая пыль, которую роняют длинные хвосты
  function drawGlitter(F, s, x, K, R, set, c) {
    if (!K.glitter || x <= 0 || x > K.L + K.live) return;
    const D = K.glitter;
    const from = Math.max(5, Math.ceil((x - K.live) / D));
    const to = Math.floor(Math.min(x, K.L) / D);
    const C = TINT[c].warm;
    for (let e = from; e <= to; e++) {
      const te = e * D;
      const age = x - te;
      const A = reachOf(K.k, te) * R * V.k;
      const X = V.x + (s.x + s.wind * te + 5 * age) * V.k;
      const Y = V.y + (s.y + dropOf(K.k, K.g, te) + 4 * age + 6 * age * age) * V.k;
      const dim = 1 - 0.75 * (te / K.L);
      for (let i = e % 2; i < set.n; i += 2) {
        const h = hash(s.seed + i * 131, e);
        const q = (age - h * K.live * 0.62) / (K.live * 0.38);
        if (q <= 0.03 || q >= 0.97) continue;
        const f = Math.sin(q * PI);
        const px = X + set.x[i] * A + (((h * 7919) % 1) - 0.5) * 9;
        const py = Y + set.y[i] * A + (((h * 104729) % 1) - 0.5) * 9;
        let v = f * dim * set.z[i] * calm(px, py);
        if (s.big) v *= 1 - 0.5 * plate(px, py, x);
        if (v > 0.04) dot(F, px, py, 1.1 + 0.9 * f * ((h * 31) % 1), C, 1.5 * v);
      }
    }
  }

  // вторая ступень: каждая звезда раскрывается цветком или крестом, третья — искры
  const CROSS = { x: [1, 0, -1, 0], y: [0, 1, 0, -1] };
  function drawSecond(F, s, x) {
    const two = s.two;
    if (x < two.at || x > two.at + 2.3) return;
    const K = s.kind;
    const cross = two.n === 4;
    const life = cross ? 1.6 : 1.4;
    const back = cross ? 0.3 : 0.15;
    const T = TINT[two.c];
    const shape = cross ? CROSS : s.sub;
    const A = reachOf(K.k, x) * s.R;
    const G = dropOf(K.k, K.g, x);
    const G2 = TINT.gold.hot;
    for (let i = 0; i < s.set.n; i++) {
      const q = x - two.at - s.set.j[i] * 0.26;
      if (q <= 0) continue;
      const cx = V.x + (s.x + s.set.x[i] * A + s.wind * x) * V.k;
      const cy = V.y + (s.y + s.set.y[i] * A + G) * V.k;
      const z = s.set.z[i] * calm(cx, cy);
      if (z < 0.03) continue;
      if (q < life) {
        const q0 = Math.max(0, q - back);
        const r1 = reachOf(3.3, q) * two.r * V.k;
        const r0 = reachOf(3.3, q0) * two.r * V.k;
        const y1 = dropOf(3.3, 52, q) * V.k;
        const y0 = dropOf(3.3, 52, q0) * V.k;
        const co = Math.cos(s.set.h[i] * TAU);
        const si = Math.sin(s.set.h[i] * TAU);
        const a = q / life;
        const e = z * smooth(clamp(q / 0.09, 0, 1)) * Math.pow(1 - a, 0.75);
        const C = a > 0.7 ? T.cold : T.main;
        for (let u = 0; u < two.n; u++) {
          const dx = shape.x[u] * co - shape.y[u] * si;
          const dy = shape.x[u] * si + shape.y[u] * co;
          const bx = cx + dx * r1;
          const by = cy + dy * r1 + y1;
          streak(F, cx + dx * r0, cy + dy * r0 + y0, bx, by, 0.9, cross ? 1.6 : 1.3, T.cold, C, 0, e);
          dot(F, bx, by, cross ? 2 : 1.7, a > 0.6 ? T.main : T.hot, e * 1.7);
          dot(F, bx, by, cross ? 5 : 3.8, C, e * 0.26);
        }
      }
      if (two.spark && q > 0.6) {
        for (let u = 0; u < 7; u++) {
          const h = hash(s.seed + i, u + 7);
          const v = (q - 0.6 - h * 0.8) / 0.26;
          if (v <= 0 || v >= 1) continue;
          const b = hash(i, u) * TAU;
          const r = two.r * V.k * (0.6 + 0.8 * hash(u, i));
          dot(F, cx + Math.cos(b) * r, cy + Math.sin(b) * r + 14 * q, 1.7, G2, Math.sin(v * PI) * z * 2.2);
        }
      }
    }
  }

  // комета: яркая голова, плотный хвост и золотой дождь за ней
  // u — доля пути, late — сколько прошло после его конца
  const TAIL = 8;
  function drawComet(F, seed, x0, y0, x1, y1, bend, u, rise, c, power, late) {
    const T = TINT[c];
    const px = k => {
      const p = 1 - Math.pow(1 - k, 1.9);
      return V.x + (mix(x0, x1, p) + bend * Math.sin(p * PI) + 1.8 * Math.sin(k * 9 + seed)) * V.k;
    };
    const py = k => V.y + mix(y0, y1, 1 - Math.pow(1 - k, 1.9)) * V.k;
    const n = Math.round(120 * power);
    const now = u * rise + late;
    for (let i = 0; i < n; i++) {
      const k = (i + hash(seed, i)) / n;
      const age = now - k * rise;
      if (k > u || age < 0) continue;
      const live = (0.5 + 0.8 * hash(seed + 3, i)) * (0.7 + 0.4 * power);
      if (age > live) continue;
      const f = Math.pow(1 - age / live, 1.2) * (0.72 + 0.28 * Math.sin(age * 30 + i));
      const spread = (hash(seed + 5, i) - 0.5) * 26 * age * power;
      dot(F, px(k) + spread * V.k, py(k) + (20 * age * age + 8 * age) * V.k, (0.9 + 0.8 * f) * Math.sqrt(power) + 0.3, T.warm, 1.5 * f);
    }
    const from = clamp(u - 0.55 + late / rise, 0, 1);
    if (from >= u - 0.01) return;
    const env = smooth(clamp(u * 7, 0, 1)) * (late ? Math.max(0, 1 - late / (0.55 * rise)) : 1);
    let ax = px(from);
    let ay = py(from);
    for (let j = 1; j <= TAIL; j++) {
      const k = mix(from, u, j / TAIL);
      const bx = px(k);
      const by = py(k);
      const a = (j - 1) / TAIL;
      const b = j / TAIL;
      streak(F, ax, ay, bx, by, (0.9 + 1.5 * a) * power + 0.3, (0.9 + 1.5 * b) * power + 0.3, b < 0.5 ? T.cold : T.main, b < 0.8 ? T.main : T.warm, env * 1.35 * Math.pow(a, 1.3), env * 1.35 * Math.pow(b, 1.3), mix(from, u, a) * 150 + seed, k * 150 + seed, 500 + now * 18);
      ax = bx;
      ay = by;
    }
    if (late > 0) return;
    const e = env * smooth(clamp((1 - u) * 9, 0, 1));
    dot(F, ax, ay, 3.4 * power + 0.6, T.hot, e * 3);
    dot(F, ax, ay, 12 * power, T.main, e * 0.42);
    dot(F, ax, ay, 30 * power, T.main, e * 0.07);
  }

  function drawFans(F, t) {
    const rise = 1.3;
    FANS.forEach((f, i) => {
      const x = t - f.t;
      if (x <= 0 || x > rise + 1.6) return;
      const x1 = f.x + Math.tan(f.a) * f.h;
      const y1 = 652 - f.h;
      drawComet(F, 900 + i * 7, f.x, 652, x1, y1, -f.a * 26, Math.min(1, x / rise), rise, f.c, 0.86, Math.max(0, x - rise));
      // на вершине рассыпается горстью искр
      const q = x - rise + 0.05;
      if (q <= 0 || q >= 1.5) return;
      const T = TINT[f.c];
      const p = Math.max(0, q - 0.16);
      const A = reachOf(3, q) * 46;
      const B = reachOf(3, p) * 46;
      const e = Math.min(1, q * 10) * Math.pow(1 - q / 1.5, 0.9);
      const cx = V.x + x1 * V.k;
      const cy = V.y + y1 * V.k;
      for (let j = 0; j < 20; j++) {
        const a = ((j + hash(i, j)) / 20) * TAU;
        const r = 0.4 + 0.7 * hash(j, i);
        const dx = Math.cos(a) * r;
        const dy = Math.sin(a) * r;
        streak(F, cx + dx * B, cy + dy * B + 26 * p * p, cx + dx * A, cy + dy * A + 26 * q * q, 0.9, 1.4, T.cold, T.main, 0, e);
        dot(F, cx + dx * A, cy + dy * A + 26 * q * q, 1.9, T.hot, e * 1.7);
      }
    });
  }

  // какие заряды живы сейчас: постановка, а после неё — дальние залпы по кругу
  function shellsAt(t) {
    if (t < ECHO.from - 2) return S.fire;
    const n = Math.floor((t - ECHO.from) / ECHO.every);
    const out = [];
    for (let i = Math.max(0, n - 2); i <= n + 1; i++) out.push(Object.assign({}, S.echo[i % S.echo.length], { t: ECHO.from + i * ECHO.every }));
    return out;
  }

  // вся огненная картина за городом
  const PISTIL = { k: 2.2, g: 54, L: 2.1, tail: 0.3, m: 1, w: 1.7 };
  function drawFire(F, t, shells) {
    shells.forEach(s => {
      const x = t - s.t;
      if (x < -s.rise || x > 7.2) return;
      if (x < 1.4) drawComet(F, s.seed, s.x0, 648, s.x, s.y, 0, Math.min(1, 1 + x / s.rise), s.rise, s.c, 0.62, Math.max(0, x));
      if (x <= 0) return;
      drawStars(F, s, x, s.kind, s.R, s.set, s.c);
      if (s.two) drawSecond(F, s, x);
      if (s.core) drawStars(F, { x: s.x, y: s.y, wind: s.wind }, x, PISTIL, s.pistil.R, s.pistil.set, s.core);
      drawGlitter(F, s, x, s.kind, s.R, s.set, s.c);
    });
    // финал: одна комета и огромный золотой салют
    const up = t - (BIG.t - BIG.up);
    if (up > 0 && up < BIG.up + 2.6) drawComet(F, 77, BIG.x + 18, 648, BIG.x, BIG.y, 14, Math.min(1, up / BIG.up), BIG.up, 'gold', 1.8, Math.max(0, up - BIG.up));
    const x = t - BIG.t;
    if (x > 0) {
      S.big.forEach(s => {
        drawStars(F, s, x, s.kind, s.R, s.set, s.c);
        drawGlitter(F, s, x, s.kind, s.R, s.set, s.c);
      });
    }
    drawSparks(F, t);
  }

  /* ── Свет разрывов ── */

  // яркость зарева: мягкий вход, спад и долгий остаток
  const glowOf = x => (x <= 0 ? 0 : (1 - Math.exp(-x / 0.11)) * (0.72 * Math.exp(-x / 0.5) + 0.28 * Math.exp(-x / 1.7)));

  // список источников света: место, размах, цвет, сила
  function lightsAt(t, shells) {
    const out = [];
    shells.forEach(s => {
      const x = t - s.t;
      if (x <= 0 || x > 7) return;
      out.push([s.x, s.y + 12 * x, s.R * 2.5 + 70, s.c, s.p * glowOf(x)]);
      if (s.two) out.push([s.x, s.y + 24, s.R * 2.3 + 70, s.two.c, s.p * 0.85 * glowOf(x - s.two.at)]);
    });
    FANS.forEach(f => {
      const x = t - f.t;
      if (x <= 0 || x > 1.7) return;
      out.push([f.x + Math.tan(f.a) * f.h * 0.5, 652 - f.h * Math.min(1, x), 210, f.c, 0.13 * Math.sin((x / 1.7) * PI)]);
    });
    const up = span(t, BIG.t - BIG.up, BIG.t);
    if (up > 0 && up < 1) out.push([BIG.x, mix(648, BIG.y, 1 - Math.pow(1 - up, 1.9)), 300, 'gold', 0.3 * Math.sin(up * PI * 0.94)]);
    const x = t - BIG.t;
    if (x > 0) {
      const long = (1 - Math.exp(-x / 0.2)) * (0.45 * Math.exp(-x / 0.9) + 0.55 * Math.exp(-x / 5.5));
      out.push([BIG.x, BIG.y + 24 * x, 1000, 'gold', 0.72 * long], [BIG.x, BIG.y, 480, 'gold', 0.4 * long]);
    }
    const n = ease(t, 27.4, 29.4);
    if (n > 0) out.push([1216, 208, 470, 'gold', 0.17 * n * (1 + 0.05 * Math.sin(t * 1.7))]);
    return out;
  }

  // небо: огни, проявка, сияние; возвращает источники света
  function drawShow(g, cam, t) {
    const shells = shellsAt(t);
    const list = lightsAt(t, shells);
    S.glow.q.fill(0);
    look(cam, 3);
    V.k = cam.k;
    V.x = cam.x;
    V.y = cam.y;
    drawFire(S.sky2, t, shells);
    develop(S.sky2, S.glow);
    // кометы с набережной снимаются на вторую плёнку, но светят в то же сияние
    look(cam, 0);
    V.k = cam.k;
    V.x = cam.x;
    V.y = cam.y;
    drawFans(S.near2, t);
    S.near2.on = develop(S.near2, S.glow);
    look(cam, 3);
    V.k = cam.k;
    V.x = cam.x;
    V.y = cam.y;
    addDigits(S.glow, t);
    composeGlow(t, list);

    g.globalCompositeOperation = 'screen';
    g.drawImage(S.glow.halo.c, AIR.x, AIR.y, AIR.w, AIR.h);
    g.drawImage(S.sky2.c, AIR.x, AIR.y);
    drawDigits(g, t);
    g.globalCompositeOperation = 'source-over';
    return list;
  }

  // кромки крыш, снега и веток, которые ловят свет салюта
  function rimOf(p, y0, y1) {
    // только правая часть: к месту тоста свет не доходит
    const x = Math.max(p.x, 640);
    const w = Math.round(p.x + p.w - x);
    const h = Math.round(p.h);
    const base = sheet(w, h, true);
    const g = pen(base);
    g.imageSmoothingQuality = 'high';
    g.drawImage(p.img, p.x - x, 0, p.w, h);
    g.globalCompositeOperation = 'destination-out';
    g.globalAlpha = 0.86;
    g.drawImage(p.img, p.x - x, 1.4, p.w, h);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = ramp(g, 0, y0 * h, 0, y1 * h, [[0, '#000'], [1, 'rgba(0,0,0,.35)']]);
    g.fillRect(0, 0, w, h);
    g.fillStyle = ramp(g, 640 - x, 0, 1000 - x, 0, [[0, 'rgba(0,0,0,0)'], [1, '#000']]);
    g.fillRect(0, 0, w, h);
    const out = ['gold', 'cherry'].map(c => {
      const k = sheet(w, h);
      const q = pen(k);
      q.drawImage(base, 0, 0);
      q.globalCompositeOperation = 'source-in';
      q.fillStyle = css(mix3(TINT[c].rgb[1], TINT[c].rgb[0], 0.35));
      q.fillRect(0, 0, w, h);
      return k;
    });
    base.width = base.height = 1;
    return { p: { c: p.c, x, y: p.y, w, h: p.h }, gold: out[0], cherry: out[1] };
  }
  function drawRims(g, cam, list) {
    let gold = 0;
    let cherry = 0;
    list.forEach(([, y, , c, a]) => {
      const v = a * (0.7 + 0.3 * clamp(y / 400, 0, 1));
      if (c === 'cherry') cherry += v;
      else gold += v;
    });
    g.globalCompositeOperation = 'lighter';
    S.rims.forEach(r => {
      for (const [img, a] of [[r.gold, gold], [r.cherry, cherry]]) {
        if (a < 0.02) continue;
        g.globalAlpha = Math.min(0.95, a * 1.25);
        put(g, cam, r.p, img);
      }
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  /* ───────────── 2027: искры финального салюта встают в цифры ───────────── */

  const NUM = { x: 926, y: 116, k: 178 / 150, step: 154 };
  function strokeOf(ch) {
    if (ch === '0') return Array.from({ length: 73 }, (_, i) => [50 + 38 * Math.sin((i / 72) * TAU), 75 - 71 * Math.cos((i / 72) * TAU)]);
    if (ch === '7') return [[8, 4], [36, 4], [64, 4], [90, 4]].concat(curve([90, 4], [68, 42], [44, 90], [36, 146], 30).slice(1));
    return curve([12, 42], [12, 16], [30, 4], [50, 4], 14)
      .concat(curve([50, 4], [72, 4], [87, 20], [87, 42], 14).slice(1))
      .concat(curve([87, 42], [87, 68], [66, 84], [42, 106], 18).slice(1))
      .concat(curve([42, 106], [26, 121], [15, 132], [9, 146], 12).slice(1))
      .concat([[38, 146], [66, 146], [92, 146]]);
  }
  function buildDigits() {
    const lines = ['2', '0', '2', '7'].map((ch, i) => strokeOf(ch).map(([x, y]) => [NUM.x + i * NUM.step + x * NUM.k, NUM.y + y * NUM.k]));
    const box = [NUM.x - 50, NUM.y - 50, 680, 280];
    const trace = g => {
      g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      lines.forEach((l, i) => {
        l.forEach((p, j) => (j ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
        if (i === 1) g.closePath();
      });
    };
    // раскалённая нить: тёмное золото по краям, светлое в середине
    const core = plane(3, box[0], box[1], box[2], box[3], 1.5, g => {
      trace(g);
      for (const [w, c] of [[19, 'rgba(204,80,14,.3)'], [12, 'rgba(250,128,30,.42)'], [6, 'rgba(255,176,66,.62)'], [2.4, 'rgba(255,212,136,.85)']]) {
        g.lineWidth = w;
        g.strokeStyle = c;
        g.stroke();
      }
    });
    S.num = core;
    // тот же рисунок клетками 4×4: из него берётся сияние цифр
    const small = sheet(box[2] / 4, box[3] / 4, true);
    const q = small.getContext('2d', { willReadFrequently: true });
    q.fillStyle = '#000';
    q.fillRect(0, 0, small.width, small.height);
    q.imageSmoothingQuality = 'high';
    q.drawImage(core.img, 0, 0, small.width, small.height);
    const px = q.getImageData(0, 0, small.width, small.height).data;
    S.numLow = { w: small.width, h: small.height, d: Float32Array.from({ length: (px.length / 4) * 3 }, (_, i) => px[((i / 3) | 0) * 4 + (i % 3)] / PEAK[i % 3]) };
    // зерно золотой крупы
    const seed = c => paint(32, 32, (x, y) => {
      const r = Math.hypot(x - 15.5, y - 15.5) / 16;
      const a = Math.exp(-r * r * 46);
      const b = (0.5 * Math.exp(-r * r * 11) + 0.13 * Math.exp(-r * r * 3.4)) * smooth(clamp((1 - r) * 3, 0, 1));
      P.r = (a * c[0][0] + b * c[1][0]) / 255;
      P.g = (a * c[0][1] + b * c[1][1]) / 255;
      P.b = (a * c[0][2] + b * c[1][2]) / 255;
    }, plain);
    const grit = [seed(TINT.gold.rgb), seed(TINT.cream.rgb)];
    // точки вдоль линий с нормалью
    const d = dice(2027);
    const spine = [];
    lines.forEach((l, i) => {
      const all = along(l, 2.6);
      all.forEach(([x, y], j) => {
        const q = all[Math.min(all.length - 1, j + 1)];
        const o = all[Math.max(0, j - 1)];
        const m = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1;
        spine.push([x, y, -(q[1] - o[1]) / m, (q[0] - o[0]) / m, i]);
      });
    });
    S.spine = spine;
    const bell = () => (d() + d() + d() - 1.5) / 1.5;
    // золотая крупа в трёх фазах мерцания
    S.grain = [0, 1, 2].map(k => plane(3, box[0], box[1], box[2], box[3], 1.5, g => {
      g.globalCompositeOperation = 'lighter';
      spine.forEach(([x, y, nx, ny]) => {
        for (let i = 0; i < 2; i++) {
          const o = bell() * 13;
          const s = d(0.5, 1) * (1 - Math.abs(o) / 16);
          const r = 1.2 + 3 * s * s;
          g.globalAlpha = 0.35 + 0.65 * s;
          g.drawImage(grit[(k + i) % 3 ? 0 : 1], x + nx * o + d(-1.5, 1.5) - r, y + ny * o + d(-1.5, 1.5) - r, r * 2, r * 2);
        }
      });
      g.globalAlpha = 1;
    }));
    // искры, которые прилетают из салюта и остаются гореть
    S.sparks = [];
    spine.forEach(([x, y, nx, ny], j) => {
      if (j % 2) return;
      const o = bell() * 9;
      S.sparks.push({
        x: x + nx * o,
        y: y + ny * o,
        t: 26.9 + 0.8 * ((x - NUM.x) / 580) + d(0, 0.8),
        s: (d() * S.big[0].set.n) | 0, // из какой звезды прилетела
        a: d(0.35, 0.95), // с какого места хвоста
        f: d(0, TAU),
        v: d(1.8, 4.4),
        b: d(-1, 1),
        q: d(),
        c: d() < 0.4 ? 'cream' : 'gold'
      });
    });
  }

  // сияние цифр: добавляется к клеткам света, точно следуя за камерой
  function addDigits(G, t) {
    const on = 16 * ease(t, 27.7, 29.2) * (0.62 + 0.04 * Math.sin(t * 2.1) + 0.025 * Math.sin(t * 3.7 + 1));
    if (on <= 0) return;
    const N = S.numLow;
    const p = S.num;
    const k = 4 / V.k;
    const ox = (((AIR.x + 2 - V.x) / V.k - p.x) / p.w) * N.w - 0.5;
    const oy = (((AIR.y + 2 - V.y) / V.k - p.y) / p.h) * N.h - 0.5;
    const sx = (k / p.w) * N.w;
    const sy = (k / p.h) * N.h;
    for (let j = Math.max(0, Math.ceil(-oy / sy)); j < G.h; j++) {
      const v = oy + j * sy;
      const y = Math.floor(v);
      if (y >= N.h - 1) break;
      for (let i = Math.max(0, Math.ceil(-ox / sx)); i < G.w; i++) {
        const u = ox + i * sx;
        const x = Math.floor(u);
        if (x >= N.w - 1) break;
        const a = (y * N.w + x) * 3;
        const b = a + N.w * 3;
        const fx = u - x;
        const fy = v - y;
        const o = (j * G.w + i) * 3;
        for (let c = 0; c < 3; c++) G.q[o + c] += on * mix(mix(N.d[a + c], N.d[a + 3 + c], fx), mix(N.d[b + c], N.d[b + 3 + c], fx), fy);
      }
    }
  }

  // всё, что летит и мерцает вокруг цифр, ложится на плёнку вместе с салютом
  function drawSparks(F, t) {
    if (t < 26.8) return;
    const big = S.big[0];
    const K = big.kind;
    const on = ease(t, 27.7, 29.2);
    // слёт: искра срывается с хвоста звезды и по дуге встаёт в контур
    const at = (s, u) => {
      const q = (s.t - big.t) * s.a;
      const A = reachOf(K.k, q) * big.R;
      const x0 = big.x + big.set.x[s.s] * A;
      const y0 = big.y + big.set.y[s.s] * A + dropOf(K.k, K.g, q) + 8;
      const e = smoother(u);
      const w = Math.sin(e * PI) * 52 * s.b;
      return [V.x + (mix(x0, s.x, e) + w * 0.8) * V.k, V.y + (mix(y0, s.y, e) - w) * V.k];
    };
    S.sparks.forEach(s => {
      const u = (t - s.t) / 1.3;
      if (u <= 0) return;
      const T = TINT[s.c];
      if (u < 1) {
        const p = at(s, u);
        const o = at(s, Math.max(0, u - 0.07));
        const e = smooth(clamp(u * 5, 0, 1));
        streak(F, o[0], o[1], p[0], p[1], 0.8, 1.5, T.cold, T.main, 0, e * 0.8);
        dot(F, p[0], p[1], 2, T.hot, e * 1.7);
        dot(F, p[0], p[1], 5, T.main, e * 0.18);
        return;
      }
      const v = 0.5 + 0.5 * Math.sin(t * s.v + s.f) * (0.6 + 0.4 * Math.sin(t * 0.7 + s.q * 9));
      dot(F, V.x + s.x * V.k, V.y + s.y * V.k, 1.2 + 1.1 * v * v, T.hot, 0.25 + 1.7 * v * v);
    });
    if (on <= 0) return;

    // бенгальские искры: короткие штрихи во все стороны
    const N = S.spine.length;
    const { gold, cream } = TINT;
    for (let j = 0; j < 300; j++) {
      const T = 0.45 + 0.4 * hash(j, 5);
      const c = t / T + hash(j, 6);
      const n = Math.floor(c);
      const q = c - n;
      const s = S.spine[(hash(j, n) * N) | 0];
      const a = hash(j + 300, n) * TAU;
      const far = 12 + 32 * Math.pow(hash(j + 600, n), 2);
      const r1 = 3 + far * reachOf(2.6, q);
      const r0 = 3 + far * reachOf(2.6, Math.max(0, q - 0.24));
      const fall = 16 * q * q * T;
      const x = V.x + s[0] * V.k;
      const y = V.y + s[1] * V.k;
      const C = j % 3 ? gold : cream;
      const e = on * Math.pow(1 - q, 1.1) * Math.min(1, q * 8);
      const bx = x + Math.cos(a) * r1;
      const by = y + Math.sin(a) * r1 + fall;
      streak(F, x + Math.cos(a) * r0, y + Math.sin(a) * r0 + fall * 0.6, bx, by, 0.7, 1.15, C.cold, C.main, 0.1 * e, 1.15 * e);
      dot(F, bx, by, 1.5, C.hot, 1.3 * e);
    }

    // золотая осыпь: с цифр и с купола погасшего салюта, не кончается
    const veil = ease(t, 28.2, 30.6);
    for (let j = 0; j < 320; j++) {
      const own = j < 100;
      const T = own ? 1.9 : 4.6 + 2 * hash(j, 7);
      const c = t / T + hash(j, 8);
      const n = Math.floor(c);
      const q = c - n;
      let x;
      let y;
      if (own) {
        const s = S.spine[(hash(j, n) * N) | 0];
        const z = q * T;
        x = s[0] + (hash(j + 7, n) - 0.5) * 30 * reachOf(1.6, z);
        y = s[1] + 10 * z + 26 * z * z;
      } else {
        const a = hash(j, n) * PI;
        const r = Math.sqrt(hash(j + 9, n));
        x = 1216 - Math.cos(a) * 400 * r + 26 * q;
        y = 330 - Math.sin(a) * 300 * r + 150 * q;
      }
      const X = V.x + x * V.k;
      const Y = V.y + y * V.k;
      const f = Math.min(1, q * 7) * Math.pow(1 - q, 1.1) * (0.5 + 0.5 * Math.sin(t * (5 + 6 * hash(j, 9)) + j)) * (own ? on : 0.85 * veil) * calm(X, Y);
      if (f > 0.04) dot(F, X, Y, 1.1 + 0.8 * f, gold.warm, 1.7 * f);
    }
  }

  // сами цифры: раскалённая нить, золотая крупа и редкие блики
  function drawDigits(g, t) {
    const on = ease(t, 27.7, 29.2);
    if (on <= 0) return;
    const lay = (p, a) => {
      g.globalAlpha = a;
      g.drawImage(p.img, V.x + p.x * V.k, V.y + p.y * V.k, p.w * V.k, p.h * V.k);
    };
    g.globalCompositeOperation = 'lighter';
    lay(S.num, 0.56 * on);
    S.grain.forEach((p, i) => lay(p, on * (0.5 + 0.42 * Math.sin(t * (2.6 + 0.5 * i) + i * 2.1))));
    for (let j = 0; j < 11; j++) {
      const c = t / (1.9 + 0.13 * j) + j * 0.37;
      const n = Math.floor(c);
      const s = S.spine[(hash(j + 40, n) * S.spine.length) | 0];
      const f = Math.pow(Math.sin(clamp((c - n) / 0.62, 0, 1) * PI), 2);
      if (f < 0.02) continue;
      const r = (17 + 15 * hash(j, n + 9)) * (0.6 + 0.4 * f);
      g.globalAlpha = on * f * 0.9;
      g.drawImage(S.glint, V.x + s[0] * V.k - r, V.y + s[1] * V.k - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  /* ───────────── Расфокус, снег, золотая пыль ───────────── */

  const DISCS = [[255, 186, 96], [255, 138, 62], [255, 226, 180], [255, 84, 84], [84, 226, 176], [128, 168, 255], [186, 112, 222]];

  // яркие точки плана: в расфокусе каждая раскрывается в мягкий диск
  function gather(p, cell, floor, seed) {
    const w = Math.ceil(p.w / 3);
    const h = Math.ceil(p.h / 3);
    const c = sheet(w, h, true);
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(p.img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const out = [];
    for (let j = 0; j + cell <= h; j += cell) {
      for (let i = 0; i + cell <= w; i += cell) {
        let best = floor;
        let at = -1;
        for (let y = 0; y < cell; y++) {
          for (let x = 0; x < cell; x++) {
            const o = ((j + y) * w + i + x) * 4;
            const v = (d[o] * 0.5 + d[o + 1] * 0.4 + d[o + 2] * 0.1) * (d[o + 3] / 255);
            if (v > best) {
              best = v;
              at = o;
            }
          }
        }
        if (at < 0) continue;
        const n = at / 4;
        const m = 255 / Math.max(d[at], d[at + 1], d[at + 2]);
        let near = 1e9;
        let k = 0;
        DISCS.forEach((q, z) => {
          const e = Math.hypot(q[0] - d[at] * m, q[1] - d[at + 1] * m, q[2] - d[at + 2] * m);
          if (e < near) {
            near = e;
            k = z;
          }
        });
        const wash = Math.min(d[at], d[at + 1], d[at + 2]) * m;
        if (wash > 120) k = [0, 1, 0, 2, 0, 3, 1, 5, 0, 1, 4, 0][(hash(seed + 2, out.length) * 12) | 0];
        out.push({ x: p.x + (n % w) * 3 + 1.5, y: p.y + Math.floor(n / w) * 3 + 1.5, k, a: clamp(best / 190, 0.25, 1), r: hash(seed, out.length), v: hash(seed + 1, out.length) });
      }
    }
    c.width = c.height = 1;
    return out;
  }
  function drawBokeh(g, cam, p, list, blur, wave, size, dim) {
    if (blur < 0.01) return;
    look(cam, p.c);
    const r = Math.pow(blur, 1.15) * size * (0.55 + 0.45 * cam.k);
    list.forEach(q => {
      const lit = Math.hypot(q.x - HOME.x, q.y - HOME.y) < wave ? 1 : q.v < 0.5 ? 0.62 : 0;
      if (!lit) return;
      const x = q.x * cam.k + cam.x;
      const y = q.y * cam.k + cam.y;
      const m = r * (0.6 + 0.7 * q.r);
      if (x < -m || x > W + m || y > H + m) return;
      g.globalAlpha = q.a * lit * dim * Math.min(1, blur * 1.6) * mix(1, 0.34, clamp(m / 40, 0, 1));
      g.drawImage(S.disc[q.k], x - m, y - m, m * 2, m * 2);
    });
    g.globalAlpha = 1;
  }

  // гирлянда в глубине ёлки за часами: тёплые диски на своих глубинах
  function buildDeep() {
    const d = dice(3131);
    const cam = camera(STRIKE);
    S.deep = Array.from({ length: 40 }, (_, i) => {
      const c = d(0.02, 0.16);
      look(cam, c);
      const x = 1640 - 900 * Math.pow(d(), 1.25);
      return { c, x: (x - cam.x) / cam.k, y: (d(-60, 960) - cam.y) / cam.k, k: cam.k, r: d(20, 46), col: [0, 0, 1, 2, 0, 3, 1, 4][i % 8], a: d(0.2, 0.42) * clamp((x - 700) / 260, 0.25, 1), v: d(0.7, 1.9), f: d(0, TAU) };
    });
  }
  function drawDeep(g, cam, t, a) {
    if (a <= 0.004) return;
    g.globalCompositeOperation = 'lighter';
    const beat = 1 + 0.5 * pulse(t, 3);
    S.deep.forEach(p => {
      look(cam, p.c);
      if (!cam.on) return;
      const x = p.x * cam.k + cam.x;
      const y = p.y * cam.k + cam.y;
      const r = p.r * Math.pow(cam.k / p.k, 0.55);
      if (x < -r || x > W + r || y < -r || y > H + r) return;
      g.globalAlpha = Math.min(1, a * p.a * beat * (0.74 + 0.26 * Math.sin(t * p.v + p.f)));
      g.drawImage(S.disc[p.col], x - r, y - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // снег живёт в глубине сцены: камера проходит сквозь него
  function buildSnow() {
    const d = dice(1212);
    S.snow = Array.from({ length: 170 }, (_, i) => {
      const c = i < 60 ? d(-0.86, -0.25) : i < 110 ? d(-0.25, 0.5) : d(0.02, 0.9);
      return { c, x: d(-240, W + 240), y: d(0, 1100), v: d(20, 34) / (1 + c), w: d(6, 22), f: d(0, TAU), q: d(0.25, 0.6), r: d(1.3, 2.3) / (1 + c) };
    });
  }
  function drawSnow(g, cam, t, a) {
    S.snow.forEach(f => {
      look(cam, f.c);
      if (!cam.on) return;
      const y0 = (((f.y + f.v * t) % 1100) + 1100) % 1100 - 100;
      const x = (f.x + f.w * Math.sin(t * f.q + f.f)) * cam.k + cam.x;
      const y = y0 * cam.k + cam.y;
      const r = Math.min(26, f.r * cam.k);
      if (x < -r || x > W + r || y < -r || y > H + r) return;
      const fade = Math.min(1, (y0 + 100) / 60) * Math.min(1, (1000 - y0) / 60);
      g.globalAlpha = a * fade * mix(0.6, 0.13, clamp((r - 1.5) / 16, 0, 1));
      g.drawImage(S.flake, x - r, y - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
  }

  // золотая пыль, которую часы роняют с каждым ударом
  function buildDust() {
    const d = dice(8080);
    S.dust = [];
    for (let i = 0; i < STRIKES; i++) {
      for (let j = 0; j < (i ? 12 : 46); j++) {
        const a = d(0, TAU);
        S.dust.push({ t: STRIKE + i * BEAT + d(0, 0.12), a, v: d(0.35, 1.5) * (i ? 0.8 : 1), r: d(0.7, 1), z: d(0.006, 0.016), l: d(1.2, 2.8), f: d(0, TAU) });
      }
    }
  }
  function drawDust(g, t, x, y, R) {
    S.dust.forEach(p => {
      const q = t - p.t;
      if (q <= 0 || q > p.l) return;
      const k = (1 - Math.exp(-2.2 * q)) / 2.2;
      const px = x + R * (Math.cos(p.a) * (p.r + p.v * k) + 0.03 * Math.sin(q * 3 + p.f));
      const py = y + R * (Math.sin(p.a) * (p.r + p.v * k) + 0.34 * (q - k));
      const m = Math.max(1, R * p.z * 1.9);
      g.globalAlpha = Math.min(1, q * 9) * Math.pow(1 - q / p.l, 1.5) * (0.6 + 0.4 * Math.sin(q * 15 + p.f));
      g.drawImage(S.spot[0], px - m * 2, py - m * 2, m * 4, m * 4);
    });
    g.globalAlpha = 1;
  }
  // мягкое золотое кольцо от каждого удара
  function drawRings(g, t, x, y, R) {
    for (let i = 0; i < STRIKES; i++) {
      const q = (t - STRIKE - i * BEAT) / 1.25;
      if (q <= 0 || q >= 1) continue;
      const r = R * (1 + 1.5 * outCubic(q)) * 1.18;
      g.globalAlpha = 0.26 * (i ? 0.45 : 1) * Math.pow(1 - q, 2) * smooth(Math.min(1, q * 8));
      g.drawImage(S.ripple, x - r, y - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;
  }

  /* ───────────── Сцена ───────────── */

  function buildCity() {
    S.beacons = [];
    S.lamps = [];
    S.bulbs = [];
    S.sky = buildSky();
    buildWood();
    S.far = plane(6.5, -90, 594, 1800, 66, 1.5, farCity);
    bloomInto(S.far.img, 3, 2, 0.5);
    const box = [-110, 404, 1830, 262];
    S.mainDim = plane(2.2, box[0], box[1], box[2], box[3], 1.5, g => mainCity(g, false));
    S.beacons = [];
    S.main = plane(2.2, box[0], box[1], box[2], box[3], 1.5, g => mainCity(g, true));
    bloomInto(S.main.img, 4, 3, 0.4);
    S.baiDim = plane(0.9, BX - 105, 300, 210, 380, 2.5, g => baiterek(g, false));
    S.bai = plane(0.9, BX - 105, 300, 210, 380, 2.5, g => baiterek(g, true));
    bloomInto(S.bai.img, 5, 3, 0.3);
    S.bank = plane(-0.02, -80, 582, 1780, 90, 2, drawBank);
    S.figs = plane(-0.02, -80, 582, 1780, 90, 2, drawFigures);
    bloomInto(S.figs.img, 4, 3, 0.35);
    S.twinkle = buildBulbs(S.bulbs, -80, 582, 1780, 90, 1.5);
    buildTree();
    buildWater();
    // расфокус
    S.farSoft = haze(S.far.img, 6, 4);
    S.mainSoft = haze(S.mainDim.img, 6, 5);
    S.baiSoft = haze(S.baiDim.img, 8, 5);
    S.farGlims = gather(S.far, 5, 66, 1);
    S.glims = gather(S.main, 6, 96, 5);
    S.work = sheet(W, H);
    buildPark();
    buildSnow();
    buildDust();
    buildDeep();
    S.rims = [rimOf(S.main, 0.1, 0.95), rimOf(S.bai, 0.1, 0.95), rimOf(S.tree.far, 0.05, 1), rimOf(S.bank, 0.3, 1)];
    buildFire();
    // тень для тоста и мягкая виньетка одним слоем; зерно в нём прячет ступеньки градиентов
    S.veil = paint(W, H, (x, y, i) => {
      const left = 1 - step(640, 1060, x);
      const toast = left * (1 - 0.85 * step(596, 664, y)) * mix(0.75, 1, step(0, 190, y));
      const q = Math.hypot((x - 830) / 940, (y - 420) / 610);
      const edge = 0.42 * smooth(clamp((q - 0.76) / 0.6, 0, 1));
      P.r = P.g = P.b = 0;
      P.a = 1 - (1 - 0.34 * toast) * (1 - edge) + (hash(i, 77) - 0.5) * 0.022;
    });
  }

  const FULL = 2200; // волна накрыла весь город
  const twink = (t, i) => 0.62 + 0.38 * Math.sin(t * 2.3 + (i * TAU) / 3);
  const focus = t => ease(t, 5.5, 8.4);

  // показать план только там, куда дошла волна света (p задаёт полосу экрана)
  function revealed(g, cam, p, wave, alpha, mode, draw) {
    if (wave <= 0 || alpha <= 0.003) return;
    look(cam, p.c);
    if (!cam.on) return;
    if (wave >= FULL) {
      g.globalAlpha = alpha;
      g.globalCompositeOperation = mode;
      draw(g, alpha);
    } else {
      const y0 = Math.max(0, Math.floor(p.y * cam.k + cam.y));
      const h = Math.min(H, Math.ceil((p.y + p.h) * cam.k + cam.y)) - y0;
      if (h <= 0) return;
      const x = HOME.x * cam.k + cam.x;
      const y = HOME.y * cam.k + cam.y;
      const r = wave * cam.k;
      const k = pen(S.work);
      k.save();
      k.beginPath();
      k.rect(0, y0, W, h);
      k.clip();
      k.clearRect(0, y0, W, h);
      draw(k, 1);
      const soft = k.createRadialGradient(x, y, Math.max(0, r * 0.72 - 40 * cam.k), x, y, r + 1);
      soft.addColorStop(0, '#000');
      soft.addColorStop(1, 'rgba(0,0,0,0)');
      k.globalAlpha = 1;
      k.globalCompositeOperation = 'destination-in';
      k.fillStyle = soft;
      k.fillRect(0, y0, W, h);
      k.restore();
      g.globalAlpha = alpha;
      g.globalCompositeOperation = mode;
      g.drawImage(S.work, 0, y0, W, h, 0, y0, W, h);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  // заградительные огни на мачтах медленно дышат
  function drawBeacons(g, cam, t, f, wave) {
    if (f <= 0) return;
    look(cam, S.main.c);
    g.globalCompositeOperation = 'lighter';
    S.beacons.forEach(([x, y], i) => {
      const on = step(0, 60, wave - Math.hypot(x - HOME.x, y - HOME.y));
      const a = on * f * (0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.5 + i * 2.1), 3));
      if (a < 0.02) return;
      const r = 5.5 * cam.k;
      g.globalAlpha = a;
      g.drawImage(S.spot[1], x * cam.k + cam.x - r, y * cam.k + cam.y - r, r * 2, r * 2);
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  }

  function drawBaiterek(g, cam, t, f) {
    // загорается снизу вверх, последним — золотой шар
    const rise = ease(t, 6.05, 7.15);
    const orb = 1 - Math.exp(-3.2 * Math.max(0, t - 7.15));
    if (f < 1) {
      g.globalAlpha = 1 - f * f;
      put(g, cam, S.bai, S.baiSoft);
    }
    g.globalAlpha = f;
    if (rise < 1 || orb < 0.98) put(g, cam, S.bai, S.baiDim.img);
    look(cam, S.bai.c);
    const p = S.bai;
    const lit = (from, to, a) => {
      if (a <= 0 || to <= from) return;
      g.globalAlpha = a * f;
      g.drawImage(p.img, 0, (from - p.y) * p.q, p.w * p.q, (to - from) * p.q, p.x * cam.k + cam.x, from * cam.k + cam.y, p.w * cam.k, (to - from) * cam.k);
    };
    const edge = 424; // ниже — ствол, выше — крона и шар
    if (rise >= 1 && orb >= 0.98) lit(p.y, p.y + p.h, 1);
    else {
      const top = mix(p.y + p.h, edge - 48, rise);
      const n = 16;
      for (let i = 0; i < n; i++) lit(Math.max(edge, top + i * 3), Math.min(p.y + p.h, top + i * 3 + 3), (i + 0.5) / n);
      lit(Math.max(edge, top + 48), p.y + p.h, 1);
      lit(p.y, edge, orb);
    }
    g.globalAlpha = 1;
    if (orb > 0) {
      const beat = 1 + 0.5 * Math.exp(-2.4 * Math.max(0, t - 7.15));
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = Math.min(1, 0.42 * orb * beat);
      const r = (120 + 34 * beat) * cam.k;
      g.drawImage(S.aura, BX * cam.k + cam.x - r, BY * cam.k + cam.y - r, r * 2, r * 2);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    }
  }

  function drawTreeNow(g, cam, t, wave) {
    const T = S.tree;
    const s = cam.s;
    const logs = Math.log(s);
    const far = 1 - span(logs, Math.log(15), Math.log(24));
    const mid = span(logs, Math.log(7), Math.log(12));
    const soft = span(logs, Math.log(20), Math.log(46));
    if (far > 0) {
      g.globalAlpha = far;
      put(g, cam, T.far);
    }
    if (mid > 0) {
      if (soft < 1) {
        g.globalAlpha = mid;
        put(g, cam, T.mid);
      }
      if (soft > 0) {
        g.globalAlpha = mid * soft;
        put(g, cam, T.mid, T.blur);
      }
    }
    g.globalAlpha = 1;
    // живые огни: вблизи раскрываются в диски
    look(cam, T.mid.c * mid);
    g.globalCompositeOperation = 'lighter';
    T.decor.lights.forEach(l => {
      const x = l.x * cam.k + cam.x;
      const y = l.y * cam.k + cam.y;
      const q = Math.min(5.4 * cam.k, 26 + 1.3 * cam.k);
      if (x < -q || x > W + q || y < -q || y > H + q) return;
      const on = step(0, 24, wave - Math.hypot(l.x - HOME.x, l.y - HOME.y) + 24 * (l.c === 1));
      const a = (0.16 + 0.84 * on) * (0.55 + 0.45 * Math.sin(t * l.v + l.f));
      if (soft < 1) {
        g.globalAlpha = a * (1 - soft);
        g.drawImage(S.spot[l.c], x - q, y - q, q * 2, q * 2);
      }
      if (soft > 0) {
        const m = 16 + 34 * soft;
        g.globalAlpha = a * soft * 0.42;
        g.drawImage(S.disc[[0, 3, 2][l.c]], x - m, y - m, m * 2, m * 2);
      }
    });
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    drawDeep(g, cam, t, soft);
    look(cam, 0);
    const q = 15 * cam.k;
    if (far > 0) g.drawImage(T.star, TX * cam.k + cam.x - q, (TOP - 2) * cam.k + cam.y - q, q * 2, q * 2);
  }

  function drawClock(g, cam, t) {
    const T = S.tree;
    look(cam, 0);
    const x = HOME.x * cam.k + cam.x;
    const y = HOME.y * cam.k + cam.y;
    const R = HOME.R * cam.k;
    const tilt = swing(t) * (0.6 + 0.4 * clamp(R / 200, 0, 1));
    g.globalCompositeOperation = 'lighter';
    drawRings(g, t, x, y, R);
    g.globalCompositeOperation = 'source-over';
    if (R > 64) drawToy(g, t, x, y, R, tilt, yaw(t));
    else {
      const k = R / 150;
      g.save();
      g.translate(x, y - HOOK * R);
      g.rotate(tilt);
      g.scale(k, k);
      g.imageSmoothingQuality = 'high';
      g.drawImage(S.mini, -180, -10);
      g.restore();
    }
    // ветка, через которую перекинут шнур
    const near = span(Math.log(cam.s), Math.log(8), Math.log(12));
    if (near > 0) {
      g.globalAlpha = near;
      put(g, cam, T.near);
      g.globalAlpha = 1;
    }
    g.globalCompositeOperation = 'lighter';
    drawDust(g, t, x, y, R);
    g.globalCompositeOperation = 'source-over';
  }

  // всё далёкое: небо, салют, город; возвращает источники света
  function drawBack(g, cam, t, f, wave, yw, show) {
    if (t < PULL[1]) {
      look(cam, 30);
      const k = Math.min(1, (yw + 3 - cam.y + 14 * cam.k) / (S.sky.height * cam.k));
      g.drawImage(S.sky, 0, 0, S.sky.width, S.sky.height * k, cam.x - 20 * cam.k, cam.y - 14 * cam.k, S.sky.width * cam.k, S.sky.height * k * cam.k);
    } else {
      // дальше небо неподвижно: его сдвиг меньше десятой доли точки
      const h = Math.min(H, Math.ceil(yw) + 3);
      g.drawImage(S.sky, 20, 14, W, h, 0, 0, W, h);
    }

    // салют, его зарево и дым — за городом
    const list = show ? drawShow(g, cam, t) : null;

    // дальние кварталы
    const veil = 1 - Math.pow(f, 4);
    if (f < 1) {
      g.globalAlpha = veil;
      put(g, cam, S.far, S.farSoft);
    }
    g.globalAlpha = f;
    if (f > 0) put(g, cam, S.far);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'lighter';
    drawBokeh(g, cam, S.far, S.farGlims, 1 - f, wave, 13, 0.5);
    g.globalCompositeOperation = 'source-over';

    drawGround(g, cam, yw);

    // главный силуэт
    if (f < 1) {
      g.globalAlpha = veil;
      put(g, cam, S.main, S.mainSoft);
      g.globalAlpha = 1;
    }
    if (f > 0 && wave < FULL) {
      g.globalAlpha = f;
      put(g, cam, S.main, S.mainDim.img);
      g.globalAlpha = 1;
    }
    revealed(g, cam, S.main, wave, f, 'source-over', k => put(k, cam, S.main));
    g.globalCompositeOperation = 'lighter';
    drawBokeh(g, cam, S.main, S.glims, 1 - f, wave, 30, 0.95);
    g.globalCompositeOperation = 'source-over';
    drawBeacons(g, cam, t, f, wave);
    drawBaiterek(g, cam, t, f);
    return list;
  }

  function drawScene(g, t) {
    const cam = camera(t);
    const f = focus(t);
    const wave = reach(t);
    const show = t > 9;
    look(cam, S.bank.c);
    const yw = cam.on ? WATER * cam.k + cam.y : H + 1; // кромка воды
    let list = null;
    // до первого удара размытый город берётся готовым: за это время он сдвинулся бы на точку
    if (t < STRIKE) g.drawImage(S.back, 0, 0);
    else list = drawBack(g, cam, t, f, wave, yw, show);
    drawPark(g, cam, f);
    drawTreeNow(g, cam, t, wave);

    // набережная с фигурами
    put(g, cam, S.bank);
    revealed(g, cam, S.bank, wave, 1, 'lighter', (k, a) => {
      k.globalCompositeOperation = 'lighter';
      put(k, cam, S.figs);
      for (let i = 0; i < 3; i++) {
        k.globalAlpha = a * twink(t, i);
        put(k, cam, S.bank, S.twinkle[i]);
      }
      k.globalAlpha = 1;
    });
    if (show) {
      // свет разрывов на крышах, стволе Байтерека, ёлке и снегу
      drawRims(g, cam, list);
      // веера комет взлетают перед городом
      if (S.near2.on) {
        g.globalCompositeOperation = 'screen';
        g.drawImage(S.near2.c, S.near2.x, S.near2.y);
        g.globalCompositeOperation = 'source-over';
      }
    }
    look(cam, S.bank.c);
    if (cam.on) {
      g.globalCompositeOperation = 'lighter';
      const q = 8.5 * cam.k;
      S.lamps.forEach(([x, y, , a]) => {
        const X = x * cam.k + cam.x;
        if (X < -q || X > W + q) return;
        g.globalAlpha = 0.8 * a;
        g.drawImage(S.spot[2], X - q, y * cam.k + cam.y - q, q * 2, q * 2);
      });
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      look(cam, S.bai.c);
      drawWater(g, t, yw, show, [BX * cam.k + cam.x, BY * cam.k + cam.y, 1 - Math.exp(-3.2 * Math.max(0, t - 7.15)), cam.k]);
    }

    g.drawImage(S.veil, 0, 0);
    drawClock(g, cam, t);
    drawSnow(g, cam, t, 1 - 0.55 * ease(t, 9.5, 13));
  }

  function buildSprites() {
    // мягкие пятна света
    const spot = (n, stops) => {
      const c = sheet(n, n);
      const g = pen(c);
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      stops.forEach(([k, col]) => r.addColorStop(k, col));
      g.fillStyle = r;
      g.fillRect(0, 0, n, n);
      return c;
    };
    S.spot = WARM.map(c => spot(64, [[0, css([255, 244, 220], 1)], [0.16, css([255, 236, 200], 1)], [0.26, css(c, 0.85)], [0.42, css(c, 0.3)], [0.68, css(c, 0.07)], [1, css(c, 0)]]));
    S.aura = spot(256, [[0, 'rgba(255,120,40,.3)'], [0.2, 'rgba(255,132,50,.3)'], [0.5, 'rgba(230,108,52,.1)'], [1, 'rgba(200,84,56,0)']]);
    S.halo = spot(256, [[0, 'rgba(255,190,90,0)'], [0.5, 'rgba(255,184,84,.10)'], [0.8, 'rgba(255,176,76,.42)'], [0.94, 'rgba(255,170,70,.3)'], [1, 'rgba(255,170,70,0)']]);
  }

  function buildLenses() {
    const make = (n, stops) => {
      const c = sheet(n, n);
      ball(pen(c), n / 2, n / 2, n / 2, stops);
      return c;
    };
    // диск расфокуса: ровный внутри, чуть ярче по краю
    S.disc = DISCS.map(c => make(96, [[0, css(c, 0.5)], [0.7, css(c, 0.56)], [0.86, css(add(c, [60, 60, 60], 1), 0.8)], [0.93, css(c, 0.5)], [1, css(c, 0)]]));
    S.flake = make(32, [[0, 'rgba(236,242,255,1)'], [0.35, 'rgba(226,234,255,.75)'], [0.7, 'rgba(216,226,255,.2)'], [1, 'rgba(210,220,255,0)']]);
    // блик: восемь тонких мягких лучей
    S.glint = paint(96, 96, (px, py) => {
      const x = (px - 47.5) / 48;
      const y = (py - 47.5) / 48;
      const r = Math.hypot(x, y);
      const ray = (a, l, w) => {
        const u = Math.abs(x * Math.cos(a) + y * Math.sin(a));
        const v = Math.abs(-x * Math.sin(a) + y * Math.cos(a));
        return Math.max(0, 1 - u / l) * Math.exp(-(v * v) / (w * w * Math.max(0.05, 1 - u / l)));
      };
      let e = 0;
      for (let i = 0; i < 4; i++) e += ray((i * PI) / 4, i & 1 ? 0.5 : 0.96, i & 1 ? 0.014 : 0.018);
      e = e * 0.8 + 0.9 * Math.exp(-r * r * 90) + 0.2 * Math.exp(-r * r * 14);
      P.r = e * 1;
      P.g = e * 0.7;
      P.b = e * 0.32;
      P.a = 1;
    }, plain);
    S.ripple = make(512, [[0, 'rgba(255,150,50,0)'], [0.45, 'rgba(255,150,50,0)'], [0.72, 'rgba(255,164,64,.34)'], [0.85, 'rgba(255,186,90,.9)'], [0.91, 'rgba(255,160,60,.3)'], [1, 'rgba(255,140,40,0)']]);
  }

  function mount(canvas) {
    destroy(); // повторная установка безопасна
    const g = canvas.getContext('2d');
    if (!g) throw new Error('ZMidnight: нужен холст с контекстом 2d');
    S = { sheets: [], canvas, g };
    buildSprites();
    buildLenses();
    buildToy();
    buildHandShadows();
    buildCity();
    // маленькие часы для дальних планов
    S.mini = sheet(360, 540);
    drawToy(pen(S.mini), 6, 180, 10 + HOOK * 150, 150, 0, 0);
    S.back = sheet(W, H);
    drawBack(pen(S.back), camera(STRIKE), STRIKE, 0, 0, H + 1, false);
    // прогрев на невидимом холсте: всё дорисовывается сейчас, а не посреди показа
    const warm = sheet(W, H, true);
    S.sheets.forEach(c => pen(warm).drawImage(c, 0, 0, 8, 8));
    S.canvas = warm;
    [0, 5.9, 7.6, 28.2].forEach(t => drawScene(pen(warm), t));
    S.canvas = canvas;
    warm.width = warm.height = 1;
  }

  function draw(seconds) {
    if (!S) return;
    const t = seconds > 0 ? Math.min(+seconds, 1e6) : 0;
    const g = S.g;
    g.save();
    try {
      // чужие настройки холста на кадр не влияют
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      g.shadowColor = 'rgba(0,0,0,0)';
      g.filter = 'none';
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'low';
      g.setLineDash([]);
      drawScene(g, t);
    } finally {
      g.restore();
    }
  }

  function destroy() {
    if (!S) return;
    S.sheets.forEach(c => { c.width = c.height = 1; });
    S = null;
  }

  window.ZMidnight = { mount, draw, destroy };
})();

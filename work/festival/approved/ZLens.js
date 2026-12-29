/*
 * ZLens — переход «латунный объектив»: 2,2 с, холст 1600×900, фон прозрачный.
 *
 *   window.ZLens = { mount(canvas), draw(seconds), destroy() }
 *
 * Кадр зависит только от seconds: перемотка, пауза и повтор дают один и тот же рисунок.
 * Своих часов, обработчиков и сети нет; кроме холста создаются только внутренние кэши.
 * Подготовка — в mount (доли секунды), поэтому монтируйте заранее и один раз на все раунды; destroy освобождает память.
 *
 *   0.00          пусто
 *   0.05 – 0.20   по снимку проходит мягкая тень: объектив уже близко
 *   0.20 – 0.87   объектив вылетает справа снизу боком, разворачивается, занимает весь экран, ламели сходятся
 *   0.88 – 1.01   щелчок: экран закрыт полностью и непрозрачно — здесь меняем снимок
 *   1.01 – 1.50   ирис раскрывается, камера проходит сквозь оправу, золочёные края уходят за кадр
 *   1.50 – 2.18   разлетаются последние отражения и пар блёсток
 *   2.20          пусто
 */
(function () {
  'use strict';

  const W = 1600,
    H = 900,
    PI = Math.PI,
    TAU = PI * 2,
    DEG = PI / 180;
  const ENTER = 0.2,
    SHUT = 0.876,
    RELEASE = 1.014,
    END = 2.2;
  const FOCUS = 2600; // сила перспективы: слои на разной глубине растут по-разному

  /* ───────── Счёт ───────── */

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, k) => a + (b - a) * k;
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const soft = k => k * k * (3 - 2 * k);
  const rng = seed => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.ceil(w);
    c.height = Math.ceil(h);
    return c;
  };
  const persp = (z, s = 1) => s / (1 - (z * s) / FOCUS);

  /* ───────── Свет: комната, которая отражается в металле и стекле ───────── */

  const unit = (x, y, z) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l];
  };
  const LAMP = unit(-1.1, -1.45, 1.35),
    FIRE = unit(1.75, 1.1, 0.5),
    CANDLE = unit(-1.5, 1.2, 1.1);
  const gate = (v, a, b, e) => clamp((v - a) / e + 0.5) * clamp((b - v) / e + 0.5);
  // Яркость комнаты в направлении (x, y, z): лампа слева сверху, камин справа снизу, свеча слева снизу, вечернее окно справа
  const room = (x, y, z, o) => {
    const up = 0.5 - 0.5 * y,
      k = 0.32 + 0.68 * Math.max(0, z);
    let r = (0.05 + 0.15 * up) * k,
      g = (0.029 + 0.09 * up) * k,
      b = (0.016 + 0.058 * up) * k;
    let e = Math.exp((x * LAMP[0] + y * LAMP[1] + z * LAMP[2] - 1) * 20) * 8.5;
    r += e;
    g += e * 0.77;
    b += e * 0.47;
    e = Math.exp((x * FIRE[0] + y * FIRE[1] + z * FIRE[2] - 1) * 8) * 1.7;
    r += e;
    g += e * 0.43;
    b += e * 0.14;
    e = Math.exp((x * CANDLE[0] + y * CANDLE[1] + z * CANDLE[2] - 1) * 34) * 2.6;
    r += e;
    g += e * 0.6;
    b += e * 0.24;
    if (z > 0.05) {
      const u = x / z,
        v = y / z,
        w = gate(u, 0.42, 1.5, 0.14) * gate(v, -1.3, -0.12, 0.14) * (1 - 0.6 * gate(u, 0.92, 1.0, 0.07));
      r += w * 1.12;
      g += w * 1.06;
      b += w * 1.34;
    }
    o[0] = r;
    o[1] = g;
    o[2] = b;
  };

  // Готовая таблица: сколько света отдаёт точёная поверхность с наклоном g в сторону th
  const GN = 49,
    GA = 360;
  const bakeLight = rough => {
    const lut = new Float32Array(GN * GA * 3),
      o = [0, 0, 0];
    for (let gi = 0, n = 0; gi < GN; gi++)
      for (let ai = 0; ai < GA; ai++) {
        const th = ai * DEG,
          ct = Math.cos(th),
          st = Math.sin(th);
        let r = 0,
          g = 0,
          b = 0,
          w = 0;
        const J = rough > 0.1 ? 4 : 2;
        for (let j = -J; j <= J; j++) {
          const a = clamp((gi * 3 - 72) * DEG + rough * j * 0.5, -1.45, 1.45),
            q = Math.exp((-j * j) / 8),
            s = -Math.sin(2 * a);
          room(s * ct, s * st, Math.cos(2 * a), o);
          r += o[0] * q;
          g += o[1] * q;
          b += o[2] * q;
          w += q;
        }
        lut[n++] = r / w;
        lut[n++] = g / w;
        lut[n++] = b / w;
      }
    return lut;
  };
  const TONE = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) {
    const x = (i / 512) * 0.92;
    TONE[i] = Math.round(250 * Math.pow(clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)), 1 / 2.15));
  }
  const tone = x => TONE[x >= 8 ? 4095 : (x * 512) | 0];
  const sample = (lut, slope, th) => {
    const gi = Math.round(clamp((slope / DEG + 72) / 3, 0, GN - 1)),
      ai = ((Math.round(th / DEG) % 360) + 360) % 360,
      n = (gi * GA + ai) * 3;
    return [lut[n], lut[n + 1], lut[n + 2]];
  };
  const css = (c, a = 1) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';

  // Металлы: чем окрашивает отражение
  const GOLD = [1.1, 0.7, 0.3],
    BRASS = [0.95, 0.57, 0.22],
    COPPER = [1, 0.52, 0.3],
    STEEL = [0.66, 0.64, 0.64],
    SOOT = [0.13, 0.09, 0.062],
    BLADE = [0.4, 0.355, 0.32],
    WINE = [0.5, 0.05, 0.07];

  /* ───────── Геометрия затвора: девять ламелей ───────── */

  const NB = 9,
    STEP = TAU / NB;
  const RO = 360,
    RP = 396,
    RV = 349; // дуга кромки, окружность осей, видимое окно
  const BMAX = 2 * Math.asin(RO / (2 * RP)); // поворот ламели, при котором кромки сходятся в центре
  const axis = i => i * STEP + 0.21; // где стоит ось ламели i
  // Центр дуги кромки ламели i, повёрнутой на b
  const heart = (i, b) => {
    const d = 2 * RP * Math.sin(b / 2),
      a = axis(i) + b / 2 - PI / 2;
    return [d * Math.cos(a), d * Math.sin(a), a, d];
  };
  // Видимая часть ламели i: своя кромка, кромка соседней ламели сверху и обод
  const bladePath = (g, i, b, rim) => {
    const [cx, cy, a, d] = heart(i, b),
      [nx, ny, na] = heart(i + 1, b);
    const w = Math.acos(clamp((rim * rim + d * d - RO * RO) / (2 * rim * d), -1, 1)),
      half = STEP / 2;
    const rv = Math.sqrt(RO * RO - Math.pow(d * Math.sin(half), 2)) - d * Math.cos(half),
      va = a + half + PI,
      vx = rv * Math.cos(va),
      vy = rv * Math.sin(va);
    const p = Math.atan2(rim * Math.sin(a + w) - cy, rim * Math.cos(a + w) - cx),
      q = Math.atan2(rim * Math.sin(na + w) - ny, rim * Math.cos(na + w) - nx);
    g.beginPath();
    g.arc(cx, cy, RO, p, Math.atan2(vy - cy, vx - cx));
    g.arc(nx, ny, RO, Math.atan2(vy - ny, vx - nx), q, true);
    g.arc(0, 0, rim, na + w, a + w, true);
    g.closePath();
  };
  const rimOf = b => Math.min(432, RO + 2 * RP * Math.sin(b / 2) * 0.985);

  /* ───────── Кузница: заготовки, которые считаются один раз ───────── */

  // Точёная деталь. Сначала развёртка «радиус × угол» с усреднением, потом круг: ни лесенок, ни точек на канавках
  const unroll = (r0, r1, light, zones, grain) => {
    const SUB = 4,
      n = Math.ceil((r1 - r0) * 2) + 2,
      m = n * SUB,
      map = new Float32Array(n * GA * 3),
      rnd = rng((41 + r0) | 0);
    let v = 0;
    for (let i = 0; i < m; i++) {
      const r = r0 + i / (2 * SUB);
      let z = zones[zones.length - 1];
      for (let q = 0; q < zones.length; q++)
        if (r < zones[q][1]) {
          z = zones[q];
          break;
        }
      const u = clamp((r - z[0]) / (z[1] - z[0])),
        slope = typeof z[4] === 'function' ? z[4](u, r) : z[4];
      if (i % 2 === 0) v = v * 0.3 + (rnd() - 0.5) * 0.7;
      const gain = ((z[5] === undefined ? 1 : typeof z[5] === 'function' ? z[5](u, r) : z[5]) * (1 + v * (z[3] ? 0.12 : grain))) / SUB,
        lut = z[3] ? light.gloss : light.satin;
      const gi = clamp((slope / DEG + 72) / 3, 0, GN - 1.001),
        ga = gi | 0,
        gb = gi - ga;
      let j = ga * GA * 3,
        h = j + GA * 3,
        o = ((i / SUB) | 0) * GA * 3;
      for (let a = 0; a < GA * 3; a++) ((map[o++] += tone((lut[j] + (lut[h] - lut[j]) * gb) * z[2][a % 3]) * gain), j++, h++);
    }
    return { map, n, r0 };
  };
  const angle = (y, x) => {
    // угол в градусах 0…360, быстрое приближение
    const ax = x < 0 ? -x : x,
      ay = y < 0 ? -y : y,
      a = ax > ay ? ay / ax : ax / (ay || 1e-9),
      q = a * a;
    let r = ((-0.0464964749 * q + 0.15931422) * q - 0.327622764) * q * a + a;
    if (ay > ax) r = 1.57079637 - r;
    if (x < 0) r = 3.14159274 - r;
    if (y < 0) r = 6.28318531 - r;
    r *= 57.2957795;
    return r >= 360 ? 0 : r;
  };
  const AGE = (() => {
    const rnd = rng(5),
      a = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) a[i] = rnd();
    const b = new Float32Array(4096);
    for (let i = 0; i < 4096; i++) {
      let q = 0;
      for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) q += a[((((i >> 6) + y) & 63) << 6) | (((i & 63) + x) & 63)];
      b[i] = 1 + (q / 9 - 0.5) * 0.34;
    }
    return b;
  })(); // пятна времени
  const lathe = (r0, r1, q, light, zones, knurl) => {
    const { map, n } = unroll(r0, r1, light, zones, 0.3),
      R = Math.ceil(r1 * q) + 2,
      size = R * 2,
      c = sheet(size, size),
      g = c.getContext('2d'),
      img = g.createImageData(size, size),
      px = img.data;
    for (let y = 0; y < size; y++) {
      const dy = (y + 0.5 - R) / q,
        o2 = (r1 + 1) * (r1 + 1) - dy * dy;
      if (o2 <= 0) continue;
      const xo = Math.sqrt(o2) * q,
        i2 = (r0 - 1) * (r0 - 1) - dy * dy,
        xi = i2 > 0 ? Math.sqrt(i2) * q : 0;
      for (let side = 0; side < 2; side++) {
        const from = Math.max(0, Math.floor(side ? R + xi : R - xo)),
          to = Math.min(size, Math.ceil(side ? R + xo : R - xi));
        for (let x = from; x < to; x++) {
          const dx = (x + 0.5 - R) / q,
            r = Math.sqrt(dx * dx + dy * dy),
            edge = Math.min((r - r0) * q + 0.5, (r1 - r) * q + 0.5);
          if (edge <= 0) continue;
          let f = (r - r0) * 2;
          f = f < 0 ? 0 : f > n - 2 ? n - 2 : f;
          let th = angle(dy, dx);
          const k = f | 0,
            e = f - k,
            o = (y * size + x) * 4,
            row = k * GA;
          let m = AGE[(((y >> 4) & 63) << 6) | ((x >> 4) & 63)],
            w = 1;
          if (knurl && r > knurl.a && r < knurl.b) {
            // насечка: у каждого зубчика две грани, и свет ловит то одна, то другая
            const z = ((th * knurl.n) / 360) % 1,
              lap = Math.min(1, (r - knurl.a) * 0.15, (knurl.b - r) * 0.15);
            w = clamp((0.5 - Math.abs(z - 0.25) * 2) * 5 + 0.5);
            m *= mix(0.8, 0.22 + 1.05 * Math.min(1, Math.abs(z - 0.5) * 2.6), lap);
            const i = (row + (((th + 282) | 0) % 360)) * 3,
              v = m * (1 - w);
            px[o] = map[i] * v;
            px[o + 1] = map[i + 1] * v;
            px[o + 2] = map[i + 2] * v;
            th = (th + 78) % 360;
            m *= w;
          }
          const a = th | 0,
            b = th - a,
            i = (row + (a % GA)) * 3,
            j = (row + ((a + 1) % GA)) * 3,
            d = GA * 3,
            e0 = (1 - e) * m,
            e1 = e * m,
            b0 = 1 - b;
          px[o] += (map[i] * b0 + map[j] * b) * e0 + (map[i + d] * b0 + map[j + d] * b) * e1;
          px[o + 1] += (map[i + 1] * b0 + map[j + 1] * b) * e0 + (map[i + d + 1] * b0 + map[j + d + 1] * b) * e1;
          px[o + 2] += (map[i + 2] * b0 + map[j + 2] * b) * e0 + (map[i + d + 2] * b0 + map[j + d + 2] * b) * e1;
          px[o + 3] = edge >= 1 ? 255 : edge * 255;
        }
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  };

  // Градиент по кругу для деталей, которые крутятся: свет стоит на месте, металл движется
  const turned = (g, lut, slope, metal, gain = 1, stops = 60) => {
    const col = th => sample(lut, slope, th).map((v, k) => tone(v * metal[k] * gain));
    if (!g.createConicGradient) {
      const l = g.createLinearGradient(-300, -380, 300, 380);
      for (let i = 0; i <= 8; i++) l.addColorStop(i / 8, css(col(-2.2 + (i / 8) * PI)));
      return l;
    }
    const p = g.createConicGradient(0, 0, 0);
    for (let i = 0; i <= stops; i++) p.addColorStop(i / stops, css(col((i / stops) * TAU)));
    return p;
  };

  const half = img => {
    const c = sheet(img.width / 2, img.height / 2);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  };
  // Мягкая уменьшенная копия
  const blur = img => {
    const a = half(half(img)),
      c = sheet(a.width, a.height),
      g = c.getContext('2d');
    [
      [-0.7, -0.7],
      [0.7, -0.7],
      [-0.7, 0.7],
      [0.7, 0.7],
    ].forEach(([x, y], n) => {
      g.globalAlpha = 1 / (n + 1);
      g.drawImage(a, x, y);
    });
    return c;
  };
  const glow = (r, stops) => {
    const c = sheet(r * 2, r * 2),
      g = c.getContext('2d'),
      p = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([k, s]) => p.addColorStop(k, s));
    g.fillStyle = p;
    g.fillRect(0, 0, r * 2, r * 2);
    return c;
  };

  function forge(g) {
    const light = { satin: bakeLight(0.27), gloss: bakeLight(0.06) },
      kit = { light };

    // Передний обод: золочёные канавки, валик, накатка
    kit.hood = lathe(
      724,
      962,
      0.8,
      light,
      [
        [724, 733, GOLD, 1, 0.8],
        [733, 768, GOLD, 1, u => 1.2 - 2.4 * u],
        [768, 777, SOOT, 0, u => 0.9 - 1.8 * u, 0.5],
        [777, 828, BRASS, 0, u => Math.sin(u * TAU * 6) * 0.72, u => 0.5 + 0.5 * Math.cos(u * TAU * 6 + 2.4) * 0.8 + 0.1],
        [828, 836, GOLD, 1, 0.95],
        [836, 868, BRASS, 0, 0.04, 0.82],
        [868, 872, GOLD, 1, -0.8],
        [872, 880, SOOT, 0, -0.4, 0.5],
        [880, 930, GOLD, 0, 0.74],
        [930, 962, GOLD, 1, u => -0.12 - 1.15 * u, u => 1 - 0.5 * u],
      ],
      { a: 881, b: 929, n: 240 },
    );

    // Девять ламелей, каждая со своим светом
    const skin = unroll(
      0,
      226,
      light,
      [
        [0, 2.4, GOLD, 1, 0.82, 1.15],
        [2.4, 4.6, SOOT, 0, 0, 0.7],
        [4.6, 230, BLADE, 0, u => 0.2 - 0.46 * u, u => 1.1 - 0.45 * u],
      ],
      0.13,
    );
    kit.blades = [];
    for (let i = 0; i < NB; i++) kit.blades.push(forgeBlade(i, skin));

    // Краски для движущихся деталей
    kit.paint = {
      house: turned(g, light.satin, 0.05, [0.2, 0.155, 0.12]),
      lip: turned(g, light.gloss, 0.75, GOLD, 1.1),
      rib: turned(g, light.satin, 0.62, [0.3, 0.19, 0.1], 0.8),
      ribEdge: turned(g, light.gloss, 0.5, GOLD, 1),
      ring: turned(g, light.satin, 0, GOLD, 1.02),
      gears: [GOLD, STEEL, COPPER, BRASS].map(m => ({
        face: turned(g, light.satin, 0.02, m, 1.05),
        rise: turned(g, light.gloss, 0.85, m, 1.05),
        fall: turned(g, light.gloss, -0.85, m, 0.8),
        hub: turned(g, light.gloss, 0.4, m, 1.2),
      })),
    };
    kit.under = g.createRadialGradient(0, 0, RO - 46, 0, 0, RO + 1);
    [
      [0, 0],
      [0.45, 0.1],
      [0.8, 0.34],
      [1, 0.72],
    ].forEach(([k, a]) => kit.under.addColorStop(k, 'rgba(8,4,2,' + a + ')'));
    kit.deep = g.createRadialGradient(0, 0, RV - 74, 0, 0, RV + 6);
    [
      [0, 0],
      [0.5, 0.16],
      [1, 0.74],
    ].forEach(([k, a]) => kit.deep.addColorStop(k, 'rgba(6,3,1,' + a + ')'));

    // Мелочи и колёса
    kit.ring = forgeRing(kit.paint);
    kit.wheels = TRAIN.map((w, i) => forgeWheel(w, REST[i], kit.paint.gears[w.metal]));
    kit.pin = forgePin(light, GOLD, 13);
    kit.rivet = forgePin(light, STEEL, 13, true);
    kit.bulb = {
      amber: glow(32, [
        [0, 'rgba(255,226,160,1)'],
        [0.12, 'rgba(255,196,96,.95)'],
        [0.35, 'rgba(255,150,48,.32)'],
        [1, 'rgba(255,120,30,0)'],
      ]),
      ruby: glow(32, [
        [0, 'rgba(255,190,150,1)'],
        [0.12, 'rgba(238,84,60,.95)'],
        [0.35, 'rgba(214,44,40,.32)'],
        [1, 'rgba(190,20,30,0)'],
      ]),
      green: glow(32, [
        [0, 'rgba(214,240,180,1)'],
        [0.12, 'rgba(120,196,110,.95)'],
        [0.35, 'rgba(60,150,84,.3)'],
        [1, 'rgba(20,110,60,0)'],
      ]),
    };
    kit.lamp = glow(120, [
      [0, 'rgba(255,214,140,.62)'],
      [0.3, 'rgba(255,178,86,.34)'],
      [0.65, 'rgba(230,130,50,.1)'],
      [1, 'rgba(200,100,30,0)'],
    ]);
    kit.shade = glow(200, [
      [0, 'rgba(14,7,3,.7)'],
      [0.55, 'rgba(14,7,3,.5)'],
      [0.8, 'rgba(14,7,3,.2)'],
      [1, 'rgba(14,7,3,0)'],
    ]);
    kit.plate = forgePlate(light, kit.shade); // плата с перлажем и кольцо с рисками
    kit.dust = forgeDust();
    kit.mist = forgeMist();
    kit.speck = glow(8, [
      [0, 'rgba(255,240,204,1)'],
      [0.45, 'rgba(255,212,128,.95)'],
      [1, 'rgba(255,170,70,0)'],
    ]);
    kit.star = forgeStar();
    kit.spark = forgeSpark();
    kit.fir = forgeFir();
    kit.ball = forgeBall();
    kit.firStill = sheet(904, 904);
    {
      const f = kit.firStill.getContext('2d');
      f.translate(452, 452);
      f.scale(452, 452);
      paintFir(f, { ux: 1, uy: 0, c: 1, sn: 0 }, kit);
    }
    kit.tunnel = forgeTunnel(kit);
    // Размытые копии для пролёта: у самой камеры оправа уже не в фокусе
    kit.hoodFar = blur(kit.hood);
    kit.plateFar = blur(kit.plate);
    kit.hoodHalf = half(kit.hood);
    kit.plateHalf = half(kit.plate);
    return kit;
  }

  function forgePin(light, metal, r, slot) {
    const q = 3,
      R = r * q,
      c = sheet(R * 2 + 6, R * 2 + 6),
      g = c.getContext('2d');
    g.translate(R + 3, R + 3);
    g.fillStyle = 'rgba(5,2,1,.6)';
    g.beginPath();
    g.arc(q, q * 1.5, R, 0, TAU);
    g.fill();
    g.fillStyle = turned(g, light.gloss, 0.7, metal, 1, 40);
    g.beginPath();
    g.arc(0, 0, R - 2, 0, TAU);
    g.fill();
    g.fillStyle = turned(g, light.gloss, 0.3, metal, 1.05, 40);
    g.beginPath();
    g.arc(0, 0, R * 0.74, 0, TAU);
    g.fill();
    if (slot) {
      g.rotate(0.6);
      g.fillStyle = 'rgba(12,8,6,.9)';
      g.fillRect(-R * 0.7, -R * 0.13, R * 1.4, R * 0.26);
      g.fillStyle = 'rgba(255,220,170,.35)';
      g.fillRect(-R * 0.7, R * 0.13, R * 1.4, q * 0.6);
    }
    return c;
  }

  function forgePlate(light, shade) {
    const R = 792,
      c = sheet(R * 2, R * 2),
      g = c.getContext('2d');
    g.translate(R, R);
    const ring = (a, b) => {
      g.beginPath();
      g.arc(0, 0, b, 0, TAU);
      g.arc(0, 0, a, 0, TAU, true);
    };
    g.fillStyle = turned(g, light.satin, 0.05, [0.2, 0.125, 0.07]);
    ring(560, R - 1);
    g.fill();
    // Перлаж: круговая шлифовка, как у часовых мостов
    const spot = sheet(34, 34),
      s = spot.getContext('2d');
    s.translate(17, 17);
    s.fillStyle = turned(s, light.satin, 0.1, [0.27, 0.172, 0.096], 1, 48);
    s.beginPath();
    s.arc(0, 0, 15.5, 0, TAU);
    s.fill();
    s.strokeStyle = 'rgba(10,5,2,.38)';
    s.lineWidth = 1;
    s.beginPath();
    s.arc(0, 0, 15.5, 0, TAU);
    s.stroke();
    for (let k = 3; k < 15; k += 2.4) {
      s.strokeStyle = 'rgba(255,214,150,.07)';
      s.beginPath();
      s.arc(0, 0, k, 0, TAU);
      s.stroke();
    }
    g.globalAlpha = 0.42;
    for (let r = 604, row = 0; r < R + 12; r += 21, row++) {
      const n = Math.round((TAU * r) / 21);
      for (let i = 0; i < n; i++) {
        const a = ((i + (row % 2) * 0.5) / n) * TAU;
        g.drawImage(spot, r * Math.cos(a) - 17, r * Math.sin(a) - 17);
      }
    }
    g.globalAlpha = 1;
    // Общий свет и тень по плате
    g.globalCompositeOperation = 'source-atop';
    let v = g.createRadialGradient(0, 0, 575, 0, 0, R);
    [
      [0, 0.8],
      [0.09, 0.3],
      [0.4, 0.04],
      [0.75, 0.3],
      [1, 0.92],
    ].forEach(([k, a]) => v.addColorStop(k, 'rgba(7,3,1,' + a + ')'));
    g.fillStyle = v;
    ring(560, R);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    // Точёное кольцо и колея зубчатого обода
    const lip = lathe(449, 594, 1, light, [
      [449, 456, GOLD, 1, 0.85],
      [456, 460, GOLD, 1, 0],
      [460, 463, SOOT, 0, -0.5, 0.7],
      [463, 505, GOLD, 0, 0.02, 0.92],
      [505, 508, GOLD, 1, -0.8],
      [508, 515, WINE, 1, u => 0.5 - u, 1.2],
      [515, 517, GOLD, 1, 0.6],
      [517, 523, GOLD, 1, -0.9],
      [523, 584, SOOT, 0, u => (u < 0.1 ? -0.8 : u > 0.93 ? 0.8 : 0), u => 0.55 + 0.3 * Math.sin(u * 40)],
      [584, 594, BRASS, 1, 0.9],
    ]);
    g.drawImage(lip, -lip.width / 2, -lip.height / 2);
    TRAIN.forEach(w => g.drawImage(shade, w.x + 7 - w.r * 1.3, w.y + 12 - w.r * 1.3, w.r * 2.6, w.r * 2.6));
    // Риски: длинные через десять градусов, короткие через два
    for (let i = 0; i < 180; i++) {
      const long = i % 5 === 0,
        a = i * 2 * DEG,
        x = Math.cos(a),
        y = Math.sin(a),
        r0 = long ? 470 : 482,
        r1 = 502;
      g.lineWidth = long ? 2.6 : 1.5;
      g.strokeStyle = 'rgba(255,232,176,.55)';
      g.beginPath();
      g.moveTo(r0 * x + 0.9, r0 * y + 1.1);
      g.lineTo(r1 * x + 0.9, r1 * y + 1.1);
      g.stroke();
      g.strokeStyle = 'rgba(30,14,5,.92)';
      g.beginPath();
      g.moveTo(r0 * x, r0 * y);
      g.lineTo(r1 * x, r1 * y);
      g.stroke();
    }
    return c;
  }

  // Ламель: вороная сталь, шлифованная вдоль дуги, с полированной кромкой
  function forgeBlade(i, skin) {
    const [cx, cy] = heart(i, BMAX),
      ax = RP * Math.cos(axis(i)),
      ay = RP * Math.sin(axis(i)),
      rnd = rng(900 + i * 17);
    let x0 = 1e9,
      y0 = 1e9,
      x1 = -1e9,
      y1 = -1e9; // какие места ламели хоть раз бывают видны
    for (let n = 1; n <= 24; n++) {
      const b = (BMAX * n) / 24,
        [, , a, d] = heart(i, b),
        tc = Math.cos(BMAX - b),
        ts = Math.sin(BMAX - b);
      for (let r = RO - d; r <= RV + 8; r += 7) {
        const w = Math.acos(clamp((r * r + d * d - RO * RO) / (2 * Math.max(r, 0.01) * d), -1, 1));
        for (let m = 0; m <= 5; m++) {
          const f = a + w + (STEP * m) / 5,
            x = r * Math.cos(f) - ax,
            y = r * Math.sin(f) - ay,
            px = ax + x * tc - y * ts,
            py = ay + x * ts + y * tc;
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y0 = Math.min(y0, py);
          y1 = Math.max(y1, py);
        }
      }
    }
    x0 = Math.floor(x0) - 6;
    y0 = Math.floor(y0) - 6;
    const w = Math.ceil(x1 - x0) + 6,
      h = Math.ceil(y1 - y0) + 6,
      c = sheet(w, h),
      g = c.getContext('2d'),
      img = g.createImageData(w, h),
      px = img.data;
    const map = skin.map,
      D = GA * 3;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 + x0 - cx,
          dy = y + 0.5 + y0 - cy,
          r = Math.sqrt(dx * dx + dy * dy) - RO;
        if (r < -3 || r > 224) continue;
        const th = angle(dy, dx),
          f = r > 0 ? r * 2 : 0,
          k = f | 0,
          e = f - k,
          a = th | 0,
          b = th - a,
          p = (k * GA + (a % GA)) * 3,
          q = (k * GA + ((a + 1) % GA)) * 3,
          o = (y * w + x) * 4;
        let u = map[p] + (map[q] - map[p]) * b,
          v = map[p + D] + (map[q + D] - map[p + D]) * b;
        px[o] = u + (v - u) * e;
        u = map[p + 1] + (map[q + 1] - map[p + 1]) * b;
        v = map[p + D + 1] + (map[q + D + 1] - map[p + D + 1]) * b;
        px[o + 1] = u + (v - u) * e;
        u = map[p + 2] + (map[q + 2] - map[p + 2]) * b;
        v = map[p + D + 2] + (map[q + D + 2] - map[p + D + 2]) * b;
        px[o + 2] = u + (v - u) * e;
        px[o + 3] = 255;
      }
    g.putImageData(img, 0, 0);
    // Следы трения соседних ламелей
    g.translate(-x0, -y0);
    g.lineCap = 'round';
    for (let k = 0; k < 26; k++) {
      const r = RO + 8 + rnd() * 170,
        a = Math.atan2(-cy, -cx) + (rnd() - 0.55) * 1.1,
        l = 0.05 + rnd() * 0.3;
      g.lineWidth = 0.5 + rnd() * 0.9;
      g.strokeStyle = rnd() < 0.6 ? 'rgba(255,224,180,' + (0.05 + rnd() * 0.13) + ')' : 'rgba(10,5,2,' + (0.12 + rnd() * 0.2) + ')';
      g.beginPath();
      g.arc(cx + (rnd() - 0.5) * 26, cy + (rnd() - 0.5) * 26, r, a, a + l);
      g.stroke();
    }
    return { skin: g.createPattern(c, 'no-repeat'), x: x0, y: y0, ax, ay };
  }

  // Блёстки: летят по спирали от ламелей; скорость, размер и глубина известны заранее
  function forgeDust() {
    const rnd = rng(2027),
      list = [];
    for (let i = 0; i < 170; i++) {
      const near = Math.pow(rnd(), 2.4),
        arm = i % NB;
      list.push({
        a: axis(arm) + 1.1 + (rnd() - 0.5) * 0.62,
        r: 90 + rnd() * 240,
        v: 560 + rnd() * 1050 + near * 1500,
        spin: 0.34 + rnd() * 0.5,
        born: Math.pow(rnd(), 1.4) * 0.3,
        life: 0.6 + rnd() * 0.5,
        size: 1.5 + rnd() * 2.4 + near * 8,
        near,
        phase: rnd() * TAU,
        rate: 8 + rnd() * 15,
        hue: rnd() < 0.1 ? 'ruby' : rnd() < 0.08 ? 'green' : 'amber',
      });
    }
    return list;
  }

  // Пар блёсток: пылинки выстроены в девять рукавов, закрученных как кромки ламелей
  function forgeMist() {
    const rnd = rng(31),
      list = [];
    for (let i = 0; i < 1500; i++) {
      const u = Math.pow(rnd(), 0.8),
        off = (rnd() + rnd() + rnd() - 1.5) / 1.5;
      list.push([
        (i % NB) * STEP + 0.9 + 1.5 * u + off * (0.1 + 0.1 * u),
        u,
        1.3 + Math.pow(rnd(), 3) * 4.2,
        (0.5 + 0.5 * rnd()) * (1 - 0.6 * Math.abs(off)),
        rnd() * TAU,
        5 + rnd() * 9,
      ]);
    }
    return list;
  }

  function forgeBall() {
    const n = 132,
      r = 60,
      c = sheet(n, n),
      g = c.getContext('2d');
    g.translate(n / 2, n / 2);
    let p = g.createRadialGradient(-20, -24, 4, 0, 0, r);
    [
      [0, '#f08a6a'],
      [0.2, '#c8303a'],
      [0.62, '#7c0f1f'],
      [1, '#2c030a'],
    ].forEach(([k, q]) => p.addColorStop(k, q));
    g.fillStyle = p;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    p = g.createRadialGradient(16, 26, 6, 10, 20, 44);
    p.addColorStop(0, 'rgba(255,150,70,.4)');
    p.addColorStop(1, 'rgba(255,120,60,0)');
    g.fillStyle = p;
    g.beginPath();
    g.arc(0, 0, r, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,232,196,.72)';
    g.beginPath();
    g.ellipse(-22, -28, 11, 6.5, -0.7, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(210,224,240,.4)';
    g.fillRect(20, -30, 7, 10);
    g.fillRect(29, -28, 6, 9);
    g.fillRect(20, -18, 7, 9);
    g.fillRect(29, -17, 6, 8);
    return c;
  }

  // Летящая искра: яркая голова, тающий хвост
  function forgeSpark() {
    const w = 128,
      h = 24,
      c = sheet(w, h),
      g = c.getContext('2d'),
      p = g.createLinearGradient(0, 0, w, 0);
    [
      [0, 0],
      [0.55, 0.14],
      [0.86, 0.8],
      [0.92, 1],
      [1, 0],
    ].forEach(([k, a]) => p.addColorStop(k, 'rgba(255,' + Math.round(172 + 50 * k) + ',' + Math.round(70 + 90 * k) + ',' + a + ')'));
    g.fillStyle = p;
    g.beginPath();
    g.moveTo(0, h / 2);
    g.quadraticCurveTo(w * 0.8, h * 0.5 - 5, w - 8, h / 2 - 4.5);
    g.quadraticCurveTo(w, h / 2, w - 8, h / 2 + 4.5);
    g.quadraticCurveTo(w * 0.8, h * 0.5 + 5, 0, h / 2);
    g.fill();
    return c;
  }

  // Звёздочка блика: мягкие лучи, без белого пятна
  function forgeStar() {
    const n = 160,
      c = sheet(n, n),
      g = c.getContext('2d');
    g.translate(n / 2, n / 2);
    for (let k = 0; k < 4; k++) {
      const l = k % 2 ? 34 : 76,
        w = k % 2 ? 1.6 : 2.4,
        p = g.createLinearGradient(-l, 0, l, 0);
      [
        [0, 0],
        [0.38, 0.16],
        [0.5, 0.95],
        [0.62, 0.16],
        [1, 0],
      ].forEach(([q, a]) => p.addColorStop(q, 'rgba(255,222,150,' + a + ')'));
      g.save();
      g.rotate((k * PI) / 4 + 0.12);
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(-l, 0);
      g.quadraticCurveTo(0, -w, l, 0);
      g.quadraticCurveTo(0, w, -l, 0);
      g.fill();
      g.restore();
    }
    const p = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    [
      [0, 0.85],
      [0.16, 0.5],
      [0.45, 0.13],
      [1, 0],
    ].forEach(([q, a]) => p.addColorStop(q, 'rgba(255,206,120,' + a + ')'));
    g.fillStyle = p;
    g.fillRect(-30, -30, 60, 60);
    return c;
  }

  // Ёлка у окна, ветка у самого стекла и гирлянда: точки комнаты, их отражение считается на сфере
  function forgeFir() {
    const rnd = rng(77),
      tones = [[], [], []],
      lights = [],
      wire = [],
      X = -1.85,
      Z = 2.35;
    const twig = (x0, y0, x1, y1, z, n, len) => {
      const dx = x1 - x0,
        dy = y1 - y0,
        l = Math.hypot(dx, dy),
        ux = dx / l,
        uy = dy / l;
      tones[0].push(x0, y0, z, x1, y1, z);
      for (let i = 0; i < n; i++)
        for (let s = -1; s <= 1; s += 2) {
          const u = (i + rnd()) / n,
            a = (0.42 + rnd() * 0.55) * s,
            q = len * (1.08 - 0.5 * u) * (0.6 + rnd() * 0.65),
            c = Math.cos(a),
            k = Math.sin(a),
            x = x0 + dx * u,
            y = y0 + dy * u,
            v = rnd();
          tones[v < 0.5 ? 0 : v < 0.84 ? 1 : 2].push(x, y, z, x + (ux * c - uy * k) * q, y + (ux * k + uy * c) * q, z);
        }
    };
    for (let k = 0; k < 17; k++) {
      const h = k / 16,
        y = -1.62 + h * 2.85,
        w = 0.1 + h * 1.0;
      [-1, 1, -0.52, 0.52].forEach((d, j) =>
        twig(X, y - 0.05, X + d * w, y + w * (0.34 - 0.1 * Math.abs(d)) + rnd() * 0.05, Z - (j > 1 ? 0.1 : 0), 5 + Math.round(w * (j > 1 ? 8 : 16)), 0.12 + 0.05 * h),
      );
    }
    for (let i = 0; i < 15; i++) {
      const h = 0.12 + (0.86 * i) / 14,
        w = (0.1 + h) * 0.8;
      lights.push([X + w * Math.sin(i * 2.4), -1.62 + h * 2.85 + 0.1, Z - 0.15, ['amber', 'ruby', 'amber', 'green', 'amber'][i % 5], 0.72]);
    }
    for (let i = 0; i < 17; i++) {
      const u = i / 16,
        q = [mix(-1.75, 3.5, u), -1.95 - 0.3 * u + 0.42 * Math.sin(u * PI) * (1 + 0.35 * Math.sin(u * TAU * 1.5)), mix(2.4, 1.6, u)];
      wire.push(q);
      lights.push([q[0], q[1], q[2], ['amber', 'amber', 'ruby', 'amber', 'green'][i % 5], 1]);
    }
    let px = 0.15,
      py = 1.5;
    for (let k = 1; k <= 9; k++) {
      const u = k / 9,
        x = 0.15 + 1.95 * u,
        y = 1.5 - 0.62 * u * u - 0.12 * u;
      twig(px, py, x, y, 1.05, 12, 0.24 - 0.07 * u);
      if (k % 2 && k < 8) {
        twig(x, y, x + 0.34, y - 0.32, 1.05, 11, 0.17);
        twig(x, y, x + 0.4, y + 0.16, 1.05, 11, 0.17);
      }
      px = x;
      py = y;
    }
    return { tones: tones.map(l => new Float32Array(l)), lights, wire, star: [X, -1.8, Z], ball: [0.62, 1.56, 1.25] };
  }

  /* ───────── Ход: где объектив, как повёрнут, насколько закрыт ───────── */

  // Инерция: swing влетает с разгона; heavy трогается плавно, проскакивает и возвращается
  const swing = (u, damp, freq) => Math.exp(-damp * u) * Math.cos(freq * u);
  const heavy = (u, damp, freq) => Math.exp(-damp * u) * (Math.cos(freq * u) + (damp / freq) * Math.sin(freq * u));
  function pose(t) {
    const u = Math.max(0, t - ENTER),
      rest = 1 - soft(span(t, 0.74, 0.868)),
      out = Math.max(0, t - 1.03),
      jolt = t > SHUT && t < RELEASE ? Math.exp(-(t - SHUT) * 46) * Math.sin((t - SHUT) * 105) : 0; // отдача щелчка
    const p = { ux: Math.cos(24 * DEG), uy: Math.sin(24 * DEG) };
    p.x = 800 + 1270 * swing(u, 5.5, 2.7) * rest + Math.round(jolt * 5);
    p.y = 450 + 520 * swing(u, 6, 2.4) * rest + Math.round(jolt * 8);
    p.s = Math.exp(Math.log(0.49) * heavy(u, 7.6, 5.4) * rest + 3.65 * Math.pow(out, 1.24)) * mix(0.89, 1, soft(span(t, 0.4, 0.87))); // и медленный наезд до самого щелчка
    p.tilt = 75 * DEG * heavy(u, 6, 7) * rest;
    p.roll = -38 * DEG * heavy(u, 5.6, 5.4) * rest + 0.34 * Math.pow(out * 1.9, 2);
    p.shut = t < RELEASE ? Math.pow(span(t, 0.42, SHUT), 1.9) : 1 - Math.pow(Math.sin((span(t, RELEASE, 1.31) * PI) / 2), 1.15);
    p.drive = (t < SHUT ? p.shut : t < RELEASE ? 1 + jolt * 0.035 : p.shut) * 24 * DEG;
    p.c = Math.cos(p.tilt);
    p.sn = Math.sin(p.tilt);
    return p;
  }

  /* ───────── Рисование ───────── */

  let ctx = null,
    kit = null;

  // Встать в плоскость объектива на глубине z: масштаб, наклон, поворот вокруг оси
  const plane = (g, p, z, roll) => {
    const s = persp(z, p.s),
      ox = p.x + p.ux * p.sn * z * s,
      oy = p.y + p.uy * p.sn * z * s,
      a = p.ux,
      b = p.uy,
      c = p.c;
    g.setTransform(s * (a * a * c + b * b), s * (a * b * (c - 1)), s * (a * b * (c - 1)), s * (b * b * c + a * a), ox, oy);
    if (roll) g.rotate(roll);
    return s;
  };
  const annulus = (g, a, b) => {
    g.beginPath();
    g.arc(0, 0, b, 0, TAU);
    g.moveTo(a, 0);
    g.arc(0, 0, a, 0, TAU, true);
  };
  const stamp = (g, img, q, hole) => {
    // q — пикселей на единицу, hole — радиус проёма: пустую середину не трогаем
    const n = img.width,
      c = n / 2,
      h = Math.floor(hole * q * 0.7) - 2,
      a = Math.floor(c - h) + 1,
      put = (x, y, w, k) => g.drawImage(img, x, y, w, k, (x - c) / q, (y - c) / q, w / q, k / q);
    put(0, 0, n, a);
    put(0, n - a, n, a);
    put(0, a - 2, a, n - 2 * a + 4);
    put(n - a, a - 2, a, n - 2 * a + 4);
  };

  // Корпус объектива, пока он повёрнут боком
  const BODY = [
    [-900, -640, 700, 700, 0],
    [-640, -600, 700, 840, 1],
    [-600, -430, 840, 840, 0],
    [-430, -400, 840, 930, 1],
    [-400, -210, 930, 930, 2],
    [-210, -180, 930, 880, 1],
    [-180, -30, 880, 880, 0],
    [-30, 0, 880, 950, 1],
    [0, 138, 950, 955, 1],
  ];
  function drawBody(g, p) {
    const turn = Math.atan2(p.uy, p.ux);
    BODY.forEach(([z0, z1, r0, r1, kind]) => {
      const s0 = persp(z0, p.s),
        s1 = persp(z1, p.s),
        x0 = p.sn * z0 * s0,
        x1 = p.sn * z1 * s1,
        a = r0 * s0,
        b = r1 * s1;
      g.setTransform(1, 0, 0, 1, p.x, p.y);
      g.rotate(turn);
      const f = g.createLinearGradient(0, -b, 0, b),
        tint = kind === 1 ? GOLD : BRASS;
      for (let i = 0; i <= 14; i++) {
        const v = -1 + i / 7,
          th = turn + PI + Math.asin(clamp(v, -1, 1)),
          c = sample(kit.light.satin, -0.62, th),
          m = (kind === 1 ? 0.62 : 0.4) * (1 - 0.6 * v * v * v * v);
        f.addColorStop(i / 14, css([tone(c[0] * tint[0] * m), tone(c[1] * tint[1] * m), tone(c[2] * tint[2] * m)]));
      }
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(x0, -a);
      g.lineTo(x1 + 2, -b);
      g.ellipse(x1 + 2, 0, b * p.c, b, 0, -PI / 2, PI / 2, true);
      g.lineTo(x0, a);
      g.ellipse(x0, 0, a * p.c, a, 0, PI / 2, PI * 1.5);
      g.fill();
      const lines = (n, w, dark, dx) => {
        g.lineWidth = w;
        g.strokeStyle = dark;
        g.beginPath();
        for (let i = 0; i <= n; i++) {
          const an = PI / 2 + (i / n) * PI,
            cs = Math.cos(an) * p.c,
            sn = Math.sin(an);
          g.moveTo(x0 + a * cs + dx, a * sn + dx);
          g.lineTo(x1 + b * cs + dx, b * sn + dx);
        }
        g.stroke();
      };
      if (kind === 2) {
        lines(96, 2.6 * p.s, 'rgba(24,11,4,.75)', 0);
        lines(96, 1.3 * p.s, 'rgba(255,214,140,.4)', 2.4 * p.s);
      }
      const hoop = (k, w, c) => {
        const x = mix(x0, x1, k),
          r = mix(a, b, k);
        g.lineWidth = w * p.s;
        g.strokeStyle = c;
        g.beginPath();
        g.ellipse(x, 0, r * p.c, r, 0, PI / 2, PI * 1.5);
        g.stroke();
      };
      if (kind === 0)
        for (let k = 1; k < 7; k++) {
          hoop(k / 7, 4, 'rgba(26,12,4,.55)');
          hoop(k / 7 + 0.03, 1.6, 'rgba(255,222,150,.35)');
        }
      hoop(1, 3, 'rgba(255,226,160,.5)');
      hoop(0, 5, 'rgba(20,9,3,.6)');
    });
  }

  function drawInside(g, p) {
    g.save();
    plane(g, p, 0, 0);
    g.beginPath();
    g.arc(0, 0, 456, 0, TAU);
    g.clip();
    g.fillStyle = '#0a0503';
    g.fill();
    plane(g, p, -640, 0);
    g.globalCompositeOperation = 'destination-out';
    g.beginPath();
    g.arc(0, 0, 430, 0, TAU);
    g.fill();
    g.globalCompositeOperation = 'source-over';
    const hoops = r => {
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        plane(g, p, -636 + k * 54, 0);
        g.moveTo(r + k * 2, 0);
        g.arc(0, 0, r + k * 2, 0, TAU);
      }
      plane(g, p, -470, 0);
    };
    hoops(432);
    g.lineWidth = 9;
    g.strokeStyle = '#2b1a0d';
    g.stroke();
    hoops(428);
    g.lineWidth = 1.7;
    g.strokeStyle = kit.paint.ribEdge;
    g.stroke();
    g.restore();
  }

  // После щелчка по кромкам пробегает тёплый блик
  function drawRun(g, p, t) {
    const run = span(t, SHUT, 1.05);
    if (run <= 0 || run >= 1) return;
    plane(g, p, -260, p.roll);
    const q = 20 + 420 * run,
      f = g.createRadialGradient(0, 0, Math.max(0, q - 110), 0, 0, q + 40),
      a = 0.85 * Math.sin(run * PI),
      b = BMAX * p.shut,
      rim = 352,
      d = 2 * RP * Math.sin(b / 2),
      w = Math.acos(clamp((rim * rim + d * d - RO * RO) / (2 * rim * d), -1, 1));
    f.addColorStop(0, 'rgba(255,196,96,0)');
    f.addColorStop(0.7, 'rgba(255,214,130,' + a + ')');
    f.addColorStop(1, 'rgba(255,190,90,0)');
    g.strokeStyle = f;
    g.beginPath();
    for (let i = 0; i < NB; i++) {
      const [cx, cy, a0] = heart(i, b),
        x = rim * Math.cos(a0 + w),
        y = rim * Math.sin(a0 + w);
      g.moveTo(x, y);
      g.arc(cx, cy, RO, Math.atan2(y - cy, x - cx), Math.atan2(-cy, -cx));
    }
    g.globalAlpha = 0.22;
    g.lineWidth = 7;
    g.stroke();
    g.globalAlpha = 1;
    g.lineWidth = 2.2;
    g.stroke();
  }

  function drawIris(g, p) {
    const k = p.shut,
      z = -260;
    plane(g, p, z, p.roll);
    if (k > 0.001) {
      const b = BMAX * k,
        rim = rimOf(b);
      g.fillStyle = '#0c0705';
      g.beginPath();
      g.arc(0, 0, rim, 0, TAU);
      if (k < 1)
        for (let i = 0; i < NB; i++) {
          const [cx, cy, a, d] = heart(i, b),
            rv = Math.sqrt(RO * RO - Math.pow(d * Math.sin(STEP / 2), 2)) - d * Math.cos(STEP / 2),
            at = v => Math.atan2(rv * Math.sin(v) - cy, rv * Math.cos(v) - cx);
          if (!i) g.moveTo(rv * Math.cos(a + PI - STEP / 2), rv * Math.sin(a + PI - STEP / 2));
          g.arc(cx, cy, RO, at(a + PI - STEP / 2), at(a + PI + STEP / 2));
        }
      g.fill('evenodd');
      for (let i = 0; i < NB; i++) {
        const blade = kit.blades[i],
          n = heart(i + 1, b);
        bladePath(g, i, b, rim);
        g.save();
        g.translate(blade.ax, blade.ay);
        g.rotate(b - BMAX);
        g.translate(blade.x - blade.ax, blade.y - blade.ay);
        g.fillStyle = blade.skin;
        g.fill();
        g.restore();
        g.save();
        g.translate(n[0], n[1]);
        g.fillStyle = kit.under;
        g.fill();
        g.restore();
      }
    }
    // Тень корпуса внутрь окна
    g.fillStyle = kit.deep;
    annulus(g, RV - 74, RV + 4);
    g.fill();
  }

  function paintWall(g, p, from, to, kit) {
    // рёбра светоловушки уходят в глубину
    const ribs = w => {
      g.beginPath();
      for (let k = from; k < to; k++) {
        const z = -238 + k * 31,
          r = (386 + k * 8.6) / persp(z);
        plane(g, p, z, 0);
        g.moveTo(r + w, 0);
        g.arc(0, 0, r + w, 0, TAU);
        if (w > 2) {
          g.moveTo(r, 0);
          g.arc(0, 0, r, 0, TAU, true);
        }
      }
      plane(g, p, -130, 0);
    };
    ribs(6.2);
    g.fillStyle = kit.paint.rib;
    g.fill();
    ribs(0.8);
    g.lineWidth = 1.5;
    g.strokeStyle = kit.paint.ribEdge;
    g.stroke();
  }
  function paintHouse(g, p, kit) {
    // плата осей: девять неподвижных осей и девять прорезей
    plane(g, p, -250, 0);
    g.fillStyle = kit.paint.house;
    annulus(g, RV, 424);
    g.fill();
    g.lineWidth = 3.4;
    g.strokeStyle = kit.paint.lip;
    g.beginPath();
    g.arc(0, 0, RV + 1.6, 0, TAU);
    g.stroke();
    g.rotate(p.roll);
    g.lineCap = 'round';
    for (let i = 0; i < NB; i++) {
      const a = axis(i),
        s0 = a + 9 * DEG,
        s1 = a + 33 * DEG,
        r = 372;
      g.lineWidth = 12.5;
      g.strokeStyle = 'rgba(255,214,150,.28)';
      g.beginPath();
      g.arc(0.8, 1.2, r, s0, s1);
      g.stroke();
      g.lineWidth = 11;
      g.strokeStyle = '#0a0503';
      g.beginPath();
      g.arc(0, 0, r, s0, s1);
      g.stroke();
      g.drawImage(kit.rivet, RP * Math.cos(a) - 12, RP * Math.sin(a) - 12, 24, 24);
    }
  }
  const FRONT = { x: 460, y: 460, s: 1, ux: 1, uy: 0, c: 1, sn: 0, tilt: 0, roll: 0 },
    DEEP = -190,
    NEAR = -85;
  function forgeTunnel(kit) {
    const a = sheet(920, 920),
      b = sheet(920, 920);
    let g = a.getContext('2d');
    g.translate(460, 460);
    g.fillStyle = '#0d0704';
    annulus(g, 360, 459);
    g.fill();
    paintHouse(g, FRONT, kit);
    paintWall(g, FRONT, 0, 4, kit);
    g = b.getContext('2d');
    paintWall(g, FRONT, 4, 8, kit);
    return [a, b];
  }
  function drawTunnel(g, p) {
    if (Math.abs(p.sn) > 0.1) {
      g.beginPath();
      plane(g, p, 0, 0);
      g.arc(0, 0, 456, 0, TAU);
      plane(g, p, -250, 0);
      g.moveTo(416, 0);
      g.arc(0, 0, 416, 0, TAU, true);
      g.fillStyle = '#0d0704';
      g.fill('evenodd');
      paintHouse(g, p, kit);
      paintWall(g, p, 0, 8, kit);
    } else {
      plane(g, p, -20, 0);
      g.fillStyle = '#0d0704';
      annulus(g, 440, 500);
      g.fill();
      plane(g, p, DEEP, p.roll);
      stamp(g, kit.tunnel[0], persp(DEEP), 317 / persp(DEEP));
      plane(g, p, NEAR, 0);
      stamp(g, kit.tunnel[1], persp(NEAR), 418 / persp(NEAR));
    }
    plane(g, p, -250, p.roll); // поводки ходят в прорезях вместе с приводом
    for (let i = 0; i < NB; i++) {
      const q = axis(i) + 9 * DEG + p.drive;
      g.drawImage(kit.pin, 372 * Math.cos(q) - 7, 372 * Math.sin(q) - 7, 14, 14);
    }
  }

  /* Зубчатый обод и колёса привода: модуль общий, зацепление честное */
  const RING = { n: 150, r: 566 },
    MOD = (2 * RING.r) / RING.n;
  const TRAIN = [
    // n — зубьев, a — направление от обода либо от колеса on, metal — из какого металла
    { n: 24, a: 183, metal: 0, arms: 5 },
    { n: 14, a: 208, metal: 1, arms: 0 },
    { n: 34, on: 0, a: 110, metal: 2, arms: 6 },
    { n: 16, a: 139, metal: 3, arms: 4 },
    { n: 30, a: -12, metal: 3, arms: 6 },
    { n: 18, a: 22, metal: 1, arms: 4 },
    { n: 22, on: 4, a: -84, metal: 0, arms: 5 },
    { n: 40, on: 5, a: 50, metal: 0, arms: 6 },
  ];
  TRAIN.forEach(w => {
    w.r = (w.n * MOD) / 2;
    const from = w.on === undefined ? { x: 0, y: 0, r: RING.r } : TRAIN[w.on],
      a = w.a * DEG;
    w.x = from.x + (from.r + w.r) * Math.cos(a);
    w.y = from.y + (from.r + w.r) * Math.sin(a);
  });
  const mesh = (a, th, n, m) => {
    const x = ((a - th) * n) / TAU;
    return a + PI + ((x - Math.floor(x) - 0.5) * TAU) / m;
  };

  const teeth = (g, n, r, th) => {
    const p = TAU / n,
      a = r - 1.12 * MOD,
      b = r + 0.92 * MOD;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const c = th + i * p;
      [
        [a, -0.34],
        [r, -0.25],
        [b, -0.13],
        [b, 0.13],
        [r, 0.25],
        [a, 0.34],
      ].forEach(([q, k], j) => {
        const v = c + k * p;
        if (i || j) g.lineTo(q * Math.cos(v), q * Math.sin(v));
        else g.moveTo(q * Math.cos(v), q * Math.sin(v));
      });
    }
    g.closePath();
  };

  // Как стоят колёса при закрытом затворе
  const REST = TRAIN.reduce((l, w, i) => {
    l.push(w.on === undefined ? mesh(w.a * DEG, 24 * DEG, RING.n, w.n) : mesh(w.a * DEG, l[w.on], TRAIN[w.on].n, w.n));
    return l;
  }, []);

  function forgeRing(P) {
    const c = sheet(1168, 1168),
      g = c.getContext('2d');
    g.translate(584, 584);
    teeth(g, RING.n, RING.r, 0);
    g.moveTo(526, 0);
    g.arc(0, 0, 526, 0, TAU, true);
    g.fillStyle = P.ring;
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = 'rgba(255,226,160,.42)';
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(38,18,6,.7)';
    g.beginPath();
    g.arc(0, 0, 548, 0, TAU);
    g.moveTo(533, 0);
    g.arc(0, 0, 533, 0, TAU);
    g.stroke();
    return c;
  }

  // Колесо: зубья и спицы крутятся, а обод и ступица — тела вращения, их блик стоит на месте
  function forgeWheel(w, th, m) {
    const R = Math.ceil(w.r + MOD + 4),
      spin = sheet(R * 2, R * 2),
      face = sheet(R * 2, R * 2),
      root = w.r - 1.12 * MOD,
      rim = root - 7,
      hub = Math.max(11, w.r * 0.24),
      open = w.arms && rim > hub + 14;
    let g = spin.getContext('2d');
    g.translate(R, R);
    teeth(g, w.n, w.r, th);
    g.fillStyle = m.face;
    g.fill();
    g.lineWidth = 1.7;
    g.strokeStyle = m.rise;
    g.stroke();
    if (open) {
      g.beginPath();
      for (let k = 0; k < w.arms; k++) {
        const a = th + (k * TAU) / w.arms,
          half = TAU / w.arms / 2,
          ga = 5 / rim,
          gb = 5.5 / (hub + 8);
        g.moveTo(rim * Math.cos(a - half + ga), rim * Math.sin(a - half + ga));
        g.arc(0, 0, rim, a - half + ga, a + half - ga);
        g.arc(0, 0, hub + 8, a + half - gb, a - half + gb, true);
        g.closePath();
      }
      g.fillStyle = 'rgba(14,7,3,.93)';
      g.fill();
      g.lineWidth = 1.8;
      g.strokeStyle = m.fall;
      g.stroke();
    }
    g = face.getContext('2d');
    g.translate(R, R);
    g.fillStyle = m.face;
    annulus(g, open ? rim + 1 : 0, root - 0.5);
    g.fill();
    g.lineWidth = 1.2;
    g.strokeStyle = 'rgba(30,14,5,.55)';
    g.beginPath();
    g.arc(0, 0, rim + 3.4, 0, TAU);
    g.stroke();
    g.fillStyle = m.hub;
    g.beginPath();
    g.arc(0, 0, hub, 0, TAU);
    g.fill();
    g.lineWidth = 1.4;
    g.strokeStyle = 'rgba(28,12,4,.8)';
    g.stroke();
    const j = Math.min(9.5, hub * 0.62),
      ruby = g.createRadialGradient(-j * 0.35, -j * 0.4, j * 0.1, 0, 0, j);
    ruby.addColorStop(0, '#ffb3a0');
    ruby.addColorStop(0.35, '#cf2f3a');
    ruby.addColorStop(1, '#54070f');
    g.fillStyle = ruby;
    g.beginPath();
    g.arc(0, 0, j, 0, TAU);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = m.rise;
    g.stroke(); // рубиновый камень
    return { spin, face, R };
  }

  function drawTrain(g, p) {
    // Все зубья обода одинаковы: достаточно сдвинуть его на долю шага, и свет останется на месте
    const turn = p.drive + p.roll,
      tooth = TAU / RING.n;
    plane(g, p, 6, 0);
    g.rotate(turn - Math.floor(turn / tooth) * tooth);
    stamp(g, kit.ring, 1, 524);
    const zoom = plane(g, p, 16, 0),
      cr = Math.cos(p.roll),
      sr = Math.sin(p.roll),
      now = [];
    TRAIN.forEach((w, i) => {
      // за кадром колесо считаем, но не рисуем: по нему стоят следующие
      now[i] = w.on === undefined ? mesh(w.a * DEG, p.drive, RING.n, w.n) : mesh(w.a * DEG, now[w.on], TRAIN[w.on].n, w.n);
      const x = w.x * cr - w.y * sr,
        y = w.x * sr + w.y * cr,
        q = zoom * (w.r + 14),
        X = p.x + zoom * x,
        Y = p.y + zoom * y;
      if (p.tilt < 0.05 && (X < -q || X > W + q || Y < -q || Y > H + q)) return;
      const k = kit.wheels[i],
        a = now[i] + p.roll - REST[i];
      g.translate(x, y);
      g.rotate(a);
      g.drawImage(k.spin, -k.R, -k.R);
      g.rotate(-a);
      g.drawImage(k.face, -k.R, -k.R);
      g.translate(-x, -y);
    });
  }

  // Внутренняя стенка бленды
  function drawWall(g, p) {
    plane(g, p, 0, 0);
    g.fillStyle = '#1a0e06';
    annulus(g, 772, 900);
    g.fill();
    const hoops = (a, b) => {
      g.beginPath();
      for (let k = 1; k < 5; k++) {
        const z = k * 28,
          r = 771 / persp(z);
        plane(g, p, z, 0);
        g.moveTo(r + a, 0);
        g.arc(0, 0, r + a, 0, TAU);
        if (b) {
          g.moveTo(r + b, 0);
          g.arc(0, 0, r + b, 0, TAU, true);
        }
      }
      plane(g, p, 70, 0);
    };
    hoops(15, 0.1);
    g.fillStyle = kit.paint.rib;
    g.fill();
    hoops(1);
    g.lineWidth = 2;
    g.strokeStyle = kit.paint.ribEdge;
    g.stroke();
  }
  function drawHood(g, p, far) {
    const small = persp(140, p.s) / 0.8 < 0.62;
    plane(g, p, 140, -p.tilt * 0.9);
    if (far < 1) stamp(g, small ? kit.hoodHalf : kit.hood, small ? 0.4 : 0.8, 724);
    if (far > 0) {
      g.globalAlpha = far;
      stamp(g, kit.hoodFar, 0.2, 710);
      g.globalAlpha = 1;
    }
  }

  // Точка комнаты → место её отражения на выпуклом стекле (−1…1)
  const mirror = (p, x, y, z) => {
    const l = Math.hypot(x, y, z);
    let nx = x / l,
      ny = y / l,
      nz = z / l + 1;
    const m = Math.hypot(nx, ny, nz);
    nx /= m;
    ny /= m;
    nz /= m;
    const a = nx * p.ux + ny * p.uy,
      b = ny * p.ux - nx * p.uy,
      c = a * p.c - nz * p.sn;
    return [(c * p.ux - b * p.uy) / 0.62, (c * p.uy + b * p.ux) / 0.62];
  };
  function paintFir(g, p, kit) {
    g.lineCap = 'round';
    [
      ['rgba(12,34,24,.6)', 0.0052],
      ['rgba(44,84,56,.62)', 0.004],
      ['rgba(160,188,142,.5)', 0.0028],
    ].forEach(([c, w], k) => {
      const l = kit.fir.tones[k];
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      for (let i = 0; i < l.length; i += 6) {
        const a = mirror(p, l[i], l[i + 1], l[i + 2]),
          b = mirror(p, l[i + 3], l[i + 4], l[i + 5]);
        g.moveTo(a[0], a[1]);
        g.lineTo(b[0], b[1]);
      }
      g.stroke();
    });
    const ball = mirror(p, ...kit.fir.ball);
    g.drawImage(kit.ball, ball[0] - 0.066, ball[1] - 0.066, 0.132, 0.132);
  }
  function drawGlass(g, p) {
    const power = 1 - span(p.s, 1.9, 3.4),
      green = 0.92 * (1 - span(p.s, 1.12, 2));
    if (power <= 0) return;
    const R = 452;
    g.save();
    plane(g, p, 24, 0);
    g.beginPath();
    g.arc(0, 0, R, 0, TAU);
    g.clip();
    g.scale(R, R);
    const [lx, ly] = mirror(p, LAMP[0], LAMP[1], LAMP[2]);
    g.globalAlpha = power;
    g.drawImage(kit.lamp, lx - 0.34, ly - 0.27, 0.68, 0.54);
    // Окно: шесть стёкол, изогнутых сферой
    const pane = (k, flip, X, Y, w, h, Z, turn) => {
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 3; j++) {
          const x0 = X + i * (w / 2) + 0.04,
            x1 = X + (i + 1) * (w / 2) - 0.04,
            y0 = Y + j * (h / 3) + 0.04,
            y1 = Y + (j + 1) * (h / 3) - 0.04;
          g.beginPath();
          for (let e = 0; e < 4; e++)
            for (let m = 0; m < 5; m++) {
              const u = m / 5,
                px = e === 0 ? mix(x0, x1, u) : e === 1 ? x1 : e === 2 ? mix(x1, x0, u) : x0,
                py = e === 0 ? y0 : e === 1 ? mix(y0, y1, u) : e === 2 ? y1 : mix(y1, y0, u),
                q = turn ? mirror(p, turn * Z, py, px) : mirror(p, px, py, Z);
              g.lineTo(q[0] * k * flip, q[1] * k * flip);
            }
          g.closePath();
          g.fill();
        }
    };
    const paint = (k, a) => {
      const q = mirror(p, 2.7, -1.6, 3),
        v = g.createLinearGradient(q[0] * k, (q[1] - 0.22) * k, q[0] * k, (q[1] + 0.26) * k);
      v.addColorStop(0, 'rgba(196,216,236,' + a + ')');
      v.addColorStop(0.55, 'rgba(226,216,204,' + a * 0.8 + ')');
      v.addColorStop(1, 'rgba(250,196,136,' + a * 0.62 + ')');
      return v;
    };
    g.globalAlpha = power;
    g.fillStyle = paint(1, 0.5);
    pane(1, 1, 1.35, -3.1, 2.5, 3.2, 3);
    g.fillStyle = 'rgba(198,214,230,.24)';
    pane(1, 1, 0.7, -2.3, 2.1, 2.6, 3.7, -1);
    g.fillStyle = 'rgba(236,206,160,.13)';
    pane(0.36, -1, 1.35, -3.1, 2.5, 3.2, 3);
    // Хвоя: тёмная глубина, живая зелень, иней на кончиках
    if (green > 0) {
      g.globalAlpha = green;
      if (Math.abs(p.sn) < 0.1)
        [
          [120, 210, 262, 480],
          [455, 540, 397, 285],
        ].forEach(([x, y, w, h]) => g.drawImage(kit.firStill, x, y, w, h, x / R - 1 - (p.ux * p.sn) / 0.62, y / R - 1 - (p.uy * p.sn) / 0.62, w / R, h / R));
      else paintFir(g, p, kit);
    }
    g.globalAlpha = power;
    // Огни
    g.lineWidth = 0.003;
    g.strokeStyle = 'rgba(20,12,8,.5)';
    g.beginPath();
    kit.fir.wire.forEach(w => {
      const q = mirror(p, w[0], w[1], w[2]);
      g.lineTo(q[0], q[1] - 0.006);
    });
    g.stroke();
    kit.fir.lights.forEach(([x, y, z, c, k]) => {
      const q = mirror(p, x, y, z),
        r = 0.058 * k;
      g.drawImage(kit.bulb[c], q[0] - r, q[1] - r, r * 2, r * 2);
    });
    const star = mirror(p, ...kit.fir.star);
    g.drawImage(kit.star, star[0] - 0.1, star[1] - 0.1, 0.2, 0.2);
    // Край стекла
    g.lineWidth = 0.012;
    g.strokeStyle = 'rgba(255,206,130,.16)';
    g.beginPath();
    g.arc(0, 0, 0.985, 0, TAU);
    g.stroke();
    g.restore();
  }

  // Последние отражения: девятиугольные блики диафрагмы и огни гирлянды расходятся от центра
  const GHOSTS = [
    [-0.95, 46, 'amber', 0.5],
    [-0.62, 88, 'rose', 0.3],
    [-0.3, 30, 'amber', 0.6],
    [0.24, 62, 'green', 0.3],
    [0.52, 120, 'amber', 0.26],
    [0.8, 40, 'rose', 0.5],
    [1.14, 128, 'amber', 0.22],
    [1.42, 74, 'green', 0.26],
  ];
  const HUE = { amber: '255,190,96', rose: '236,120,96', green: '150,190,120' };
  function drawEcho(g, t) {
    const k = span(t, 1.1, 2.06);
    if (k <= 0 || k >= 1) return;
    const a = Math.sin(Math.pow(k, 0.55) * PI),
      far = 330 + 560 * Math.pow(k, 0.8);
    g.setTransform(1, 0, 0, 1, 0, 0);
    GHOSTS.forEach(([f, r, hue, o], i) => {
      const x = 800 + f * far * 0.92,
        y = 450 + f * far * 0.5,
        q = r * (0.8 + 0.9 * k),
        turn = 0.5 + k * (i % 2 ? 0.5 : -0.4),
        c = HUE[hue],
        p = g.createRadialGradient(x, y, 0, x, y, q);
      [
        [0, 0.03],
        [0.62, 0.09],
        [0.93, 0.46],
        [1, 0.04],
      ].forEach(([s, v]) => p.addColorStop(s, 'rgba(' + c + ',' + (v * o * a).toFixed(3) + ')'));
      g.fillStyle = p;
      g.beginPath();
      for (let n = 0; n < NB; n++) {
        const b = turn + n * STEP,
          m = b + STEP / 2,
          e = b + STEP;
        if (!n) g.moveTo(x + q * Math.cos(b), y + q * Math.sin(b));
        g.quadraticCurveTo(x + q * 0.985 * Math.cos(m), y + q * 0.985 * Math.sin(m), x + q * Math.cos(e), y + q * Math.sin(e));
      }
      g.fill();
    });
    g.globalAlpha = 1;
  }

  function drawDust(g, t) {
    const all = 1 - soft(span(t, 1.72, 2.17));
    if (t < RELEASE || all <= 0) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const v = t - RELEASE - 0.03;
    if (v > 0) {
      const e = 1 - Math.exp(-2.35 * v),
        inner = 60 + 620 * e * e,
        outer = 330 + 1000 * e,
        turn = 1.15 * e,
        a = Math.min(1, v * 7) * (1 - Math.pow(clamp(v / 1.12), 1.6)) * all;
      if (a > 0.004)
        kit.mist.forEach(([th, u, size, o, ph, rate]) => {
          const r = mix(inner, outer, u),
            k = th + turn,
            x = 800 + r * Math.cos(k),
            y = 450 + r * Math.sin(k);
          if (x < -9 || x > 1609 || y < -9 || y > 909) return;
          const q = size * (0.9 + 1.5 * e * u);
          g.globalAlpha = a * o * (0.62 + 0.38 * Math.sin(ph + rate * v));
          g.drawImage(kit.speck, x - q, y - q, q * 2, q * 2);
        });
    }
    kit.dust.forEach(d => {
      const life = d.life * 1.2,
        u = t - RELEASE - 0.02 - d.born * 0.7;
      if (u <= 0 || u >= life) return;
      const ex = Math.exp(-2.5 * u),
        r = d.r + (d.v * (1 - ex)) / 2.5,
        a = d.a + d.spin * (1 - Math.exp(-2.2 * u)),
        c = Math.cos(a),
        k = Math.sin(a),
        x = 800 + r * c,
        y = 450 + r * k + 90 * u * u;
      if (x < -90 || x > 1690 || y < -90 || y > 990) return;
      const vr = d.v * ex,
        vt = r * d.spin * 2.2 * Math.exp(-2.2 * u),
        vx = vr * c - vt * k,
        vy = vr * k + vt * c + 180 * u,
        speed = Math.hypot(vx, vy);
      const facet = Math.pow(Math.abs(Math.sin(d.phase + d.rate * u)), 4),
        fade = Math.min(1, u * 14) * (1 - Math.pow(clamp(u / life), 2.4)) * all,
        big = d.size * (2.6 + 1.4 * d.near);
      if (speed > 260 && d.near < 0.5) {
        const l = Math.min(210, speed * 0.1),
          h = d.size * 1.55;
        g.globalAlpha = fade * clamp((speed - 260) / 500) * 0.75;
        g.setTransform(vx / speed, vy / speed, -vy / speed, vx / speed, x, y);
        g.drawImage(kit.spark, -l, -h, l + h * 0.7, h * 2);
        g.setTransform(1, 0, 0, 1, 0, 0);
      }
      g.globalAlpha = fade * (0.3 + 0.6 * facet) * (1 - 0.5 * d.near);
      g.drawImage(kit.bulb[d.hue], x - big, y - big, big * 2, big * 2);
      if (facet > 0.3 && d.near < 0.35) {
        const q = d.size * 12 * facet;
        g.globalAlpha = fade * clamp((facet - 0.3) * 2.2);
        g.drawImage(kit.star, x - q, y - q, q * 2, q * 2);
      }
    });
    g.globalAlpha = 1;
  }

  // Короткие звёздочки там, где золото ловит лампу
  function drawGlints(g, p, t) {
    [
      [0.3, 0.5, 750, -2.2, 140, 150],
      [0.4, 0.6, 945, 0.93, 140, 120],
      [1.1, 1.3, 513, -2.15, 0, 170],
      [1.18, 1.38, 452, 0.95, 0, 200],
    ].forEach(([a, b, r, th, z, size]) => {
      const k = span(t, a, b);
      if (k <= 0 || k >= 1) return;
      const s = plane(g, p, z, 0),
        m = g.getTransform(),
        x = m.a * r * Math.cos(th) + m.c * r * Math.sin(th) + m.e,
        y = m.b * r * Math.cos(th) + m.d * r * Math.sin(th) + m.f,
        q = size * (0.55 + 0.45 * s) * Math.sin(k * PI);
      g.setTransform(1, 0, 0, 1, x, y);
      g.rotate(0.5 * k);
      g.globalAlpha = 0.9 * Math.sin(k * PI);
      g.drawImage(kit.star, -q, -q, q * 2, q * 2);
      g.globalAlpha = 1;
    });
  }

  function drawLens(g, p, t) {
    const cam = p.s;
    if (cam > 4.6) return;
    if (t < SHUT) {
      const a = 0.85 * (1 - span(t, 0.46, 0.58)),
        s = cam * 1240;
      if (a > 0) {
        g.globalAlpha = a;
        g.drawImage(kit.shade, p.x - s * (0.35 + 0.65 * p.c) - 40, p.y - s + 100, s * (0.7 + 1.3 * p.c), s * 2);
        g.globalAlpha = 1;
        plane(g, p, -250, 0);
        g.globalCompositeOperation = 'destination-out';
        g.beginPath();
        g.arc(0, 0, 400, 0, TAU);
        g.fill();
        g.globalCompositeOperation = 'source-over';
      }
    }
    if (t >= SHUT && t <= RELEASE) {
      // затвор закрыт: всё, что не движется, уже собрано
      g.fillStyle = '#120a05';
      g.fillRect(0, 0, W, H); // сплошной слой: ни одного просвета при любой видеокарте
      g.drawImage(kit.still, p.x - 820, p.y - 470);
      drawRun(g, p, t);
      drawTrain(g, p);
      drawHood(g, p, 0);
      return;
    }
    const turned = Math.abs(p.sn) > 0.1;
    g.save(); // при малом наклоне бочка и нутро спрятаны за ободом
    if (p.sn > 0.2) drawBody(g, p);
    if (turned) {
      plane(g, p, 140, 0);
      g.beginPath();
      g.arc(0, 0, 732, 0, TAU);
      g.clip();
      drawInside(g, p);
    }
    drawIris(g, p);
    if (t < 1.05) drawRun(g, p, t);
    drawTunnel(g, p);
    drawGlass(g, p);
    const far = span(cam, 1.25, 1.9);
    if (cam * 449 < 930) {
      plane(g, p, 0, p.roll);
      if (far < 1) stamp(g, cam < 0.62 ? kit.plateHalf : kit.plate, cam < 0.62 ? 0.5 : 1, 449);
      if (far > 0) {
        g.globalAlpha = far;
        stamp(g, kit.plateFar, 0.25, 440);
        g.globalAlpha = 1;
      }
    }
    if (cam * 526 < 930) drawTrain(g, p);
    if (persp(140, cam) * 724 < 930) {
      if (Math.abs(p.tilt) > 0.01 || cam > 1.02) drawWall(g, p);
      g.restore();
      drawHood(g, p, far);
    } else g.restore();
    drawGlints(g, p, t);
  }

  function draw(seconds) {
    const g = ctx,
      t = +seconds;
    if (!g) return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    if (t > 0 && t < END) {
      if (t < ENTER + 0.06) {
        const k = soft(span(t, 0.05, 0.2)) * (1 - span(t, ENTER, ENTER + 0.06));
        if (k > 0) {
          g.globalAlpha = 0.5 * k;
          const x = 1980 - 330 * k;
          g.drawImage(kit.shade, x - 700, 640 - 620, 1400, 1240);
          g.globalAlpha = 1;
        }
      }
      if (t >= ENTER) drawLens(g, pose(t), t);
      drawEcho(g, t);
      drawDust(g, t);
    }
    g.restore();
  }

  function mount(canvas) {
    destroy();
    ctx = canvas.getContext('2d');
    kit = forge(ctx);
    const c = sheet(1640, 940),
      g = c.getContext('2d'),
      p = pose(0.9999);
    p.x = 820;
    p.y = 470;
    p.s = 1;
    p.roll = 0;
    p.drive = 24 * DEG;
    drawIris(g, p);
    drawTunnel(g, p);
    drawGlass(g, p);
    plane(g, p, 0, 0);
    stamp(g, kit.plate, 1, 449);
    kit.still = c;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.restore();
  }
  function destroy() {
    if (ctx) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.restore();
    }
    ctx = null;
    kit = null;
  }

  window.ZLens = { mount, draw, destroy };
})();

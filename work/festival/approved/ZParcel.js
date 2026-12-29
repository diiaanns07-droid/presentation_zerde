/*
 * ZParcel — «Снежная распаковка»: накладка на фотографию награды, 5,55 с, холст 1600×900, фон прозрачный.
 *
 *   window.ZParcel = { mount(canvas), draw(seconds), destroy() }
 *
 * Кадр зависит только от seconds: перемотка, пауза и повтор дают один и тот же рисунок.
 * Своих часов, обработчиков и сети нет; кроме холста создаются только внутренние кэши.
 * Левые 41 % ширины (0–655 px) всегда пусты: там титр.
 *
 *   0.00          коробка уже стоит и закрывает награду; лампы бегут по золоту, печать покачивается
 *   0.55, 1.25    внутри что-то шевельнулось: толчок, качание на рёбрах, крышка подпрыгивает
 *   1.78 – 2.70   бант распускается, перевязь скручивается и соскальзывает
 *   2.82          крышка вылетает вверх, изнутри идёт золотой свет
 *   2.95 – 3.80   стенки раскрываются лепестками и уходят за нижний край
 *   3.84          середина кадра чиста: видна фотография
 *   3.84 – 5.45   догорают последние звёздочки и искры по краям
 *   5.55          пусто
 */
(function () {
  'use strict';

  const W = 1600,
    H = 900,
    PI = Math.PI,
    TAU = PI * 2,
    DEG = PI / 180;
  const LEFT = 656,
    KICK1 = 0.55,
    KICK2 = 1.25,
    UNTIE = 1.78,
    POP = 2.82,
    OPEN = 2.95,
    END = 5.55;
  // Коробка: полуширина, полуглубина, высота стенок. Крышка шире на LIP и надета сверху от L0 до L1
  const BX = 260,
    BZ = 200,
    BY = 416,
    LIP = 12,
    LX = BX + LIP,
    LZ = BZ + LIP,
    L0 = 338,
    L1 = 436;

  /* ───────── Счёт ───────── */

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, k) => a + (b - a) * k;
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const soft = k => k * k * (3 - 2 * k);
  const bell = (x, s) => Math.exp((-x * x) / (s * s));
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
  const css = (c, a = 1) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')';
  // Инерция: ring — отклик на толчок, settle — пружина к новому положению с проскоком, clap — подскоки крышки
  const ring = (u, damp, freq) => (u > 0 ? Math.exp(-damp * u) * Math.sin(freq * u) : 0);
  const settle = (u, damp, freq) => (u > 0 ? 1 - Math.exp(-damp * u) * (Math.cos(freq * u) + (damp / freq) * Math.sin(freq * u)) : 0);
  const clap = (u, damp, freq) => Math.abs(ring(u, damp, freq));

  /* ───────── Пространство: матрицы 3×4 и камера ───────── */

  const mul = (A, B) => {
    const r = [];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) r[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j];
      r[9 + i] = A[i * 3] * B[9] + A[i * 3 + 1] * B[10] + A[i * 3 + 2] * B[11] + A[9 + i];
    }
    return r;
  };
  const chainOf = (...m) => m.reduce(mul);
  const move = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
  const size = (x, y, z) => [x, 0, 0, 0, y, 0, 0, 0, z, 0, 0, 0];
  const rotX = a => {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0];
  };
  const rotY = a => {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0];
  };
  const rotZ = a => {
    const c = Math.cos(a),
      s = Math.sin(a);
    return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0];
  };
  const about = (x, y, z, R) => chainOf(move(x, y, z), R, move(-x, -y, -z));
  const at = (M, x, y, z) => [M[0] * x + M[1] * y + M[2] * z + M[9], M[3] * x + M[4] * y + M[5] * z + M[10], M[6] * x + M[7] * y + M[8] * z + M[11]];
  const turn = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const YAW = -27 * DEG,
    PITCH = 20 * DEG,
    FOCUS = 2100,
    CX = 1163,
    CY = 484;
  const VIEW = chainOf(rotX(PITCH), rotY(YAW), move(0, -240, 0));
  const flat = c => {
    const k = FOCUS / (FOCUS - c[2]);
    return [CX + c[0] * k, CY - c[1] * k, c[2]];
  };
  const spot = (M, x, y, z) => flat(at(M, x, y, z));

  /* ───────── Свет ───────── */

  const unit = (x, y, z) => {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const KEY = unit(-0.5, 0.72, 0.6),
    SOFTBOX = unit(-0.36, 0.3, 0.88);
  let lampA = KEY,
    lampB = KEY,
    beams = [];
  const lamps = t => {
    // лампы проезжают над сценой: две слева направо, одна навстречу
    beams = [
      [640 + 640 * t, 88, 0.95],
      [1880 - 600 * t, 72, 0.72],
      [-330 + 700 * t, 96, 0.92],
    ];
    lampA = unit(1.15 * Math.sin(1.9 * t - 1.25), 0.42, 0.8);
    lampB = unit(1.25 * Math.sin(1.3 * t + 2.3), 0.12, 0.78);
  };
  const sweep = (x, y) => {
    const q = x + 0.32 * (y - 450);
    let s = 0;
    for (let i = 0; i < 3; i++) {
      const d = (q - beams[i][0]) / beams[i][1];
      if (d * d < 8) s += beams[i][2] * Math.exp(-d * d);
    }
    return s;
  };
  // Сколько света отдаёт атлас с нормалью n
  const lit = (x, y, z) => {
    const d = Math.max(0, x * KEY[0] + y * KEY[1] + z * KEY[2]),
      k = 2 * z,
      rx = k * x,
      ry = k * y,
      rz = k * z - 1;
    return (
      0.1 +
      0.09 * (y * 0.5 + 0.5) +
      0.3 * d +
      0.6 * Math.exp((rx * SOFTBOX[0] + ry * SOFTBOX[1] + rz * SOFTBOX[2] - 1) * 6.5) +
      0.4 * Math.exp((rx * lampA[0] + ry * lampA[1] + rz * lampA[2] - 1) * 13) +
      0.36 * Math.exp((rx * lampB[0] + ry * lampB[1] + rz * lampB[2] - 1) * 15)
    );
  };
  const GOLD = (() => {
    const ramp = [
        [0, 32, 12, 3],
        [0.15, 86, 43, 9],
        [0.33, 150, 91, 24],
        [0.54, 206, 147, 54],
        [0.74, 240, 196, 102],
        [0.9, 252, 223, 150],
        [1, 255, 237, 184],
      ],
      out = [];
    for (let i = 0; i < 256; i++) {
      const x = i / 255;
      let k = 1;
      while (ramp[k][0] < x) k++;
      const a = ramp[k - 1],
        b = ramp[k],
        q = (x - a[0]) / (b[0] - a[0]);
      out.push(css([mix(a[1], b[1], q), mix(a[2], b[2], q), mix(a[3], b[3], q)]));
    }
    return out;
  })();
  const gold = i => GOLD[i <= 0 ? 0 : i >= 1 ? 255 : (i * 255) | 0];

  /* ───────── Мастерская: заготовки, которые рисуются один раз ───────── */

  // «Қошқар мүйіз»: бараньи рога на стебле, четыре пары складываются в крестовину
  const HORN = [
    [0, -0.2],
    [0, -0.3],
    [0, -0.38],
    [0, -0.46],
    [0, -0.88],
    [0.56, -0.98],
    [0.62, -0.6],
    [0.65, -0.36],
    [0.33, -0.3],
    [0.3, -0.5],
    [0.28, -0.62],
    [0.42, -0.68],
    [0.47, -0.58],
  ];
  const horns = (path, x, y, s, arms = 4) => {
    for (let k = 0; k < arms; k++)
      for (let m = -1; m < 2; m += 2) {
        const c = Math.cos((k * TAU) / arms),
          n = Math.sin((k * TAU) / arms),
          q = HORN.map(([a, b]) => [x + s * (m * a * c - b * n), y + s * (m * a * n + b * c)]);
        path.moveTo(q[0][0], q[0][1]);
        for (let i = 1; i < 13; i += 3) path.bezierCurveTo(q[i][0], q[i][1], q[i + 1][0], q[i + 1][1], q[i + 2][0], q[i + 2][1]);
      }
    path.moveTo(x, y - s * 0.11);
    path.lineTo(x + s * 0.11, y);
    path.lineTo(x, y + s * 0.11);
    path.lineTo(x - s * 0.11, y);
    path.closePath();
  };
  const grain = (g, w, h, seed, force) => {
    const d = g.getImageData(0, 0, w, h),
      px = d.data,
      r = rng(seed);
    for (let i = 0; i < px.length; i += 4) {
      const n = (r() - 0.5) * force;
      px[i] += n * 0.75;
      px[i + 1] += n;
      px[i + 2] += n * 0.85;
    }
    g.putImageData(d, 0, 0);
  };
  const wash = (g, w, h, x0, y0, x1, y1, stops) => {
    const p = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(([k, c]) => p.addColorStop(k, c));
    g.fillStyle = p;
    g.fillRect(0, 0, w, h);
  };
  const halo = (r, stops) => {
    const c = sheet(r * 2, r * 2),
      g = c.getContext('2d'),
      p = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([k, q]) => p.addColorStop(k, q));
    g.fillStyle = p;
    g.fillRect(0, 0, r * 2, r * 2);
    return c;
  };

  // Матовая бумага: слепое тиснение видно только по свету и тени на краях узора
  function forgePaper(w, h, hi, lo, s, one, after) {
    w = Math.ceil(w);
    h = Math.ceil(h);
    const c = sheet(w, h),
      g = c.getContext('2d'),
      base = g.createLinearGradient(0, 0, w * 0.6, h);
    base.addColorStop(0, css(hi));
    base.addColorStop(0.5, css(hi.map((v, i) => mix(v, lo[i], 0.55))));
    base.addColorStop(1, css(lo));
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const motif = new Path2D(),
      step = s * (one ? 1.62 : 2.16);
    if (one) for (let x = ((w / 2) % step) - step; x < w + step; x += step) horns(motif, x, h / 2, s);
    else
      for (let y = ((h / 2) % step) - step, j = 0; y < h + step; y += step / 2, j++)
        for (let x = ((w / 2) % step) - step + (j % 2 ? step / 2 : 0); x < w + step; x += step) horns(motif, x, y, j % 2 ? s * 0.56 : s);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = s * 0.15;
    [
      [1.5, 1.8, 'rgba(0,8,5,.34)'],
      [-1.2, -1.5, 'rgba(150,230,192,.16)'],
    ].forEach(([x, y, q]) => {
      g.save();
      g.translate(x, y);
      g.strokeStyle = q;
      g.stroke(motif);
      g.restore();
    });
    g.strokeStyle = base;
    g.stroke(motif);
    g.strokeStyle = 'rgba(120,214,172,.035)';
    g.stroke(motif);
    if (after) after(g, w, h);
    const m = one ? 9 : 15;
    g.lineWidth = one ? 2 : 2.6;
    g.strokeStyle = 'rgba(0,0,0,.4)';
    g.strokeRect(m + 1, m + 1.4, w - 2 * m, h - 2 * m);
    const f = g.createLinearGradient(0, 0, w, h);
    [
      [0, 0.62],
      [0.2, 0.4],
      [0.42, 0.78],
      [0.6, 0.42],
      [0.82, 0.66],
      [1, 0.36],
    ].forEach(([k, i]) => f.addColorStop(k, gold(i)));
    g.strokeStyle = f;
    g.strokeRect(m, m, w - 2 * m, h - 2 * m);
    grain(g, w, h, 7 + w, 9);
    return c;
  }
  function forgeLining(w, h) {
    // внутренняя сторона: тёплая золотистая бумага
    const c = sheet(w, h),
      g = c.getContext('2d');
    wash(g, w, h, 0, 0, 0, h, [
      [0, 'rgb(150,92,36)'],
      [0.45, 'rgb(196,133,60)'],
      [1, 'rgb(236,184,98)'],
    ]);
    const motif = new Path2D();
    for (let y = 40, j = 0; y < h + 60; y += 62, j++) for (let x = j % 2 ? 0 : 62; x < w + 60; x += 124) horns(motif, x, y, 40);
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(92,44,10,.2)';
    g.save();
    g.translate(1, 1.4);
    g.stroke(motif);
    g.restore();
    g.strokeStyle = 'rgba(255,224,160,.2)';
    g.stroke(motif);
    wash(g, w, h, 0, 0, w, 0, [
      [0, 'rgba(70,28,6,.5)'],
      [0.16, 'rgba(70,28,6,0)'],
      [0.84, 'rgba(70,28,6,0)'],
      [1, 'rgba(70,28,6,.5)'],
    ]);
    grain(g, w, h, 3, 10);
    return c;
  }
  // Снежок по дальнему краю крышки
  const snowOn = (g, w, h) => {
    const r = rng(12),
      pile = (n, x0, y0, x1, y1, deep) => {
        const nx = y1 - y0,
          ny = x0 - x1,
          l = Math.hypot(nx, ny);
        for (let i = 0; i < n; i++) {
          const k = r(),
            m = Math.pow(Math.sin(PI * k), 0.7),
            f = r(),
            e = Math.pow(f, 2.1) * deep * m,
            s = (1 - f * 0.75) * (2 + r() * 5.4) * (0.4 + 0.6 * m),
            x = mix(x0, x1, k) + (nx / l) * e,
            y = mix(y0, y1, k) + (ny / l) * e;
          g.fillStyle = 'rgba(' + (r() < 0.4 ? '206,222,228' : '240,241,238') + ',' + (0.16 + 0.5 * r() * (1 - f * 0.6)).toFixed(2) + ')';
          g.beginPath();
          g.arc(x, y, s, 0, TAU);
          g.fill();
        }
      };
    pile(900, 4, h, 4, 0, -62);
    pile(620, 0, h - 4, w * 0.34, h - 4, 40);
    pile(900, w - 4, 0, w - 4, h * 0.94, -56);
    pile(420, w * 0.7, h - 4, w, h - 4, 34);
  };

  const starPath = (g, R, r, n = 5, a0 = -PI / 2) => {
    g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = a0 + (i * PI) / n,
        q = i % 2 ? r : R;
      g.lineTo(q * Math.cos(a), q * Math.sin(a));
    }
    g.closePath();
  };
  const facets = (g, R, r, tone) => {
    for (let i = 0; i < 10; i++) {
      const a = -PI / 2 + (i * PI) / 5,
        b = a + PI / 5,
        p = i % 2 ? r : R,
        q = i % 2 ? R : r,
        m = i % 2 ? b : a,
        s = i % 2 ? -1 : 1,
        k = 0.5 + 0.5 * Math.cos(m + s * 1.35 + 2.3);
      g.fillStyle = tone(k);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(p * Math.cos(a), p * Math.sin(a));
      g.lineTo(q * Math.cos(b), q * Math.sin(b));
      g.closePath();
      g.fill();
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.7;
      g.stroke();
    }
  };

  function forgeSeal() {
    // сургуч: наплыв по краю, оттиск и звёздочка с гранями
    const c = sheet(288, 288),
      g = c.getContext('2d');
    g.translate(144, 144);
    const rim = d => {
      g.beginPath();
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * TAU,
          r = 112 + d + 5 * Math.sin(3 * a + 1) + 4 * Math.sin(5 * a + 2.2) + 2.4 * Math.sin(11 * a);
        g.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      g.closePath();
    };
    let p = g.createRadialGradient(-46, -54, 8, 0, 0, 128);
    [
      [0, 'rgb(206,62,62)'],
      [0.42, 'rgb(158,28,38)'],
      [0.8, 'rgb(112,13,26)'],
      [1, 'rgb(62,5,14)'],
    ].forEach(([k, q]) => p.addColorStop(k, q));
    rim(0);
    g.fillStyle = p;
    g.fill();
    g.save();
    rim(0);
    g.clip();
    g.lineWidth = 13;
    g.strokeStyle = 'rgba(255,150,130,.2)';
    g.save();
    g.translate(5, 6);
    rim(-5);
    g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(40,2,8,.42)';
    g.save();
    g.translate(-6, -7);
    rim(-3);
    g.stroke();
    g.restore();
    g.restore();
    p = g.createRadialGradient(26, 30, 10, 0, 0, 84);
    p.addColorStop(0, 'rgb(150,26,38)');
    p.addColorStop(1, 'rgb(104,12,25)');
    g.fillStyle = p;
    g.beginPath();
    g.arc(0, 0, 82, 0, TAU);
    g.fill();
    p = g.createLinearGradient(-60, -60, 60, 60);
    p.addColorStop(0, 'rgba(36,1,7,.85)');
    p.addColorStop(0.5, 'rgba(120,16,28,.2)');
    p.addColorStop(1, 'rgba(255,150,132,.6)');
    g.strokeStyle = p;
    g.lineWidth = 5;
    g.beginPath();
    g.arc(0, 0, 82, 0, TAU);
    g.stroke();
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * TAU,
        x = 71 * Math.cos(a),
        y = 71 * Math.sin(a);
      g.fillStyle = 'rgba(50,2,10,.7)';
      g.beginPath();
      g.arc(x + 1, y + 1.4, 2.9, 0, TAU);
      g.fill();
      g.fillStyle = 'rgba(222,92,86,.85)';
      g.beginPath();
      g.arc(x - 0.4, y - 0.6, 2.3, 0, TAU);
      g.fill();
    }
    g.save();
    g.translate(3, 4);
    starPath(g, 58, 25);
    g.fillStyle = 'rgba(38,1,8,.6)';
    g.fill();
    g.restore();
    facets(g, 57, 24, k => css([mix(96, 226, k), mix(10, 84, k), mix(22, 78, k)]));
    p = g.createRadialGradient(-50, -62, 2, -50, -62, 54);
    p.addColorStop(0, 'rgba(255,206,182,.55)');
    p.addColorStop(1, 'rgba(255,170,150,0)');
    g.fillStyle = p;
    g.save();
    rim(-4);
    g.clip();
    g.fillRect(-144, -144, 288, 288);
    g.restore();
    return c;
  }

  function forgeTwig(seed) {
    // еловая веточка с инеем
    const c = sheet(330, 190),
      g = c.getContext('2d'),
      r = rng(seed),
      tones = [[], [], [], []],
      wood = [];
    g.lineCap = 'round';
    const grow = (x, y, a, len, depth) => {
      const n = Math.round(len / 3.1);
      let px = x,
        py = y;
      for (let i = 0; i < n; i++) {
        const k = i / n,
          nx = px + 3.1 * Math.cos(a),
          ny = py + 3.1 * Math.sin(a);
        wood.push([px, py, nx, ny, (1 - k * 0.7) * (depth ? 2.4 : 4)]);
        a += (r() - 0.5) * 0.05 - (depth ? 0 : 0.006);
        px = nx;
        py = ny;
        for (let s = -1; s < 2; s += 2)
          for (let q = 0; q < 2; q++) {
            const b = a + s * (0.45 + r() * 0.5),
              l = (depth ? 15 : 21) * (1 - k * 0.35) * (0.7 + r() * 0.5),
              tip = [px, py, px + l * Math.cos(b), py + l * Math.sin(b)];
            tones[Math.min(2, (r() * 3) | 0)].push(tip);
            if (r() < 0.16) tones[3].push([mix(px, tip[2], 0.55), mix(py, tip[3], 0.55), tip[2], tip[3]]);
          }
        if (!depth && i > 9 && i % 13 === 4 && k < 0.8) for (let s = -1; s < 2; s += 2) grow(px, py, a + s * 0.62, len * 0.36 * (1 - k * 0.6), 1);
      }
    };
    grow(18, 128, -0.13, 268, 0);
    [
      ['rgb(9,40,27)', 2.3],
      ['rgb(24,78,48)', 1.9],
      ['rgb(58,116,72)', 1.5],
    ].forEach(([q, w], i) => {
      g.strokeStyle = q;
      g.lineWidth = w;
      g.beginPath();
      tones[i].forEach(l => {
        g.moveTo(l[0], l[1]);
        g.lineTo(l[2], l[3]);
      });
      g.stroke();
    });
    wood.forEach(l => {
      g.strokeStyle = 'rgb(88,54,30)';
      g.lineWidth = l[4];
      g.beginPath();
      g.moveTo(l[0], l[1]);
      g.lineTo(l[2], l[3]);
      g.stroke();
    });
    g.strokeStyle = 'rgba(232,240,240,.85)';
    g.lineWidth = 1.7;
    g.beginPath();
    tones[3].forEach(l => {
      g.moveTo(l[0], l[1]);
      g.lineTo(l[2], l[3]);
    });
    g.stroke();
    return c;
  }
  const forgeStar = (a, b) => {
    const c = sheet(128, 128),
      g = c.getContext('2d');
    g.translate(64, 64);
    facets(g, 58, 25, k => css(a.map((v, i) => mix(v, b[i], k))));
    g.strokeStyle = 'rgba(255,240,206,.35)';
    g.lineWidth = 1;
    starPath(g, 58, 25);
    g.stroke();
    return c;
  };
  const forgeGlint = () => {
    const c = sheet(160, 160),
      g = c.getContext('2d');
    g.translate(80, 80);
    for (let k = 0; k < 4; k++) {
      const l = k % 2 ? 30 : 76,
        w = k % 2 ? 1.5 : 2.3,
        p = g.createLinearGradient(-l, 0, l, 0);
      [
        [0, 0],
        [0.38, 0.16],
        [0.5, 0.95],
        [0.62, 0.16],
        [1, 0],
      ].forEach(([q, a]) => p.addColorStop(q, 'rgba(255,226,160,' + a + ')'));
      g.save();
      g.rotate((k * PI) / 4);
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(-l, 0);
      g.quadraticCurveTo(0, -w, l, 0);
      g.quadraticCurveTo(0, w, -l, 0);
      g.fill();
      g.restore();
    }
    const p = g.createRadialGradient(0, 0, 0, 0, 0, 26);
    p.addColorStop(0, 'rgba(255,220,146,.8)');
    p.addColorStop(1, 'rgba(255,200,110,0)');
    g.fillStyle = p;
    g.fillRect(-26, -26, 52, 52);
    return c;
  };
  function forgeRays(seed) {
    // веер мягких лучей из раскрытой коробки
    const a = sheet(300, 240),
      g = a.getContext('2d'),
      r = rng(seed);
    g.translate(150, 206);
    for (let i = 0; i < 17; i++) {
      const th = -PI / 2 + (i / 16 - 0.5) * 1.62 + (r() - 0.5) * 0.08,
        w = 0.018 + r() * 0.05,
        l = 130 + r() * 74,
        p = g.createRadialGradient(0, 0, 6, 0, 0, l),
        q = 0.3 + r() * 0.42;
      p.addColorStop(0, 'rgba(255,206,112,' + q + ')');
      p.addColorStop(0.45, 'rgba(255,184,84,' + q * 0.5 + ')');
      p.addColorStop(1, 'rgba(255,160,60,0)');
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(-14 * Math.cos(th + PI / 2) * 2, 0);
      g.lineTo(l * Math.cos(th - w), l * Math.sin(th - w));
      g.lineTo(l * Math.cos(th + w), l * Math.sin(th + w));
      g.lineTo(28 * Math.cos(th + PI / 2), 0);
      g.fill();
    }
    const b = sheet(300, 240),
      q = b.getContext('2d');
    [
      [-1, -1],
      [1, -1],
      [0, 0],
      [-1, 1],
      [1, 1],
    ].forEach(([x, y], i) => {
      q.globalAlpha = 1 / (i + 1);
      q.drawImage(a, x, y);
    });
    const d = sheet(300, 240),
      e = d.getContext('2d');
    [
      [-3, -1],
      [3, 1],
      [0, 0],
      [-2, 3],
      [2, -3],
      [0, 2],
    ].forEach(([x, y], i) => {
      e.globalAlpha = 1 / (i + 1);
      e.drawImage(b, x, y);
    });
    e.globalAlpha = 1;
    e.globalCompositeOperation = 'destination-in';
    const m = e.createLinearGradient(0, 110, 0, 206);
    m.addColorStop(0, '#000');
    m.addColorStop(1, 'rgba(0,0,0,0)');
    e.fillStyle = m;
    e.fillRect(0, 0, 300, 240);
    return d;
  }

  // Что вылетает из коробки: у каждой веточки, звёздочки и искры путь известен заранее
  function forgeBurst() {
    const r = rng(2026),
      list = [];
    for (let i = 0; i < 9; i++) {
      const a = -PI / 2 + (((i * 4) % 9) / 8 - 0.5) * 2.1 + (r() - 0.5) * 0.12,
        v = 980 + r() * 620;
      list.push({
        kind: 'twig',
        img: i % 3,
        x: CX + (r() - 0.5) * 240,
        y: 372,
        vx: v * Math.cos(a) * 0.95,
        vy: v * Math.sin(a),
        k: 1.55,
        vt: 860 + r() * 160,
        spin: (r() - 0.5) * 7,
        a0: a + (r() - 0.5),
        s: 0.5 + r() * 0.42,
        born: r() * 0.1,
        life: 1.9,
        front: i % 2,
        flip: r() < 0.5 ? -1 : 1,
      });
    }
    for (let i = 0; i < 20; i++) {
      const a = -PI / 2 + (i / 19 - 0.5) * 2.3 + (r() - 0.5) * 0.16,
        v = 620 + r() * 840;
      list.push({
        kind: 'star',
        img: i % 4,
        x: CX + (r() - 0.5) * 260,
        y: 380,
        vx: v * Math.cos(a),
        vy: v * Math.sin(a),
        k: 2.1,
        vt: 150 + r() * 90,
        spin: (r() - 0.5) * 4,
        a0: r() * TAU,
        flipRate: 3 + r() * 5,
        phase: r() * TAU,
        s: 0.2 + r() * 0.3,
        born: r() * 0.14,
        life: 1.65 + r() * 0.85,
        front: i % 3,
      });
    }
    for (let i = 0; i < 96; i++) {
      const a = -PI / 2 + (r() - 0.5) * 2.7,
        last = i < 15,
        v = last ? 420 + r() * 620 : 420 + r() * 1080;
      list.push({
        kind: 'spark',
        x: CX + (r() - 0.5) * 340,
        y: 392 + r() * 30,
        vx: v * Math.cos(a),
        vy: v * Math.sin(a),
        k: 2.5,
        vt: last ? 34 : 46 + r() * 70,
        phase: r() * TAU,
        rate: 5 + r() * 9,
        s: last ? 2.4 + r() * 2 : 1.5 + Math.pow(r(), 2) * 3.6,
        born: r() * (last ? 0.1 : 0.22),
        life: last ? 2.62 : 0.9 + r() * 1.5,
        cold: r() < 0.4,
        front: 1,
      });
    }
    return list;
  }

  function forge() {
    const kit = {},
      q = 1.2,
      hi = [24, 100, 75],
      lo = [6, 44, 34];
    const bounce = (g, w, h) => {
      wash(g, w, h, 0, h, 0, h * 0.66, [
        [0, 'rgba(150,28,42,.22)'],
        [1, 'rgba(150,28,42,0)'],
      ]);
    };
    kit.front = forgePaper(BX * 2 * q, BY * q, hi, lo, 64, 0, bounce);
    kit.right = forgePaper(BZ * 2 * q, BY * q, [11, 58, 44], [3, 25, 20], 64, 0, bounce);
    kit.back = kit.front;
    kit.left = kit.right;
    kit.lining = forgeLining(520, 416);
    kit.lidFront = forgePaper(LX * 2 * q, (L1 - L0) * q, [30, 114, 87], [10, 60, 46], 38, 1);
    kit.lidRight = forgePaper(LZ * 2 * q, (L1 - L0) * q, [13, 66, 50], [5, 34, 27], 38, 1);
    kit.lidTop = forgePaper(LX * 2 * q, LZ * 2 * q, [38, 126, 97], [16, 78, 59], 64, 0, snowOn);
    kit.seal = forgeSeal();
    kit.twigs = [5, 19, 47].map(forgeTwig);
    kit.stars = [
      [
        [176, 104, 28],
        [255, 226, 150],
      ],
      [
        [176, 158, 126],
        [252, 242, 218],
      ],
      [
        [104, 14, 30],
        [206, 62, 70],
      ],
      [
        [8, 60, 44],
        [66, 150, 112],
      ],
    ].map(([a, b]) => forgeStar(a, b));
    kit.shade = halo(160, [
      [0, 'rgba(8,2,2,.82)'],
      [0.45, 'rgba(8,2,2,.52)'],
      [0.75, 'rgba(8,2,2,.17)'],
      [1, 'rgba(8,2,2,0)'],
    ]);
    kit.core = halo(200, [
      [0, 'rgba(255,220,142,.92)'],
      [0.24, 'rgba(255,200,104,.68)'],
      [0.56, 'rgba(244,156,60,.25)'],
      [1, 'rgba(220,110,30,0)'],
    ]);
    kit.puff = halo(100, [
      [0, 'rgba(238,232,220,.5)'],
      [0.5, 'rgba(230,220,204,.22)'],
      [1, 'rgba(226,210,190,0)'],
    ]);
    kit.warm = halo(24, [
      [0, 'rgba(255,238,196,1)'],
      [0.2, 'rgba(255,212,128,.85)'],
      [0.5, 'rgba(255,176,78,.24)'],
      [1, 'rgba(255,150,50,0)'],
    ]);
    kit.cold = halo(24, [
      [0, 'rgba(240,246,248,1)'],
      [0.2, 'rgba(206,226,236,.8)'],
      [0.5, 'rgba(170,204,224,.2)'],
      [1, 'rgba(150,190,220,0)'],
    ]);
    kit.glint = forgeGlint();
    kit.rays = [forgeRays(3), forgeRays(8)];
    kit.burst = forgeBurst();
    return kit;
  }

  /* ───────── Поверхности ───────── */

  let ctx = null,
    kit = null;
  const trace = (g, pts) => {
    g.beginPath();
    pts.forEach(p => g.lineTo(p[0], p[1]));
    g.closePath();
  };
  const facing = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  // Одна клетка рисунка между четырьмя точками кадра; клетки чуть перекрываются, швов нет
  const tile = (g, img, sx, sy, w, h, ex, ey, a, b, c, d) => {
    const ux = (b[0] - a[0] + d[0] - c[0]) / 2 / w,
      uy = (b[1] - a[1] + d[1] - c[1]) / 2 / w,
      vx = (c[0] - a[0] + d[0] - b[0]) / 2 / h,
      vy = (c[1] - a[1] + d[1] - b[1]) / 2 / h;
    g.setTransform(ux, uy, vx, vy, (a[0] + b[0] + c[0] + d[0]) / 4 - (ux * w + vx * h) / 2, (a[1] + b[1] + c[1] + d[1]) / 4 - (uy * w + vy * h) / 2);
    g.drawImage(img, sx, sy, w + ex, h + ey, 0, 0, w + ex, h + ey);
  };
  const drape = (g, img, nu, nv, P) => {
    const w = img.width / nu,
      h = img.height / nv;
    let last = null;
    for (let j = 0; j <= nv; j++) {
      const row = [];
      for (let i = 0; i <= nu; i++) row.push(P(i / nu, j / nv));
      if (last) for (let i = 0; i < nu; i++) tile(g, img, i * w, (j - 1) * h, w, h, i < nu - 1 ? 1.2 : 0, j < nv ? 1.2 : 0, last[i], last[i + 1], row[i], row[i + 1]);
      last = row;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  };
  // Золотая кромка: блик лампы едет вдоль ребра
  const edge = (g, pts, w, base = 0.44) => {
    const a = pts[0],
      b = pts[pts.length - 1],
      p = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      p.addColorStop(k, gold(base + 0.1 * Math.sin(i * 2.3 + a[0]) + 0.62 * sweep(mix(a[0], b[0], k), mix(a[1], b[1], k))));
    }
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    pts.forEach(q => g.lineTo(q[0], q[1]));
    g.strokeStyle = 'rgba(20,8,2,.62)';
    g.lineWidth = w + 2;
    g.stroke();
    g.strokeStyle = p;
    g.lineWidth = w;
    g.stroke();
  };
  // Отсвет лампы на матовой бумаге
  const sheen = (g, pts, force) => {
    let x0 = 1e9,
      x1 = -1e9,
      y = 0;
    pts.forEach(p => {
      x0 = Math.min(x0, p[0]);
      x1 = Math.max(x1, p[0]);
      y += p[1] / pts.length;
    });
    const p = g.createLinearGradient(x0, y, x1, y);
    for (let i = 0; i <= 10; i++) p.addColorStop(i / 10, 'rgba(196,255,226,' + Math.min(0.2, force * sweep(mix(x0, x1, i / 10), y)).toFixed(3) + ')');
    trace(g, pts);
    g.fillStyle = p;
    g.fill();
  };

  const WALLS = {
    front: { o: [-BX, BZ], u: [2 * BX, 0], d: [0, 1] },
    right: { o: [BX, BZ], u: [0, -2 * BZ], d: [1, 0] },
    back: { o: [BX, -BZ], u: [-2 * BX, 0], d: [0, -1] },
    left: { o: [-BX, -BZ], u: [0, 2 * BZ], d: [-1, 0] },
  };
  // Стенка: стоит прямо либо отгибается наружу лепестком — у верха изгиб сильнее
  function wall(g, M, name, ang, glow) {
    const q = WALLS[name],
      nv = ang ? 13 : 5,
      nu = 7,
      rows = [],
      bend = [];
    let z = 0,
      y = 0;
    for (let j = 0; j <= nv; j++) {
      const row = [];
      for (let i = 0; i <= nu; i++) {
        const k = i / nu;
        row.push(spot(M, q.o[0] + q.u[0] * k + q.d[0] * z, y, q.o[1] + q.u[1] * k + q.d[1] * z));
      }
      rows.push(row);
      const a = ang * (0.52 + (0.96 * (j + 0.5)) / nv);
      bend.push(a);
      z += (BY / nv) * Math.sin(a);
      y += (BY / nv) * Math.cos(a);
    }
    const groups = [];
    for (let j = 0; j < nv; j++) {
      const outer = facing(rows[j + 1][0], rows[j + 1][nu], rows[j][nu]) > 0,
        last = groups[groups.length - 1];
      if (last && last.outer === outer) last.list.push(j);
      else groups.push({ outer, list: [j] });
    }
    const depth = j => rows[j][3][2] + rows[j + 1][3][2];
    groups.sort((a, b) => depth(a.list[a.list.length >> 1]) - depth(b.list[b.list.length >> 1]));
    groups.forEach(({ outer, list }) => {
      const j0 = list[0],
        j1 = list[list.length - 1] + 1,
        img = outer ? kit[name] : kit.lining,
        w = img.width / nu,
        h = img.height / nv,
        pts = [];
      for (let j = j0; j <= j1; j++) pts.push(rows[j][0]);
      for (let j = j1; j >= j0; j--) pts.push(rows[j][nu]);
      trace(g, pts);
      g.fillStyle = g.strokeStyle = outer ? 'rgb(8,50,38)' : 'rgb(190,130,58)';
      g.lineWidth = 1;
      g.fill();
      g.stroke();
      if (ang) list.sort((a, b) => depth(a) - depth(b));
      list.forEach(j => {
        const up = rows[j + 1],
          low = rows[j];
        if (Math.abs(facing(up[0], up[nu], low[nu])) > 40)
          for (let i = 0; i < nu; i++) tile(g, img, i * w, (nv - 1 - j) * h, w, h, i < nu - 1 ? 1.2 : 0, j ? 1.2 : 0, up[i], up[i + 1], low[i], low[i + 1]);
      });
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (!ang) return;
      const a = rows[j0][3],
        b = rows[j1][3],
        p = g.createLinearGradient(a[0], a[1], b[0] + 0.1, b[1] + 0.1);
      for (let j = j0; j < j1; j++) {
        const k = (j + 0.5 - j0) / (j1 - j0),
          q = outer ? 0.5 * Math.sin(Math.min(bend[j], PI / 2)) : 0.6 * (1 - glow) + 0.2 * (j / nv) * (j / nv);
        p.addColorStop(k, outer ? 'rgba(0,9,6,' + q.toFixed(3) + ')' : 'rgba(52,18,4,' + q.toFixed(3) + ')');
      }
      trace(g, pts);
      g.fillStyle = p;
      g.fill();
    });
    if (ang) {
      edge(
        g,
        rows.map(r => r[0]),
        3,
      );
      edge(
        g,
        rows.map(r => r[nu]),
        3,
      );
      edge(g, [rows[nv][0], rows[nv][nu]], 3.6, 0.6);
      edge(g, [rows[0][0], rows[0][nu]], 3);
    }
    return [rows[nv][0], rows[nv][nu], rows[0][nu], rows[0][0]];
  }

  // Крышка: пять пластин; дальние видны изнутри, ближние снаружи
  function lid(g, M, glow) {
    const v = (x, y, z) => at(M, x, y, z),
      A = [v(-LX, L1, -LZ), v(LX, L1, -LZ), v(LX, L1, LZ), v(-LX, L1, LZ)],
      B = [v(-LX, L0, -LZ), v(LX, L0, -LZ), v(LX, L0, LZ), v(-LX, L0, LZ)];
    const plates = [
      ['lidTop', A[0], A[1], A[2], A[3], 7, 6],
      ['lidFront', A[3], A[2], B[2], B[3], 7, 2],
      ['lidRight', A[2], A[1], B[1], B[2], 6, 2],
      ['lidFront', A[1], A[0], B[0], B[1], 7, 2],
      ['lidRight', A[0], A[3], B[3], B[0], 6, 2],
    ].map(([tex, a, b, c, d, nu, nv]) => {
      const s = [a, b, c, d].map(flat);
      return { tex, a, b, c, d, nu, nv, s, out: facing(s[0], s[1], s[2]) > 0 };
    });
    [false, true].forEach(near =>
      plates.forEach(p => {
        if (p.out !== near || Math.abs(facing(p.s[0], p.s[1], p.s[2])) < 60) return;
        trace(g, p.s);
        g.fillStyle = g.strokeStyle = near ? 'rgb(12,66,50)' : 'rgb(196,136,62)';
        g.lineWidth = 1;
        g.fill();
        g.stroke();
        drape(g, near ? kit[p.tex] : kit.lining, p.nu, p.nv, (u, w) => flat([0, 1, 2].map(i => mix(mix(p.a[i], p.b[i], u), mix(p.d[i], p.c[i], u), w))));
        if (near) sheen(g, p.s, 0.1);
        else {
          trace(g, p.s);
          g.fillStyle = 'rgba(48,16,4,' + (0.12 + 0.6 * (1 - glow) + (p.tex === 'lidTop' ? 0 : 0.16)).toFixed(3) + ')';
          g.fill();
        }
        edge(g, [p.s[0], p.s[1]], 3.4);
        edge(g, [p.s[1], p.s[2]], 3);
        edge(g, [p.s[2], p.s[3]], 3.8, 0.52);
        edge(g, [p.s[3], p.s[0]], 3);
      }),
    );
    return plates;
  }

  /* ───────── Атлас ───────── */

  const STOPS = [0, 0.06, 0.17, 0.3, 0.43, 0.57, 0.7, 0.83, 0.94, 1],
    THREAD = [-0.03, 0.035, -0.016, 0.014, -0.014, 0.014, -0.012, 0.016, 0.035, -0.03];
  // Точка ленты в осях камеры: ось p, нормаль n, поперечник c, полуширина w, место вдоль ленты s
  const knit = (p, n, c, w, s) => ({
    p,
    n,
    c,
    s,
    l: flat([p[0] - c[0] * w, p[1] - c[1] * w, p[2] - c[2] * w]),
    r: flat([p[0] + c[0] * w, p[1] + c[1] * w, p[2] + c[2] * w]),
  });
  const strip = (list, nodes, o) => {
    for (let i = 1; i < nodes.length; i++) list.push({ A: nodes[i - 1], B: nodes[i], o, z: (nodes[i - 1].p[2] + nodes[i].p[2]) / 2 + (o.z || 0) });
  };
  // Лента-пружина: выходит из точки p и идёт под углом th(s) в плоскости (d, q); длина не меняется
  const coil = (M, o, d, q, c, len, n, th, wide, twist) => {
    const D = turn(M, d),
      Q = turn(M, q),
      C = turn(M, c),
      out = [],
      h = len / n;
    let p = at(M, o[0], o[1], o[2]);
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        a = th(s),
        x = Math.cos(a),
        y = Math.sin(a);
      const N = [Q[0] * x - D[0] * y, Q[1] * x - D[1] * y, Q[2] * x - D[2] * y],
        f = twist ? twist(s) : 0,
        cf = Math.cos(f),
        sf = Math.sin(f);
      out.push(knit(p, f ? [0, 1, 2].map(k => N[k] * cf - C[k] * sf) : N, f ? [0, 1, 2].map(k => C[k] * cf + N[k] * sf) : C, wide(s), s));
      p = [p[0] + h * (D[0] * x + Q[0] * y), p[1] + h * (D[1] * x + Q[1] * y), p[2] + h * (D[2] * x + Q[2] * y)];
    }
    return out;
  };
  function weave(g, list, sorted) {
    if (sorted) list.sort((a, b) => a.z - b.z);
    list.forEach(({ A, B, o }) => {
      const s = (A.s + B.s) / 2;
      let [nx, ny, nz] = unit(A.n[0] + B.n[0], A.n[1] + B.n[1], A.n[2] + B.n[2]);
      const see = nz - (nx * A.p[0]) / FOCUS - (ny * A.p[1]) / FOCUS,
        outer = o.flip ? see < 0 : see > 0;
      if (see < 0) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
      const ax = (A.l[0] + B.l[0]) / 2,
        ay = (A.l[1] + B.l[1]) / 2,
        bx = (A.r[0] + B.r[0]) / 2,
        by = (A.r[1] + B.r[1]) / 2,
        dx = (B.l[0] + B.r[0] - A.l[0] - A.r[0]) / 2,
        dy = (B.l[1] + B.r[1] - A.l[1] - A.r[1]) / 2,
        dl = Math.hypot(dx, dy) || 1,
        ex = (dx / dl) * 0.8,
        ey = (dy / dl) * 0.8;
      const flatOn = dl < 0.5,
        wx = flatOn ? bx - ax : -dy / dl,
        wy = flatOn ? by - ay : dx / dl,
        far = flatOn ? 1 : (bx - ax) * wx + (by - ay) * wy;
      if (Math.abs(far) < 0.25 || Math.min(A.l[1], A.r[1], B.l[1], B.r[1]) > H + 4) return;
      const p = g.createLinearGradient(ax, ay, ax + wx * far, ay + wy * far),
        shine = (o.sweep || 0.34) * sweep((ax + bx) / 2, (ay + by) / 2),
        ao = (o.ao ? o.ao(s) : 1) * (outer ? 1 : 0.64),
        fold = o.pleat ? o.pleat(s) : 0,
        bend = (o.bend || 0.3) * (outer ? 1 : -1);
      for (let i = 0; i < 10; i++) {
        const v = STOPS[i],
          b = (v - 0.5) * bend,
          k = 1 - (b * b) / 2;
        p.addColorStop(
          v,
          gold(
            (lit(nx * k + A.c[0] * b, ny * k + A.c[1] * b, nz * k + A.c[2] * b) + (o.base || 0)) * ao +
              THREAD[i] +
              fold * (Math.sin(v * TAU * (o.folds || 3.4) + 1) - 0.3) +
              shine * ao,
          ),
        );
      }
      g.fillStyle = p;
      const cutA = o.cut ? clamp((A.s - 1 + o.cut) / o.cut) / 2 : 0,
        cutB = o.cut ? clamp((B.s - 1 + o.cut) / o.cut) / 2 : 0;
      const piece = (a0, a1, b0, b1) => {
        g.beginPath();
        g.moveTo(mix(A.l[0], A.r[0], a0) - ex, mix(A.l[1], A.r[1], a0) - ey);
        g.lineTo(mix(A.l[0], A.r[0], a1) - ex, mix(A.l[1], A.r[1], a1) - ey);
        g.lineTo(mix(B.l[0], B.r[0], b1) + ex, mix(B.l[1], B.r[1], b1) + ey);
        g.lineTo(mix(B.l[0], B.r[0], b0) + ex, mix(B.l[1], B.r[1], b0) + ey);
        g.fill();
      };
      if (cutB) {
        piece(0, 0.5 - cutA, 0, 0.5 - cutB);
        piece(0.5 + cutA, 1, 0.5 + cutB, 1);
      } else piece(0, 1, 0, 1);
      g.strokeStyle = 'rgba(62,28,6,.6)';
      g.lineWidth = 1.5;
      g.lineCap = 'butt';
      g.beginPath();
      g.moveTo(A.l[0] - ex, A.l[1] - ey);
      g.lineTo(B.l[0] + ex, B.l[1] + ey);
      g.moveTo(A.r[0] - ex, A.r[1] - ey);
      g.lineTo(B.r[0] + ex, B.r[1] + ey);
      g.stroke();
    });
  }

  // Петля банта: вперёд от узла, круглый поворот и обратно; угол подобран так, чтобы она замкнулась точно в узле
  const swirl = (s, al) => -al + (PI + 2 * al) * soft(clamp((s - 0.5) / 0.66 + 0.5));
  const CLOSE = (() => {
    let lo = 0.02,
      hi = 1.4;
    for (let i = 0; i < 40; i++) {
      const al = (lo + hi) / 2;
      let q = 0;
      for (let k = 0; k < 200; k++) q += Math.sin(swirl((k + 0.5) / 200, al));
      if (q > 0) lo = al;
      else hi = al;
    }
    return (lo + hi) / 2;
  })();
  const LOOPS = [
    // сторона, подъём, длина, ширина, наклон назад, когда развязывается
    { side: -1, up: 58, len: 410, wide: 106, lean: 0.02, free: 2.1, y: 46 },
    { side: 1, up: 54, len: 420, wide: 106, lean: 0.02, free: 2.03, y: 46 },
    { side: -1, up: 14, len: 578, wide: 136, lean: 0.06, free: 1.95, y: 34 },
    { side: 1, up: 10, len: 590, wide: 136, lean: 0.06, free: 1.86, y: 34 },
  ];
  const drop = u => (u > 0 ? 300 * u - 1500 * u * u : 0); // сорвалось: подпрыгнуло и упало

  function bow(list, M, t, p) {
    const pinch = k => 0.27 + 0.73 * soft(clamp(k / 0.36));
    LOOPS.forEach((q, n) => {
      const u = t - q.free,
        f = u - 0.2,
        open = settle(u, 5.2, 12.5),
        fall = drop(f);
      if (fall < -1100) return;
      const pull = 1 - 0.15 * soft(span(t, UNTIE + (n % 2) * 0.02, q.free)),
        up = q.up * DEG + p.flap * (q.side < 0 ? 1 : -1) * (q.up > 30 ? 1.5 : 1) + (u > 0 ? 1.05 * ring(u, 4.2, 8.5) - 1.9 * soft(clamp((u - 0.05) / 0.7)) : 0),
        cu = Math.cos(up),
        su = Math.sin(up),
        cl = Math.cos(q.lean),
        sl = Math.sin(q.lean),
        s = q.side;
      const d = [s * cu, su, 0],
        c = [-s * su * cl, cu * cl, -sl],
        e = [s * su * sl, -cu * sl, -cl];
      const wave = v => 1.05 * Math.exp(-0.9 * Math.max(0, u)) * Math.sin(TAU * (1.15 * v - 1.7 * u) + s) * (0.3 + 0.7 * v);
      const nodes = coil(
        M,
        [s * 10 + s * 150 * Math.max(0, f), q.y + fall, 6 + 300 * Math.max(0, f)],
        d,
        e,
        c,
        q.len * pull * (1 - (q.side < 0 ? 0.19 : 0.1) * clamp(open)),
        q.up > 30 ? 96 : 132,
        v => mix(swirl(v, CLOSE), wave(v), open),
        v => (q.wide / 2) * mix(pinch(Math.min(v, 1 - v)), pinch(v), clamp(open)) * (1 + 0.1 * Math.pow(Math.sin(TAU * v), 2) - 0.1 * bell(v - 0.5, 0.1)),
        v => s * 0.3 * Math.sin(TAU * v) * (1 - clamp(open)) + 0.5 * clamp(open) * Math.sin(5 * v + 3 * u),
      );
      strip(list, nodes, {
        flip: true,
        bend: 0.85,
        ao: v => mix(0.3, 1, soft(clamp((Math.min(v, 1 - v) + 0.02) / 0.3))) * (v > 0.55 ? mix(0.72, 1, clamp(open)) : 1),
        pleat: v => 0.2 * (1 - soft(clamp(Math.min(v, 1 - v) / 0.44))) * (1 - 0.6 * clamp(open)),
        folds: q.up > 30 ? 2.6 : 3.4,
        cut: open > 0.5 ? 0.07 : 0,
      });
    });
    // Узел
    const u = t - 2.17,
      f = drop(u - 0.04);
    if (f > -1100) {
      const nodes = [],
        K = u > 0 ? chainOf(M, move(50 * u, f, 420 * u), about(0, 42, 20, chainOf(rotX(3.6 * u), rotZ(-2 * u)))) : M,
        wide = 1 + 0.5 * soft(clamp(u / 0.3));
      for (let i = 0; i <= 60; i++) {
        const a = (-105 + 3.5 * i) * DEG,
          y = Math.sin(a),
          z = Math.cos(a);
        nodes.push(knit(at(K, 0, 42 + 42 * y * wide, 20 + 27 * z), unitOf(turn(K, [0, y * 0.7, z])), turn(K, [1, 0, 0]), 37 * (1 - 0.16 * z), i / 60));
      }
      strip(list, nodes, { bend: 1.5, pleat: () => 0.13, folds: 2.5, ao: v => 0.55 + 0.45 * Math.sin(PI * v), z: 30 });
    }
  }
  const unitOf = v => unit(v[0], v[1], v[2]);

  // Концы банта: лежат на крышке, перегибаются через край и свисают
  const TAILS = [
    { a: -39, len: 452, pull: 1.9, free: 2.08, w: 41 },
    { a: 45, len: 470, pull: UNTIE, free: 1.98, w: 41 },
  ];
  function tails(list, M, t, p) {
    TAILS.forEach((q, n) => {
      const a = q.a * DEG,
        rim = LZ / Math.cos(a),
        u = Math.max(0, t - q.free),
        tug = 86 * soft(span(t, q.pull, q.pull + 0.16)),
        y = drop(u);
      if (y < -1200) return;
      const slide = 520 * u;
      const nodes = coil(
        M,
        [Math.sin(a) * slide * 0.5, L1 + 12 + y, 6 + slide * 0.5],
        [Math.sin(a), 0, Math.cos(a)],
        [0, 1, 0],
        n ? [Math.cos(a), 0, -Math.sin(a)] : [0.94, 0, 0.34],
        q.len + tug,
        62,
        s => {
          const x = s * (q.len + tug),
            hang = span(x, rim + 24, rim + 120);
          return (
            0.5 * (1 - span(x, 0, 70)) -
            0.34 * Math.sin(clamp(x / rim) * TAU) * 0.5 -
            (PI / 2 + 0.06) * soft(span(x, rim - 14, rim + 52)) +
            hang * (1 - (0.75 * tug) / 86) * (0.55 * Math.sin((x - rim) / 40 + n * 1.7 + 3 * p.sway) + p.sway * 1.2) +
            u * 3 * Math.sin(s * 7 - t * 9)
          );
        },
        s => q.w * (0.5 + 0.5 * soft(clamp(s / 0.22))),
      );
      strip(list, nodes, { bend: 0.5, cut: 0.075, base: 0.06, ao: s => mix(0.4, 1, soft(clamp(s / 0.2))), sweep: 0.4, z: 14 });
    });
  }

  // Перевязь: до отметки hold прижата к коробке, дальше свободна и скручивается
  const BANDS = [
    { d: [0, 1], half: BZ, start: 2.2, R: 62 },
    { d: [1, 0], half: BX, start: 2.27, R: 58 },
    { d: [-1, 0], half: BX, start: 2.24, R: 27, wave: 0.26, hidden: 1 },
    { d: [0, -1], half: BZ, start: 2.3, R: 44, hidden: 1 },
  ];
  function bands(t, p, body, top, loose) {
    BANDS.forEach((q, n) => {
      const [dx, dz] = q.d,
        reach = q.half + LIP,
        full = L0 + (L1 - L0) + reach,
        k = span(t, q.start, q.start + 0.5),
        hold = full * (1 - soft(k) * (0.35 + 0.65 * k)),
        u = Math.max(0, t - q.start - 0.5),
        y0 = -1500 * u * u;
      if (y0 < -900) return;
      const c = [dz, 0, -dx],
        up = [0, 1, 0],
        out = [dx, 0, dz],
        w = 35,
        S = { base: n ? 0.06 : 0.2, bend: 0.42, sweep: 0.62, z: 6 };
      const spotAt = x =>
        x < L0
          ? [p.box, dx * (q.half + 3), x, dz * (q.half + 3), out, PI / 2]
          : x < L1
            ? [p.lid, dx * (reach + 3), x, dz * (reach + 3), out, PI / 2]
            : [p.lid, dx * (reach - (x - L1)), L1 + 3, dz * (reach - (x - L1)), up, PI];
      const run = (from, to, list) => {
        const a = Math.max(0, from),
          b = Math.min(to, hold);
        if (b - a < 1) return;
        const m = Math.max(1, Math.round((b - a) / 15)),
          nodes = [];
        for (let i = 0; i <= m; i++) {
          const x = mix(a, b, i / m),
            [M, X, Y, Z, N] = spotAt(Math.min(x, to - 0.01)),
            tilt = 0.05 * Math.sin(x / 31 + n);
          nodes.push(knit(at(M, X, Y, Z), unitOf(turn(M, [N[0] + dz * tilt, N[1] + tilt, N[2] - dx * tilt])), turn(M, c), w, x / full));
        }
        strip(list, nodes, S);
      };
      if (!q.hidden) {
        run(0, L0, body);
        run(L0, L1, top);
      }
      run(L1, full, top);
      if (k > 0) {
        const [M, X, Y, Z, , th] = spotAt(Math.max(0, hold - 0.01)),
          len = full - hold,
          R = q.R * (1 + 0.42 * ring(t - q.start, 3.4, 15)),
          m = Math.max(3, Math.round(len / 9));
        if (len > 4)
          strip(
            loose,
            coil(
              M,
              [X, Y + y0, Z + 2],
              out,
              up,
              c,
              len,
              m,
              s => {
                const x = s * len,
                  a = th - x / R,
                  low = -PI / 2 - (q.wave ? -0.02 : 0.1);
                return a > low ? a : low + (q.wave || 0.62) * Math.sin((x / R - th + low) * 0.85 - 5 * (t - q.start)) * Math.exp(-0.0016 * x);
              },
              () => w,
            ),
            { base: 0.1, bend: 0.5, sweep: 0.45, cut: 0.06, z: q.hidden ? -500 : 60 },
          );
      }
    });
  }

  /* ───────── Ход: что где стоит в момент t ───────── */

  function pose(t) {
    const a = t - KICK1,
      b = t - KICK2,
      c = t - POP,
      brace = soft(span(t, 2.6, 2.8)) * (1 - span(t, POP, POP + 0.04)),
      shiver = brace * Math.sin(t * 88);
    const roll = 0.036 * ring(a, 4.4, 14.5) - 0.05 * ring(b, 4.1, 13.6) + 0.0035 * shiver,
      nod = -0.012 * ring(a - 0.03, 5, 17) + 0.024 * ring(b - 0.03, 4.8, 16);
    const squash = 1 + 0.03 * ring(a, 9, 26) + 0.042 * ring(b, 8.5, 25) - 0.045 * brace + 0.075 * ring(c, 8, 27) * (c > 0 ? 1 : 0),
      wide = 1 / Math.sqrt(squash),
      hop = 7 * clap(a, 7, 13) + 13 * clap(b, 6.4, 12.4);
    const sink = t > 3.14 ? 1640 * Math.pow(t - 3.14, 2) : 0,
      shake = 5 * ring(c, 13, 58);
    const recoil = 20 * DEG * settle(c - 0.02, 6, 7); // отдача: вылетая, крышка доворачивает коробку к зрителю
    const world = chainOf(move(shake * 0.6, -shake, 0), VIEW, rotY(recoil), move(0, -sink, 0));
    const box = chainOf(world, about(roll > 0 ? -BX : BX, 0, 0, rotZ(roll)), about(0, 0, nod > 0 ? BZ : -BZ, rotX(nod)), move(0, hop, 0), size(wide, squash, wide));
    const lift = 9 * clap(a - 0.02, 6, 15) + 19 * clap(b - 0.02, 5.4, 13.5) + brace * (4 + 2.5 * Math.sin(t * 71)),
      tip = 0.012 * clap(a - 0.02, 6, 15),
      jaw = -0.03 * clap(b - 0.02, 5.4, 13.5);
    const p = {
      box,
      lift,
      sink,
      sway: 0.045 * Math.sin(2.1 * t + 0.5) + 0.2 * ring(a - 0.02, 2, 7.4) - 0.27 * ring(b - 0.02, 1.9, 7.1),
      flap: 0.012 * Math.sin(1.8 * t) - 0.13 * ring(a - 0.02, 4, 13) + 0.19 * ring(b - 0.02, 3.8, 12.4),
    };
    if (c <= 0) p.lid = chainOf(box, move(0, lift, 0), about(-LX, L0, 0, rotZ(tip)), about(0, L0, -LZ, rotX(jaw)));
    else {
      const lean = 0.055 * ring(c, 5, 9);
      p.lid = chainOf(
        world,
        move(210 * c + 120 * c * c, 1720 * c - 620 * c * c + sink, 420 * c),
        about(0, (L0 + L1) / 2, 0, chainOf(rotY(-0.55 * c), rotZ(-0.75 * c + lean), rotX(-2.5 * c - 1.2 * c * c))),
      );
    }
    p.bow = chainOf(
      p.lid,
      move(0, L1, 0),
      rotY(-YAW * 0.74),
      rotZ(-0.6 * roll + 0.055 * ring(a - 0.03, 3.3, 10.5) - 0.075 * ring(b - 0.03, 3, 10) + 0.006 * Math.sin(1.5 * t + 1)),
    );
    p.leak = clamp(0.45 * clap(a - 0.02, 6, 15) + 0.85 * clap(b - 0.02, 5.4, 13.5) + 0.95 * soft(span(t, 2.4, 2.8)) * (0.84 + 0.16 * Math.sin(t * 43)));
    p.glow = t < POP ? 0 : soft(span(t, POP, POP + 0.1)) * (1 - soft(span(t, 3.12, 3.74)));
    return p;
  }

  /* ───────── Рисование ───────── */

  const puff = (g, img, x, y, w, h, a) => {
    if (a <= 0.003) return;
    g.globalAlpha = a;
    g.drawImage(img, x - w / 2, y - h / 2, w, h);
    g.globalAlpha = 1;
  };

  function seal(g, M, t, p) {
    // сургучная печать на шнурке
    const u = Math.max(0, t - 2.13),
      y = u ? 900 * u * u : 0;
    if (y > 560) return;
    const [x0, y0] = spot(M, 0, L1 + 2, LZ + 5),
      k = spot(M, 0, L1 + 5, 46),
      a = p.sway + u * 1.4,
      L = 192,
      x = x0 - Math.sin(a) * L + 40 * u,
      yy = y0 + Math.cos(a) * L + y,
      cx = x + Math.sin(a) * 50,
      cy = yy - Math.cos(a) * 50;
    const cord = (w, q) => {
      g.strokeStyle = q;
      g.lineWidth = w;
      g.beginPath();
      if (!u) {
        g.moveTo(k[0], k[1]);
        g.quadraticCurveTo((k[0] + x0) / 2, (k[1] + y0) / 2 - 7, x0, y0);
        g.lineTo(cx, cy);
      } else {
        g.moveTo(cx - 30 + 40 * Math.sin(t * 9), cy - 120);
        g.quadraticCurveTo(cx + 34, cy - 70, cx, cy);
      }
      g.stroke();
    };
    g.lineCap = 'round';
    cord(6.4, 'rgba(24,8,2,.5)');
    cord(4.4, gold(0.5));
    cord(1.5, gold(0.86));
    puff(g, kit.shade, x + 12, yy + 17, 176, 176, 0.62);
    g.save();
    g.translate(x, yy);
    g.rotate(a * 1.12);
    g.drawImage(kit.seal, -62, -62, 124, 124);
    g.restore();
    const s = sweep(x, yy);
    if (s > 0.05) {
      g.save();
      g.beginPath();
      g.arc(x, yy, 54, 0, TAU);
      g.clip();
      puff(g, kit.core, x - 16, yy - 20, 120, 120, 0.34 * s);
      g.restore();
    }
  }

  function shadow(g, t, p) {
    const k = 1 - soft(span(t, 3.05, 3.4));
    puff(g, kit.shade, CX + 18, 742, 800, 250, 0.8 * k);
    puff(g, kit.shade, CX + 28, 786, 560, 110, 0.75 * k * (1 - 0.012 * p.lift));
  }

  // Звёздочки там, где лампа попадает на золото
  function glints(g, p, t) {
    const out = 1 - span(t, POP, POP + 0.1);
    if (out <= 0) return;
    [
      [p.lid, -LX, L1, LZ, 92],
      [p.lid, LX, L1, LZ, 118],
      [p.lid, LX, L1, -LZ, 84],
      [p.box, BX, 0, BZ, 76],
      [p.lid, -LX, L0, LZ, 66],
      [p.bow, -196, 74, 44, t < 1.94 ? 120 : 0],
      [p.bow, 176, 96, 40, t < 1.86 ? 104 : 0],
    ].forEach(([M, x, y, z, s], i) => {
      const q = spot(M, x, y, z),
        k = clamp((sweep(q[0], q[1]) - 0.3) / 0.6);
      if (k > 0 && s) {
        g.save();
        g.translate(q[0], q[1]);
        g.rotate(0.2 * i + 0.5 * t);
        g.globalAlpha = 0.85 * k;
        g.drawImage(kit.glint, -s * k, -s * k, 2 * s * k, 2 * s * k);
        g.restore();
      }
    });
  }

  // Снег, который осыпается с крышки от каждого толчка
  function powder(g, t) {
    [
      [KICK1, 13, 31],
      [KICK2, 22, 57],
      [POP, 30, 83],
    ].forEach(([t0, n, seed]) => {
      const u = t - t0 - 0.02;
      if (u <= 0 || u > 0.95) return;
      const r = rng(seed);
      for (let i = 0; i < n; i++) {
        const k = r(),
          side = i % 3,
          w = u - r() * 0.1,
          up = (r() - 0.5) * 34,
          x0 = side ? mix(800, 1170, k) : mix(1360, 1500, k),
          y0 = side ? mix(316, 260, k) : mix(330, 290, k),
          vx = (r() - 0.5) * 170,
          vy = -90 - r() * 190,
          s = 5 + r() * 8,
          a = 1 - u / (0.5 + 0.45 * r());
        if (a > 0 && w > 0) puff(g, kit.cold, x0 + vx * w, y0 + up + vy * w + 560 * w * w, s * 2, s * 2, a * 0.85);
      }
    });
  }

  const keep = (x, edge) => (x < edge + 230 ? edge + 230 * Math.exp((x - edge - 230) / 230) : x); // мягкая граница: к титру ничего не подлетает
  const clean = (t, x, y) => mix(1, soft(clamp((Math.hypot((x - 1152) / 236, (y - 432) / 262) - 0.98) / 0.3)), span(t, 3.5, 3.8)); // после раскрытия середина принадлежит фотографии
  const part = (t, x, y, r) => {
    const k = soft(span(t, 3.1, 3.76)),
      dx = (x - 1152) / 236,
      dy = (y - 432) / 262,
      d = Math.hypot(dx, dy) || 0.01,
      m = mix(d, Math.sqrt(d * d + r * r), k) / d;
    return [1152 + 236 * dx * m, 432 + 262 * dy * m];
  };
  function burst(g, t, front) {
    kit.burst.forEach(q => {
      const u = t - POP - q.born;
      if (u <= 0 || u > q.life || (q.front && u > 0.16 ? 1 : 0) !== front) return;
      const e = (1 - Math.exp(-q.k * u)) / q.k,
        fade = Math.min(1, u * 12) * (1 - Math.pow(u / q.life, q.kind === 'twig' ? 8 : 3));
      let [x, y] = part(t, q.x + q.vx * e, q.y + (q.vy - q.vt) * e + q.vt * u, q.kind === 'twig' ? 1.52 : q.kind === 'star' ? 1.3 : 1.15);
      if (y > 1010) return;
      if (q.kind === 'twig') {
        x = keep(x, 786);
        const s = q.s * mix(0.55, 1.12, clamp(u / 0.7)),
          a = fade * clean(t, x, y);
        if (a < 0.01) return;
        g.save();
        g.globalAlpha = a;
        g.translate(x, y);
        g.rotate(q.a0 + q.spin * e * 1.6);
        g.scale(s, s * q.flip);
        g.drawImage(kit.twigs[q.img], -165, -112);
        g.restore();
      } else if (q.kind === 'star') {
        x = keep(x + 20 * Math.sin(2.3 * u + q.phase), 700);
        const s = q.s * mix(0.6, 1.15, clamp(u / 0.6)),
          a = fade * clean(t, x, y),
          f = Math.cos(q.phase + q.flipRate * u);
        if (a < 0.01) return;
        g.save();
        g.globalAlpha = a;
        g.translate(x, y);
        g.rotate(q.a0 + q.spin * e);
        g.scale(s * (Math.abs(f) < 0.12 ? 0.12 : f), s);
        g.drawImage(kit.stars[q.img], -64, -64);
        if (Math.abs(f) > 0.93) {
          g.globalAlpha = a * (Math.abs(f) - 0.93) * 9;
          g.drawImage(kit.glint, -90, -90, 180, 180);
        }
        g.restore();
      } else {
        x = keep(x + 9 * Math.sin(3 * u + q.phase), 676);
        const tw = Math.pow(Math.abs(Math.sin(q.phase + q.rate * u)), 3),
          a = fade * clean(t, x, y),
          s = q.s * (3.2 + 1.6 * tw);
        puff(g, q.cold ? kit.cold : kit.warm, x, y, s * 2, s * 2, a * (0.42 + 0.58 * tw));
        if (tw > 0.6 && q.s > 2.4) puff(g, kit.glint, x, y, q.s * 15 * tw, q.s * 15 * tw, a * (tw - 0.6) * 2);
      }
    });
  }

  function scene(g, t) {
    lamps(t);
    const p = pose(t),
      body = [],
      top = [],
      loose = [];
    shadow(g, t, p);
    if (t < 3.7) bands(t, p, body, top, loose);
    if (t < POP) {
      const R = wall(g, p.box, 'right', 0, 0),
        F = wall(g, p.box, 'front', 0, 0);
      sheen(g, R, 0.07);
      sheen(g, F, 0.1);
      [
        [F[3], F[2]],
        [F[2], R[2]],
        [F[0], F[3]],
        [F[1], F[2]],
        [R[1], R[2]],
      ].forEach(e => edge(g, e, 3.2));
      weave(g, body);
      const under = (deep, rgb, stops, force) =>
        [
          [-BX, BZ, BX, BZ],
          [BX, BZ, BX, -BZ],
        ].forEach(([x0, z0, x1, z1]) => {
          // полоса на стенках под самой крышкой: тень или свет изнутри
          const h = L0 + p.lift,
            a = spot(p.box, x0, h, z0),
            b = spot(p.box, x1, h, z1),
            c = spot(p.box, x1, h - deep, z1),
            d = spot(p.box, x0, h - deep, z0),
            ux = b[0] - a[0],
            uy = b[1] - a[1],
            l = Math.hypot(ux, uy),
            k = ((d[0] - a[0]) * -uy + (d[1] - a[1]) * ux) / l,
            m = g.createLinearGradient(a[0], a[1], a[0] - (uy / l) * k, a[1] + (ux / l) * k);
          stops.forEach(([o, q]) => m.addColorStop(o, 'rgba(' + rgb + ',' + (q * force).toFixed(3) + ')'));
          trace(g, [a, b, c, d]);
          g.fillStyle = m;
          g.fill();
        });
      under(
        78,
        '0,10,7',
        [
          [0, 0.78],
          [0.35, 0.36],
          [1, 0],
        ],
        1,
      );
      if (p.leak > 0.01)
        under(
          130,
          '255,200,104',
          [
            [0, 1],
            [0.1, 0.66],
            [0.4, 0.22],
            [1, 0],
          ],
          p.leak,
        );
      lid(g, p.lid, 0);
      weave(g, top);
      const c = spot(p.lid, 0, L1, 20),
        left = 1 - soft(span(t, 1.9, 2.3));
      puff(g, kit.shade, c[0] + 10, c[1] + 6, 520, 128, 0.7 * left);
      tails(loose, p.lid, t, p);
      bow(loose, p.bow, t, p);
      weave(g, loose, true);
      seal(g, p.lid, t, p);
      glints(g, p, t);
      powder(g, t);
      return;
    }
    // Раскрылась
    const u = t - OPEN,
      petal = (d, to, damp, freq) => to * DEG * settle(u - d, damp, freq),
      gone = p.sink > 1150;
    if (!gone) {
      wall(g, p.box, 'back', petal(0.08, 74, 5, 9) || 1e-4, p.glow);
      wall(g, p.box, 'left', petal(0.05, 19, 5.6, 12) || 1e-4, p.glow);
    }
    if (p.glow > 0.01) {
      // золотой свет изнутри
      const o = spot(p.box, 0, mix(BY - 26, 236, soft(span(t, OPEN, OPEN + 0.34))), 0),
        y = Math.min(o[1], 470),
        a = p.glow,
        grow = 0.7 + 0.3 * soft(span(t, POP, POP + 0.22));
      g.save();
      kit.rays.forEach((img, i) => {
        g.save();
        g.translate(CX, y);
        g.rotate((i ? -1 : 1) * (0.05 * Math.sin(t * 2.2 + i) + 0.03));
        g.scale(4 * grow, 4 * grow);
        g.globalAlpha = a * (i ? 0.62 : 0.8) * (0.9 + 0.1 * Math.sin(t * 17 + i * 2));
        g.drawImage(img, -150, -206);
        g.restore();
      });
      puff(g, kit.core, CX, y - 10, 760, 470 * grow, a * 0.86);
      puff(g, kit.core, CX, y - 24, 470, 250, a * 0.8 * (1 - span(t, 3, 3.5)));
      g.restore();
    }
    burst(g, t, 0);
    if (!gone) {
      wall(g, p.box, 'right', petal(0.03, 25, 5.4, 11) || 1e-4, p.glow);
      wall(g, p.box, 'front', petal(0, 92, 5, 8.4) || 1e-4, p.glow);
    }
    if (loose.length || t < 3.6) {
      tails(loose, p.box, t, p);
      bow(loose, chainOf(p.box, move(0, L1, 0), rotY(-YAW * 0.74)), t, p);
      weave(g, loose, true);
    }
    const hit = t - POP;
    if (hit < 0.62) {
      const o = spot(p.box, 0, BY, 0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * TAU + 0.2,
          e = 1 - Math.exp(-5.5 * hit),
          s = 70 + 190 * e + 26 * (i % 3);
        puff(
          g,
          kit.puff,
          CX + Math.cos(a) * (250 + 150 * e),
          Math.min(o[1], 420) + Math.sin(a) * (66 + 66 * e) - 30 * e,
          s,
          s * 0.72,
          0.8 * Math.pow(1 - hit / 0.62, 1.6),
        );
      }
    }
    if (t < 3.6) lid(g, p.lid, clamp(p.glow * 1.1));
    powder(g, t);
    burst(g, t, 1);
    glints(g, p, t);
  }

  function draw(seconds) {
    const g = ctx;
    let t = +seconds;
    if (!g) return;
    if (!(t > 0)) t = 0;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    if (t < END) {
      g.beginPath();
      g.rect(LEFT, 0, W - LEFT, H);
      g.clip();
      scene(g, t);
    }
    g.restore();
  }
  const wipe = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.restore();
  };
  function mount(canvas) {
    destroy();
    ctx = canvas.getContext('2d');
    kit = forge();
    wipe();
  }
  function destroy() {
    if (ctx) wipe();
    ctx = kit = null;
  }

  window.ZParcel = { mount, draw, destroy };
})();

/*
 * ZGuard — «Музей забытого контейнера»: накладка на фотографию, 22 с, холст 1600×900, фон прозрачный.
 *
 *   window.ZGuard = { mount(canvas), draw(seconds), destroy() }
 *
 * Кадр зависит только от seconds: перемотка, пауза и повтор дают один и тот же рисунок.
 * Физика (инерция полёта, крен, шапка, помпон, кисть) просчитана один раз в mount и читается как запись.
 * Своих часов, обработчиков и сети нет; кроме холста создаются только внутренние кэши.
 * Не рисуется ничего левее 786 px и в правом верхнем углу (от 1500 px, до 100 px по высоте).
 */
(function () {
  'use strict';

  const W = 1600,
    H = 900,
    PI = Math.PI,
    TAU = PI * 2,
    DEG = PI / 180;
  const LEFT = 786,
    R = 74,
    LAST = 22.4,
    RATE = 60; // R — радиус корпуса в своих единицах
  const CASE = [904, 103, 1396, 540],
    TRAY = [1150, 402];

  /* ───────── Счёт ───────── */

  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, k) => a + (b - a) * k;
  const span = (t, a, b) => clamp((t - a) / (b - a));
  const soft = k => k * k * (3 - 2 * k);
  const bell = (x, s) => Math.exp((-x * x) / (s * s));
  const gate = (v, a, b, e) => clamp((v - a) / e + 0.5) * clamp((b - v) / e + 0.5);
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
  const unit = (x, y, z) => {
    const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  };
  const rgb = (a, b, k) => 'rgb(' + a.map((v, i) => Math.round(mix(v, b[i], k))).join() + ')';
  const settle = (u, damp, freq) => (u > 0 ? 1 - Math.exp(-damp * u) * (Math.cos(freq * u) + (damp / freq) * Math.sin(freq * u)) : 0);

  /* ───────── Роль: позы по времени ─────────
   * [«время значение, …», резвость пружины, упругость (меньше — больше проскок), сглаживание броска] */

  const ROLE = {
    x: [
      '0 1820, 1.1 1168, 2.3 1196, 4.35 1424, 4.82 1318, 8.1 1150, 8.45 988, 9.3 1004, 10.15 1010, 11.02 1002, 11.24 1020, 12.05 1080, 12.5 1151',
      '0 4.8, 11 8, 11.9 5',
      0.62,
      '0 5.4, 11 14, 11.9 6',
    ],
    y: [
      '0 1060, 1.1 650, 1.9 600, 2.3 690, 4.5 238, 5.6 232, 8.1 164, 8.6 224, 9.3 244, 10.15 226, 11.02 200, 11.24 306, 11.56 222, 12.05 540, 12.5 690, 14 694, 17.4 744, 17.66 628, 17.84 676, 18.6 688',
      '0 5, 11 9, 11.9 5.4, 17.3 15, 18.6 6',
      0.6,
      '0 5.4, 11 18, 11.9 6, 17.3 24, 18.6 6',
    ],
    s: [
      '0 2.3, 1.1 1.72, 2.3 1.5, 4.5 1.06, 8.1 1, 12.05 1.16, 12.5 1.36, 14 1.24, 17.4 1.14, 17.66 1.38, 18.6 1.28',
      '0 5, 17.3 13, 18.6 6',
      0.68,
      '0 5.4, 17.3 20, 18.6 6',
    ],
    yaw: [
      '0 -1, 1.9 -.2, 2.35 0, 2.6 .24, 3.05 -.24, 3.45 0, 4.4 .55, 5.2 -.78, 7.32 -.4, 8.02 -.8, 8.3 .1, 8.75 .82, 10.12 .42, 10.78 .8, 11.02 .12, 12.05 0, 12.72 -.3, 12.98 .3, 13.24 -.24, 13.48 0, 14.1 -.34, 14.35 .34, 14.6 -.3, 14.85 .3, 15.1 -.26, 15.35 .26, 15.75 0, 16.74 .36, 17.36 0, 20.7 -.12, 21.15 .1, 21.55 0',
      10,
      0.62,
      13,
    ],
    pitch: [
      '0 0, 1.1 -.12, 2.3 -.04, 4.4 -.2, 5.2 .36, 7.32 .14, 8.02 .36, 9.3 .46, 10.12 .12, 10.78 .4, 11.02 -.2, 12.05 -.08, 12.3 -.46, 12.66 -.02, 14 -.12, 15.75 0, 16.28 .2, 16.74 -.08, 17.4 .24, 17.66 -.24, 17.86 .02, 18.55 0, 20.8 -.03',
      11,
      0.58,
      14,
    ],
    roll: ['0 0, 2.6 .2, 3.05 -.2, 3.45 0, 7.32 .1, 8.02 0, 10.12 -.13, 10.78 0, 16.74 .08, 17.36 0, 18.2 -.05, 18.95 .06, 19.4 0', 9, 0.5],
    beat: ['0 4.4, 2.3 3, 4.4 4.4, 5.6 2.7, 8.1 4, 8.8 2.6, 11.03 0, 11.42 8.5, 12 4.6, 12.7 3, 15.7 2.4, 17.4 1.1, 17.66 5.5, 17.9 1.15', 20, 0.9],
    amp: ['0 .52, 2.3 .42, 5.6 .34, 8.1 .5, 8.8 .32, 11.03 .06, 11.42 .72, 12 .46, 12.7 .36, 17.4 .14, 17.66 .6, 17.9 .1', 18, 0.9],
    lift: ['0 .2, 5.6 .16, 11.03 .98, 11.42 .3, 12 .2, 14 .26, 17.4 -.42, 17.66 .52, 18.05 .16', 14, 0.5],
    fan: ['0 .95, 11.03 1.12, 12 .95, 17.4 .55, 17.66 1.18, 18.1 1.04', 14, 0.5],
    lidU: [
      '0 .1, 2.3 .02, 3.5 .18, 5.9 .4, 7.32 .5, 8.02 .34, 9.3 .44, 10.12 .36, 10.78 .4, 11.02 -.1, 12.05 .02, 12.7 .28, 13.48 .42, 14 .36, 15.75 .3, 16.28 .02, 16.74 .47, 17.4 .3, 17.66 .32, 19.62 .4, 20.7 .34',
      24,
      0.6,
    ],
    lidL: ['0 0, 5.9 .2, 7.32 .3, 8.02 .18, 10.12 .22, 11.02 0, 12.7 .14, 13.48 .26, 16.28 0, 16.74 .3, 17.4 .18, 19.62 .28, 20.7 .2', 24, 0.6],
    slant: ['0 0, 5.9 .1, 7.32 .02, 11.02 -.1, 12.7 .16, 13.48 .3, 16.28 -.04, 16.74 .32, 17.66 .36, 20.7 .32', 20, 0.6],
    browY: [
      '0 0, 2.3 7, 3.5 1, 5.9 -4, 7.32 -1, 8.02 -4, 10.12 0, 10.78 -4, 11.02 18, 12.05 9, 12.7 -4, 13.48 -8, 14 -6, 16.28 11, 16.74 -7, 17.4 -3, 17.66 -9, 20.7 -8',
      22,
      0.45,
    ],
    browA: [
      '0 .06, 2.3 -.08, 3.5 .12, 5.9 .22, 7.32 .1, 8.02 .24, 10.12 .1, 11.02 -.36, 12.05 -.32, 12.7 .3, 13.48 .48, 14 .42, 16.28 -.2, 16.74 .5, 17.66 .58, 20.7 .52',
      22,
      0.45,
    ],
    asym: ['0 0, 2.6 9, 3.05 -9, 3.45 0, 7.32 13, 8.02 0, 10.12 -13, 10.78 0, 16.74 8, 17.36 0, 18.25 11, 18.9 0, 19.62 6, 20.7 0', 18, 0.5],
    pupil: ['0 1, 2.3 1.18, 5.9 .85, 8.8 1.2, 11.02 .42, 12.05 .62, 12.7 .86, 16.28 .5, 16.74 .8', 22, 0.7],
    tele: ['0 0, 8.8 .2, 11.02 1, 11.9 .3, 12.7 0, 16.28 .35, 16.74 0', 26, 0.4],
    mouth: ['0 0, 2.3 .14, 3.45 0, 11.02 1, 11.7 .55, 12.6 .04, 16.28 .4, 16.74 0', 22, 0.6],
    must: [
      '0 0, 2.3 .2, 3.45 0, 6.3 .24, 6.6 -.05, 6.9 .24, 7.3 -.1, 9.4 .1, 11.02 .8, 12.05 .3, 12.7 -.12, 13.48 -.3, 16.28 .5, 16.74 -.2, 17.66 -.32, 18.6 .1, 18.8 -.3',
      18,
      0.4,
    ],
    mono: ['0 0, 8.8 1, 11 0', 15, 0.5],
    cross: ['0 0, 16.28 1, 16.72 0', 16, 0.8],
    cap: ['0 0, 11.04 24, 11.3 0, 17.88 -5, 18.2 0', 24, 0.38],
    // руки: левая и правая на экране — место, поворот кисти
    lx: [
      '0 -84, 3.5 -86, 4.2 -84, 6.2 -58, 7.3 -84, 11.03 -106, 12.05 -84, 12.64 -96, 13.5 -84, 13.82 -25, 14.06 -104, 14.5 -84, 14.6 -100, 15 -84, 15.1 -100, 15.6 -53, 17.4 -56, 17.66 -53',
      15,
      0.6,
    ],
    ly: [
      '0 -44, 3.5 14, 4.2 -44, 6.2 -48, 7.3 -44, 11.03 54, 11.75 24, 12.05 -44, 12.64 6, 13.5 -44, 13.82 -11, 14.06 34, 14.5 -42, 14.6 -6, 15 -42, 15.1 -42, 15.6 -67, 17.4 -44, 17.66 -67',
      15,
      0.6,
    ],
    lr: [
      '0 -2.75, 3.5 .98, 4.2 -2.75, 6.2 .75, 7.3 -2.75, 11.03 -.3, 12.05 -2.75, 12.64 -.05, 13.5 -2.75, 13.82 -4.33, 14.06 -.7, 14.5 -2.7, 14.6 -1.5, 15 -2.7, 15.1 -2.2, 15.6 -3.95, 17.4 -3.1, 17.66 -3.95',
      15,
      0.7,
    ],
    rx: [
      '0 84, 9.4 104, 10.12 84, 11.03 106, 12.05 84, 12.3 70, 12.64 84, 14.33 104, 14.75 84, 14.85 100, 15.2 84, 15.35 100, 15.8 53, 16.98 104, 17.38 56, 17.66 53, 19.66 66, 20.06 82, 20.72 53',
      15,
      0.6,
    ],
    ry: [
      '0 -44, 9.4 -26, 10.12 -44, 11.03 54, 11.75 24, 12.05 -44, 12.3 60, 12.64 -44, 14.33 34, 14.75 -42, 14.85 6, 15.2 -42, 15.35 -42, 15.8 -67, 16.98 2, 17.38 -44, 17.66 -67, 19.66 -16, 20.06 -22, 20.72 -67',
      15,
      0.6,
    ],
    rr: [
      '0 2.75, 9.4 1.25, 10.12 2.75, 11.03 .3, 12.05 2.75, 12.3 .1, 12.64 2.75, 14.33 .7, 14.75 2.7, 14.85 1.4, 15.2 2.7, 15.35 2.2, 15.8 3.95, 16.98 1.2, 17.38 3.1, 17.66 3.95, 19.66 -.66, 20.06 0, 20.72 3.95',
      15,
      0.7,
    ],
    // помпон: угол вокруг головы, высота, отрыв
    pth: ['0 1.12, 17.76 .36, 18.46 .04, 18.8 -.4, 19.12 -1.2', '0 8.5, 17.74 21, 18.44 8, 19.1 7', '0 .24, 17.7 .7, 19.1 .22'],
    pph: ['0 .4, 11.04 1.3, 11.3 .4, 17.7 1.3, 17.84 .15, 18.46 .1, 18.8 .02, 19.12 -.25, 19.5 .34', '0 8.5, 17.7 25, 18.44 8, 19.1 7', '0 .26, 17.7 .66, 19.1 .24'],
    prr: ['0 0, 11.04 12, 11.3 0, 17.74 20, 17.88 -3, 18.1 0', 22, 0.4],
    // луч фонарика: куда и какой ширины
    cx: ['0 1060, 6.35 1236, 7 1096, 7.4 1150, 8.2 1236, 8.8 1130, 9.35 1072', 4.6, 0.9],
    cy: ['0 408, 6.35 420, 7 384, 8.2 420, 8.8 372, 9.35 366', 4.6, 0.9],
    cw: ['0 122, 6.4 104, 7.4 84, 8.2 66, 8.8 40, 9.35 24', 5, 0.9],
    lamp: ['0 0, 5.75 1, 10.98 0', 16, 0.9],
  };
  const LOOK = [
    [0, 'left'],
    [1.5, 'view'],
    [4.35, 'tray'],
    [7.3, 'view'],
    [8, 'tray'],
    [10.1, 'view'],
    [10.76, 'tray'],
    [11.02, 'view'],
    [12.25, 'tray'],
    [12.62, 'host'],
    [13.5, 'view'],
    [14.06, 0],
    [14.31, 1],
    [14.56, 2],
    [14.81, 3],
    [15.06, 4],
    [15.31, 5],
    [15.72, 'view'],
    [16.26, 'nose'],
    [16.72, 5],
    [17.34, 'view'],
    [18.5, 'pom'],
    [18.92, 'view'],
    [20.7, 'left'],
    [21.1, 'right'],
    [21.5, 'view'],
  ];
  const GLOVE_L = [
    [0, 'fist'],
    [3.44, 'flat'],
    [4.24, 'fist'],
    [11.03, 'open'],
    [12.05, 'fist'],
    [12.6, 'point'],
    [13.5, 'fist'],
    [13.8, 'point'],
    [14.5, 'fist'],
    [14.6, 'point'],
    [15, 'fist'],
    [15.1, 'point'],
    [15.6, 'fist'],
  ];
  const GLOVE_R = [
    [0, 'fist'],
    [9.36, 'cloth'],
    [10.14, 'fist'],
    [11.03, 'open'],
    [12.05, 'fist'],
    [12.25, 'point'],
    [12.62, 'fist'],
    [14.33, 'point'],
    [14.75, 'fist'],
    [14.85, 'point'],
    [15.2, 'fist'],
    [15.35, 'point'],
    [15.8, 'fist'],
    [16.94, 'open'],
    [17.38, 'fist'],
    [19.62, 'two'],
    [20.04, 'at'],
    [20.74, 'fist'],
  ];
  const BLINKS = [
    [1.9, 0.16],
    [2.82, 0.15],
    [4.1, 0.16],
    [5.4, 0.16],
    [7.24, 0.15],
    [7.96, 0.15],
    [9.15, 0.15],
    [10.5, 0.34],
    [12.2, 0.14],
    [13.5, 0.16],
    [15.85, 0.15],
    [17.86, 0.3],
    [18.9, 0.15],
    [19.42, 0.13],
    [19.58, 0.13],
    [21.42, 0.15],
  ];
  const pick = (list, t) => {
    let v = list[0][1];
    for (const e of list) if (e[0] <= t) v = e[1];
    return v;
  };

  // Турели: где стоит, куда светит (точка на стекле), когда выходит и когда зажигается
  const TURRETS = [
    { x: 913, y: 127, hx: 1389, hy: 290, open: 14.14, on: 15.62 },
    { x: 1387, y: 127, hx: 911, hy: 290, open: 14.39, on: 15.74 },
    { x: 912, y: 487, hx: 1389, hy: 508, open: 14.64, on: 15.86 },
    { x: 1388, y: 304, hx: 911, hy: 308, open: 14.89, on: 15.98 },
    { x: 1000, y: 107, hx: 964, hy: 533, open: 15.14, on: 16.1 },
    { x: 1302, y: 107, hx: 1338, hy: 533, open: 15.39, on: 16.2, shy: 1 },
  ];

  function rehearse() {
    // один прогон физики: дальше любой момент читается из записи
    const n = Math.round(LAST * RATE) + 2,
      sub = 3,
      dt = 1 / (RATE * sub),
      rec = {},
      now = {},
      reader = s => {
        const l = typeof s === 'number' ? [[0, s]] : s.split(',').map(p => p.trim().split(' ').map(Number));
        let i = 0;
        return t => {
          while (i + 1 < l.length && l[i + 1][0] <= t) i++;
          return l[i][1];
        };
      };
    const parts = Object.keys(ROLE).map(name => {
      const [k, w, z, lag] = ROLE[name],
        goal = reader(k),
        p = goal(0),
        c = { goal, w: reader(w), z: reader(z), lag: lag ? reader(lag) : null, p, v: 0, m: p, mv: 0, a: 0, push: 0, force: 0 };
      now[name] = c;
      rec[name] = new Float32Array(n);
      return [name, c];
    });
    ['gx', 'gy', 'gz', 'tas', 'phase'].forEach(k => {
      rec[k] = new Float32Array(n);
    });
    let g = [-0.6, 0, 0.8],
      phase = 0,
      tas = 0,
      tv = 0;
    for (let f = 0; f < n; f++) {
      parts.forEach(([name, c]) => {
        rec[name][f] = c.p;
      });
      rec.gx[f] = g[0];
      rec.gy[f] = g[1];
      rec.gz[f] = g[2];
      rec.tas[f] = tas;
      rec.phase[f] = phase;
      for (let j = 0; j < sub; j++) {
        const t = f / RATE + j * dt;
        for (const [, c] of parts) {
          let q = c.goal(t) + c.push;
          if (!c.lag && !c.force && Math.abs(q - c.p) < 2e-4 && Math.abs(c.v) < 2e-3) {
            c.p = q;
            c.v = c.a = 0;
            continue;
          }
          if (c.lag) {
            const l = c.lag(t);
            c.mv += (l * l * (q - c.m) - 2 * l * c.mv) * dt;
            c.m += c.mv * dt;
            q = c.m;
          }
          const w = c.w(t);
          c.a = w * w * (q - c.p) - 2 * c.z(t) * w * c.v + c.force;
          c.v += c.a * dt;
          c.p += c.v * dt;
        }
        const ax = clamp(now.x.a, -5200, 5200),
          ay = clamp(now.y.a, -5200, 5200);
        now.roll.push = clamp(ax * 1.35e-4, -0.44, 0.44); // наклон в сторону разгона
        now.pth.push = now.yaw.p;
        now.pth.force = -0.018 * ax * (t < 17.7 || t > 19.3 ? 1 : 0);
        now.pph.force = 0.012 * ay * (t < 17.7 || t > 19.3 ? 1 : 0);
        tv += (-52 * tas - 1.7 * tv - 0.02 * ax) * dt;
        tas = clamp(tas + tv * dt, -1.2, 1.2);
        phase += TAU * Math.max(0, now.beat.p) * dt;
        const k = pick(LOOK, t),
          x = now.x.p,
          y = now.y.p,
          to =
            k === 'tray'
              ? unit(TRAY[0] - x, y - TRAY[1], -170)
              : k === 'left'
                ? [-0.6, -0.06, 0.8]
                : k === 'right'
                  ? [0.6, -0.06, 0.8]
                  : k === 'host'
                    ? [-0.36, -0.02, 0.93]
                    : k === 'nose'
                      ? [0, -0.5, 0.86]
                      : k === 'pom'
                        ? [-0.5, 0.16, 0.84]
                        : k === 'view'
                          ? [0, 0, 1]
                          : unit(TURRETS[k].x - x, y - TURRETS[k].y, 90),
          e = 1 - Math.exp(-dt * 26);
        g = [mix(g[0], to[0], e), mix(g[1], to[1], e), mix(g[2], to[2], e)];
      }
    }
    return rec;
  }

  /* ───────── Мастерская ───────── */

  const LIGHT = unit(-0.34, 0.76, 0.56);
  const halo = (r, stops) => {
    const c = sheet(r * 2, r * 2),
      g = c.getContext('2d'),
      p = g.createRadialGradient(r, r, 0, r, r, r);
    stops.forEach(([k, q]) => p.addColorStop(k, q));
    g.fillStyle = p;
    g.fillRect(0, 0, r * 2, r * 2);
    return c;
  };
  const plate = (w, h, q, ox, oy, paint) => {
    const c = sheet(w * q, h * q),
      g = c.getContext('2d');
    g.scale(q, q);
    g.translate(ox, oy);
    paint(g);
    return { c, x: -ox, y: -oy, w, h };
  };
  const show = (g, s, k = 1) => g.drawImage(s.c, s.x * k, s.y * k, s.w * k, s.h * k);
  // Точёная латунь: блики по кругу
  const lathe = (g, dim = 1, turn = 0) => {
    const tone = a => {
      const v = 0.34 + 0.5 * Math.pow(0.5 + 0.5 * Math.cos(a + 2.2), 5) + 0.34 * Math.pow(0.5 + 0.5 * Math.cos(a - 0.75), 7) + 0.1 * Math.cos(2 * a);
      return rgb([60, 30, 8], [255, 226, 146], clamp(v * dim));
    };
    if (!g.createConicGradient) {
      const l = g.createLinearGradient(-26, -26, 26, 26);
      [
        [0, 0.95],
        [0.35, 0.5],
        [0.6, 0.3],
        [1, 0.75],
      ].forEach(([k, v]) => l.addColorStop(k, rgb([60, 30, 8], [255, 226, 146], v * dim)));
      return l;
    }
    const p = g.createConicGradient(turn, 0, 0);
    for (let i = 0; i <= 40; i++) p.addColorStop(i / 40, tone((i / 40) * TAU + turn));
    return p;
  };
  const disc = (g, x, y, r) => {
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
  };

  function forgeSpheres() {
    // корпус: слоновая кость и изумрудная эмаль под одним светом
    const n = 304,
      r = 2 * R,
      m = n / 2,
      out = [sheet(n, n), sheet(n, n)],
      ctxs = out.map(c => c.getContext('2d')),
      img = ctxs.map(g => g.createImageData(n, n)),
      A = img[0].data,
      B = img[1].data;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5 - m) / r,
          y = (m - j - 0.5) / r,
          q = x * x + y * y,
          edge = clamp((1 - Math.sqrt(q)) * r + 0.5);
        if (edge <= 0) continue;
        const z = Math.sqrt(Math.max(0, 1 - q)),
          d = clamp((x * LIGHT[0] + y * LIGHT[1] + z * LIGHT[2]) * 0.6 + 0.4),
          k = d * d * (3 - 2 * d),
          f = 1 - z,
          f2 = f * f;
        const rx = 2 * z * x,
          ry = 2 * z * y,
          win = gate(rx, -0.62, -0.12, 0.06) * gate(ry, 0.42, 0.86, 0.06) * (1 - 0.8 * gate(rx, -0.4, -0.345, 0.025)) * (z > 0.4 ? 1 : 0),
          sky = Math.pow(clamp(y * 0.8 + 0.2), 3) * 0.16,
          rim = f2 * (0.3 + 1.1 * clamp(x * 0.8 - y * 0.5)),
          cool = f2 * clamp(-x * 0.9 + 0.1) * 0.5,
          o = (j * n + i) * 4,
          dark = 1 - 0.55 * f2 * f;
        A[o] = clamp((mix(128, 253, k) * dark + win * 30 + sky * 60 + rim * 130 + cool * 60) / 255) * 255;
        A[o + 1] = clamp((mix(84, 239, k) * dark + win * 34 + sky * 58 + rim * 70 + cool * 74) / 255) * 252;
        A[o + 2] = clamp((mix(58, 210, k) * dark + win * 52 + sky * 50 + rim * 22 + cool * 96) / 255) * 246;
        A[o + 3] = edge * 255;
        const depth = 0.5 + 0.5 * z;
        B[o] = clamp((mix(2, 26, k) * depth + win * 150 + sky * 130 + rim * 170 + cool * 50) / 255) * 255;
        B[o + 1] = clamp((mix(28, 138, k) * depth + win * 160 + sky * 150 + rim * 116 + cool * 92) / 255) * 255;
        B[o + 2] = clamp((mix(22, 100, k) * depth + win * 142 + sky * 130 + rim * 44 + cool * 104) / 255) * 255;
        B[o + 3] = edge * 255;
      }
    ctxs.forEach((g, i) => g.putImageData(img[i], 0, 0));
    return out;
  }

  const forgeFeather = () =>
    plate(124, 44, 2, 5, 23, g => {
      // перо: прозрачная эмаль в золотых перегородках
      const blade = () => {
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(18, -13, 74, -22, 114, -5);
        g.bezierCurveTo(98, 11, 36, 16, 0, 0);
        g.closePath();
      };
      let p = g.createLinearGradient(0, 0, 114, 0);
      [
        [0, 'rgba(3,62,48,.98)'],
        [0.3, 'rgba(8,126,96,.95)'],
        [0.6, 'rgba(30,172,130,.9)'],
        [0.8, 'rgba(206,186,92,.92)'],
        [1, 'rgba(255,216,126,.97)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      blade();
      g.fillStyle = p;
      g.fill();
      p = g.createLinearGradient(0, -18, 0, 12);
      p.addColorStop(0, 'rgba(255,250,220,.5)');
      p.addColorStop(0.42, 'rgba(255,240,200,.06)');
      p.addColorStop(1, 'rgba(0,26,20,.5)');
      g.fillStyle = p;
      g.fill();
      g.save();
      blade();
      g.clip();
      const veins = () => {
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(54, -7, 112, -5);
        for (let i = 0; i < 9; i++) {
          const x = 14 + i * 11,
            y = -1.2 - 4.6 * Math.sin((x / 112) * 1.9);
          g.moveTo(x, y);
          g.quadraticCurveTo(x + 9, y - 8, x + 19, y - 15);
          g.moveTo(x + 3, y);
          g.quadraticCurveTo(x + 11, y + 6, x + 21, y + 13);
        }
      };
      g.translate(0.5, 0.8);
      veins();
      g.strokeStyle = 'rgba(40,18,4,.6)';
      g.lineWidth = 1.7;
      g.stroke();
      g.translate(-0.5, -0.8);
      veins();
      g.strokeStyle = 'rgb(236,190,98)';
      g.lineWidth = 1;
      g.stroke();
      g.restore();
      blade();
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(54,26,6,.9)';
      g.lineWidth = 3;
      g.stroke();
      p = g.createLinearGradient(0, -14, 0, 12);
      p.addColorStop(0, 'rgb(255,232,160)');
      p.addColorStop(0.5, 'rgb(206,150,62)');
      p.addColorStop(1, 'rgb(128,78,24)');
      g.strokeStyle = p;
      g.lineWidth = 1.8;
      g.stroke();
    });

  const forgeCap = () =>
    plate(84, 62, 2.4, 42, 50, g => {
      // вязаная шапочка: резинка и столбики петель
      const dome = () => {
        g.beginPath();
        g.moveTo(-29, 0);
        g.bezierCurveTo(-31, -24, -20, -43, 1, -45);
        g.bezierCurveTo(22, -43, 31, -24, 29, 0);
        g.closePath();
      };
      let p = g.createRadialGradient(-11, -30, 3, 0, -14, 46);
      [
        [0, 'rgb(240,86,76)'],
        [0.45, 'rgb(198,34,46)'],
        [1, 'rgb(98,6,24)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      dome();
      g.fillStyle = p;
      g.fill();
      g.save();
      dome();
      g.clip();
      g.lineCap = 'round';
      [
        [0.6, 0.9, 'rgba(76,2,16,.6)', 1.7],
        [-0.2, -0.3, 'rgba(255,150,130,.42)', 0.9],
      ].forEach(([ox, oy, q, w]) => {
        g.strokeStyle = q;
        g.lineWidth = w;
        g.beginPath();
        for (let c = -7; c <= 7; c++)
          for (let r = 0; r < 10; r++) {
            const a = c * 0.205,
              wide = 30 * Math.sqrt(clamp(1 - Math.pow((r * 4.6 + 2) / 47, 2.4))),
              x = Math.sin(a) * wide + ox,
              y = -r * 4.6 - 4 + 3 * Math.cos(a) + oy,
              h = (2.7 * Math.cos(a) * wide) / 30 + 0.3;
            g.moveTo(x - h, y - 3);
            g.lineTo(x, y + 0.8);
            g.lineTo(x + h, y - 3);
          }
        g.stroke();
      });
      g.restore();
      const cuff = () => {
        g.beginPath();
        g.moveTo(-34, -9);
        g.quadraticCurveTo(0, -2, 34, -9);
        g.quadraticCurveTo(38, -2, 34, 5);
        g.quadraticCurveTo(0, 14, -34, 5);
        g.quadraticCurveTo(-38, -2, -34, -9);
        g.closePath();
      };
      g.save();
      g.translate(0, 2.4);
      cuff();
      g.fillStyle = 'rgba(50,8,6,.35)';
      g.fill();
      g.restore();
      p = g.createLinearGradient(-36, 0, 36, 0);
      [
        [0, 'rgb(112,8,26)'],
        [0.3, 'rgb(226,58,60)'],
        [0.62, 'rgb(190,30,44)'],
        [1, 'rgb(88,4,20)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      cuff();
      g.fillStyle = p;
      g.fill();
      g.save();
      cuff();
      g.clip();
      for (let i = -8; i <= 8; i++) {
        const a = i * 0.18,
          x = 35.5 * Math.sin(a),
          d = 4.6 * Math.cos(a);
        g.strokeStyle = 'rgba(70,0,14,.62)';
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(x, -10 + d);
        g.lineTo(x, 7 + d);
        g.stroke();
        g.strokeStyle = 'rgba(255,168,148,.45)';
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(x + 1.9 * Math.cos(a), -9 + d);
        g.lineTo(x + 1.9 * Math.cos(a), 6 + d);
        g.stroke();
      }
      g.restore();
    });
  const forgeTube = () =>
    plate(24, 15, 2.4, 12, 7.5, g => {
      const p = g.createLinearGradient(-11, 0, 11, 0);
      [
        [0, 'rgb(98,6,24)'],
        [0.34, 'rgb(230,64,62)'],
        [0.6, 'rgb(192,30,44)'],
        [1, 'rgb(86,4,20)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      g.fillStyle = p;
      g.beginPath();
      g.ellipse(0, 0, 11, 7, 0, 0, TAU);
      g.fill();
    });
  const forgePom = () =>
    plate(50, 50, 2.4, 25, 25, g => {
      // пушистый помпон
      const r = rng(9),
        p = g.createRadialGradient(-6, -8, 2, 0, 0, 20);
      p.addColorStop(0, 'rgb(255,253,246)');
      p.addColorStop(0.6, 'rgb(236,230,224)');
      p.addColorStop(1, 'rgb(182,168,168)');
      disc(g, 0, 0, 17.5);
      g.fillStyle = p;
      g.fill();
      g.lineCap = 'round';
      for (let k = 0; k < 4; k++) {
        const q = [[], []];
        for (let i = 0; i < 90; i++) {
          const a = r() * TAU,
            d = 3 + r() * 13,
            l = 4.5 + r() * 3.5,
            b = a + (r() - 0.5) * 0.9,
            x = d * Math.cos(a),
            y = d * Math.sin(a);
          q[-x * 0.5 - y * 0.8 + (r() - 0.5) * 14 > 0 ? 0 : 1].push([x, y, x + l * Math.cos(b), y + l * Math.sin(b)]);
        }
        ['rgba(255,255,250,.72)', 'rgba(168,152,158,.34)'].forEach((s, i) => {
          g.strokeStyle = s;
          g.lineWidth = 1.1;
          g.beginPath();
          q[i].forEach(l => {
            g.moveTo(l[0], l[1]);
            g.lineTo(l[2], l[3]);
          });
          g.stroke();
        });
      }
    });

  function forgeGloves() {
    // белые перчатки музейного хранителя
    const make = (caps, extra) =>
      plate(58, 62, 2.4, 29, 50, g => {
        if (extra === 'cloth') {
          g.fillStyle = 'rgb(120,20,38)';
          g.beginPath();
          g.moveTo(-19, -30);
          g.quadraticCurveTo(-4, -41, 16, -33);
          g.quadraticCurveTo(23, -20, 15, -8);
          g.quadraticCurveTo(0, -3, -17, -9);
          g.quadraticCurveTo(-24, -20, -19, -30);
          g.fill();
          g.strokeStyle = 'rgba(255,150,140,.4)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(-14, -29);
          g.quadraticCurveTo(-3, -22, -12, -12);
          g.moveTo(9, -33);
          g.quadraticCurveTo(6, -22, 14, -13);
          g.stroke();
        }
        g.lineCap = g.lineJoin = 'round';
        [
          [3.2, 'rgb(98,72,62)', 0, 0],
          [0, 'rgb(222,212,200)', 0, 0],
          [-3, 'rgb(255,251,242)', -0.9, -1.1],
        ].forEach(([d, q, ox, oy]) => {
          g.strokeStyle = q;
          caps.forEach(([x0, y0, x1, y1, w]) => {
            g.lineWidth = Math.max(1.4, w + d);
            g.beginPath();
            g.moveTo(x0 + ox, y0 + oy);
            g.lineTo(x1 + ox, y1 + oy + 0.01);
            g.stroke();
          });
        });
        if (extra === 'at')
          [
            [-5.4, -20],
            [6, -20],
          ].forEach(([x, y]) => {
            disc(g, x, y, 6.6);
            g.fillStyle = 'rgb(98,72,62)';
            g.fill();
            const p = g.createRadialGradient(x - 1.6, y - 2, 0.5, x, y, 5.6);
            p.addColorStop(0, 'rgb(255,253,247)');
            p.addColorStop(1, 'rgb(206,194,184)');
            disc(g, x, y, 5.4);
            g.fillStyle = p;
            g.fill();
          });
        else {
          g.strokeStyle = 'rgba(120,96,86,.55)';
          g.lineWidth = 1;
          g.beginPath();
          [-4, 0, 4].forEach(x => {
            g.moveTo(x, -16);
            g.lineTo(x * 0.8, -10);
          });
          g.stroke();
        }
        const p = g.createLinearGradient(-9, 0, 9, 0);
        p.addColorStop(0, 'rgb(118,70,20)');
        p.addColorStop(0.35, 'rgb(255,224,142)');
        p.addColorStop(1, 'rgb(104,60,16)');
        g.fillStyle = 'rgb(50,24,6)';
        g.fillRect(-9.4, -4.4, 18.8, 7.8);
        g.fillStyle = p;
        g.fillRect(-8.6, -3.6, 17.2, 6.2);
      });
    const palm = [0, -12, 0, -14, 19],
      th = [-6, -11, -14, -18, 6.4],
      fold = [
        [-6, -20, -6, -17, 7],
        [0, -21, 0, -18, 7],
        [6, -20, 6, -17, 7],
      ];
    return {
      fist: make([palm, ...fold, [-7, -10, -1, -13, 6.6]]),
      open: make([palm, [-7, -16, -13, -33, 6.4], [-2, -18, -4, -38, 6.6], [3, -18, 5, -37, 6.6], [7, -15, 13, -31, 6.2], [-7, -9, -19, -16, 6.4]]),
      point: make([palm, [3, -18, 5, -42, 7], [-6, -20, -6, -17, 7], [-1, -21, -1, -18, 7], [7, -17, 7, -15, 6.4], [-7, -10, 0, -12, 6.4]]),
      two: make([palm, [-3, -18, -9, -41, 6.8], [3, -18, 8, -41, 6.8], [7, -16, 7, -14, 6.4], [-7, -10, 1, -12, 6.4]]),
      at: make([palm, ...fold, th], 'at'),
      flat: make([palm, [-6, -17, -5, -37, 6.2], [-2, -18, -1, -40, 6.4], [2.5, -18, 3, -39, 6.4], [6.5, -16, 7, -35, 6], [-7, -10, -9, -20, 6]]),
      cloth: make([palm, ...fold, [-7, -10, -1, -13, 6.6]], 'cloth'),
    };
  }

  const starry = (g, R0, r0, tone) => {
    for (let i = 0; i < 10; i++) {
      const a = -PI / 2 + (i * PI) / 5,
        b = a + PI / 5,
        p = i % 2 ? r0 : R0,
        q = i % 2 ? R0 : r0,
        m = i % 2 ? b : a,
        s = i % 2 ? -1 : 1;
      g.fillStyle = tone(0.5 + 0.5 * Math.cos(m + s * 1.35 + 2.3));
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(p * Math.cos(a), p * Math.sin(a));
      g.lineTo(q * Math.cos(b), q * Math.sin(b));
      g.fill();
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.4;
      g.stroke();
    }
  };

  function forge(ctx) {
    const kit = { rec: rehearse() },
      brass = (g, x0, y0, x1, y1, stops) => {
        const p = g.createLinearGradient(x0, y0, x1, y1);
        stops.forEach(([k, v]) => p.addColorStop(k, rgb([52, 25, 6], [255, 228, 150], v)));
        return p;
      };
    [kit.ivory, kit.green] = forgeSpheres();
    kit.enamel = ctx.createPattern(kit.green, 'no-repeat');
    kit.feather = forgeFeather();
    kit.cap = forgeCap();
    kit.tube = forgeTube();
    kit.pom = forgePom();
    kit.glove = forgeGloves();
    kit.ball = plate(20, 20, 3, 10, 10, g => {
      const p = g.createRadialGradient(-3, -4, 0.6, 0, 0, 9);
      [
        [0, 0.98],
        [0.35, 0.72],
        [0.75, 0.3],
        [1, 0.08],
      ].forEach(([k, v]) => p.addColorStop(k, rgb([52, 25, 6], [255, 228, 150], v)));
      disc(g, 0, 0, 9);
      g.fillStyle = p;
      g.fill();
    });
    kit.bezel = plate(66, 66, 2.6, 33, 33, g => {
      disc(g, 0, 0, 31);
      g.fillStyle = 'rgb(44,20,5)';
      g.fill();
      disc(g, 0, 0, 30.2);
      g.fillStyle = lathe(g, 1);
      g.fill();
      disc(g, 0, 0, 27.6);
      g.fillStyle = lathe(g, 0.72, PI);
      g.fill();
      g.strokeStyle = 'rgba(40,18,4,.55)';
      g.lineWidth = 0.9;
      g.beginPath();
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU;
        g.moveTo(28.2 * Math.cos(a), 28.2 * Math.sin(a));
        g.lineTo(29.8 * Math.cos(a), 29.8 * Math.sin(a));
      }
      g.stroke();
      disc(g, 0, 0, 25.4);
      g.fillStyle = 'rgb(30,13,5)';
      g.fill();
    });
    kit.white = plate(54, 54, 2.6, 27, 27, g => {
      let p = g.createRadialGradient(-5, -5, 4, 0, 0, 25);
      [
        [0, 'rgb(255,252,242)'],
        [0.62, 'rgb(246,236,218)'],
        [1, 'rgb(190,164,142)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      disc(g, 0, 0, 24.6);
      g.fillStyle = p;
      g.fill();
      p = g.createLinearGradient(0, -25, 0, 2);
      p.addColorStop(0, 'rgba(70,36,22,.6)');
      p.addColorStop(1, 'rgba(70,36,22,0)');
      g.fillStyle = p;
      g.fill();
    });
    kit.iris = plate(34, 34, 3.2, 17, 17, g => {
      const p = g.createRadialGradient(0, 2, 2, 0, 0, 14.5);
      [
        [0, 'rgb(255,214,120)'],
        [0.34, 'rgb(98,190,176)'],
        [0.68, 'rgb(26,122,140)'],
        [0.92, 'rgb(6,54,70)'],
        [1, 'rgb(3,26,36)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      disc(g, 0, 0, 14.5);
      g.fillStyle = p;
      g.fill();
      const r = rng(4);
      g.lineWidth = 0.5;
      for (let i = 0; i < 54; i++) {
        const a = (i / 54) * TAU + r() * 0.06;
        g.strokeStyle = i % 2 ? 'rgba(210,250,236,.4)' : 'rgba(0,32,44,.4)';
        g.beginPath();
        g.moveTo(5 * Math.cos(a), 5 * Math.sin(a));
        g.lineTo((9 + 4 * r()) * Math.cos(a), (9 + 4 * r()) * Math.sin(a));
        g.stroke();
      }
    });
    kit.brow = plate(62, 22, 2.6, 31, 11, g => {
      const bar = () => {
        g.beginPath();
        g.moveTo(-26, 2.5);
        g.bezierCurveTo(-16, -7.5, 10, -7.5, 26, -1.5);
        g.bezierCurveTo(28, 1.5, 27, 5, 24, 5.4);
        g.bezierCurveTo(8, 1.8, -12, 1.8, -23.5, 6.6);
        g.bezierCurveTo(-26.5, 7, -27.5, 4.4, -26, 2.5);
        g.closePath();
      };
      g.save();
      g.translate(0, 2.6);
      bar();
      g.fillStyle = 'rgba(60,24,8,.32)';
      g.fill();
      g.restore();
      bar();
      g.fillStyle = brass(g, 0, -7, 0, 7, [
        [0, 0.62],
        [0.3, 0.34],
        [1, 0.06],
      ]);
      g.fill();
      g.strokeStyle = 'rgb(40,18,5)';
      g.lineWidth = 1.3;
      g.stroke();
      g.strokeStyle = 'rgba(255,226,150,.85)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(-20, 0.4);
      g.bezierCurveTo(-10, -5.4, 8, -5.4, 20, -2);
      g.stroke();
    });
    kit.whisker = plate(48, 34, 2.6, 5, 20, g => {
      const at = s => {
        const a = 1 - s,
          x = 3 * a * a * s * 13 + 3 * a * s * s * 30 + s * s * s * 33,
          y = -3 * a * a * s * 4 + 3 * a * s * s * 7 - s * s * s * 9;
        return [x, y];
      };
      [
        [1.2, 'rgb(30,12,4)', 0, 0],
        [0, 'rgb(92,48,14)', 0, 0],
        [-2.3, 'rgb(232,180,92)', -0.3, -1.5],
      ].forEach(([d, q, ox, oy]) => {
        g.fillStyle = q;
        for (let i = 0; i <= 40; i++) {
          const s = i / 40,
            [x, y] = at(s),
            r = mix(5.4, 1.2, Math.pow(s, 0.8)) + d;
          if (r > 0.25) {
            disc(g, x + ox, y + oy, r);
            g.fill();
          }
        }
        for (let i = 0; i <= 14; i++) {
          const a = (i / 14) * 4.4,
            r = 1.25 + d * 0.8,
            e = 4.2 * (1 - i / 22);
          if (r > 0.25) {
            disc(g, 33 - 4.2 + e * Math.cos(-a + 0.2) + ox, -9.6 - 0 + e * Math.sin(-a + 0.2) + oy, r);
            g.fill();
          }
        }
      });
    });
    kit.nose = plate(26, 26, 3, 13, 13, g => {
      disc(g, 0, 0, 11);
      g.fillStyle = 'rgb(44,20,5)';
      g.fill();
      disc(g, 0, 0, 10.2);
      g.fillStyle = lathe(g, 1);
      g.fill();
      disc(g, 0, 0, 7.4);
      g.fillStyle = 'rgb(40,18,6)';
      g.fill();
      const p = g.createRadialGradient(-2, -2.4, 0.4, 0, 0, 6.8);
      [
        [0, 'rgb(255,236,190)'],
        [0.5, 'rgb(206,146,66)'],
        [1, 'rgb(92,48,14)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      disc(g, 0, 0, 6.6);
      g.fillStyle = p;
      g.fill();
    });
    kit.star = plate(30, 30, 3, 15, 15, g => {
      disc(g, 0, 0, 13);
      g.fillStyle = 'rgba(0,20,14,.4)';
      g.fill();
      starry(g, 13, 5.6, k => rgb([112, 60, 14], [255, 236, 164], k));
    });
    kit.finial = plate(44, 36, 2.6, 22, 4, g => {
      [
        [19, 0, 5],
        [13, 5, 5],
        [16, 10, 4],
        [9, 14, 6],
        [4, 20, 6],
      ].forEach(([w, y, h]) => {
        g.fillStyle = 'rgb(44,20,5)';
        g.beginPath();
        g.ellipse(0, y + h, w + 0.7, (3 * w) / 19 + 1.4, 0, 0, TAU);
        g.rect(-w - 0.7, y, 2 * w + 1.4, h);
        g.fill();
        g.fillStyle = brass(g, -w, 0, w, 0, [
          [0, 0.12],
          [0.28, 0.95],
          [0.5, 0.46],
          [0.8, 0.2],
          [1, 0.5],
        ]);
        g.beginPath();
        g.ellipse(0, y + h - 0.4, w, (3 * w) / 19 + 0.8, 0, 0, TAU);
        g.rect(-w, y, 2 * w, h - 0.4);
        g.fill();
      });
    });
    kit.tassel = plate(26, 52, 2.6, 13, 2, g => {
      g.fillStyle = 'rgb(70,6,20)';
      g.beginPath();
      g.moveTo(-5, 11);
      g.quadraticCurveTo(-10, 30, -9.5, 47);
      g.lineTo(9.5, 47);
      g.quadraticCurveTo(10, 30, 5, 11);
      g.fill();
      for (let i = -9; i <= 9; i++) {
        g.strokeStyle = i % 3 === 0 ? 'rgb(214,72,78)' : i % 2 ? 'rgb(150,24,42)' : 'rgb(104,10,28)';
        g.lineWidth = 1.1;
        g.beginPath();
        g.moveTo(i * 0.5, 11);
        g.quadraticCurveTo(i * 1.05, 30, i, 47 + ((i * i) % 3));
        g.stroke();
      }
      g.fillStyle = brass(g, -7, 0, 7, 0, [
        [0, 0.15],
        [0.3, 0.96],
        [0.7, 0.4],
        [1, 0.2],
      ]);
      disc(g, 0, 5.5, 5.4);
      g.fill();
      g.fillRect(-6, 9.6, 12, 3.6);
    });
    kit.gear = plate(36, 36, 2.6, 18, 18, g => {
      g.beginPath();
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU,
          p = TAU / 14;
        [
          [13.2, -0.3],
          [16.4, -0.16],
          [16.4, 0.16],
          [13.2, 0.3],
        ].forEach(([r, k]) => g.lineTo(r * Math.cos(a + k * p), r * Math.sin(a + k * p)));
      }
      g.closePath();
      g.fillStyle = lathe(g, 0.86);
      g.fill();
      g.strokeStyle = 'rgb(48,22,6)';
      g.lineWidth = 1.2;
      g.stroke();
      disc(g, 0, 0, 8.4);
      g.fillStyle = 'rgb(40,18,6)';
      g.fill();
      disc(g, 0, 0, 6);
      g.fillStyle = 'rgb(168,26,42)';
      g.fill();
      disc(g, -1.8, -2, 1.8);
      g.fillStyle = 'rgba(255,190,170,.8)';
      g.fill();
    });
    kit.base = plate(40, 40, 2.6, 20, 20, g => {
      disc(g, 0, 0, 18.6);
      g.fillStyle = 'rgb(38,17,5)';
      g.fill();
      disc(g, 0, 0, 17.6);
      g.fillStyle = lathe(g, 0.95);
      g.fill();
      disc(g, 0, 0, 13);
      g.fillStyle = 'rgb(12,58,46)';
      g.fill();
      g.strokeStyle = 'rgb(214,166,84)';
      g.lineWidth = 1;
      g.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + PI / 4;
        g.save();
        g.translate(15.2 * Math.cos(a), 15.2 * Math.sin(a));
        g.scale(0.22, 0.22);
        show(g, kit.ball);
        g.restore();
      }
    });
    kit.barrel = plate(58, 26, 2.6, 13, 13, g => {
      const cyl = (x, w, h, dark) => {
        g.fillStyle = 'rgb(34,15,4)';
        g.fillRect(x - 0.7, -h - 0.8, w + 1.4, 2 * h + 1.6);
        g.fillStyle = dark
          ? 'rgb(16,62,50)'
          : brass(g, 0, -h, 0, h, [
              [0, 0.3],
              [0.22, 0.98],
              [0.5, 0.55],
              [0.82, 0.16],
              [1, 0.34],
            ]);
        g.fillRect(x, -h, w, 2 * h);
        if (dark) {
          g.fillStyle = 'rgba(210,255,236,.4)';
          g.fillRect(x, -h * 0.6, w, h * 0.3);
        }
      };
      cyl(-8, 9, 8.4);
      cyl(1, 12, 6.6, 1);
      cyl(13, 3.4, 8.2);
      cyl(16.4, 13, 5.2);
      cyl(29.4, 3, 7);
      cyl(32.4, 7, 6.2);
      g.fillStyle = 'rgb(24,8,4)';
      g.beginPath();
      g.ellipse(39.6, 0, 2.6, 6, 0, 0, TAU);
      g.fill();
      g.fillStyle = 'rgb(170,18,26)';
      g.beginPath();
      g.ellipse(39.8, 0, 1.8, 4.4, 0, 0, TAU);
      g.fill();
      g.save();
      g.scale(0.62, 0.62);
      show(g, kit.ball);
      g.restore();
    });
    kit.cheek = halo(24, [
      [0, 'rgba(230,96,78,.5)'],
      [0.6, 'rgba(230,96,78,.2)'],
      [1, 'rgba(230,96,78,0)'],
    ]);
    kit.shade = halo(64, [
      [0, 'rgba(10,4,2,.7)'],
      [0.5, 'rgba(10,4,2,.4)'],
      [0.8, 'rgba(10,4,2,.12)'],
      [1, 'rgba(10,4,2,0)'],
    ]);
    kit.warm = halo(32, [
      [0, 'rgba(255,240,202,1)'],
      [0.2, 'rgba(255,216,138,.8)'],
      [0.5, 'rgba(255,184,90,.24)'],
      [1, 'rgba(255,160,60,0)'],
    ]);
    kit.cold = halo(24, [
      [0, 'rgba(238,246,250,1)'],
      [0.24, 'rgba(206,226,238,.74)'],
      [0.55, 'rgba(176,206,226,.2)'],
      [1, 'rgba(160,196,220,0)'],
    ]);
    kit.red = halo(32, [
      [0, 'rgba(255,196,176,1)'],
      [0.14, 'rgba(255,92,78,.95)'],
      [0.42, 'rgba(236,34,32,.34)'],
      [1, 'rgba(210,10,16,0)'],
    ]);
    kit.spot = halo(80, [
      [0, 'rgba(255,232,176,.62)'],
      [0.62, 'rgba(255,218,144,.42)'],
      [0.84, 'rgba(255,206,120,.2)'],
      [1, 'rgba(255,196,100,0)'],
    ]);
    kit.blush = sheet(160, 160);
    {
      const g = kit.blush.getContext('2d'),
        p = g.createRadialGradient(80, 112, 40, 80, 84, 84);
      [
        [0, 'rgba(255,40,34,0)'],
        [0.6, 'rgba(255,40,34,.02)'],
        [0.88, 'rgba(255,64,50,.36)'],
        [1, 'rgba(255,92,72,.6)'],
      ].forEach(([k, q]) => p.addColorStop(k, q));
      g.fillStyle = p;
      disc(g, 80, 80, 79);
      g.fill();
    }
    kit.glint = plate(80, 80, 2, 40, 40, g => {
      for (let k = 0; k < 4; k++) {
        const l = k % 2 ? 15 : 38,
          w = k % 2 ? 0.8 : 1.3,
          p = g.createLinearGradient(-l, 0, l, 0);
        [
          [0, 0],
          [0.38, 0.16],
          [0.5, 0.95],
          [0.62, 0.16],
          [1, 0],
        ].forEach(([q, a]) => p.addColorStop(q, 'rgba(255,238,200,' + a + ')'));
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
    });
    kit.band = brass(ctx, -R - 4, 0, R + 4, 0, [
      [0, 0.1],
      [0.16, 0.5],
      [0.3, 1],
      [0.42, 0.62],
      [0.6, 0.3],
      [0.8, 0.16],
      [0.92, 0.56],
      [1, 0.3],
    ]);
    kit.lid = ctx.createLinearGradient(0, -25, 0, 25);
    [
      [0, 'rgb(4,42,33)'],
      [0.42, 'rgb(24,116,88)'],
      [0.7, 'rgb(12,78,60)'],
      [1, 'rgb(6,50,39)'],
    ].forEach(([k, q]) => kit.lid.addColorStop(k, q));
    const r = rng(77);
    kit.dust = [];
    for (let i = 0; i < 84; i++) {
      const z = Math.pow(r(), 1.7);
      kit.dust.push({
        x: r() * 780,
        y: r() * 940,
        z,
        s: 3.6 + z * 10 + r() * 2.6,
        a: r() * TAU,
        b: r() * TAU,
        v: 9 + r() * 14 + z * 16,
        w: 0.3 + r() * 0.5,
        warm: r() < 0.4,
        k: r(),
      });
    }
    return kit;
  }

  /* ───────── Охранник ───────── */

  let ctx = null,
    kit = null;
  const read = t => {
    const f = clamp(t, 0, LAST) * RATE,
      i = Math.min(f | 0, Math.round(LAST * RATE)),
      k = f - i,
      q = {};
    for (const n in kit.rec) q[n] = mix(kit.rec[n][i], kit.rec[n][i + 1], k);
    if (t > LAST) q.phase += (t - LAST) * TAU * q.beat;
    return q;
  };
  // Поворот головы: столбцы — куда смотрят «вправо», «вверх» и «вперёд»
  const turnOf = (yaw, pitch, roll) => {
    const a = Math.cos(yaw),
      b = Math.sin(yaw),
      c = Math.cos(pitch),
      d = Math.sin(pitch),
      e = Math.cos(roll),
      f = Math.sin(roll);
    return [
      [a * e + b * d * f, -a * f + b * d * e, -b * c],
      [c * f, c * e, d],
      [b * e - a * d * f, -b * f - a * d * e, a * c],
    ];
  };
  const spin = (M, v) => [
    M[0][0] * v[0] + M[1][0] * v[1] + M[2][0] * v[2],
    M[0][1] * v[0] + M[1][1] * v[1] + M[2][1] * v[2],
    M[0][2] * v[0] + M[1][2] * v[1] + M[2][2] * v[2],
  ];
  const ball = (th, ph) => [Math.sin(th) * Math.cos(ph), Math.sin(ph), Math.cos(th) * Math.cos(ph)];

  // [где корень вдоль плеча, угол, длина]
  const PLUME = [
    [1, 44, 108],
    [1, 27, 120],
    [1, 10, 117],
    [1, -7, 102],
    [0.7, -25, 82],
    [0.44, -45, 64],
    [0.18, -66, 48],
  ];
  function wing(g, q, M, side) {
    const k = q.s,
      ph = q.phase,
      an = q.amp / 0.4,
      f = q.lift + q.amp * Math.sin(ph),
      tw = -0.12 + 0.42 * an * Math.cos(ph),
      sw = 0.16 + 0.1 * an * Math.sin(ph - 0.9);
    const O = [side * Math.cos(f) * Math.cos(sw), Math.sin(f) * Math.cos(sw), -Math.sin(sw)],
      U = [-side * Math.sin(f) * Math.cos(tw), Math.cos(f) * Math.cos(tw), Math.sin(tw)],
      o = spin(M, O),
      u = spin(M, U),
      root = spin(M, ball(side * 1.72, 0.16)).map(v => v * R * 0.94),
      X = q.X + k * root[0],
      Y = q.Y - k * root[1];
    const bone = [0.86, 0.5],
      bx = k * 27 * (o[0] * bone[0] + u[0] * bone[1]),
      by = -k * 27 * (o[1] * bone[0] + u[1] * bone[1]);
    for (let i = PLUME.length - 1; i >= 0; i--) {
      const [at, deg, len] = PLUME[i],
        a = (-10 + (deg + 10) * q.fan) * DEG - 0.1 * an * Math.cos(ph - 0.28 * i) * (i / 6 + 0.3),
        c = Math.cos(a),
        s = Math.sin(a),
        l = (k * len) / 114,
        w = l * 1.04;
      g.setTransform(l * (o[0] * c + u[0] * s), -l * (o[1] * c + u[1] * s), w * (o[0] * s - u[0] * c), -w * (o[1] * s - u[1] * c), X + bx * at, Y + by * at);
      show(g, kit.feather);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    const px = q.X + k * (root[0] * 0.74),
      py = q.Y - k * (root[1] - 27),
      rod = (w, c) => {
        g.strokeStyle = c;
        g.lineWidth = w * k;
        g.beginPath();
        g.moveTo(X, Y);
        g.lineTo(X + bx, Y + by);
        g.moveTo(px, py);
        g.lineTo(X + bx * 0.8, Y + by * 0.8);
        g.stroke();
      };
    g.lineCap = 'round';
    rod(7, 'rgb(48,22,6)');
    rod(4.8, 'rgb(204,148,60)');
    rod(1.5, 'rgb(255,230,156)');
    g.setTransform(k * 0.52, 0, 0, k * 0.52, X + bx, Y + by);
    show(g, kit.ball);
    g.setTransform(k * Math.cos(f * 3), k * Math.sin(f * 3), -k * Math.sin(f * 3), k * Math.cos(f * 3), X, Y);
    show(g, kit.gear);
  }

  function robot(g, q, t, alarm) {
    const k = q.s,
      M = turnOf(q.yaw, q.pitch, q.roll),
      local = () => g.setTransform(k, 0, 0, k, q.X, q.Y);
    // Встать в касательную плоскость корпуса: дальше рисуем плоско, а поворот и перспектива получаются сами
    const stick = (th, ph, h) => {
      const D = spin(M, ball(th, ph)),
        U = spin(M, [Math.cos(th), 0, -Math.sin(th)]),
        V = spin(M, [-Math.sin(th) * Math.sin(ph), Math.cos(ph), -Math.cos(th) * Math.sin(ph)]),
        d = k * R * (1 + h);
      g.setTransform(k * U[0], -k * U[1], -k * V[0], k * V[1], q.X + d * D[0], q.Y - d * D[1]);
      return { D, U, V };
    };
    const A = M[1],
      up = Math.atan2(A[0], A[1]),
      len = Math.hypot(A[0], A[1]);
    const P = ball(q.pth, q.pph).map(v => v * (R + 15 + q.prr)),
      behind = P[2] < -10,
      wl = spin(M, ball(-1.72, 0.16))[2] > 0.2,
      wr = spin(M, ball(1.72, 0.16))[2] > 0.2;
    if (!wl) wing(g, q, M, -1);
    if (!wr) wing(g, q, M, 1);
    // Кисть и навершие снизу
    const tip = [q.X - k * A[0] * (R + 21), q.Y + k * A[1] * (R + 21)],
      ta = -q.tas + 0.04 * Math.sin(t * 1.7);
    g.setTransform(k * Math.cos(ta), k * Math.sin(ta), -k * Math.sin(ta), k * Math.cos(ta), tip[0], tip[1]);
    show(g, kit.tassel);
    g.setTransform(k * Math.cos(up), k * Math.sin(up), -k * Math.sin(up) * len, k * Math.cos(up) * len, q.X - k * A[0] * (R - 3), q.Y + k * A[1] * (R - 3));
    show(g, kit.finial);
    if (behind) tail(g, q, M, P, k);
    const arms = [
      [-1, q.lx, q.ly, q.lr, pick(GLOVE_L, t)],
      [1, q.rx, q.ry, q.rr, pick(GLOVE_R, t)],
    ].map(a => {
      const S = spin(M, ball(a[0] * 1.2, -0.46)).map(v => v * R);
      return { a, S, back: S[2] < -26 };
    });
    arms.forEach(o => {
      if (o.back) arm(g, q, k, o, t);
    });
    // Корпус
    local();
    g.drawImage(kit.ivory, -R * 1.027, -R * 1.027, R * 2.054, R * 2.054);
    const e1 = unit(-A[0] * A[2], -A[1] * A[2], 1 - A[2] * A[2]),
      e2 = [A[1] * e1[2] - A[2] * e1[1], A[2] * e1[0] - A[0] * e1[2]]; // видимая дуга параллели
    const arc = (lat, rad, back, n = 12) => {
      const s = Math.sin(lat),
        c = Math.cos(lat),
        m = Math.acos(clamp((-s * A[2]) / (c * e1[2]), -1, 1)),
        out = [];
      for (let i = 0; i <= n; i++) {
        const a = m * ((2 * i) / n - 1) * (back ? -1 : 1),
          x = Math.cos(a) * c,
          y = Math.sin(a) * c;
        out.push([rad * (s * A[0] + x * e1[0] + y * e2[0]), -rad * (s * A[1] + x * e1[1] + y * e2[1])]);
      }
      return out;
    };
    const line = pts => pts.forEach(p => g.lineTo(p[0], p[1])),
      belt = -0.56,
      low = arc(belt, R, 0, 16),
      a0 = low[0],
      a1 = low[16];
    g.beginPath();
    line(low);
    g.arc(0, 0, R + 0.3, Math.atan2(a1[1], a1[0]), Math.atan2(a0[1], a0[0]));
    g.closePath();
    g.save();
    g.translate(-R * 1.027, -R * 1.027);
    g.scale((R * 2.054) / 304, (R * 2.054) / 304);
    g.fillStyle = kit.enamel;
    g.fill();
    g.restore();
    g.beginPath();
    for (let i = 0; i < 12; i++) {
      let on = 0;
      for (let j = 0; j < 6; j++) {
        const v = spin(M, ball((i * TAU) / 12, belt - 0.08 - j * 0.18));
        if (v[2] > 0.02) {
          const x = v[0] * R * 1.004,
            y = -v[1] * R * 1.004;
          if (on) g.lineTo(x, y);
          else g.moveTo(x, y);
          on = 1;
        } else on = 0;
      }
    }
    const mid = arc(-1, R * 1.004);
    g.moveTo(mid[0][0], mid[0][1]);
    line(mid);
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = 'rgba(30,14,2,.6)';
    g.lineWidth = 2.4;
    g.stroke();
    g.strokeStyle = 'rgb(226,180,92)';
    g.lineWidth = 1.2;
    g.stroke();
    const top = arc(belt + 0.075, R * 1.045),
      bot = arc(belt - 0.075, R * 1.045, 1);
    g.beginPath();
    line(top);
    line(bot);
    g.closePath();
    g.fillStyle = kit.band;
    g.fill();
    g.strokeStyle = 'rgba(44,20,5,.9)';
    g.lineWidth = 1.2;
    g.stroke();
    for (let i = 0; i < 14; i++) {
      const v = spin(M, ball((i * TAU) / 14, belt));
      if (v[2] > 0.08) g.drawImage(kit.ball.c, v[0] * R * 1.06 - 2.9, -v[1] * R * 1.06 - 2.9, 5.8, 5.8);
    }
    if (stick(0, -0.98, 0.03).D[2] > 0.1) show(g, kit.star);
    [-1, 1].forEach(s => {
      if (stick(s * 0.86, -0.13, 0.004).D[2] > 0.1) g.drawImage(kit.cheek, -15, -10, 30, 20);
    });
    // Лицо
    if (q.mouth > 0.03 && stick(0, -0.43, 0.012).D[2] > 0.1) {
      g.beginPath();
      g.ellipse(0, 4 + 3 * q.mouth, 5 + 3.4 * q.mouth, 1.2 + 6.6 * q.mouth, 0, 0, TAU);
      g.fillStyle = 'rgb(48,14,12)';
      g.fill();
      g.strokeStyle = 'rgb(196,140,58)';
      g.lineWidth = 1.8;
      g.stroke();
    }
    if (spin(M, ball(0, -0.2))[2] > 0.05) {
      [-1, 1].forEach(s => {
        stick(s * 0.03, -0.3, 0.09);
        g.scale(s * 1.16, 1.16);
        g.rotate(-q.must * 0.62);
        show(g, kit.whisker);
      });
    }
    [-1, 1].sort((a, b) => spin(M, ball(a * 0.45, 0.1))[2] - spin(M, ball(b * 0.45, 0.1))[2]).forEach(s => eye(g, q, t, s, stick));
    for (let i = 0; i < 4; i++) {
      if (stick(0, -0.09, 0.05 + i * 0.045).D[2] < 0) return;
      disc(g, 0, 0, 10.4);
      g.fillStyle = i % 2 ? 'rgb(150,96,34)' : 'rgb(70,34,9)';
      g.fill();
    }
    stick(0, -0.09, 0.22);
    show(g, kit.nose, 0.98);
    if (q.lamp > 0.02) {
      g.globalAlpha = q.lamp;
      g.drawImage(kit.warm, -17, -17, 34, 34);
      g.globalAlpha = 1;
    }
    // Брови: по ним читается всё настроение
    [-1, 1].forEach(s => {
      if (stick(s * 0.47, 0.56, 0.16 + 0.05 * q.tele).D[2] < -0.05) return;
      g.translate(0, -q.browY - s * q.asym * 0.5 + 3);
      g.rotate(-s * q.browA);
      g.scale(-s, 1);
      show(g, kit.brow);
    });
    // Шапочка
    const hd = spin(M, unit(0.2, 1, -0.02)),
      hu = Math.atan2(hd[0], hd[1]),
      hl = Math.max(0.55, Math.hypot(hd[0], hd[1])),
      hr = R * 0.93 + q.cap,
      hk = k * 0.86;
    g.setTransform(hk * Math.cos(hu), hk * Math.sin(hu), -hk * Math.sin(hu) * hl, hk * Math.cos(hu) * hl, q.X + k * hd[0] * hr, q.Y - k * hd[1] * hr);
    show(g, kit.cap);
    if (alarm > 0.01) {
      local();
      g.globalAlpha = 0.6 * alarm;
      g.drawImage(kit.blush, -R, -R, 2 * R, 2 * R);
      g.globalAlpha = 1;
    }
    arms.forEach(o => {
      if (!o.back) arm(g, q, k, o, t);
    });
    if (!behind) tail(g, q, M, P, k);
    if (wl) wing(g, q, M, -1);
    if (wr) wing(g, q, M, 1);
  }

  function eye(g, q, t, s, stick) {
    // объектив-глаз: трубка, белок, радужка, веки-шторки
    const th = s * 0.45,
      H0 = 0.1 + 0.2 * q.tele,
      big = 1 + 0.1 * q.tele,
      face = stick(th, 0.1, 0);
    if (face.D[2] < -0.12) return;
    for (let i = 0; i < 5; i++) {
      stick(th, 0.1, (H0 * i) / 5);
      disc(g, 0, 0, 29.4 * big);
      g.fillStyle = i % 2 ? 'rgb(132,82,28)' : 'rgb(64,30,8)';
      g.fill();
    }
    stick(th, 0.1, H0);
    g.scale(big, big);
    show(g, kit.bezel);
    show(g, kit.white);
    const G = [q.gx, q.gy, q.gz],
      du = G[0] * face.U[0] + G[1] * face.U[1] + G[2] * face.U[2],
      dv = G[0] * face.V[0] + G[1] * face.V[1] + G[2] * face.V[2],
      mono = s === -1 ? clamp(q.mono) : 0,
      zoom = 1 + 0.5 * mono;
    let ix = du * 17 - s * 7 * q.cross,
      iy = -dv * 14 + 3 * q.cross;
    const m = Math.hypot(ix, iy),
      lim = 11 - 5 * mono;
    if (m > lim) {
      ix *= lim / m;
      iy *= lim / m;
    }
    g.drawImage(kit.iris.c, ix - 16 * zoom * big, iy - 16 * zoom * big, 32 * zoom * big, 32 * zoom * big);
    disc(g, ix, iy, 6.4 * q.pupil * zoom);
    g.fillStyle = 'rgb(8,8,12)';
    g.fill();
    g.fillStyle = 'rgba(255,250,236,.94)';
    g.beginPath();
    g.ellipse(ix * 0.7 - 5.6, iy * 0.7 - 6.6, 3.9, 3.1, -0.6, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(214,240,244,.6)';
    disc(g, ix * 0.8 + 5, iy * 0.8 + 5.6, 1.9);
    g.fill();
    // Веки
    if (t > 22) t = 21.2 + ((t - 22) % 3.4);
    let blink = 0;
    BLINKS.forEach(([b, w]) => {
      const u = Math.abs(t - b - w / 2) / (w / 2);
      if (u < 1) blink = Math.max(blink, Math.min(1, (1 - u) * 2.2));
    });
    const a = Math.max(q.lidU, mix(q.lidU, 1, blink)),
      b = Math.max(q.lidL, blink * 0.4),
      sl = -s * q.slant * (1 - blink * 0.7);
    const lid = (yc, k, bulge, upper) => {
      const r = 25,
        yl = clamp(yc - k * 22, -r * 0.985, r * 0.985),
        yr = clamp(yc + k * 22, -r * 0.985, r * 0.985),
        xl = -Math.sqrt(r * r - yl * yl),
        xr = Math.sqrt(r * r - yr * yr);
      g.beginPath();
      g.arc(0, 0, r, Math.atan2(yl, xl), Math.atan2(yr, xr), !upper);
      g.quadraticCurveTo(0, (yl + yr) / 2 + bulge, xl, yl);
      g.fillStyle = kit.lid;
      g.fill();
      g.strokeStyle = 'rgba(40,18,4,.9)';
      g.lineWidth = 2.6;
      g.beginPath();
      g.moveTo(xr, yr);
      g.quadraticCurveTo(0, (yl + yr) / 2 + bulge, xl, yl);
      g.stroke();
      g.strokeStyle = 'rgb(244,202,116)';
      g.lineWidth = 1.4;
      g.stroke();
    };
    if (b > 0.03) lid(mix(25, 3, b), -sl * 0.4, 3 * (1 - b), false);
    if (a > 0.03) lid(mix(-25, 12, a), sl, mix(-7, 7, a), true);
    // Лупа-монокль откидывается сверху
    if (mono > 0.02) {
      const o = Math.sin((mono * PI) / 2);
      g.save();
      g.translate(0, -31 * (1 - o));
      g.scale(1, Math.max(0.06, o));
      g.globalAlpha = 0.16;
      disc(g, 0, 0, 27);
      g.fillStyle = 'rgb(220,240,236)';
      g.fill();
      g.globalAlpha = 1;
      g.strokeStyle = 'rgb(52,24,6)';
      g.lineWidth = 6;
      disc(g, 0, 0, 29);
      g.stroke();
      g.strokeStyle = 'rgb(232,184,92)';
      g.lineWidth = 3.8;
      g.stroke();
      g.strokeStyle = 'rgba(255,246,214,.85)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(0, 0, 29.6, -2.6, -1.4);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, 20, -2.7, -1.9);
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(255,255,244,.5)';
      g.stroke();
      g.restore();
    }
  }

  function tail(g, q, M, P, k) {
    // хвостик шапки тянется за помпоном
    const hd = spin(M, unit(0.2, 1, -0.02)),
      h0 = R * 0.93 + 30 + q.cap,
      A = hd.map(v => v * h0),
      B = hd.map(v => v * (h0 + 24)),
      far = 1.34 + q.prr * 0.004,
      C = P.map(v => v * far),
      pts = [],
      n = 24;
    for (let i = 0; i <= n; i++) {
      const s = i / n,
        a = 1 - s,
        c0 = a * a * a,
        c1 = 3 * a * a * s,
        c2 = 3 * a * s * s,
        c3 = s * s * s;
      pts.push([c0 * A[0] + c1 * B[0] + c2 * C[0] + c3 * P[0], c0 * A[1] + c1 * B[1] + c2 * C[1] + c3 * P[1]]);
    }
    if (P[2] > 10) {
      g.setTransform(k, 0, 0, k, q.X, q.Y);
      g.globalAlpha = 0.5;
      g.drawImage(kit.shade, P[0] - 24, -P[1] - 17, 52, 52);
      g.globalAlpha = 1;
    }
    const rib = i => {
      const a = pts[Math.max(0, i - 1)],
        b = pts[Math.min(n, i + 1)];
      return [Math.atan2(-(b[1] - a[1]), b[0] - a[0]) + PI / 2, mix(1.16, 0.46, Math.pow(i / n, 0.8))];
    };
    for (let i = 0; i <= n; i++) {
      const [r, v] = rib(i),
        w = v * k,
        c = Math.cos(r),
        e = Math.sin(r);
      g.setTransform(w * c, w * e, -w * e, w * c, q.X + k * pts[i][0], q.Y - k * pts[i][1]);
      show(g, kit.tube);
    }
    g.setTransform(k, 0, 0, k, q.X, q.Y);
    g.lineCap = g.lineJoin = 'round';
    [
      ['rgba(76,2,16,.62)', 1.5, 0],
      ['rgba(255,150,132,.5)', 0.8, -0.7],
    ].forEach(([col, lw, sh]) => {
      g.strokeStyle = col;
      g.lineWidth = lw;
      g.beginPath();
      for (let i = 1; i < n; i++) {
        const [r, v] = rib(i),
          c = Math.cos(r),
          e = Math.sin(r),
          at = (x, y) => [pts[i][0] + sh + x * c - y * e, -pts[i][1] + sh + x * e + y * c];
        for (let j = -1; j < 2; j++) {
          const x = j * 6.2 * v;
          [
            [x - 2.4 * v, 1.6],
            [x, -1.2],
            [x + 2.4 * v, 1.6],
          ].forEach((d, m) => {
            const f = at(d[0], d[1]);
            if (m) g.lineTo(f[0], f[1]);
            else g.moveTo(f[0], f[1]);
          });
        }
      }
      g.stroke();
    });
    const z = k * (1.02 + 0.0014 * P[2]),
      r = q.pth * 1.4;
    g.setTransform(z * Math.cos(r), z * Math.sin(r), -z * Math.sin(r), z * Math.cos(r), q.X + k * P[0], q.Y - k * P[1]);
    show(g, kit.pom);
  }

  function arm(g, q, k, o, t) {
    let [s, hx, hy, hr, pose] = o.a;
    const S = o.S;
    if (t > 9.4 && t < 10.12 && s === 1) {
      const u = (t - 9.4) * 15;
      hx += 11 * Math.cos(u);
      hy += 9 * Math.sin(u);
    }
    if (t > 12.62 && t < 13.46 && s === -1) hr += 0.42 * Math.sin((t - 12.62) * 15);
    if (t > 16.98 && t < 17.36 && s === 1) hr += 0.5 * Math.sin((t - 16.98) * 26);
    if (t > 6.4 && t < 7.25 && s === -1) {
      hx += 3.4 * Math.cos(t * 12);
      hy += 3.4 * Math.sin(t * 12);
      hr += 0.16 * Math.sin(t * 12);
    }
    const dx = hx - S[0],
      dy = hy - S[1],
      a = 40,
      b = 40,
      d = clamp(Math.hypot(dx, dy), 6, a + b - 1),
      e = Math.atan2(dy, dx),
      c = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)),
      worth = v => s * Math.cos(v) - 0.55 * Math.sin(v),
      bend = worth(e + c) > worth(e - c) ? e + c : e - c,
      ex = S[0] + a * Math.cos(bend),
      ey = S[1] + a * Math.sin(bend),
      X = S[0] + d * Math.cos(e),
      Y = S[1] + d * Math.sin(e);
    g.setTransform(k, 0, 0, k, q.X, q.Y);
    g.lineCap = g.lineJoin = 'round';
    [
      [8.4, 'rgb(46,21,6)', 0],
      [6, 'rgb(198,142,56)', 0],
      [1.7, 'rgb(255,232,160)', -1.2],
    ].forEach(([w, col, sh]) => {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(S[0] + sh, -S[1] + sh);
      g.lineTo(ex + sh, -ey + sh);
      g.lineTo(X + sh, -Y + sh);
      g.stroke();
    });
    g.drawImage(kit.ball.c, S[0] - 8, -S[1] - 8, 16, 16);
    g.drawImage(kit.ball.c, ex - 6, -ey - 6, 12, 12);
    const z = k * (pose === 'at' ? 1.7 : 1.34);
    g.setTransform(z * Math.cos(hr) * s, z * Math.sin(hr) * s, -z * Math.sin(hr), z * Math.cos(hr), q.X + k * X, q.Y - k * Y);
    show(g, kit.glove[pose]);
  }

  /* ───────── Витрина, свет, турели ───────── */

  const dab = (g, img, x, y, w, h, a) => {
    if (a > 0.004) {
      g.globalAlpha = a;
      g.drawImage(img, x - w / 2, y - h / 2, w, h);
      g.globalAlpha = 1;
    }
  };

  function dust(g, t, q) {
    // морозная пыль: ближние снежинки крупнее и быстрее, крылья их разгоняют
    const full = mix(1, 0.42, soft(span(t, 5, 8))),
      wake = 150 * q.s;
    kit.dust.forEach((d, i) => {
      if (d.k > full + 0.1) return;
      let x = LEFT + 16 + ((d.x + 26 * Math.sin(d.w * t + d.a) + 9 * (d.z + 0.3) * t) % 786),
        y = ((d.y + d.v * t + 20 * Math.sin(d.w * 1.3 * t + d.b)) % 940) - 20;
      const vx = x - 1150,
        vy = y - 330,
        vr = Math.hypot(vx, vy),
        sw = 0.55 * Math.sin(t * 0.42 + d.z) * Math.exp(-vr / 330),
        cs = Math.cos(sw),
        sn = Math.sin(sw);
      x = 1150 + vx * cs - vy * sn;
      y = 330 + vx * sn + vy * cs;
      const dx = x - q.X,
        dy = y - q.Y,
        r = Math.hypot(dx, dy) || 1,
        p = 46 * q.s * Math.exp((-r * r) / (wake * wake));
      x += (dx / r) * p;
      y += (dy / r) * p;
      if (x < LEFT + 8) return;
      const a = (0.36 + 0.54 * d.z) * (0.55 + 0.45 * Math.sin(t * (1 + d.w) + d.a * 3)) * clamp((x - LEFT) / 40) * clamp((1600 - x) / 30) * clamp((full + 0.1 - d.k) * 8);
      dab(g, d.warm ? kit.warm : kit.cold, x, y, d.s * 1.5, d.s * 1.5, a);
    });
  }

  function glassGlint(g, t) {
    // мягкий блик бежит по граням витрины
    const run = span(t, 0.5, 3.7),
      [x0, y0, x1, y1] = CASE;
    if (run > 0 && run < 1) {
      const s = mix(-150, 1520, soft(run) * 0.45 + run * 0.55),
        edges = [
          [x0, y1, x0, y0, 0],
          [x0, y0, x1, y0, 437],
          [x1, y0, x1, y1, 929],
        ];
      g.lineCap = 'butt';
      edges.forEach(([ax, ay, bx, by, from]) => {
        const l = Math.hypot(bx - ax, by - ay),
          a = s - from - 150,
          b = s - from + 150;
        if (b < 0 || a > l) return;
        const at = d => [ax + ((bx - ax) * d) / l, ay + ((by - ay) * d) / l],
          p0 = at(a),
          p1 = at(b),
          c0 = at(Math.max(0, a)),
          c1 = at(Math.min(l, b)),
          p = g.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
        [
          [0, 0],
          [0.5, 1],
          [1, 0],
        ].forEach(([k, v]) => p.addColorStop(k, 'rgba(255,240,208,' + v + ')'));
        g.strokeStyle = p;
        g.beginPath();
        g.moveTo(c0[0], c0[1]);
        g.lineTo(c1[0], c1[1]);
        g.globalAlpha = 0.2;
        g.lineWidth = 9;
        g.stroke();
        g.globalAlpha = 0.85;
        g.lineWidth = 2.2;
        g.stroke();
        g.globalAlpha = 1;
      });
      [
        [x0, y0, 437],
        [x1, y0, 929],
      ].forEach(([x, y, d]) => {
        const k = bell(s - d, 90);
        if (k > 0.02) dab(g, kit.glint.c, x, y, 150 * k, 150 * k, k);
      });
    }
    [
      [1.5, 3.3, 0.15],
      [10, 10.9, 0.13],
    ].forEach(([a, b, force]) => {
      const k = span(t, a, b);
      if (k <= 0 || k >= 1) return;
      const x = mix(x0 - 180, x1 + 60, soft(k)),
        p = g.createLinearGradient(x, 0, x + 130, 46);
      [
        [0, 0],
        [0.3, force],
        [0.42, force * 0.3],
        [0.5, force * 0.8],
        [1, 0],
      ].forEach(([o, v]) => p.addColorStop(o, 'rgba(255,246,226,' + v + ')'));
      g.save();
      g.beginPath();
      g.rect(x0 + 4, y0 + 4, x1 - x0 - 8, y1 - y0 - 8);
      g.clip();
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(x + 150, y0);
      g.lineTo(x + 330, y0);
      g.lineTo(x + 150, y1);
      g.lineTo(x - 30, y1);
      g.fill();
      g.restore();
    });
  }

  function cone(g, q, t) {
    // фонарик-нос: конус сужается, пока сыщик не найдёт улику
    if (q.lamp < 0.02) return;
    const M = turnOf(q.yaw, q.pitch, q.roll),
      n = spin(M, ball(0, -0.09)),
      x = q.X + q.s * R * 1.24 * n[0],
      y = q.Y - q.s * R * 1.24 * n[1],
      sweepX = q.cx + 8 * Math.sin(t * 2.3),
      dx = sweepX - x,
      dy = q.cy - y,
      l = Math.hypot(dx, dy) || 1,
      px = -dy / l,
      py = dx / l,
      w = Math.max(10, q.cw),
      a = clamp(q.lamp);
    const p = g.createLinearGradient(x, y, sweepX, q.cy);
    p.addColorStop(0, 'rgba(255,232,176,.34)');
    p.addColorStop(0.5, 'rgba(255,222,150,.17)');
    p.addColorStop(1, 'rgba(255,214,132,.12)');
    g.fillStyle = p;
    g.globalAlpha = a;
    [1, 0.78, 0.5].forEach(k => {
      g.beginPath();
      g.moveTo(x + px * 5 * k, y + py * 5 * k);
      g.lineTo(sweepX + px * w * k, q.cy + py * w * k * 0.62);
      g.lineTo(sweepX - px * w * k, q.cy - py * w * k * 0.62);
      g.lineTo(x - px * 5 * k, y - py * 5 * k);
      g.fill();
    });
    g.globalAlpha = 1;
    dab(g, kit.spot, sweepX, q.cy, w * 2.3, w * 1.5, a * mix(0.62, 0.95, clamp((120 - w) / 100)));
    dab(g, kit.warm, mix(x, sweepX, 0.3), mix(y, q.cy, 0.3), 34, 22, 0.3 * a);
    const bar = Math.sin(t * 4.4);
    g.strokeStyle = 'rgba(255,240,196,' + (0.4 * a).toFixed(3) + ')';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(sweepX + bar * w * 0.8, q.cy - w * 0.5 * Math.sqrt(1 - bar * bar * 0.64));
    g.lineTo(sweepX + bar * w * 0.8, q.cy + w * 0.5 * Math.sqrt(1 - bar * bar * 0.64));
    g.stroke();
  }

  function guards(g, t, q) {
    // турели выходят из рамы, прицеливаются и держат лоток в клетке лучей
    if (t < 14.1) return 0;
    const nose = spin(turnOf(q.yaw, q.pitch, q.roll), ball(0, -0.09)),
      nx = q.X + q.s * R * 1.24 * nose[0],
      ny = q.Y - q.s * R * 1.24 * nose[1],
      breath = 0.93 + 0.07 * Math.sin(t * 1.3),
      list = [];
    TURRETS.forEach((u, i) => {
      const o = settle(t - u.open, 9, 17),
        e = settle(t - u.open - 0.16, 8, 19),
        on = span(t, u.on, u.on + 0.3);
      if (t < u.open) return;
      let aim = Math.atan2(u.hy - u.y, u.hx - u.x),
        hx = u.hx,
        hy = u.hy,
        dot = 0;
      if (u.shy) {
        const wrong = Math.atan2(ny - u.y, nx - u.x),
          fix = settle(t - 17.04, 6.4, 9),
          full = aim < 0 ? aim + TAU : aim;
        if (t < 19) {
          aim = mix(wrong, full, fix);
          if (t < 17.04) {
            hx = nx;
            hy = ny;
            dot = 1;
          } else {
            const c = Math.cos(aim),
              s = Math.sin(aim),
              k = Math.min(
                c < 0 ? (CASE[0] + 7 - u.x) / c : 1e9,
                c > 0 ? (CASE[2] - 7 - u.x) / c : 1e9,
                s < 0 ? (CASE[1] + 7 - u.y) / s : 1e9,
                s > 0 ? (CASE[3] - 7 - u.y) / s : 1e9,
              );
            hx = u.x + c * k;
            hy = u.y + s * k;
          }
        }
      }
      const swing = aim + (1 - settle(t - u.open - 0.2, 6, 15)) * (i % 2 ? 1.5 : -1.5);
      list.push({ u, i, o, e, on, aim, hx, hy, dot, swing, tx: u.x + 41 * Math.cos(aim), ty: u.y + 41 * Math.sin(aim) });
    });
    const lit = list.filter(b => b.on > 0 && !b.dot),
      ray = (ox, oy) => {
        g.beginPath();
        lit.forEach(b => {
          const k = soft(b.on);
          g.moveTo(b.tx + ox, b.ty + oy);
          g.lineTo(mix(b.tx, b.hx, k) + ox, mix(b.ty, b.hy, k) + oy);
        });
      };
    g.lineCap = 'round';
    ray(8, 6);
    g.strokeStyle = 'rgba(255,84,70,' + (0.15 * breath).toFixed(3) + ')';
    g.lineWidth = 1.4;
    g.stroke();
    ray(0, 0);
    g.strokeStyle = 'rgba(255,34,30,' + (0.17 * breath).toFixed(3) + ')';
    g.lineWidth = 7;
    g.stroke();
    g.strokeStyle = 'rgba(255,58,48,' + (0.46 * breath).toFixed(3) + ')';
    g.lineWidth = 2.5;
    g.stroke();
    g.strokeStyle = 'rgba(255,150,130,.96)';
    g.lineWidth = 1.1;
    g.stroke();
    list.forEach(b => {
      const k = soft(b.on),
        done = span(t, b.u.on + 0.24, b.u.on + 0.6);
      if (done > 0 && !b.dot) {
        // отражение на стекле
        const side = b.hx < CASE[0] + 20 || b.hx > CASE[2] - 20,
          dx = b.hx - b.tx,
          dy = b.hy - b.ty,
          l = Math.hypot(dx, dy),
          rx = side ? -dx / l : dx / l,
          ry = side ? dy / l : -dy / l,
          n = 92,
          p = g.createLinearGradient(b.hx, b.hy, b.hx + rx * n, b.hy + ry * n);
        p.addColorStop(0, 'rgba(255,96,80,' + (0.62 * done).toFixed(3) + ')');
        p.addColorStop(1, 'rgba(255,60,50,0)');
        g.strokeStyle = p;
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(b.hx, b.hy);
        g.lineTo(b.hx + rx * n, b.hy + ry * n);
        g.stroke();
        dab(g, kit.red, b.hx, b.hy, side ? 15 : 54, side ? 54 : 15, 0.8 * done * breath);
        dab(g, kit.red, b.hx, b.hy, 17, 17, 0.9 * done);
      }
      const w = Math.sin((clamp(b.o, 0, 1.12) * PI) / 2);
      g.setTransform(Math.max(0.05, w), 0, 0, 1, b.u.x, b.u.y);
      show(g, kit.base);
      if (b.e > 0.02) {
        const c = Math.cos(b.swing),
          s = Math.sin(b.swing),
          z = Math.max(0.12, b.e);
        g.setTransform(c * z, s * z, -s, c, b.u.x, b.u.y);
        show(g, kit.barrel);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (k > 0) dab(g, kit.red, b.tx, b.ty, 34, 34, 0.85 * k * breath);
      const hit = t - b.u.open - 0.2;
      if (hit > 0 && hit < 0.3) dab(g, kit.glint.c, b.u.x, b.u.y, 74, 74, 0.8 * Math.sin((hit / 0.3) * PI));
      if (b.dot && k > 0) list.nose = [b.tx, b.ty, mix(b.tx, nx, k), mix(b.ty, ny, k), k];
    });
    for (let i = 0; i < 26; i++) {
      const b = lit[i % 6];
      if (!b || b.dot || b.on < 1) continue;
      const s = (i * 0.137 + t * (0.012 + 0.004 * (i % 5))) % 1,
        y = Math.pow(Math.abs(Math.sin(t * (0.6 + i * 0.05) + i)), 2);
      dab(g, kit.red, mix(b.tx, b.hx, s), mix(b.ty, b.hy, s) + 1.4 * Math.sin(i + t), 9, 9, 0.55 * y);
    }
    return list.nose || 0;
  }

  function scene(g, t) {
    const q = read(t),
      alarm = soft(span(t, 15.7, 16.9)),
      bob = Math.cos(q.phase) * q.amp * 13 * q.s;
    q.X = q.x;
    q.Y = q.y + bob + (3 * Math.sin(t * 1.9) + 1.6 * Math.sin(t * 3.1 + 1)) * q.s;
    glassGlint(g, t);
    dust(g, t, q);
    if (alarm > 0) dab(g, kit.warm, TRAY[0], TRAY[1] - 6, 560, 330, 0.17 * alarm * (0.95 + 0.05 * Math.sin(t * 1.1))); // тёплый свет сокровища
    cone(g, q, t);
    const nose = guards(g, t, q);
    if (q.X - 200 * q.s < W && q.Y - 190 * q.s < H) {
      dab(g, kit.shade, q.X + 16 * q.s, q.Y + 26 * q.s, 250 * q.s, 240 * q.s, 0.34 * (1 - span(q.s, 1.2, 1.6)));
      robot(g, q, t, alarm);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (nose) {
      g.lineCap = 'round';
      [
        ['rgba(255,34,30,.17)', 7],
        ['rgba(255,58,48,.46)', 2.5],
        ['rgba(255,150,130,.96)', 1.1],
      ].forEach(([c, w]) => {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(nose[0], nose[1]);
        g.lineTo(nose[2], nose[3]);
        g.stroke();
      });
      dab(g, kit.red, nose[2], nose[3], 40 * q.s, 40 * q.s, nose[4]);
    }
    const wipe = t - 10.12;
    if (wipe > 0 && wipe < 0.7) dab(g, kit.glint.c, 1124, 262, 150, 150, Math.sin((wipe / 0.7) * PI)); // начищено до блеска
  }

  function draw(seconds) {
    const g = ctx;
    let t = +seconds;
    if (!g) return;
    if (!(t > 0)) t = 0;
    if (t > 3600) t = 3600;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, W, H);
    g.beginPath();
    g.rect(LEFT, 0, W - LEFT, H);
    g.clip();
    scene(g, t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(1500, 0, 100, 100);
    g.restore();
  }
  const wipeOut = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.restore();
  };
  function mount(canvas) {
    destroy();
    ctx = canvas.getContext('2d');
    kit = forge(ctx);
    wipeOut();
  }
  function destroy() {
    if (ctx) wipeOut();
    ctx = kit = null;
  }

  window.ZGuard = { mount, draw, destroy };
})();

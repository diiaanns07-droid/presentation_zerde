/*
 * ZLetter · 31 секунда волшебного полёта письма над игрушечной зимней Астаной
 *
 *   ZLetter.mount(canvas)   пустой canvas 1600 × 900 с контекстом 2d; сборка мира занимает около секунды,
 *                           поэтому монтировать лучше заранее, до показа
 *   ZLetter.draw(seconds)   кадр на секунду 0…31, в любом порядке
 *   ZLetter.destroy()       освободить кэши, после этого можно монтировать снова
 *
 * Кадр зависит только от seconds: своих часов, событий, звука и сети нет.
 * Мир (геометрия, тени, следы, карты света) собирается один раз в mount и живёт в кэш-холстах.
 * Объёмная сцена считается во внутреннем холсте WebGL2 и копируется в переданный canvas2d.
 * Если WebGL2 недоступен, тот же полёт рисуется упрощённо средствами самого canvas2d.
 *
 * Небо слева над горизонтом (x 3–52 %, y 12–53 %) оставлено тёмным под заголовок:
 * всё, что хотя бы раз попадает туда за полёт, отсеивается ещё при расстановке.
 */
(function () {
  'use strict';

  var END = 31;                                   // длина сцены, с
  var STAR_T = [6, 14, 22];                       // когда загораются золотые звёзды
  var LAUNCH = 2;                                 // старт самолётика
  var ZONE = { x0: 0.03, x1: 0.52, y0: 0.12, y1: 0.53 };   // место под заголовок, доли кадра

  /* ---------------------------------------------------------------- математика */
  var PI = Math.PI, TAU = PI * 2, RAD = PI / 180;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function part(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }
  function soft(k) { return k * k * (3 - 2 * k); }
  function ease(t, a, b) { return soft(part(t, a, b)); }
  function smoother(k) { return k * k * k * (k * (k * 6 - 15) + 10); }
  function outBack(k) { return 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); }
  function fract(x) { return x - Math.floor(x); }
  function hash(n) { return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453); }
  function rng(seed) {                            // повторяемая случайность: мир всегда одинаков
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var z = s; z = Math.imul(z ^ (z >>> 15), z | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
  }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function mad(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function mix3(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)]; }

  /* матрицы 4 × 4 по столбцам */
  function mat(x, y, z, p) { return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, p[0], p[1], p[2], 1]; }
  function mmul(a, b) {
    var o = new Array(16), i, j;
    for (i = 0; i < 4; i++) for (j = 0; j < 4; j++) o[i * 4 + j] = a[j] * b[i * 4] + a[4 + j] * b[i * 4 + 1] + a[8 + j] * b[i * 4 + 2] + a[12 + j] * b[i * 4 + 3];
    return o;
  }
  function trs(p, ry, s, rx, rz) {                // перенос, поворот вокруг y (затем x, z), масштаб
    var cy = Math.cos(ry || 0), sy = Math.sin(ry || 0), cx = Math.cos(rx || 0), sx = Math.sin(rx || 0), cz = Math.cos(rz || 0), sz = Math.sin(rz || 0), k = s == null ? 1 : s;
    var X = [cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz], Y = [-cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz], Z = [sy * cx, -sx, cy * cx];
    return mat(mul(X, k), mul(Y, k), mul(Z, k), p);
  }
  function tp(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; }
  function td(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2], m[1] * p[0] + m[5] * p[1] + m[9] * p[2], m[2] * p[0] + m[6] * p[1] + m[10] * p[2]]; }

  /* гладкая кривая через точки: непрерывны и скорость, и ускорение, поэтому камера не дёргается */
  function spline(ts, vs, v0, v1) {               // v0, v1: заданная скорость на концах (иначе свободные концы)
    var n = ts.length, a = new Array(n), b = new Array(n), c = new Array(n), d = new Array(n), m = new Array(n), i;
    for (i = 1; i < n - 1; i++) {
      var h0 = ts[i] - ts[i - 1], h1 = ts[i + 1] - ts[i];
      a[i] = h0; b[i] = 2 * (h0 + h1); c[i] = h1; d[i] = 6 * ((vs[i + 1] - vs[i]) / h1 - (vs[i] - vs[i - 1]) / h0);
    }
    var hA = ts[1] - ts[0], hB = ts[n - 1] - ts[n - 2];
    if (v0 != null) { b[0] = 2 * hA; c[0] = hA; d[0] = 6 * ((vs[1] - vs[0]) / hA - v0); } else { b[0] = 1; c[0] = 0; d[0] = 0; }
    if (v1 != null) { b[n - 1] = 2 * hB; a[n - 1] = hB; d[n - 1] = 6 * (v1 - (vs[n - 1] - vs[n - 2]) / hB); } else { b[n - 1] = 1; a[n - 1] = 0; d[n - 1] = 0; }
    for (i = 1; i < n; i++) { var w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
    m[n - 1] = d[n - 1] / b[n - 1];
    for (i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i];
    return function (t) {
      if (t <= ts[0]) return vs[0]; if (t >= ts[n - 1]) return vs[n - 1];
      var lo = 0, hi = n - 1; while (hi - lo > 1) { var q = (lo + hi) >> 1; if (ts[q] > t) hi = q; else lo = q; }
      var h = ts[hi] - ts[lo], A = (ts[hi] - t) / h, B = (t - ts[lo]) / h;
      return A * vs[lo] + B * vs[hi] + ((A * A * A - A) * m[lo] + (B * B * B - B) * m[hi]) * h * h / 6;
    };
  }
  function track(rows, col, v0, v1) { return spline(rows.map(function (r) { return r[0]; }), rows.map(function (r) { return r[col]; }), v0, v1); }

  /* шум на решётке */
  function noise2(x, y) {
    var ix = Math.floor(x), iy = Math.floor(y), fx = soft(x - ix), fy = soft(y - iy);
    function g(a, b) { return hash(a * 57.31 + b * 131.7); }
    return lerp(lerp(g(ix, iy), g(ix + 1, iy), fx), lerp(g(ix, iy + 1), g(ix + 1, iy + 1), fx), fy);
  }
  function fbm(x, y) { return noise2(x, y) * 0.55 + noise2(x * 2.1 + 7, y * 2.1 + 3) * 0.28 + noise2(x * 4.3 + 1, y * 4.3 + 9) * 0.17; }

  function hex(h) { return [(h >> 16) & 255, (h >> 8) & 255, h & 255]; }

  /* ================================================================ *
   *  Камера. Идёт по дуге вокруг города, город всегда справа, поэтому слева остаётся небо.
   *  t, азимут°, радиус, высота, поворот к центру°, горизонт (доля высоты кадра), угол зрения°, крен°
   * ================================================================ */
  var CAM = [
    [0.0, 0.0, 36.0, 4.25, 45, 0.590, 39, 0.0],
    [2.0, 0.6, 36.0, 4.35, 45, 0.590, 43, 0.0],
    [3.2, 7.5, 35.5, 4.9, 44, 0.575, 54, 2.0],
    [4.6, 24, 34.4, 6.2, 42, 0.570, 58, 4.5],
    [6.0, 43, 32.6, 7.8, 43, 0.580, 47, 2.0],
    [7.6, 63, 33.4, 5.0, 39.4, 0.566, 61, 5.0],
    [9.2, 85, 34.4, 3.8, 33.6, 0.565, 62, 3.0],
    [11.0, 111, 34.0, 4.9, 29.0, 0.570, 57, 3.5],
    [12.6, 134, 32.4, 8.6, 33.4, 0.580, 52, 3.0],
    [14.0, 152, 31.0, 12.4, 41, 0.590, 43, 1.0],
    [15.6, 173, 31.2, 12.0, 43, 0.580, 57, 5.5],
    [17.4, 199, 33.2, 6.4, 42, 0.566, 63, 5.0],
    [19.2, 227, 34.4, 4.2, 42, 0.565, 61, 3.0],
    [20.8, 249, 33.6, 6.4, 43, 0.575, 52, 2.5],
    [22.0, 263, 32.4, 8.6, 45, 0.585, 45, 1.0],
    [23.4, 274.5, 33.6, 7.4, 46, 0.578, 53, 1.5],
    [24.8, 280.5, 34.6, 6.0, 47, 0.575, 55, 0.5],
    [26.2, 285.6, 34.9, 5.0, 46.5, 0.578, 51, 0.5],
    [27.4, 297.2, 34.7, 4.0, 45, 0.585, 38, 0.0],
    [28.6, 304.4, 34.2, 3.6, 45, 0.590, 33.5, 0.0],
    [29.7, 305.7, 34.0, 3.5, 45, 0.590, 33.5, 0.0],
    [31.0, 306.7, 37.3, 3.35, 45, 0.585, 43, 0.0]
  ];
  var camF = [1, 2, 3, 4, 5, 6, 7].map(function (c) { return track(CAM, c, 0, 0); });
  var ASPECT = 16 / 9;

  function camera(t, flat) {                      // flat: без крена
    t = clamp(t, 0, END);
    var s = camF[0](t) * RAD, R = camF[1](t), h = camF[2](t), psi = camF[3](t) * RAD, hy = camF[4](t), th = Math.tan(camF[5](t) * RAD / 2), roll = flat ? 0 : camF[6](t) * RAD;
    var cs = Math.cos(s), ss = Math.sin(s), cp = Math.cos(psi), sp = Math.sin(psi);
    var dx = -ss * cp - cs * sp, dz = cs * cp - ss * sp;                           // взгляд: вдоль дуги и чуть внутрь
    var pitch = Math.atan((2 * hy - 1) * th), f = [dx * Math.cos(pitch), Math.sin(pitch), dz * Math.cos(pitch)];
    var r0 = [-dz, 0, dx], u0 = cross(r0, f), cr = Math.cos(roll), sr = Math.sin(roll);
    return { p: [R * cs, h, R * ss], f: f, r: mad(mul(r0, cr), u0, -sr), u: mad(mul(u0, cr), r0, sr), th: th, hy: hy, s: s };
  }
  function project(c, p) {                        // мир → доли кадра и глубина
    var d = sub(p, c.p), z = dot(d, c.f), k = 1 / (Math.max(1e-4, Math.abs(z)) * c.th);
    return [0.5 + 0.5 * dot(d, c.r) * k / ASPECT, 0.5 - 0.5 * dot(d, c.u) * k, z];
  }
  function unproject(c, sx, sy, z) {
    return add(c.p, add(mul(c.f, z), add(mul(c.r, (sx * 2 - 1) * z * c.th * ASPECT), mul(c.u, (1 - sy * 2) * z * c.th))));
  }

  /* ================================================================ *
   *  Три звезды и полёт письма. Точки заданы местом в кадре: t, x, y, глубина от камеры;
   *  между ними кривая идёт уже в пространстве мира.
   * ================================================================ */
  var STARS = [[6, 0.700, 0.262, 12.4], [14, 0.735, 0.275, 12.9], [22, 0.770, 0.262, 14.8]].map(function (s) { return unproject(camera(s[0]), s[1], s[2], s[3]); });
  function atStar(i) { var c = camera(STAR_T[i]); return mad(mad(STARS[i], c.f, -1.9), c.u, -0.42); }   // письмо проносится прямо перед звездой
  var TREE = { x: STARS[2][0], z: STARS[2][2] };  // главная ёлка стоит под третьей звездой
  var HEART_T0 = 23.35, HEART_T1 = 25.75, HEART_C = 25.1;
  var FLY = [];
  (function () {
    function S(rows) { rows.forEach(function (k) { FLY.push([k[0], unproject(camera(k[0]), k[1], k[2], k[3])]); }); }
    S([[2.0, 0.705, 0.470, 8.2], [2.4, 0.690, 0.395, 7.6], [2.85, 0.668, 0.300, 6.0], [3.3, 0.735, 0.400, 4.5], [3.75, 0.840, 0.580, 5.0], [4.25, 0.790, 0.560, 7.6], [4.8, 0.660, 0.520, 9.8], [5.4, 0.605, 0.395, 10.9]]);
    FLY.push([6, atStar(0)]);
    S([[6.5, 0.845, 0.285, 9.4], [7.0, 0.830, 0.500, 7.6], [7.5, 0.700, 0.680, 5.8], [8.05, 0.560, 0.740, 4.9], [8.6, 0.522, 0.716, 5.4], [9.2, 0.585, 0.650, 6.3], [9.9, 0.700, 0.600, 7.8], [10.6, 0.790, 0.550, 8.4], [11.25, 0.730, 0.610, 7.2], [11.9, 0.665, 0.600, 5.9], [12.5, 0.655, 0.500, 7.4], [13.2, 0.700, 0.425, 9.8]]);
    FLY.push([14, atStar(1)]);
    S([[14.42, 0.765, 0.160, 11.2], [14.8, 0.705, 0.105, 10.8], [15.15, 0.632, 0.170, 9.8], [15.5, 0.640, 0.335, 8.4], [15.95, 0.740, 0.540, 6.0], [16.4, 0.860, 0.660, 4.3], [16.85, 0.770, 0.735, 3.9], [17.35, 0.610, 0.735, 4.3], [17.9, 0.545, 0.700, 5.2], [18.6, 0.630, 0.620, 5.9], [19.3, 0.745, 0.555, 7.8], [19.85, 0.700, 0.540, 12.0]]);
    // виток вокруг ёлки: письмо поднимается спиралью к её звезде
    var c0 = camera(20.35), c1 = camera(22), a0 = Math.atan2(c0.p[2] - TREE.z, c0.p[0] - TREE.x) + 0.35, a1 = Math.atan2(c1.p[2] - TREE.z, c1.p[0] - TREE.x) + TAU, top = STARS[2][1], i, n = 8;
    while (a1 - a0 > TAU + 1.2) a1 -= TAU; while (a1 - a0 < TAU - 1.2) a1 += TAU;
    for (i = 0; i < n; i++) { var k = i / n, a = lerp(a0, a1, k), r = lerp(5.0, 2.3, Math.pow(k, 0.9)); FLY.push([lerp(20.35, 22, k), [TREE.x + Math.cos(a) * r, lerp(4.2, top - 0.5, Math.pow(k, 0.92)), TREE.z + Math.sin(a) * r]]); }
    FLY.push([22, atStar(2)]);
    S([[22.4, 0.668, 0.205, 11.8], [22.8, 0.628, 0.400, 11.6], [23.08, 0.690, 0.545, 12.2]]);
    // росчерк в небе: золотой след складывается в сердце, повёрнутое к зрителю
    var hc = camera(HEART_C), H = [], L = [0], m = 720, x, y; function hrt(a) { return [16 * Math.pow(Math.sin(a), 3) / 17, (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]; }
    for (i = 0; i <= m; i++) { H.push(hrt(PI + i / m * TAU)); if (i) { x = H[i][0] - H[i - 1][0]; y = H[i][1] - H[i - 1][1]; L.push(L[i - 1] + Math.sqrt(x * x + y * y)); } }
    for (i = 0, k = 0, n = 17; i < n; i++) { while (k < m && L[k] < L[m] * i / (n - 1)) k++; FLY.push([lerp(HEART_T0, HEART_T1, i / (n - 1)), unproject(hc, 0.768 + H[k][0] * 0.136, 0.290 - H[k][1] * 0.205, 12.4)]); }   // ровный шаг по длине, чтобы письмо не замирало
    S([[26.2, 0.690, 0.600, 10.6], [26.7, 0.655, 0.450, 8.7], [27.35, 0.738, 0.345, 9.0], [28.1, 0.735, 0.332, 7.9], [28.9, 0.732, 0.322, 7.5]]);
  })();
  var flyT = FLY.map(function (k) { return k[0]; });
  var flyX = [0, 1, 2].map(function (a) { return spline(flyT, FLY.map(function (k) { return k[1][a]; }), 0, 0); });
  var HOME = FLY[0][1];                           // конёк крыши, откуда письмо стартует

  function flyPos(t) { t = clamp(t, LAUNCH, 28.9); return [flyX[0](t), flyX[1](t), flyX[2](t)]; }

  /* ================================================================ *
   *  Сборщик геометрии: простые тела, из которых сложена диорама
   * ================================================================ */
  var M = { PLAIN: 0, GROUND: 1, TOWER: 2, GOLD: 3, GLASS: 4, TILE: 5, FIR: 6, BULB: 7, WOOD: 8, BRICK: 9, ICE: 10, PANE: 11, SNOW: 12, PAPER: 13, ENAMEL: 14, TENT: 15, STAR: 16, LATTICE: 17, STONE: 18 };

  function Mesh() {
    this.pos = []; this.nor = []; this.col = []; this.aux = []; this.uv = []; this.n = 0;
    this.parts = {}; this.idx = this.parts.all = [];
    this.m = trs([0, 0, 0]); this.c = [255, 255, 255]; this.mat = 0; this.p1 = 0; this.g = 0; this.p2 = 0;
    this.soft = null;                             // укрупнённые грани для запасного canvas2d
  }
  var MP = Mesh.prototype;
  MP.cell = function (x, z) {                     // куски мира 16 × 16, чтобы не рисовать то, что за спиной
    var k = Math.floor((x + 64) / 16) + ',' + Math.floor((z + 64) / 16);
    this.idx = this.parts[k] || (this.parts[k] = []); return this;
  };
  MP.at = function (m) { this.m = m; return this; };
  MP.ink = function (h, mat, p1, p2, g) { this.c = typeof h === 'number' ? hex(h) : h; this.mat = mat || 0; this.p1 = p1 || 0; this.p2 = p2 == null ? 255 : p2; this.g = g || 0; return this; };
  MP.v = function (p, n, u, w, ao) {
    var q = tp(this.m, p), r = norm(td(this.m, n));
    this.pos.push(q[0], q[1], q[2]); this.nor.push(r[0], r[1], r[2]);
    this.col.push(this.c[0], this.c[1], this.c[2], ao == null ? 255 : ao * 255); this.aux.push(this.mat, this.p1, this.g, this.p2); this.uv.push(u || 0, w || 0);
    return this.n++;
  };
  MP.t = function (a, b, c) { this.idx.push(a, b, c); };
  MP.tri = function (a, b, c, ao) { var n = norm(cross(sub(b, a), sub(c, a))); this.t(this.v(a, n, a[0], a[1], ao), this.v(b, n, b[0], b[1], ao), this.v(c, n, c[0], c[1], ao)); };
  MP.quad = function (a, b, c, d, u, w, ao0, ao1) {   // обход против часовой, a–b нижняя кромка
    var n = norm(cross(sub(b, a), sub(d, a))), U = u == null ? len(sub(b, a)) : u, W = w == null ? len(sub(d, a)) : w, x0 = ao0 == null ? 1 : ao0, x1 = ao1 == null ? 1 : ao1;
    var i = this.v(a, n, 0, 0, x0), j = this.v(b, n, U, 0, x0), k = this.v(c, n, U, W, x1), l = this.v(d, n, 0, W, x1);
    this.t(i, j, k); this.t(i, k, l);
  };
  /* коробка: x, z центр основания, y низ */
  MP.box = function (x, y, z, w, h, d, ao, skip) {
    var a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, f = y + h, o = ao == null ? 0.72 : ao;
    this.quad([a, y, e], [b, y, e], [b, f, e], [a, f, e], w, h, o, 1); this.quad([b, y, c], [a, y, c], [a, f, c], [b, f, c], w, h, o, 1);
    this.quad([b, y, e], [b, y, c], [b, f, c], [b, f, e], d, h, o, 1); this.quad([a, y, c], [a, y, e], [a, f, e], [a, f, c], d, h, o, 1);
    if (!skip) this.quad([a, f, e], [b, f, e], [b, f, c], [a, f, c], w, d);
    if (skip === 2) this.quad([a, y, c], [b, y, c], [b, y, e], [a, y, e], w, d);
  };
  /* тело вращения: profile [[r, y], …] снизу вверх */
  MP.lathe = function (profile, n, opt) {
    opt = opt || {}; var i, j, P = profile, rows = [], flat = opt.flat, ox = opt.x || 0, oy = opt.y || 0, oz = opt.z || 0, a0 = opt.a0 || 0, a1 = opt.a1 || TAU, ell = opt.ell || 1, lean = opt.lean;
    for (j = 0; j < P.length; j++) {
      var pa = P[Math.max(0, j - 1)], pb = P[Math.min(P.length - 1, j + 1)], tr = pb[0] - pa[0], ty = pb[1] - pa[1], row = [];
      for (i = 0; i <= n; i++) {
        var a = lerp(a0, a1, i / n), ca = Math.cos(a), sa = Math.sin(a), k = opt.wob ? opt.wob(a, j / (P.length - 1)) : 1, lx = lean ? lean(P[j][1]) : 0;
        row.push({ p: [ox + ca * P[j][0] * k + lx, oy + P[j][1], oz + sa * P[j][0] * k * ell], n: norm([ca * ty, -tr, sa * ty / ell]), u: i / n, w: j / (P.length - 1) });
      }
      rows.push(row);
    }
    var self = this, su = opt.su || 1, sw = opt.sw || 1;
    function put(q, nn) { return self.v(q.p, nn || q.n, q.u * su, q.w * sw, opt.ao ? opt.ao(q.w) : 1); }
    if (flat) for (j = 0; j < rows.length - 1; j++) for (i = 0; i < n; i++) {
      var A = rows[j][i], Bq = rows[j][i + 1], C = rows[j + 1][i + 1], D = rows[j + 1][i], nr = norm(cross(sub(D.p, Bq.p), sub(C.p, A.p))); if (dot(nr, A.n) < 0) nr = mul(nr, -1);
      var x = put(A, nr), y = put(Bq, nr), z = put(C, nr), w = put(D, nr); this.t(x, z, y); this.t(x, w, z);
    } else {
      var ids = rows.map(function (r) { return r.map(function (q) { return put(q); }); });
      for (j = 0; j < rows.length - 1; j++) for (i = 0; i < n; i++) { this.t(ids[j][i], ids[j + 1][i + 1], ids[j][i + 1]); this.t(ids[j][i], ids[j + 1][i], ids[j + 1][i + 1]); }
    }
  };
  MP.cyl = function (x, y, z, r0, r1, h, n, ao, cap) {
    this.lathe([[r0, 0], [r1, h]], n, { x: x, y: y, z: z, ao: function (w) { return lerp(ao == null ? 0.75 : ao, 1, w); } });
    if (cap !== 0 && r1 > 0.001) this.disc(x, y + h, z, r1, n);
  };
  MP.disc = function (x, y, z, r, n, r2) { var c = this.v([x, y, z], [0, 1, 0]), i, a, prev = null; for (i = 0; i <= n; i++) { a = -i / n * TAU; var k = this.v([x + Math.cos(a) * r, y, z + Math.sin(a) * (r2 || r)], [0, 1, 0]); if (prev != null) this.t(c, prev, k); prev = k; } };
  MP.ball = function (x, y, z, r, n, m, opt) { var p = [], j; for (j = 0; j <= m; j++) { var a = -PI / 2 + PI * j / m; p.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * ((opt && opt.sq) || 1)]); } opt = opt || {}; opt.x = x; opt.y = y; opt.z = z; this.lathe(p, n, opt); };
  /* трубка вдоль ломаной */
  MP.tube = function (pts, r, n, close) {
    var i, j, N = pts.length, rings = [], up = [0, 1, 0];
    for (i = 0; i < N; i++) {
      var a = pts[close ? (i - 1 + N) % N : Math.max(0, i - 1)], b = pts[close ? (i + 1) % N : Math.min(N - 1, i + 1)], f = norm(sub(b, a));
      var s = Math.abs(f[1]) > 0.95 ? norm(cross(f, [1, 0, 0])) : norm(cross(f, up)), u = cross(s, f), ring = [], rr = typeof r === 'function' ? r(i / (N - 1)) : r;
      for (j = 0; j < n; j++) { var q = j / n * TAU, d = add(mul(s, Math.cos(q)), mul(u, Math.sin(q))); ring.push(this.v(mad(pts[i], d, rr), d, j / n, i)); }
      rings.push(ring);
    }
    for (i = 0; i < (close ? N : N - 1); i++) for (j = 0; j < n; j++) { var A = rings[i], Bq = rings[(i + 1) % N], k = (j + 1) % n; this.t(A[j], A[k], Bq[k]); this.t(A[j], Bq[k], Bq[j]); }
  };
  /* выпуклая пластина по контуру (звезда, сердце): контур в плоскости xy, толщина и скос вдоль z */
  MP.plate = function (pts, depth, bulge, center) {
    var i, n = pts.length, c = center || [0, 0], self = this;
    [1, -1].forEach(function (s) {
      for (i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n], A = [a[0], a[1], s * depth / 2], Bq = [b[0], b[1], s * depth / 2], C = [c[0], c[1], s * (depth / 2 + bulge)];
        if (s > 0) self.tri(C, A, Bq); else self.tri(C, Bq, A);
      }
    });
    for (i = 0; i < n; i++) { var p = pts[i], q = pts[(i + 1) % n]; this.quad([p[0], p[1], -depth / 2], [q[0], q[1], -depth / 2], [q[0], q[1], depth / 2], [p[0], p[1], depth / 2]); }
  };
  function starPts(R, r, n, rot) { var o = [], i; for (i = 0; i < n * 2; i++) { var a = (rot || 0) + PI / 2 + i * PI / n, q = i % 2 ? r : R; o.push([Math.cos(a) * q, Math.sin(a) * q]); } return o; }
  function heartPts(s, n) { var o = [], i; for (i = 0; i < n; i++) { var a = -i / n * TAU + PI, x = 16 * Math.pow(Math.sin(a), 3), y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); o.push([x / 17 * s, (y + 2.5) / 17 * s]); } return o; }

  /* упаковка в буферы видеопамяти */
  MP.pack = function () {
    var n = this.n, ab = new ArrayBuffer(n * 32), f = new Float32Array(ab), u8 = new Uint8Array(ab), i8 = new Int8Array(ab), i, o, keys = Object.keys(this.parts), total = 0, self = this;
    for (i = 0; i < n; i++) {
      o = i * 8; f[o] = this.pos[i * 3]; f[o + 1] = this.pos[i * 3 + 1]; f[o + 2] = this.pos[i * 3 + 2];
      var b = i * 32 + 12; i8[b] = Math.round(this.nor[i * 3] * 127); i8[b + 1] = Math.round(this.nor[i * 3 + 1] * 127); i8[b + 2] = Math.round(this.nor[i * 3 + 2] * 127);
      u8[b + 4] = this.col[i * 4]; u8[b + 5] = this.col[i * 4 + 1]; u8[b + 6] = this.col[i * 4 + 2]; u8[b + 7] = clamp(this.col[i * 4 + 3], 0, 255);
      u8[b + 8] = this.aux[i * 4]; u8[b + 9] = this.aux[i * 4 + 1]; u8[b + 10] = this.aux[i * 4 + 2]; u8[b + 11] = this.aux[i * 4 + 3];
      f[o + 6] = this.uv[i * 2]; f[o + 7] = this.uv[i * 2 + 1];
    }
    keys.forEach(function (k) { total += self.parts[k].length; });
    var idx = new Uint32Array(total), at = 0, list = [];
    keys.forEach(function (k) {
      var a = self.parts[k], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], q, c; if (!a.length) return;
      idx.set(a, at);
      for (q = 0; q < a.length; q++) for (c = 0; c < 3; c++) { var p = self.pos[a[q] * 3 + c]; if (p < lo[c]) lo[c] = p; if (p > hi[c]) hi[c] = p; }
      var ctr = mul(add(lo, hi), 0.5); list.push({ off: at * 4, count: a.length, c: ctr, r: len(sub(hi, ctr)) }); at += a.length;
    });
    return { vb: ab, ib: idx, parts: list, tris: total / 3, verts: n };
  };

  /* ================================================================ *
   *  Мир: рельеф, карты света и следов, расстановка
   * ================================================================ */
  var SPAN = 48;                                  // карты света покрывают квадрат ±SPAN
  var HILL = { x: -19.6, z: 4.6, h: 11.4 };       // горнолыжная сопка

  function riverX(z) { return 1.2 + 2.3 * Math.sin(z * 0.13 + 0.4); }
  function river(x, z) {                          // 1 на льду, 0 на берегу
    if (z < 11) { var d = Math.sqrt((x - riverX(11)) * (x - riverX(11)) + (z - 11) * (z - 11)); return 1 - ease(d, 3.2, 4.2); }
    return 1 - ease(Math.abs(x - riverX(z)), 3.1, 4.1);
  }
  function hillAt(x, z) {
    var dx = (x - HILL.x) / 6.6, dz = (z - HILL.z) / (z > HILL.z ? 11.5 : 6.4), d = dx * dx + dz * dz;
    if (d > 7) return 0;
    return HILL.h * Math.exp(-Math.pow(d, 0.86) * 1.05) + (fbm(x * 0.42 + 3, z * 0.42 + 8) - 0.5) * 2.0 * Math.exp(-d * 0.7) * Math.min(1, d * 1.6);
  }
  function ground(x, z) {
    var r = Math.sqrt(x * x + z * z), y = (fbm(x * 0.09 + 11, z * 0.09 + 5) - 0.5) * 0.7 * ease(r, 18, 34) + hillAt(x, z);
    if (r > 44) y += (fbm(x * 0.045 + 31, z * 0.045 + 2) - 0.38) * 5.2 * ease(r, 44, 90);           // дальние холмы не выше камеры
    y -= 0.42 * river(x, z);
    return y;
  }

  /* ---- проверка: объект (x, z, радиус, верх) не заходит в зону заголовка и не стоит на пути камеры и письма ---- */
  var CHECK = [], ti;
  for (ti = 0; ti <= END; ti += 0.2) CHECK.push({ c: camera(ti), f: ti >= 1.9 && ti < 29 ? flyPos(ti) : null });
  function clearOf(x, z, rad, top, soft0) {
    for (var i = 0; i < CHECK.length; i++) {
      var c = CHECK[i].c, dx = x - c.p[0], dz = z - c.p[2], d = Math.sqrt(dx * dx + dz * dz);
      if (d < rad + 1.5 && top > c.p[1] - 0.9) return false;
      var f = CHECK[i].f; if (f && !soft0) { var ex = x - f[0], ez = z - f[2]; if (Math.sqrt(ex * ex + ez * ez) < rad + 1.0 && top > f[1] - 0.75) return false; }
      if (d < 9.5) { var nq = project(c, [x, top, z]), lim = i < 13 ? 9.4 : i > 136 ? 8.6 : 3.9, nw = rad / (Math.max(0.4, nq[2]) * c.th * ASPECT) * 0.5; if (nq[2] > 0.2 && nq[2] < lim && nq[0] > (lim > 4 ? 0.40 : -0.02) - nw && nq[0] < 1.02 + nw && nq[1] < (lim > 4 ? 0.93 : 0.80)) return false; }
      if (top > c.p[1] - 0.2) {
        var q = project(c, [x, top, z]); if (q[2] < 0.5) continue;
        var w = rad / (q[2] * c.th * ASPECT) * 0.5;
        if (q[0] + w > ZONE.x0 && q[0] - w < ZONE.x1 + 0.012 && q[1] < ZONE.y1 + 0.004) return false;
      }
    }
    return true;
  }

  /* ---- карты: тёплый свет по группам, затенение у земли ---- */
  var MAPN = 768, warmF = null, shadeF = null;
  function splat(arr, stride, ch, x, z, r, p) {
    var k = MAPN / (SPAN * 2), cx = (x + SPAN) * k, cz = (z + SPAN) * k, R = Math.ceil(r * k * 2.2), i, j;
    for (j = Math.max(0, Math.floor(cz - R)); j <= Math.min(MAPN - 1, cz + R); j++) for (i = Math.max(0, Math.floor(cx - R)); i <= Math.min(MAPN - 1, cx + R); i++) {
      var dx = (i - cx) / (r * k), dz = (j - cz) / (r * k), d = dx * dx + dz * dz; if (d < 4.8) arr[(j * MAPN + i) * stride + ch] += p * (Math.exp(-d * 1.6) * 0.75 + 0.25 / (1 + d * 5) * (1 - d / 4.8));
    }
  }
  var halos = [], smokes = [], CARDS = [];        // ореолы ламп, трубы, карточки построек для запасного рисования
  function card(kind, x, z, w, h, v, g) { CARDS.push([kind, x, ground(x, z), z, w, h, v || 0, g || 0]); }
  function warm(x, z, r, p, g) { splat(warmF, 4, g || 0, x, z, r, p); }
  function occl(x, z, r, p) { splat(shadeF, 1, 0, x, z, r, p); }
  function halo(x, y, z, s, hue, g, ph) { halos.push([x, y, z, s, hue || 0, g || 0, ph == null ? hash(x * 3.1 + z) : ph]); }

  /* ================================================================ *
   *  Игрушечные постройки
   * ================================================================ */
  var GOLDEN = 0xF2C15A, CREAM = 0xF4E8D2, SNOWY = 0xEAF2FF, DARK = 0x3A2A24;

  function bulb(b, x, y, z, r, hue, g) {          // лампочка-восьмигранник
    b.ink(0xFFD890, M.BULB, hue || 0, Math.floor(hash(x * 9.7 + y * 5.1 + z * 3.3) * 255), g);
    var X = [r, 0, 0], Y = [0, r * 1.25, 0], Z = [0, 0, r], c = [x, y, z], a = add(c, X), d = sub(c, X), e = add(c, Y), f = sub(c, Y), h = add(c, Z), i = sub(c, Z);
    b.tri(e, h, a); b.tri(e, d, h); b.tri(e, i, d); b.tri(e, a, i); b.tri(f, a, h); b.tri(f, h, d); b.tri(f, d, i); b.tri(f, i, a);
  }
  function snowPad(b, x, y, z, w, d, h) {         // шапка снега на плоском
    b.ink(SNOWY, M.SNOW); var i, n = 10, a = w / 2, c = d / 2, top = b.v([x, y + h, z], [0, 1, 0]), r1 = [], r2 = [];
    for (i = 0; i < n; i++) { var q = i / n * TAU, sx = Math.cos(q), sz = Math.sin(q), k = 1 / Math.max(Math.abs(sx), Math.abs(sz)), ks = lerp(1, k, 0.72); r1.push(b.v([x + sx * a * ks * 0.8, y + h * 0.86, z + sz * c * ks * 0.8], norm([sx * 0.45, 1, sz * 0.45]))); r2.push(b.v([x + sx * a * ks * 1.06, y - 0.01, z + sz * c * ks * 1.06], norm([sx, 0.25, sz]))); }
    for (i = 0; i < n; i++) { var j = (i + 1) % n; b.t(top, r1[j], r1[i]); b.t(r1[i], r1[j], r2[j]); b.t(r1[i], r2[j], r2[i]); }
  }
  function windowBox(b, x, y, z, w, h, side, shut, seed) {   // окно на стене, side: разворот наружу
    var keep = b.m; b.at(mmul(keep, trs([x, y, z], side)));
    b.ink(CREAM, M.PLAIN, 0, 0).box(0, -0.04, 0.02, w + 0.13, h + 0.1, 0.05, 1);
    b.ink(0xFFC36A, M.PANE, Math.floor(hash(seed) * 255), 0).quad([-w / 2, 0, 0.056], [w / 2, 0, 0.056], [w / 2, h, 0.056], [-w / 2, h, 0.056], 1, 1);
    b.ink(CREAM, M.PLAIN, 0, 0).quad([-0.018, 0, 0.066], [0.018, 0, 0.066], [0.018, h, 0.066], [-0.018, h, 0.066]); b.quad([-w / 2, h * 0.56, 0.066], [w / 2, h * 0.56, 0.066], [w / 2, h * 0.56 + 0.034, 0.066], [-w / 2, h * 0.56 + 0.034, 0.066]);
    b.ink(CREAM, M.PLAIN, 0, 0).box(0, -0.09, 0.07, w + 0.2, 0.05, 0.14, 1); b.ink(SNOWY, M.SNOW).box(0, -0.042, 0.075, w + 0.17, 0.045, 0.12, 1);
    if (shut) { b.ink(shut, M.WOOD, 0, 0); b.box(-w / 2 - 0.13, -0.01, 0.015, 0.13, h + 0.04, 0.035, 1); b.box(w / 2 + 0.13, -0.01, 0.015, 0.13, h + 0.04, 0.035, 1); }
    b.at(keep);
  }
  function snowRoof(b, w, run, rise, y0, seed, thick) {      // снежное одеяло на двух скатах с рваной нижней кромкой
    var side, i, j, nu = 14, nv = 5, L = Math.sqrt(run * run + rise * rise), n = [0, run / L, rise / L];
    b.ink(SNOWY, M.SNOW);
    for (side = -1; side <= 1; side += 2) {
      var ids = [], nn = [0, n[1], n[2] * side];
      for (i = 0; i <= nu; i++) {
        var u = i / nu, x = (u - 0.5) * w, edge = 0.66 + 0.24 * noise2(u * 5.3 + seed, seed * 1.7 + side) + (i === 0 || i === nu ? -0.02 : 0), row = [];
        for (j = 0; j <= nv + 1; j++) {
          var k = Math.min(1, j / nv) * edge, last = j === nv + 1, e = Math.min(1, j / nv), end = Math.min(1, Math.min(u, 1 - u) * 9 + 0.35), t = last ? 0.0 : thick * (1 - Math.pow(e, 5) * 0.55) * end * (0.86 + 0.3 * noise2(u * 7 + seed * 3, e * 3 + 5));
          var p = [x * (last ? 1.004 : 0.996), y0 + rise - rise * k + (j === 0 ? 0.035 : 0), side * (run * k)];
          p = mad(p, nn, t); if (last) p[1] -= 0.012;
          row.push(b.v(p, j === 0 ? [0, 1, 0] : last ? norm([0, -0.1, side]) : j === nv ? norm([0, 0.55, side]) : nn, u, k));
        }
        ids.push(row);
      }
      for (i = 0; i < nu; i++) for (j = 0; j <= nv; j++) { if (side > 0) { b.t(ids[i][j], ids[i + 1][j + 1], ids[i + 1][j]); b.t(ids[i][j], ids[i][j + 1], ids[i + 1][j + 1]); } else { b.t(ids[i][j], ids[i + 1][j], ids[i + 1][j + 1]); b.t(ids[i][j], ids[i + 1][j + 1], ids[i][j + 1]); } }
    }
  }
  function gable(b, w, d, h, rise, ov, wall, wallMat, roof, seed, full) {   // стены, фронтоны, черепица
    b.ink(0x6B5B58, M.STONE, 0, 90).box(0, -0.35, 0, w + 0.12, 0.5, d + 0.12, 0.5);
    b.ink(wall, wallMat, 0, 40).box(0, 0.1, 0, w, h - 0.1, d, 0.62, 1);
    var x; for (x = -1; x <= 1; x += 2) { var X = x * w / 2, a = [X, h, d / 2], c = [X, h, -d / 2], e = [X, h + rise * d / (d + ov * 2), 0]; if (x > 0) b.tri(a, c, e); else b.tri(c, a, e); }
    var run = d / 2 + ov, W2 = w / 2 + ov, drop = rise, y0 = h - rise * ov / run, th = 0.085, s;
    for (s = -1; s <= 1; s += 2) {
      b.ink(roof, M.TILE, 0, 30);
      var A = [-W2 * s, y0, run * s], B2 = [W2 * s, y0, run * s], C = [W2 * s, y0 + drop, 0], D = [-W2 * s, y0 + drop, 0];
      b.quad(A, B2, C, D, W2 * 2, Math.sqrt(run * run + drop * drop));
      b.ink(0x5B3A2A, M.WOOD, 0, 60); b.quad([A[0], A[1] - th, A[2]], [B2[0], B2[1] - th, B2[2]], B2, A); b.quad([A[0], A[1] - th, A[2]], A, D, [D[0], D[1] - th, D[2]]); b.quad(B2, [B2[0], B2[1] - th, B2[2]], [C[0], C[1] - th, C[2]], C);
      b.ink(0x3A2620, M.PLAIN, 0, 0); b.quad([B2[0], B2[1] - th, B2[2]], [A[0], A[1] - th, A[2]], [D[0], D[1] - th, D[2]], [C[0], C[1] - th, C[2]]);
      if (full) { b.ink(0xCFE4FF, M.ICE); for (x = 0; x < 9; x++) if (hash(seed * 13 + x * 3 + s) > 0.32) { var ix = (x / 8 - 0.5) * W2 * 1.9, il = 0.1 + 0.26 * hash(seed + x * 7 + s); b.lathe([[0.001, -il], [0.026, 0]], 4, { x: ix, y: y0 - 0.03, z: run * s * 0.985 }); } }
    }
    return { run: run, W2: W2, y0: y0 };
  }
  function chimney(b, x, y, z, s, seed, m) {
    b.ink(0x9A5040, M.BRICK, 0, 40).box(x, y, z, 0.32 * s, 0.86 * s, 0.32 * s, 0.8); b.ink(0x5D4A46, M.STONE, 0, 0).box(x, y + 0.84 * s, z, 0.4 * s, 0.07 * s, 0.4 * s, 1);
    b.ink(SNOWY, M.SNOW); b.box(x - 0.15 * s, y + 0.91 * s, z, 0.09 * s, 0.07 * s, 0.36 * s, 1); b.box(x + 0.15 * s, y + 0.91 * s, z, 0.09 * s, 0.07 * s, 0.36 * s, 1);
    var p = tp(m, [x, y + 0.95 * s, z]); smokes.push([p[0], p[1], p[2], 0.8 + 0.5 * hash(seed + 5), hash(seed * 3.3)]);
  }
  var WALLS = [0xD9A441, 0xC96A45, 0x3E7C86, 0xE7D3AE, 0x8E2F35, 0x4B6EA8, 0xB9744F, 0x6E8E6A], ROOFS = [0x8F3A33, 0x4A5F86, 0x6B4A3C, 0x2F6670, 0xA0522F], SHUT = [0x2F6E66, 0xA83A35, 0x2B4C7E, 0xE8D9B8, 0x7A3B2C];

  function house(b, x, z, ry, o) {
    o = o || {}; var seed = o.seed || hash(x * 7.7 + z * 3.1) * 100, w = o.w || lerp(2.3, 3.2, hash(seed + 1)), d = o.d || lerp(1.9, 2.4, hash(seed + 2)), h = o.h || lerp(1.1, 1.55, hash(seed + 3)), rise = o.rise || lerp(0.95, 1.25, hash(seed + 4)), ov = 0.26;
    var y = ground(x, z), m = trs([x, y, z], ry), wall = o.wall || WALLS[Math.floor(hash(seed + 6) * WALLS.length)], roof = o.roof || ROOFS[Math.floor(hash(seed + 7) * ROOFS.length)], sh = SHUT[Math.floor(hash(seed + 8) * SHUT.length)], i, s;
    card('house', x, z, w * 1.5, h + rise + 0.35, Math.floor(hash(seed + 6) * 4), hash(seed) > 0.5 ? 1 : 0);
    b.cell(x, z).at(m); var g = o.g || 0, R = gable(b, w, d, h, rise, ov, wall, hash(seed + 9) > 0.45 ? M.WOOD : M.PLAIN, roof, seed, true);
    snowRoof(b, R.W2 * 2, R.run, rise, R.y0 + 0.012, seed, 0.17);
    b.ink(CREAM, M.PLAIN, 0, 30); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c) { b.box(c[0] * w / 2, 0.1, c[1] * d / 2, 0.1, h - 0.12, 0.1, 0.7, 1); });
    var n = w > 2.75 ? 3 : 2, door = Math.floor(hash(seed + 10) * n);
    for (i = 0; i < n; i++) { var wx = ((i + 0.5) / n - 0.5) * w * 0.92; windowBox(b, wx, 0.42, -d / 2, 0.36, 0.46, PI, sh, seed + i); if (i !== door) windowBox(b, wx, 0.42, d / 2, 0.36, 0.46, 0, sh, seed + i + 9); else {
      b.ink(CREAM, M.PLAIN, 0, 0).box(wx, 0.05, d / 2 + 0.02, 0.52, 0.94, 0.06, 1); b.ink(o.door || 0xA32B2E, M.WOOD, 0, 0).box(wx, 0.05, d / 2 + 0.05, 0.4, 0.84, 0.05, 1); b.ink(GOLDEN, M.GOLD).ball(wx + 0.13, 0.45, d / 2 + 0.09, 0.028, 6, 4);
      b.ink(0x2F6B4F, M.FIR, 0, 0).tube([0, 1, 2, 3, 4, 5, 6, 7].map(function (k) { return [wx + Math.cos(k / 8 * TAU) * 0.12, 0.62 + Math.sin(k / 8 * TAU) * 0.12, d / 2 + 0.09]; }), 0.035, 5, true); b.ink(0xC8323F, M.ENAMEL).ball(wx, 0.5, d / 2 + 0.13, 0.03, 5, 4);
      b.ink(0x7A6A68, M.STONE, 0, 200).box(wx, -0.2, d / 2 + 0.2, 0.7, 0.27, 0.42, 0.7); b.ink(0x5B3A2A, M.WOOD, 0, 200); b.box(wx - 0.31, 0.05, d / 2 + 0.36, 0.05, 0.95, 0.05); b.box(wx + 0.31, 0.05, d / 2 + 0.36, 0.05, 0.95, 0.05);
      b.ink(roof, M.TILE, 0, 255); b.quad([wx - 0.42, 0.98, d / 2 + 0.46], [wx + 0.42, 0.98, d / 2 + 0.46], [wx + 0.42, 1.2, d / 2], [wx - 0.42, 1.2, d / 2]); b.ink(SNOWY, M.SNOW).quad([wx - 0.42, 1.03, d / 2 + 0.44], [wx + 0.42, 1.03, d / 2 + 0.44], [wx + 0.42, 1.27, d / 2 + 0.01], [wx - 0.42, 1.27, d / 2 + 0.01]);
      bulb(b, wx, 0.9, d / 2 + 0.3, 0.05, 0, 0); var q = tp(m, [wx, 0.8, d / 2 + 0.5]); halo(q[0], q[1], q[2], 0.55, 0, 0); warm(q[0], q[2], 1.6, 0.8, 0); } }
    for (s = -1; s <= 1; s += 2) { windowBox(b, s * w / 2, 0.42, 0, 0.4, 0.46, s * PI / 2, sh, seed + 20 + s); b.ink(CREAM, M.PLAIN, 0, 0); var keep = b.m; b.at(mmul(keep, trs([s * w / 2, h + rise * 0.3, 0], s * PI / 2))); b.lathe([[0.17, 0], [0.17, 0.05]], 10, { flat: false }); b.at(keep);
      b.at(mmul(keep, trs([s * (w / 2 + 0.02), h + rise * 0.3, 0], s * PI / 2, 1, PI / 2))); b.ink(CREAM, M.PLAIN, 0, 0); b.disc(0, 0, 0, 0.17, 10); b.ink(0xFFC36A, M.PANE, 120, 0); b.disc(0, 0.012, 0, 0.125, 10); b.at(keep); }
    b.at(m); chimney(b, (hash(seed + 11) - 0.5) * w * 0.5, h + rise * 0.55, (hash(seed + 12) > 0.5 ? 1 : -1) * d * 0.14, 1, seed, m);
    // гирлянда под карнизом
    var hue = Math.floor(hash(seed + 13) * 3); for (i = 0; i <= 15; i++) { var bx = (i / 15 - 0.5) * R.W2 * 1.96; bulb(b, bx, R.y0 - 0.06 - 0.035 * Math.abs(Math.sin(i * 1.05)), R.run - 0.0, 0.042, hue === 0 ? 0 : hue === 1 ? (i % 2 ? 0 : 1) : (i % 3), g); }
    for (s = -1; s <= 1; s += 2) for (i = 1; i < 8; i++) { var kk = i / 8; bulb(b, R.W2 * s * 1.012, R.y0 + rise * kk - 0.03, R.run * (1 - kk), 0.038, 0, g); bulb(b, R.W2 * s * 1.012, R.y0 + rise * kk - 0.03, -R.run * (1 - kk), 0.038, 0, g); }
    warm(x, z, Math.max(w, d) * 1.05, 0.55, 0); occl(x, z, Math.max(w, d) * 0.62, 0.9); var fr = tp(m, [0, 0, d / 2 + 0.9]); warm(fr[0], fr[2], 1.7, 0.5, 0); var bk = tp(m, [0, 0, -d / 2 - 0.8]); warm(bk[0], bk[2], 1.5, 0.4, 0);
    return { m: m, top: y + h + rise + 0.15, w: w, d: d };
  }
  function hut(b, x, z, ry, s) {                  // дальний домик: объём, снег, свет в окнах
    var y = ground(x, z), w = 2.4 * s, d = 2 * s, h = 1.2 * s, r = 1.05 * s, seed = hash(x + z * 3) * 50; card('house', x, z, w * 1.4, h + r + 0.05, Math.floor(seed) % 4, 0); b.cell(x, z).at(trs([x, y, z], ry));
    b.ink(WALLS[Math.floor(seed) % WALLS.length], M.PLAIN, 0, 30).box(0, -0.3, 0, w, h + 0.3, d, 0.6, 1); var X; for (X = -1; X <= 1; X += 2) { if (X > 0) b.tri([w / 2, h, d / 2], [w / 2, h, -d / 2], [w / 2, h + r * 0.9, 0]); else b.tri([-w / 2, h, -d / 2], [-w / 2, h, d / 2], [-w / 2, h + r * 0.9, 0]); }
    b.ink(SNOWY, M.SNOW); var e = d / 2 + 0.25, W2 = w / 2 + 0.22; for (X = -1; X <= 1; X += 2) { b.quad([-W2 * X, h - 0.15, e * X], [W2 * X, h - 0.15, e * X], [W2 * X, h + r, 0], [-W2 * X, h + r, 0]); b.quad([-W2 * X, h - 0.3, e * X], [W2 * X, h - 0.3, e * X], [W2 * X, h - 0.15, e * X], [-W2 * X, h - 0.15, e * X]); }
    b.ink(0xFFC36A, M.PANE, 200, 0); [-0.28, 0.28].forEach(function (k) { b.quad([k * w - 0.2, 0.35, d / 2 + 0.01], [k * w + 0.2, 0.35, d / 2 + 0.01], [k * w + 0.2, 0.85, d / 2 + 0.01], [k * w - 0.2, 0.85, d / 2 + 0.01], 1, 1); b.quad([k * w + 0.2, 0.35, -d / 2 - 0.01], [k * w - 0.2, 0.35, -d / 2 - 0.01], [k * w - 0.2, 0.85, -d / 2 - 0.01], [k * w + 0.2, 0.85, -d / 2 - 0.01], 1, 1); });
    b.ink(0x9A5040, M.BRICK, 0, 255).box(w * 0.2, h + r * 0.4, 0, 0.3, 0.8 * s, 0.3); warm(x, z, 2.6, 0.55, 0); occl(x, z, 1.7, 0.8); halo(x, y + 0.7, z, 0.7, 0, 0);
  }

  /* ели: ярусы с рваным краем, снег на лапах, у части звезда на макушке */
  function spruce(b, x, z, h, o) {
    o = o || {}; var y = ground(x, z) - 0.05, seed = hash(x * 5.3 + z * 9.1) * 100, tiers = o.tiers || (o.lod ? 3 : Math.max(4, Math.min(7, Math.round(h * 2.1)))), R = o.R || h * (0.27 + 0.05 * hash(seed)), n = o.n || (o.lod ? 6 : 9), j, i;
    b.cell(x, z).at(trs([x, y, z], seed, 1, (hash(seed + 1) - 0.5) * 0.05, (hash(seed + 2) - 0.5) * 0.05));
    if (h < 7) card(o.star ? 'firs' : 'fir', x, z, R * 2.15, h * 1.03 + (o.star ? 0.35 : 0), 0, o.g || 0);
    b.ink(0x5A3B28, M.WOOD, 0, 0).lathe([[h * 0.035, -0.2], [h * 0.028, h * 0.24]], 5);
    for (j = 0; j < tiers; j++) {
      var k = j / tiers, y0 = h * (0.13 + 0.8 * k), y1 = h * (0.13 + 0.8 * (j + 1.75) / tiers), r = R * Math.pow(1 - k, 0.86) + 0.03, off = hash(seed + j) * 3; y1 = Math.min(y1, h);
      var top = [0, y1, 0], ring = [], q;
      for (i = 0; i < n * 2; i++) { var a = off + i / (n * 2) * TAU, rr = r * (i % 2 ? 0.7 : 1) * (0.92 + 0.16 * hash(seed + j * 17 + i)), yy = y0 - (i % 2 ? -0.045 : 0.05) * h * 0.5; ring.push([Math.cos(a) * rr, yy, Math.sin(a) * rr]); }
      b.ink(o.tint || 0x1E4F46, M.FIR, 0, 0);
      var ti2 = [], ta = []; for (i = 0; i < n * 2; i++) { var dn = norm([ring[i][0], r * 0.9, ring[i][2]]); ti2.push(b.v(ring[i], dn, i % 2, 0, 0.75)); ta.push(b.v(top, dn, 0.5, 1, 1)); }   // u, v нужны шейдеру: снег ложится на концы лап
      for (i = 0; i < n * 2; i++) { q = (i + 1) % (n * 2); b.t(ti2[i], ta[i], ti2[q]); }
      if (!o.lod) { var un = b.v([0, y0 + (y1 - y0) * 0.22, 0], [0, -1, 0], 0, 0, 0.12), ub = ring.map(function (p) { return b.v(p, [0, -1, 0], 0, 0, 0.42); }); for (i = 0; i < n * 2; i++) b.t(un, ub[i], ub[(i + 1) % (n * 2)]); }
    }
    if (o.lights) for (i = 0; i < Math.round(h * 13); i++) { var kk = i / (h * 13), aa = i * 0.62 + seed, rad = R * Math.pow(1 - kk, 0.86) * 0.9 + 0.04; bulb(b, Math.cos(aa) * rad, h * (0.14 + 0.8 * kk), Math.sin(aa) * rad, 0.036, i % 5 === 0 ? 2 : i % 4 === 0 ? 1 : 0, o.g || 0); }
    if (o.star) { var km = b.m; b.at(mmul(km, trs([0, h * 1.02 + 0.12, 0], seed))); b.ink(0xFFD36A, M.STAR, 105, 0, o.g || 0).plate(starPts(0.24 * o.star, 0.105 * o.star, 5), 0.03, 0.05 * o.star); b.at(km); halo(x, y + h * 1.02 + 0.12, z, 0.62 * o.star, 0, o.g || 0); }
    occl(x, z, R * 1.1, 0.75); if (o.lights) warm(x, z, R * 2.0, 0.5, o.g || 0);
    return y + h;
  }

  /* ---- фигурные гирлянды: звезда, сердце, снежинка, колокольчик, ёлочка ---- */
  function figure(b, kind, s, hue, g) {
    b.ink(0xFFD890, M.BULB, hue, 40, g); var r = 0.034 * Math.max(0.8, s), i, P;
    function line(p, close) { b.ink(0x4C4C4C, M.BULB, hue, 40, g); b.tube(p.map(function (q) { return [q[0] * s, q[1] * s, 0]; }), r, 5, close); }
    if (kind === 0) { P = starPts(0.62, 0.27, 5); line(P, true); P = starPts(0.3, 0.13, 5); line(P, true); }
    else if (kind === 1) { P = heartPts(0.62, 26); line(P, true); line(heartPts(0.34, 20), true); }
    else if (kind === 2) for (i = 0; i < 6; i++) { var a = i * PI / 3 + PI / 6, c = Math.cos(a), d = Math.sin(a); line([[0, 0], [c * 0.62, d * 0.62]]); [0.32, 0.48].forEach(function (k) { [-1, 1].forEach(function (e) { var q = a + e * 0.85; line([[c * k, d * k], [c * k + Math.cos(q) * 0.17, d * k + Math.sin(q) * 0.17]]); }); }); }
    else if (kind === 3) { P = [[0, 0.60], [0.09, 0.50], [0.24, 0.34], [0.31, 0.05], [0.36, -0.22], [0.52, -0.40]]; line(P.concat(P.slice(1).reverse().map(function (q) { return [-q[0], q[1]]; })), true); line([[-0.33, -0.12], [0.33, -0.12]]); P = []; for (i = 0; i < 9; i++) P.push([Math.cos(i / 9 * TAU) * 0.09, -0.52 + Math.sin(i / 9 * TAU) * 0.09]); line(P, true); }
    else { line([[0, 0.62], [0.24, 0.25], [0.12, 0.25], [0.36, -0.1], [0.18, -0.1], [0.46, -0.46], [-0.46, -0.46], [-0.18, -0.1], [-0.36, -0.1], [-0.12, 0.25], [-0.24, 0.25]], true); line([[0, -0.46], [0, -0.62]]); }
  }
  function wire(b, p, q, sag, n, step, hue, g, r) {   // провод с лампочками
    var pts = [], i, L = len(sub(q, p)); for (i = 0; i <= n; i++) { var k = i / n, v = mix3(p, q, k); v[1] -= sag * 4 * k * (1 - k); pts.push(v); }
    b.ink(0x1A2233, M.PLAIN, 0, 0).tube(pts, 0.012, 3); var m = Math.max(2, Math.round(L / step));
    for (i = 0; i <= m; i++) { var kk = i / m, w = mix3(p, q, kk); w[1] -= sag * 4 * kk * (1 - kk) + 0.05; bulb(b, w[0], w[1], w[2], r || 0.045, hue === 9 ? i % 4 : hue, g); }
  }
  function lamp(b, x, z, h, g) {
    var y = ground(x, z); card('lamp', x, z, 0.55, h + 0.35); b.cell(x, z).at(trs([x, y, z])); b.ink(0x23324F, M.ENAMEL, 0, 90); b.lathe([[0.12, -0.1], [0.1, 0.12], [0.05, 0.2], [0.035, h - 0.25], [0.07, h - 0.2]], 7); b.lathe([[0.05, h - 0.2], [0.14, h + 0.12], [0.02, h + 0.3]], 6, { flat: true });
    b.ink(0xFFD890, M.BULB, 1, 60, g || 0).ball(0, h + 0.0, 0, 0.12, 7, 5); snowPad(b, 0, h + 0.14, 0, 0.32, 0.32, 0.1); halo(x, y + h, z, 1.15, 0, g || 0); warm(x, z, 2.3, 0.95, g || 0); occl(x, z, 0.25, 0.5);
  }

  /* ================================================================ *
   *  Узнаваемая Астана в игрушечном масштабе
   * ================================================================ */
  function ringPts(hw, hd, r, n) {                // скруглённый прямоугольник, 4·n точек
    var o = [], q, i; for (q = 0; q < 4; q++) for (i = 0; i < n; i++) { var a = q * PI / 2 + i / (n - 1 || 1) * PI / 2, sx = q === 0 || q === 3 ? 1 : -1, sz = q < 2 ? 1 : -1; o.push([sx * (hw - r) + Math.cos(a) * r, sz * (hd - r) + Math.sin(a) * r]); } return o;
  }
  function stack(b, levels, ring, mat, col, p1, topH) {   // башня из сечений: levels [y, смещение x, z, масштаб, поворот]
    var i, j, n = ring.length, per = [0], prev = null; for (i = 0; i < n; i++) per.push(per[i] + Math.sqrt(Math.pow(ring[(i + 1) % n][0] - ring[i][0], 2) + Math.pow(ring[(i + 1) % n][1] - ring[i][1], 2)));
    function P(L, i2) { var p = ring[i2 % n], c = Math.cos(L[4] || 0), s = Math.sin(L[4] || 0), k = L[3] == null ? 1 : L[3]; return [L[1] + (p[0] * c - p[1] * s) * k, L[0], L[2] + (p[0] * s + p[1] * c) * k]; }
    b.ink(col, mat, p1 || 0, 0);
    for (j = 0; j < levels.length - 1; j++) for (i = 0; i < n; i++) {
      var A = P(levels[j], i + 1), B2 = P(levels[j], i), C = P(levels[j + 1], i), D = P(levels[j + 1], i + 1), nr = norm(cross(sub(B2, A), sub(D, A))), a0 = j === 0 ? 0.6 : 1;
      var ia = b.v(A, nr, per[i + 1], levels[j][0], a0), ib = b.v(B2, nr, per[i], levels[j][0], a0), ic = b.v(C, nr, per[i], levels[j + 1][0], 1), id = b.v(D, nr, per[i + 1], levels[j + 1][0], 1); b.t(ia, ib, ic); b.t(ia, ic, id);
    }
    var T = levels[levels.length - 1]; b.ink(SNOWY, M.SNOW); var c0 = b.v([T[1], T[0] + (topH || 0.12), T[2]], [0, 1, 0]), ids = []; for (i = 0; i < n; i++) ids.push(b.v(P(T, i), [0, 1, 0])); for (i = 0; i < n; i++) b.t(c0, ids[(i + 1) % n], ids[i]);
  }
  function base(b, x, z, ry, r, p) { var y = ground(x, z); b.cell(x, z).at(trs([x, y, z], ry || 0)); occl(x, z, r, 0.9); if (p) warm(x, z, r * 1.5, p, 0); return y; }

  function baiterek(b, x, z) {                    // «Байтерек»: белое дерево с золотым шаром
    var y = base(b, x, z, 0, 2.6, 0.9), i, j, f; card('baiterek', x, z, 6.8, 15.4, 0, 1);
    b.ink(0xCBB9A8, M.STONE, 0, 200); b.lathe([[3.1, -0.4], [3.1, 0.25], [2.7, 0.25], [2.7, 0.5], [2.2, 0.5], [2.2, 0.8]], 28, { flat: true }); b.disc(0, 0.8, 0, 2.2, 28);
    b.ink(0x9FD8FF, M.GLASS, 150, 0).lathe([[0.62, 0.8], [0.5, 6], [0.62, 11.2]], 12, { su: 3.6, sw: 10 });
    function R(yy) { var k = yy / 12.4; return 1.32 - 0.62 * Math.sin(Math.min(1, k * 1.25) * PI * 0.5) + 1.75 * Math.pow(Math.max(0, (k - 0.62) / 0.38), 1.9); }
    b.ink(0xF7F4EE, M.LATTICE, 0, 60);
    for (f = -1; f <= 1; f += 2) for (i = 0; i < 12; i++) { var pts = []; for (j = 0; j <= 18; j++) { var k = j / 18, yy = 0.7 + k * 11.9, a = i / 12 * TAU + f * k * 1.15; pts.push([Math.cos(a) * R(yy), yy, Math.sin(a) * R(yy)]); } b.tube(pts, function (q) { return lerp(0.085, 0.05, q); }, 4); }
    [2.2, 4.4, 6.6, 8.6, 10.4, 11.7, 12.55].forEach(function (q) { var p = [], e; for (e = 0; e < 24; e++) p.push([Math.cos(e / 24 * TAU) * R(q), q, Math.sin(e / 24 * TAU) * R(q)]); b.tube(p, 0.045, 4, true); });
    b.ink(0xFFC24A, M.GOLD, 200, 0, 1).ball(0, 13.35, 0, 1.72, 30, 20, { su: 30, sw: 20 }); b.g = 0; b.ink(0xF7F4EE, M.LATTICE, 0, 0);
    for (i = 0; i < 12; i++) { var c = i / 12 * TAU, pp = []; for (j = 0; j <= 7; j++) { var e2 = -0.75 + j * 0.2; pp.push([Math.cos(c) * Math.cos(e2) * 1.84, 13.35 + Math.sin(e2) * 1.84, Math.sin(c) * Math.cos(e2) * 1.84]); } b.tube(pp, 0.04, 4); }
    halo(x, y + 13.35, z, 4.6, 0, 1); for (i = 0; i < 26; i++) { var q2 = i / 26 * TAU; bulb(b, Math.cos(q2) * 2.72, 0.62, Math.sin(q2) * 2.72, 0.07, 0, 0); }
    return y + 15.1;
  }
  function northernLights(b, x, z) {              // «Северное сияние»: три волны стекла
    card('waves', x, z, 10.5, 15.3); base(b, x, z, 0.5, 3.6, 0.6); var ring = ringPts(1.5, 0.95, 0.42, 4);
    [[-3.4, 0.4, 15.2, 0.0], [0, -0.3, 12.8, 1.3], [3.3, 0.5, 10.6, 2.4]].forEach(function (d, q) { var L = [], j; for (j = 0; j <= 22; j++) { var k = j / 22, h = d[2] * k; L.push([h, d[0] + Math.sin(k * 5.4 + d[3]) * 0.42, d[1] + Math.cos(k * 4.1 + d[3]) * 0.2, 1 - 0.1 * k, Math.sin(k * 3 + d[3]) * 0.08]); } stack(b, L, ring, M.TOWER, [0x2F8E8A, 0x2E7E96, 0x3A9A88][q], 30 + q * 9); });
  }
  function slab(b, x, z, ry, w, d, h, col, style, crown) {   // деловая башня
    card('slab', x, z, w * 1.25, h + (crown === 1 ? 2.4 : 0.2), crown); base(b, x, z, ry, Math.max(w, d) * 0.75, 0.5); var L = [[0, 0, 0, 1], [h * 0.82, 0, 0, 1], [h * 0.82, 0, 0, 0.86], [h, 0, 0, 0.8]]; if (crown === 1) L = [[0, 0, 0, 1], [h * 0.55, 0, 0, 1], [h * 0.55, 0, 0, 0.8], [h * 0.8, 0, 0, 0.8], [h * 0.8, 0, 0, 0.6], [h, 0, 0, 0.56]]; if (crown === 2) L = [[0, 0, 0, 1], [h * 0.3, 0, 0, 0.93], [h * 0.6, 0, 0, 0.93], [h, 0, 0, 1.06]];
    stack(b, L, ringPts(w / 2, d / 2, 0.12, 2), M.TOWER, col, style); if (crown === 1) { b.ink(GOLDEN, M.GOLD, 60, 0).lathe([[0.09, h], [0.05, h + 1.4], [0.005, h + 2.6]], 6); }
  }
  function triumph(b, x, z, ry) {                 // «Триумф Астаны»: высотка со шпилем
    card('triumph', x, z, 7.2, 15.8); base(b, x, z, ry, 3.4, 0.9); var col = 0xD9BE95, i;
    function tier(w, y, h, sty) { stack(b, [[y, 0, 0, 1], [y + h, 0, 0, 1]], ringPts(w / 2, w / 2, 0.1, 2), M.TOWER, col, sty); b.ink(0xF3E3C6, M.STONE, 0, 220).box(0, y + h - 0.02, 0, w + 0.22, 0.2, w + 0.22, 1); snowPad(b, 0, y + h + 0.18, 0, w + 0.1, w + 0.1, 0.12); }
    tier(5.0, 0, 2.6, 90); tier(3.5, 2.7, 3.2, 90); tier(2.5, 6.0, 2.6, 90); tier(1.7, 8.7, 1.8, 90);
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (c) { [[2.15, 2.7, 0.9, 1.5], [1.45, 6.0, 0.62, 1.2], [1.0, 8.7, 0.42, 0.9]].forEach(function (t) { b.at(mmul(trs([x, ground(x, z), z], ry), trs([c[0] * t[0], t[1], c[1] * t[0]]))); b.ink(0xF3E3C6, M.STONE, 0, 90).box(0, 0, 0, t[2], t[3], t[2], 0.8, 1); b.ink(0x2F8A78, M.ENAMEL, 0, 150).lathe([[t[2] * 0.74, t[3]], [t[2] * 0.3, t[3] + t[2]], [0.004, t[3] + t[2] * 2.4]], 4, { a0: PI / 4, a1: PI / 4 + TAU, flat: true }); }); });
    b.at(trs([x, ground(x, z), z], ry)); b.ink(0x2F8A78, M.ENAMEL, 0, 120).lathe([[0.95, 10.6], [0.62, 11.2], [0.3, 12.2], [0.16, 13]], 8, { flat: true }); b.ink(GOLDEN, M.GOLD, 120, 0).lathe([[0.15, 13], [0.07, 14], [0.02, 15.2]], 7); b.ink(0xFFD36A, M.GOLD, 230, 0).plate(starPts(0.42, 0.18, 5).map(function (p) { return [p[0], p[1] + 15.4]; }), 0.05, 0.08, [0, 15.4]); halo(x, ground(x, z) + 15.4, z, 1.6, 0, 0);
    for (i = 0; i < 28; i++) { var s = i % 7 / 6 - 0.5, f = Math.floor(i / 7), w = 2.62; bulb(b, f === 0 ? s * 2 * w : f === 1 ? w : f === 2 ? -s * 2 * w : -w, 2.72, f === 0 ? w : f === 1 ? -s * 2 * w : f === 2 ? -w : s * 2 * w, 0.06, 0, 0); }
  }
  function akOrda(b, x, z, ry) {                  // «Ак Орда»: белый дворец под синим куполом
    card('akorda', x, z, 10.4, 10.2); base(b, x, z, ry, 5.0, 1.2); var i; b.ink(0xE9E4DA, M.STONE, 0, 200).box(0, -0.4, 0, 10.4, 0.75, 5.4, 0.5);
    stack(b, [[0.3, 0, 0, 1], [2.7, 0, 0, 1]], ringPts(4.5, 1.9, 0.08, 2), M.TOWER, 0xF3EDE2, 120); b.ink(0xF7F2E8, M.STONE, 0, 230).box(0, 2.7, 0, 9.4, 0.28, 4.2, 1); snowPad(b, 0, 2.97, 0, 9.2, 4.1, 0.12);
    b.ink(0xFBF7EF, M.STONE, 0, 0); for (i = 0; i < 15; i++) { var cx = (i / 14 - 0.5) * 8.8; b.lathe([[0.15, 0.35], [0.11, 0.5], [0.1, 2.5], [0.16, 2.7]], 7, { x: cx, z: 2.12 }); b.lathe([[0.15, 0.35], [0.11, 0.5], [0.1, 2.5], [0.16, 2.7]], 7, { x: cx, z: -2.12 }); }
    stack(b, [[3.0, 0, 0, 1], [4.5, 0, 0, 1]], ringPts(2.3, 1.45, 0.08, 2), M.TOWER, 0xF3EDE2, 120); b.ink(0xF7F2E8, M.STONE, 0, 230).box(0, 4.5, 0, 4.9, 0.2, 3.2, 1);
    b.ink(0xFBF7EF, M.STONE, 0, 0).lathe([[1.25, 4.7], [1.25, 5.5], [1.36, 5.55]], 20); b.ink(0x2F77C9, M.ENAMEL, 60, 90).lathe([[1.32, 5.55], [1.36, 6.0], [1.16, 6.7], [0.72, 7.25], [0.25, 7.5]], 24);
    b.ink(GOLDEN, M.GOLD, 90, 0); for (i = 0; i < 12; i++) { var a = i / 12 * TAU, c = Math.cos(a), s = Math.sin(a); b.tube([[1.34, 5.55], [1.39, 6.0], [1.19, 6.72], [0.75, 7.28], [0.25, 7.52]].map(function (p) { return [c * p[0], p[1], s * p[0]]; }), 0.035, 4); }
    b.lathe([[0.27, 7.48], [0.2, 7.8], [0.06, 8.0], [0.05, 9.2], [0.005, 10.2]], 8); b.ball(0, 9.1, 0, 0.17, 8, 6); halo(x, ground(x, z) + 6.4, z, 2.4, 0, 0);
    for (i = 0; i < 20; i++) { warm(x + Math.cos(-ry) * (i / 19 - 0.5) * 8.5 + Math.sin(ry) * 2.6, z + Math.sin(-ry) * (i / 19 - 0.5) * 8.5 + Math.cos(ry) * 2.6, 1.3, 0.35, 0); }
  }
  function pyramid(b, x, z, ry) {                 // Дворец мира и согласия
    card('pyramid', x, z, 11.4, 7.6); base(b, x, z, ry, 4.4, 0.7); var H = 7.2, S = 4.1, lv = 5, s, j, i; b.ink(0xBFB4A6, M.STONE, 0, 220).box(0, -0.4, 0, 9.2, 0.7, 9.2, 0.5);
    for (s = 0; s < 4; s++) {
      var keep = b.m; b.at(mmul(keep, trs([0, 0.3, 0], s * PI / 2)));
      for (j = 0; j < lv; j++) {
        var k0 = j / lv, k1 = (j + 1) / lv, w0 = S * (1 - k0), w1 = S * (1 - k1), n = lv - j;
        for (i = 0; i < n; i++) { var a = [-w0 + 2 * w0 * i / n, H * k0, w0], c = [-w0 + 2 * w0 * (i + 1) / n, H * k0, w0], t = [(a[0] + c[0]) / 2, H * k1, w1]; b.ink(j > 2 ? 0xFFD07A : (i + j) % 2 ? 0xC9BEB0 : 0xD9D0C4, j > 2 ? M.GLASS : M.STONE, j > 2 ? 230 : 0, 50); b.tri(a, c, t, 0.94); if (i < n - 1) { var t2 = [(a[0] + c[0]) / 2 + 2 * w0 / n, H * k1, w1]; b.ink(j > 2 ? 0xFFC45A : 0xB4A898, j > 2 ? M.GLASS : M.STONE, j > 2 ? 220 : 0, 40); b.tri(c, t2, t, 0.9); } }
        b.ink(0xEFE3CF, M.LATTICE, 0, 60); b.tube([[-w0, H * k0, w0 + 0.03], [w0, H * k0, w0 + 0.03]], 0.05, 4);
      }
      b.tube([[S, 0, S], [0, H, 0]], 0.075, 5); for (i = 1; i < lv; i++) { var u = -S + 2 * S * i / lv; b.tube([[u, 0, S + 0.02], [u + (S - u) * 0.5, H * (S - u) / (2 * S), S - S * (S - u) / (2 * S) + 0.02]], 0.03, 3); b.tube([[-u, 0, S + 0.02], [-u - (S - u) * 0.5, H * (S - u) / (2 * S), S - S * (S - u) / (2 * S) + 0.02]], 0.03, 3); }
      for (i = 1; i < 15; i++) { var e3 = i / 15; bulb(b, S * (1 - e3) + 0.05, H * e3 + 0.05, S * (1 - e3) + 0.05, 0.062, 0, 2); bulb(b, (e3 * 2 - 1) * S, 0.05, S + 0.08, 0.055, i % 3 ? 0 : 1, 2); }
      b.at(keep);
    }
    halo(x, ground(x, z) + 6.6, z, 2.6, 0, 0); for (i = 0; i < 4; i++) warm(x + Math.cos(i * PI / 2 - ry) * 5, z + Math.sin(i * PI / 2 - ry) * 5, 2.6, 0.7, 2);
  }
  function nurAlem(b, x, z) {                     // «Нур Алем»: стеклянный шар
    card('sphere', x, z, 8.4, 7.3); base(b, x, z, 0.4, 3.4, 0.9); var R = 3.3, i, j; b.ink(0x8FB9DD, M.STONE, 0, 220).lathe([[4.2, -0.3], [4.2, 0.2], [3.0, 0.5], [1.9, 1.0]], 26); b.ink(0x5FA8E8, M.GLASS, 120, 40).ball(0, 3.9, 0, R, 26, 16, { su: 26, sw: 16 });
    b.ink(0xDCEBFA, M.LATTICE, 0, 0); for (i = 0; i < 13; i++) { var a = i / 13 * PI, p = []; for (j = 0; j < 28; j++) { var q = j / 28 * TAU; p.push([Math.cos(q) * Math.cos(a) * (R + 0.02), 3.9 + Math.sin(q) * (R + 0.02), Math.cos(q) * Math.sin(a) * (R + 0.02)]); } b.tube(p, 0.03, 3, true); }
    for (i = 1; i < 9; i++) { var la = -PI / 2 + i / 9 * PI, pp = []; for (j = 0; j < 28; j++) { var q3 = j / 28 * TAU; pp.push([Math.cos(q3) * Math.cos(la) * (R + 0.02), 3.9 + Math.sin(la) * (R + 0.02), Math.sin(q3) * Math.cos(la) * (R + 0.02)]); } b.tube(pp, 0.03, 3, true); }
    halo(x, ground(x, z) + 3.9, z, 6, 4, 0);
  }
  function khanShatyr(b, x, z, ry, sc) {          // «Хан Шатыр»: светящийся шатёр
    card('khan', x, z, 13.6 * sc, 14.4 * sc); var y = base(b, x, z, ry, 6.0 * sc, 1.3), H = 10.4, i, j; function lean(h) { return -1.9 * Math.pow(h / H, 1.4); } function rad(h) { var k = h / H; return 6.3 * Math.pow(1 - k, 1.75) + 0.14; }
    b.at(trs([x, y, z], ry, sc)); b.ink(0xC9B9A2, M.STONE, 0, 220).lathe([[6.9, -0.4], [6.9, 0.5], [6.4, 0.75]], 36, { ell: 0.82, flat: true });
    var P = []; for (j = 0; j <= 18; j++) { var h = H * Math.pow(j / 18, 0.9); P.push([rad(h), 0.6 + h]); }
    b.ink(0xFFE0A6, M.TENT, 0, 30).lathe(P, 48, { ell: 0.82, lean: function (yy) { return lean(yy - 0.6); }, su: 24, sw: 9, wob: function (a, k) { return 1 + 0.035 * Math.abs(Math.sin(a * 12)) * (1 - k); } });
    b.ink(0xF4F0E8, M.LATTICE, 0, 0); for (i = 0; i < 24; i++) { var a = (i + 0.5) / 24 * TAU, p = []; for (j = 0; j <= 16; j++) { var hh = H * Math.pow(j / 16, 0.9), r = rad(hh) * 1.045 + 0.02; p.push([Math.cos(a) * r + lean(hh), 0.6 + hh, Math.sin(a) * r * 0.82]); } b.tube(p, 0.04, 3); }
    for (i = 0; i < 24; i++) { var a3 = (i + 0.5) / 24 * TAU; for (j = 0; j < 11; j++) { var h3 = H * Math.pow((j + 0.4) / 11.5, 0.85), r3 = rad(h3) * 1.045 + 0.07; bulb(b, Math.cos(a3) * r3 + lean(h3), 0.6 + h3, Math.sin(a3) * r3 * 0.82, 0.062, (i + j) % 4 === 0 ? 1 : 0, 2); } } b.ink(0xF4F0E8, M.LATTICE, 0, 0);
    b.tube([[lean(H), H + 0.4, 0], [lean(H) - 0.65, H + 3.4, 0]], function (k) { return lerp(0.13, 0.03, k); }, 6); var tpK = tp(b.m, [lean(H), H + 1, 0]); halo(tpK[0], tpK[1], tpK[2], 2.4, 0, 0); halo(x, y + 3.0, z, 8, 0, 0);
    for (i = 0; i < 44; i++) { var c = i / 44 * TAU; bulb(b, Math.cos(c) * 6.75, 0.62, Math.sin(c) * 6.75 * 0.82, 0.075, 0, 0); }
  }
  function stall(b, x, z, ry, k) {                // ярмарочная лавка: полосатый навес, тёплый прилавок
    card('stall', x, z, 2.7, 2.3, k % 3); var y = ground(x, z), m = trs([x, y, z], ry), i, s, A = [0xC4232F, 0x2E6FC0, 0x2F8A62][k % 3]; b.cell(x, z).at(m);
    b.ink(0x9A5E36, M.WOOD, 0, 60).box(0, -0.2, 0.42, 1.9, 0.95, 0.16, 0.6); b.ink(0xF4E8D2, M.PLAIN, 0, 255).box(0, 0.74, 0.44, 2.0, 0.06, 0.34, 1); b.ink(0x7C4A2C, M.WOOD, 0, 60); b.box(0, -0.2, -0.62, 1.9, 1.75, 0.08, 0.6); b.box(-0.93, -0.2, -0.1, 0.07, 1.75, 1.1, 0.6); b.box(0.93, -0.2, -0.1, 0.07, 1.75, 1.1, 0.6);
    b.ink(0xFFC36A, M.PANE, 200 + k * 9, 0).quad([-0.85, 0.72, -0.57], [0.85, 0.72, -0.57], [0.85, 1.42, -0.57], [-0.85, 1.42, -0.57], 1, 1);
    for (i = 0; i < 9; i++) b.ink([0xE8323C, 0xF2C15A, 0x57A86B, 0xF4E8D2][(i + k) % 4], M.ENAMEL, 0, 0).ball((i / 8 - 0.5) * 1.6, 0.86, 0.44 + 0.07 * (i % 2), 0.08, 7, 5);
    for (s = -1; s <= 1; s += 2) for (i = 0; i < 8; i++) { var x0 = (i / 8 - 0.5) * 2.3, x1 = x0 + 2.3 / 8, d = s * 0.98; b.ink(i % 2 ? 0xF4E8D2 : A, M.PLAIN, 0, 40); if (s > 0) { b.quad([x0, 1.42, d], [x1, 1.42, d], [x1, 2.08, 0], [x0, 2.08, 0]); b.quad([x0, 1.22, d + 0.02], [x1, 1.22, d + 0.02], [x1, 1.42, d], [x0, 1.42, d]); } else { b.quad([x1, 1.42, d], [x0, 1.42, d], [x0, 2.08, 0], [x1, 2.08, 0]); b.quad([x1, 1.22, d - 0.02], [x0, 1.22, d - 0.02], [x0, 1.42, d], [x1, 1.42, d]); } }
    snowPad(b, 0, 1.98, 0, 2.3, 0.85, 0.17); for (i = 0; i <= 10; i++) { bulb(b, (i / 10 - 0.5) * 2.3, 1.18 - 0.05 * Math.abs(Math.sin(i * 1.6)), 1.02, 0.05, i % 3 ? 0 : 1, 0); }
    var q = tp(m, [0, 1, 0.9]); warm(q[0], q[2], 2.2, 1.3, 0); halo(q[0], q[1], q[2], 1.3, 0, 0); occl(x, z, 1.1, 0.8); b.at(trs([0, 0, 0]));
  }
  function grandTree(b, x, z, h, g, crown) {      // большая ёлка: ярусы, гирлянды, шары, десятки звёзд; g: какая звезда её зажигает
    card('tree', x, z, h * 0.68, h * 1.03, 0, g); var R = h * 0.30, big = h > 9.8, m = trs([x, ground(x, z), z], 0), i, k, a, r, q; spruce(b, x, z, h, { tint: 0x1B5548, tiers: big ? 13 : 10, n: big ? 15 : 12, R: R }); b.at(m).cell(x, z);
    function rad(k) { return R * Math.pow(1 - k, 0.88); }
    var N = big ? 520 : 340; for (i = 0; i < N; i++) { k = Math.pow(i / N, 0.92); a = i * (big ? 0.205 : 0.262); r = rad(k) + 0.06; bulb(b, Math.cos(a) * r, h * (0.1 + 0.86 * k) + 0.05 * Math.sin(a * 3), Math.sin(a) * r, big ? 0.072 : 0.062, i % 7 === 0 ? 2 : i % 5 === 0 ? 3 : i % 3 === 0 ? 1 : 0, i % 4 === 0 ? 0 : g); }
    N = big ? 64 : 40; for (i = 0; i < N; i++) { k = Math.pow(i / N, 0.9); a = i * 2.4; r = rad(k) + 0.17; b.at(mmul(m, mmul(trs([Math.cos(a) * r, h * (0.11 + 0.8 * k), Math.sin(a) * r], PI / 2 - a), trs([0, 0, 0], 0, 1, -0.2)))); b.ink(0xFFD36A, M.STAR, 170, 0, i % 3 ? g : 0).plate(starPts((big ? 0.36 : 0.25) * (1 - 0.35 * k), (big ? 0.155 : 0.108) * (1 - 0.35 * k), 5, i), 0.035, 0.07); }
    b.at(m); N = big ? 110 : 70; for (i = 0; i < N; i++) { q = Math.pow(i / N, 0.9); a = i * 1.37 + 0.6; r = rad(q) + 0.09; b.ink([0xC92F3B, 0xF0BC4E, 0x3E6FC4, 0xE9E3D6][i % 4], i % 4 === 1 ? M.GOLD : M.ENAMEL, 26, 0).ball(Math.cos(a) * r, h * (0.1 + 0.82 * q), Math.sin(a) * r, (big ? 0.165 : 0.115) - 0.05 * q, 9, 7); }
    // подарки у подножия
    var GIFT = [0xC92F3B, 0x2E6FC0, 0xF4E8D2, 0x2F8A62, 0x7A3FA0], n = big ? 11 : 7; for (i = 0; i < n; i++) { a = i / n * TAU + 0.3; r = R * 0.98 + 0.5 * hash(i * 3 + h); var w = 0.42 + 0.3 * hash(i * 7), e = 0.3 + 0.35 * hash(i * 11); b.at(mmul(m, trs([Math.cos(a) * r, 0, Math.sin(a) * r], a * 3 + i))); b.ink(GIFT[i % 5], M.ENAMEL, 0, 60).box(0, -0.1, 0, w, e + 0.1, w * 0.9, 0.7, 1); b.ink(GOLDEN, M.GOLD, 40, 0); b.box(0, -0.09, 0, w * 1.02, e + 0.105, 0.09, 1, 1); b.box(0, -0.09, 0, 0.09, e + 0.105, w * 0.92, 1, 1); b.ball(-0.07, e + 0.05, 0, 0.07, 7, 5); b.ball(0.07, e + 0.05, 0, 0.07, 7, 5); }
    if (crown) { b.at(mmul(m, trs([0, h + 0.5, 0], -0.9))); b.ink(0xFFD36A, M.STAR, 200, 0, 0).plate(starPts(0.78, 0.33, 5), 0.1, 0.17); halo(x, ground(x, z) + h + 0.5, z, 3.0, 0, 0); }
    else { b.at(m); b.ink(GOLDEN, M.GOLD, 60, 0).lathe([[0.10, h - 0.5], [0.06, h - 0.1], [0.02, h + 0.55]], 7); }
    warm(x, z, R * 1.5, 1.5, 0); if (g) warm(x, z, R * 2.3, 2.2, g); occl(x, z, R * 1.05, 0.8); b.at(trs([0, 0, 0]));
  }
  function snowman(b, x, z, ry, s) {
    var y = ground(x, z); card('man', x, z, 1.15 * (s || 1), 1.55 * (s || 1)); b.cell(x, z).at(trs([x, y, z], ry, s || 1)); b.ink(SNOWY, M.SNOW); b.ball(0, 0.26, 0, 0.36, 14, 10); b.ball(0, 0.74, 0, 0.26, 13, 9); b.ball(0, 1.10, 0, 0.185, 12, 9);
    b.ink(0xE8792B, M.PLAIN, 0, 0).tube([[0, 1.10, 0.17], [0, 1.09, 0.38]], function (k) { return lerp(0.036, 0.006, k); }, 6); b.ink(0x17161C, M.ENAMEL, 0, 0); [[-0.065, 1.16, 0.165], [0.065, 1.16, 0.165], [0, 0.84, 0.25], [0, 0.72, 0.26], [0, 0.60, 0.24]].forEach(function (p) { b.ball(p[0], p[1], p[2], 0.024, 6, 5); });
    b.ink(0xC4232F, M.PLAIN, 0, 0).tube([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (i) { return [Math.cos(i / 10 * TAU) * 0.185, 0.955, Math.sin(i / 10 * TAU) * 0.185]; }), 0.052, 6, true); b.box(0.11, 0.66, 0.235, 0.09, 0.30, 0.05, 0.9, 1);
    b.ink(0x4A2F24, M.WOOD, 0, 0); b.tube([[0.2, 0.80, 0], [0.42, 0.96, 0.04], [0.55, 1.12, 0.02]], 0.018, 4); b.tube([[-0.2, 0.80, 0], [-0.42, 0.90, 0.06], [-0.58, 0.86, 0.1]], 0.018, 4);
    b.ink(0x1D2740, M.PLAIN, 0, 160); b.lathe([[0.25, 1.235], [0.25, 1.265], [0.15, 1.265], [0.145, 1.52], [0.001, 1.52]], 14, { flat: false }); b.ink(0xC4232F, M.PLAIN, 0, 0).lathe([[0.153, 1.275], [0.152, 1.335]], 14); occl(x, z, 0.5, 0.7); b.at(trs([0, 0, 0]));
  }

  /* ---- канатная железная дорога: пути, разъезд, станции ---- */
  var FUN = { a: [-24.4, 18.6], b: [-21.4, 5.6] };
  function funAt(k, side) {                       // точка пути; side ±1 на разъезде посередине
    var x = lerp(FUN.a[0], FUN.b[0], k), z = lerp(FUN.a[1], FUN.b[1], k), g0 = ground(FUN.a[0], FUN.a[1]) + 0.55, g1 = ground(FUN.b[0], FUN.b[1]) + 0.35, y = lerp(g0, g1, k), w = side * 0.62 * ease(k, 0.36, 0.45) * (1 - ease(k, 0.55, 0.64)), dx = FUN.b[0] - FUN.a[0], dz = FUN.b[1] - FUN.a[1], L = Math.sqrt(dx * dx + dz * dz);
    var gy = ground(x, z) + 0.42; y = Math.max(y * 0.25 + gy * 0.75, gy); return [x - dz / L * w, y, z + dx / L * w];
  }
  function funicular(b) {
    var i, s, n = 44, dx = FUN.b[0] - FUN.a[0], dz = FUN.b[1] - FUN.a[1], L = Math.sqrt(dx * dx + dz * dz), sx = -dz / L, sz = dx / L, ry = Math.atan2(dx, dz); b.at(trs([0, 0, 0]));
    for (i = 0; i <= n; i++) { var k = i / n; for (s = -1; s <= 1; s += 2) { if (s > 0 && (k < 0.34 || k > 0.66)) continue; var p = funAt(k, s), pn = funAt(Math.min(1, k + 0.01), s), pv = funAt(Math.max(0, k - 0.01), s), f = norm(sub(pn, pv)); b.cell(p[0], p[2]); b.at(mat([sx, 0, sz], norm(cross([sx, 0, sz], f)), f, p)); b.ink(0x8A5A3A, M.WOOD, 0, 235).box(0, -0.10, 0, 0.92, 0.08, 0.17, 0.9); if (i % 3 === 0) { b.ink(0x4A2F24, M.WOOD, 0, 30); b.box(-0.3, -1.3, 0, 0.09, 1.2, 0.09, 0.4); b.box(0.3, -1.3, 0, 0.09, 1.2, 0.09, 0.4); } } }
    b.at(trs([0, 0, 0])); for (s = -1; s <= 1; s += 2) [-0.27, 0.27].forEach(function (o) { var pts = []; for (i = 0; i <= 70; i++) { var p = funAt(i / 70, s); pts.push([p[0] + sx * o, p[1] + 0.02, p[2] + sz * o]); } b.cell(-22, 12).ink(0xB9C4D6, M.GOLD, 0, 0).tube(pts, 0.03, 4); });
    for (i = 1; i < 8; i++) { var lk = i / 8, lp = funAt(lk, lk > 0.3 && lk < 0.7 ? -1 : 0), w8 = lk > 0.3 && lk < 0.7 ? -1.35 : -1.0, lx = lp[0] + sx * w8, lz = lp[2] + sz * w8, ly = ground(lx, lz); b.cell(lx, lz).at(trs([lx, ly, lz])); b.ink(0x5B3A2A, M.WOOD, 0, 60).box(0, -0.4, 0, 0.09, 1.75, 0.09, 0.6); b.ink(0xFFD890, M.BULB, 1, 60, 0).ball(0, 1.42, 0, 0.11, 7, 5); snowPad(b, 0, 1.52, 0, 0.26, 0.26, 0.08); halo(lx, ly + 1.42, lz, 1.0, 0, 0); warm(lx, lz, 1.9, 0.9, 0); if (i < 7) { var nk = (i + 1) / 8, np = funAt(nk, nk > 0.3 && nk < 0.7 ? -1 : 0), n8 = nk > 0.3 && nk < 0.7 ? -1.35 : -1.0, nx = np[0] + sx * n8, nz = np[2] + sz * n8; b.at(trs([0, 0, 0])); wire(b, [lx, ly + 1.36, lz], [nx, ground(nx, nz) + 1.36, nz], 0.14, 8, 0.27, 9, 2, 0.045); } }
    [[0, 1.0], [1, 1.12]].forEach(function (e) {   // нижняя и верхняя станции
      var p = funAt(e[0], -1), q = e[0] ? -1 : 1, m = trs([p[0] + dx / L * (e[0] ? 1.25 : -1.25), ground(p[0] + dx / L * (e[0] ? 1.25 : -1.25), p[2] + dz / L * (e[0] ? 1.25 : -1.25)), p[2] + dz / L * (e[0] ? 1.25 : -1.25)], ry, e[1]); b.cell(p[0], p[2]).at(m);
      var G = gable(b, 2.1, 2.3, 1.25, 1.05, 0.34, 0xB5672F, M.WOOD, 0x8F3A33, 7 + e[0], true); snowRoof(b, G.W2 * 2, G.run, 1.05, G.y0 + 0.012, 3 + e[0] * 5, 0.19); windowBox(b, 0.62, 0.45, 1.15, 0.42, 0.5, 0, 0x2F6E66, 3); windowBox(b, -0.62, 0.45, 1.15, 0.42, 0.5, 0, 0x2F6E66, 4); windowBox(b, 0.62, 0.45, -1.15, 0.42, 0.5, PI, 0x2F6E66, 5); windowBox(b, -0.62, 0.45, -1.15, 0.42, 0.5, PI, 0x2F6E66, 6); windowBox(b, 1.05, 0.45, 0, 0.42, 0.5, PI / 2, 0x2F6E66, 7); windowBox(b, -1.05, 0.45, 0, 0.42, 0.5, -PI / 2, 0x2F6E66, 8); chimney(b, 0.4, 1.8, 0.3, 1, 9 + e[0], m);
      for (i = 0; i <= 13; i++) { bulb(b, (i / 13 - 0.5) * G.W2 * 1.96, G.y0 - 0.07, G.run, 0.05, i % 3, 2); bulb(b, (i / 13 - 0.5) * G.W2 * 1.96, G.y0 - 0.07, -G.run, 0.05, i % 3, 2); } var c = tp(m, [0, 0, 0]); warm(c[0], c[2], 3.2, 1.0, 0); occl(c[0], c[2], 1.7, 0.9); halo(c[0], c[1] + 1, c[2], 1.4, 0, 0);
    });
  }

  /* ---- мост через Есиль ---- */
  function bridge(b, z) {
    var cx = riverX(z), i, s, n = 16, W = 5.6; b.cell(cx, z).at(trs([cx, 0, z])); function y(k) { return 0.25 + 1.25 * Math.sin(k * PI); }
    for (i = 0; i < n; i++) { var k = i / n, q = (i + 1) / n, x0 = lerp(-W, W, k), x1 = lerp(-W, W, q); b.ink(0xB9A48C, M.STONE, 0, 240); b.quad([x0, y(k), 0.85], [x1, y(q), 0.85], [x1, y(q), -0.85], [x0, y(k), -0.85], 0.6, 1.7); for (s = -1; s <= 1; s += 2) { var a = [x0, y(k) - 0.55 * Math.abs(k - 0.5) - 0.16, s * 0.85], c = [x1, y(q) - 0.55 * Math.abs(q - 0.5) - 0.16, s * 0.85]; if (s > 0) b.quad(a, c, [x1, y(q) + 0.12, 0.85], [x0, y(k) + 0.12, 0.85]); else b.quad(c, a, [x0, y(k) + 0.12, -0.85], [x1, y(q) + 0.12, -0.85]); b.ink(0xF3E3C6, M.STONE, 0, 255).box(x0, y(k) + 0.1, s * 0.85, 0.07, 0.42, 0.07, 1); bulb(b, x0, y(k) + 0.6, s * 0.85, 0.055, i % 2, 1); b.ink(0xB9A48C, M.STONE, 0, 240); } }
    for (s = -1; s <= 1; s += 2) { var P = []; for (i = 0; i <= n; i++) P.push([lerp(-W, W, i / n), y(i / n) + 0.5, s * 0.85]); b.ink(0xF3E3C6, M.STONE, 0, 255).tube(P, 0.045, 5); } warm(cx, z, 4, 0.8, 1);
  }

  /* ================================================================ *
   *  Расстановка и карты. Всё считается один раз.
   * ================================================================ */
  var WARN = [], GATES = [];
  function ringP(a, r) { a *= RAD; return [Math.cos(a) * r, Math.sin(a) * r]; }
  var ROAD_R = 28.6;

  /* лыжники: спуск по дуге с поворотами, след остаётся за спиной */
  var SKI = [];
  (function () {
    var R = rng(77), i; for (i = 0; i < 9; i++) SKI.push({ t0: 1.2 + i * 1.35, dur: 9.4 + R() * 2.2, x0: HILL.x + 0.2 + (R() - 0.5) * 2.4, x1: HILL.x + 3.4 + (i % 5 - 2) * 2.1 + R(), z0: HILL.z + 1.2 + R(), z1: HILL.z + 17.6 + R() * 2.2, amp: 0.62 + R() * 0.30, turns: 5 + (i % 3), ph: R() * TAU, hue: i });
  })();
  function skiAt(s, k) {
    var e = 0.32 * k + 0.68 * k * k * (1.6 - 0.6 * k), x = lerp(s.x0, s.x1, e) + Math.sin(e * s.turns * TAU + s.ph) * s.amp * Math.min(1, e * 5) * (1 - 0.6 * ease(e, 0.86, 1)), z = lerp(s.z0, s.z1, e);
    return [x, ground(x, z), z];
  }

  function buildWorld() {
    var b = new Mesh(), R = rng(2026), i, j, k, a, p, blocks = [];
    warmF = new Float32Array(MAPN * MAPN * 4); shadeF = new Float32Array(MAPN * MAPN); halos = []; smokes = []; CARDS = []; GATES = []; WARN = [];
    function take(x, z, r) { blocks.push([x, z, r]); }
    function free(x, z, r) { for (var q = 0; q < blocks.length; q++) { var c = blocks[q], dx = x - c[0], dz = z - c[1], s = r + c[2]; if (dx * dx + dz * dz < s * s) return false; } return true; }
    function big(name, x, z, rad, top) { take(x, z, rad); if (!clearOf(x, z, rad * 0.8, top)) WARN.push(name); }

    /* рельеф */
    var g = [], q0; for (q0 = -46; q0 <= 46.01; q0 += 0.56) g.push(q0); for (q0 = 1; q0 < 22; q0++) { var e0 = 46 + q0 * q0 * 0.36 + q0 * 1.1; g.push(e0); g.unshift(-e0); }
    var N = g.length, H = new Float32Array(N * N), id = new Int32Array(N * N); b.at(trs([0, 0, 0])).ink(0xEAF2FF, M.GROUND, 0, 0);
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) H[j * N + i] = ground(g[i], g[j]);
    for (j = 0; j < N; j++) for (i = 0; i < N; i++) { var i0 = Math.max(0, i - 1), i1 = Math.min(N - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(N - 1, j + 1); b.c = [river(g[i], g[j]) * 255, 0, 0]; id[j * N + i] = b.v([g[i], H[j * N + i], g[j]], norm([-(H[j * N + i1] - H[j * N + i0]) / (g[i1] - g[i0]), 1, -(H[j1 * N + i] - H[j0 * N + i]) / (g[j1] - g[j0])]), 0, 0, 1); }
    for (j = 0; j < N - 1; j++) for (i = 0; i < N - 1; i++) { b.cell(clamp(g[i], -63, 63), clamp(g[j], -63, 63)); var A = id[j * N + i], B2 = id[j * N + i + 1], C = id[(j + 1) * N + i + 1], D = id[(j + 1) * N + i]; b.t(A, C, B2); b.t(A, D, C); }

    /* достопримечательности: выше горизонта только справа по ходу камеры */
    baiterek(b, 8.2, 13.6); big('baiterek', 8.2, 13.6, 3.2, 15);
    northernLights(b, -2.6, 5.6); big('northern', -2.6, 5.6, 4.6, 15.2);
    triumph(b, 3.4, -4.4, 0.35); big('triumph', 3.4, -4.4, 3.4, 15.6);
    akOrda(b, 5.2, 4.2, 0.9); big('akorda', 5.2, 4.2, 4.6, 9.6);
    pyramid(b, -14.0, -9.2, 0.5); big('pyramid', -14.0, -9.2, 5.2, 7.5);
    nurAlem(b, -8.2, -2.6); big('nuralem', -8.2, -2.6, 3.8, 7.3);
    khanShatyr(b, -4.9, -15.3, 0.7, 0.88); big('khan', -4.9, -15.3, 5.7, 11.6);
    slab(b, -9.6, 5.4, 0.3, 2.2, 2.0, 12.6, 0x35608F, 40, 1); big('slab1', -9.6, 5.4, 1.8, 15);
    slab(b, -5.4, 11.4, 0.7, 2.0, 1.8, 9.6, 0x3E6E94, 50, 2); big('slab2', -5.4, 11.4, 1.7, 9.8);
    slab(b, 0.4, -10.4, 0.2, 1.8, 1.8, 10.8, 0x4A5E8E, 60, 0); big('slab3', 0.4, -10.4, 1.5, 11);
    slab(b, -4.6, 0.6, 1.1, 1.7, 2.0, 17.4, 0x3C6B98, 45, 1); big('slab4', -4.6, 0.6, 1.7, 20);
    slab(b, 12.6, 7.0, 0.5, 1.9, 1.7, 7.6, 0x4C6F86, 55, 2); big('slab5', 12.6, 7, 1.6, 7.8);
    grandTree(b, 15.0, 0.6, 9.4, 0, true); big('tree', 15, 0.6, 3.4, 10.7);
    TREE.h = STARS[2][1] - 1.15 - ground(TREE.x, TREE.z); grandTree(b, TREE.x, TREE.z, TREE.h, 3, false); big('tree3', TREE.x, TREE.z, 3.2, 4.2); if (!clearOf(TREE.x, TREE.z, 1.5, STARS[2][1] + 1.4, true)) WARN.push('tree3 top');

    // ярмарка: лавки вокруг обеих ёлок
    var sn = 0; [[15.0, 0.6, 5.7, 11], [TREE.x, TREE.z, 6.0, 10], [13.4, -9.8, 3.6, 5]].forEach(function (c) { for (k = 0; k < c[3]; k++) { a = k / c[3] * TAU + 0.35; var qx = c[0] + Math.cos(a) * c[2], qz = c[1] + Math.sin(a) * c[2]; if (!free(qx, qz, 1.15) || Math.abs(Math.sqrt(qx * qx + qz * qz) - ROAD_R) < 2.6 || !clearOf(qx, qz, 1.2, ground(qx, qz) + 2.3)) continue; stall(b, qx, qz, Math.atan2(c[0] - qx, c[1] - qz), sn++); take(qx, qz, 1.15); } });

    funicular(b); take(-24.6, 19.6, 2.6); take(-21, 4.4, 2.6); for (k = 0; k <= 1; k += 0.1) { p = funAt(k, 0); take(p[0], p[2], 1.4); }
    take(HILL.x, HILL.z + 8, 7.5); take(HILL.x + 1.5, HILL.z + 15, 6);
    bridge(b, 28.4); take(riverX(28.4), 28.4, 6.2);
    for (k = 9; k < 60; k += 3) take(riverX(k), k, 4.0);

    /* дом, с которого стартует письмо, и площадь с почтовым ящиком */
    var hy = 0; house(b, HOME[0], HOME[2], 1.25, { w: 3.1, d: 2.3, h: 1.45, rise: 1.15, wall: 0xD9A441, roof: 0x8F3A33, seed: 41, g: 0 }); take(HOME[0], HOME[2], 2.4);
    (function () {                                // крыша крупным планом: огоньки по коньку и цепочка кошачьих следов
      var top = 1.45 + 1.15 + 0.13, m = trs([HOME[0], ground(HOME[0], HOME[2]), HOME[2]], 1.25), q, sl = 1.15 / 1.41; b.cell(HOME[0], HOME[2]).at(m);
      for (q = 0; q <= 13; q++) { var X = -1.72 + q * 0.265; if (X > 0.72 && X < 1.34) continue; b.ink(0x2A3350, M.PLAIN, 0, 0).tube([[X, top - 0.08, 0], [X, top + 0.10, 0]], 0.012, 4); bulb(b, X, top + 0.15, 0, 0.050, q % 3, 0); }
      for (q = 0; q < 9; q++) for (var e = 0; e < 4; e++) { var px = 0.95 - q * 0.20 + (e ? 0.03 : 0), pz = 0.20 + q * 0.13 + (q % 2 ? 0.05 : -0.05) + (e ? [0, -0.045, 0, 0.045][e] : 0), py = top - pz * sl + 0.055; b.at(mmul(m, trs([px, py, pz], 0, 1, Math.atan(sl)))); b.ink(0x7E93C8, M.PLAIN, 0, 0).disc(e ? -0.03 : 0.02, 0, 0, e ? 0.017 : 0.034, 7); }
      b.at(trs([0, 0, 0])); var wq = tp(m, [0, 0, 0]); warm(wq[0], wq[2], 2.4, 0.8, 0);
    })();
    take(BOX.x, BOX.z, 2.6);

    /* бульвар с фигурными гирляндами */
    for (i = 0; i < 12; i++) {
      a = 40 + i * 4.05; var p0 = ringP(a, ROAD_R - 2.5), p1 = ringP(a, ROAD_R + 2.5), y0 = ground(p0[0], p0[1]), y1 = ground(p1[0], p1[1]), hh = 3.9;
      if (!clearOf(p1[0], p1[1], 0.2, y1 + hh + 0.3, true)) hh = 3.3; if (!clearOf(p1[0], p1[1], 0.2, y1 + hh + 0.3, true)) { WARN.push('garland ' + i); }
      [[p0, y0], [p1, y1]].forEach(function (e) { b.cell(e[0][0], e[0][1]).at(trs([e[0][0], e[1], e[0][1]])); b.ink(0x23324F, M.ENAMEL, 0, 90).lathe([[0.16, -0.1], [0.13, 0.16], [0.06, 0.3], [0.045, hh]], 7); b.ink(0xFFD36A, M.STAR, 160, 0, 1); b.at(trs([e[0][0], e[1] + hh + 0.16, e[0][1]], -a * RAD)); b.plate(starPts(0.2, 0.085, 5), 0.03, 0.04); occl(e[0][0], e[0][1], 0.3, 0.6); });
      b.at(trs([0, 0, 0])); wire(b, [p0[0], y0 + hh, p0[1]], [p1[0], y1 + hh, p1[1]], 0.16, 14, 0.24, 0, 1, 0.05);
      var mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2, my = (y0 + y1) / 2 + hh, fm = trs([mx, my - 0.98, mz], -a * RAD + PI / 2 * 0 + PI / 2 + PI / 2); fm = trs([mx, my - 0.94, mz], PI - a * RAD);
      b.at(fm); figure(b, i % 5, 1.12, i % 5 === 1 ? 2 : i % 5 === 2 ? 3 : 0, 1);
      [-1, 1].forEach(function (s) { var t2 = [lerp(mx, s < 0 ? p0[0] : p1[0], 0.58), 0, lerp(mz, s < 0 ? p0[1] : p1[1], 0.58)]; b.at(trs([t2[0], my - 0.5, t2[2]], PI - a * RAD)); figure(b, (i + 2) % 5, 0.52, (i + s + 5) % 2, 1); });
      GATES.push([p0[0], y0, p0[1], p1[0], y1, p1[1], hh, i % 5]); halo(mx, my - 0.94, mz, 1.5, i % 5 === 1 ? 2 : 0, 1); warm(mx, mz, 3.0, 1.15, 1); take(p0[0], p0[1], 0.5); take(p1[0], p1[1], 0.5);
    }
    /* фонари вдоль кольца */
    for (a = -62; a < 298; a += 7.5) { if (a > 36 && a < 88) continue; if (a > 122 && a < 192) continue; p = ringP(a, ROAD_R + 2.1); if (river(p[0], p[1]) > 0.1 || !free(p[0], p[1], 0.3)) continue; if (clearOf(p[0], p[1], 0.3, ground(p[0], p[1]) + 2.6, true)) { lamp(b, p[0], p[1], 2.1, a > 190 ? 3 : 0); take(p[0], p[1], 0.4); } }
    for (i = 0; i <= 40; i++) take(ringP(i * 9, ROAD_R)[0], ringP(i * 9, ROAD_R)[1], 1.6);

    /* уютные кварталы */
    var made = 0; for (i = 0; i < 900 && made < 58; i++) {
      a = R() * 360; var r = 22.5 + R() * 24; if (a > 116 && a < 200 && r < 34) continue; p = ringP(a, r); var hr = 1.75, gy = ground(p[0], p[1]); if (river(p[0], p[1]) > 0.02 || !free(p[0], p[1], hr) || Math.abs(r - ROAD_R) < 3.6) continue;
      if (!clearOf(p[0], p[1], 1.7, gy + 3.2)) continue; var face = Math.atan2(p[0], p[1]) + (r > ROAD_R ? PI : 0) + (R() - 0.5) * 0.5;
      house(b, p[0], p[1], face, { seed: 100 + i, g: a < 100 ? 1 : a < 230 ? 2 : 3 }); take(p[0], p[1], hr); made++;
    }
    WARN.push('домов ' + made);

    /* ёлки: у каждой четвёртой звезда */
    var firs = 0; for (i = 0; i < 2600 && firs < 235; i++) {
      a = R() * 360; r = 19 + Math.pow(R(), 0.8) * 29; p = ringP(a, r); var th = 1.3 + R() * 1.7, wood = a > 188 && a < 238; if (wood) th += 0.7; if (river(p[0], p[1]) > 0.02 || !free(p[0], p[1], th * 0.25) || Math.abs(r - ROAD_R) < 1.9) continue;
      gy = ground(p[0], p[1]); while (th > 1.1 && !clearOf(p[0], p[1], th * 0.3, gy + th + 0.45)) th -= 0.35; if (th <= 1.1) continue;
      var star = firs % 4 === 0 || (wood && firs % 2 === 0); spruce(b, p[0], p[1], th, { star: star ? 0.9 + th * 0.12 : 0, lights: star, g: a < 100 ? 1 : a < 188 ? 2 : 3, lod: false }); take(p[0], p[1], th * 0.27); firs++;
    }
    /* край мира: дальние домики и лес */
    for (i = 0; i < 130; i++) { a = R() * 360; r = 52 + R() * 34; p = ringP(a, r); if (river(p[0], p[1]) > 0.02 || !free(p[0], p[1], 1.8)) continue; if (clearOf(p[0], p[1], 1.6, ground(p[0], p[1]) + 2.5, true)) { hut(b, p[0], p[1], R() * TAU, 0.9 + R() * 0.3); take(p[0], p[1], 1.8); } }
    for (i = 0; i < 520; i++) { a = R() * 360; r = 48 + R() * 50; p = ringP(a, r); th = 1.6 + R() * 2.0; if (river(p[0], p[1]) > 0.02 || !free(p[0], p[1], 0.6)) continue; if (clearOf(p[0], p[1], 0.6, ground(p[0], p[1]) + th, true)) spruce(b, p[0], p[1], th, { lod: true }); }
    /* снеговики смотрят на дорогу */
    var men = 0, menAt = []; for (i = 0; i < 260 && men < 9; i++) { a = men < 3 ? 286 + R() * 26 : R() * 330; r = men < 3 ? 24 + R() * 7 : 25 + R() * 7; if (a > 116 && a < 196) continue; p = ringP(a, r); if (river(p[0], p[1]) > 0.02 || !free(p[0], p[1], 0.55) || menAt.some(function (q) { return Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 6; }) || Math.abs(r - ROAD_R) < 1.8 || !clearOf(p[0], p[1], 0.5, ground(p[0], p[1]) + 1.5, true)) continue; snowman(b, p[0], p[1], Math.atan2(p[0], p[1]) + (r > ROAD_R ? PI : 0) + (R() - 0.5) * 0.8, 1.0 + R() * 0.25); take(p[0], p[1], 0.6); menAt.push(p); men++; }
    WARN.push('снеговиков ' + men);
    WARN.push('ёлок ' + firs);
    return b;
  }

  /* ---- карты для видеопамяти ---- */
  function packWarm() { var o = new Uint8Array(MAPN * MAPN * 4), i; for (i = 0; i < o.length; i++) o[i] = Math.min(255, Math.sqrt(warmF[i] / 4) * 255); return o; }
  function packShade() { var o = new Uint8Array(MAPN * MAPN), i; for (i = 0; i < o.length; i++) o[i] = 255 * (1 - Math.min(0.82, shadeF[i] * 0.75)); return o; }
  function cacheCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  var TRK = 2048, HBOX = { x: -20, z: 13, s: 15 };  // подробная карта склона: квадрат ±15
  function paintTracks() {
    var city = cacheCanvas(TRK, TRK), slope = cacheCanvas(TRK, TRK), stamp = cacheCanvas(1024, 1024), g = city.getContext('2d'), h = slope.getContext('2d'), s = stamp.getContext('2d'), R = rng(9), i, k;
    function C(x, z) { return [(x + SPAN) / (SPAN * 2) * TRK, (z + SPAN) / (SPAN * 2) * TRK]; }
    function S(x, z, n) { return [(x - HBOX.x + HBOX.s) / (HBOX.s * 2) * n, (z - HBOX.z + HBOX.s) / (HBOX.s * 2) * n]; }
    [g, h, s].forEach(function (c) { c.fillStyle = '#000'; c.fillRect(0, 0, 4096, 4096); c.lineCap = 'round'; c.lineJoin = 'round'; });
    function poly(ctx, pts, w, a) { ctx.strokeStyle = 'rgb(' + a + ',0,0)'; ctx.lineWidth = w; ctx.beginPath(); pts.forEach(function (p, q) { if (q) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); ctx.stroke(); }
    function side(pts, d) { return pts.map(function (p, q) { var a = pts[Math.max(0, q - 1)], b = pts[Math.min(pts.length - 1, q + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.sqrt(dx * dx + dz * dz) || 1; return [p[0] - dz / l * d, p[1] + dx / l * d]; }); }
    function steps(x0, z0, x1, z1) {              // цепочка следов
      var L = Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0)), n = Math.floor(L / 0.26), dx = (x1 - x0) / L, dz = (z1 - z0) / L, ph = R() * 6, am = 0.25 + R() * 0.5;
      for (var q = 0; q < n; q++) { var u = q / n, wv = Math.sin(u * 5 + ph) * am * Math.sin(u * PI), o = q % 2 ? 0.075 : -0.075, p = C(x0 + dx * L * u - dz * (wv + o), z0 + dz * L * u + dx * (wv + o)); g.fillStyle = 'rgb(230,0,0)'; g.save(); g.translate(p[0], p[1]); g.rotate(Math.atan2(dz, dx)); g.beginPath(); g.ellipse(0, 0, 2.1, 1.25, 0, 0, TAU); g.fill(); g.restore(); }
    }
    // сани и лыжня вдоль кольца, тропинки между домами
    for (k = 0; k < 7; k++) { var pts = [], r = ROAD_R + (k < 3 ? [-0.9, 0.2, 1.0][k] : [4.4, 6.2, -4.6, 8.4][k - 3]), a0 = R() * 6; for (i = 0; i <= 420; i++) { var a = i / 420 * TAU, rr = r + Math.sin(a * 7 + a0) * 0.5 + Math.sin(a * 17 + a0) * 0.22, x = Math.cos(a) * rr, z = Math.sin(a) * rr; pts.push([x, z]); } [-0.13, 0.13].forEach(function (d) { poly(g, side(pts, d).map(function (p) { return C(p[0], p[1]); }), k < 3 ? 2.2 : 1.7, k < 3 ? 170 : 210); }); }
    for (i = 0; i < 230; i++) { var an = R() * TAU, r0 = 20 + R() * 25, a1 = an + (R() - 0.5) * 0.5, r1 = clamp(r0 + (R() - 0.5) * 12, 19, 46); steps(Math.cos(an) * r0, Math.sin(an) * r0, Math.cos(a1) * r1, Math.sin(a1) * r1); }
    for (i = 0; i < 26; i++) { var za = 13 + R() * 28, xa = riverX(za) + (R() - 0.5) * 3, P = [], cr = 0.8 + R() * 1.7, st = R() * 6; for (k = 0; k <= 40; k++) { var u = k / 40 * (3 + R() * 0.02) + st; P.push(C(xa + Math.cos(u) * cr * (1 - k / 90), za + Math.sin(u * 1.0) * cr)); } poly(g, P, 1.1, 150); }   // коньки на льду
    // склон: старые дуги и свежие следы с меткой времени
    for (i = 0; i < 11; i++) { var gr = Math.floor(i / 3), o = { x0: HILL.x + [-1.0, 0.1, 1.2, 0.6][gr] + (i % 3) * 0.30, x1: HILL.x + [-3.6, 1.2, 6.2, 9.4][gr] + (i % 3) * 0.62, z0: HILL.z + 0.9, z1: HILL.z + [17.5, 19.5, 18.0, 15.0][gr], amp: [0.42, 0.50, 0.46, 0.36][gr], turns: [8, 7, 8, 6][gr], ph: gr * 1.7 }, L = []; for (k = 0; k <= 160; k++) { var q = skiAt(o, k / 160); L.push([q[0], q[2]]); } [-0.07, 0.07].forEach(function (d) { var l = side(L, d); poly(h, l.map(function (p) { return S(p[0], p[1], TRK); }), 2.6, 130); poly(g, l.map(function (p) { return C(p[0], p[1]); }), 1.2, 110); }); }
    SKI.forEach(function (o) {
      var L = [], T = [], n = 260; for (k = 0; k <= n; k++) { var q = skiAt(o, k / n); L.push([q[0], q[2]]); T.push(o.t0 + o.dur * k / n); }
      for (k = 0; k < n; k++) { var A = S(L[k][0], L[k][1], 1024), B = S(L[k + 1][0], L[k + 1][1], 1024); s.strokeStyle = 'rgb(' + Math.round(T[k + 1] / END * 255) + ',0,0)'; s.lineWidth = 15; s.beginPath(); s.moveTo(A[0], A[1]); s.lineTo(B[0], B[1]); s.stroke(); }
      [-0.085, 0.085].forEach(function (d) { poly(h, side(L, d).map(function (p) { return S(p[0], p[1], TRK); }), 4.6, 255); });
    });
    return { city: city, slope: slope, stamp: stamp };
  }
  function paintRoads() {                         // R дорога, G лёд, B каток-расчистка
    var n = 1024, c = cacheCanvas(n, n), g = c.getContext('2d'), k = n / (SPAN * 2), i; function P(x, z) { return [(x + SPAN) * k, (z + SPAN) * k]; }
    g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; if ('filter' in g) g.filter = 'blur(2px)';
    function ringArc(r, w, a0, a1) { g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = w * k; g.beginPath(); for (i = 0; i <= 120; i++) { var a = lerp(a0, a1, i / 120) * RAD, p = P(Math.cos(a) * r, Math.sin(a) * r); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); }
    ringArc(ROAD_R, 2.9, -78, 114); ringArc(ROAD_R, 2.9, 196, 284); ringArc(17.6, 2.2, -70, 100); ringArc(15.5, 2.0, 200, 300);
    [[28.6, 17.4, 66], [28.6, 17, 20], [28.6, 17, -14], [28.6, 17, -46], [28.6, 15.4, 215], [28.6, 15.4, 262]].forEach(function (d) { var p = ringP(d[2], d[0]), q = ringP(d[2], d[1]), A = P(p[0], p[1]), B = P(q[0], q[1]); g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke(); });
    [[8.2, 13.6, 4.6], [15, 0.6, 4.6], [5.2, 4.2, 6.4], [BOX.x, BOX.z, 3.0], [3.4, -4.4, 5], [TREE.x, TREE.z, 4.4]].forEach(function (d) { var p = P(d[0], d[1]); g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); g.arc(p[0], p[1], d[2] * k, 0, TAU); g.fill(); });
    return c;
  }

  /* ================================================================ *
   *  Письмо. Один и тот же лист-ромб честно складывается по сгибам:
   *  лист → самолётик → лист → конверт. Ничего не подменяется.
   * ================================================================ */
  var PA = 1.3, PB = 1.0, KEEL = 0.15, SIZE = 1.62;                               // полудиагонали листа, высота киля, масштаб в мире
  var BETA = Math.atan(PA / PB) / 2, TB = Math.tan(BETA), ZQ = (TB - PA) / (PA + TB), NRM = [Math.cos(BETA), Math.sin(BETA)];
  function overS(p) { return (p[0]) * NRM[0] + (p[1] - PB) * NRM[1]; }             // насколько точка за линией бокового сгиба
  function mirS(p) { var s = overS(p); return [p[0] - 2 * s * NRM[0], p[1] - 2 * s * NRM[1]]; }

  function cutPoly(list, f) {                     // разрезать многоугольники линией f = 0
    var out = []; list.forEach(function (P) { [1, -1].forEach(function (sg) { var o = [], i; for (i = 0; i < P.length; i++) { var a = P[i], b = P[(i + 1) % P.length], fa = f(a) * sg, fb = f(b) * sg; if (fa >= -1e-7) o.push(a); if ((fa > 1e-7 && fb < -1e-7) || (fa < -1e-7 && fb > 1e-7)) { var k = fa / (fa - fb); o.push([lerp(a[0], b[0], k), lerp(a[1], b[1], k)]); } } if (o.length > 2) { var ar = 0; for (i = 1; i < o.length - 1; i++) ar += (o[i][0] - o[0][0]) * (o[i + 1][1] - o[0][1]) - (o[i + 1][0] - o[0][0]) * (o[i][1] - o[0][1]); if (Math.abs(ar) > 1e-6) out.push(o); } }); }); return out;
  }
  var SHEET = (function () {
    var half = [[[0, PB], [0, -PB], [PA, 0]]];    // правая половина, затем отражаем
    half = cutPoly(half, overS); half = cutPoly(half, function (p) { return p[1] - ZQ; }); half = cutPoly(half, function (p) { return p[0] - KEEL; });
    half = cutPoly(half, function (p) { return mirS(p)[0] - KEEL; }); half = cutPoly(half, function (p) { return p[0] - PA / 2; }); half = cutPoly(half, function (p) { return p[1] - PB / 2; }); half = cutPoly(half, function (p) { return p[1] + PB / 2; });
    var tris = [];
    function split(a, b, c) { var ab = Math.hypot(a[0] - b[0], a[1] - b[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]), ca = Math.hypot(a[0] - c[0], a[1] - c[1]), m = Math.max(ab, bc, ca); if (m < 0.19) { tris.push([a, b, c]); return; } var q; if (m === ab) { q = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; split(a, q, c); split(q, b, c); } else if (m === bc) { q = [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2]; split(a, b, q); split(a, q, c); } else { q = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; split(a, b, q); split(q, b, c); } }
    half.forEach(function (P) { for (var i = 1; i < P.length - 1; i++) split(P[0], P[i], P[i + 1]); });
    var out = []; tris.forEach(function (T) {
      var c = [(T[0][0] + T[1][0] + T[2][0]) / 3, (T[0][1] + T[1][1] + T[2][1]) / 3], cr = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[2][0] - T[0][0]) * (T[1][1] - T[0][1]); if (cr > 0) T = [T[0], T[2], T[1]];
      var f = { S: overS(c) > 0, T: overS(c) <= 0 && c[1] < ZQ, eS: c[0] > PA / 2, eN: c[1] > PB / 2, eT: c[1] < -PB / 2 };
      out.push({ p: T, s: 1, f: f }); out.push({ p: [T[0], T[2], T[1]], s: -1, f: f });
    });
    return out;
  })();

  /* f: { side, tail, half, wing } сгибы самолётика 0…1; { eS, eT, eN } клапаны конверта 0…1; flex, t */
  function foldPoint(x, z, s, F, f) {             // x ≥ 0; s = ±1 половина листа
    var y = 0, a, d;
    if (F.T && f.tail > 0) { a = PI * f.tail; d = ZQ - z; z = ZQ - d * Math.cos(a); y = d * Math.sin(a) + 0.006 * f.tail * Math.min(1, d * 14); }
    if (F.S && f.side > 0) { a = PI * f.side; d = overS([x, z]); var c = Math.cos(a); x += -d * NRM[0] + d * c * NRM[0]; z += -d * NRM[1] + d * c * NRM[1]; y += d * Math.sin(a) + 0.012 * f.side * Math.min(1, d * 14); }
    if (F.eS && f.eS > 0) { a = PI * f.eS; d = x - PA / 2; x = PA / 2 + d * Math.cos(a); y += d * Math.sin(a) + 0.008 * f.eS * Math.min(1, d * 14); }
    if (F.eT && f.eT > 0) { a = PI * f.eT; d = -PB / 2 - z; z = -PB / 2 - d * Math.cos(a); y += d * Math.sin(a) + 0.016 * f.eT * Math.min(1, d * 14); }
    if (F.eN && f.eN > 0) { a = PI * f.eN; d = z - PB / 2; z = PB / 2 + d * Math.cos(a); y += d * Math.sin(a) + 0.024 * f.eN * Math.min(1, d * 14); }
    if (f.half > 0) {                             // сложить вдоль киля и развернуть крылья
      var A = 1.52 * f.half, W = A - (A - 0.16) * f.wing, k = Math.min(x, KEEL), o = Math.max(0, x - KEEL), ca = Math.cos(A), sa = Math.sin(A), cw = Math.cos(W), sw = Math.sin(W), nx, ny;
      if (o > 0) { nx = -sw; ny = cw; } else { nx = -sa; ny = ca; }
      var lift = f.wing * o * o * (0.10 + f.flex * (0.6 + 0.4 * z));               // крылья чуть гнутся и трепещут
      return [s * (k * ca + o * cw + y * nx + 0.019 * f.half * Math.min(1, k * 80)), k * sa + o * sw + y * ny + lift - KEEL * 0.6 * f.half, z];
    }
    var curl = f.curl || 0; if (curl) y += curl * (0.22 * x * x + 0.10 * Math.sin(z * 2.6 + f.t * 5) * (0.3 + x));
    return [s * x, y, z];
  }
  function heroMesh() {                           // раскладка атрибутов, вершины пересчитываются каждый кадр
    var m = new Mesh(); m.ink(0xFFFFFF, M.PAPER);
    SHEET.forEach(function (T) { var id = T.p.map(function (p) { return m.v([T.s * p[0], 0, p[1]], [0, 1, 0], (T.s * p[0] / PA + 1) / 2, (p[1] / PB + 1) / 2, 1); }); m.t(id[0], id[1], id[2]); });
    var pk = m.pack(); return pk;
  }
  function foldHero(pk, f) {
    var F32 = pk.f32 || (pk.f32 = new Float32Array(pk.vb)), I8 = pk.i8 || (pk.i8 = new Int8Array(pk.vb)), n = 0;
    SHEET.forEach(function (T) {                  // нормаль берётся по касательным в самой вершине: бумага гнётся плавно, без граней
      var P = T.p.map(function (q) { return foldPoint(q[0], q[1], T.s, T.f, f); });
      P.forEach(function (p, i) {
        var q = T.p[i], q1 = T.p[(i + 1) % 3], q2 = T.p[(i + 2) % 3], u = foldPoint(lerp(q[0], q1[0], 0.08), lerp(q[1], q1[1], 0.08), T.s, T.f, f), w = foldPoint(lerp(q[0], q2[0], 0.08), lerp(q[1], q2[1], 0.08), T.s, T.f, f), N = norm(cross(sub(u, p), sub(w, p))), o = n * 8, k = n * 32 + 12;
        F32[o] = p[0]; F32[o + 1] = p[1]; F32[o + 2] = p[2]; I8[k] = N[0] * 127; I8[k + 1] = N[1] * 127; I8[k + 2] = N[2] * 127; n++;
      });
    });
    return pk.vb;
  }

  /* бумага: слева лицевая красная с золотым тиснением, справа внутренняя сливочная */
  function paintPaper() {
    var n = 1024, c = cacheCanvas(n * 2, n), g = c.getContext('2d'), R = rng(5), i, k; function P(x, z, o) { return [((x / PA + 1) / 2) * n + (o || 0), ((z / PB + 1) / 2) * n]; }
    g.fillStyle = '#c41a2a'; g.fillRect(0, 0, n, n); g.fillStyle = '#f3e2c2'; g.fillRect(n, 0, n, n);
    for (i = 0; i < 5200; i++) { var x = R() * n * 2, y = R() * n, l = 4 + R() * 16, a = R() * TAU; g.strokeStyle = x < n ? (R() > 0.5 ? 'rgba(255,140,130,.10)' : 'rgba(80,0,8,.12)') : (R() > 0.5 ? 'rgba(255,255,255,.35)' : 'rgba(150,110,60,.14)'); g.lineWidth = 0.8 + R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    var C = [[0, PB], [PA, 0], [0, -PB], [-PA, 0]];
    function rim(k0, w, col, o) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); C.forEach(function (p, j) { var q = P(p[0] * k0, p[1] * k0, o); if (j) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.stroke(); }
    // кайма авиаписьма: сливочные и золотые штрихи вдоль кромки
    for (k = 0; k < 4; k++) { var A = C[k], B = C[(k + 1) % 4]; for (i = 0; i < 26; i++) { var u0 = i / 26, u1 = (i + 0.52) / 26; g.fillStyle = i % 2 ? '#f7ead0' : '#f0bd52'; g.beginPath(); [[u0, 0.985], [u1, 0.985], [u1 + 0.014, 0.915], [u0 + 0.014, 0.915]].forEach(function (q, j) { var p = P(lerp(A[0], B[0], q[0]) * q[1], lerp(A[1], B[1], q[0]) * q[1]); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.fill(); } }
    for (i = 0; i < 25; i++) [-1, 1].forEach(function (e) { var z0 = -0.90 + i * 0.072; g.fillStyle = i % 2 ? '#f7ead0' : '#f0bd52'; g.beginPath(); [[0.012, z0], [0.012, z0 + 0.040], [0.070, z0 + 0.066], [0.070, z0 + 0.026]].forEach(function (q, j) { var p = P(e * q[0], q[1]); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.fill(); });   // такая же кайма вдоль киля
    rim(0.895, 5, '#f0bd52'); rim(0.87, 2.2, '#f0bd52'); rim(0.95, 6, '#d9a04a', n); rim(0.915, 2, '#d9a04a', n);
    function love(x, z, s, o, col) { g.fillStyle = col; g.beginPath(); heartPts(s, 40).forEach(function (q, j) { var p = P(x + q[0], z + q[1], o); if (j) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); }
    function flake(x, z, s, o, col, w) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; for (var q = 0; q < 6; q++) { var a = q * PI / 3; function L(r0, a0, r1, a1) { var p = P(x + Math.cos(a0) * r0, z + Math.sin(a0) * r0, o), p2 = P(x + Math.cos(a1) * r1, z + Math.sin(a1) * r1, o); g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p2[0], p2[1]); g.stroke(); } L(0, a, s, a); L(s * 0.55, a, s * 0.86, a + 0.33); L(s * 0.55, a, s * 0.86, a - 0.33); } }
    var gold = '#f0bd52'; [-1, 1].forEach(function (e) { love(e * 0.76, 0.10, 0.105, 0, gold); flake(e * 0.36, 0.10, 0.13, 0, gold, 5); flake(e * 0.93, -0.12, 0.05, 0, gold, 3); });
    // марка и штемпель без надписей
    var m = P(0.36, -0.24), r = 62; g.fillStyle = '#f7ead0'; g.fillRect(m[0] - r, m[1] - r * 1.15, r * 2, r * 2.3); g.fillStyle = '#c41a2a'; for (i = 0; i <= 8; i++) { [[-r + i * r / 4, -r * 1.15], [-r + i * r / 4, r * 1.15]].forEach(function (q) { g.beginPath(); g.arc(m[0] + q[0], m[1] + q[1], 5.5, 0, TAU); g.fill(); }); [[-r, -r * 1.15 + i * r * 0.2875], [r, -r * 1.15 + i * r * 0.2875]].forEach(function (q) { g.beginPath(); g.arc(m[0] + q[0], m[1] + q[1], 5.5, 0, TAU); g.fill(); }); }
    g.fillStyle = '#17386f'; g.fillRect(m[0] - r * 0.76, m[1] - r * 0.9, r * 1.52, r * 1.8); flake(0.36, -0.24, 0.085, 0, '#f7ead0', 4); g.strokeStyle = 'rgba(20,12,20,.55)'; g.lineWidth = 4; [44, 34].forEach(function (q) { g.beginPath(); g.arc(m[0] - 96, m[1] + 26, q, 0, TAU); g.stroke(); }); for (i = 0; i < 4; i++) { g.beginPath(); for (k = 0; k <= 20; k++) { var wx = m[0] - 250 + k * 6, wy = m[1] + 2 + i * 15 + Math.sin(k * 0.9) * 5; if (k) g.lineTo(wx, wy); else g.moveTo(wx, wy); } g.stroke(); }
    // внутри: тонкие узоры вместо строк
    flake(0, 0, 0.20, n, '#d9a04a', 5); love(0, 0.55, 0.095, n, '#c9443f'); love(0, -0.55, 0.095, n, '#c9443f'); [-1, 1].forEach(function (e) { flake(e * 0.55, 0.0, 0.09, n, '#5b7fb5', 4); });
    return c;
  }

  /* ---- кватернионы для плавных разворотов ---- */
  function qOf(x, y, z) { var m00 = x[0], m11 = y[1], m22 = z[2], tr = m00 + m11 + m22, s; if (tr > 0) { s = Math.sqrt(tr + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; } if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; } if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; } s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s]; }
  function slerp(a, b, k) { var d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } var A, B; if (d > 0.9995) { A = 1 - k; B = k; } else { var w = Math.acos(d), n = Math.sin(w); A = Math.sin((1 - k) * w) / n; B = Math.sin(k * w) / n; } B *= s; var q = [a[0] * A + b[0] * B, a[1] * A + b[1] * B, a[2] * A + b[2] * B, a[3] * A + b[3] * B], l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]); return q.map(function (v) { return v / l; }); }
  function qAxes(q) { var x = q[0], y = q[1], z = q[2], w = q[3]; return [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]]; }
  function spin(ax, axis, a) { return ax.map(function (v) { var c = Math.cos(a), s = Math.sin(a), k = axis; return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))); }); }

  /* ================================================================ *
   *  Действие: письмо, спутники-желания, ящик, вагончики, лыжники
   * ================================================================ */
  var BOX = (function () {                        // почтовый ящик стоит там, где останавливается камера
    var c = camera(30), p = unproject(c, 0.780, 0.8, 9.4), to = norm([c.p[0] - p[0], 0, c.p[2] - p[2]]), a = Math.atan2(to[0], to[2]) - 0.27;
    return { x: p[0], z: p[2], ry: a, y: 0 };
  })();
  BOX.y = ground(BOX.x, BOX.z) + 0.05;
  var BW = 2.62, BH = 1.5, BD = 1.9, BY = 0.95, SLOT = 1.42;                       // ширина, прямая часть, глубина, высота подставки, щель
  function boxM(sq) { var m = trs([BOX.x, BOX.y, BOX.z], BOX.ry), k = sq || 0; return mmul(m, [1 + k * 0.45, 0, 0, 0, 0, 1 - k, 0, 0, 0, 0, 1 + k * 0.45, 0, 0, 0, 0, 1]); }

  var ROLLS = [[3.45, 4.55, 1], [8.35, 9.25, -1], [16.95, 17.95, 1], [26.0, 26.75, -1]];
  function wave(t, a, b, w) { return ease(t, a - w, a + w) * (1 - ease(t, b - w, b + w)); }
  function show(t) { return 11 + 18 * (wave(t, 5.4, 6.3, 0.3) + wave(t, 13.5, 14.3, 0.3) + wave(t, 21.6, 22.3, 0.2)) + 24 * (wave(t, 8.9, 10.7, 0.3) + wave(t, 17.9, 19.9, 0.3)) + 60 * wave(t, 23.1, 25.9, 0.25); }   // насколько письмо разворачивается плоскостью к зрителю
  /* Повороты письма считаются один раз на весь полёт, 120 точек в секунду: нос по скорости, крен по перегрузке
     с доворотом к зрителю. Затем обе величины сглаживаются, и письмо не дёргается даже в крутых петлях. */
  var POSE = null, PHZ = 120, P0 = LAUNCH - 0.2, P1 = 27.2;
  function smooth(src, wgt, sig, dim) {           // взвешенное гауссово окно
    var R = Math.ceil(sig * PHZ * 2.6), out = [], i, j, k; for (i = 0; i < src.length; i++) { var a = [0, 0, 0], W = 0; for (j = Math.max(0, i - R); j <= Math.min(src.length - 1, i + R); j++) { var g = Math.exp(-Math.pow((j - i) / (sig * PHZ), 2) / 2) * wgt[j]; W += g; for (k = 0; k < dim; k++) a[k] += (dim > 1 ? src[j][k] : src[j]) * g; } out.push(dim > 1 ? norm(a) : a[0] / (W || 1)); } return out;
  }
  function poses() {
    var N = Math.round((P1 - P0) * PHZ), F = [], WF = [], L = [], WL = [], i, h = 0.03, ph = [], last = 0, U = [];
    for (i = 0; i <= N; i++) {
      var t = Math.max(P0 + i / PHZ, LAUNCH + 0.04), p0 = flyPos(t - h), p1 = flyPos(t), p2 = flyPos(t + h), v = sub(p2, p0), c = camera(t), c2 = camera(t + h), q = sub(p1, c.p), rigid = add(c2.p, add(add(mul(c2.r, dot(q, c.r)), mul(c2.u, dot(q, c.u))), mul(c2.f, dot(q, c.f))));
      v = add(mul(v, 0.62), mul(sub(p2, rigid), 0.76)); F.push(norm(v)); WF.push(len(v) / h * 0.5 + 0.05); L.push(add(add([0, 11, 0], mul(add(sub(p2, p1), sub(p0, p1)), 1 / (h * h))), mul(norm(sub(c.p, p1)), show(t))));
    }
    F = smooth(F, WF, 0.075, 3); var u = norm(mad([0, 1, 0], F[0], -F[0][1]));
    for (i = 0; i <= N; i++) { if (i) u = norm(mad(u, F[i], -dot(u, F[i]))); var r = cross(u, F[i]), d = mad(L[i], F[i], -dot(L[i], F[i])), a = Math.atan2(dot(d, r), dot(d, u)); while (a - last > PI) a -= TAU; while (a - last < -PI) a += TAU; last = a; ph.push(a); U.push(u); WL.push(Math.pow(len(d) / (len(L[i]) || 1), 2) + 0.01); }
    ph = smooth(ph, WL, 0.115, 1); POSE = []; for (i = 0; i <= N; i++) { var x = cross(U[i], F[i]), y = add(mul(U[i], Math.cos(ph[i])), mul(x, Math.sin(ph[i]))); POSE.push(qOf(cross(y, F[i]), y, F[i])); }
  }
  function flightAxes(t) {
    if (!POSE) poses(); var k = clamp((t - P0) * PHZ, 0, POSE.length - 1.001), i = Math.floor(k), ax = qAxes(slerp(POSE[i], POSE[i + 1], k - i)), r = 0;
    ROLLS.forEach(function (q) { r += q[2] * TAU * smoother(part(t, q[0], q[1])); }); return r ? spin(ax, ax[2], r) : ax;
  }
  var REST = (function () { var d = sub(flyPos(2.7), flyPos(2.0)), f = norm([d[0], 0.24 * Math.sqrt(d[0] * d[0] + d[2] * d[2]), d[2]]), x = norm(cross([0, 1, 0], f)); return [x, cross(f, x), f]; })();
  function faceCam(c, tiltX, tiltZ, up) {         // лист раскрыт к зрителю; up = куда смотрит верхний край
    var y = norm(mad(mul(c.f, -1), c.u, tiltX)), z = norm(mad(add(mul(c.u, up), mul(c.r, tiltZ)), y, -dot(add(mul(c.u, up), mul(c.r, tiltZ)), y))); return [cross(y, z), y, z];
  }
  function q3(ax) { return qOf(ax[0], ax[1], ax[2]); }

  function hero(t) {
    var c = camera(t), p, ax, f = { side: 1, tail: 1, half: 1, wing: 1, eS: 0, eT: 0, eN: 0, curl: 0, flex: 0.12 * Math.sin(t * 17) + 0.10 * Math.sin(t * 11.3), t: t }, seal = 0, scale = 1, on = true, glow = 2.2;
    if (t < 2.5) {                                // лист складывается сам и садится на конёк
      var q = faceCam(c, 0.25, 0.35, 1), k = ease(t, 0.55, 1.62), bob = Math.sin(t * 2.6) * 0.05 * (1 - ease(t, 1.2, 1.7));
      f.tail = ease(t, 0.12, 0.50); f.side = ease(t, 0.36, 0.86); f.half = ease(t, 0.74, 1.18); f.wing = ease(t, 1.04, 1.46); f.curl = 0.5 * (1 - ease(t, 0.3, 0.9));
      p = mad(flyPos(2), [0, 1, 0], (0.46 + bob) * (1 - ease(t, 1.1, 1.62)) - 0.10 * Math.sin(PI * part(t, 1.62, 2.02))); if (t > 2) p = flyPos(t);
      ax = qAxes(slerp(q3(q), q3(REST), k)); if (t > 1.6) ax = spin(ax, ax[0], -0.20 * Math.sin(PI * part(t, 1.62, 2.05)) + 0.015 * Math.sin(t * 46) * part(t, 1.5, 1.9)); if (t > 2) ax = qAxes(slerp(q3(ax), q3(flightAxes(Math.max(t, 2.36))), ease(t, 2.0, 2.5)));
      var sh = 1 - ease(t, 0.85, 1.65); p = mad(p, c.r, 0.95 * sh); scale = lerp(0.60, 1, ease(t, 0.25, 1.35)); glow = 3.2;
    } else if (t < 26.75) { p = flyPos(t); ax = flightAxes(t); f.flex += 0.05; }
    else {
      p = flyPos(Math.min(t, 28.9)); var fl = flightAxes(Math.min(t, 26.9)), face = faceCam(c, 0.10 + 0.10 * Math.sin((t - 28.2) * 4) * ease(t, 28.2, 28.5), 0.10 * Math.sin((t - 27) * 2.6), 1);
      ax = qAxes(slerp(q3(fl), q3(face), ease(t, 26.75, 27.55))); ax = spin(ax, ax[1], TAU * (smoother(part(t, 26.9, 28.15)) - 1));
      f.wing = 1 - ease(t, 26.85, 27.15); f.half = 1 - ease(t, 26.98, 27.32); f.side = 1 - ease(t, 27.14, 27.48); f.tail = 1 - ease(t, 27.28, 27.56); f.curl = 0.35 * Math.sin(PI * part(t, 27.1, 28.0));
      f.eS = ease(t, 27.50, 27.86); f.eT = ease(t, 27.74, 28.06); f.eN = ease(t, 27.96, 28.32); seal = t > 28.24 ? outBack(part(t, 28.24, 28.52)) * (1 + 0.10 * Math.pow(Math.max(0, Math.sin((t - 28.5) * 9.5)), 4) * part(t, 28.5, 28.6)) : 0; glow = 3.4;
      if (t > 28.78) {                            // нырок в щель
        var d = part(t, 28.78, 29.62), B = boxM(0), slot = tp(B, [0, BY + SLOT, BD / 2]), out = norm(td(B, [0, 1.25, 1])), gate = mad(slot, out, 0.90), deep = mad(slot, out, -1.3), hi = add(mix3(p, gate, 0.30), [0, 0.85, 0]);
        var a = soft(Math.min(1, d / 0.62)), b2 = d > 0.62 ? Math.pow((d - 0.62) / 0.38, 1.25) : 0, w = 1 - a; p = d <= 0.62 ? add(add(mul(p, w * w), mul(hi, 2 * w * a)), mul(gate, a * a)) : mix3(gate, deep, b2);
        var bx = norm(td(B, [-1, 0, 0])), en = [bx, cross(out, bx), out]; ax = qAxes(slerp(q3(ax), q3(en), ease(d, 0.12, 0.60))); scale = lerp(1, 0.94, d); if (d >= 1) on = false;
      }
    }
    var s = SIZE * scale * (1 + 0.27 * ease(t, 1.9, 3.0) * (1 - ease(t, 26.3, 27.2))); return { p: p, ax: ax, f: f, seal: seal, on: on, glow: on ? glow : 0, m: mat(mul(ax[0], s), mul(ax[1], s), mul(ax[2], s), p), s: s };
  }

  /* три спутника: желания, зажжённые звёздами, летят рядом и встают короной над ящиком */
  function wishes(t, H) {
    var out = [], c30 = camera(Math.max(t, 29)); STAR_T.forEach(function (t0, i) {
      if (t < t0 + 0.12) return; var k = ease(t, t0 + 0.12, t0 + 1.25), a = t * 3.1 + i * TAU / 3, lag = flyPos(Math.max(LAUNCH, Math.min(t, 26.9) - 0.30 - 0.17 * i)), near = ease(t, 26.6, 27.4), orb = add(add(mix3(lag, mad(H.p, camera(t).r, 0.12), near), mul(H.ax[0], Math.cos(a) * lerp(0.42, 1.42, near))), mul(mix3(H.ax[1], H.ax[2], near), Math.sin(a) * lerp(0.36, 1.30, near)));
      var p = mix3(STARS[i], orb, k); p[1] += Math.sin(PI * k) * 1.1; var e = ease(t, 28.55 + i * 0.12, 29.5 + i * 0.12), cx = lerp(0.745, 0.812, ease(t, 29.6, 31)), home = unproject(c30, cx + [-0.122, 0, 0.122][i], [0.205, 0.115, 0.205][i] + 0.006 * Math.sin(t * 2 + i), 8.6);
      p = mix3(p, home, e); var fl = 1 + 1.6 * Math.exp(-Math.max(0, t - 29.72 - i * 0.13) * 5) * (t > 29.72 + i * 0.13 ? 1 : 0); out.push({ p: p, s: lerp(0.17, 0.42, e) * (0.4 + 0.6 * k), a: lerp(t * 1.6 + i, Math.atan2(c30.p[0] - p[0], c30.p[2] - p[2]) + 0.35 * Math.sin(t * 1.4 + i), e), i: 0.62 * fl, e: e });
    }); return out;
  }

  /* ---- подвижные игрушки ---- */
  function boxMesh() {
    var b = new Mesh(), i, n = 16, R = BW / 2, A = [], red = 0xC11F2B, z = BD / 2; function arc(k, r, y0) { var a = PI * k / n; return [Math.cos(a) * r, y0 + Math.sin(a) * r]; }
    b.ink(0x8A5A3A, M.WOOD, 0, 90); b.box(0, -0.6, 0, 0.62, BY + 0.62, 0.62, 0.5); b.ink(0x8A5A3A, M.WOOD, 0, 160).box(0, BY - 0.14, 0, BW * 0.86, 0.14, BD * 0.9, 0.7, 2); b.at(trs([0, 0, 0])); snowPad(b, 0, -0.12, 0, 3.4, 3.0, 0.62);
    [-1, 1].forEach(function (s) { b.ink(0x6A4632, M.WOOD, 0, 90); b.quad([s * 0.31 - 0.07, BY - 0.72, 0.25], [s * 0.31 + 0.07, BY - 0.72, 0.25], [s * 0.95 + 0.07, BY - 0.12, 0.25], [s * 0.95 - 0.07, BY - 0.12, 0.25]); });
    b.ink(red, M.ENAMEL, 0, 0); for (i = 0; i <= n; i++) A.push(arc(i, R, BY + BH));
    [1, -1].forEach(function (s) { var zz = s * z, c = b.v([0, BY + BH * 0.72, zz], [0, 0.12, s], 0, 0, 1), P = [[R, BY]].concat(A, [[-R, BY]]), id = P.map(function (p) { return b.v([p[0], p[1], zz], [p[0] * 0.10, (p[1] - BY - BH) * 0.10, s], 0, 0, p[1] < BY + 0.1 ? 0.30 : 0.52); }); for (i = 0; i < id.length; i++) { var j = (i + 1) % id.length; if (s > 0) b.t(c, id[i], id[j]); else b.t(c, id[j], id[i]); } });
    b.quad([R, BY, z], [R, BY, -z], [R, BY + BH, -z], [R, BY + BH, z], 1, 1, 0.75, 1); b.quad([-R, BY, -z], [-R, BY, z], [-R, BY + BH, z], [-R, BY + BH, -z], 1, 1, 0.75, 1);
    for (i = 0; i < n; i++) { var a = PI * i / n, a2 = PI * (i + 1) / n, p = A[i], q = A[i + 1], v1 = b.v([p[0], p[1], z], [Math.cos(a), Math.sin(a), 0]), v2 = b.v([p[0], p[1], -z], [Math.cos(a), Math.sin(a), 0]), v3 = b.v([q[0], q[1], -z], [Math.cos(a2), Math.sin(a2), 0]), v4 = b.v([q[0], q[1], z], [Math.cos(a2), Math.sin(a2), 0]); b.t(v1, v2, v3); b.t(v1, v3, v4); }
    // золотые канты по фасаду
    b.ink(0xF2C15A, M.GOLD, 0, 0); [z + 0.015, -z - 0.015].forEach(function (zz) { b.tube([[R - 0.05, BY + 0.04, zz]].concat(A.map(function (p) { return [p[0] * 0.965, BY + BH + (p[1] - BY - BH) * 0.965, zz]; }), [[-R + 0.05, BY + 0.04, zz]]), 0.045, 6, true); });
    b.box(0, BY + 0.0, 0, BW + 0.1, 0.09, BD + 0.1, 1);
    // щель, рамка, эмблема-сердце с завитками
    b.ink(0x0A0608, M.PLAIN, 0, 0).quad([-1.12, BY + SLOT - 0.15, z + 0.012], [1.12, BY + SLOT - 0.15, z + 0.012], [1.12, BY + SLOT + 0.15, z + 0.012], [-1.12, BY + SLOT + 0.15, z + 0.012]);
    b.ink(0xF2C15A, M.GOLD, 0, 0).box(0, BY + SLOT - 0.21, z + 0.05, 2.42, 0.07, 0.12, 1); b.box(-1.17, BY + SLOT - 0.16, z + 0.04, 0.07, 0.34, 0.1, 1); b.box(1.17, BY + SLOT - 0.16, z + 0.04, 0.07, 0.34, 0.1, 1);
    b.at(trs([0, BY + 0.66, z + 0.03], 0, 0.62)); b.ink(0xF7D27A, M.GOLD, 90, 0).plate(heartPts(0.62, 30), 0.06, 0.16, [0, 0.05]);
    function frost(x, y, r, w) { b.at(trs([x, y, z + 0.03])); b.ink(0xF7D27A, M.GOLD, 60, 0); for (var q = 0; q < 6; q++) { var a = q * PI / 3 + PI / 6, c = Math.cos(a), d = Math.sin(a); b.tube([[0, 0, 0], [c * r, d * r, 0]], w, 5); [0.52, 0.76].forEach(function (k) { [-1, 1].forEach(function (e) { var p = a + e * 0.9; b.tube([[c * r * k, d * r * k, 0], [c * r * k + Math.cos(p) * r * 0.26, d * r * k + Math.sin(p) * r * 0.26, 0]], w * 0.8, 4); }); }); } }
    frost(0, BY + 2.06, 0.36, 0.030); frost(-0.80, BY + 0.62, 0.20, 0.022); frost(0.80, BY + 0.62, 0.20, 0.022); [-1, 1].forEach(function (s) { b.at(trs([s * 0.66, BY + 1.92, z + 0.02])); b.ink(0xF7D27A, M.GOLD, 90, 0).plate(starPts(0.13, 0.055, 5), 0.02, 0.05); }); b.at(trs([0, 0, 0]));
    // снежная шапка на своде
    b.ink(SNOWY, M.SNOW); var ids = [], m = 14; for (i = 0; i <= m; i++) { var aa = lerp(0.17, 0.83, i / m) * PI, th = 0.24 * Math.pow(Math.sin((i / m) * PI), 0.45) * (0.85 + 0.3 * noise2(i * 0.7, 2)), row = [], j; for (j = 0; j <= 8; j++) { var zz = (j / 8 - 0.5) * (BD + 0.22), e = Math.pow(Math.sin(j / 8 * PI), 0.35), r3 = R + 0.005 + th * (0.35 + 0.65 * e) * (0.9 + 0.2 * noise2(i * 0.9 + 4, j * 0.8)); row.push(b.v([Math.cos(aa) * r3, BY + BH + Math.sin(aa) * r3, zz], norm([Math.cos(aa), Math.sin(aa) * 1.2, (j / 8 - 0.5) * 1.6 * (1 - e)]))); } ids.push(row); }
    for (i = 0; i < m; i++) for (var w = 0; w < 8; w++) { b.t(ids[i][w], ids[i + 1][w], ids[i + 1][w + 1]); b.t(ids[i][w], ids[i + 1][w + 1], ids[i][w + 1]); }
    [0, 8].forEach(function (e) { for (i = 0; i < m; i++) { var u = lerp(0.17, 0.83, i / m) * PI, u2 = lerp(0.17, 0.83, (i + 1) / m) * PI, zc = (e / 8 - 0.5) * (BD + 0.22), s = e ? 1 : -1, g1 = b.v([Math.cos(u) * (R - 0.01), BY + BH + Math.sin(u) * (R - 0.01), zc], [0, 0, s]), g2 = b.v([Math.cos(u2) * (R - 0.01), BY + BH + Math.sin(u2) * (R - 0.01), zc], [0, 0, s]); b.t(ids[i][e], g1, g2); b.t(ids[i][e], g2, ids[i + 1][e]); } });
    b.ink(0xCFE4FF, M.ICE); for (i = 0; i < 11; i++) { var k2 = (i / 10 - 0.5) * 1.7, h2 = 0.10 + 0.24 * hash(i * 3.1), yy = BY + BH + Math.sqrt(Math.max(0, R * R - k2 * k2)); b.lathe([[0.001, -h2], [0.032, 0]], 5, { x: k2, y: yy, z: z + 0.09 }); }
    // гирлянда по своду и веточка ели
    for (i = 0; i <= 20; i++) { var g = arc(i * n / 20, R + 0.07, BY + BH); bulb(b, g[0], g[1], -z - 0.02, 0.055, i % 3, 0); bulb(b, g[0], g[1], z + 0.07, 0.055, i % 4 === 2 ? 1 : 0, 0); }
    for (i = 0; i < 12; i++) { var c2 = i / 12 * TAU; bulb(b, Math.cos(c2) * 0.40, 0.42 + i * 0.03, Math.sin(c2) * 0.40, 0.05, 0, 0); }
    return b.pack();
  }
  function flapMesh() { var b = new Mesh(); b.ink(0xF2C15A, M.GOLD, 0, 0); b.box(0, -0.36, 0.0, 2.3, 0.36, 0.05, 1, 2); b.tube([[-1.18, 0, 0], [1.18, 0, 0]], 0.05, 6); b.ink(0xC11F2B, M.ENAMEL, 0, 0).box(0, -0.30, 0.03, 2.1, 0.22, 0.04, 1, 2); return b.pack(); }
  function flagMesh() { var b = new Mesh(); b.ink(0xF2C15A, M.GOLD, 0, 0); b.tube([[0, 0, 0], [0, 1.18, 0]], 0.045, 6); b.ball(0, 0, 0, 0.1, 8, 6); b.plate([[0.02, 0.72], [0.66, 0.78], [0.52, 0.96], [0.66, 1.14], [0.02, 1.2]], 0.04, 0.03, [0.28, 0.96]); return b.pack(); }
  function starMesh() { var b = new Mesh(); b.ink(0xFFC24A, M.STAR, 255, 0, 10).plate(starPts(1, 0.43, 5), 0.14, 0.27); return b.pack(); }
  function heartMesh() { var b = new Mesh(); b.ink(0xFFD27A, M.GOLD, 190, 0).plate(heartPts(1, 34), 0.16, 0.30, [0, 0.06]); return b.pack(); }
  function carMesh() {                            // вагончик ступенями, как у настоящего фуникулёра
    var b = new Mesh(), i, s = 0.80; for (i = -1; i <= 1; i++) {
      var z = i * 0.66, y = i * 0.66 * s + 0.30; b.ink(0xB3222C, M.ENAMEL, 0, 0).box(0, y, z, 0.86, 0.34, 0.64, 0.8, 2); b.ink(0xF4E8D2, M.ENAMEL, 0, 0).box(0, y + 0.34, z, 0.84, 0.50, 0.62, 1); b.ink(0xF2C15A, M.GOLD, 0, 0).box(0, y + 0.32, z, 0.89, 0.045, 0.67, 1);
      b.ink(0xFFC36A, M.PANE, 90 + i * 40, 0); [1, -1].forEach(function (d) { [-0.15, 0.15].forEach(function (o) { var X = d * 0.428, a = z + o - 0.115 * d, c = z + o + 0.115 * d; b.quad([X, y + 0.42, c], [X, y + 0.42, a], [X, y + 0.74, a], [X, y + 0.74, c], 1, 1); }); }); [1, -1].forEach(function (d) { var Z = z + d * 0.317; b.quad([-0.3 * d, y + 0.42, Z], [0.3 * d, y + 0.42, Z], [0.3 * d, y + 0.74, Z], [-0.3 * d, y + 0.74, Z], 1, 1); });
      b.ink(0x8E1B25, M.ENAMEL, 0, 0).box(0, y + 0.84, z, 0.94, 0.07, 0.72, 1); b.at(trs([0, 0, 0])); snowPad(b, 0, y + 0.91, z, 0.88, 0.66, 0.10); [-1, 1].forEach(function (d) { bulb(b, d * 0.48, y + 0.86, z - 0.3, 0.045, 0, 0); bulb(b, d * 0.48, y + 0.86, z + 0.3, 0.045, 1, 0); });
    }
    b.ink(0x2A2A33, M.PLAIN, 0, 0); [-0.27, 0.27].forEach(function (x) { b.tube([[x, -0.78 * s + 0.12, -0.92], [x, 0.78 * s + 0.12, 0.92]], 0.06, 5); [-0.7, 0, 0.7].forEach(function (z) { var keep = b.m; b.at(trs([x, z * s + 0.10, z], 0, 1, 0, PI / 2)); b.cyl(0, -0.04, 0, 0.11, 0.11, 0.08, 10); b.at(keep); }); });
    return b.pack();
  }
  function catMeshes() {                          // рыжий кот на коньке крыши: туловище, голова, хвост
    var FUR = 0xD9812F, b = new Mesh(), h = new Mesh(), t = new Mesh(), i;
    b.ink(FUR, M.PLAIN, 0, 0).lathe([[0.001, 0], [0.19, 0.01], [0.225, 0.10], [0.20, 0.24], [0.145, 0.38], [0.10, 0.47], [0.05, 0.52]], 14, { ell: 1.12 }); b.ink(0xF6E3C8, M.PLAIN, 0, 0).ball(0, 0.30, 0.10, 0.115, 10, 8); [-1, 1].forEach(function (s) { b.ink(FUR, M.PLAIN, 0, 0).tube([[s * 0.075, 0.30, 0.14], [s * 0.08, 0.12, 0.20], [s * 0.08, 0.02, 0.22]], 0.042, 6); b.ink(0xF6E3C8, M.PLAIN, 0, 0).ball(s * 0.08, 0.025, 0.24, 0.05, 7, 5); });
    b.ink(0xC4232F, M.PLAIN, 0, 0).tube([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (k) { return [Math.cos(k / 10 * TAU) * 0.115, 0.455, Math.sin(k / 10 * TAU) * 0.125]; }), 0.040, 6, true); b.ink(GOLDEN, M.GOLD, 60, 0).ball(0, 0.415, 0.155, 0.034, 8, 6);
    h.ink(FUR, M.PLAIN, 0, 0).ball(0, 0.12, 0.02, 0.165, 14, 10, { sq: 0.88 }); [-1, 1].forEach(function (s) { h.ink(FUR, M.PLAIN, 0, 0); h.tri([s * 0.145, 0.19, 0.03], [s * 0.035, 0.245, 0.03], [s * 0.125, 0.36, 0.0]); h.tri([s * 0.035, 0.245, 0.03], [s * 0.145, 0.19, 0.03], [s * 0.125, 0.36, 0.0]); h.tri([s * 0.145, 0.19, 0.03], [s * 0.125, 0.36, 0.0], [s * 0.09, 0.2, -0.06]); h.tri([s * 0.09, 0.2, -0.06], [s * 0.125, 0.36, 0.0], [s * 0.035, 0.245, 0.03]); h.tri([s * 0.125, 0.36, 0.0], [s * 0.145, 0.19, 0.03], [s * 0.09, 0.2, -0.06]); h.tri([s * 0.125, 0.36, 0.0], [s * 0.09, 0.2, -0.06], [s * 0.035, 0.245, 0.03]); h.ink(0xF6E3C8, M.PLAIN, 0, 0).ball(s * 0.066, 0.150, 0.128, 0.046, 9, 7); h.ink(0x101014, M.ENAMEL, 0, 0).ball(s * 0.066, 0.152, 0.158, 0.030, 9, 7); });
    h.ink(0xF6E3C8, M.PLAIN, 0, 0); h.ball(-0.035, 0.075, 0.155, 0.048, 8, 6); h.ball(0.035, 0.075, 0.155, 0.048, 8, 6); h.ink(0xD96A72, M.PLAIN, 0, 0).ball(0, 0.105, 0.19, 0.018, 6, 5); for (i = 0; i < 3; i++) h.ink(0xB5601F, M.PLAIN, 0, 0).tube([[(i - 1) * 0.045, 0.262, 0.03], [(i - 1) * 0.05, 0.235, 0.115]], 0.010, 4);
    var P = []; for (i = 0; i <= 14; i++) { var k = i / 14; P.push([0.10 + 0.32 * Math.sin(k * 2.6), 0.05 + 0.05 * Math.sin(k * 6) + (k > 0.6 ? (k - 0.6) * 0.55 : 0), -0.14 - 0.30 * k]); } t.ink(FUR, M.PLAIN, 0, 0).tube(P, function (k) { return lerp(0.052, 0.036, k); }, 7); t.ink(0xF6E3C8, M.PLAIN, 0, 0).ball(P[14][0], P[14][1], P[14][2], 0.045, 7, 5);
    return [b.pack(), h.pack(), t.pack()];
  }
  function skaterMesh(hue) {                      // конькобежцы на льду Есиля
    var b = new Mesh(), c = SUIT[hue % SUIT.length], c2 = SUIT[(hue + 5) % SUIT.length]; function limb(a, m, d, r0, r1, col) { b.ink(col, M.PLAIN, 0, 0).tube([a, m, d], function (k) { return lerp(r0, r1, k); }, 6); }
    limb([-0.06, 0.46, 0], [-0.07, 0.26, 0.05], [-0.07, 0.07, 0.0], 0.068, 0.045, 0x2B3550); limb([0.06, 0.46, 0], [0.10, 0.30, -0.14], [0.13, 0.20, -0.36], 0.068, 0.045, 0x2B3550); b.ink(0xF4F0E8, M.PLAIN, 0, 0).box(-0.07, 0.03, 0.02, 0.085, 0.10, 0.19, 1); b.box(0.13, 0.15, -0.38, 0.085, 0.09, 0.17, 1); b.ink(0xC9D4E6, M.GOLD, 0, 0).box(-0.07, 0.0, 0.02, 0.018, 0.04, 0.24, 1); b.box(0.13, 0.11, -0.38, 0.018, 0.04, 0.22, 1);
    b.ink(c, M.PLAIN, 0, 0).lathe([[0.17, 0.42], [0.135, 0.56], [0.125, 0.72], [0.09, 0.84], [0.05, 0.88]], 10); limb([-0.11, 0.78, 0], [-0.27, 0.72, 0.10], [-0.42, 0.78, 0.16], 0.048, 0.036, c); limb([0.11, 0.78, 0], [0.27, 0.74, -0.08], [0.42, 0.82, -0.12], 0.048, 0.036, c); b.ink(c2, M.PLAIN, 0, 0); b.ball(-0.45, 0.79, 0.17, 0.045, 6, 5); b.ball(0.45, 0.83, -0.13, 0.045, 6, 5); b.tube([[-0.09, 0.86, 0.05], [0, 0.85, 0.11], [0.09, 0.86, 0.05], [0.07, 0.87, -0.06], [-0.07, 0.87, -0.06]], 0.042, 5, true); b.box(-0.05, 0.80, -0.22, 0.07, 0.04, 0.30, 1, 2);
    b.ink(0xF1C9A4, M.PLAIN, 0, 0).ball(0, 0.98, 0.02, 0.098, 9, 7); b.ink(c2, M.PLAIN, 0, 0).lathe([[0.106, 0.99], [0.10, 1.06], [0.05, 1.12], [0.001, 1.14]], 9, { z: 0.012 }); b.ink(0xFFFFFF, M.SNOW).ball(0, 1.16, 0.01, 0.048, 7, 5);
    return b.pack();
  }
  var SUIT = [0xE0323C, 0xF2B632, 0x2E7BD1, 0x35A06B, 0xE8E3D8, 0xD2527A, 0xEE7A2C, 0x5A4FB8];
  function skierMesh(hue) {
    var b = new Mesh(), c = SUIT[hue % SUIT.length], c2 = SUIT[(hue + 3) % SUIT.length]; function limb(a, d, r0, r1, col) { b.ink(col, M.PLAIN, 0, 0).tube([a, mix3(a, d, 0.5), d], function (k) { return lerp(r0, r1, k); }, 6); }
    [-1, 1].forEach(function (s) { b.ink(0xF2C15A, M.ENAMEL, 0, 0).box(s * 0.085, 0.0, 0.02, 0.07, 0.022, 1.05, 1, 2); b.quad([s * 0.085 - 0.035, 0.022, 0.54], [s * 0.085 + 0.035, 0.022, 0.54], [s * 0.085 + 0.035, 0.12, 0.66], [s * 0.085 - 0.035, 0.12, 0.66]); b.ink(0x23262F, M.PLAIN, 0, 0).box(s * 0.085, 0.02, 0, 0.085, 0.10, 0.18, 1); limb([s * 0.085, 0.10, -0.02], [s * 0.095, 0.30, 0.11], 0.052, 0.058, 0x2B3550); limb([s * 0.095, 0.30, 0.11], [s * 0.065, 0.45, -0.05], 0.060, 0.070, 0x2B3550); limb([s * 0.13, 0.74, 0.05], [s * 0.24, 0.58, 0.16], 0.045, 0.040, c); limb([s * 0.24, 0.58, 0.16], [s * 0.20, 0.52, 0.34], 0.040, 0.034, c); b.ink(0xE9DFC8, M.PLAIN, 0, 0).ball(s * 0.20, 0.52, 0.36, 0.045, 6, 5); b.ink(0x99A4BC, M.GOLD, 0, 0).tube([[s * 0.20, 0.54, 0.37], [s * 0.30, 0.04, -0.12]], 0.012, 4); });
    limb([0, 0.44, -0.05], [0, 0.78, 0.07], 0.115, 0.135, c); b.ink(c2, M.PLAIN, 0, 0).tube([[-0.09, 0.80, 0.11], [0, 0.78, 0.16], [0.09, 0.80, 0.11], [0.07, 0.80, 0.0], [-0.07, 0.80, 0.0]], 0.042, 5, true); b.box(0.0, 0.62, -0.12, 0.05, 0.2, 0.03, 1);
    b.ink(0xF1C9A4, M.PLAIN, 0, 0).ball(0, 0.92, 0.11, 0.095, 9, 7); b.ink(c2, M.PLAIN, 0, 0).lathe([[0.104, 0.93], [0.098, 1.0], [0.05, 1.06], [0.001, 1.08]], 9, { z: 0.105 }); b.ink(0xFFFFFF, M.SNOW).ball(0, 1.10, 0.10, 0.045, 7, 5); b.ink(0x15306A, M.ENAMEL, 0, 0).box(0, 0.915, 0.195, 0.13, 0.05, 0.03, 1);
    return b.pack();
  }

  /* ================================================================ *
   *  Шейдеры. Один общий для твёрдых тел, остальные для света и оптики.
   * ================================================================ */
  var GLSL_SKY =
    'uniform vec3 uCam; uniform vec2 uCity; uniform float uT;\n' +
    'float h11(float n){return fract(sin(n*127.1+311.7)*43758.5453);}\n' +
    'float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n' +
    'float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}\n' +
    'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}\n' +
    'vec3 sky(vec3 d){float e=max(d.y,0.);float c=smoothstep(-.15,.95,dot(normalize(d.xz+1e-5),uCity));\n' +
    ' vec3 k=mix(vec3(.0125,.0290,.0920),vec3(.0022,.0055,.0250),1.-exp(-e*4.6));\n' +
    ' k+=vec3(.105,.060,.018)*exp(-e*24.)*(.02+.85*c*c)+vec3(.008,.017,.055)*exp(-e*3.4)*c;return k;}\n';

  var VS_MAIN = '#version 300 es\nprecision highp float;\nlayout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 aA;layout(location=4) in vec2 aU;\n' +
    'uniform mat4 uVP,uM;out vec3 vP,vN;out vec4 vC;flat out vec4 vA;out vec2 vU;\n' +
    'void main(){vec4 w=uM*vec4(aP,1.);vP=w.xyz;vN=mat3(uM)*aN;vC=aC;vA=aA;vU=aU;gl_Position=uVP*w;}';
  var VS_DEPTH = '#version 300 es\nprecision highp float;\nlayout(location=0) in vec3 aP;uniform mat4 uVP,uM;void main(){gl_Position=uVP*uM*vec4(aP,1.);}';
  var FS_DEPTH = '#version 300 es\nprecision mediump float;void main(){}';

  var FS_MAIN = '#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n' +
    'in vec3 vP,vN;in vec4 vC;flat in vec4 vA;in vec2 vU;out vec4 oC;\n' + GLSL_SKY +
    'uniform vec3 uSun,uSunC;uniform mat4 uSM,uSH;uniform sampler2DShadow uShad,uShadH;uniform sampler2D uWarm,uShade,uCityT,uSlope,uStamp,uRoad,uPaper;\n' +
    'uniform vec3 uStarP[3];uniform vec4 uStarOn;uniform vec4 uHero;uniform vec4 uTint;uniform float uDyn;\n' +
    'const float SPAN=48.;\n' +
    'float shadow(vec3 p,vec3 n){vec4 q=uSM*vec4(p+n*.055+uSun*.03,1.);vec3 s=q.xyz*.5+.5;if(s.x<.002||s.x>.998||s.y<.002||s.y>.998)return 1.;float r=0.;float a=h21(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a));\n' +
    ' const vec2 k[6]=vec2[6](vec2(.0,.35),vec2(.55,-.25),vec2(-.62,-.1),vec2(.2,-.85),vec2(-.35,.8),vec2(.9,.45));for(int i=0;i<6;i++)r+=texture(uShad,vec3(s.xy+R*k[i]*.0017,s.z-.0011));return r/6.;}\n' +
    'float shadowH(vec3 p){vec4 q=uSH*vec4(p+uSun*.05,1.);vec3 s=q.xyz*.5+.5;if(s.x<.01||s.x>.99||s.y<.01||s.y>.99||s.z>1.)return 1.;float r=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)r+=texture(uShadH,vec3(s.xy+vec2(x,y)*.006,s.z-.004));return r/9.;}\n' +
    'float act(float g,vec3 p){if(g<.5)return 1.;int i=int(g)-1;float s=i==0?uStarOn.x:i==1?uStarOn.y:uStarOn.z;return .10+.90*smoothstep(0.,.55,s-distance(p.xz,uStarP[i].xz)*.042);}\n' +
    'vec3 warmAt(vec2 xz,vec3 p){vec2 u=(xz+SPAN)/(2.*SPAN);if(u.x<0.||u.x>1.||u.y<0.||u.y>1.)return vec3(0.);vec4 w=texture(uWarm,u);w*=w*4.;float s=w.x+w.y*act(1.,p)+w.z*act(2.,p)+w.w*act(3.,p);return vec3(1.,.50,.165)*s*.92;}\n' +
    'vec3 env(vec3 r){vec3 k=sky(normalize(vec3(r.x,abs(r.y)*.8+.02,r.z)));float b=exp(-abs(r.y)*7.);float az=atan(r.z,r.x);k+=vec3(1.,.55,.2)*b*(.10+.9*pow(vn(vec2(az*9.,2.)),3.)*1.6);k+=vec3(.5,.65,1.)*pow(max(dot(r,uSun),0.),60.)*2.;if(r.y<0.)k=mix(k,vec3(.030,.055,.140),smoothstep(0.,-.5,r.y));return k;}\n' +
    'float hgt(sampler2D s,vec2 u){return texture(s,u).r;}\n' +
    'void main(){\n' +
    ' vec3 N=normalize(vN),V=uCam-vP;float D=length(V);V/=D;int m=int(vA.x+.5);vec3 alb=vC.rgb*vC.rgb;float ao=vC.a;vec3 emi=vec3(0.),spc=vec3(0.);float snow=0.,wrap=.12,gl=0.;bool glass=false,gold=false;float cover=vA.w/255.;\n' +
    ' if(m==6||m==13||m==16){if(dot(N,V)<0.)N=-N;}\n' +
    ' vec2 mu=(vP.xz+SPAN)/(2.*SPAN);bool inMap=all(greaterThan(mu,vec2(.004)))&&all(lessThan(mu,vec2(.996)));\n' +
    // земля: снег, дороги, лёд, следы
    ' if(m==1){snow=1.;alb=vec3(.80,.86,.97);float ice=smoothstep(.35,.75,vC.r);ao=1.;\n' +
    '  if(inMap){ao*=mix(1.,texture(uShade,mu).r,.92);float e=1./2048.;float t0=0.;vec2 gr=vec2(0.);\n' +
    '   vec2 su=(vP.xz-vec2(' + HBOX.x.toFixed(1) + ',' + HBOX.z.toFixed(1) + ')+' + HBOX.s.toFixed(1) + ')/' + (HBOX.s * 2).toFixed(1) + ';\n' +
    '   if(all(greaterThan(su,vec2(.01)))&&all(lessThan(su,vec2(.99)))){float st=texture(uStamp,su).r*31.;float vis=st<.2?1.:smoothstep(st-.05,st+.06,uT);float fresh=st<.2?.6:1.;t0=hgt(uSlope,su)*vis*fresh;gr=vec2(hgt(uSlope,su+vec2(e,0.))-hgt(uSlope,su-vec2(e,0.)),hgt(uSlope,su+vec2(0.,e))-hgt(uSlope,su-vec2(0.,e)))*vis*fresh*1.1;}\n' +
    '   else{t0=hgt(uCityT,mu);gr=vec2(hgt(uCityT,mu+vec2(e,0.))-hgt(uCityT,mu-vec2(e,0.)),hgt(uCityT,mu+vec2(0.,e))-hgt(uCityT,mu-vec2(0.,e)))*.9;}\n' +
    '   float near=1.-smoothstep(16.,34.,D);N=normalize(N+vec3(gr.x,0.,gr.y)*near*.85*(1.-ice));alb*=1.-.20*t0*(1.-ice);ao*=1.-.24*t0;\n' +
    '   float rd=texture(uRoad,mu).r;rd*=smoothstep(.25,.6,rd+(vn(vP.xz*2.7)-.5)*.75);vec2 cb=vP.xz*vec2(3.1,3.1);cb.x+=.5*mod(floor(cb.y),2.);vec2 cf=abs(fract(cb)-.5);float jn=smoothstep(.36,.47,max(cf.x,cf.y));vec3 rc=mix(vec3(.21,.20,.235),vec3(.33,.30,.31),h21(floor(cb)))*(1.-.55*jn);alb=mix(alb,rc,rd*.80*(1.-ice));snow=1.-rd*.8;\n' +
    '   if(ice>.01){float cr=t0*.8+smoothstep(.475,.5,abs(vn(vP.xz*.9)-.5+.5-.5))*0.;float pat=smoothstep(.52,.70,vn(vP.xz*.55+3.)+.25*vn(vP.xz*2.3));vec3 ic=mix(vec3(.030,.075,.150),vec3(.10,.19,.30),vn(vP.xz*.35));ic=mix(ic,vec3(.62,.72,.88),max(pat*.75,cr*.55));alb=mix(alb,ic,ice);snow=mix(snow,pat,ice);gl=ice*(1.-pat*.85);}\n' +
    '  }\n' +
    '  N=normalize(N+vec3(vn(vP.xz*3.1)-.5,0.,vn(vP.xz*3.1+9.)-.5)*.16*snow);wrap=.30;}\n' +
    ' else if(m==12){snow=1.;alb=vec3(.84,.89,.985);wrap=.36;N=normalize(N+(vec3(vn(vP.xz*5.+vP.y*3.),vn(vP.zy*5.),vn(vP.xy*5.))-.5)*.20);}\n' +
    // башни со светящимися окнами
    ' else if(m==2){float sty=vA.y;bool stone=sty>80.;vec2 cs=stone?vec2(.36,.44):vec2(.30,.33);vec2 q=vU/cs,id=floor(q),f=fract(q);float r=h21(id+sty*3.7),w=stone?.24:.09;float win=step(w,f.x)*step(f.x,1.-w)*step(stone?.20:.10,f.y)*step(f.y,stone?.80:.90);float lit=step(stone?.50:.60,r);float flo=step(.92,h21(vec2(id.y,sty)));lit=max(lit,flo*.7);\n' +
    '  vec3 wc=mix(vec3(1.,.55,.20),vec3(1.,.82,.55),h21(id+7.));if(!stone&&r>.93)wc=vec3(.45,.75,1.);float blink=.86+.14*sin(uT*(.4+r)+r*40.);emi=wc*win*lit*(.18+1.15*r*r)*blink*(stone?.95:.80);\n' +
    '  alb=stone?alb*(.86+.14*step(.06,f.y)):mix(alb*.55,vec3(.02,.03,.05),win*.8);if(!stone){glass=true;gl=.85;}else gl=.0;alb*=mix(1.,.55,win);}\n' +
    ' else if(m==3){gold=true;float ga=vA.z<.5?1.:.32+.68*act(vA.z,vP);if(vA.z>.5){vec2 q=vec2(vU.x+.5*mod(floor(vU.y),2.),vU.y);vec2 f=fract(q);float d1=min(min(f.x,1.-f.x),f.y),d2=abs(abs(f.x-.5)*2.-f.y);float ln=1.-smoothstep(.02,.07,min(d1,d2*.5));ga*=.78+.34*h21(floor(q))-.45*ln;}emi=vec3(1.,.56,.16)*(vA.y/255.)*ga*(.55+.5*max(dot(N,V),0.));}\n' +
    ' else if(m==4){glass=true;gl=1.;float k=vA.y/255.;emi=alb*k*k*(.42+.42*vn(vU*3.+uT*.12));alb*=.35;}\n' +
    // черепица чешуёй
    ' else if(m==5){vec2 q=vU/vec2(.17,.135);float rw=floor(q.y);q.x+=.5*mod(rw,2.);vec2 id=vec2(floor(q.x),rw),f=vec2(fract(q.x)-.5,fract(q.y));float ed=f.y-(.5-sqrt(max(0.,.25-f.x*f.x))*.95);float tile=smoothstep(-.02,.06,ed);alb*=(.62+.62*h21(id))*(.55+.45*tile)*(.78+.32*f.y);N=normalize(N+vec3(0.,.18*(1.-f.y),0.)+cross(N,vec3(0.,1.,0.))*f.x*.35);gl=.10;}\n' +
    ' else if(m==6){float nd=vn(vP.xz*17.+vP.y*23.);alb*=.55+.9*nd;float se=vU.y+.13*vU.x+.42*(vn(vP.xz*5.3+vP.y*4.1)-.5)+.16*(nd-.5);float sn=smoothstep(.36,.23,se)*smoothstep(-.05,.18,normalize(vN).y);N=normalize(N+(vec3(vn(vP.xy*13.),vn(vP.yz*13.),vn(vP.zx*13.))-.5)*mix(.9,.35,sn)+vec3(0.,.35*sn,0.));wrap=.35;emi=alb*vec3(.02,.05,.05)*(1.-sn);alb=mix(alb,vec3(.80,.86,.97),sn);snow=sn*.8;}\n' +
    ' else if(m==7){float hue=vA.y;vec3 c=hue<.5?vec3(1.,.62,.20):hue<1.5?vec3(1.,.84,.58):hue<2.5?vec3(1.,.13,.10):hue<3.5?vec3(.22,.50,1.):vec3(1.,.62,.2);float ph=vA.w/255.;float tw=.72+.28*sin(uT*(2.2+ph*2.4)+ph*40.);emi=c*3.0*tw*act(vA.z,vP)*vC.r;alb*=.1;}\n' +
    ' else if(m==8){float r=floor(vU.y/.135);float f=fract(vU.y/.135);alb*=(.74+.40*h11(r*3.1+floor(vU.x*.4)*7.))*(.82+.24*vn(vec2(vU.x*2.6,vU.y*34.)))*(1.-.55*smoothstep(.90,.98,f));gl=.06;}\n' +
    ' else if(m==9){vec2 q=vU/vec2(.15,.075);q.x+=.5*mod(floor(q.y),2.);vec2 f=fract(q);float j=step(.08,f.x)*step(.14,f.y);alb=mix(vec3(.42,.38,.38),alb*(.65+.6*h21(floor(q))),j);}\n' +
    ' else if(m==10){alb=vec3(.55,.75,.98);emi=vec3(.05,.10,.20);gl=.9;glass=true;}\n' +
    ' else if(m==11){float k=.72+.5*h11(vA.y);float g=1.-.55*smoothstep(.1,.62,length(vU-vec2(.5,.42)));emi=vec3(1.,.55,.19)*g*k*2.7*(.95+.05*sin(uT*3.1+vA.y));alb*=.1;}\n' +
    ' else if(m==14){gl=.55;emi=alb*vec3(1.,.62,.40)*uTint.x*ao*ao;alb*=.55+.45*ao;}\n' +
    ' else if(m==15){float k=vU.y/9.;vec2 q=vec2(vU.x,vU.y*1.6);float pn=max(smoothstep(.44,.5,abs(fract(q.x)-.5)),smoothstep(.45,.5,abs(fract(q.y)-.5)));vec3 c=mix(vec3(1.,.50,.16),vec3(1.,.74,.42),k);c=mix(c,vec3(.20,.42,.95),smoothstep(.35,1.,k)*.75);float rb=.55+.45*pow(abs(sin(vU.x*3.1416*.5)),.6);emi=c*(.05+.70*exp(-k*3.8))*(1.-.60*pn)*rb*(.92+.08*sin(uT*.8+k*6.));alb*=vec3(.20,.22,.30);gl=.35;snow=0.;}\n' +
    ' else if(m==16){float a=vA.z>9.?uTint.w:act(vA.z,vP);emi=vec3(1.,.58,.16)*(vA.y/255.)*1.9*a*(.45+.75*max(dot(N,V),0.));gold=true;alb=mix(alb,vec3(.9,.55,.18),.5);}\n' +
    ' else if(m==17){alb*=.92;gl=.15;}\n' +
    ' else if(m==18){alb*=.88+.18*vn(vP.xz*6.+vP.y*9.);}\n' +
    // бумага письма: волокна, просвет, блик по сгибам
    ' else if(m==13){bool inn=dot(normalize(vN),V)>0.;vec4 px=texture(uPaper,vec2(vU.x*.5+(inn?.5:0.),vU.y));alb=px.rgb*px.rgb;bool foil=px.r>.62&&px.g>.42&&px.b<.46&&px.r-px.b>.36;float fb=vn(vU*420.)*.5+vn(vU*vec2(90.,900.))*.5;alb*=.86+.24*fb;N=normalize(N+vec3(fb-.5)*.08);wrap=.42;gl=.16;if(foil)gold=true;}\n' +
    ' if(m!=1&&m!=12&&m!=13&&m!=7&&m!=11&&m!=16&&m!=10&&m!=15&&uDyn<.5){float s=smoothstep(.45,.80,N.y+(vn(vP.xz*4.7)-.5)*.42)*cover;alb=mix(alb,vec3(.84,.89,.985),s);snow=max(snow,s);emi*=1.-s;gl*=1.-s;if(s>.5){gold=false;glass=false;}}\n' +
    ' float nl=dot(N,uSun);float sh=nl>-wrap?shadow(vP,normalize(vN)):0.;sh*=shadowH(vP);float df=max(0.,(nl+wrap)/(1.+wrap));\n' +
    ' float up=N.y*.5+.5;vec3 amb=mix(vec3(.013,.022,.060),vec3(.035,.067,.188),up)*mix(.35,1.,ao);\n' +
    ' if(m!=1&&inMap)ao*=mix(1.,mix(.55,1.,texture(uShade,mu+N.xz*.004).r),exp(-max(0.,vP.y)*2.2));\n' +
    ' vec3 lit=amb+uSunC*df*sh;\n' +
    ' float gy=m==1?0.:max(0.,vP.y);vec3 wl=warmAt(vP.xz+N.xz*.45,vP)*(m==1?mix(.12,1.,smoothstep(.62,.93,normalize(vN).y)):exp(-gy*.42)*(.62-.30*N.y));lit+=wl*mix(.5,1.,ao);\n' +
    // три звезды и само письмо тоже светят
    ' for(int i=0;i<3;i++){float s=i==0?uStarOn.x:i==1?uStarOn.y:uStarOn.z;if(s<=0.)continue;vec3 l=uStarP[i]-vP;float d2=dot(l,l);l/=sqrt(d2);float fl=1.+1.5*exp(-s*2.4);lit+=vec3(1.,.60,.22)*max(0.,(dot(N,l)+.25)/1.25)*4.6*fl*min(1.,s*6.)/(1.+d2*.24);}\n' +
    ' {vec3 l=uHero.xyz-vP;float d2=dot(l,l);l/=sqrt(d2+1e-4);if(m!=13)lit+=vec3(1.,.62,.28)*max(0.,(dot(N,l)+.3)/1.3)*uHero.w/(1.+d2*.9);}\n' +
    ' vec3 col=alb*lit;\n' +
    ' if(snow>.01){vec3 Hh=normalize(uSun+V);col+=vec3(.05,.10,.26)*pow(1.-max(dot(N,V),0.),3.)*.22*snow;vec3 c3=floor(vP*30.);float rn=h31(c3);if(rn>.965&&D<26.){vec3 rnN=normalize(vec3(h31(c3+3.),h31(c3+5.),h31(c3+9.))-.5+N*.9);float s=pow(max(dot(rnN,Hh),0.),70.)*sh+pow(max(dot(rnN,V),0.),40.)*.12*dot(wl,vec3(.6));col+=vec3(.9,1.,1.25)*s*5.*snow*(1.-smoothstep(10.,26.,D));}}\n' +
    ' vec3 Rf=reflect(-V,N);float fr=pow(1.-max(dot(N,V),0.),5.);\n' +
    ' if(gold){vec3 F=vec3(1.,.70,.28);col=F*env(Rf)*(1.15+fr)+F*uSunC*pow(max(dot(Rf,uSun),0.),24.)*sh*1.6+alb*lit*.35;}\n' +
    ' else if(gl>.005){vec3 e=env(Rf);float F=(glass||m==1?.10:m==14?.06:.035)+.9*fr;col+=e*F*gl*(glass?1.5:1.1)+uSunC*pow(max(dot(Rf,uSun),0.),m==14?140.:60.)*sh*gl*(m==14?3.2:1.2);}\n' +
    ' if(m==13){float bk=max(0.,-dot(N,uSun));col+=alb*(uSunC*bk*.42*sh+wl*.35+vec3(.20,.13,.10)*(.65+.35*N.y));col+=vec3(1.,.62,.36)*alb*uTint.x;if(dot(normalize(vN),V)>0.)col+=alb*vec3(.26,.150,.050);}\n' +
    ' col+=emi;\n' +
    ' float fg=1.-exp(-max(0.,D-18.)*.0105);fg*=mix(1.,.62,clamp(vP.y*.05,0.,1.));col=mix(col,sky(normalize(vec3(-V.x,max(-V.y,0.)*.3,-V.z))),clamp(fg,0.,.96));\n' +
    ' oC=vec4(max(col,0.),1.);}';

  var VS_FULL = '#version 300 es\nprecision highp float;out vec2 vU;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));vU=p;gl_Position=vec4(p*2.-1.,1.,1.);}';
  var FS_SKY = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform vec3 uF,uR,uU;uniform vec2 uTan;\n' + GLSL_SKY +
    'void main(){vec2 q=vU*2.-1.;vec3 d=normalize(uF+uR*q.x*uTan.x+uU*q.y*uTan.y);vec3 c=sky(d);\n' +
    ' float az=atan(d.z,d.x),el=asin(clamp(d.y,-1.,1.));\n' +
    // золотая луна: письмо делает петлю на её фоне и уходит, а луна тает в дымке до рамки заголовка
    ' {vec3 m=normalize(vec3(cos(5.515)*.9588,.2840,sin(5.515)*.9588));float cs=dot(d,m);if(cs>.8){float r=acos(min(cs,1.))/.1300,a=smoothstep(.532,.605,vU.x)*smoothstep(12.7,13.6,uT)*(1.-smoothstep(15.3,15.9,uT));vec3 tx=normalize(cross(m,vec3(0.,1.,0.))),ty=cross(tx,m);vec2 q=vec2(dot(d,tx),dot(d,ty))/.1300;float ms=vn(q*2.1+4.)*.6+vn(q*4.6+9.)*.4;float disc=1.-smoothstep(.985,1.015,r);float lim=sqrt(max(0.,1.-r*r));vec3 mc=vec3(1.,.80,.47)*(.55+.45*lim)*(.56+.56*smoothstep(.34,.64,ms));c=mix(c,mc*.52,disc*a);c+=vec3(1.,.66,.28)*(exp(-max(r-1.,0.)*4.)*.10+exp(-max(r-1.,0.)*1.3)*.034)*(1.-disc)*a;}}\n' +
    // тихое сияние только в правой части неба
    ' float ar=smoothstep(.52,.80,vU.x)*smoothstep(.05,.22,el)*(1.-smoothstep(.26,.62,el));if(ar>.001){float w=az*5.+sin(el*9.+uT*.23)*.5+uT*.05;float f=pow(vn(vec2(w*1.7,el*1.3+uT*.04)),2.2)*pow(.5+.5*sin(w*4.+2.*vn(vec2(w*2.,uT*.1))),2.);c+=mix(vec3(.03,.17,.30),vec3(.13,.10,.36),smoothstep(.10,.40,el))*f*ar*.42;}\n' +
    ' oC=vec4(c,1.);}';

  /* глубина резкости: диск по золотому углу, яркие точки превращаются в круги боке */
  var FS_COC = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol,uDep;uniform vec4 uLens;uniform vec2 uPx;\n' +
    'float lin(float z){return uLens.x*uLens.y/(uLens.y-z*(uLens.y-uLens.x));}\n' +
    'void main(){vec3 c=vec3(0.);float k=1e9,s=0.;for(int i=0;i<4;i++){vec2 u=vU+(vec2(i&1,i>>1)-.5)*uPx;vec3 q=texture(uCol,u).rgb;float w=1./(1.+max(q.r,max(q.g,q.b))*.15);c+=q*w;s+=w;k=min(k,texture(uDep,u).r);}float z=lin(k);float co=(z-uLens.z)/z*uLens.w;oC=vec4(c/s,clamp(co,-11.,11.));}';
  var FS_DOF = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol;uniform vec2 uPx;\n' +
    'void main(){vec4 c0=texture(uCol,vU);float cs=abs(c0.a);vec3 col=c0.rgb;float tot=1.,rad=.62,mx=cs;float lod=clamp(cs*.28,0.,1.6);for(float a=0.;rad<10.5;a+=2.39996323){vec2 u=vU+vec2(cos(a),sin(a))*uPx*rad;vec4 s=textureLod(uCol,u,lod);float ss=abs(s.a);if(s.a>c0.a)ss=clamp(ss,0.,cs*1.6);float m=smoothstep(rad-.7,rad+.7,ss);col+=mix(col/tot,s.rgb,m);if(s.a<0.)mx=max(mx,m*ss);tot+=1.;rad+=.85/rad;}oC=vec4(col/tot,mx);}';
  var FS_MIX = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol,uDep,uBlur;uniform vec4 uLens;\n' +
    'float lin(float z){return uLens.x*uLens.y/(uLens.y-z*(uLens.y-uLens.x));}\n' +
    'void main(){vec4 b=texture(uBlur,vU);float z=lin(texture(uDep,vU).r);float co=abs((z-uLens.z)/z*uLens.w);float k=smoothstep(.55,1.7,max(min(co,11.),b.a*step(1.6,b.a)));oC=vec4(mix(texture(uCol,vU).rgb,b.rgb,k),1.);}';

  var FS_DOWN = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol;uniform vec2 uPx;uniform float uTh;\n' +
    'void main(){vec3 c=vec3(0.);float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 q=texture(uCol,vU+vec2(x,y)*uPx).rgb;float w=(2.-abs(float(x)))*(2.-abs(float(y)));if(uTh>0.){float l=max(q.r,max(q.g,q.b));q*=max(0.,l-uTh)/max(l,1e-4);q=min(q,vec3(9.));}c+=q*w;s+=w;}oC=vec4(c/s,1.);}';
  var FS_UP = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol;uniform vec2 uPx;uniform float uTh;\n' +
    'void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(uCol,vU+vec2(x,y)*uPx).rgb*(2.-abs(float(x)))*(2.-abs(float(y)));oC=vec4(c/16.*uTh,1.);}';
  var FS_OUT = '#version 300 es\nprecision highp float;in vec2 vU;out vec4 oC;uniform sampler2D uCol,uBloom;uniform vec4 uPost;uniform vec4 uZone;\n' +
    'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n' +
    'vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}\n' +
    'void main(){vec2 s=vec2(vU.x,1.-vU.y);vec2 zd=max(max(vec2(.03,.12)-s,s-vec2(.52,.53)),0.);float zk=smoothstep(0.,.16,length(zd));vec3 c=texture(uCol,vU).rgb+texture(uBloom,vU).rgb*uPost.x*mix(.30,1.,zk);\n' +
    // мягкая виньетка глубже слева сверху: там живёт заголовок
    ' vec2 z=(s-vec2(.265,.30))/vec2(.40,.36);float g=exp(-dot(z,z)*1.35);c*=1.-uZone.x*g;vec2 e=(s-.5)*vec2(1.02,.98);c*=1.-.62*smoothstep(.22,.82,dot(e,e)*1.75);\n' +
    ' c*=uPost.y;c=aces(c);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,1.12);c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(.0,.004,.016)*(1.-l);\n' +
    ' c+=(h(gl_FragCoord.xy+uPost.z)-.5)/255.*1.6;c=mix(c,vec3(0.),uPost.w);oC=vec4(c,1.);}';

  /* светящиеся и мягкие частицы: снег, искры, дым, ореолы, лучи */
  var VS_FX = '#version 300 es\nprecision highp float;layout(location=0) in vec4 aI;layout(location=1) in vec4 aK;layout(location=2) in vec4 aE;uniform mat4 uVP;uniform vec3 uR,uU;out vec2 vQ;out vec4 vK;out float vZ;flat out vec4 vE;\n' +
    'void main(){vec2 q=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;float c=cos(aE.y),s=sin(aE.y);vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c);vQ=q;vK=aK;vE=aE;vec3 p=aI.xyz+(uR*r.x*aE.z+uU*r.y)*aI.w;vec4 h=uVP*vec4(p,1.);vZ=h.w;gl_Position=h;}';
  var FS_FX = '#version 300 es\nprecision highp float;in vec2 vQ;in vec4 vK;in float vZ;flat in vec4 vE;out vec4 oC;uniform sampler2D uDep;uniform vec4 uLens;uniform vec2 uPx;\n' +
    'float lin(float z){return uLens.x*uLens.y/(uLens.y-z*(uLens.y-uLens.x));}\n' +
    'float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}\n' +
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}\n' +
    'float zn(vec2 px){vec2 s=vec2(px.x*uPx.x,1.-px.y*uPx.y);vec2 d=max(max(vec2(.03,.12)-s,s-vec2(.52,.53)),0.);return .07+.93*smoothstep(0.,.06,length(d));}\n' +
    'void main(){float r=length(vQ);int k=int(vE.x+.5);float a=0.,add=1.;vec3 c=vK.rgb;float soft=.35;\n' +
    ' if(k==0){a=pow(max(0.,1.-r),2.4)*.75+pow(max(0.,1.-r),9.)*1.2;soft=.8;}\n' +
    ' else if(k==1){a=smoothstep(1.,.80,r)*(.72+.28*smoothstep(.35,.9,r));add=0.;soft=.05;}\n' +
    ' else if(k==2){float q=n(vQ*1.7+vE.w*9.)*.6+n(vQ*3.9+vE.w*21.)*.4;a=smoothstep(1.,.15,r+(.5-q)*.75);a*=a;c*=.72+.55*q;add=0.;soft=1.1;}\n' +
    ' else if(k==3){float x=abs(vQ.x),y=abs(vQ.y);a=exp(-r*r*22.)*1.5+(exp(-x*34.)*exp(-y*4.4)+exp(-y*34.)*exp(-x*4.4))*(1.-smoothstep(.7,1.,r));soft=.05;}\n' +
    ' else if(k==4){float w=vE.w;a=smoothstep(w,0.,abs(r-(1.-w)))*.9;soft=.3;}\n' +
    ' else{float an=atan(vQ.y,vQ.x);float s=pow(.5+.5*sin(an*5.+1.5708),10.)+.45*pow(.5+.5*sin(an*13.+vE.w*6.),8.);a=s*pow(max(0.,1.-r),1.7);soft=.6;}\n' +
    ' float oc=0.;if(k==0||k==5){for(int i=0;i<6;i++){float g=float(i)*1.0472+.4;vec2 o=vec2(cos(g),sin(g))*(4.+3.*float(i&1));oc+=clamp((lin(texture(uDep,(gl_FragCoord.xy+o)*uPx).r)-vZ+1.6)/1.4,0.,1.);}oc/=6.;}else oc=clamp((lin(texture(uDep,gl_FragCoord.xy*uPx).r)-vZ)/soft,0.,1.);float zf=zn(gl_FragCoord.xy);if(k==0||k>=4){vec2 s=vec2(gl_FragCoord.x*uPx.x,1.-gl_FragCoord.y*uPx.y);vec2 d=max(max(vec2(.03,.12)-s,s-vec2(.52,.53)),0.);zf*=.12+.88*smoothstep(0.,.17,length(d));}a*=oc*vK.a*zf;a*=smoothstep(.15,.6,vZ);if(a<=.0005)discard;oC=vec4(c*a,(1.-add)*min(a,1.));}';

  var VS_TRAIL = '#version 300 es\nprecision highp float;layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform mat4 uVP;out vec4 vC;out float vS;out float vZ;void main(){vec4 h=uVP*vec4(aP.xyz,1.);vC=aC;vS=aP.w;vZ=h.w;gl_Position=h;}';
  var FS_TRAIL = '#version 300 es\nprecision highp float;in vec4 vC;in float vS;in float vZ;out vec4 oC;uniform sampler2D uDep;uniform vec4 uLens;uniform vec2 uPx;float lin(float z){return uLens.x*uLens.y/(uLens.y-z*(uLens.y-uLens.x));}\n' +
    'float zn(vec2 px){vec2 s=vec2(px.x*uPx.x,1.-px.y*uPx.y);vec2 d=max(max(vec2(.03,.12)-s,s-vec2(.52,.53)),0.);return .07+.93*smoothstep(0.,.06,length(d));}\n' +
    'void main(){float s=abs(vS);float a=(exp(-s*s*5.5)*.55+exp(-s*s*60.)*1.6)*(1.-smoothstep(.8,1.,s))*vC.a;float zs=lin(texture(uDep,gl_FragCoord.xy*uPx).r);a*=clamp((zs-vZ)/.25,0.,1.)*zn(gl_FragCoord.xy);oC=vec4(vC.rgb*a,0.);}';

  /* ================================================================ *
   *  Внутренний объёмный рендер. Всё тяжёлое создаётся в mount один раз.
   * ================================================================ */
  var SUN = norm([0.42, 0.66, -0.50]), SUNC = [0.138, 0.225, 0.505], NEAR = 0.35, FAR = 260;

  function Engine(W, H) {
    var cv = cacheCanvas(W, H), gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl) return null;
    var hdr = gl.getExtension('EXT_color_buffer_float'), lin = gl.getExtension('OES_texture_float_linear'), trash = [], self = this;
    var HDR = hdr ? gl.R11F_G11F_B10F : gl.RGBA8, HDRA = hdr ? gl.RGBA16F : gl.RGBA8;
    if (!hdr) return null;                        // без широкого диапазона боке и свечение не получатся, пусть работает запасной вариант

    function program(vs, fs) {
      var p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(function (d) { var s = gl.createShader(d[0]); gl.shaderSource(s, d[1]); gl.compileShader(s); gl.attachShader(p, s); trash.push(function () { gl.deleteShader(s); }); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('шейдер: ' + gl.getShaderInfoLog(s)); });
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('сборка: ' + gl.getProgramInfoLog(p));
      var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), i; for (i = 0; i < n; i++) { var a = gl.getActiveUniform(p, i), nm = a.name.replace('[0]', ''); u[nm] = gl.getUniformLocation(p, a.name); }
      trash.push(function () { gl.deleteProgram(p); }); return { p: p, u: u };
    }
    function tex(w, h, ifmt, fmt, type, data, filt, wrap, mip) {
      var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      if (data && data.getContext) gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, fmt, type, data); else gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data || null);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE);
      trash.push(function () { gl.deleteTexture(t); }); return t;
    }
    function fbo(color, depth) { var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0); else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0); trash.push(function () { gl.deleteFramebuffer(f); }); return f; }
    function target(w, h, f) { var a = f === HDRA ? [gl.RGBA, gl.HALF_FLOAT] : [gl.RGB, gl.HALF_FLOAT], t = tex(w, h, f, a[0], a[1], null, gl.LINEAR); return { t: t, f: fbo(t), w: w, h: h }; }
    function meshBuf(pk, dyn) {
      var vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, pk.vb, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pk.ib, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 32, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 32, 16); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, 32, 20); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 2, gl.FLOAT, false, 32, 24);
      gl.bindVertexArray(null); trash.push(function () { gl.deleteVertexArray(vao); gl.deleteBuffer(vb); gl.deleteBuffer(ib); }); return { vao: vao, vb: vb, parts: pk.parts, count: pk.ib.length };
    }

    var P = { main: program(VS_MAIN, FS_MAIN), depth: program(VS_DEPTH, FS_DEPTH), sky: program(VS_FULL, FS_SKY), coc: program(VS_FULL, FS_COC), dof: program(VS_FULL, FS_DOF), mix: program(VS_FULL, FS_MIX), down: program(VS_FULL, FS_DOWN), up: program(VS_FULL, FS_UP), out: program(VS_FULL, FS_OUT), fx: program(VS_FX, FS_FX), trail: program(VS_TRAIL, FS_TRAIL) };
    var empty = gl.createVertexArray(); trash.push(function () { gl.deleteVertexArray(empty); });

    /* мир и его карты */
    var world = buildWorld(), pk = world.pack(), stat = meshBuf(pk); self.info = { tris: pk.tris, verts: pk.verts, warn: WARN.slice() };
    var tk = paintTracks();
    var T = {
      warm: tex(MAPN, MAPN, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, packWarm(), gl.LINEAR), shade: tex(MAPN, MAPN, gl.R8, gl.RED, gl.UNSIGNED_BYTE, packShade(), gl.LINEAR),
      city: tex(0, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, tk.city, gl.LINEAR, null, true), slope: tex(0, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, tk.slope, gl.LINEAR, null, true), stamp: tex(0, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, tk.stamp, gl.LINEAR),
      road: tex(0, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, paintRoads(), gl.LINEAR), paper: tex(0, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, paintPaper(), gl.LINEAR, null, true)
    };
    warmF = shadeF = null; world = pk = tk = null;

    /* тени: город один раз и навсегда, письмо отдельной маленькой картой каждый кадр */
    function shadowTex(n) { var t = tex(n, n, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); return { t: t, f: fbo(null, t), n: n }; }
    function ortho(c, half, depth) {
      var z = SUN, x = norm(cross([0, 1, 0], z)), y = cross(z, x), e = mad(c, z, depth / 2);
      return [x[0] / half, y[0] / half, -z[0] * -2 / depth * -1, 0, x[1] / half, y[1] / half, -z[1] * -2 / depth * -1, 0, x[2] / half, y[2] / half, -z[2] * -2 / depth * -1, 0, -dot(x, e) / half, -dot(y, e) / half, dot(z, e) * 2 / depth - 1, 1].map(function (v) { return v; });
    }
    var SHN = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)), shad = shadowTex(SHN), shadH = shadowTex(512), SM = ortho([0, 0, 0], 47, 130), I = trs([0, 0, 0]);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shad.f); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uVP, false, SM); gl.uniformMatrix4fv(P.depth.u.uM, false, I); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    gl.bindVertexArray(stat.vao); gl.drawElements(gl.TRIANGLES, stat.count, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);

    /* кадровые буферы */
    var smp = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, HDR, gl.SAMPLES)[0] || 0), msF = gl.createFramebuffer(), msC = gl.createRenderbuffer(), msD = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, msC); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, HDR, W, H); gl.bindRenderbuffer(gl.RENDERBUFFER, msD); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msF); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msC); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msD); trash.push(function () { gl.deleteFramebuffer(msF); gl.deleteRenderbuffer(msC); gl.deleteRenderbuffer(msD); });
    var colT = tex(W, H, HDR, gl.RGB, gl.HALF_FLOAT, null, gl.LINEAR), depT = tex(W, H, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null, gl.NEAREST), rsF = fbo(colT, depT), hw = W >> 1, hh = H >> 1;
    var half = target(hw, hh, HDRA), blur = target(hw, hh, HDRA), full = target(W, H, HDR), chain = [], q; for (q = 0; q < 5; q++) chain.push(target(Math.max(4, hw >> q), Math.max(4, hh >> q), HDR));
    gl.bindTexture(gl.TEXTURE_2D, half.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('буферы кадра');

    /* подвижные предметы */
    var dyn = {}; self.addMesh = function (name, pack, d) { dyn[name] = meshBuf(pack, d); };
    self.update = function (name, ab) { gl.bindBuffer(gl.ARRAY_BUFFER, dyn[name].vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ab); };
    var FXN = 4200, fxA = new Float32Array(FXN * 12), fxV = gl.createVertexArray(), fxB = gl.createBuffer(); gl.bindVertexArray(fxV); gl.bindBuffer(gl.ARRAY_BUFFER, fxB); gl.bufferData(gl.ARRAY_BUFFER, fxA.byteLength, gl.DYNAMIC_DRAW); for (q = 0; q < 3; q++) { gl.enableVertexAttribArray(q); gl.vertexAttribPointer(q, 4, gl.FLOAT, false, 48, q * 16); gl.vertexAttribDivisor(q, 1); }
    var TRN = 1600, trA = new Float32Array(TRN * 8), trV = gl.createVertexArray(), trB = gl.createBuffer(); gl.bindVertexArray(trV); gl.bindBuffer(gl.ARRAY_BUFFER, trB); gl.bufferData(gl.ARRAY_BUFFER, trA.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16); gl.bindVertexArray(null);
    trash.push(function () { gl.deleteVertexArray(fxV); gl.deleteBuffer(fxB); gl.deleteVertexArray(trV); gl.deleteBuffer(trB); });

    function bind(p, name, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); if (p.u[name]) gl.uniform1i(p.u[name], unit); }
    function pass(p, dst, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, dst); gl.viewport(0, 0, w, h); gl.useProgram(p.p); gl.bindVertexArray(empty); }
    function tri() { gl.drawArrays(gl.TRIANGLES, 0, 3); }

    /* f: { cam, t, items: [{mesh, m, tint}], hero, heroI, stars:[3], fx(push), trail(push), focus, lens, bloom, expo, zone, fade } */
    self.render = function (f) {
      var c = f.cam, tx = c.th * ASPECT, ty = c.th, i, u;
      var view = [c.r[0], c.u[0], -c.f[0], 0, c.r[1], c.u[1], -c.f[1], 0, c.r[2], c.u[2], -c.f[2], 0, -dot(c.r, c.p), -dot(c.u, c.p), dot(c.f, c.p), 1];
      var proj = [1 / tx, 0, 0, 0, 0, 1 / ty, 0, 0, 0, 0, -(FAR + NEAR) / (FAR - NEAR), -1, 0, 0, -2 * FAR * NEAR / (FAR - NEAR), 0], VP = mmul(proj, view), cl = Math.sqrt(c.p[0] * c.p[0] + c.p[2] * c.p[2]) || 1, city = [-c.p[0] / cl, -c.p[2] / cl];
      var lens = [NEAR, FAR, f.focus, f.lens * H / 900];
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
      // тень письма
      var SH = ortho(f.hero, 3.4, 60); gl.bindFramebuffer(gl.FRAMEBUFFER, shadH.f); gl.viewport(0, 0, 512, 512); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uVP, false, SH);
      f.items.forEach(function (d) { if (!d.cast) return; var m = dyn[d.mesh]; gl.uniformMatrix4fv(P.depth.u.uM, false, d.m); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); });
      // сцена
      gl.bindFramebuffer(gl.FRAMEBUFFER, msF); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      u = P.main.u; gl.useProgram(P.main.p); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniformMatrix4fv(u.uM, false, I); gl.uniform3fv(u.uCam, c.p); gl.uniform2fv(u.uCity, city); gl.uniform1f(u.uT, f.t); gl.uniform3fv(u.uSun, SUN); gl.uniform3fv(u.uSunC, SUNC); gl.uniformMatrix4fv(u.uSM, false, SM); gl.uniformMatrix4fv(u.uSH, false, SH);
      gl.uniform3fv(u.uStarP, [].concat(STARS[0], STARS[1], STARS[2])); gl.uniform4f(u.uStarOn, f.stars[0], f.stars[1], f.stars[2], 0); gl.uniform4f(u.uHero, f.hero[0], f.hero[1], f.hero[2], f.heroI); gl.uniform4f(u.uTint, 0, 0, 0, 0); gl.uniform1f(u.uDyn, 0);
      [['uShad', shad.t], ['uShadH', shadH.t], ['uWarm', T.warm], ['uShade', T.shade], ['uCityT', T.city], ['uSlope', T.slope], ['uStamp', T.stamp], ['uRoad', T.road], ['uPaper', T.paper]].forEach(function (d, n) { bind(P.main, d[0], n, d[1]); });
      gl.bindVertexArray(stat.vao); var hx = Math.sqrt(1 + tx * tx), hy = Math.sqrt(1 + ty * ty);
      for (i = 0; i < stat.parts.length; i++) { var s = stat.parts[i], d = sub(s.c, c.p), z = dot(d, c.f); if (z < -s.r || (Math.abs(dot(d, c.r)) - z * tx) / hx > s.r || (Math.abs(dot(d, c.u)) - z * ty) / hy > s.r) continue; gl.drawElements(gl.TRIANGLES, s.count, gl.UNSIGNED_INT, s.off); }
      gl.uniform1f(u.uDyn, 1);
      f.items.forEach(function (d) { var m = dyn[d.mesh]; gl.uniformMatrix4fv(u.uM, false, d.m); gl.uniform4fv(u.uTint, d.tint || [0, 0, 0, 0]); gl.uniform1f(u.uDyn, d.snowy ? 0 : 1); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); });
      // небо за всем
      gl.useProgram(P.sky.p); u = P.sky.u; gl.uniform3fv(u.uCam, c.p); gl.uniform2fv(u.uCity, city); gl.uniform1f(u.uT, f.t); gl.uniform3fv(u.uF, c.f); gl.uniform3fv(u.uR, c.r); gl.uniform3fv(u.uU, c.u); gl.uniform2f(u.uTan, tx, ty); gl.bindVertexArray(empty); gl.depthMask(false); tri();
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msF); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, rsF); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      // оптика
      gl.disable(gl.DEPTH_TEST);
      pass(P.coc, half.f, hw, hh); bind(P.coc, 'uCol', 0, colT); bind(P.coc, 'uDep', 1, depT); gl.uniform4fv(P.coc.u.uLens, lens); gl.uniform2f(P.coc.u.uPx, 1 / W, 1 / H); tri();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, half.t); gl.generateMipmap(gl.TEXTURE_2D); pass(P.dof, blur.f, hw, hh); bind(P.dof, 'uCol', 0, half.t); gl.uniform2f(P.dof.u.uPx, 1 / hw, 1 / hh); tri();
      pass(P.mix, full.f, W, H); bind(P.mix, 'uCol', 0, colT); bind(P.mix, 'uDep', 1, depT); bind(P.mix, 'uBlur', 2, blur.t); gl.uniform4fv(P.mix.u.uLens, lens); tri();
      // след и частицы
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      var tn = 0, strips = []; if (f.trail) f.trail(function (px, py, pz, side, r, g, b, a) { if (tn >= TRN) return; var o = tn++ * 8; trA[o] = px; trA[o + 1] = py; trA[o + 2] = pz; trA[o + 3] = side; trA[o + 4] = r; trA[o + 5] = g; trA[o + 6] = b; trA[o + 7] = a; }, function () { strips.push(tn); });
      if (tn) { gl.useProgram(P.trail.p); u = P.trail.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform4fv(u.uLens, lens); gl.uniform2f(u.uPx, 1 / W, 1 / H); bind(P.trail, 'uDep', 0, depT); gl.bindVertexArray(trV); gl.bindBuffer(gl.ARRAY_BUFFER, trB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, trA.subarray(0, tn * 8)); strips.push(tn); for (i = 0, q = 0; i < strips.length; i++) { if (strips[i] - q > 2) gl.drawArrays(gl.TRIANGLE_STRIP, q, strips[i] - q); q = strips[i]; } }
      var n = 0; if (f.fx) f.fx(function (px, py, pz, size, r, g, b, a, kind, rot, asp, x) { if (n >= FXN || a <= 0.001) return; var o = n++ * 12; fxA[o] = px; fxA[o + 1] = py; fxA[o + 2] = pz; fxA[o + 3] = size; fxA[o + 4] = r; fxA[o + 5] = g; fxA[o + 6] = b; fxA[o + 7] = a; fxA[o + 8] = kind || 0; fxA[o + 9] = rot || 0; fxA[o + 10] = asp || 1; fxA[o + 11] = x || 0; }, lens);
      if (n) { gl.useProgram(P.fx.p); u = P.fx.u; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uR, c.r); gl.uniform3fv(u.uU, c.u); gl.uniform4fv(u.uLens, lens); gl.uniform2f(u.uPx, 1 / W, 1 / H); bind(P.fx, 'uDep', 0, depT); gl.bindVertexArray(fxV); gl.bindBuffer(gl.ARRAY_BUFFER, fxB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fxA.subarray(0, n * 12)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
      gl.disable(gl.BLEND); self.info.fx = n;
      // свечение
      for (i = 0; i < 5; i++) { var src = i ? chain[i - 1] : full; pass(P.down, chain[i].f, chain[i].w, chain[i].h); bind(P.down, 'uCol', 0, src.t); gl.uniform2f(P.down.u.uPx, 1 / src.w, 1 / src.h); gl.uniform1f(P.down.u.uTh, i ? 0 : 0.95); tri(); }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (i = 4; i > 0; i--) { pass(P.up, chain[i - 1].f, chain[i - 1].w, chain[i - 1].h); bind(P.up, 'uCol', 0, chain[i].t); gl.uniform2f(P.up.u.uPx, 1 / chain[i].w, 1 / chain[i].h); gl.uniform1f(P.up.u.uTh, 0.85); tri(); } gl.disable(gl.BLEND);
      pass(P.out, null, W, H); bind(P.out, 'uCol', 0, full.t); bind(P.out, 'uBloom', 1, chain[0].t); gl.uniform4f(P.out.u.uPost, f.bloom, f.expo, f.t % 7, f.fade || 0); gl.uniform4f(P.out.u.uZone, f.zone, 0, 0, 0); tri(); gl.bindVertexArray(null);
      return cv;
    };
    self.lost = function () { return gl.isContextLost(); };
    self.free = function () { trash.forEach(function (d) { d(); }); trash = []; var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.width = cv.height = 1; };
    self.error = function () { return gl.getError(); };
  }

  /* ================================================================ *
   *  Свет, снег, дым, искры. Каждая частица вычисляется прямо из времени.
   * ================================================================ */
  var FLAKES = [], SKYST = [], SPARKS = [], BURST = [];
  (function () {
    var R = rng(31), i; for (i = 0; i < 620; i++) FLAKES.push([R(), R(), R(), R(), R(), R()]);
    for (i = 0; i < 420; i++) SKYST.push([R() * TAU, 0.05 + Math.pow(R(), 1.3) * 0.95, R(), R(), R()]);
    for (i = 0; i < 1600; i++) SPARKS.push([R() * 2 - 1, R() * 2 - 1, R() * 2 - 1, R(), R(), R()]);
    for (i = 0; i < 90; i++) { var a = R() * TAU, z = R() * 2 - 1, q = Math.sqrt(1 - z * z); BURST.push([Math.cos(a) * q, z, Math.sin(a) * q, R(), R()]); }
  })();
  function groupOn(g, x, z, st) { if (!g) return 1; var p = STARS[g - 1], d = Math.sqrt((x - p[0]) * (x - p[0]) + (z - p[2]) * (z - p[2])); return 0.10 + 0.90 * soft(clamp((st[g - 1] - d * 0.042) / 0.55, 0, 1)); }
  function zoneDim(sx, sy) {                      // в небе под заголовком снег и дым почти невидимы
    var a = Math.max(ZONE.x0 - sx, sx - ZONE.x1, 0), b = Math.max(ZONE.y0 - sy, sy - ZONE.y1, 0), d = Math.sqrt(a * a + b * b); return 0.10 + 0.90 * ease(d, 0, 0.06);
  }
  var HUES = [[1, 0.62, 0.22], [1, 0.82, 0.55], [1, 0.20, 0.14], [0.32, 0.58, 1], [0.35, 0.65, 1]];

  function pushFx(push, lens, S0) {
    var t = S0.t, c = S0.cam, H = S0.H, st = S0.stars, i, k, p, q, a, r;
    function P(x, y, z) { var dx = x - c.p[0], dy = y - c.p[1], dz = z - c.p[2], w = dx * c.f[0] + dy * c.f[1] + dz * c.f[2]; if (w < 0.25) return null; var m = 1 / (w * c.th); return [0.5 + 0.5 * (dx * c.r[0] + dy * c.r[1] + dz * c.r[2]) * m / ASPECT, 0.5 - 0.5 * (dx * c.u[0] + dy * c.u[1] + dz * c.u[2]) * m, w]; }
    function blurR(w) { return Math.min(11, Math.abs((w - lens[2]) / w * lens[3])) * 2 / 900 * 2 * c.th * w * 0.5 * 1.35; }   // радиус кружка нерезкости в мире

    // небесные звёзды: справа ярче, под заголовком едва заметны
    for (i = 0; i < SKYST.length; i++) { k = SKYST[i]; q = Math.cos(k[1]); p = [c.p[0] + Math.cos(k[0]) * q * 200, c.p[1] + Math.sin(k[1]) * 200, c.p[2] + Math.sin(k[0]) * q * 200]; r = P(p[0], p[1], p[2]); if (!r || r[0] < -0.02 || r[0] > 1.02 || r[1] < -0.02 || r[1] > 0.6) continue; var right = ease(r[0], 0.50, 0.66), al = (0.25 + 0.75 * k[3]) * (0.7 + 0.3 * Math.sin(t * (1 + 2 * k[2]) + k[4] * 50)) * lerp(0.09, 0.85, right) * ease(k[1], 0.05, 0.22); push(p[0], p[1], p[2], 0.35 + 0.65 * k[3] * k[3], lerp(0.65, 1, k[4]), 0.82, lerp(1, 0.62, k[4]), al, k[3] > 0.93 ? 3 : 0, 0, 1, 0); }

    // дым из труб: клубы поднимаются, расширяются и тают
    for (i = 0; i < smokes.length; i++) { var s = smokes[i]; r = P(s[0], s[1], s[2]); if (!r || r[2] > 34 || r[0] < -0.25 || r[0] > 1.25) continue; for (k = 0; k < 13; k++) { var u = fract(t * 0.155 * (0.8 + 0.4 * s[4]) + k / 13 + s[4]), sw = Math.sin(t * 0.6 + s[4] * 9 + u * 4); p = [s[0] + u * u * 1.15 + sw * 0.16 * u, s[1] + u * 2.5 * s[3], s[2] - u * u * 0.7 + Math.cos(t * 0.5 + u * 5 + s[4] * 7) * 0.14 * u]; q = P(p[0], p[1], p[2]); if (!q) continue; a = Math.sin(PI * Math.pow(u, 0.55)) * 0.30 * zoneDim(q[0], q[1]) * (1 - ease(r[2], 24, 34)) * ease(q[2], 0.8, 2.4); var wm = Math.exp(-u * 4.2); push(p[0], p[1], p[2], 0.13 + 0.52 * u, lerp(0.085, 0.60, wm), lerp(0.125, 0.36, wm), lerp(0.265, 0.24, wm), a, 2, s[4] * 6 + u * 1.5 + k, 1, k * 0.37 + s[4]); } }

    // ореолы ламп и окон
    for (i = 0; i < halos.length; i++) { var h = halos[i]; r = P(h[0], h[1], h[2]); if (!r || r[2] > 95 || r[0] < -0.15 || r[0] > 1.15) continue; a = groupOn(h[5], h[0], h[2], st) * (0.86 + 0.14 * Math.sin(t * 2.1 + h[6] * 40)) * (h[3] > 2 ? 0.12 : 0.24); if (r[0] < ZONE.x1) a *= zoneDim(r[0], r[1]); var hu = HUES[h[4]]; push(h[0], h[1], h[2], h[3] * (1 + Math.min(1.2, r[2] * 0.012)), hu[0], hu[1], hu[2], a, 0); }

    // снег вокруг камеры: редкие хлопья, вблизи превращаются в большие мягкие диски
    var B = [30, 15, 30]; for (i = 0; i < FLAKES.length; i++) { k = FLAKES[i]; var v = [k[0] * B[0] + t * (0.45 + 0.3 * k[3]) + Math.sin(t * (0.7 + k[4]) + k[5] * 9) * 0.35, k[1] * B[1] - t * (0.55 + 0.55 * k[3]), k[2] * B[2] - t * 0.25 + Math.cos(t * (0.6 + k[3]) + k[5] * 7) * 0.35]; p = [0, 1, 2].map(function (e) { var hb = B[e] / 2, d = v[e] - c.p[e] + hb; d -= Math.floor(d / B[e]) * B[e]; return c.p[e] + d - hb; }); r = P(p[0], p[1], p[2]); if (!r || r[2] < 0.7 || r[2] > 17 || r[0] < -0.05 || r[0] > 1.05 || r[1] < -0.05 || r[1] > 1.05) continue; var s0 = 0.017 + 0.021 * k[4], br = blurR(r[2]), sz = Math.sqrt(s0 * s0 + br * br); a = Math.min(0.9, 0.9 * Math.pow(s0 / sz, 1.25) + 0.012) * (1 - ease(r[2], 11, 17)) * ease(r[2], 0.7, 1.6) * zoneDim(r[0], r[1]); push(p[0], p[1], p[2], sz, 0.62, 0.76, 1.05, a, 1); }

    // большие звёзды: до зажжения едва тлеют, потом вспышка, лучи, волна и искры
    for (i = 0; i < 3; i++) {
      var e0 = t - STAR_T[i], sp = STARS[i]; if (e0 < 0) { a = ease(e0, -2.2, -0.05); push(sp[0], sp[1], sp[2], 1.6 + a, 1, 0.62, 0.22, 0.05 + 0.10 * a, 0); continue; }
      var fl = Math.exp(-e0 * 2.1), pop = ease(e0, 0, 0.10); push(sp[0], sp[1], sp[2], 3.0 + 2.6 * fl, 1, 0.58, 0.18, (0.20 + 0.42 * fl) * pop, 0); push(sp[0], sp[1], sp[2], 3.0 + 3.6 * fl * pop, 1, 0.72, 0.34, (0.22 + 0.62 * fl) * pop, 5, t * 0.16 + i, 1, i + 1); push(sp[0], sp[1], sp[2], 2.4 + 2.2 * fl, 1, 0.80, 0.5, (0.16 + 0.40 * fl) * pop, 5, -t * 0.11 + i * 2, 1, i + 4);
      if (e0 < 1.0) { r = e0; push(sp[0], sp[1], sp[2], 0.8 + 2.9 * (1 - Math.pow(1 - r, 3)), 1, 0.66, 0.28, 0.60 * Math.pow(1 - r, 1.6), 4, 0, 1, 0.05 + 0.10 * r); }
      if (e0 < 3.2) for (k = 0; k < BURST.length; k++) { q = BURST[k]; var li = 1.3 + q[3] * 1.8, uu = e0 / li; if (uu > 1) continue; var dd = (1 - Math.exp(-e0 * 2.6)) * (1.6 + 3.8 * q[4]); push(sp[0] + q[0] * dd, sp[1] + q[1] * dd - 0.55 * e0 * e0 * 0.8, sp[2] + q[2] * dd, 0.10 + 0.16 * q[3], 1, 0.70, 0.30, (1 - uu) * (0.75 + 0.25 * Math.sin(t * 19 + k)) * 1.5, 3, k); }
    }

    // золотая пыльца за письмом
    var RATE = 62, n0 = Math.floor((t - 1.7) * RATE), done = 26.7; for (i = Math.max(0, n0 - 120); i <= n0; i++) { var te = LAUNCH + (i / RATE) - 0.02; if (te < LAUNCH || te > done) continue; var age = t - te, life = 0.9 + 1.0 * SPARKS[i % 1600][3]; if (age < 0 || age > life) continue; k = SPARKS[i % 1600]; p = flyPos(te); var dr = 0.16 + age * 0.42; u = 1 - age / life; push(p[0] + k[0] * dr, p[1] + k[1] * dr - 0.32 * age * age, p[2] + k[2] * dr, (0.045 + 0.085 * k[4]) * (0.5 + 0.5 * u), 1, lerp(0.62, 0.86, k[5]), lerp(0.22, 0.55, k[5]), u * (0.65 + 0.35 * Math.sin(t * 23 + i)) * 1.35, 3, i); }

    // волшебство складывания: пыльца кружит вокруг листа
    [[0, 1.75, 0.0], [26.95, 28.7, 1]].forEach(function (w) { if (t < w[0] || t > w[1] + 0.6 || !H.on) return; var env = Math.min(1, (t - w[0]) * 3) * (1 - ease(t, w[1], w[1] + 0.6)); for (var j = 0; j < 46; j++) { var g = SPARKS[j + 300], an = j / 46 * TAU * 3 + t * (2.2 + g[3] * 2.4), rr = 0.7 + 0.9 * g[4] + 0.15 * Math.sin(t * 3 + j), yy = (g[5] - 0.5) * 2.1 + 0.25 * Math.sin(t * 2 + j); push(H.p[0] + c.r[0] * Math.cos(an) * rr + c.f[0] * Math.sin(an) * rr, H.p[1] + yy, H.p[2] + c.r[2] * Math.cos(an) * rr + c.f[2] * Math.sin(an) * rr, 0.05 + 0.08 * g[3], 1, 0.74, 0.36, env * (0.45 + 0.55 * Math.sin(t * 9 + j * 2.1)) * 0.95, 3, j); } });
    if (H.on) push(H.p[0], H.p[1], H.p[2], 1.9, 1, 0.45, 0.20, 0.10 * Math.min(1, H.glow * 0.4), 0);

    // снежный шлейф, когда письмо проносится над самой землёй
    for (i = 0; i < 46; i++) { var ts = Math.floor(t * 34) / 34 - i / 34 - 0.02; if (ts < LAUNCH + 0.4 || ts > 26.4) continue; var ag = t - ts; p = flyPos(ts); var gh = ground(p[0], p[2]), low = 1 - ease(p[1] - gh, 2.6, 4.6); if (low < 0.02) continue; k = SPARKS[Math.floor(ts * 34) % 1600]; push(p[0] + k[0] * 0.5, gh + 0.25 + ag * (0.9 + k[3] * 0.8) - ag * ag * 0.35, p[2] + k[2] * 0.5, 0.26 + ag * 0.72, 0.40, 0.54, 0.90, low * 0.26 * Math.pow(1 - ag / 1.4, 1.5) * ease(ag, 0, 0.12) * (ag < 1.4 ? 1 : 0), 2, k[4] * 6, 1, k[5] * 3); }

    // искры на острых местах нарисованного сердца
    [[0.5, 0.46], [0.0, 0.36]].forEach(function (q) { var tc = lerp(HEART_T0, HEART_T1, q[0]), e = t - tc, al = ease(e, 0.05, 0.25) * (1 - ease(t, 26.7, 27.6)); if (al <= 0) return; p = flyPos(tc); push(p[0], p[1], p[2], q[1] * (1 + 0.10 * Math.sin(t * 5 + q[0] * 9)), 1, 0.74, 0.36, 1.15 * al, 3, 0.25 * Math.sin(t * 0.8)); push(p[0], p[1], p[2], q[1] * 1.5, 1, 0.60, 0.20, 0.30 * al, 0); });

    // старт: снег с конька и вспышка пыльцы
    var L = t - LAUNCH; if (L > -0.1 && L < 1.8) for (k = 0; k < 44; k++) { q = BURST[k]; u = clamp(L / (0.7 + q[3]), 0, 1); if (L < 0 || u >= 1) continue; push(HOME0[0] + q[0] * (0.2 + 1.7 * u), HOME0[1] - 0.2 + Math.abs(q[1]) * 0.9 * u - 0.5 * u * u, HOME0[2] + q[2] * (0.2 + 1.7 * u), 0.10 + 0.34 * u, 0.42, 0.55, 0.88, (1 - u) * 0.32, 2, k, 1, k * 0.31); if (k < 30) push(HOME0[0] + q[0] * 2.6 * u, HOME0[1] + Math.abs(q[1]) * 2.1 * u - 1.0 * u * u, HOME0[2] + q[2] * 2.6 * u, 0.07 + 0.07 * q[4], 1, 0.72, 0.30, (1 - u) * 1.2, 3, k); }

    // снежные веера лыжников
    SKI.forEach(function (o, j) { var kk = (t - o.t0) / o.dur; if (kk <= 0.02 || kk >= 0.97) return; for (var m = 0; m < 9; m++) { var ag = m * 0.055 + fract(t * 9) * 0.055, k0 = kk - ag / o.dur; if (k0 < 0) continue; var w0 = skiAt(o, k0), w1 = skiAt(o, k0 + 0.012), dx = w1[0] - w0[0], g2 = SPARKS[(m * 13 + j * 57) % 1600]; push(w0[0] - Math.sign(dx) * (0.12 + ag * 1.6) + g2[0] * 0.12, w0[1] + 0.08 + ag * 0.9 - ag * ag * 1.8, w0[2] + g2[2] * 0.14, 0.09 + ag * 0.42, 0.50, 0.64, 0.95, Math.max(0, 0.34 - ag * 0.62) * Math.min(1, Math.abs(dx) * 22), 2, m + j, 1, m * 0.4 + j); } });

    // спутники-желания
    S0.wish.forEach(function (w, j) { push(w.p[0], w.p[1], w.p[2], 0.62 + 0.95 * w.e, 1, 0.60, 0.20, 0.26 * w.i, 0); push(w.p[0], w.p[1], w.p[2], 0.50 + 0.95 * w.e, 1, 0.78, 0.42, 0.30 * w.i, 3, t * 0.4 + j); });

    // ящик проглотил письмо: искры, волна тепла
    var D = t - 29.62; if (D > 0) { var bm = tp(boxM(0), [0, BY + SLOT, BD / 2 + 0.15]), tb = tp(boxM(0), [0, BY + BH + 1.3, 0]); push(bm[0], bm[1], bm[2], 1.2 + 1.8 * D, 1, 0.55, 0.22, 0.85 * Math.exp(-D * 3.2), 0); for (k = 0; k < 74; k++) { q = BURST[k]; u = D / (0.8 + q[3] * 1.1); if (u >= 1) continue; var sp2 = (1 - Math.exp(-D * 3.4)) * (0.9 + 1.9 * q[4]); push(lerp(bm[0], tb[0], q[4]) + q[0] * sp2, lerp(bm[1], tb[1], q[4]) + (0.35 + Math.abs(q[1])) * sp2 - 1.1 * D * D, lerp(bm[2], tb[2], q[4]) + q[2] * sp2, 0.07 + 0.11 * q[3], 1, 0.72, 0.32, (1 - u) * 1.35 * (0.7 + 0.3 * Math.sin(t * 21 + k)), 3, k); } }
  }
  var HOME0 = flyPos(2);

  /* золотая лента за письмом: тонкие следы с концов крыльев и широкий средний */
  function pushTrail(put, cut, S0) {
    var t = S0.t, c = S0.cam; if (t < 2.12 || t > 28.6) return; var long = 1.05 + 2.5 * ease(t, 23.5, 25.7) * (1 - ease(t, 26.2, 27.4)), end = Math.min(t, 26.85), n = 92, i, j, fadeAll = 1 - ease(t, 27.0, 28.3), hrt = ease(t, 23.3, 24.0) * (1 - ease(t, 26.6, 27.6));
    var spiral = ease(t, 20.4, 21.2) * (1 - ease(t, 22.6, 23.2)); long += 0.9 * spiral;
    [[0, 0.115, 1.0], [-1, 0.045, 0.75], [1, 0.045, 0.75]].forEach(function (w) {
      if (w[0]) { w = [w[0], w[1], w[2] * (1 - ease(t, 19.7, 20.3))]; if (w[2] < 0.01) return; }
      var pts = []; for (i = 0; i <= n; i++) { var te = end - long * i / n; if (te < LAUNCH + 0.05) break; var p = flyPos(te); if (w[0]) { if (te < 2.85) break; var ax = flightAxes(te); p = mad(mad(p, ax[0], w[0] * 0.93), ax[2], -0.62); p = mad(p, ax[1], 0.14); } else p = mad(p, [0, 1, 0], -0.02); pts.push([p, t - te]); }
      cut(); for (j = 0; j < pts.length; j++) { var a = pts[Math.max(0, j - 1)][0], b = pts[Math.min(pts.length - 1, j + 1)][0], d = sub(b, a), sd = norm(cross(d, sub(pts[j][0], c.p))), k = pts[j][1] / (long + t - end), gap = len(sub(pts[j][0], S0.H.p)), al = Math.pow(1 - k, 1.3) * ease(j, 0, 5) * (w[0] ? 1 : ease(gap, 0.75, 1.5)) * w[2] * fadeAll * (0.75 + 0.25 * Math.sin(j * 1.3 - t * 12)), wd = w[1] * (w[0] ? 1 : 1 + 1.5 * hrt + 0.7 * spiral) * (0.45 + 0.75 * Math.sin(Math.min(1, k * 3) * PI / 2)) * (1 - 0.6 * k); var turn = 1, eye = sub(pts[j][0], c.p), s1, s2; if (j && j < pts.length - 1) { s1 = sub(pts[j][0], a); s2 = sub(b, pts[j][0]); turn = dot(norm(s1), norm(s2)); wd *= clamp(turn * 1.6 - 0.6, 0.35, 1); }
        function pair(p, e, k2) { var L = mad(p, e, wd), R = mad(p, e, -wd); put(L[0], L[1], L[2], 1, 1, 0.60, 0.20, al * k2); put(R[0], R[1], R[2], -1, 1, 0.60, 0.20, al * k2); }
        if (turn < 0.55) { var e1 = norm(cross(s1, eye)), e2 = norm(cross(s2, eye)); pair(pts[j][0], e1, 1.25); pair(mad(pts[j][0], norm(s1), wd * 1.1), e1, 0); cut(); pair(mad(pts[j][0], norm(s2), -wd * 1.1), e2, 0); pair(pts[j][0], e2, 1.25); } else pair(pts[j][0], sd, 1.25);   // на остром углу лента мягко обрывается и начинается снова
      }
    });
  }

  /* ================================================================ *
   *  Запасной вариант без WebGL2: та же камера, тот же полёт и те же частицы,
   *  но город собран из заранее нарисованных картонных карточек.
   * ================================================================ */
  function softKit() {
    var K = { s: {}, glow: {} }, R = rng(3);
    function make(name, w, h, fn) { var c = cacheCanvas(w, h); fn(c.getContext('2d'), w, h); K.s[name] = c; }
    function poly(g, pts, col) { g.fillStyle = col; g.beginPath(); pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill(); }
    function lin(g, x0, y0, x1, y1, stops) { var q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(function (s) { q.addColorStop(s[0], s[1]); }); return q; }
    function star(g, x, y, r, col) { poly(g, starPts(r, r * 0.43, 5).map(function (p) { return [x + p[0], y - p[1]]; }), col); }
    function wins(g, x, y, w, h, nx, ny, warm) { var cw = w / nx, ch = h / ny, i, j; for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) { var r = R(); if (r < 0.42) continue; g.fillStyle = r > 0.95 && !warm ? '#8fd0ff' : r > 0.75 ? '#ffe2a0' : '#e9a955'; g.globalAlpha = 0.5 + 0.5 * R(); g.fillRect(x + i * cw + cw * 0.16, y + j * ch + ch * 0.18, cw * 0.68, ch * 0.64); } g.globalAlpha = 1; }
    [['#c98a35', '#8a5a22'], ['#a93a33', '#702420'], ['#3b6f86', '#26495c'], ['#d9c4a0', '#9b8768']].forEach(function (c, v) { make('house' + v, 240, 200, function (g) {
      poly(g, [[12, 96], [150, 96], [150, 192], [12, 192]], lin(g, 0, 96, 0, 192, [[0, c[1]], [1, c[0]]])); poly(g, [[150, 192], [150, 96], [190, 44], [230, 96], [230, 192]], lin(g, 0, 60, 0, 192, [[0, c[0]], [1, c[1]]])); g.fillStyle = '#8e4a3a'; g.fillRect(70, 14, 20, 40); g.fillStyle = '#eef4ff'; g.fillRect(66, 8, 28, 9);
      poly(g, [[0, 104], [42, 38], [192, 38], [150, 104]], '#7a3a34'); poly(g, [[4, 96], [40, 34], [194, 34], [236, 98], [226, 100], [190, 50], [158, 98], [120, 92], [80, 99], [40, 91]], '#e6eeff');
      [[36, 122], [92, 122], [176, 128]].forEach(function (p) { g.fillStyle = '#f4e8d2'; g.fillRect(p[0] - 4, p[1] - 4, 36, 38); g.fillStyle = lin(g, 0, p[1], 0, p[1] + 30, [[0, '#ffd98a'], [1, '#ffb347']]); g.fillRect(p[0], p[1], 28, 30); g.fillStyle = '#f4e8d2'; g.fillRect(p[0] + 13, p[1], 2, 30); g.fillRect(p[0], p[1] + 14, 28, 2); });
      for (var i = 0; i < 13; i++) { g.fillStyle = ['#ffe0a0', '#ff6a50', '#ffe0a0', '#8ab8ff'][i % 4]; g.beginPath(); g.arc(10 + i * 12, 106 + (i % 2) * 3, 2.6, 0, TAU); g.fill(); } poly(g, [[0, 192], [240, 192], [232, 200], [8, 200]], '#dfe8fb');
    }); });
    function firTree(g, w, h, y0, tiers, lit) {
      var i, j; for (i = 0; i < tiers; i++) { var k = i / tiers, yy = h - 8 - (h - 8 - y0) * k, r = w * 0.48 * Math.pow(1 - k, 0.9) + 2, top = yy - (h - y0) / tiers * 1.8, pts = [[w / 2, Math.max(y0, top)]], n = 9; for (j = 0; j <= n; j++) pts.push([w / 2 + r * (1 - 2 * j / n), yy + (j % 2 ? -6 : 3) * h / 260]); poly(g, pts, lin(g, 0, top, 0, yy, [[0, '#245a50'], [1, '#143c39']]));
        for (j = 0; j < n; j += 1) { var e = R(); if (e < 0.24) continue; var x = w / 2 + r * (1 - 2 * (j + 0.3 + 0.4 * R()) / n); g.fillStyle = 'rgba(228,237,255,' + (0.45 + 0.45 * e) + ')'; g.beginPath(); g.ellipse(x, yy - (3 + 5 * R()) * h / 420, r / n * (0.7 + 0.6 * R()), (2.0 + 2.4 * e) * h / 420, 0, 0, TAU); g.fill(); } }
      if (lit) for (i = 0; i < lit; i++) { var q = Math.pow(i / lit, 0.9), a = i * 2.399, px = w / 2 + Math.cos(a) * w * 0.42 * Math.pow(1 - q, 0.9), py = h - 16 - (h - 26 - y0) * q; if (lit > 60 && i % 6 === 0) star(g, px, py, w * 0.022, '#ffd878'); else { g.fillStyle = ['#ffe0a0', '#ff6048', '#ffd070', '#7fb4ff'][i % 4]; g.beginPath(); g.arc(px, py, Math.max(1.6, w * 0.008), 0, TAU); g.fill(); } }
    }
    make('fir', 150, 240, function (g, w, h) { firTree(g, w, h, 4, 6, 0); }); make('firs', 150, 260, function (g, w, h) { firTree(g, w, h, 24, 6, 26); star(g, 75, 18, 16, '#ffd878'); });
    make('tree0', 420, 640, function (g, w, h) { firTree(g, w, h, 6, 12, 60); }); make('tree1', 420, 640, function (g, w, h) { firTree(g, w, h, 6, 12, 420); });
    make('lamp', 44, 200, function (g) { g.fillStyle = '#25345a'; g.fillRect(20, 40, 4, 156); g.fillRect(14, 188, 16, 10); g.fillStyle = '#fff0c8'; g.beginPath(); g.arc(22, 30, 9, 0, TAU); g.fill(); poly(g, [[8, 22], [36, 22], [22, 6]], '#dfe8fb'); });
    ['#c4232f', '#2e6fc0', '#2f8a62'].forEach(function (c, v) { make('stall' + v, 220, 180, function (g) { g.fillStyle = '#7c4a2c'; g.fillRect(28, 76, 164, 96); g.fillStyle = lin(g, 0, 80, 0, 126, [[0, '#ffd890'], [1, '#ffae48']]); g.fillRect(40, 82, 140, 44); g.fillStyle = '#a5683e'; g.fillRect(24, 122, 172, 50); for (var i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4e8d2' : c; g.beginPath(); g.moveTo(34 + i * 19, 28); g.lineTo(34 + (i + 1) * 19, 28); g.lineTo(12 + (i + 1) * 24.5, 84); g.lineTo(12 + i * 24.5, 84); g.fill(); } g.fillStyle = '#e6eeff'; g.beginPath(); g.ellipse(110, 26, 84, 13, 0, 0, TAU); g.fill(); }); });
    make('man', 110, 160, function (g) { [[126, 34], [84, 25], [50, 18]].forEach(function (q) { var d = g.createRadialGradient(48, q[0] - 8, 2, 55, q[0], q[1]); d.addColorStop(0, '#ffffff'); d.addColorStop(1, '#b9c9ee'); g.fillStyle = d; g.beginPath(); g.arc(55, q[0], q[1], 0, TAU); g.fill(); }); g.fillStyle = '#c4232f'; g.fillRect(38, 63, 34, 8); g.fillRect(62, 66, 9, 28); poly(g, [[56, 50], [82, 54], [56, 57]], '#e8792b'); g.fillStyle = '#1d2740'; g.fillRect(32, 32, 46, 5); g.fillRect(41, 8, 28, 26); [[48, 46], [62, 46], [55, 84], [55, 97]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 2.4, 0, TAU); g.fill(); }); });
    make('baiterek', 300, 680, function (g) { g.fillStyle = '#c9b9a8'; g.fillRect(20, 654, 260, 20); g.fillStyle = lin(g, 0, 160, 0, 650, [[0, '#9fd8ff'], [1, '#5a92c4']]); g.fillRect(126, 170, 48, 484); g.lineWidth = 5; for (var i = 0; i < 9; i++) for (var s = -1; s <= 1; s += 2) { g.strokeStyle = s > 0 ? '#dbe2f4' : '#a9b6d8'; g.beginPath(); for (var j = 0; j <= 24; j++) { var k = j / 24, yy = 650 - k * 520, r = 58 - 26 * Math.sin(Math.min(1, k * 1.25) * PI / 2) + 78 * Math.pow(Math.max(0, (k - 0.62) / 0.38), 1.9), x = 150 + Math.cos(i / 9 * TAU + s * k * 1.15) * r; if (j) g.lineTo(x, yy); else g.moveTo(x, yy); } g.stroke(); } var d = g.createRadialGradient(125, 60, 8, 150, 82, 78); d.addColorStop(0, '#fff2b8'); d.addColorStop(0.45, '#f5bd48'); d.addColorStop(1, '#a8661a'); g.fillStyle = d; g.beginPath(); g.arc(150, 82, 76, 0, TAU); g.fill(); g.strokeStyle = 'rgba(219,226,244,.7)'; g.lineWidth = 3; [-52, -26, 0, 26, 52].forEach(function (e) { g.beginPath(); g.ellipse(150, 82, Math.abs(e) + 1, 78, 0, 0, TAU); g.stroke(); }); });
    make('waves', 460, 670, function (g) { [[80, 20, '#1f5f78'], [230, 120, '#1c5470'], [380, 210, '#236a74']].forEach(function (d) { g.save(); g.beginPath(); for (var j = 0; j <= 40; j++) { var k = j / 40; g.lineTo(d[0] - 62 + Math.sin(k * 5.4 + d[0]) * 16, 664 - (664 - d[1]) * k); } for (j = 40; j >= 0; j--) { k = j / 40; g.lineTo(d[0] + 62 + Math.sin(k * 5.4 + d[0]) * 16, 664 - (664 - d[1]) * k); } g.closePath(); g.fillStyle = d[2]; g.fill(); g.clip(); wins(g, d[0] - 80, d[1], 160, 664 - d[1], 12, Math.round((664 - d[1]) / 15)); g.restore(); }); });
    [0, 1, 2].forEach(function (v) { make('slab' + v, 150, 620, function (g) { var y0 = v === 1 ? 90 : 8; if (v === 1) poly(g, [[75, 0], [79, 92], [71, 92]], '#f2c15a'); (v === 1 ? [[14, 290, 122], [28, 170, 94], [42, 90, 66]] : [[12, y0, 126]]).forEach(function (q) { g.fillStyle = lin(g, q[0], 0, q[0] + q[2], 0, [[0, '#2b4c78'], [1, '#14264a']]); g.fillRect(q[0], q[1], q[2], 616 - q[1]); wins(g, q[0] + 3, q[1] + 6, q[2] - 6, 606 - q[1], Math.round(q[2] / 13), Math.round((606 - q[1]) / 15)); g.fillStyle = '#e6eeff'; g.fillRect(q[0] - 2, q[1] - 4, q[2] + 4, 7); }); }); });
    make('triumph', 320, 700, function (g) { g.fillStyle = '#f2c15a'; g.fillRect(157, 26, 6, 100); star(g, 160, 24, 22, '#ffd878'); poly(g, [[160, 90], [196, 190], [124, 190]], '#2f8a78'); [[24, 560, 272], [56, 410, 208], [84, 290, 152], [106, 186, 108]].forEach(function (q) { g.fillStyle = lin(g, q[0], 0, q[0] + q[2], 0, [[0, '#d9be95'], [1, '#8d7454']]); g.fillRect(q[0], q[1], q[2], 694 - q[1]); wins(g, q[0] + 6, q[1] + 14, q[2] - 12, 130, Math.round(q[2] / 18), 7, true); g.fillStyle = '#eef3ff'; g.fillRect(q[0] - 4, q[1] - 4, q[2] + 8, 9); [q[0] + 2, q[0] + q[2] - 26].forEach(function (x) { poly(g, [[x + 12, q[1] - 62], [x + 26, q[1] - 2], [x - 2, q[1] - 2]], '#2f8a78'); }); }); });
    make('akorda', 480, 470, function (g) { g.fillStyle = '#e9e4da'; g.fillRect(10, 440, 460, 26); g.fillRect(38, 330, 404, 112); g.fillStyle = '#cfc4ae'; g.fillRect(130, 246, 220, 84); wins(g, 50, 344, 380, 86, 20, 3, true); wins(g, 140, 258, 200, 62, 10, 2, true); g.fillStyle = '#fbf7ef'; for (var i = 0; i < 15; i++) g.fillRect(44 + i * 27, 334, 9, 108); g.fillRect(180, 206, 120, 42); var d = g.createRadialGradient(210, 150, 6, 240, 180, 80); d.addColorStop(0, '#7fb8ff'); d.addColorStop(1, '#1f4f9c'); g.fillStyle = d; g.beginPath(); g.ellipse(240, 206, 64, 84, 0, PI, TAU); g.fill(); g.fillStyle = '#f2c15a'; g.fillRect(237, 20, 6, 106); g.fillRect(178, 203, 124, 7); g.fillStyle = '#eef3ff'; g.fillRect(34, 324, 412, 8); });
    make('pyramid', 520, 350, function (g) { poly(g, [[260, 4], [510, 340], [10, 340]], lin(g, 0, 0, 0, 340, [[0, '#ffe09a'], [0.36, '#ffc860'], [0.40, '#b9ac9c'], [1, '#7d7488']])); poly(g, [[260, 4], [510, 340], [330, 340]], 'rgba(20,24,60,.28)'); g.strokeStyle = 'rgba(246,236,214,.7)'; g.lineWidth = 3; for (var j = 1; j < 5; j++) { var k = j / 5; g.beginPath(); g.moveTo(260 - 250 * k, 4 + 336 * k); g.lineTo(260 + 250 * k, 4 + 336 * k); g.stroke(); for (var i = 0; i < j; i++) { g.beginPath(); g.moveTo(260 - 250 * k + 500 * k * (i + 0.5) / j, 4 + 336 * (j - 1) / 5); g.lineTo(260 - 250 * k + 500 * k * i / j, 4 + 336 * k); g.stroke(); } } });
    make('sphere', 400, 350, function (g) { var d = g.createRadialGradient(150, 110, 10, 200, 165, 160); d.addColorStop(0, '#bfe6ff'); d.addColorStop(0.5, '#4f97cf'); d.addColorStop(1, '#1c4680'); g.fillStyle = '#9fb6d8'; g.fillRect(40, 322, 320, 22); g.fillStyle = d; g.beginPath(); g.arc(200, 168, 158, 0, TAU); g.fill(); g.strokeStyle = 'rgba(220,235,250,.5)'; g.lineWidth = 2; for (var i = 0; i < 7; i++) { g.beginPath(); g.ellipse(200, 168, i * 26 + 1, 158, 0, 0, TAU); g.stroke(); var y = -130 + i * 43; g.beginPath(); g.ellipse(200, 168 + y, Math.sqrt(158 * 158 - y * y), 10, 0, 0, TAU); g.stroke(); } });
    make('khan', 560, 600, function (g) { var P = [], k, i; for (i = 0; i <= 24; i++) { k = i / 24; P.push([300 - 60 * Math.pow(k, 1.4) - (262 * Math.pow(1 - k, 1.75) + 5), 588 - 440 * k]); } for (i = 24; i >= 0; i--) { k = i / 24; P.push([300 - 60 * Math.pow(k, 1.4) + (246 * Math.pow(1 - k, 1.75) + 5), 588 - 440 * k]); } poly(g, P, lin(g, 0, 150, 0, 588, [[0, '#4a5f9c'], [0.5, '#c79a63'], [1, '#ffd48a']])); g.strokeStyle = 'rgba(244,240,232,.55)'; g.lineWidth = 2; for (var s = -6; s <= 6; s++) { g.beginPath(); for (i = 0; i <= 24; i++) { k = i / 24; var x = 300 - 60 * Math.pow(k, 1.4) + s / 6.4 * (250 * Math.pow(1 - k, 1.75) + 4), y = 588 - 440 * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); } g.strokeStyle = '#f4f0e8'; g.lineWidth = 6; g.beginPath(); g.moveTo(240, 156); g.lineTo(206, 6); g.stroke(); });
    make('car', 200, 170, function (g) { for (var i = 0; i < 3; i++) { var x = 8 + i * 62, y = 84 - i * 34; g.fillStyle = '#b3222c'; g.fillRect(x, y + 42, 58, 26); g.fillStyle = '#f4e8d2'; g.fillRect(x, y + 6, 58, 36); g.fillStyle = '#ffd27a'; g.fillRect(x + 6, y + 12, 20, 24); g.fillRect(x + 32, y + 12, 20, 24); g.fillStyle = '#e6eeff'; g.fillRect(x - 3, y - 2, 64, 8); } });
    for (var h = 0; h < 8; h++) (function (v) { var c = '#' + ('000000' + SUIT[v].toString(16)).slice(-6); make('ski' + v, 90, 120, function (g) { g.strokeStyle = '#f2c15a'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 112); g.lineTo(80, 106); g.moveTo(14, 118); g.lineTo(86, 112); g.stroke(); g.strokeStyle = '#2b3550'; g.lineWidth = 12; g.beginPath(); g.moveTo(44, 72); g.lineTo(56, 90); g.lineTo(44, 108); g.stroke(); g.strokeStyle = c; g.lineWidth = 22; g.beginPath(); g.moveTo(42, 70); g.lineTo(50, 46); g.stroke(); g.lineWidth = 9; g.beginPath(); g.moveTo(50, 46); g.lineTo(70, 62); g.stroke(); g.strokeStyle = '#99a4bc'; g.lineWidth = 2; g.beginPath(); g.moveTo(72, 60); g.lineTo(54, 114); g.stroke(); g.fillStyle = '#f1c9a4'; g.beginPath(); g.arc(54, 26, 11, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(53, 22, 12, PI, TAU); g.fill(); }); })(h);
    make('box', 360, 440, function (g) { g.fillStyle = '#7c4a2c'; g.fillRect(150, 350, 60, 80); g.fillStyle = '#e6eeff'; g.beginPath(); g.ellipse(180, 432, 150, 30, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(30, 360); g.lineTo(30, 190); g.arc(180, 190, 150, PI, TAU); g.lineTo(330, 360); g.closePath(); g.fillStyle = lin(g, 0, 40, 0, 360, [[0, '#e8323c'], [1, '#a81824']]); g.fill(); g.lineWidth = 9; g.strokeStyle = '#f2c15a'; g.stroke(); g.fillStyle = '#e6eeff'; g.beginPath(); g.moveTo(40, 130); g.quadraticCurveTo(70, 30, 180, 26); g.quadraticCurveTo(290, 30, 320, 130); g.quadraticCurveTo(270, 66, 180, 66); g.quadraticCurveTo(90, 66, 40, 130); g.fill(); g.fillStyle = '#f2c15a'; g.fillRect(46, 206, 268, 36); g.fillStyle = '#1a0a0c'; g.fillRect(56, 214, 248, 20); poly(g, heartPts(44, 30).map(function (p) { return [180 + p[0], 300 - p[1]]; }), '#ffd878'); [[90, 300], [270, 300], [180, 130]].forEach(function (q) { g.strokeStyle = '#f7d27a'; g.lineWidth = 5; for (var i = 0; i < 6; i++) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + Math.cos(i * PI / 3) * 24, q[1] + Math.sin(i * PI / 3) * 24); g.stroke(); } }); });
    make('cat', 120, 150, function (g) { g.fillStyle = '#d9812f'; g.beginPath(); g.ellipse(60, 108, 34, 40, 0, 0, TAU); g.fill(); g.beginPath(); g.arc(60, 50, 25, 0, TAU); g.fill(); poly(g, [[38, 36], [40, 8], [58, 26]], '#d9812f'); poly(g, [[82, 36], [80, 8], [62, 26]], '#d9812f'); g.fillStyle = '#f6e3c8'; g.beginPath(); g.ellipse(60, 104, 15, 20, 0, 0, TAU); g.ellipse(60, 60, 12, 9, 0, 0, TAU); g.fill(); g.fillStyle = '#c4232f'; g.fillRect(38, 72, 44, 9); g.fillStyle = '#101014'; [50, 70].forEach(function (x) { g.beginPath(); g.arc(x, 46, 4, 0, TAU); g.fill(); }); });
    make('star', 200, 200, function (g) { var P = starPts(94, 40, 5), i; for (i = 0; i < 10; i++) { var a = P[i], b = P[(i + 1) % 10]; poly(g, [[100, 100], [100 + a[0], 100 - a[1]], [100 + b[0], 100 - b[1]]], i % 2 ? '#e0a636' : '#ffdc82'); } });
    make('heart', 120, 120, function (g) { poly(g, heartPts(54, 40).map(function (p) { return [60 + p[0], 60 - p[1]]; }), lin(g, 0, 0, 120, 120, [[0, '#fff0b8'], [0.5, '#f5c256'], [1, '#c8862a']])); });
    // мягкие пятна света по видам частиц
    K.dot = function (kind, r, gg, b, x) {        // оттенок берётся из округлённого значения, чтобы кадр не зависел от порядка показа
      r = Math.round(r * 7) / 7; gg = Math.round(gg * 7) / 7; b = Math.round(b * 7) / 7; x = Math.round(x * 20) / 20;
      var key = kind + ':' + Math.round(r * 7) + ',' + Math.round(gg * 7) + ',' + Math.round(b * 7) + (kind === 4 ? ':' + Math.round(x * 20) : ''), c = K.glow[key]; if (c) return c; c = K.glow[key] = cacheCanvas(64, 64); var g = c.getContext('2d'), rgb = [r, gg, b].map(function (v) { return Math.round(255 * Math.min(1, Math.pow(Math.max(0, v), 1 / 2.2))); }).join(','), q = g.createRadialGradient(32, 32, 0, 32, 32, 32), i;
      if (kind === 1) { q.addColorStop(0, 'rgba(' + rgb + ',.8)'); q.addColorStop(0.8, 'rgba(' + rgb + ',.9)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); } else if (kind === 4) { q.addColorStop(Math.max(0, 1 - x * 2.4), 'rgba(' + rgb + ',0)'); q.addColorStop(1 - x, 'rgba(' + rgb + ',.8)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); } else { q.addColorStop(0, 'rgba(' + rgb + ',.95)'); q.addColorStop(kind === 2 ? 0.5 : 0.18, 'rgba(' + rgb + ',.38)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); }
      if (kind === 5) { g.translate(32, 32); g.fillStyle = q; for (i = 0; i < 10; i++) { g.rotate(PI / 5); g.save(); g.beginPath(); g.moveTo(-2, 0); g.lineTo(0, i % 2 ? -31 : -20); g.lineTo(2, 0); g.translate(-32, -32); g.fill(); g.restore(); } } else { g.fillStyle = q; if (kind === 3) { g.beginPath(); for (i = 0; i < 8; i++) { var a = i * PI / 4, l = i % 2 ? 7 : 31; g.lineTo(32 + Math.cos(a) * l, 32 + Math.sin(a) * l); } g.fill(); } else g.fillRect(0, 0, 64, 64); } return c;
    };
    return K;
  }

  function drawSoft(g, w, h, t) {
    var f = scene(t, true), c = f.cam, K = S.kit || (S.kit = softKit()), roll = camF[6](t) * RAD, i, k, p, q, px = h / (2 * c.th), hz = c.hy * h; if (!CARDS.length) buildWorld();
    function P(a) { var d0 = a[0] - c.p[0], d1 = a[1] - c.p[1], d2 = a[2] - c.p[2], z = d0 * c.f[0] + d1 * c.f[1] + d2 * c.f[2]; if (z < 0.3) return null; var m = px / z; return [w / 2 + (d0 * c.r[0] + d1 * c.r[1] + d2 * c.r[2]) * m, h / 2 - (d0 * c.u[0] + d1 * c.u[1] + d2 * c.u[2]) * m, z, m]; }
    g.translate(w / 2, h / 2); g.rotate(roll); g.translate(-w / 2, -h / 2);
    var B = 0.12 * w, gr = g.createLinearGradient(0, -B, 0, hz); gr.addColorStop(0, '#040920'); gr.addColorStop(0.5, '#0a1848'); gr.addColorStop(0.86, '#1d2f78'); gr.addColorStop(1, '#565a96'); g.fillStyle = gr; g.fillRect(-B, -B, w + 2 * B, hz + B + 1);
    gr = g.createLinearGradient(0, hz, 0, h + B); gr.addColorStop(0, '#4c6cb8'); gr.addColorStop(0.25, '#8aa6e2'); gr.addColorStop(0.7, '#c3d0f2'); gr.addColorStop(1, '#dbe3f8'); g.fillStyle = gr; g.fillRect(-B, hz, w + 2 * B, h - hz + B);
    // луна
    var mo = [c.p[0] + Math.cos(5.515) * 95.88, c.p[1] + 28.4, c.p[2] + Math.sin(5.515) * 95.88], a = ease(t, 12.7, 13.6) * (1 - ease(t, 15.3, 15.9)); q = P(mo); if (q && a > 0) { a *= ease(q[0] / w, 0.53, 0.62); g.globalAlpha = a; gr = g.createRadialGradient(q[0], q[1], 0, q[0], q[1], q[3] * 13); gr.addColorStop(0, '#fff0c4'); gr.addColorStop(0.92, '#f3d58e'); gr.addColorStop(1, 'rgba(243,213,142,0)'); g.fillStyle = gr; g.beginPath(); g.arc(q[0], q[1], q[3] * 13, 0, TAU); g.fill(); g.globalAlpha = 1; }
    // кольцевая дорога
    g.fillStyle = 'rgba(96,104,160,.55)'; for (i = 1; i < 60; i++) { var a0 = c.s + i * 0.045, a1 = a0 + 0.047, V = [[27.1, a0], [30, a0], [30, a1], [27.1, a1]].map(function (e) { return P([Math.cos(e[1]) * e[0], 0.02, Math.sin(e[1]) * e[0]]); }); if (V.some(function (v) { return !v || v[2] < 0.8; })) continue; g.beginPath(); V.forEach(function (v, j) { if (j) g.lineTo(v[0], v[1]); else g.moveTo(v[0], v[1]); }); g.fill(); }
    // очередь по глубине: сопка, постройки, ворота гирлянд, игрушки
    var L = []; function put(pos, fn) { var v = P(pos); if (v && v[0] > -w * 0.5 && v[0] < w * 1.5) L.push([v[2], v, fn]); }
    function img(name, W, H, flip, al, tilt) { return function (v) { var s = K.s[name]; if (!s) return; var ww = W * v[3], hh = H * v[3]; if (ww < 1) return; g.save(); g.globalAlpha = al == null ? 1 : al; g.translate(v[0], v[1]); if (tilt) g.rotate(tilt); if (flip) g.scale(-1, 1); g.drawImage(s, -ww / 2, -hh, ww, hh); g.restore(); }; }
    function lightPool(r) { return function (v) { var d = K.dot(0, 1, 0.42, 0.14, 0), W = r * v[3]; g.globalAlpha = 0.5; g.drawImage(d, v[0] - W, v[1] - W * 0.26, W * 2, W * 0.52); g.globalAlpha = 1; }; }
    var st = f.stars; CARDS.forEach(function (d) {
      var pos = [d[1], d[2], d[3]], far = Math.sqrt((d[1] - c.p[0]) * (d[1] - c.p[0]) + (d[3] - c.p[2]) * (d[3] - c.p[2])), al = 1 - ease(far, 42, 95) * 0.72, n = d[0]; if (far < 2.2) return;
      if (n === 'house' || n === 'stall' || n === 'lamp') put([d[1], d[2], d[3]], lightPool(n === 'lamp' ? 2.0 : 3.4));
      if (n === 'tree') { var on = d[7] ? groupOn(d[7], d[1], d[3] , st) : 1; put(pos, img('tree0', d[4], d[5])); put(pos, img('tree1', d[4], d[5], false, on)); return; }
      put(pos, img(n === 'house' || n === 'stall' || n === 'slab' ? n + d[6] : n, d[4], d[5], n === 'house' && d[7] === 1, al));
    });
    put([HILL.x, 0, HILL.z + 3], function () {
      var N = 26, prev = null; for (var j = 0; j <= N; j++) {
        var hh = HILL.h * j / (N + 0.6), e = Math.pow(-Math.log(Math.max(0.02, hh / HILL.h + 0.02)) / 1.05, 1 / 0.86), R = Math.sqrt(Math.max(0.02, e)), V = [], u, lo = null, hi = null; for (u = 0; u < 36; u++) { var an = u / 36 * TAU, z0 = Math.sin(an) * R, v = P([HILL.x + Math.cos(an) * R * 6.6, hh, HILL.z + z0 * (z0 > 0 ? 11.5 : 6.4)]); if (!v) break; V.push(v); if (!lo || v[0] < lo[0]) lo = v; if (!hi || v[0] > hi[0]) hi = v; } if (V.length < 36) { prev = null; continue; }
        var m = j / N; g.fillStyle = 'rgb(' + [lerp(138, 206, m), lerp(165, 220, m), lerp(224, 250, m)].map(Math.round).join(',') + ')'; if (prev) { g.beginPath(); g.moveTo(prev[0][0], prev[0][1]); g.lineTo(prev[1][0], prev[1][1]); g.lineTo(hi[0], hi[1]); g.lineTo(lo[0], lo[1]); g.fill(); } g.beginPath(); V.forEach(function (v2, i2) { if (i2) g.lineTo(v2[0], v2[1]); else g.moveTo(v2[0], v2[1]); }); g.fill(); prev = [lo, hi];
      }
    });
    put(funAt(0.5, 0), function () { [-0.3, 0.3].forEach(function (o) { g.strokeStyle = '#4a3a3a'; g.lineWidth = 2; g.beginPath(); for (var j = 0; j <= 24; j++) { var e = funAt(j / 24, 0), v = P([e[0] + o, e[1], e[2]]); if (!v) return; if (j) g.lineTo(v[0], v[1]); else g.moveTo(v[0], v[1]); } g.stroke(); }); });
    [0, 1].forEach(function (e) { put(funAt(e, 0), img('house0', 4.2, 2.7)); });
    if (t > 6 && t < 18) [[funK(t), -1], [1 - funK(t), 1]].forEach(function (e) { put(funAt(e[0], e[1]), img('car', 2.6, 2.2, c.s < 2.2)); });
    if (t > 7 && t < 19) SKI.forEach(function (o) { if (t < o.t0) return; k = clamp((t - o.t0) / o.dur, 0, 1); p = skiAt(o, k); q = skiAt(o, Math.min(1, k + 0.01)); var dx = (q[0] - p[0]) * c.r[0] + (q[2] - p[2]) * c.r[2]; put(p, img('ski' + (o.hue % 8), 1.35, 1.8, dx < 0, 1, dx < 0 ? -0.2 : 0.2)); });
    GATES.forEach(function (d, j) { put([(d[0] + d[3]) / 2, d[1], (d[2] + d[5]) / 2], function () { var A = P([d[0], d[1], d[2]]), A2 = P([d[0], d[1] + d[6], d[2]]), D = P([d[3], d[4], d[5]]), D2 = P([d[3], d[4] + d[6], d[5]]); if (!A || !A2 || !D || !D2) return; var on = groupOn(1, d[0], d[2], st); g.strokeStyle = '#23324f'; g.lineWidth = Math.max(1, 0.1 * A[3]); g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(A2[0], A2[1]); g.moveTo(D[0], D[1]); g.lineTo(D2[0], D2[1]); g.stroke(); var mx = (A2[0] + D2[0]) / 2, my = (A2[1] + D2[1]) / 2 + 0.16 * 4 * A[3] * 0.5; for (var n = 0; n <= 12; n++) { var e = n / 12, bx = lerp(lerp(A2[0], mx, e), lerp(mx, D2[0], e), e), by = lerp(lerp(A2[1], my, e), lerp(my, D2[1], e), e); g.fillStyle = 'rgba(255,222,150,' + (0.3 + 0.7 * on) + ')'; g.beginPath(); g.arc(bx, by, Math.max(1, 0.06 * A[3]), 0, TAU); g.fill(); } g.globalAlpha = 0.35 + 0.65 * on; var s = K.s[j % 5 === 1 ? 'heart' : 'star'], W = 1.1 * A[3]; g.drawImage(s, mx - W / 2, my + W * 0.12, W, W); g.globalAlpha = 1; }); });
    if (t > 20) put([BOX.x, BOX.y - 0.1, BOX.z], img('box', 3.5, 4.35)); if (t < 5.4) put([CAT.m[12], CAT.m[13], CAT.m[14]], img('cat', 0.95, 1.2));
    f.items.forEach(function (d) { if (d.mesh !== 'star' && d.mesh !== 'heart') return; var m = d.m, s = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]), al = d.mesh === 'heart' ? 1 : Math.min(1, 0.55 + d.tint[3]); put([m[12], m[13], m[14]], function (v) { var face = Math.max(0.16, Math.abs(m[8] * c.f[0] + m[9] * c.f[1] + m[10] * c.f[2]) / s), W = s * 2.12 * v[3]; g.globalAlpha = al; g.drawImage(K.s[d.mesh], v[0] - W * face / 2, v[1] - W / 2, W * face, W); g.globalAlpha = 1; }); });
    if (f.H.on) put(f.H.p, function () {            // письмо: настоящие сгибы; слои бумаги рисуются в порядке складывания
      var ff = f.H.f, flat = {}, grp = {}, key; for (key in ff) flat[key] = ff[key]; flat.half = 0; flat.curl = 0;
      var T = SHEET.map(function (e) {
        var u = e.p.map(function (o) { return foldPoint(o[0], o[1], e.s, e.f, flat); }), v = e.p.map(function (o) { return tp(f.H.m, foldPoint(o[0], o[1], e.s, e.f, ff)); }), n = norm(cross(sub(v[1], v[0]), sub(v[2], v[0]))), s = v.map(P); if (!s[0] || !s[1] || !s[2]) return null;
        var down = cross(sub(u[1], u[0]), sub(u[2], u[0]))[1] < 0, see = dot(n, sub(c.p, v[0])), wing = Math.abs(u[0][0] + u[1][0] + u[2][0]) / 3 > KEEL, id = ff.half > 0.02 ? e.s + (wing ? 'w' : 'b') : 'one', z = (s[0][2] + s[1][2] + s[2][2]) / 3, G = grp[id] || (grp[id] = { z: 0, n: 0 }); G.z += z; G.n++;
        var layer = e.f.eN && ff.eN > 0 ? 4 : e.f.eT && ff.eT > 0 ? 3 : e.f.eS && ff.eS > 0 ? 2 : e.f.S && ff.side > 0 ? 2 : e.f.T && ff.tail > 0 ? 1 : 0, rim = (Math.abs(e.p[0][0]) + Math.abs(e.p[1][0]) + Math.abs(e.p[2][0])) / 3 / PA + (Math.abs(e.p[0][1]) + Math.abs(e.p[1][1]) + Math.abs(e.p[2][1])) / 3 / PB > 0.945;
        var l = 0.66 + 0.34 * Math.abs(dot(n, SUN)) + 0.10 * Math.abs(n[1]), col = see < 0 ? (rim ? [240, 178, 74] : [226, 34, 46]) : (rim ? [230, 180, 90] : [248, 230, 200]); return { g: G, k: layer * ((down ? -see : see) > 0 ? 1 : -1), z: z, s: s, c: 'rgb(' + col.map(function (x) { return Math.round(Math.min(255, x * l)); }).join(',') + ')' };
      }).filter(Boolean).sort(function (x, y) { return x.g === y.g ? x.k - y.k || y.z - x.z : y.g.z / y.g.n - x.g.z / x.g.n; });
      g.lineWidth = 0.9; g.lineJoin = 'round'; T.forEach(function (e) { g.fillStyle = g.strokeStyle = e.c; g.beginPath(); g.moveTo(e.s[0][0], e.s[0][1]); g.lineTo(e.s[1][0], e.s[1][1]); g.lineTo(e.s[2][0], e.s[2][1]); g.closePath(); g.fill(); g.stroke(); });
    });
    L.sort(function (x, y) { return y[0] - x[0]; }).forEach(function (e) { e[2](e[1]); });
    // след и частицы те же, что в объёмном варианте
    var lead = null, back = null; g.globalCompositeOperation = 'lighter'; pushTrail(function (x, y, z, side, r, gg, b, al) {
      var v = P([x, y, z]); if (side > 0) { lead = v; return; } if (!v || !lead) { back = null; return; } var now = [lead, v]; if (back) { var k0 = Math.min(0.62, al * 0.55) * zoneDim(v[0] / w, v[1] / h); [[0, 0.8], [0.28, 1]].forEach(function (q) { g.fillStyle = 'rgba(255,176,64,' + k0 * q[1] + ')'; g.beginPath(); [[back, q[0]], [back, 1 - q[0]], [now, 1 - q[0]], [now, q[0]]].forEach(function (e, j) { var X = lerp(e[0][0][0], e[0][1][0], e[1]), Y = lerp(e[0][0][1], e[0][1][1], e[1]); if (j) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.fill(); }); } back = now;
    }, function () { back = null; }, f);
    pushFx(function (x, y, z, size, r, gg, b, al, kind, rot, asp, xx) { var v = P([x, y, z]); if (!v) return; var W = size * v[3], zd = kind === 1 || kind === 2 ? 1 : zoneDim(v[0] / w, v[1] / h); if (W < 0.4 || al * zd < 0.012) return; g.globalCompositeOperation = kind === 1 || kind === 2 ? 'source-over' : 'lighter'; g.globalAlpha = Math.min(1, al * zd * (kind === 2 ? 0.6 : 0.8)); g.drawImage(K.dot(kind, r, gg, b, xx), v[0] - W, v[1] - W, W * 2, W * 2); }, [NEAR, FAR, f.focus, 3], f);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    gr = g.createRadialGradient(w * 0.55, h * 0.55, h * 0.45, w * 0.5, h * 0.5, w * 0.72); gr.addColorStop(0, 'rgba(2,5,20,0)'); gr.addColorStop(1, 'rgba(2,5,20,.55)'); g.fillStyle = gr; g.fillRect(-B, -B, w + 2 * B, h + 2 * B);
  }

  /* ================================================================ *
   *  Вход
   * ================================================================ */
  var S = null;
  function keepShots(t) {                         // фокус, диафрагма, экспозиция по времени
    return { focus: 0, lens: FOC[1](t), mixK: FOC[0](t) };
  }
  // t, 0 = фокус на письме … 1 = на звезде/вагончике/лыжниках, раскрытие диафрагмы
  var FOCK = [[0, 0, 15], [2, 0, 14], [3.4, 0, 9], [5.0, 0.0, 9], [5.7, 0.55, 8.5], [6.6, 0.4, 9], [7.4, 0.05, 5], [8.6, 0.05, 4.0], [9.3, 0.05, 4.0], [9.9, 0.12, 5.2], [10.8, 0.18, 4.2], [11.8, 0.20, 3.7], [13.0, 0.28, 6.5], [14.3, 0.6, 9], [15.4, 0, 9], [17.4, 0, 9.5], [19.4, 0, 9.5], [21.2, 0.45, 8.5], [22.4, 0.5, 9], [23.4, 0, 9], [26.2, 0, 9], [27.4, 0, 14], [28.8, 0.15, 14], [29.6, 1, 12.5], [31, 1, 11.5]];
  var FOC = [track(FOCK, 1, 0, 0), track(FOCK, 2, 0, 0)];
  function focusAt(t, c, H) {                     // куда смотрит объектив: перевод фокуса между героем и городом
    var a = dot(sub(H.p, c.p), c.f), b = a, k = clamp(FOC[0](t), 0, 1); function z(p) { return dot(sub(p, c.p), c.f); }
    if (t < 7.4) b = z(STARS[0]); else if (t < 12.7) { var f = funAt(funK(t), -1); b = z([f[0], f[1] + 0.6, f[2]]); } else if (t < 15.6) b = z(STARS[1]); else if (t < 23.4) b = z(STARS[2]); else b = z(boxTop);
    return Math.max(1.2, lerp(a, b, k));
  }
  function funK(t) { return 0.5 - 0.5 * Math.cos(clamp((t - 6.2) / 11.0, 0, 1) * PI); }   // вагончики встречаются на разъезде около 11,7 с
  var boxTop = [BOX.x, BOX.y + BY + 1.4, BOX.z];

  var CAT = (function () { var s = 1.25, ry = 1.25, a = 1.02, x = HOME[0] + Math.cos(ry) * a, z = HOME[2] - Math.sin(ry) * a, y = ground(HOME[0], HOME[2]) + 1.45 + 1.15 + 0.10; return { m: trs([x, y, z], ry + 0.9, s), ry: ry + 0.9, s: s }; })();
  var SKATE = [[17.6, 1.5, 0.62, 0.0], [20.4, 1.7, 0.55, 2.1], [23.2, 1.4, 0.70, 4.0], [15.2, 1.1, 0.80, 1.2]];
  function skateAt(s, t) { var a = t * s[2] * 1.7 + s[3]; return [riverX(s[0]) + Math.sin(a) * s[1], s[0] + Math.sin(a * 2) * s[1] * 0.62]; }

  function engine(w, h) {                         // весь тяжёлый труд: геометрия, карты, шейдеры, модели
    var e = null, i; try { e = new Engine(w, h); if (!e.render) return null; } catch (err) { if (e && e.free) e.free(); return null; }
    S.pk = heroMesh(); foldHero(S.pk, { side: 1, tail: 1, half: 1, wing: 1, flex: 0, t: 0 }); e.addMesh('hero', S.pk, true); e.addMesh('box', boxMesh()); e.addMesh('flap', flapMesh()); e.addMesh('flag', flagMesh()); e.addMesh('star', starMesh()); e.addMesh('heart', heartMesh()); e.addMesh('car', carMesh());
    var cat = catMeshes(); for (i = 0; i < 3; i++) e.addMesh('cat' + i, cat[i]); for (i = 0; i < 8; i++) e.addMesh('ski' + i, skierMesh(i)); for (i = 0; i < 4; i++) e.addMesh('skate' + i, skaterMesh(i * 2 + 1)); return e;
  }
  function solid(t) {                             // кадр во внутреннем холсте
    var f = scene(t); f.fx = function (push, lens) { pushFx(push, lens, f); }; f.trail = function (put, cut) { pushTrail(put, cut, f); };
    if (f.H.on) S.e.update('hero', foldHero(S.pk, f.H.f)); return S.e.render(f);
  }

  function mount(canvas) {
    destroy(); if (canvas && !canvas.getContext && canvas.canvas) canvas = canvas.canvas;   // контекст вместо холста тоже подойдёт
    var g = canvas.getContext('2d'); S = { cv: canvas, g: g, e: null, pk: null, kit: null, w: canvas.width, h: canvas.height, tries: 0, at: -1 };
    S.e = engine(S.w, S.h); if (S.e) solid(22.2); else { S.kit = softKit(); buildWorld(); warmF = shadeF = null; }   // первый кадр прогревает видеокарту, чтобы полёт начался без рывка
    return window.ZLetter;
  }

  function scene(t, flat) {
    var c = camera(t, flat), H = hero(t), st = STAR_T.map(function (q) { return Math.max(0, t - q); }), W = wishes(t, H), it = [], i;
    if (H.on) { it.push({ mesh: 'hero', m: H.m, cast: true, tint: [0.16, 0, 0, 0] }); if (H.seal > 0.01) { var ce = mad(H.p, H.ax[1], 0.055 * H.s), s = 0.205 * H.s * H.seal; it.push({ mesh: 'heart', m: mat(mul(H.ax[0], -s), mul(H.ax[2], s), mul(H.ax[1], s), ce), cast: true }); } }
    // большие звёзды висят на нитях и медленно поворачиваются
    for (i = 0; i < 3; i++) { var e0 = t - STAR_T[i], a = e0 < 0 ? 0.15 + 0.10 * ease(e0, -2.2, -0.05) : lerp(0.25, 0.80 + 1.5 * Math.exp(-e0 * 3.2), ease(e0, 0, 0.09)), cs = camera(STAR_T[i]), yaw = Math.atan2(cs.p[0] - STARS[i][0], cs.p[2] - STARS[i][2]) + 0.42 * Math.sin(t * 0.9 + i * 2) + (e0 > 0 ? TAU * (1 - Math.pow(1 - Math.min(1, e0 / 1.6), 3)) : 0), sz = 1.42 * (e0 > 0 ? 1 + 0.32 * Math.exp(-e0 * 4) * Math.sin(Math.min(1, e0 * 6) * PI) : 1); it.push({ mesh: 'star', m: trs([STARS[i][0], STARS[i][1] + 0.05 * Math.sin(t * 1.3 + i), STARS[i][2]], yaw, sz), tint: [0, 0, 0, a] }); }
    W.forEach(function (w) { it.push({ mesh: 'star', m: trs(w.p, w.a, w.s), tint: [0, 0, 0, w.i] }); });
    // почтовый ящик
    var D = t - 29.60, sq = D > 0 ? 0.17 * Math.exp(-D * 6.5) * Math.cos(D * 21) : -0.02 * Math.sin(PI * part(t, 28.7, 29.55)), BM = boxM(sq); if (t > 20) {
      it.push({ mesh: 'box', m: BM, snowy: true, tint: [0.30 + 0.8 * (D > 0 ? Math.exp(-D * 2.2) : 0), 0, 0, 0] }); var op = ease(t, 28.72, 28.98) * (1 - ease(t, 29.60, 29.72)), fa = 1.5 * op - (D > 0.1 ? 0.35 * Math.exp(-(D - 0.1) * 7) * Math.sin((D - 0.1) * 26) : 0); it.push({ mesh: 'flap', m: mmul(BM, trs([0, BY + SLOT + 0.21, BD / 2 + 0.06], 0, 1, fa)) });
      var fl = D > 0.28 ? 1 - Math.exp(-(D - 0.28) * 7) * Math.cos((D - 0.28) * 15) : 0; it.push({ mesh: 'flag', m: mmul(BM, trs([BW / 2 + 0.10, BY + 0.95, BD / 2 - 0.25], 0, 1, 0, lerp(-PI * 0.56, 0, fl))) });
      if (D > 0.02) for (i = 0; i < 15; i++) {    // сердечки вылетают из щели и расходятся веером
        var u = (D - 0.02 - 0.42 * hash(i * 9.1)) / (1.6 + 0.6 * hash(i * 5)); if (u <= 0 || u >= 1) continue; var dir = (fract(i * 0.618) - 0.5) * 2, rise = Math.pow(u, 0.55), o = tp(BM, [dir * (0.5 + 1.35 * rise) + Math.sin(u * 5 + i) * 0.10, BY + SLOT + 0.1 + (1.3 + 1.6 * hash(i * 3)) * rise * 1.3, BD / 2 + 0.35 + 0.9 * hash(i * 13) * Math.min(1, u * 4)]);
        it.push({ mesh: 'heart', m: trs(o, BOX.ry + Math.sin(t * 3 + i) * 0.55, (0.09 + 0.11 * hash(i * 7)) * Math.min(1, u * 9) * (1 - ease(u, 0.72, 1)), 0, dir * -0.35) });
      }
    }
    // кот провожает письмо взглядом
    if (t < 5.4) { var C = CAT, hd = tp(C.m, [0, 0.50, 0.03]), look = sub(H.p, hd), ly = Math.atan2(look[0], look[2]), lp = Math.atan2(look[1], Math.sqrt(look[0] * look[0] + look[2] * look[2])), dy = clamp(Math.atan2(Math.sin(ly - C.ry), Math.cos(ly - C.ry)), -0.95, 0.95); it.push({ mesh: 'cat0', m: C.m }); it.push({ mesh: 'cat1', m: trs(hd, C.ry + dy, C.s, clamp(-lp, -0.42, 0.2), 0.08 * Math.sin(t * 1.3)) }); it.push({ mesh: 'cat2', m: mmul(C.m, trs([0, 0, 0], 0.22 * Math.sin(t * 2.1) + 0.10 * Math.sin(t * 4.7))) }); }
    // каток: четверо выписывают восьмёрки
    if (t > 4.5 && t < 12) for (i = 0; i < 4; i++) { var sk = SKATE[i], q0 = skateAt(sk, t), q1 = skateAt(sk, t + 0.04), q2 = skateAt(sk, t - 0.04), vx = q1[0] - q2[0], vz = q1[1] - q2[1], hdg = Math.atan2(vx, vz), ax2 = (q1[0] + q2[0] - 2 * q0[0]) / 0.0016, az2 = (q1[1] + q2[1] - 2 * q0[1]) / 0.0016, sd = clamp((ax2 * Math.cos(hdg) - az2 * Math.sin(hdg)) * 0.09, -0.32, 0.32); it.push({ mesh: 'skate' + i, m: trs([q0[0], ground(q0[0], q0[1]) + 0.01, q0[1]], hdg, 1.45, 0.10, -sd) }); }
    // фуникулёр: вагоны навстречу друг другу
    if (t > 6 && t < 18) [[funK(t), -1], [1 - funK(t), 1]].forEach(function (f) { var p = funAt(f[0], f[1]), q = funAt(Math.min(1, f[0] + 0.012), f[1]), r = funAt(Math.max(0, f[0] - 0.012), f[1]), d = norm(sub(q, r)), ry = Math.atan2(d[0], d[2]), sl = Math.asin(d[1]) - 0.675; it.push({ mesh: 'car', m: trs([p[0], p[1] + 0.05, p[2]], ry, 1, -sl), snowy: true }); });
    if (t > 7 && t < 19) SKI.forEach(function (o, j) {
      if (t < o.t0 - 0.05) return;                // следующий выходит со станции, когда пришла его очередь
      var k = clamp((t - o.t0) / o.dur, 0, 1), p = skiAt(o, k), q = skiAt(o, Math.min(1, k + 0.006)), r = skiAt(o, Math.max(0, k - 0.006)), d = sub(q, r), f = len(d) > 1e-5 ? norm(d) : norm([0.2, -0.3, 1]), d2 = sub(skiAt(o, Math.min(1, k + 0.02)), skiAt(o, Math.max(0, k - 0.02))), lean = 0; { var dd = norm(d2), cr = dd[0] * f[2] - dd[2] * f[0]; lean = clamp((q[0] - 2 * p[0] + r[0]) * 620, -0.36, 0.36) * (k > 0 && k < 1 ? 1 : 0); }
      f = norm(add(mul(f, 0.62), mul(norm([f[0], 0, f[2]]), 0.38))); var up = norm(add([0, 1, 0], [lean, 0, 0])), x = norm(cross(up, f)), y = cross(f, x), s = 1.55; it.push({ mesh: 'ski' + (o.hue % 8), m: mat(mul(x, s), mul(y, s), mul(f, s), p) });
    });
    var z = focusAt(t, c, H);
    return { cam: c, t: t, items: it, hero: H.p, heroI: H.glow, stars: st, H: H, wish: W, focus: z, lens: FOC[1](t), bloom: 0.62, expo: 1.5, zone: 0.42, fade: 0 };
  }

  function draw(sec) {
    if (!S) return; var t = clamp(+sec || 0, 0, END), w = S.cv.width, h = S.cv.height, g = S.g;
    if (S.e && S.e.lost() && S.tries < 4 && S.at !== Math.floor(t)) { S.tries++; S.at = Math.floor(t); S.e = engine(S.w, S.h) || S.e; }   // видеокарту перезапустили: собрать мир заново
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.shadowColor = 'transparent'; if ('filter' in g) g.filter = 'none';
    if (S.e && !S.e.lost()) { g.imageSmoothingEnabled = true; g.drawImage(solid(t), 0, 0, w, h); } else drawSoft(g, w, h, t);
    g.restore();
  }
  function destroy() { if (S) { if (S.e) S.e.free(); S.pk = S.g = S.cv = S.kit = null; } CARDS = []; GATES = []; halos = []; smokes = []; warmF = shadeF = null; S = null; }

  window.ZLetter = { mount: mount, draw: draw, destroy: destroy };
})();

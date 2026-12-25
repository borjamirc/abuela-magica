/* GAME.Audio: every note and noise of the game, made on the spot with WebAudio.
 * No files, no libraries. All the music is original and lives below as text.
 *
 *   1. DSP       plucks, mallets, drums and effects drawn once into small buffers
 *   2. VOICES    what each instrument is
 *   3. EFFECTS   GAME.Audio.sfx(name, {n})
 *   4. SONGS     the score. One token = one step, '-' holds, '.' rests, '|' bars
 *   5. COMPILER  score -> list of timed notes
 *   6. ENGINE    mixer, look-ahead scheduler, public functions
 *
 * The grandmother's motif is five notes: 3 5 6 2 1 of the scale (mi sol la re do),
 * short short LONG short long. Every world bends it; `story` and `final` sing it whole.
 */
window.GAME = window.GAME || {};
(function (GAME) {
'use strict';

/* ------------------------------------------------------------------ 1. DSP */

var SR = 32000, TAU = Math.PI * 2;

function rng(seed) {
  var s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) | 0;
    var t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

// Filter that stays stable while its cutoff moves (state variable, TPT form).
function svf(type) {
  var a = 0, b = 0, g = 0, k = 1, h = 1;
  return {
    set: function (f, q) {
      g = Math.tan(Math.PI * Math.min(f, SR * .45) / SR); k = 1 / q; h = 1 / (1 + g * (g + k));
    },
    run: function (x) {
      var v3 = x - b, v1 = h * a + g * h * v3, v2 = b + g * v1;
      a = 2 * v1 - a; b = 2 * v2 - b;
      return type === 'lp' ? v2 : type === 'bp' ? v1 * k : x - k * v1 - v2;
    }
  };
}

// f is a number, or breakpoints [[0, 300], [1, 900]] over the life of the sound.
function curve(f) {
  if (typeof f === 'number') return function () { return f; };
  return function (u) {
    for (var i = 1; i < f.length; i++) {
      if (u <= f[i][0]) {
        var p = (u - f[i - 1][0]) / (f[i][0] - f[i - 1][0] || 1);
        return f[i - 1][1] * Math.pow(f[i][1] / f[i - 1][1], p < 0 ? 0 : p);
      }
    }
    return f[f.length - 1][1];
  };
}

var WAVES = {
  sin:  function (p) { return Math.sin(p); },
  soft: function (p) { return .78 * Math.sin(p) + .24 * Math.sin(2 * p) + .1 * Math.sin(3 * p); },
  reed: function (p) { return .6 * Math.sin(p) + .1 * Math.sin(2 * p) + .32 * Math.sin(3 * p) + .16 * Math.sin(5 * p) + .07 * Math.sin(7 * p); },
  honk: function (p) { return .4 * Math.sin(p) + .5 * Math.sin(2 * p) + .4 * Math.sin(3 * p) + .22 * Math.sin(4 * p) + .14 * Math.sin(5 * p); }
};

// A sheet of sound to draw on: tones, air, struck things and voices.
function Sketch(sec, seed) {
  this.n = Math.ceil(sec * SR); this.b = new Float32Array(this.n); this.r = rng(seed || 1);
}
function env(o, d) {
  var att = o.att === undefined ? .004 : o.att, dec = o.dec || 1e9, rel = o.rel === undefined ? .012 : o.rel;
  return function (t) {
    var e = t < att ? t / att : Math.exp(-(t - att) / dec);
    return d - t < rel ? e * Math.max(0, d - t) / rel : e;
  };
}
Sketch.prototype = {
  tone: function (at, d, f, a, o) {
    o = o || {};
    var w = WAVES[o.w || 'soft'], F = curve(f), e = env(o, d), i0 = at * SR | 0, n = d * SR | 0, p = 0, q = 0;
    for (var i = 0; i < n && i0 + i < this.n; i++) {
      var t = i / SR, h = F(t / d);
      if (o.vib) h *= Math.pow(2, o.vib[1] * Math.sin(TAU * o.vib[0] * t) / 12);
      p += TAU * h / SR;
      var x = p;
      if (o.fm) { q += TAU * h * o.fm[0] / SR; x += o.fm[1] * Math.exp(-t / o.fm[2]) * Math.sin(q); }
      var y = w(x) * e(t) * a;
      if (o.trem) y *= 1 - o.trem[1] * (.5 + .5 * Math.sin(TAU * o.trem[0] * t));
      this.b[i0 + i] += y;
    }
    return this;
  },
  air: function (at, d, f, q, a, o) {
    o = o || {};
    var F = curve(f), e = env(o, d), i0 = at * SR | 0, n = d * SR | 0, z = svf(o.type || 'bp');
    for (var i = 0; i < n && i0 + i < this.n; i++) {
      var t = i / SR;
      if (!(i & 15)) z.set(F(t / d), q);
      var y = z.run(this.r() * 2 - 1) * e(t) * a;
      if (o.trem) y *= 1 - o.trem[1] * (.5 + .5 * Math.sin(TAU * o.trem[0] * t));
      this.b[i0 + i] += y;
    }
    return this;
  },
  // parts: [ratio, level, seconds to fall 60 dB]
  ping: function (at, f, parts, a, soft) {
    var i0 = at * SR | 0, ramp = (soft || .0012) * SR;
    for (var j = 0; j < parts.length; j++) {
      var h = f * parts[j][0];
      if (h > SR * .45) continue;
      var w = TAU * h / SR, r = Math.pow(10, -3 / (parts[j][2] * SR));
      var c1 = 2 * r * Math.cos(w), c2 = -r * r, y1 = 0, y2 = -a * parts[j][1] * Math.sin(w) / r;
      var n = Math.min(this.n - i0, parts[j][2] * 1.1 * SR | 0);
      for (var i = 0; i < n; i++) {
        var y = c1 * y1 + c2 * y2; y2 = y1; y1 = y;
        this.b[i0 + i] += i < ramp ? y * i / ramp : y;
      }
    }
    return this;
  },
  // A tiny singer: a buzz through three moving mouth resonances.
  voz: function (at, d, f, mouth, a, o) {
    o = o || {};
    var F = curve(f), e = env(o, d), i0 = at * SR | 0, n = d * SR | 0, ph = 0;
    var M = mouth.map(function (m) { return { f: curve(m[0]), g: m[1], q: m[2], z: svf('bp') }; });
    for (var i = 0; i < n && i0 + i < this.n; i++) {
      var t = i / SR, u = t / d, h = F(u);
      if (o.vib) h *= Math.pow(2, o.vib[1] * Math.min(1, t / .12) * Math.sin(TAU * o.vib[0] * t) / 12);
      var dt = h / SR; ph += dt; if (ph >= 1) ph -= 1;
      var s = 2 * ph - 1;
      if (ph < dt) { var k = ph / dt; s -= k + k - k * k - 1; }
      else if (ph > 1 - dt) { var l = (ph - 1) / dt; s -= l * l + l + l + 1; }
      s += (this.r() - .5) * (o.breath || .06);
      var y = 0;
      for (var j = 0; j < M.length; j++) {
        if (!(i & 15)) M[j].z.set(M[j].f(u), M[j].q);
        y += M[j].z.run(s) * M[j].g;
      }
      this.b[i0 + i] += y * e(t) * a;
    }
    return this;
  },
  // Presses the sound against a soft wall: lows grow overtones that a phone can play.
  warm: function (k) {
    var b = this.b, pk = 0, i;
    for (i = 0; i < this.n; i++) pk = Math.max(pk, Math.abs(b[i]));
    for (i = 0; i < this.n; i++) b[i] = Math.tanh(k * b[i] / (pk || 1));
    return this;
  },
  // A drop of something wet: a short sine that slides.
  blob: function (at, f1, f2, d, a) { return this.tone(at, d, [[0, f1], [1, f2]], a, { w: 'sin', att: .003, dec: d * .45, rel: d * .3 }); }
};

// Plucked string (Karplus-Strong), tuned with an all-pass.
function string(f, sec, o) {
  var n = sec * SR | 0, out = new Float32Array(n), s = o.soft, per = SR / f - s;
  var N = Math.floor(per - .1), fr = per - N, c = (1 - fr) / (1 + fr), d = new Float32Array(N), e = new Float32Array(N);
  var r = rng(o.seed || 7), lp = 0, i, mean = 0;
  for (i = 0; i < N * 2; i++) { lp += o.bright * ((r() * 2 - 1) - lp); e[i % N] = lp; }
  var k = Math.max(1, Math.round(N * o.pick));
  for (i = 0; i < N; i++) { d[i] = e[i] - e[(i - k + N) % N]; mean += d[i] / N; }
  for (i = 0; i < N; i++) d[i] -= mean;
  var g = Math.pow(10, -3 / (f * o.t60)), p = 0, x1 = 0, y1 = 0, prev = 0;
  for (i = 0; i < n; i++) {
    var x = d[p], v = g * ((1 - s) * x + s * prev); prev = x;
    var y = c * v + x1 - c * y1; x1 = v; y1 = y;
    d[p] = y; out[i] = x; if (++p === N) p = 0;
  }
  if (o.body) {
    var b1 = svf('bp'), b2 = svf('bp'); b1.set(o.body[0], 2.5); b2.set(o.body[1], 2.5);
    for (i = 0; i < n; i++) out[i] += o.body[2] * (b1.run(out[i]) + b2.run(out[i]));
  }
  for (i = 0; i < 24; i++) out[i] *= i / 24;
  return out;
}
function struck(f, sec, parts, o) {
  o = o || {};
  var k = new Sketch(sec, 5);
  k.ping(0, f, parts, .5, o.ramp);
  if (o.knock) k.air(0, .03, o.knock[0], .8, o.knock[1], { type: 'lp', att: .001, dec: .007 });
  if (o.trem) for (var i = 0; i < k.n; i++) k.b[i] *= 1 - o.trem[1] * (.5 - .5 * Math.cos(TAU * o.trem[0] * i / SR));
  return k.b;
}
// Decaying harmonics: h = levels, the higher ones die sooner by `bend`.
function harmonics(f, sec, h, t60, bend, o) {
  return struck(f, sec, h.map(function (a, i) { return [i + 1, a, t60 / (1 + i * bend)]; }), o);
}

// Perceived level: what a small speaker lets through (loses the lows, pushes 1-6 kHz).
function weighted(b, sr) {
  var out = new Float32Array(b.length), x1 = 0, x2 = 0, y1 = 0, y2 = 0, w = TAU * 160 / sr, al = Math.sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al;
  var b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, lp = 0, kk = 1 - Math.exp(-TAU * 1500 / sr);
  for (var i = 0; i < b.length; i++) {
    var x = b[i], y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    lp += kk * (y - lp); out[i] = lp + 1.5 * (y - lp);
  }
  return out;
}
function loudest(b, sr, win) {
  var w = weighted(b, sr), n = Math.min(w.length, win * sr | 0), s = 0, m = 0;
  for (var i = 0; i < w.length; i++) { s += w[i] * w[i]; if (i >= n) s -= w[i - n] * w[i - n]; if (s > m) m = s; }
  return Math.sqrt(m / (win * sr));
}
// Even out a buffer to a loudness (dB) without passing a peak, and close its tail.
function settle(b, db, win) {
  var g = Math.pow(10, db / 20) / (loudest(b, SR, win) || 1), pk = 0, i, n = b.length, tail = Math.min(n >> 2, SR * .06 | 0);
  for (i = 0; i < n; i++) pk = Math.max(pk, Math.abs(b[i]));
  g = Math.min(g, .92 / (pk || 1));
  for (i = 0; i < n; i++) b[i] *= g;
  for (i = 0; i < tail; i++) b[n - 1 - i] *= i / tail;
  return b;
}

/* --------------------------------------------------------------- 2. VOICES */

// Drawn once every five semitones, then nudged in pitch. Two nodes per note.
var STRUCK = {
  pizz:    { len: .6,  rel: .1,  make: function (f, n) { return string(f, n, { t60: .5, soft: .42, bright: .42, pick: .31, body: [280, 560, .5] }); } },
  nylon:   { len: 1.5, rel: .12, make: function (f, n) { return string(f, n, { t60: 1.7, soft: .3, bright: .3, pick: .22, body: [110, 230, .5] }); } },
  banjo:   { len: .7,  rel: .06, make: function (f, n) { return string(f, n, { t60: .75, soft: .16, bright: .62, pick: .12, body: [420, 900, .45] }); } },
  harp:    { len: 2,   rel: .5,  make: function (f, n) { return string(f, n, { t60: 2.6, soft: .26, bright: .24, pick: .42, body: [180, 380, .3] }); } },
  clav:    { len: .55, rel: .05, make: function (f, n) { return string(f, n, { t60: .7, soft: .12, bright: .5, pick: .09, body: [700, 1500, .4] }); } },
  pencil:  { len: .55, rel: .2,  make: function (f, n) {
    var a = string(f, n, { t60: .55, soft: .36, bright: .5, pick: .18, body: [900, 1700, .5] });
    var k = new Sketch(n, 3).air(0, .05, 3200, 1.4, .5, { att: .001, dec: .01 }).ping(0, 1900, [[1, .25, .03], [1.62, .15, .025]], 1);
    for (var i = 0; i < a.length; i++) a[i] += k.b[i] * .5;
    return a; } },
  marimba: { len: .9,  rel: .3,  make: function (f, n) { return struck(f, n, [[1, 1, .8], [2, .05, .3], [3.93, .3, .2], [9.6, .1, .06]], { knock: [900, .5] }); } },
  kalimba: { len: 1.2, rel: .3,  make: function (f, n) { return struck(f, n, [[1, 1, 1.1], [2.01, .22, .7], [5.4, .16, .16], [8.9, .06, .07]], { knock: [1600, .35] }); } },
  vibes:   { len: 2.6, rel: .5,  make: function (f, n) { return struck(f, n, [[1, 1, 2.6], [4, .2, .9], [10, .05, .2]], { trem: [4.6, .3], ramp: .004 }); } },
  glock:   { len: 1.5, rel: .5,  make: function (f, n) { return struck(f, n, [[1, 1, 1.5], [2.756, .3, .6], [5.4, .1, .18]], { knock: [3000, .12] }); } },
  mbox:    { len: 1.7, rel: .5,  make: function (f, n) { return struck(f, n, [[1, 1, 1.4], [1.004, .35, 1.7], [2, .26, .8], [3.01, .16, .4], [6.2, .09, .12]], { knock: [2600, .16] }); } },
  bell:    { len: 2.2, rel: .6,  make: function (f, n) { return struck(f, n, [[.5, .25, 2.2], [1, 1, 2], [1.19, .16, 1.2], [2, .4, 1.1], [3.01, .2, .6], [4.2, .1, .35]]); } },
  epiano:  { len: 1.9, rel: .14, make: function (f, n) {
    return new Sketch(n, 2).tone(0, n, f, .6, { w: 'sin', dec: .62, att: .003, rel: .1, fm: [1, 1.5, .5] })
      .ping(0, f, [[2, .1, .9], [7, .1, .14]], 1).b; } },
  bass:    { len: 1.3, rel: .1,  make: function (f, n) { return harmonics(f, n, [.5, .75, .58, .36, .2, .11, .05], 1.6, .45, { knock: [700, .5], ramp: .003 }); } },
  fbass:   { len: 1,   rel: .05, make: function (f, n) { return harmonics(f, n, [.5, .8, .7, .55, .42, .32, .24, .18, .13, .1, .07, .05], 1.5, .85, { knock: [1200, .5], ramp: .002 }); } },
  tuba:    { len: .55, rel: .07, make: function (f, n) {
    var k = new Sketch(n, 2); [1, .95, .6, .34, .18, .09, .05].forEach(function (a, i) { k.tone(0, n, [[0, f * (i + 1) * .97], [.05, f * (i + 1)], [1, f * (i + 1)]], a * .4, { w: 'sin', att: .014 + i * .004, dec: .5 / (1 + i * .25), rel: .1 }); });
    return k.b; } },
  timp:    { len: 1.2, rel: .3,  make: function (f, n) { return struck(f, n, [[1, 1, 1.2], [1.5, .6, .8], [1.99, .45, .6], [2.44, .3, .4], [2.9, .2, .3]], { knock: [500, 1.2], ramp: .002 }); } },
  drop:    { len: .5,  rel: .2,  make: function (f, n) {
    return new Sketch(n, 2).tone(0, .3, [[0, f * .72], [.14, f], [1, f]], .55, { w: 'sin', att: .002, dec: .07 })
      .ping(.012, f, [[1, .3, .4], [2, .3, .35], [4.01, .12, .12]], 1).b; } }
};

// Held notes: oscillators with a hand-mixed wave. h = harmonics, det = cents of each reed.
var HELD = {
  flute:   { h: [1, .26, .1, .035, .012], det: [0], a: .045, r: .12, sus: .85, vib: 16, scoop: [-35, .06], g: .62 },
  whistle: { h: [1, .06, .025], det: [0], a: .03, r: .09, sus: .9, vib: 20, scoop: [-90, .07], g: .6 },
  slide:   { h: [1, .12, .05], det: [0], a: .03, r: .1, sus: .9, vib: 30, scoop: [-900, .26], g: .6 },
  clar:    { h: [1, .05, .5, .05, .26, .05, .12, .03, .05], det: [0], a: .035, r: .09, sus: .85, vib: 9, g: .6 },
  lead:    { h: [1, .42, .4, .24, .2, .13, .1, .07, .05, .03], det: [-6, 7], a: .012, r: .07, sus: .7, vib: 14, scoop: [-60, .04], g: .34 },
  accord:  { h: [1, .62, .5, .34, .3, .18, .15, .1, .08, .05, .03], det: [-8, 1, 10], a: .028, r: .06, sus: .92, vib: 0, g: .24 },
  organ:   { h: [1, .72, .5, .34, .05, .24, 0, .16], det: [0, 5], a: .01, r: .05, sus: .9, vib: 8, g: .32 },
  strings: { h: [1, .6, .42, .3, .2, .14, .1, .07, .04, .025], det: [-7, 6], a: .16, r: .3, sus: .95, vib: 0, g: .3 },
  choir:   { h: [1, .55, .16, .08, .1, .06, .03], det: [-9, 8], a: .14, r: .3, sus: .95, vib: 0, g: .34 },
  horn:    { h: [.5, .8, 1, .75, .5, .32, .2, .12, .06], det: [0, 9], a: .012, r: .04, sus: .8, vib: 0, scoop: [-200, .05], g: .26 },
  brass:   { h: [1, .8, .66, .52, .42, .33, .25, .19, .14, .1, .07, .05], det: [-5, 6], a: .028, r: .09, sus: .8, vib: 10, lp: [2.2, 6, .3], g: .32 }
};

var DRUMS = {
  kick:   { len: .3,  db: -15, make: function (k) { k.tone(0, .28, [[0, 230], [.12, 92], [.4, 58], [1, 48]], .8, { att: .002, dec: .09 }).air(0, .02, 1800, .7, .22, { type: 'lp', att: .001, dec: .005 }); } },
  thump:  { len: .3,  db: -20, make: function (k) { k.tone(0, .28, [[0, 150], [.2, 84], [1, 62]], .8, { att: .004, dec: .08 }); } },
  snare:  { len: .22, db: -13, make: function (k) { k.air(0, .2, 2400, .6, .5, { type: 'hp', att: .001, dec: .05 }).tone(0, .12, [[0, 260], [1, 180]], .4, { att: .001, dec: .035 }); } },
  brush:  { len: .2,  db: -19, make: function (k) { k.air(0, .18, 3600, .7, .5, { att: .014, dec: .045 }); } },
  rim:    { len: .1,  db: -17, make: function (k) { k.ping(0, 820, [[1, .6, .05], [2.1, .5, .04], [3.3, .25, .03]], 1); } },
  hat:    { len: .07, db: -23, make: function (k) { k.air(0, .06, 7200, .7, .5, { type: 'hp', att: .001, dec: .014 }); } },
  ohat:   { len: .26, db: -22, make: function (k) { k.air(0, .24, 6600, .7, .5, { type: 'hp', att: .002, dec: .07 }); } },
  shk:    { len: .11, db: -24, make: function (k) { k.air(0, .1, 5600, 1.1, .5, { att: .02, dec: .022 }); } },
  tamb:   { len: .2,  db: -22, make: function (k) { k.air(0, .16, 7600, 1.4, .3, { att: .002, dec: .035 }).ping(0, 6100, [[1, .2, .14], [1.19, .18, .12], [1.41, .14, .1]], 1); } },
  sleigh: { len: .26, db: -25, make: function (k) { [0, .021, .047, .08].forEach(function (t, i) { k.ping(t, 5200 + i * 430, [[1, .3, .16], [1.33, .22, .13], [1.72, .16, .1]], .8 - i * .14); }); } },
  snap:   { len: .12, db: -18, make: function (k) { k.air(0, .1, 2300, 2.2, .7, { att: .001, dec: .016 }).air(.007, .06, 1500, 2, .5, { att: .001, dec: .01 }); } },
  clap:   { len: .2,  db: -16, make: function (k) { [0, .011, .024].forEach(function (t) { k.air(t, .03, 1500, 1.3, .6, { att: .001, dec: .007 }); }); k.air(.034, .15, 1400, 1.1, .5, { att: .001, dec: .035 }); } },
  conH:   { len: .3,  db: -15, make: function (k) { k.ping(0, 345, [[1, .8, .26], [1.6, .3, .1], [2.3, .16, .06]], 1).air(0, .02, 2600, .8, .25, { att: .001, dec: .005 }); } },
  conL:   { len: .36, db: -15, make: function (k) { k.ping(0, 232, [[1, .9, .34], [1.55, .3, .14], [2.2, .16, .07]], 1).air(0, .02, 1800, .8, .22, { att: .001, dec: .005 }); } },
  slap:   { len: .14, db: -17, make: function (k) { k.ping(0, 470, [[1, .5, .07], [1.7, .3, .05]], 1).air(0, .08, 2600, .9, .55, { att: .001, dec: .014 }); } },
  dum:    { len: .5,  db: -15, make: function (k) { k.tone(0, .48, [[0, 170], [.1, 108], [1, 96]], .8, { att: .003, dec: .13 }).ping(0, 215, [[1, .25, .2]], 1); } },
  tom:    { len: .4,  db: -15, make: function (k) { k.tone(0, .38, [[0, 210], [.15, 142], [1, 122]], .8, { att: .002, dec: .11 }).air(0, .03, 1500, .8, .2, { att: .001, dec: .007 }); } },
  wbH:    { len: .12, db: -17, make: function (k) { k.ping(0, 1080, [[1, .8, .075], [1.52, .25, .04], [2.6, .12, .025]], 1); } },
  wbL:    { len: .14, db: -17, make: function (k) { k.ping(0, 760, [[1, .8, .09], [1.5, .25, .05], [2.6, .12, .03]], 1); } },
  cow:    { len: .22, db: -20, make: function (k) { k.ping(0, 587, [[1, .6, .2], [1.51, .5, .16], [2.9, .14, .06]], 1); } },
  tri:    { len: 1.1, db: -26, make: function (k) { k.ping(0, 3100, [[1, .3, 1], [1.62, .3, .9], [2.33, .2, .6]], 1); } },
  crash:  { len: 1.5, db: -19, make: function (k) { k.air(0, 1.45, [[0, 5200], [1, 3600]], .5, .4, { type: 'hp', att: .003, dec: .38, rel: .4 }).ping(0, 3300, [[1, .05, .9], [1.37, .05, .8], [1.73, .04, .7]], 1); } },
  swell:  { len: 1.2, db: -23, make: function (k) { k.air(0, 1.18, [[0, 2600], [1, 6400]], .6, .4, { type: 'hp', att: 1.1, rel: .06 }); } },
  bubH:   { len: .12, db: -20, make: function (k) { k.blob(0, 620, 1500, .09, .7); } },
  bubL:   { len: .16, db: -19, make: function (k) { k.blob(0, 330, 820, .13, .8); } },
  scrA:   { len: .24, db: -22, make: function (k) { k.air(0, .2, [[0, 2300], [1, 4300]], 1.3, .6, { att: .05, dec: .2, rel: .07, trem: [61, .55] }); } },
  scrB:   { len: .24, db: -23, make: function (k) { k.air(0, .2, [[0, 4400], [1, 2100]], 1.3, .6, { att: .04, dec: .2, rel: .08, trem: [53, .55] }); } },
  tick:   { len: .06, db: -21, make: function (k) { k.ping(0, 2250, [[1, .5, .03], [1.6, .4, .025], [.42, .3, .03]], 1); } },
  // The neon platforms: one chime for `1`, a lower one for `2`, and a little "ready" click.
  neonA:  { len: .7,  db: -14, make: function (k) { k.ping(0, 1318.5, [[1, .7, .6], [2, .3, .3], [3, .12, .12]], 1).ping(.045, 1975.5, [[1, .5, .5], [2, .12, .2]], 1).tone(0, .1, [[0, 660], [1, 1318]], .25, { att: .002, dec: .03 }); } },
  neonB:  { len: .7,  db: -14, make: function (k) { k.ping(0, 987.8, [[1, .8, .6], [2, .34, .3], [3, .14, .12]], 1).ping(.045, 659.3, [[1, .6, .5], [2, .3, .25]], 1).tone(0, .1, [[0, 1318], [1, 659]], .25, { att: .002, dec: .03 }); } },
  ready:  { len: .06, db: -21, make: function (k) { k.ping(0, 1760, [[1, .6, .035], [2.01, .3, .02]], 1); } }
};

/* -------------------------------------------------------------- 3. EFFECTS */

// len s · db loudness · v variants · r random pitch (semitones) · cap voices · gap ms · key: follows the song's key
var EFFECTS = {
  jump: { len: .22, db: -17.5, v: 2, r: .7, cap: 2, make: function (k, i) {
    k.tone(0, .17, [[0, 330], [.5, 540], [1, 740 + i * 40]], .5, { att: .006, dec: .06, rel: .05 }).air(0, .07, 1500, .8, .12, { att: .008, dec: .02 }); } },
  doublejump: { len: .42, db: -17, r: .5, cap: 2, make: function (k) {
    k.tone(0, .13, [[0, 420], [1, 720]], .45, { att: .005, dec: .05, rel: .04 }).tone(.085, .2, [[0, 620], [.6, 1080], [1, 1180]], .45, { att: .006, dec: .06, rel: .06 })
      .ping(.13, 2350, [[1, .12, .22], [1.5, .08, .18]], 1).air(0, .16, [[0, 1200], [1, 4200]], 1, .14, { att: .04, dec: .06 }); } },
  land: { len: .16, db: -21.5, v: 2, r: 1.2, cap: 1, gap: 90, make: function (k, i) {
    k.tone(0, .13, [[0, 260 + i * 24], [1, 130]], .6, { att: .003, dec: .03 }).air(0, .1, 1100, .8, .45, { type: 'lp', att: .003, dec: .022 }).warm(1.4); } },
  swing: { len: .27, db: -18, v: 3, r: 1.2, cap: 2, make: function (k, i) {
    k.air(0, .24, [[0, 700], [.4, 2500 + i * 300], [1, 1100]], 1.3, .7, { att: .06, dec: .07, rel: .08 }).air(.02, .2, [[0, 3800], [1, 6200]], 1, .18, { att: .05, dec: .05, rel: .08 })
      .tone(.01, .16, [[0, 240], [.5, 420], [1, 330]], .12, { w: 'sin', att: .04, dec: .05 }); } },
  splat: { len: .34, db: -15.5, v: 4, r: 1.4, cap: 3, make: function (k) {
    var R = k.r;
    k.air(0, .16, [[0, 2600], [.25, 900], [1, 300]], .9, .9, { type: 'lp', att: .002, dec: .035 }).tone(0, .14, [[0, 230], [1, 78]], .6, { w: 'sin', att: .002, dec: .04 });
    k.air(.035, .14, [[0, 1500], [1, 3000]], 2.4, .3, { att: .01, dec: .035, trem: [47, .8] });
    for (var i = 0; i < 6; i++) { var f = 380 + R() * 800; k.blob(.03 + i * .034 + R() * .02, f, f * (1.5 + R() * .8), .035 + R() * .035, .34 - i * .035); } } },
  paint: { len: 1.15, db: -17, r: .15, cap: 2, gap: 120, key: 1, rev: .4, make: function (k) {
    [0, 2, 4, 7, 9, 12, 14, 16, 19, 24].forEach(function (s, i) {
      k.ping(i * .052, hz(72 + s), [[1, .5, .55], [2, .2, .35], [3.01, .09, .16]], .5 + i * .035, .003); });
    k.air(0, .8, [[0, 2200], [.7, 7600], [1, 8200]], 1.4, .24, { att: .35, dec: .3, rel: .25, trem: [17, .6] });
    k.tone(0, .55, [[0, 261], [1, 1046]], .1, { w: 'sin', att: .12, rel: .25, vib: [9, .3] }); } },
  heart: { len: .8, db: -16.5, r: .1, cap: 1, key: 1, rev: .25, make: function (k) {
    k.tone(0, .12, [[0, 120], [1, 74]], .55, { w: 'sin', dec: .04 }).tone(.13, .12, [[0, 130], [1, 80]], .45, { w: 'sin', dec: .04 });
    [[.0, 64], [.13, 67], [.26, 72]].forEach(function (n, i) { k.tone(n[0], .5, hz(n[1]), .26, { att: .012, dec: .13 + i * .05, vib: [6, .12] }).ping(n[0], hz(n[1] + 12), [[1, .16, .4]], 1); }); } },
  shield: { len: .85, db: -17, r: .2, cap: 1, key: 1, rev: .3, make: function (k) {
    k.tone(0, .5, [[0, 262], [.5, 523], [1, 784]], .4, { w: 'sin', att: .05, dec: .3, rel: .2, vib: [11, .5] });
    k.air(0, .45, [[0, 700], [1, 3600]], 3, .22, { att: .2, rel: .15 });
    k.ping(.3, hz(84), [[1, .28, .5], [1.5, .2, .45], [2, .1, .3]], 1, .006); } },
  hurt: { len: .42, db: -15, v: 2, r: .6, cap: 1, gap: 150, make: function (k, i) {
    k.tone(0, .34, [[0, 620 - i * 50], [.25, 500], [1, 215]], .5, { w: 'reed', att: .004, dec: .16, rel: .1, vib: [19, .9] }).air(0, .09, 1300, .8, .35, { att: .002, dec: .02 }); } },
  fall: { len: .85, db: -21, r: .5, cap: 1, make: function (k) {
    k.tone(0, .78, [[0, 1050], [.15, 1000], [1, 190]], .5, { w: 'sin', att: .02, rel: .12, vib: [8.5, .55] }).air(0, .75, [[0, 2600], [1, 600]], 2, .1, { att: .1, rel: .2 }); } },
  bounce: { len: .5, db: -16, v: 2, r: .8, cap: 2, make: function (k, i) {
    k.tone(0, .45, [[0, 220 + i * 20], [.2, 500], [1, 720]], .5, { att: .004, dec: .13, rel: .1, vib: [21, 2.1] }).tone(0, .08, [[0, 260], [1, 120]], .35, { w: 'sin', dec: .03 }); } },
  stomp: { len: .3, db: -15.5, v: 2, r: .8, cap: 2, make: function (k, i) {
    k.tone(0, .12, [[0, 210], [1, 78]], .7, { w: 'sin', att: .002, dec: .04 }).air(0, .06, 1000, .8, .4, { type: 'lp', att: .001, dec: .014 })
      .warm(1.8)
      .tone(.05, .18, [[0, 420], [1, 980 + i * 90]], .75, { att: .004, dec: .06 }); } },
  foe: { len: .62, db: -16.5, r: .2, cap: 3, key: 1, rev: .22, make: function (k) {
    k.blob(0, 420, 1300, .07, .6).air(0, .05, 1800, .9, .3, { att: .001, dec: .012 });
    [[.05, 76], [.12, 79], [.19, 84]].forEach(function (n) { k.ping(n[0], hz(n[1]), [[1, .4, .3], [2, .16, .2], [3, .06, .1]], 1, .003); });
    k.air(.08, .4, [[0, 4200], [1, 7200]], 1.4, .12, { att: .08, rel: .2, trem: [23, .7] }); } },
  windup: { len: .55, db: -19.5, r: .3, cap: 2, gap: 120, make: function (k) {
    k.tone(0, .5, [[0, 210], [.7, 400], [1, 440]], .5, { w: 'reed', att: .04, rel: .06, trem: [15, .75] }).air(0, .5, [[0, 700], [1, 2400]], 2, .1, { att: .2, rel: .06 }); } },
  page: { len: .5, db: -19, cap: 1, r: .3, make: function (k) {
    k.air(0, .2, [[0, 1700], [.5, 5200], [1, 3000]], .9, .5, { att: .07, dec: .08, rel: .06, trem: [43, .5] }).air(.2, .16, [[0, 4600], [1, 1800]], 1, .4, { att: .015, dec: .04, trem: [31, .5] }); } },
  star: { len: 1.2, db: -23, cap: 1, r: .1, make: function (k) { k.air(0, 1.1, [[0, 5200], [1, 8200]], 1.6, .4, { att: .15, dec: .5, rel: .4, trem: [21, .7] }); } },
  hat: { len: .45, db: -18, cap: 1, r: .2, make: function (k) { k.air(0, .3, [[0, 500], [.4, 2200], [1, 900]], .9, .5, { att: .02, dec: .08, rel: .1 }).blob(.02, 260, 760, .12, .4); } },
  goal: { len: .75, db: -17, cap: 1, r: .1, make: function (k) { k.air(0, .3, [[0, 800], [1, 3000]], 1.2, .6, { att: .09, dec: .1, rel: .08 }).air(.3, .36, [[0, 2600], [.5, 4600], [1, 1500]], 1.2, .6, { att: .08, dec: .12, rel: .12 }); } },
  tap: { len: .09, db: -15.5, r: .4, cap: 2, gap: 40, make: function (k) { k.ping(0, 740, [[1, .7, .06], [2.02, .3, .045], [3.4, .1, .02]], 1).blob(0, 500, 820, .04, .3); } },
  back: { len: .17, db: -19, r: .3, cap: 1, gap: 60, make: function (k) { k.ping(0, 660, [[1, .6, .06], [2.02, .2, .04]], 1).ping(.065, 440, [[1, .7, .09], [2.02, .25, .05]], 1); } },
  // Grandma talking under her breath: vowels, no words.
  say: { len: .11, db: -20.5, v: 7, r: 1.1, cap: 1, gap: 45, make: function (k, i) {
    var f = [226, 252, 268, 236, 286, 246, 214][i], F1 = [620, 480, 360, 700, 420, 540, 390][i], F2 = [1250, 1750, 2100, 1150, 900, 1500, 820][i];
    k.voz(0, .095, [[0, f * .97], [.4, f * 1.05], [1, f * .93]], [[F1, 1, 6], [F2, .42, 9], [2700, .1, 9]], .8, { att: .016, dec: .06, rel: .035, breath: .1 }); } },
  dash: { len: .4, db: -15.5, v: 2, r: .7, cap: 1, make: function (k, i) {
    k.air(0, .34, [[0, 420], [.3, 3000 + i * 300], [1, 900]], 1.1, .8, { att: .03, dec: .1, rel: .12 }).tone(0, .24, [[0, 130], [.4, 420], [1, 300]], .35, { w: 'reed', att: .01, dec: .08, rel: .08 }); } },
  pound: { len: .6, db: -13.5, r: .5, cap: 1, make: function (k) {
    k.tone(0, .4, [[0, 240], [.12, 96], [1, 46]], .9, { att: .002, dec: .11 }).air(0, .3, [[0, 1500], [1, 240]], .7, .8, { type: 'lp', att: .002, dec: .06 });
    for (var i = 0; i < 6; i++) k.ping(.07 + i * .05 + k.r() * .03, 500 + k.r() * 900, [[1, .16 - i * .02, .04], [1.7, .08, .03]], 1);
    k.air(0, .16, [[0, 1500], [1, 600]], .8, .7, { att: .001, dec: .03 }).tone(0, .2, [[0, 420], [1, 150]], .4, { w: 'reed', att: .002, dec: .05 }).warm(2.6); } },
  glide: { len: .55, db: -23, r: .6, cap: 1, gap: 200, make: function (k) {
    k.air(0, .52, [[0, 600], [.4, 1500], [1, 900]], .9, .7, { att: .14, rel: .26, trem: [15, .5] }).tone(.02, .3, [[0, 390], [1, 560]], .07, { w: 'sin', att: .1, rel: .15 }); } },
  wall: { len: .26, db: -17, r: .8, cap: 2, make: function (k) {
    k.air(0, .08, 1600, 1, .6, { att: .002, dec: .02, trem: [70, .5] }).tone(.03, .18, [[0, 360], [1, 800]], .45, { att: .005, dec: .06, rel: .05 }); } },
  // ¡BUAAA! A baby with strong opinions. Lips closed, then a very wide A.
  wave: { len: .8, db: -13.5, v: 2, r: .5, cap: 1, gap: 200, make: function (k, i) {
    k.voz(0, .76, [[0, 300], [.12, 430], [.4, 545 + i * 30], [.72, 500], [1, 330]],
      [[[[0, 320], [.16, 480], [.3, 980], [.8, 940], [1, 620]], 1, 4.5], [[[0, 760], [.16, 1000], [.32, 1620], [1, 1380]], .7, 7], [3300, .3, 8]], .9,
      { att: .03, rel: .16, vib: [7.5, .75], breath: .12 }); } },
  break: { len: .5, db: -15.5, v: 2, r: 1, cap: 2, make: function (k) {
    k.tone(0, .16, [[0, 180], [1, 70]], .5, { att: .002, dec: .04 }).air(0, .34, [[0, 2200], [1, 500]], .8, .4, { type: 'lp', att: .002, dec: .07, trem: [37, .7] });
    for (var i = 0; i < 9; i++) { var t = Math.pow(i / 9, 1.4) * .36; k.air(t, .04, 700 + k.r() * 1900, 2.4, .8 - i * .07, { att: .001, dec: .008 }); k.ping(t, 300 + k.r() * 700, [[1, .16, .05]], 1); } } },
  jet: { len: .75, db: -20, r: .6, cap: 1, gap: 200, make: function (k) {
    k.air(0, .7, [[0, 900], [.3, 2100], [1, 1500]], .8, .5, { att: .09, dec: .5, rel: .25, trem: [29, .3] });
    for (var i = 0; i < 9; i++) { var f = 420 + i * 60 + k.r() * 260; k.blob(.03 + i * .062, f, f * 1.9, .06, .22); } } },
  swim: { len: .45, db: -21.5, v: 3, r: 1.2, cap: 2, make: function (k) {
    k.air(0, .36, [[0, 260], [.35, 900], [1, 280]], 1.1, .9, { att: .07, dec: .12, rel: .12 });
    for (var i = 0; i < 4; i++) { var f = 420 + k.r() * 520; k.blob(.1 + i * .055 + k.r() * .03, f, f * 1.8, .05, .26); } } },
  ink: { len: .34, db: -16.5, v: 2, r: .8, cap: 3, make: function (k) {
    k.tone(0, .2, [[0, 620], [.4, 260], [1, 150]], .6, { w: 'sin', att: .004, dec: .07 }).air(0, .1, [[0, 1600], [1, 500]], 1, .4, { type: 'lp', att: .002, dec: .03 }).blob(.13, 240, 520, .1, .4).blob(.21, 340, 760, .08, .22); } },
  bosshit: { len: .55, db: -13.5, v: 2, r: .5, cap: 2, make: function (k, i) {
    k.tone(0, .22, [[0, 260], [.15, 120], [1, 64]], .85, { att: .002, dec: .07 }).air(0, .06, 1600, .8, .5, { att: .001, dec: .014 })
      .ping(0, 510 + i * 40, [[1, .3, .3], [1.48, .24, .25], [2.76, .12, .14]], 1).warm(1.6)
      .tone(.06, .26, [[0, 560], [.4, 1080], [1, 700]], .5, { w: 'reed', att: .01, dec: .11, rel: .06 }).ping(0, 1240, [[1, .3, .12], [1.5, .2, .09]], 1); } },
  bossdown: { len: 1.5, db: -15, cap: 1, make: function (k) {
    k.tone(0, 1.05, [[0, 760], [1, 110]], .4, { w: 'reed', att: .01, rel: .1, vib: [7, 2.2] });
    [0, .17, .32, .45, .56, .66, .75, .83].forEach(function (t, i) { k.tone(t, .12, [[0, 240 - i * 14], [1, 100 - i * 5]], .5, { att: .002, dec: .035 }).ping(t, 620 - i * 34, [[1, .14, .06]], 1); });
    k.tone(.98, .4, [[0, 190], [.2, 80], [1, 48]], .8, { att: .003, dec: .11 }).air(.98, .3, [[0, 1800], [1, 300]], .8, .6, { type: 'lp', att: .002, dec: .07 }); } },
  spike: { len: .4, db: -15.5, r: .5, cap: 1, gap: 150, make: function (k) {
    k.ping(0, 1480, [[1, .4, .18], [1.5, .3, .13], [2.7, .16, .07]], 1).air(0, .02, 4200, 1, .5, { att: .001, dec: .004 }).tone(.04, .3, [[0, 700], [.2, 860], [1, 300]], .42, { w: 'reed', att: .006, dec: .12, rel: .08, vib: [16, .6] }); } },
  arrow: { len: .5, db: -16, r: .4, cap: 2, gap: 100, make: function (k) {
    [0, .07, .14].forEach(function (t, i) { k.tone(t, .13, [[0, 440 * Math.pow(1.26, i)], [1, 760 * Math.pow(1.26, i)]], .4, { att: .006, dec: .06, rel: .03 }); });
    k.air(0, .42, [[0, 900], [.6, 4800], [1, 5600]], 1.3, .4, { att: .16, rel: .16 }); } },
  swing_rope: { len: .55, db: -18.5, v: 2, r: .8, cap: 1, gap: 150, make: function (k, i) {
    k.tone(0, .24, [[0, 150 + i * 18], [.5, 205], [1, 170]], .34, { w: 'honk', att: .03, rel: .08, trem: [38, .85], vib: [13, .8] });
    k.air(.08, .44, [[0, 500], [.5, 1700], [1, 700]], 1.2, .55, { att: .16, rel: .2 }); } }
};

// Effects that sing. Written in C, moved to the key of the song that is playing.
// The victory fanfare is the grandmother's motif with its hat on.
var JINGLES = {
  win:  { step: .155, dip: [.22, 2.7], parts: [
    ['brass', .5, 'E5 G5 A5 - - D5 C5 . E5 G5 C6 - - - - - - .'], ['brass', .34, 'C5 E5 F5 - - B4 G4 . C5 E5 G5 - - - - - - .'],
    ['glock', .4, '. . A6 . . D6 C6 . E6 G6 C7 . G6 . E7 . C7 .'], ['tuba', .62, 'C3 . F3 . . G3 C3 . G2 . C3 . . C3 C3 . . .'],
    ['timp', .5, 'C3 . . . . G2 C3 . G2 G2 C3 . . . C3 . . .']], drums: { snare: 'o.x..xx.xxX.......', crash: '..x.......X.......' } },
  star: { step: .075, dip: [.5, 1], parts: [['glock', .5, 'C6 E6 G6 A6 D7 - C7 - - - - - - -'], ['bell', .3, 'C5 . . . G5 . E6 - - - - - - -'], ['harp', .4, 'C5 E5 G5 C6 E6 G6 C7 . . . . . . .']] },
  hat:  { step: .09, parts: [['mbox', .5, 'E5 G5 A5 . . D6 C6 - - - -'], ['harp', .42, 'C4 . F4 . . G4 C5 - - - -']] },
  goal: { step: .1, dip: [.45, 1.3], parts: [['harp', .5, 'C4 E4 G4 C5 E5 G5 C6 E6 G6 - - - -'], ['strings', .34, '. . . C5 - - - - - - - . .'], ['strings', .3, '. . . E5 - - - - - - - . .'], ['strings', .3, '. . . G5 - - - - - - - . .'], ['glock', .36, '. . . . . . . . C7 . G7 . .']] },
  page: { step: .1, parts: [['harp', .5, '. . G5 C6 E6 - - - -'], ['glock', .3, '. . . . E6 . G6 - -']] },
  bossdown: { step: .13, delay: 1.12, dip: [.3, 2.4], parts: [['glock', .42, 'E6 G6 A6 . . D6 C6 . . .'], ['strings', .3, 'C5 - - - - - - - . .'], ['strings', .28, 'E5 - - - - - - - . .'], ['harp', .4, 'C4 G4 C5 E5 G5 B5 C6 . . .']] }
};

// Ten drops make a bubble, so the ladder takes ten steps and the tenth one lands home.
var LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 24];

/* ---------------------------------------------------------------- 4. SONGS */

/* inst  name: [voice, level, pan, reverb, echo, {options}]   lo = lowest note of its chords, bass = reads bass tokens,
 *         st = shortens its chords, pv = how hard it plays patterns when it also sings
 * sec   sections: ch = chords per bar ('A B' halves the bar), the rest are melodies ('_' = empty bar)
 * pat   accompaniment, played on whatever chord is sounding:
 *         chords  1 2 3 4... = notes of the chord from the bottom up, c = the chord, C = louder
 *         bass    1 3 5 6 7 8 = degrees, l = fifth below, a = steps into the next root
 * gain  evens the tracks out; measured with debug(), not guessed
 * drums X loud, x normal, o soft
 * form  [section, {instrument: what it plays}, {v: loudness, tr: transpose, fill: drums of the last bar}]
 *         'mel+12' an octave up, 'mel@h' a harmony below, 'mel@e' an echo half a bar later, softer
 * loop  where the form goes back to */
var SONGS = {

  // Opening the big book. The motif is the first thing you hear.
  title: {
    bpm: 104, gain: .39, key: 'G', loop: 1, echo: [.75, .28],
    inst: {
      lead: ['flute', .28, 0, .3, .16], glk: ['glock', .62, .3, .4, .2], gtr: ['nylon', .35, -.3, .16, 0, { lo: 55 }],
      str: ['strings', .17, .1, .4, 0, { lo: 57 }], ctr: ['clar', .24, .25, .3, 0], bass: ['bass', .55, 0, .04, 0, { bass: 1, lo: 40 }], dr: ['drums', 1.28, 0, .12]
    },
    sec: {
      I: { ch: 'G|Cmaj7|G|D7sus4 D7', mel: 'B5 D6 E6 - - A5 G5 -|- - - - . . . .|B5 D6 E6 - - G5 A5 -|- - - - . . . .' },
      A: { ch: 'G|C|Am D7|G|Em|C|Am D7|G',
        mel: 'B4 D5 E5 - - A4 G4 -|G4 A4 C5 - E5 - D5 -|C5 - E5 D5 C5 - A4 -|B4 - - - - - D5 G5|G5 - F#5 E5 - - D5 E5|E5 - D5 C5 - - B4 C5|D5 - C5 A4 F#4 - A4 C5|B4 - A4 - G4 - - .',
        glk: '. . . . . . . .|. . . . . . G5 B5|. . . . . . . .|. . B5 D6 E6 - . .|. . . . . . . .|. . . . . . E5 G5|. . . . . . . .|. . B5 D6 G6 - . .' },
      B: { ch: 'C|D|Bm|Em|C|G|Am|D7',
        mel: 'E5 - G5 - E5 D5 C5 -|D5 - F#5 - D5 C5 A4 -|B4 D5 F#5 - - E5 D5 -|E5 - - B4 G4 - B4 -|C5 E5 G5 - - F#5 E5 -|D5 - - B4 G4 - D5 -|C5 - B4 C5 E5 - D5 C5|D5 - - - - - . .',
        ctr: 'G4 - - - - - - -|F#4 - - - - - - -|F#4 - - - B4 - - -|G4 - - - E4 - - -|E4 - - - G4 - - -|B4 - - - D4 - - -|E4 - - - A4 - - -|F#4 - A4 - C5 - A4 -' },
      C: { ch: 'Em|Bm|C|G|Am|G/B|C|D7',
        mel: '. . G5 F#5 G5 - B4 -|. . F#5 E5 F#5 - D5 -|. . E5 D5 E5 - G4 -|. . D5 C5 D5 - B4 -|. . C5 D5 E5 - A5 -|. . G5 A5 B5 - G5 -|E5 - G5 - C6 - B5 -|A5 - - - - - . .' }
    },
    pat: { arp: '1 3 4 3 2 3 4 3', arp2: '1 3 4 5 4 3 4 2', pad: 'c - - - - - - -', b1: '1 - - - 5 - - -', b2: '1 - - 1 5 - a -' },
    drums: { d1: { shk: 'o.x.o.x.', thump: 'x.......' }, d2: { kick: 'x...x..o', brush: '..x...x.', shk: 'oxoxoxox' }, f1: { kick: 'x...x...', brush: '..x.xxxx', swell: 'x.......' } },
    form: [
      ['I', { glk: 'mel', gtr: 'arp', str: 'pad' }, { v: .85, fill: 'f1' }],
      ['A', { lead: 'mel', gtr: 'arp', bass: 'b1', dr: 'd1' }],
      ['B', { lead: 'mel', gtr: 'arp2', bass: 'b1', str: 'pad', dr: 'd1' }, { fill: 'f1' }],
      ['A', { lead: 'mel', ctr: 'mel@h', glk: 'glk', gtr: 'arp2', bass: 'b2', str: 'pad', dr: 'd2' }],
      ['C', { glk: 'mel', gtr: 'arp', str: 'pad', bass: 'b1' }, { v: .85, fill: 'f1' }],
      ['B', { lead: 'mel', ctr: 'ctr', glk: 'mel+12@e', gtr: 'arp2', bass: 'b2', str: 'pad', dr: 'd2' }, { fill: 'f1' }],
      ['A', { lead: 'mel+12', ctr: 'mel', glk: 'glk', gtr: 'arp2', bass: 'b2', str: 'pad', dr: 'd2' }, { v: .95 }]
    ]
  },

  // Walking a finger over the map. Each phrase is signed by Grandma: her five notes close it.
  map: {
    bpm: 112, gain: .39, key: 'D', swing: .56, loop: 0, echo: [.75, .2],
    inst: {
      lead: ['whistle', .27, 0, .26, .12], ctr: ['clar', .26, .3, .22, 0], box: ['mbox', .83, -.2, .35, .12], gtr: ['nylon', .34, -.3, .12, 0, { lo: 54 }],
      str: ['strings', .17, .15, .35, 0, { lo: 57 }], bass: ['bass', .54, 0, .03, 0, { bass: 1, lo: 38 }], dr: ['drums', 1.5, 0, .1]
    },
    sec: {
      A: { ch: 'D|G|Em A|D|D|G|Em A7|D',
        mel: 'D5 . F#5 . A5 - F#5 -|G5 - F#5 E5 D5 - B4 -|E5 . G5 . A5 - C#5 -|D5 - - - - - A4 -|D5 . F#5 . A5 - B5 -|B5 - A5 G5 - - F#5 G5|E5 - F#5 G5 E5 - C#5 -|F#5 A5 B5 - - E5 D5 -' },
      B: { ch: 'Bm|F#m|G|D|Em|A|Bm G|A7',
        mel: 'B4 - D5 - F#5 - - E5|C#5 - - - A4 - C#5 -|D5 - G5 - B5 - - A5|F#5 - - - D5 - F#5 -|G5 - F#5 E5 - - B4 -|E5 - D5 C#5 - - A4 -|D5 - F#5 - G5 - B5 -|A5 - - - G5 F#5 E5 -',
        ctr: 'F#4 - - - B4 - - -|A4 - - - F#4 - - -|B4 - - - G4 - - -|A4 - - - - - - -|B4 - - - G4 - - -|A4 - - - E4 - - -|F#4 - - - B4 - D5 -|C#5 - - - - - . .' },
      C: { ch: 'G|D/F#|Em|A7|G|D/F#|Em A7|D',
        mel: 'B4 - D5 - G5 - F#5 -|A5 - F#5 - D5 - - -|G5 - E5 - B4 - E5 -|C#5 - - - E5 - - -|B4 - D5 - G5 - B5 -|A5 - - F#5 D5 - - -|E5 - G5 - C#5 - E5 -|D5 - - - - - . .',
        ans: '. . . . . . . .|. . . . . A5 B5 D6|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . . . . .|F#5 A5 B5 - - E5 D5 -' }
    },
    pat: { walk: '1 . c . 1 . c .', walk2: '1 . c 4 1 3 c .', arp: '1 3 4 5 4 3 4 3', pad: 'c - - - - - - -', b1: '1 - . . 5 - . .', b2: '1 - . 1 5 - a -' },
    drums: { d1: { snap: '..x...x.', shk: 'o.xoo.xo' }, d2: { snap: '..x...x.', shk: 'oxoxoxox', thump: 'x...x..o', wbL: '.......o' }, f1: { snap: '..x...x.', wbH: '....x.xx', thump: 'x...x...' } },
    form: [
      ['A', { lead: 'mel', gtr: 'walk', bass: 'b1' }],
      ['A', { lead: 'mel', ctr: 'mel@h', gtr: 'walk2', bass: 'b1', dr: 'd1' }, { fill: 'f1' }],
      ['B', { lead: 'mel', ctr: 'ctr', gtr: 'arp', bass: 'b2', dr: 'd1', str: 'pad' }],
      ['A', { box: 'mel', gtr: 'walk', bass: 'b1', dr: 'd1' }, { v: .9 }],
      ['C', { ctr: 'mel', box: 'ans', gtr: 'arp', bass: 'b1', str: 'pad' }, { v: .92, fill: 'f1' }],
      ['B', { ctr: 'mel', box: 'mel+12', gtr: 'walk2', bass: 'b2', dr: 'd2', str: 'pad' }],
      ['A', { lead: 'mel', box: 'mel', ctr: 'mel@h', gtr: 'walk2', bass: 'b2', dr: 'd2' }, { fill: 'f1' }]
    ]
  },

  // The grandmother's song, complete, as she sings it at bedtime.
  story: {
    bpm: 92, gain: .43, meter: 3, key: 'F', loop: 1, echo: [1, .25],
    inst: {
      box: ['mbox', .95, 0, .42, .16], lead: ['flute', .28, .05, .36, .1], ctr: ['clar', .21, .3, .3, 0], harp: ['harp', .34, -.28, .3, 0, { lo: 53 }],
      str: ['strings', .17, .12, .42, 0, { lo: 57 }], bass: ['bass', .72, 0, .08, 0, { bass: 1, lo: 41 }]
    },
    sec: {
      I: { ch: 'F|F|Bbmaj7|C7' },
      A: { ch: 'F|Dm|Bb|C7|F|Dm|Gm7|C7|F|Dm|Bb|F/A|Gm|C7|F|F',
        mel: 'A4 C5 D5 - - G4|F4 - - - - .|D5 F5 G5 - - C5|Bb4 - - - A4 G4|A4 C5 D5 - - G4|F4 - - - G4 A4|Bb4 - - A4 G4 -|C5 - - - - -|A4 C5 D5 - - G4|F4 - - - A4 C5|F5 - - D5 Bb4 -|C5 - - - A4 C5|D5 - - Bb4 G4 -|E4 - G4 - Bb4 -|A4 - - G4 F4 -|F4 - - - - .' },
      B: { ch: 'Dm|Am|Bb|F|Gm|C7|F|F/A|Dm|Am|Bb|C|Bb|F/A|Gm|C7',
        mel: 'D5 - - E5 F5 -|E5 - - C5 A4 -|D5 - - C5 Bb4 -|A4 - - - F4 A4|Bb4 - - C5 D5 -|C5 - - Bb4 G4 -|A4 C5 F5 - - E5|C5 - - - - -|F5 - - E5 D5 -|E5 - C5 - A4 -|D5 F5 Bb5 - - A5|G5 - - - E5 -|F5 - D5 - Bb4 -|C5 - A4 - F4 -|G4 - Bb4 - D5 -|C5 - - - Bb4 -',
        ctr: 'F4 - - - - -|C5 - - - - -|F4 - - - - -|C4 - - - - -|G4 - - - - -|E4 - - - - -|F4 - - - - -|F4 - A4 - C5 -|A4 - - - - -|C5 - - - E4 -|F4 - - - - -|E4 - G4 - C5 -|D5 - - - F4 -|F4 - - - C4 -|D4 - - - G4 -|E4 - - - - -' }
    },
    pat: { arp: '1 2 3 4 3 2', arp2: '1 3 4 5 4 3', wal: '. . c . c .', pad: 'c - - - - -', b1: '1 - - - - -', b2: '1 - - - 5 -' },
    drums: {},
    form: [
      ['I', { harp: 'arp', str: 'pad' }, { v: .8 }],
      ['A', { box: 'mel+12', harp: 'arp' }],
      ['B', { lead: 'mel', harp: 'arp2', str: 'pad', bass: 'b1' }],
      ['A', { lead: 'mel', box: 'mel+12@e', harp: 'arp', str: 'pad', bass: 'b1' }],
      ['B', { box: 'mel', ctr: 'ctr', harp: 'arp', bass: 'b2', str: 'pad' }, { v: .92 }],
      ['A', { lead: 'mel+12', ctr: 'mel', box: 'mel@h', harp: 'arp2', str: 'pad', bass: 'b2' }, { v: .95 }]
    ]
  },

  // World 1. We are tiny: tiptoe on plucked strings, always stepping on the note next door.
  jardin: {
    bpm: 122, gain: .52, key: 'C', extra: 'C# D# F#', loop: 0, echo: [.75, .18],
    inst: {
      lead: ['pizz', .84, -.05, .2, .1], clar: ['clar', .31, .2, .22, 0], fl: ['flute', .27, .1, .28, .1], glk: ['glock', 1.08, .35, .32, .15],
      comp: ['pizz', .41, .3, .14, 0, { lo: 55 }], fag: ['clar', .2, -.3, .12, 0], str: ['strings', .17, 0, .35, 0, { lo: 57 }],
      bass: ['pizz', .59, -.1, .08, 0, { bass: 1, lo: 43 }], dr: ['drums', 1.18, 0, .12]
    },
    sec: {
      A: { ch: 'C|C|Dm|G7|C|F|C|G C',
        mel: 'G4 . C5 . E5 D#5 E5 .|G5 . E5 . C5 - . .|A4 . D5 . F5 E5 F5 .|G5 . F5 . D5 - . .|G4 . C5 . E5 D#5 E5 .|A5 . F5 . C5 - A4 .|E5 G5 A5 - . D5 C5 .|B4 . D5 . C5 . . .',
        glk: '. . . . . . . .|. . . . . . E6 G6|. . . . . . . .|. . . . . . D6 F6|. . . . . . . .|. . . . . . C6 A5|. . . . . . . .|. . . . . . C6 .' },
      V: { ch: 'C|C|Dm|G7|C|F|C|G C',
        mel: 'G4 G4 C5 C5 E5 D#5 E5 G5|G5+A5 G5 E5 . C5 - . .|A4 A4 D5 D5 F5 E5 F5 A5|G5+A5 G5 F5 . D5 - . .|G4 G4 C5 C5 E5 D#5 E5 G5|A5+B5 A5 F5 . C5 - A4 .|E5 G5 A5 - . D5 C5 .|B4 C5 D5 B4 C5 . G4 .',
        glk: '. . . . . . . .|. . . . . . E6 G6|. . . . . . . .|. . . . . . D6 F6|. . . . . . . .|. . . . . . C6 A5|. . . . . . . .|. . . . . . C6 .' },
      B: { ch: 'Am|Em|F|C|Am|D7|G|G7',
        mel: 'A4 - - C5 E5 - - D5|B4 - - - G4 - B4 -|C5 - - A4 F4 - A4 C5|E5 - - - . . . .|A4 - - C5 E5 - - G5|F#5 - - E5 D5 - A4 -|G5 - F5 - D5 - B4 -|D5 E5 F5 D5 B4 . . .',
        ans: '. . . . . . . .|. . . . . . . .|. . . . . . . .|. . G5 . E5 F5 G5 .|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . . . G5 .' },
      C: { ch: 'F|C|F|C|Dm|A7|D7|G7',
        mel: 'A4 . C5 . F5 - - E5|G5 . E5 . C5 - - -|A4 . C5 . F5 - - G5|E5 - - - . . . .|D5 . F5 . A5 - - G5|E5 . C#5 . A4 - - -|F#5 . A5 . D5 . F#5 .|G5 . . . . . G4 .',
        ans: '. . . . . . . .|. . . . . . . .|. . . . . . . .|. . C4 . E4 F4 G4 .|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . G3 A3 B3 . . .' }
    },
    pat: { off: '. . c . . . c .', off2: '. c . c . c . c', arp: '1 3 2 4 3 5 4 2', pad: 'c - - - - - - -', b1: '1 . . . 5 . . .', b2: '1 . 5 . 1 . a .', b3: '1 . 3 . 5 . 3 .' },
    drums: { d1: { wbL: 'x...x...', shk: '..o...o.' }, d2: { wbL: 'x..x..x.', wbH: '......ox', shk: 'o.xoo.xo', thump: 'x...x...', tri: 'x.......|........' }, d3: { shk: 'oxoxoxox', thump: 'x...x..o', rim: '..x...x.' }, f1: { wbH: 'x.x.xxx.', wbL: '.x.x....', thump: 'x...x...', bubH: '.....x.x' } },
    form: [
      ['A', { lead: 'mel', bass: 'b1', dr: 'd1' }],
      ['V', { lead: 'mel', glk: 'glk', comp: 'off', bass: 'b2', dr: 'd2' }, { fill: 'f1' }],
      ['B', { clar: 'mel', lead: 'ans', comp: 'arp', bass: 'b3', dr: 'd2', str: 'pad' }],
      ['V', { lead: 'mel', fag: 'mel-12', comp: 'off2', bass: 'b2', dr: 'd3' }, { fill: 'f1' }],
      ['C', { lead: 'mel', fag: 'ans', comp: 'off', bass: 'b1', dr: 'd1' }, { v: .92 }],
      ['B', { fl: 'mel+12', clar: 'mel@h', lead: 'ans', comp: 'arp', bass: 'b3', str: 'pad', dr: 'd3' }, { fill: 'f1' }],
      ['A', { lead: 'mel', fl: 'mel', glk: 'glk', comp: 'off2', bass: 'b2', dr: 'd3' }, { fill: 'f1' }]
    ]
  },

  // World 2. Marimba and hand drums; the tune knocks three times: long, long, short.
  sabana: {
    bpm: 112, gain: .38, key: 'F', extra: 'Eb', loop: 0, echo: [.75, .2],
    inst: {
      lead: ['marimba', .89, 0, .2, .1], kal: ['kalimba', 1, .35, .24, .18, { lo: 65, pv: .32 }], comp: ['marimba', .33, -.35, .12, 0, { lo: 53 }], choir: ['choir', .26, .1, .36, 0, { lo: 57, pv: .43 }],
      fl: ['flute', .3, .15, .28, .12], bass: ['bass', .55, 0, .03, 0, { bass: 1, lo: 41 }], dr: ['drums', .59, 0, .1]
    },
    sec: {
      A: { ch: 'F|Bb|F|C7|F|Bb|F|C F',
        mel: 'C5 - . C5 - . A4 -|D5 - . D5 - . C5 -|C5 - . A4 - . F4 -|G4 - - - . . A4 Bb4|C5 - . C5 - . F5 -|D5 - . F5 - . D5 -|A4 C5 D5 - - G4 F4 -|G4 - E4 - F4 - - -' },
      B: { ch: 'Dm|Bb|F|C|Dm|Bb|Gm7|C7',
        mel: 'F5 - . E5 - . D5 -|D5 - . C5 - . Bb4 -|A4 - . C5 - . F5 -|E5 - - - . . C5 D5|F5 - . E5 - . F5 -|G5 - . F5 - . D5 -|Bb4 - D5 - F5 - D5 -|C5 - - C5 - - E5 -',
        ctr: 'A4 - - - - - - -|F4 - - - - - - -|C5 - - - A4 - - -|G4 - - - - - - -|A4 - - - - - - -|Bb4 - - - - - - -|D4 - - - G4 - - -|E4 - - - G4 - - -' },
      C: { ch: 'F|F|Bb|F|Dm|Dm|Eb|C7',
        call: 'C5 - - - A4 - - -|. . . . . . . .|D5 - - - Bb4 - - -|. . . . . . . .|F5 - - - D5 - - -|. . . . . . . .|Eb5 - - - Bb4 - - -|G4 - - - - - . .',
        ans: '. . . . . . . .|F5 . C5 . A4 C5 F4 .|. . . . . . . .|A4 . C5 . F5 C5 A4 .|. . . . . . . .|D5 . F5 . A5 F5 D5 .|. . . . . . . .|. . C5 D5 E5 . C5 .' }
    },
    pat: {
      m1: '1 . 3 . . 2 . 3 1 . 3 . 2 . 3 .', m2: '1 3 . 2 3 . 1 3 . 2 3 . 1 . 2 .', k1: '. 2 . 3 . . 2 . . 3 . 2 . . 3 .', k2: '1 . 2 3 . 2 . 3 1 . 2 3 . 2 3 .', pad: 'c - - - - - - -',
      b1: '1 - . 5 - . 8 -', b2: '1 - . 1 - . 5 a'
    },
    drums: {
      d1: { dum: 'x.....x.', conL: '..x..x..', shk: 'oxoxoxox' },
      d2: { dum: 'X.....x...x.....', conL: '...x..x.....x.o.', conH: '..o...x.x.o...xx', shk: 'xoxoxoxoxoxoxoxo' },
      d3: { dum: 'X.....x...x...x.', conL: '...x..x.....x.o.', conH: '..o...x.x.o...xx', slap: '....x.......x...', shk: 'xoxoxoxoxoxoxoxo', cow: 'o..o..o.' },
      f1: { dum: 'X.......x.......', conH: '..xxx.xx..xxx...', conL: '............xxxx', slap: 'X.....x.........' }
    },
    form: [
      ['A', { lead: 'mel', comp: 'm1', bass: 'b1', dr: 'd1' }],
      ['A', { lead: 'mel', kal: 'k1', comp: 'm1', bass: 'b1', dr: 'd2' }, { fill: 'f1' }],
      ['B', { lead: 'mel', choir: 'pad', kal: 'k2', comp: 'm2', bass: 'b2', dr: 'd2' }],
      ['A', { kal: 'mel+12', lead: 'mel@h', comp: 'm1', bass: 'b1', dr: 'd1' }, { v: .92, fill: 'f1' }],
      ['C', { choir: 'call', lead: 'ans', kal: 'k1', bass: 'b1', dr: 'd3' }, { fill: 'f1' }],
      ['B', { fl: 'mel', lead: 'ctr', choir: 'pad', kal: 'k2', comp: 'm2', bass: 'b2', dr: 'd3' }],
      ['A', { lead: 'mel', fl: 'mel+12', choir: 'pad', kal: 'k1', comp: 'm2', bass: 'b2', dr: 'd3' }, { fill: 'f1' }]
    ]
  },

  // The cart race. A band that is late for its own concert; it even changes gear.
  carrera: {
    bpm: 176, gain: .40, key: 'C', extra: 'F#', tr: -2, loop: 1, echo: [.5, .12],
    inst: {
      lead: ['banjo', .71, 0, .1, .05], roll: ['banjo', .3, -.35, .08, 0, { lo: 55 }], acc: ['accord', .58, .3, .1, 0, { lo: 55, st: .4, pv: 1.44 }], slide: ['slide', .29, .1, .25, .1],
      horn: ['horn', .61, .35, .12, 0], tuba: ['tuba', .42, -.1, .06, 0, { bass: 1, lo: 38 }], glk: ['glock', .28, .3, .2, 0], dr: ['drums', .55, 0, .06]
    },
    sec: {
      I: { ch: 'G7|G7', horn: 'G4 . G4 G4 . . G4 .|B4 . B4 B4 . D5 . .' },
      A: { ch: 'C|C|F|G7|C|F|C G|C',
        mel: 'C5 C5 E5 C5 G5 - E5 -|C5 C5 E5 C5 G4 - - -|A4 A4 C5 A4 F5 - C5 -|B4 D5 G5 F5 D5 - - -|C5 C5 E5 C5 G5 - E5 -|A5 - F5 - C5 - A5 -|G5 F#5 G5 E5 D5 - B4 -|C5 . G4 . C5 . . .' },
      B: { ch: 'F|C|F|G|C|F/A|D7|G7',
        mel: 'A5 . A5 . F5 G5 A5 .|G5 . G5 . E5 F5 G5 .|A5 . A5 . F5 G5 A5 C6|B5 . . . G5 . . .|E5 G5 A5 - - D5 C5 -|C5 E5 F5 - - B4 A4 -|F#5 A5 . F#5 A5 - C6 -|B5 A5 G5 F5 E5 D5 C5 B4',
        horn: '. . . . . . . .|. . . . . . . .|. . . . . . . .|. . G4 G4 . . G4 .|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . . . . .' },
      C: { ch: 'C|C|F|F|C|Am|D7|G7',
        mel: 'G5 - - - - - - -|E5 - - - . . . .|A5 - - - - - - -|F5 - - - . . . .|G5 - - - C6 - - -|E5 - - - A5 - - -|F#5 - - - A5 - - -|G5 - - - . . . .',
        horn: '. . . . . . . .|. . . . . C4 C4 .|. . . . . . . .|. . . . . F4 F4 .|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . G4 . G4 .' }
    },
    pat: { pah: '. . c . . . c .', pah2: '. . c . . c c .', roll: '1 3 4 2 3 4 3 2', b1: '1 . . . 5 . . .', b2: '1 . . . 5 . a .', b3: '1 . 3 . 5 . 6 .' },
    drums: {
      d0: { snare: 'o.o.oooo', kick: 'x...x...' }, d1: { brush: 'oxXooxXo', kick: 'x...x...' }, d2: { snare: 'o.Xoo.Xo', kick: 'x...x...', wbH: 'x..x..x.', hat: 'x.x.x.x.' },
      d3: { wbL: 'x...x...', wbH: '..x...x.|..x..xx.' }, f1: { snare: 'xxxxX.X.', kick: 'x...x...', cow: '....x.x.' }
    },
    form: [
      ['I', { horn: 'horn', dr: 'd0' }],
      ['A', { lead: 'mel', tuba: 'b1', acc: 'pah', dr: 'd1' }],
      ['A', { lead: 'mel', glk: 'mel+12', tuba: 'b2', acc: 'pah', roll: 'roll', dr: 'd2' }, { fill: 'f1' }],
      ['B', { lead: 'mel', horn: 'horn', tuba: 'b3', acc: 'pah2', dr: 'd2' }, { fill: 'f1' }],
      ['C', { slide: 'mel', horn: 'horn', tuba: 'b1', dr: 'd3' }, { v: .92, fill: 'f1' }],
      ['A', { acc: 'mel', lead: 'mel@h', tuba: 'b2', roll: 'roll', dr: 'd2' }, { tr: 2 }],
      ['B', { lead: 'mel', acc: 'mel@h', horn: 'horn', tuba: 'b3', roll: 'roll', dr: 'd2' }, { tr: 2, fill: 'f1' }],
      ['A', { lead: 'mel', glk: 'mel+12', acc: 'mel', tuba: 'b3', roll: 'roll', dr: 'd2' }, { tr: 2, fill: 'f1' }]
    ]
  },

  // World 3. A music box skating in circles.
  helado: {
    bpm: 144, gain: .39, meter: 3, key: 'C', extra: 'Ab F#', tr: 4, loop: 0, echo: [1, .26],
    inst: {
      lead: ['mbox', .78, 0, .4, .16], glk: ['glock', .63, .3, .42, .2, { lo: 60, pv: .46 }], cel: ['kalimba', .37, -.3, .3, 0, { lo: 60 }], harp: ['harp', .29, -.2, .25, 0, { lo: 52 }],
      fl: ['flute', .26, .1, .34, .1], str: ['strings', .17, .1, .42, 0, { lo: 57 }], bass: ['bass', .54, 0, .06, 0, { bass: 1, lo: 40 }], dr: ['drums', 1.72, .1, .2]
    },
    sec: {
      A: { ch: 'C|C|F|C|Dm|G7|C|G|C|Em|F|C|C|Am|G7|C',
        mel: 'G5 - E5 - G5 -|C6 - - - B5 -|A5 - F5 - A5 -|G5 - - - E5 -|F5 - D5 - F5 -|B5 - - - A5 -|G5 - E5 - C5 -|D5 - - - - -|G5 - E5 - G5 -|B5 - - - G5 -|A5 - C6 - A5 -|G5 - - - E5 -|E5 G5 A5 - - D5|C5 - - - E5 -|D5 - F5 - B4 -|C5 - - - - -' },
      B: { ch: 'Am|Am|Em|Em|F|F|G|G|Am|Am|Em|Em|F|Fm|C|G7',
        mel: 'E5 - - D5 C5 -|A4 - C5 - E5 -|G5 - - A5 G5 -|E5 - - - B4 -|C5 - - D5 C5 -|A4 - C5 - F5 -|D5 - - E5 D5 -|B4 - - - - -|E5 - - D5 C5 -|C5 - E5 - A5 -|B5 - - A5 G5 -|E5 - - - G5 -|A5 - - G5 F5 -|Ab5 - - G5 F5 -|E5 - G5 - C6 -|B5 - - - D5 -' },
      C: { ch: 'F|C|Dm|Am|F|C|D7|G7',
        mel: 'C6 - A5 - F5 -|G5 - - - - -|A5 - F5 - D5 -|E5 - - - - -|F5 - A5 - C6 -|E6 - - D6 C6 -|A5 - F#5 - D5 -|G5 - - - - -' }
    },
    pat: { wal: '. . c . c .', wal2: '. . c . c 4', run: '1 3 4 5 4 3', run2: '4 3 2 3 4 5', pad: 'c - - - - -', b1: '1 - - - . .', b2: '1 - - - 5 -|1 - - - a -' },
    drums: { d1: { sleigh: 'x.o.o.' }, d2: { sleigh: 'x.o.o.', tri: 'x.....|......', brush: '..x.x.' }, f1: { sleigh: 'xoxoxo', brush: '..x.xx', swell: 'x.....' } },
    form: [
      ['A', { lead: 'mel', cel: 'wal', bass: 'b1' }],
      ['B', { lead: 'mel', harp: 'run', bass: 'b1', str: 'pad', dr: 'd1' }, { fill: 'f1' }],
      ['A', { glk: 'mel', lead: 'mel@h', cel: 'wal', bass: 'b2', str: 'pad', dr: 'd2' }],
      ['C', { lead: 'mel', harp: 'run2', str: 'pad' }, { v: .86, fill: 'f1' }],
      ['B', { fl: 'mel', glk: 'run+12', harp: 'run', bass: 'b2', str: 'pad', dr: 'd2' }, { fill: 'f1' }],
      ['A', { lead: 'mel', fl: 'mel@h', cel: 'wal2', harp: 'run', bass: 'b2', str: 'pad', dr: 'd2' }]
    ]
  },

  // World 4. Under ink: nothing hurries and everything answers back from far away.
  mar: {
    bpm: 78, gain: .37, key: 'C', extra: 'Ab Bb Eb', tr: 3, loop: 1, echo: [.75, .46],
    inst: {
      lead: ['vibes', 1.06, 0, .4, .34], fl: ['flute', .24, .2, .45, .34], whale: ['clar', .3, -.2, .5, .3], harp: ['harp', .29, -.35, .34, .2, { lo: 55 }],
      pad: ['choir', .1, 0, .5, 0, { lo: 57 }], str: ['strings', .16, .2, .5, 0, { lo: 60 }], bass: ['bass', .73, 0, .1, 0, { bass: 1, lo: 40 }], dr: ['drums', 2.01, 0, .4]
    },
    sec: {
      I: { ch: 'C6|Fmaj7' },
      A: { ch: 'C6|C6|Fmaj7|Em7|Am7|Fmaj7|Dm7|Gsus4 G',
        mel: 'E5 G5 A5 - - - - -|D5 - - - C5 - - -|A4 - - C5 E5 - - -|D5 - - - B4 - - -|C5 - - E5 G5 - - -|A5 - - G5 E5 - - -|F5 - - E5 D5 - A4 -|C5 - - - B4 - - -' },
      B: { ch: 'Fmaj7|Em7|Dm7|C6|Abmaj7|Bb|C6|Gsus4',
        mel: 'A5 - - - G5 - E5 -|G5 - - - D5 - - -|F5 - - - E5 - C5 -|E5 - - - . . G4 -|C5 - - - Eb5 - - -|D5 - - - F5 - - -|E5 - - G5 - - C6 -|G5 - - - D5 - - -',
        ctr: 'C5 - - - - - - -|B4 - - - - - - -|A4 - - - - - - -|G4 - - - - - - -|Eb4 - - - - - - -|Bb4 - - - - - - -|C5 - - - - - - -|C5 - - - B4 - - -' },
      C: { ch: 'Am7|Em7|Fmaj7|C6|Am7|Em7|Abmaj7|Gsus4',
        mel: 'A4 - - - C5 - - -|B4 - - - - - G4 -|A4 - - - E5 - - -|D5 - - - C5 - - -|C5 - - - E5 - - -|D5 - - - B4 - - -|Eb5 - - - C5 - - -|D5 - - - - - . .',
        ans: '. . . . . . . .|. . . . . G5 B5 D6|. . . . . . . .|. . . . . E6 G6 A6|. . . . . . . .|. . . . . B5 D6 E6|. . . . . . . .|. . . . D6 C6 G5 -' }
    },
    pat: { up: '1 2 3 4 5 4 3 2', up2: '1 2 3 4 5 6 5 4 3 4 5 6 5 4 3 2', pad: 'c - - - - - - -', b1: '1 - - - - - - -', b2: '1 - - - - 5 8 -' },
    drums: {
      d0: { bubL: '.......x|...o....', bubH: '...o....|......xo' },
      d1: { thump: 'x......o', bubL: '...x....|......o.', bubH: '......o.|..o..x..', shk: '..o...o.' },
      d2: { thump: 'x..o..x.', bubL: '...x....|......o.', bubH: '......ox|..o..x..', shk: 'o.xoo.xo', tri: 'o.......|........|........|........' }, f1: { thump: 'x...x...', bubL: 'x.x.....', bubH: '...x.xxx', swell: 'x.......' }
    },
    form: [
      ['I', { harp: 'up', pad: 'pad', dr: 'd0' }, { v: .85 }],
      ['A', { lead: 'mel', harp: 'up', pad: 'pad', bass: 'b1', dr: 'd0' }],
      ['B', { lead: 'mel', harp: 'up', pad: 'pad', bass: 'b2', dr: 'd1' }],
      ['A', { fl: 'mel', lead: 'mel@h', harp: 'up2', pad: 'pad', bass: 'b2', dr: 'd2' }, { fill: 'f1' }],
      ['C', { whale: 'mel', lead: 'ans', pad: 'pad', bass: 'b1', dr: 'd0' }, { v: .92 }],
      ['B', { fl: 'mel', lead: 'ctr', harp: 'up2', str: 'pad', pad: 'pad', bass: 'b2', dr: 'd2' }, { fill: 'f1' }]
    ]
  },

  // World 5. 160 exactly: every two beats (750 ms) a platform lights up and its chime rings.
  // neonA = first half of the bar (platforms `1`), neonB = second half (platforms `2`).
  ciudad: {
    bpm: 160, gain: .31, key: 'E', mode: 'dor', extra: 'D#', swing: .54, loop: 0, echo: [.75, .26],
    inst: {
      lead: ['lead', .52, 0, .18, .16], ep: ['epiano', .4, -.25, .16, 0, { lo: 54, st: .7 }], clav: ['clav', .64, .35, .08, .06, { lo: 59, pv: .71 }], vib: ['vibes', .75, .2, .26, .16],
      pad: ['choir', .1, 0, .35, 0, { lo: 57 }], bass: ['fbass', .44, 0, .02, 0, { bass: 1, lo: 40 }], dr: ['drums', .66, 0, .08], neon: ['drums', .94, 0, .22]
    },
    sec: {
      A: { ch: 'Em7|Em7|A7|A7|Em7|Em7|D|Bm7|Em7|Em7|A7|A7|G|A|Em7|Em7',
        mel: 'E5 . G5 . A5 . B5 -|- - A5 G5 - E5 . .|E5 . G5 . A5 . C#6 -|- - B5 A5 - G5 . .|G5 B5 C#6 - - F#5 E5 -|. . D5 E5 . G5 . .|F#5 - . A5 - . D5 -|E5 - D5 . B4 - . .|E5 . G5 . A5 . B5 -|- - A5 G5 - E5 . .|E5 . G5 . A5 . C#6 -|- - D6 C#6 - A5 . .|B5 - . A5 - . G5 -|A5 - . G5 - . E5 -|G5 B5 C#6 - - F#5 E5 -|. . . . . . B4 D5' },
      B: { ch: 'Gmaj7|Gmaj7|A7|A7|Em7|Em7|D|D|Gmaj7|Gmaj7|A7|A7|Em7|D|Em7|B7',
        mel: 'D6 - - - B5 - - -|A5 - B5 - G5 - - -|C#6 - - - A5 - - -|G5 - A5 - E5 - - -|B5 - - - G5 - - -|F#5 - G5 - E5 - - -|F#5 - - A5 - - D6 -|C#6 - - - A5 - - -|D6 - - - B5 - - -|A5 - B5 - D6 - - -|E6 - - - C#6 - - -|A5 - B5 - C#6 - - -|B5 . B5 . A5 . G5 .|A5 . A5 . F#5 . D5 .|G5 B5 C#6 - - F#5 E5 -|. . F#5 - A5 - B5 -',
        ctr: 'B4 - - - D5 - - -|- - - - B4 - - -|C#5 - - - E5 - - -|- - - - C#5 - - -|G4 - - - B4 - - -|- - - - G4 - - -|A4 - - - F#4 - - -|A4 - - - - - - -|B4 - - - D5 - - -|- - - - G5 - - -|G5 - - - E5 - - -|C#5 - - - E5 - - -|G5 . G5 . E5 . B4 .|F#5 . F#5 . D5 . A4 .|B4 - - - - - - -|. . D#5 - F#5 - A5 -' },
      C: { ch: 'Em7|Em7|A7|A7|Em7|Em7|A7|B7',
        riff: '. . . . . . E4 G4|A4 . . B4 . . . .|. . . . . . E4 G4|A4 . . C#5 . . . .|. . . . . . E5 D5|B4 . . G4 . . . .|. . E4 . G4 . A4 .|B4 . . D#5 . F#5 . .' }
    },
    pat: {
      e1: '. . . c - . . .|. . c . . c - .', e2: 'c . . c . . c -|. . c . . c . .', k1: '1 . . 2 . 3 . 2|. 3 . 1 . . 2 3', pad: 'c - - - - - - -',
      b1: '1 . . 8 . 7 8 .|1 . 1 . 5 7 . .', b2: '1 . 8 1 . 8 7 5|1 1 . 8 . 5 7 a', b3: '1 . . . . . 8 .|1 . . . 7 . 5 .',
    },
    drums: {
      n: { neonA: 'X.......', neonB: '....X...', ready: '..oo..oo' },
      d1: { kick: 'X..x..x.|x.x...x.', snare: '....X...|....X..o', hat: 'x.x.x.x.' },
      d2: { kick: 'X..x..x.|x.x..x..', snare: '....X...|....X.oo', hat: 'xoxoxoxo', ohat: '......x.|........', tamb: '....x...' },
      d3: { kick: 'X.......|X.....x.', clap: '....X...', hat: '..x...x.', conH: '...x..xx|.x.x..x.', conL: '.x...x..|...x.x..' },
      f1: { kick: 'X..x..x.', snare: '....XoxX', tom: '......xx', hat: 'x.x.....' }
    },
    form: [
      ['A', { lead: 'mel', ep: 'e1', bass: 'b1', dr: 'd1', neon: 'n' }],
      ['A', { lead: 'mel', ep: 'e1', clav: 'k1', bass: 'b2', dr: 'd2', neon: 'n' }, { fill: 'f1' }],
      ['B', { lead: 'mel', pad: 'pad', ep: 'e2', bass: 'b1', dr: 'd2', neon: 'n' }, { fill: 'f1' }],
      ['C', { clav: 'riff', ep: 'e1', bass: 'b3', dr: 'd3', neon: 'n' }, { fill: 'f1' }],
      ['A', { vib: 'mel', clav: 'k1', bass: 'b1', dr: 'd1', neon: 'n' }, { v: .95 }],
      ['B', { lead: 'mel', vib: 'ctr', pad: 'pad', ep: 'e2', clav: 'k1', bass: 'b2', dr: 'd2', neon: 'n' }, { fill: 'f1' }]
    ]
  },

  // World 6. An accordion on a windy rooftop, swinging its legs.
  tejados: {
    bpm: 138, gain: .40, key: 'F', extra: 'Db F# B', tr: 2, swing: .64, loop: 0, echo: [.5, .14],
    inst: {
      lead: ['accord', .52, 0, .2, .08], vio: ['clar', .28, .3, .2, 0], wh: ['whistle', .22, .15, .34, .18], gtr: ['nylon', .28, -.3, .08, 0, { lo: 54, st: .45 }],
      vib: ['vibes', .45, .3, .25, .1], bass: ['bass', .47, 0, .03, 0, { bass: 1, lo: 40 }], dr: ['drums', 1.22, 0, .1]
    },
    sec: {
      A: { ch: 'F6|F6|Gm7|C7|F6|D7|Gm7 C7|F6',
        mel: 'A4 C5 - A4 D5 - C5 -|A4 C5 - A4 F5 - - -|Bb4 D5 - Bb4 F5 - D5 -|E5 - D5 C5 - Bb4 G4 -|A4 C5 - A4 D5 - C5 -|F#5 A5 - F#5 D5 - C5 -|Bb4 - D5 F5 E5 - C5 -|A4 C5 D5 - - G4 F4 -' },
      B: { ch: 'Bb6|Bbm6|F/A|D7|Gm7|C7|F6 D7|Gm7 C7',
        mel: 'D5 - - F5 - - G5 -|Db5 - - F5 - - G5 -|C5 - - F5 - - A5 -|A5 - F#5 - D5 - C5 -|Bb4 - D5 - F5 - - D5|E5 - - D5 C5 - Bb4 -|A4 C5 F5 - - F#5 A5 -|G5 - F5 D5 E5 - - -',
        ctr: 'Bb4 - - - - - - -|Bb4 - - - - - - -|A4 - - - - - - -|F#4 - - - A4 - - -|G4 - - - - - - -|G4 - - - E4 - - -|F4 - - - F#4 - - -|D4 - - - E4 - - -' },
      C: { ch: 'Bb6|F6|Gm7|F6|Bb6|F6|G7|C7',
        mel: 'D5 - - - - - F5 -|C5 - - - - - - -|Bb4 - - - - - D5 -|A4 - - - - - - -|D5 - - - - - G5 -|F5 - - - C5 - - -|B4 - D5 - G5 - F5 -|E5 - - - - - . .',
        ans: '. . . . . . . .|. . . . A5 C6 D6 -|. . . . . . . .|. . . . F5 A5 C6 -|. . . . . . . .|. . . . . . . .|. . . . . . . .|. . . . G5 A5 Bb5 -' }
    },
    pat: { pomp: 'c . C . c . C .', pomp2: 'c . C . c c C .', b1: '1 - . . 5 - . .', b2: '1 - 3 - 5 - a -', b3: '1 - 5 - 3 - a -', v1: '. 3 . 4 . . 5 .' },
    drums: { d1: { brush: '..x...x.', hat: 'x..ox..o' }, d2: { hat: 'x.xox.xo', brush: '..X...X.', thump: 'x...x...', rim: '......o.' }, d3: { tri: 'x.......|........', shk: 'o.xoo.xo' }, f1: { brush: 'x.xxx.xx', rim: '....x.xx', thump: 'x...x...' } },
    form: [
      ['A', { lead: 'mel', gtr: 'pomp', bass: 'b1' }],
      ['A', { lead: 'mel', vio: 'mel@h', gtr: 'pomp', bass: 'b2', dr: 'd1' }, { fill: 'f1' }],
      ['B', { lead: 'mel', vio: 'ctr', gtr: 'pomp2', bass: 'b2', dr: 'd2' }],
      ['A', { vio: 'mel', vib: 'v1', gtr: 'pomp', bass: 'b3', dr: 'd2' }, { v: .95, fill: 'f1' }],
      ['C', { wh: 'mel+12', vib: 'ans', gtr: 'pomp', bass: 'b1', dr: 'd3' }, { v: .92, fill: 'f1' }],
      ['B', { wh: 'mel', lead: 'mel@h', gtr: 'pomp2', bass: 'b2', dr: 'd2' }],
      ['A', { lead: 'mel', wh: 'mel+12', vib: 'v1', gtr: 'pomp2', bass: 'b3', dr: 'd2' }, { fill: 'f1' }]
    ]
  },

  // World 7. One pencil on blank paper; every page turned brings an instrument back.
  pagina: {
    bpm: 96, gain: .46, key: 'C', loop: 0, echo: [.75, .34],
    inst: {
      lead: ['pencil', 1.33, 0, .26, .26, { lo: 57, pv: .6 }], box: ['mbox', .86, .2, .36, .16], mar: ['marimba', .48, -.3, .2, 0, { lo: 57 }], gtr: ['nylon', .37, .3, .2, 0, { lo: 55 }],
      fl: ['flute', .28, .05, .34, .12], str: ['strings', .17, 0, .42, 0, { lo: 57 }], acc: ['accord', .55, -.15, .26, 0], bass: ['bass', .58, 0, .06, 0, { bass: 1, lo: 40 }], dr: ['drums', 1.11, 0, .16]
    },
    sec: {
      A: { ch: 'Am|F|C|G|Am|F|C|G',
        mel: 'A4 . . E5 . . C5 .|. . A4 . . C5 . .|G4 . . E5 . . C5 .|. . B4 . . D5 . .|A4 . . E5 . . A5 .|. . F5 . . C5 A4 .|E5 G5 A5 - - D5 C5 -|B4 - - . D5 . G4 .',
        ctr: 'E4 - - - - - - -|F4 - - - A4 - - -|G4 - - - - - - -|D4 - - - G4 - - -|A4 - - - E4 - - -|F4 - - - - - - -|C5 - - - G4 - - -|G4 - - - B4 - - -' },
      B: { ch: 'F|G|Em|Am|F|C|Dm|G',
        mel: 'C5 - - A4 C5 - F5 -|D5 - - B4 D5 - G5 -|E5 - - - B4 - E5 -|C5 - - - A4 - - -|A5 - - G5 F5 - C5 -|G5 - - F5 E5 - C5 -|D5 - F5 - A5 - F5 -|G5 - - - D5 - - -' },
      C: { ch: 'F|G|Am|G', mel: '. . . . . . . .|. . . . . . D5 E5|C5 - - - - - . .|. . . . . . . .' }
    },
    pat: { dots: '. 3 . . 2 . . 4', arp: '1 3 4 5 4 3 4 3', m1: '1 . 3 2 . 3 1 .', chop: '. . c . . . c .', pad: 'c - - - - - - -', b0: '1 - - - . . . .', b1: '1 - - - 5 - - -', b2: '1 - . 1 5 - a -' },
    drums: {
      d0: { scrA: 'x.......|........', scrB: '....o...|........', tick: '........|......o.' },
      d1: { scrA: 'x.......', scrB: '....x...', tick: '..o...oo' },
      d2: { scrA: 'x...x...', scrB: '..x...x.', tick: '.o.o.o.o', thump: 'x...x..o' },
      d3: { scrA: 'x...x...', scrB: '..x...x.', kick: 'x..x.x..', snap: '..x...x.', shk: 'oxoxoxox' }, f1: { tick: 'x.x.xxxx', scrA: '....x...', scrB: '......x.', swell: 'x.......' }
    },
    form: [
      ['A', { lead: 'mel', dr: 'd0' }, { v: .9 }],
      ['A', { lead: 'mel', bass: 'b0', gtr: 'dots', dr: 'd1' }],
      ['B', { box: 'mel', lead: 'dots', bass: 'b1', gtr: 'arp', dr: 'd1' }, { fill: 'f1' }],
      ['A', { lead: 'mel', box: 'mel+12', str: 'pad', mar: 'm1', bass: 'b1', dr: 'd2' }],
      ['B', { fl: 'mel', box: 'mel@h', str: 'pad', gtr: 'arp', mar: 'm1', bass: 'b2', dr: 'd3' }, { fill: 'f1' }],
      ['A', { fl: 'mel+12', lead: 'mel', acc: 'ctr', str: 'pad', gtr: 'chop', mar: 'm1', bass: 'b2', dr: 'd3' }],
      ['C', { lead: 'mel', str: 'pad', dr: 'd0' }, { v: .8 }]
    ]
  },

  // The bosses. Big shoes, silly walk: tense, but nobody is really scared.
  jefe: {
    bpm: 150, gain: .43, key: 'D', mode: 'min', extra: 'C# G# B', loop: 1, echo: [.5, .14],
    inst: {
      lead: ['organ', .39, 0, .16, .06], br: ['brass', .61, .15, .2, .04], stc: ['pizz', .36, -.3, .1, 0, { lo: 50 }], hi: ['pizz', .82, .25, .16, .08],
      str: ['strings', .17, .1, .3, 0, { lo: 57 }], glk: ['glock', .44, .35, .25, 0], bass: ['fbass', .46, 0, .03, 0, { bass: 1, lo: 38 }], timp: ['timp', .54, -.1, .2, 0, { bass: 1, lo: 38 }], dr: ['drums', .66, 0, .1]
    },
    sec: {
      I: { ch: 'Dm|A7', br: 'D4 . . D4 . . F4 .|E4 . . C#4 . . A3 .' },
      A: { ch: 'Dm|Dm|Gm|A7|Dm|Bb|Bb/D|A7',
        mel: 'D5 . D5 . F5 E5 D5 .|A5 . . G#5 . . A5 .|G5 . G5 . Bb5 A5 G5 .|E5 . . C#5 . . A4 .|D5 . D5 . F5 E5 D5 .|F5 . . D5 . . Bb5 .|F5 A5 Bb5 - - E5 D5 -|C#5 . E5 . A5 . . .',
        hit: 'D4 . . . . . . .|. . . . . . A4 .|G4 . . . . . . .|. . . . . . E4 .|D4 . . . . . . .|. . . . . . F4 .|. . . . . . . .|A4 . A4 . A4 . . .' },
      B: { ch: 'F|C|Gm|Dm|Bb|F|Gm|A7',
        mel: 'F5 - - A5 C6 - A5 -|G5 - - E5 C5 - - -|Bb5 - - A5 G5 - D5 -|F5 - - E5 D5 - - -|D5 - F5 - Bb5 - A5 -|C6 - - - A5 - F5 -|G5 - Bb5 - D6 - Bb5 -|A5 . A5 A5 . A5 C#6 .' },
      C: { ch: 'Dm|Dm|Bb|Bb|Gm|Gm|A7|A7',
        creep: 'D4 . . . F4 . . .|E4 . . . D4 . . .|D4 . . . F4 . . .|Bb4 . . . A4 . F4 .|G4 . . . Bb4 . . .|A4 . . . G4 . D4 .|E4 . G4 . C#5 . E5 .|A4 . . . . . . .',
        laugh: '. . . . . . . .|. . A5 G#5 A5 F5 D5 .|. . . . . . . .|. . F5 E5 F5 D5 Bb4 .|. . . . . . . .|. . D5 C#5 D5 Bb4 G4 .|. . . . . . . .|. . C#5 . E5 . A5 .' }
    },
    pat: { ost: '1 1 3 1 2 1 3 1', ost2: '1 2 3 2 4 3 2 3', stab: 'C . . C . . C .', pad: 'c - - - - - - -', b1: '1 . 1 1 . 1 1 .', b2: '1 . 1 8 . 1 5 a', b3: '1 . . . 1 . . .', t1: '1 . . . . . 5 5', t2: '1 . . 1 . . 5 .' },
    drums: {
      d1: { kick: 'X..x..x.', snare: '..x...xo', hat: 'xoxoxoxo' }, d2: { kick: 'X.x...x.', snare: '....X..o', hat: 'xoxoxoxo', tamb: 'x.x.x.x.' },
      d3: { tick: 'x.x.x.x.', rim: '....x...' }, f1: { snare: 'x.xxxxXX', tom: 'x..x..x.', kick: 'X...x...' }, f2: { snare: 'ooooxxxx', swell: 'x.......', kick: 'x.......' }
    },
    form: [
      ['I', { br: 'br', stc: 'ost', bass: 'b1', timp: 't1' }, { fill: 'f2' }],
      ['A', { lead: 'mel', stc: 'ost', bass: 'b1', timp: 't1', dr: 'd1' }],
      ['A', { lead: 'mel', br: 'hit', stc: 'ost', hi: 'mel+12', bass: 'b2', timp: 't2', dr: 'd1' }, { fill: 'f1' }],
      ['B', { br: 'mel', str: 'pad', stc: 'ost2', bass: 'b2', timp: 't1', dr: 'd2' }, { fill: 'f1' }],
      ['C', { hi: 'creep', glk: 'laugh', bass: 'b3', dr: 'd3' }, { v: .88, fill: 'f2' }],
      ['A', { hi: 'mel', lead: 'mel@h', br: 'hit', stc: 'ost', bass: 'b1', timp: 't2', dr: 'd1' }, { fill: 'f1' }],
      ['B', { lead: 'mel', br: 'mel@h', glk: 'mel', str: 'pad', stc: 'ost2', bass: 'b2', timp: 't2', dr: 'd2' }, { fill: 'f1' }]
    ]
  },

  // Borrón alone at the bottom of the page. A waltz with one dancer; the others arrive later.
  borron: {
    bpm: 126, gain: .37, meter: 3, key: 'A', mode: 'min', extra: 'G#', loop: 1, echo: [1, .32],
    inst: {
      lead: ['clar', .32, 0, .36, .16], cel: ['strings', .38, -.2, .36, 0, { lo: 50, pv: .64 }], box: ['mbox', .85, .3, .42, .26], harp: ['harp', .29, -.3, .28, 0, { lo: 52 }],
      str: ['strings', .17, .15, .4, 0, { lo: 57 }], fl: ['flute', .26, .15, .36, .1], br: ['brass', .56, .1, .3, 0], bass: ['bass', .5, 0, .06, 0, { bass: 1, lo: 40 }],
      timp: ['timp', .46, 0, .24, 0, { bass: 1, lo: 40 }], dr: ['drums', .65, 0, .16]
    },
    sec: {
      A: { ch: 'F/A|Am|Dm|Am|F|C|E7|E7|F/A|Am|Dm|G|C|F|E7|Am',
        mel: 'C4 E4 F4 - - B3|A3 - - - - .|D4 - - E4 F4 -|E4 - - - C4 -|A3 - C4 - F4 -|E4 - - - G4 -|G#4 - - F4 D4 -|E4 - - - - .|C4 E4 F4 - - B3|A3 - - - C4 E4|A4 - - G4 F4 -|G4 - - F4 D4 -|E4 - - - C4 -|A3 - - C4 F4 -|E4 - - D4 B3 -|A3 - - - - .' },
      B: { ch: 'F|C|F|G|C|Am|Dm|E7|F/A|Am|Dm|Dm|Am/E|F|E7|E7',
        mel: 'A4 - - C5 A4 -|G4 - - - E4 -|A4 - - C5 F5 -|D5 - - - B4 -|E5 - - D5 C5 -|C5 - - B4 A4 -|F4 - A4 - D5 -|B4 - - - G#4 -|C5 E5 F5 - - B4|A4 - - - E5 -|F5 - - E5 D5 -|A4 - - - D5 -|E5 - - C5 A4 -|C5 - - A4 F4 -|G#4 - B4 - D5 -|E4 - - - - .',
        ctr: 'F4 - - - - -|E4 - - - G4 -|F4 - - - A4 -|G4 - - - - -|G4 - - - - -|E4 - - - - -|D4 - - - F4 -|E4 - - - - -|A4 - - - - -|E4 - - - C5 -|A4 - - - - -|F4 - - - A4 -|C5 - - - E4 -|A4 - - - - -|E4 - - - G#4 -|B4 - G#4 - E4 .' },
      C: { ch: 'F/A|Am|F|F|C|C|E7|E7',
        mel: 'C5 E5 F5 - - B4|A4 - - - - -|A4 C5 F5 - - E5|C5 - - - - -|G4 C5 E5 - - D5|E5 - - - - -|D5 B4 G#4 - - B4|E4 - - - - -' }
    },
    pat: { wal: '. . c . c .', arp: '1 3 4 5 4 3', arp2: '1 2 3 4 3 2', pad: 'c - - - - -', b1: '1 - - - . .', b2: '1 - . . 5 -', b3: '1 . 1 . 5 .', t1: '1 . . . . .', t2: '1 . 1 . 5 5' },
    drums: { d1: { thump: 'x.....', brush: '..o.o.' }, d2: { kick: 'X.....', snare: '..x.x.|..x.xo', shk: 'oxoxox' }, d3: { kick: 'X..x..|X.....', snare: '..x.xo', tom: '....x.|x...xx', tamb: 'x.x.x.' }, f1: { snare: 'x.xxxX', tom: '..x.xx', kick: 'X.....', swell: 'x.....' } },
    form: [
      ['A', { lead: 'mel', bass: 'b1', box: 'mel+24@e' }, { v: .92 }],
      ['A', { lead: 'mel', cel: 'mel', harp: 'arp2', bass: 'b1', dr: 'd1' }],
      ['B', { fl: 'mel', cel: 'ctr', harp: 'arp', str: 'pad', bass: 'b2', timp: 't1', dr: 'd1' }, { fill: 'f1' }],
      ['A', { br: 'mel+12', lead: 'mel', harp: 'arp', str: 'wal', bass: 'b3', timp: 't1', dr: 'd2' }, { fill: 'f1' }],
      ['B', { fl: 'mel+12', br: 'mel', cel: 'ctr', harp: 'arp', str: 'pad', bass: 'b3', timp: 't2', dr: 'd3' }, { fill: 'f1' }],
      ['C', { box: 'mel+12', cel: 'pad', bass: 'b1' }, { v: .86 }]
    ]
  },

  // Every colour home. Grandma's song with the whole band, and a postcard from each world in the middle.
  final: {
    bpm: 128, gain: .34, key: 'C', tr: 2, loop: 1, echo: [.75, .18],
    inst: {
      br: ['brass', .68, 0, .22, .04], acc: ['accord', .52, -.2, .18, 0, { lo: 55, st: .4, pv: 1.38 }], fl: ['flute', .21, .2, .26, .08], glk: ['glock', .36, .32, .32, .1], pizz: ['pizz', 1.12, -.1, .2, .08], mar: ['marimba', 1.1, .1, .2, .06],
      box: ['mbox', .79, 0, .34, .1], vib: ['vibes', .93, 0, .36, .26], syn: ['lead', .7, 0, .18, .1], pen: ['pencil', 1.33, 0, .24, .2], gtr: ['nylon', .32, -.32, .1, 0, { lo: 55 }],
      str: ['strings', .17, .12, .34, 0, { lo: 57 }], bass: ['bass', .49, 0, .03, 0, { bass: 1, lo: 40 }], dr: ['drums', .62, 0, .1]
    },
    sec: {
      I: { ch: 'C|F|C|G7', mel: 'E5 G5 A5 - - D5 C5 -|. . . . F4 A4 C5 -|E5 G5 A5 - - D5 G5 -|- - - - . . . .' },
      A: { ch: 'C|Am|F|G7|C|Am|Dm G7|C|F|C/E|Dm|G|C|F|Dm G7|C',
        mel: 'E5 G5 A5 - - D5 C5 -|C5 - E5 - C5 B4 A4 -|A4 C5 D5 - - G4 F4 -|G4 - B4 - D5 - F5 -|E5 G5 A5 - - D5 C5 -|C5 - E5 - G5 - A5 -|A5 - F5 - D5 B4 D5 -|C5 - G4 - C5 - - -|F5 - - E5 F5 - A5 -|G5 - - E5 C5 - - -|D5 - - C5 D5 - F5 -|D5 - - C5 B4 - G4 -|E5 G5 A5 - - D5 C5 -|A4 C5 F5 - - E5 D5 -|F5 - E5 D5 B4 - D5 -|C5 - - - - - . .' },
      B: { ch: 'Am|Em|F|C|Dm|G|C|C|F|C|F|G|Am|F|Dm|G7',
        mel: 'A5 - - B5 C6 - A5 -|B5 - - G5 E5 - - -|A5 - - G5 F5 - A5 -|G5 - - - E5 - G5 -|F5 - - G5 A5 - F5 -|G5 - - F5 D5 - B4 -|E5 G5 C6 - - B5 C6 -|G5 - - - - - . .|A5 A5 . A5 C6 - A5 -|G5 G5 . G5 E5 - - -|A5 A5 . A5 C6 - D6 -|B5 - A5 - G5 - - -|C6 - B5 A5 - - E5 -|A5 - G5 F5 - - C5 -|D5 - F5 - A5 - G5 F5|G5 - - - F5 - D5 -',
        ctr: 'C5 - - - E5 - - -|G4 - - - B4 - - -|C5 - - - A4 - - -|C5 - - - G4 - - -|A4 - - - D5 - - -|B4 - - - G4 - - -|G4 - - - E5 - - -|E5 - D5 - C5 - . .|F5 F5 . F5 A5 - F5 -|E5 E5 . E5 C5 - - -|F5 F5 . F5 A5 - A5 -|G5 - D5 - B4 - - -|E5 - - - C5 - - -|F5 - - - A4 - - -|A4 - - - F5 - - -|B4 - - - D5 - B4 -' },
      // garden, savannah, ice cream, sea, city, rooftops, last page... and home
      M: { ch: 'C|C|C|F|C|F C|C6|G|Am7|Am7|C6|C6|Am|F|G7sus4|G7',
        pizz: 'G4 . C5 . E5 . E5 .|G5 . E5 . C5 - . .|_|_|_|_|_|_|_|_|_|_|_|_|_|_', mar: '_|_|G5 - . G5 - . E5 -|A5 - . A5 - . G5 -|_|_|_|_|_|_|_|_|_|_|_|_',
        box: '_|_|_|_|G5 - E5 G5 C6 - - B5|A5 - F5 A5 G5 - - -|_|_|_|_|_|_|_|_|_|_', vib: '_|_|_|_|_|_|E5 G5 A5 - - - - -|D5 - - - B4 - - -|_|_|_|_|_|_|_|_',
        syn: '_|_|_|_|_|_|_|_|A4 . C5 . D5 . E5 -|- - D5 C5 - A4 . .|_|_|_|_|_|_', acc: '_|_|_|_|_|_|_|_|_|_|E5 G5 - E5 A5 - G5 -|E5 G5 - E5 C6 - - -|_|_|_|_',
        pen: '_|_|_|_|_|_|_|_|_|_|_|_|A4 . . E5 . . C5 .|. . A4 . . C5 . .|_|_', br: '_|_|_|_|_|_|_|_|_|_|_|_|_|_|G4 - A4 - C5 - D5 -|G5 - - - - - . .' }
    },
    pat: { pah: '. . c . . . c .', pah2: '. c . c . c . c', arp: '1 3 4 5 4 3 4 3', pad: 'c - - - - - - -', b1: '1 - . . 5 - . .', b2: '1 . 1 . 5 . a .', b3: '1 - 5 - 1 - a -' },
    drums: {
      d1: { kick: 'x...x...', shk: 'oxoxoxox', clap: '..x...x.' }, d2: { kick: 'X..xx...', snare: '..X...X.', hat: 'xoxoxoxo', tamb: '..x...x.' },
      d3: { kick: 'X..xx.x.', snare: '..X...Xo', ohat: '.x.x.x.x', tamb: 'xoxoxoxo' }, f1: { snare: 'x.xxxxXX', tom: '..x.x.xx', kick: 'X...x...' }, f2: { snare: 'ooooxxxx', swell: 'x.......', kick: 'x...x...' }
    },
    form: [
      ['I', { br: 'mel', glk: 'mel+12', str: 'pad', gtr: 'arp', bass: 'b1' }, { fill: 'f2' }],
      ['A', { fl: 'mel', glk: 'mel+12', gtr: 'arp', acc: 'pah', bass: 'b1', dr: 'd1' }, { fill: 'f1' }],
      ['B', { acc: 'mel', fl: 'ctr', gtr: 'arp', str: 'pad', bass: 'b2', dr: 'd2' }, { fill: 'f1' }],
      ['A', { br: 'mel', fl: 'mel+12', acc: 'pah2', gtr: 'arp', str: 'pad', bass: 'b2', dr: 'd2' }],
      ['M', { pizz: 'pizz', mar: 'mar', box: 'box', vib: 'vib', syn: 'syn', acc: 'acc', pen: 'pen', br: 'br', gtr: 'arp', bass: 'b1', dr: 'd1' }, { v: .95, fill: 'f2' }],
      ['B', { br: 'mel', glk: 'mel', acc: 'pah', fl: 'ctr', gtr: 'arp', str: 'pad', bass: 'b3', dr: 'd3' }, { fill: 'f1' }],
      ['A', { br: 'mel', acc: 'mel@h', fl: 'mel+12', glk: 'mel+12', gtr: 'arp', str: 'pad', bass: 'b2', dr: 'd3' }, { fill: 'f1' }]
    ]
  }
};

/* ------------------------------------------------------------- 5. COMPILER */

var PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
var NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
var MODES = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10] };
var CHORDS = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], dim: [0, 3, 6]
};
var compiled = {}, bufs = {};

function pcOf(s) { return (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? 11 : 0)) % 12; }
function midi(s) { var m = /^([A-G][#b]?)(\d)$/.exec(s); if (!m) throw Error('note? ' + s); return pcOf(m[1]) + 12 * (+m[2] + 1); }
function nameOf(m) { return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
function above(pc, lo) { return lo + (((pc - lo) % 12) + 12) % 12; }

function chordOf(sym) {
  var m = /^([A-G][#b]?)(maj7|m7|m6|7sus4|sus4|dim|m|7|6)?(?:\/([A-G][#b]?))?$/.exec(sym);
  if (!m) throw Error('chord? ' + sym);
  var root = pcOf(m[1]), iv = CHORDS[m[2] || ''];
  return { sym: sym, root: root, iv: iv, bass: m[3] ? pcOf(m[3]) : root, pcs: iv.map(function (i) { return (root + i) % 12; }) };
}
// -> [{b: beat, d: beats, m: midi}]. A bar with the wrong number of steps is a typo, so it throws.
function readMelody(str, M, where) {
  var out = [], last = null;
  str.split('|').forEach(function (bar, bi) {
    var T = bar.trim().split(/\s+/);
    if (T.length === 1 && T[0] === '_') { last = null; return; }
    if (T.length !== M * 2) throw Error(where + ' bar ' + (bi + 1) + ': ' + T.length + ' steps');
    T.forEach(function (tok, i) {
      var b = bi * M + i / 2;
      if (tok === '-') { if (last) last.d += .5; return; }
      if (tok === '.') { last = null; return; }
      var p = tok.split('+');
      p.forEach(function (n, k) { last = { b: b + k * .5 / p.length, d: .5 / p.length, m: midi(n) }; out.push(last); });
    });
  });
  return out;
}
function compile(name) {
  if (compiled[name]) return compiled[name];
  var S = SONGS[name], M = S.meter || 4, spb = 60 / S.bpm, sw = S.swing || .5, ev = [], at = 0, loopAt = 0, keys = [], bars = [];
  var chans = Object.keys(S.inst), scale = MODES[S.mode || 'maj'].map(function (i) { return (i + pcOf(S.key)) % 12; });
  var sweep = function (b) {
    if (sw === .5) return b * spb;
    var i = Math.floor(b + 1e-6), p = b - i;
    return (i + (p < .5 ? p * 2 * sw : sw + (p - .5) * 2 * (1 - sw))) * spb;
  };
  var put = function (c, b, d, m, v, dr) {
    var t = sweep(b);
    ev.push({ t: t, d: sweep(b + d) - t, c: c, m: m, v: v, dr: dr, b: b });
  };
  S.form.forEach(function (f, fi) {
    var sec = S.sec[f[0]], play = f[1], o = f[2] || {}, tr = (S.tr || 0) + (o.tr || 0), V = o.v || 1;
    var prog = sec.ch.split('|').map(function (bar) { return bar.trim().split(/\s+/).map(chordOf); }), n = prog.length;
    var chordAt = function (b) {
      var bi = Math.floor(b / M + 1e-6), bar = prog[((bi % n) + n) % n], p = b - bi * M;
      return bar.length === 1 ? bar[0] : bar[p + 1e-6 < (M === 3 ? 2 : M / 2) ? 0 : 1];
    };
    if (fi === (S.loop || 0)) loopAt = at;
    keys.push({ t: sweep(at), pc: (pcOf(S.key) + tr + 24) % 12, minor: !!S.mode });
    prog.forEach(function (bar, i) { bars.push({ b: at + i * M, sec: f[0], ch: bar.map(function (c) { return c.sym; }).join(' '), tr: tr, pcs: bar.map(function (c) { return c.pcs; }) }); });

    Object.keys(play).forEach(function (cn) {
      var I = S.inst[cn], c = chans.indexOf(cn), spec = play[cn], opt = (I && I[5]) || {};
      if (!I) throw Error(name + ': instrument? ' + cn);
      if (I[0] === 'drums') {
        for (var bi = 0; bi < n; bi++) {
          var P = S.drums[o.fill && bi === n - 1 && cn === 'dr' ? o.fill : spec];
          if (!P) throw Error(name + ': drums? ' + spec);
          Object.keys(P).forEach(function (k) {
            if (!DRUMS[k]) throw Error(name + ': drum? ' + k);
            var L = P[k].split('|'), row = L[bi % L.length];
            if (row.length % M) throw Error(name + ' ' + spec + '.' + k + ' length ' + row.length);
            for (var i = 0; i < row.length; i++) {
              var x = 'oxX'.indexOf(row[i]);
              if (x >= 0) put(c, at + bi * M + i * M / row.length, .25, 0, [.42, .75, 1][x] * V, k);
            }
          });
        }
        return;
      }
      var q = /^([a-zA-Z0-9]+)(@[he])?([+-]\d+)?(@[he])?$/.exec(spec), key = q[1], mod = q[2] || q[4], up = +(q[3] || 0);
      if (sec[key]) {
        readMelody(sec[key], M, name + '.' + f[0] + '.' + key).forEach(function (e, i, all) {
          var m = e.m, b = e.b, v = (b % M === 0 ? 1 : b % 1 === 0 ? .92 : .84) * (/^(ctr|glk)$/.test(key) ? .55 : 1);
          if (mod === '@h') {   // a third or a sixth below, taken from the chord
            var hc = chordAt(b), pcs = hc.iv[3] === 11 ? hc.pcs.slice(1) : hc.pcs, d = 3;
            while (d < 10 && pcs.indexOf((m - d + 120) % 12) < 0) d++;
            m -= d; v *= .62;
          }
          if (mod === '@e') { b += M === 3 ? 1.5 : 2; v *= .5; if (b >= n * M || chordAt(b).pcs.indexOf((m + 120) % 12) < 0) return; }
          put(c, at + b, e.d, m + up + tr, v * V);
        });
        return;
      }
      var pat = S.pat[key];
      if (!pat) throw Error(name + ': pattern? ' + key + ' in ' + f[0]);
      var P = pat.split('|').map(function (b) { return b.trim().split(/\s+/); });
      for (var i = 0; i < n; i++) {
        var T = P[i % P.length], st = M / T.length;
        for (var j = 0; j < T.length; j++) {
          var tok = T[j], b = i * M + j * st, d = st, v = b % M === 0 ? .95 : b % 1 === 0 ? .86 : .78;
          if (tok === '-' || tok === '.') continue;
          v *= opt.pv || 1;
          for (var h = j + 1; h < T.length && T[h] === '-'; h++) d += st;
          if (opt.st) d *= opt.st;
          var ch = chordAt(b), lo = opt.lo || 55;
          if (opt.bass) {
            var root = above(tok === '1' ? ch.bass : ch.root, lo), m;
            if (tok === 'a') {      // the scale step just under (or over) the next root
              var nx = above(chordAt((i + 1) * M).bass, lo), s = 1;
              while (s < 4 && scale.indexOf((nx - s + 120) % 12) < 0) s++;
              m = nx - s;
            } else m = tok === 'l' ? root - 5 : root + { 1: 0, 3: ch.iv[1], 5: ch.iv[2], 6: ch.iv[3] || ch.iv[2], 7: ch.iv[3] || ch.iv[2], 8: 12 }[tok];
            put(c, at + b, d, m + up + tr, v * V);
          } else {
            var full = tok === 'c' || tok === 'C';
            // Four-note chords drop one: the fifth, or the root when the seventh would rub against it.
            var out = !full || ch.pcs.length < 4 ? -1 : ch.iv[3] === 11 ? 0 : 2;
            var vo = ch.pcs.filter(function (pc, k) { return k !== out; }).map(function (pc) { return above(pc, lo); }).sort(function (x, y) { return x - y; });
            if (full) vo.forEach(function (x, k) { put(c, at + b + k * .012, d, x + up + tr, v * V * (tok === 'C' ? 1 : .72)); });
            else { var k = +tok - 1; put(c, at + b, d, vo[k % vo.length] + 12 * Math.floor(k / vo.length) + up + tr, v * V); }
          }
        }
      }
    });
    at += n * M;
  });
  ev.sort(function (a, b) { return a.t - b.t; });
  var L = at * spb, lt = loopAt * spb, li = 0;
  while (li < ev.length && ev[li].t < lt - 1e-6) li++;
  return (compiled[name] = { name: name, ev: ev, len: L, loopT: lt, loopI: li, chans: chans, keys: keys, bars: bars, barSec: M * spb, meter: M, spb: spb, scale: scale });
}

/* --------------------------------------------------------------- 6. ENGINE */

function bufferFor(ctx, id, draw) {
  if (bufs[id]) return bufs[id];
  var data = draw(), b = ctx.createBuffer(1, data.length, SR);
  b.getChannelData(0).set(data);
  return (bufs[id] = b);
}
function rootOf(m) { return Math.round(m / 5) * 5; }
function struckBuffer(ctx, v, root) {
  return bufferFor(ctx, v + root, function () { var V = STRUCK[v]; return settle(V.make(hz(root), V.len), -14, .16); });
}
function drumBuffer(ctx, k) {
  return bufferFor(ctx, 'd:' + k, function () { var D = DRUMS[k], s = new Sketch(D.len, 11); D.make(s); return settle(s.b, D.db, .06); });
}
function effectBuffer(ctx, n, i) {
  return bufferFor(ctx, 'e:' + n + i, function () { var E = EFFECTS[n], s = new Sketch(E.len, 31 + i * 17); E.make(s, i); return settle(s.b, E.db, .08); });
}

// The mixing desk. The same one serves the speakers and the offline checks.
function Desk(ctx) {
  var G = this, g = function (v) { var n = ctx.createGain(); n.gain.value = v; return n; }, i;
  G.ctx = ctx; G.waves = {};
  G.master = g(1); G.music = g(1); G.fx = g(1.3); G.room = g(1);
  // Glue, then a soft ceiling that can never clip.
  var glue = ctx.createDynamicsCompressor(), out = g(.78), lid = ctx.createWaveShaper(), C = new Float32Array(2049);
  glue.threshold.value = -15; glue.knee.value = 12; glue.ratio.value = 4; glue.attack.value = .004; glue.release.value = .2;
  for (i = 0; i < 2049; i++) { var x = i / 1024 - 1, a = Math.abs(x); C[i] = a < .66 ? x : (x < 0 ? -1 : 1) * (.66 + .24 * Math.tanh((a - .66) / .24)); }
  lid.curve = C;
  G.music.connect(G.master); G.fx.connect(G.master);
  G.master.connect(glue); glue.connect(out); out.connect(lid); lid.connect(ctx.destination);
  // One small wooden room for everybody: noise that fades and darkens. Reverb in mono is
  // half the work; the right ear hears it 13 ms later, which is all the width a phone needs.
  var n = ctx.sampleRate * 1.2 | 0, imp = ctx.createBuffer(1, n, ctx.sampleRate), conv = ctx.createConvolver(), back = g(1.1);
  var d = imp.getChannelData(0), r = rng(90), lp = 0, pre = ctx.sampleRate * .012 | 0, late = ctx.createDelay(.1), two = ctx.createChannelMerger(2);
  for (i = pre; i < n; i++) { var t = (i - pre) / ctx.sampleRate; lp += (.5 * Math.exp(-t * 2.4) + .05) * ((r() * 2 - 1) - lp); d[i] = lp * Math.exp(-t * 4.8) * Math.min(1, (n - i) / (n * .15)); }
  G.room.channelCount = 1; G.room.channelCountMode = 'explicit'; late.delayTime.value = .013;
  conv.buffer = imp; G.room.connect(conv); conv.connect(back); back.connect(two, 0, 0); back.connect(late); late.connect(two, 0, 1); two.connect(G.master);
  // One shared vibrato, borrowed by every held note.
  G.lfo = ctx.createOscillator(); G.lfo.frequency.value = 5.2; G.lfo.start();
}
Desk.prototype.wave = function (v) {
  if (this.waves[v]) return this.waves[v];
  var h = HELD[v].h, re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1);
  h.forEach(function (a, i) { im[i + 1] = a; });
  return (this.waves[v] = this.ctx.createPeriodicWave(re, im));
};
function panner(ctx, p) {
  if (!p || !ctx.createStereoPanner) return null;
  var n = ctx.createStereoPanner(); n.pan.value = p; return n;
}

function playBuffer(ctx, dest, buf, t, rate, vel, dur, rel) {
  var s = ctx.createBufferSource(), g = ctx.createGain(), life = buf.duration / rate, end = t + life;
  s.buffer = buf; s.playbackRate.value = rate; g.gain.value = vel; s.start(t);
  if (dur && dur + rel < life) {
    g.gain.setValueAtTime(vel, t + dur); g.gain.setTargetAtTime(0, t + dur, rel / 3);
    end = t + dur + rel * 1.7; s.stop(end);
  }
  s.connect(g); g.connect(dest);
  s.onended = function () { try { g.disconnect(); } catch (e) {} };
  return { t: t, end: end, g: g, src: [s] };
}
function playHeld(G, dest, v, m, t, d, vel) {
  var ctx = G.ctx, V = HELD[v], g = ctx.createGain(), p = g.gain, len = Math.max(d, V.a + .02), end = t + len + V.r * 1.7, peak = vel * V.g, src = [], vg = null, into = g, f = null;
  g.connect(dest);
  p.value = 0; p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + V.a);
  p.setTargetAtTime(peak * V.sus, t + V.a, .14); p.setTargetAtTime(0, t + len, V.r / 3);
  if (V.lp) {
    f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = .5; f.connect(g); into = f;
    var h = hz(m); f.frequency.value = h * V.lp[0];
    f.frequency.setValueAtTime(h * V.lp[0], t); f.frequency.linearRampToValueAtTime(Math.min(9000, h * V.lp[1]), t + .05); f.frequency.setTargetAtTime(Math.min(7000, h * V.lp[1] * .62), t + .06, V.lp[2]);
  }
  if (V.vib && d > .32) {
    vg = ctx.createGain(); vg.gain.value = 0; vg.gain.setValueAtTime(0, t + .16); vg.gain.linearRampToValueAtTime(V.vib, t + .42); G.lfo.connect(vg);
  }
  V.det.forEach(function (c) {
    var o = ctx.createOscillator(); o.setPeriodicWave(G.wave(v)); o.frequency.value = hz(m); o.detune.value = c;
    if (V.scoop) { o.detune.setValueAtTime(c + V.scoop[0], t); o.detune.linearRampToValueAtTime(c, t + V.scoop[1]); }
    if (vg) vg.connect(o.detune);
    o.connect(into); o.start(t); o.stop(end); src.push(o);
  });
  src[0].onended = function () { try { g.disconnect(); if (vg) { G.lfo.disconnect(vg); vg.disconnect(); } } catch (e) {} };
  return { t: t, end: end, g: g, src: src, held: 1 };
}
function playNote(G, dest, v, m, t, d, vel) {
  if (HELD[v]) return playHeld(G, dest, v, m, t, d, vel);
  var r = rootOf(m), V = STRUCK[v];
  return playBuffer(G.ctx, dest, struckBuffer(G.ctx, v, r), t, Math.pow(2, (m - r) / 12), vel, Math.max(d, .09), V.rel);
}
function hush(v, now) {
  try {
    if (v.t > now) { v.g.gain.cancelScheduledValues(0); v.g.gain.value = 0; }
    v.src.forEach(function (s) { s.stop(Math.max(now, v.t) + .001); });
    if (v.t > now) v.g.disconnect();
  } catch (e) {}
}
function ramp(p, to, t, sec) {
  try { var v = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v, t); p.linearRampToValueAtTime(to, t + sec); } catch (e) { p.value = to; }
}

// One track being played: its instruments, its place in the score, its pause.
// solo: an instrument to hear alone, or true for a render without chance.
function Player(G, name, at, fade, solo) {
  var ctx = G.ctx, S = SONGS[name], P = this, C = P.C = compile(name);
  var g = function (v) { var n = ctx.createGain(); n.gain.value = v; return n; };
  P.G = G; P.S = S; P.name = name; P.t0 = at; P.i = 0; P.base = 0; P.live = []; P.held = null; P.random = !solo;
  P.dry = g(fade ? 0 : 1); P.wet = g(fade ? 0 : 1); P.level = g(S.gain || 1); P.dry.connect(P.level); P.level.connect(G.music); P.wet.connect(G.room);
  if (fade) [P.dry, P.wet].forEach(function (n) { n.gain.setValueAtTime(0, at); n.gain.linearRampToValueAtTime(1, at + fade); });
  var beat = 60 / S.bpm, dl = ctx.createDelay(2), fb = g(S.echo[1]), lp = ctx.createBiquadFilter(), es = g(1);
  dl.delayTime.value = S.echo[0] * beat; lp.type = 'lowpass'; lp.frequency.value = 2400;
  es.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(P.dry);
  P.nodes = [dl, fb, lp, es];
  P.ch = C.chans.map(function (cn) {
    var I = S.inst[cn], n = g(typeof solo === 'string' && solo !== cn ? 0 : I[1]), pan = panner(ctx, I[2]), out = n;
    if (pan) { n.connect(pan); out = pan; }
    out.connect(P.dry);
    if (I[3]) { var r = g(I[3] * (S.gain || 1)); out.connect(r); r.connect(P.wet); }
    if (I[4]) { var e = g(I[4]); out.connect(e); e.connect(es); }
    return { v: I[0], n: n };
  });
  // Instruments to draw soon, a few per tick, so starting a track never stutters.
  var seen = {};
  P.todo = [];
  C.ev.forEach(function (e) {
    var v = P.ch[e.c].v, r = e.dr ? e.dr : rootOf(e.m), id = v + r;
    if (seen[id] || HELD[v]) return;
    seen[id] = 1; P.todo.push(e.dr ? function () { drumBuffer(ctx, r); } : function () { struckBuffer(ctx, v, r); });
  });
}
Player.prototype = {
  pos: function (now) { return this.held !== null ? this.held : Math.max(this.floor || 0, now - this.t0); },
  play: function (e, t, d) {
    var c = this.ch[e.c], v = e.v * (this.random ? .93 + Math.random() * .12 : 1), n;
    if (e.dr) n = playBuffer(this.G.ctx, c.n, drumBuffer(this.G.ctx, e.dr), t, this.random && e.dr.indexOf('neon') ? .985 + Math.random() * .03 : 1, v);
    else n = playNote(this.G, c.n, c.v, e.m, t, d * .97, v);
    this.live.push(n);
  },
  // Hands the notes that start before `until` (context time) to the sound card.
  pump: function (now, until, silent) {
    if (this.held !== null) return;
    var C = this.C;
    for (;;) {
      if (this.i >= C.ev.length) {
        if (this.t0 + this.base + C.len > until) break;
        this.base += C.len - C.loopT; this.i = C.loopI;
      }
      var e = C.ev[this.i], t = this.t0 + this.base + e.t;
      if (t >= until) break;
      this.i++;
      if (silent || t < now - .03) continue;        // slept through it: let it go
      this.play(e, Math.max(t, now), e.d);
    }
    if (this.live.length > 40) this.live = this.live.filter(function (v) { return v.end > now; });
  },
  draw: function (ms) { var t = Date.now(); while (this.todo.length && Date.now() - t < ms) this.todo.shift()(); },
  pause: function (now) {
    if (this.held !== null) return;
    this.held = this.pos(now);
    ramp(this.dry.gain, 0, now, .12); ramp(this.wet.gain, 0, now, .12);
    this.live.forEach(function (v) { if (v.end > now) hush(v, v.t > now ? now : now + .14); });
    this.live = [];
  },
  resume: function (now) {
    if (this.held === null) return;
    var pos = this.held, C = this.C, loop = C.len - C.loopT, P = this;
    this.held = null; this.floor = pos; this.t0 = now + .04 - pos;
    this.base = pos < C.len ? 0 : Math.floor((pos - C.loopT) / loop) * loop;
    var p = pos - this.base;
    this.i = 0; while (this.i < C.ev.length && C.ev[this.i].t < p - 1e-4) this.i++;
    // Long notes that were sounding pick up where they were.
    C.ev.forEach(function (e) { if (!e.dr && e.t < p - 1e-4 && e.t + e.d > p + .2 && HELD[P.ch[e.c].v] && !A.muted) P.play(e, now + .04, e.t + e.d - p); });
    ramp(this.dry.gain, 1, now, .14); ramp(this.wet.gain, 1, now, .14);
  },
  stop: function (now, sec) {
    var P = this;
    if (P.held === null) { ramp(P.dry.gain, 0, now, sec); ramp(P.wet.gain, 0, now, sec); }
    P.live.forEach(function (v) { if (v.end > now) hush(v, v.t > now + sec ? now : now + sec + .02); });
    setTimeout(function () { try { P.level.disconnect(); P.wet.disconnect(); P.dry.disconnect(); P.nodes.concat(P.ch.map(function (c) { return c.n; })).forEach(function (n) { n.disconnect(); }); } catch (e) {} }, sec * 1000 + 300);
  }
};

/* What the game sees ------------------------------------------------------ */

var ctx = null, desk = null, player = null, want = null, timer = 0, playing = [], lastAt = {}, lastVar = {};
var stuck = { t: -1, at: 0 }, tick0 = { c: 0, p: 0 }, lastClock = -1, warm = [], AHEAD = .2, EVERY = 30;

function guard(f) { return function () { try { return f.apply(A, arguments); } catch (e) { if (A.trace) console.warn('audio', e); return null; } }; }
function wall() { return typeof performance !== 'undefined' ? performance.now() : Date.now(); }
function hidden() { return typeof document !== 'undefined' && document.hidden; }
function running() { return !!ctx && ctx.state === 'running'; }

function open() {
  if (ctx && ctx.state !== 'closed') return true;
  var K = window.AudioContext || window.webkitAudioContext;
  if (!K) return false;
  ctx = new K({ latencyHint: 'interactive' });
  desk = new Desk(ctx); desk.master.gain.value = A.muted ? 0 : 1;
  player = null; playing = [];
  ctx.onstatechange = guard(tick);
  if (!timer) timer = setInterval(guard(tick), EVERY);
  if (!warm.length) ['jump', 'land', 'drop', 'swing', 'splat', 'tap', 'stomp', 'say', 'hurt', 'bounce', 'foe', 'paint', 'page', 'swim', 'glide'].forEach(function (n) {
    if (n === 'drop') { [70, 75, 80, 85, 90, 95].forEach(function (r) { warm.push(function () { struckBuffer(ctx, 'drop', r); }); }); return; }
    for (var i = 0; i < (EFFECTS[n].v || 1); i++) (function (i) { warm.push(function () { effectBuffer(ctx, n, i); }); })(i);
  });
  return true;
}
function begin(fade) {
  if (!want || !SONGS[want]) return;
  player = new Player(desk, want, ctx.currentTime + (fade ? .1 : .06), fade ? .32 : 0);
  lastClock = -1;
}
function tick() {
  if (!ctx) return;
  if (ctx.state === 'closed') { ctx = null; player = null; return; }
  if (!running() || hidden()) { stuck.t = -1; return; }
  var now = ctx.currentTime;
  // iPhone: after a call the context may claim to run while its clock is frozen. The next tap rebuilds it.
  if (now !== stuck.t) { stuck.t = now; stuck.at = wall(); }
  if (want && !player) begin(0);
  if (player) { player.pump(now, now + AHEAD, A.muted); if (player.todo.length) { player.draw(4); return; } }
  if (warm.length) warm.shift()();
}
function wake() {
  if (hidden()) return;
  if (ctx && ctx.state === 'running' && stuck.t >= 0 && wall() - stuck.at > 1500 && ctx.currentTime === stuck.t) {
    try { ctx.onstatechange = null; ctx.close(); } catch (e) {}
    ctx = null; player = null;
  }
  if (!open() || ctx.state === 'running') return;
  var p = ctx.resume();
  if (p && p.then) p.then(guard(tick), function () {});
  // A silent click inside the gesture is what really opens the door on iOS.
  var s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
}

// How far to move a sound written in C so it belongs to the song that is playing.
function keyShift() {
  if (!player) return 0;
  var C = player.C, p = player.pos(ctx.currentTime), k = C.keys[0];
  if (p >= C.len) p = C.loopT + (p - C.loopT) % (C.len - C.loopT);
  C.keys.forEach(function (x) { if (x.t <= p + .01) k = x; });
  var pc = (k.pc + (k.minor ? (SONGS[player.name].mode === 'dor' ? 10 : 3) : 0)) % 12;
  return pc > 6 ? pc - 12 : pc;
}
function dip(level, sec) {
  var g = desk.music.gain, t = ctx.currentTime;
  ramp(g, level, t, .06); g.setValueAtTime(level, t + sec); g.linearRampToValueAtTime(1, t + sec + .5);
}
// Writes an effect onto a desk. Returns its voices.
function emit(D, name, n, shift, t, random) {
  var c = D.ctx, out = [], E = EFFECTS[name], J = JINGLES[name], r = function () { return random ? Math.random() * 2 - 1 : 0; };
  if (name === 'drop') {
    var i = Math.max(0, Math.floor(n || 0)) % LADDER.length, v = playNote(D, D.fx, 'drop', 72 + shift + LADDER[i], t, 1, .72);
    v.src[0].playbackRate.value *= 1 + r() * .004;
    return [v];
  }
  if (E) {
    var k = E.v || 1, pick = random ? Math.random() * k | 0 : 0;
    if (random && k > 1 && pick === lastVar[name]) pick = (pick + 1) % k;
    lastVar[name] = pick;
    var semis = (E.r || 0) * r() + (E.key ? shift : 0) + (n ? LADDER[Math.min(5, Math.floor(n))] : 0);
    var b = playBuffer(c, D.fx, effectBuffer(c, name, pick), t, Math.pow(2, semis / 12), random ? .92 + Math.random() * .1 : 1);
    if (E.rev) { var s = c.createGain(); s.gain.value = E.rev; b.g.connect(s); s.connect(D.room); }
    out.push(b);
  }
  if (J) {
    var t1 = t + (J.delay || 0);
    J.parts.forEach(function (p) {
      var T = p[2].split(' '), bus = c.createGain(), send = c.createGain(), end = t1 + T.length * J.step + 2.5;
      bus.gain.value = p[1]; send.gain.value = .3; bus.connect(D.fx); bus.connect(send); send.connect(D.room);
      for (var i = 0; i < T.length; i++) {
        if (T[i] === '-' || T[i] === '.') continue;
        var d = 1; while (T[i + d] === '-') d++;
        out.push(playNote(D, bus, p[0], midi(T[i]) + shift, t1 + i * J.step, d * J.step * .95, 1));
      }
      if (random) setTimeout(function () { try { bus.disconnect(); send.disconnect(); } catch (e) {} }, (end - t) * 1000);
    });
    Object.keys(J.drums || {}).forEach(function (k) {
      for (var i = 0; i < J.drums[k].length; i++) { var x = 'oxX'.indexOf(J.drums[k][i]); if (x >= 0) out.push(playBuffer(c, D.fx, drumBuffer(c, k), t1 + i * J.step, 1, [.35, .6, .85][x])); }
    });
  }
  return out;
}

var A = GAME.Audio = {
  tracks: Object.keys(SONGS),
  sounds: Object.keys(EFFECTS).concat(['drop', 'win']),
  muted: false,

  sfx: guard(function (name, o) {
    if (A.muted || !running() || hidden() || !(EFFECTS[name] || JINGLES[name] || name === 'drop')) return;
    var E = EFFECTS[name] || {}, now = ctx.currentTime, w = wall(), cap = E.cap || (name === 'drop' ? 4 : 1);
    if (w - (lastAt[name] || -1e9) < (E.gap || 28)) return;
    lastAt[name] = w;
    playing = playing.filter(function (p) { return p.end > now; });
    var same = playing.filter(function (p) { return p.name === name; });
    while (same.length >= cap) drop(same.shift());
    while (playing.length >= 10) drop(playing[0]);
    var v = emit(desk, name, o && o.n, name === 'drop' || E.key || JINGLES[name] ? keyShift() : 0, now + .002, true);
    playing.push({ name: name, v: v, end: v.reduce(function (m, x) { return Math.max(m, x.end); }, 0) });
    if (JINGLES[name] && JINGLES[name].dip) dip(JINGLES[name].dip[0], JINGLES[name].dip[1]);
    function drop(p) {
      p.v.forEach(function (x) { if (x.end > now) { if (x.t <= now) ramp(x.g.gain, 0, now, .02); hush(x, x.t > now ? now : now + .03); } });
      playing.splice(playing.indexOf(p), 1);
    }
  }),

  // Cross-fades to a track. The same name again does nothing (it only wakes it if it was ducked).
  music: guard(function (name) {
    name = name || null;
    if (name && !SONGS[name]) return;
    if (name === want) { if (player) A.duck(false); return; }
    want = name;
    if (!ctx) { if (typeof navigator !== 'undefined' && navigator.userActivation && navigator.userActivation.hasBeenActive) wake(); return; }
    var old = player; player = null;
    if (old) old.stop(ctx.currentTime, .4);
    if (running() && want) { begin(old ? 1 : 0); tick(); }
  }),

  // Pause menu: the music fades and waits; it returns on the very same beat.
  duck: guard(function (on) {
    if (!player || !ctx) return;
    if (on) player.pause(ctx.currentTime);
    else { player.resume(ctx.currentTime); tick(); }
  }),

  // Milliseconds of music heard so far. Smooth between audio blocks, never backwards.
  clock: guard(function () {
    if (!player || !running()) return null;
    if (player.held !== null) return player.held * 1000;
    var c = ctx.currentTime, p = wall();
    if (c !== tick0.c) tick0 = { c: c, p: p };
    var ms = player.pos(c + Math.min(.04, (p - tick0.p) / 1000)) * 1000;
    return (lastClock = Math.max(lastClock, ms));
  }),

  toggle: guard(function () {
    A.muted = !A.muted;
    try { localStorage.setItem('abuela-mute', A.muted ? '1' : '0'); } catch (e) {}
    if (ctx && desk) ramp(desk.master.gain, A.muted ? 0 : 1, ctx.currentTime, .08);
    if (!A.muted) { wake(); A.sfx('tap'); }
    return A.muted;
  }),

  unlock: guard(wake),

  /* Listening without ears: renders a track (or an effect) and measures it.
   *   GAME.Audio.debug('jardin').then(console.log)      whole track, one lap
   *   GAME.Audio.debug('jardin', 8, {solo: 'lead'})     eight bars, one instrument
   * In Node there is no renderer; it still returns the score and its checks. */
  debug: function (name, nbars, o) {
    o = o || {};
    var track = !!SONGS[name], C = track ? compile(name) : null, info = track ? study(C, nbars) : { name: name };
    var K = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!K || o.score) return Promise.resolve(info);
    var tail = 3, body = track ? info.seconds : 3.4, off = new K(2, Math.ceil((body + tail) * 44100), 44100), D = new Desk(off);
    if (track) {
      var P = new Player(D, name, 0, 0, o.solo || true), end = body - 1e-4;
      if (o.solo) info.solo = o.solo;
      // Second by second, like the real scheduler: the browser drags its feet with thousands of notes waiting.
      if (off.suspend) {
        P.pump(0, Math.min(end, 1.2));
        for (var k = 1; k < body; k++) (function (k) { off.suspend(k).then(function () { P.pump(k, Math.min(end, k + 1.2)); off.resume(); }); })(k);
      } else P.pump(0, end);
    }
    else emit(D, name, o.n || 0, o.shift || 0, 0, false);
    return off.startRendering().then(function (b) {
      var L = b.getChannelData(0), R = b.getChannelData(1), n = L.length, mono = new Float32Array(n), pk = 0, sum = 0, i, bodyN = Math.min(n, body * 44100 | 0);
      for (i = 0; i < n; i++) { mono[i] = (L[i] + R[i]) / 2; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); if (i < bodyN) sum += (L[i] * L[i] + R[i] * R[i]) / 2; }
      var dB = function (x) { return Math.round(200 * Math.log(Math.max(x, 1e-6)) / Math.LN10) / 10; };
      var W = weighted(mono, 44100), hop = 4410, env = [], gap = 0, worst = 0, ws = 0;
      for (i = 0; i + hop <= n; i += hop) { var s = 0; for (var j = 0; j < hop; j++) s += W[i + j] * W[i + j]; env.push(Math.sqrt(s / hop)); }
      for (i = 0; i < bodyN; i++) ws += W[i] * W[i];
      env.slice(0, body * 10 | 0).forEach(function (e) { gap = e < .0018 ? gap + .1 : 0; worst = Math.max(worst, gap); });
      info.peak = Math.round(pk * 1000) / 1000; info.rmsDb = dB(Math.sqrt(sum / bodyN)); info.phoneDb = dB(Math.sqrt(ws / bodyN));
      info.loudestDb = dB(Math.max.apply(null, env)); info.silence = Math.round(worst * 10) / 10; info.tailDb = dB(env[env.length - 1]);
      var live = env.length - 1; while (live > 0 && env[live] < .001) live--;
      info.lasts = (live + 1) / 10;
      if (o.raw) { info.samples = mono; info.env = env; }
      return info;
    });
  }
};

// Reads the score back: bars, keys, clashes, density.
function study(C, nbars) {
  var S = SONGS[C.name], n = Math.min(nbars || 1e9, C.bars.length), end = n * C.meter, sec = n * C.barSec, notes = 0, strange = [], clash = [], rows = [], busiest = {}, cur = [];
  var ok = C.scale.concat((S.extra || '').split(' ').filter(Boolean).map(pcOf));
  C.ev.forEach(function (e) {
    if (e.b >= end) return;
    notes++; busiest[e.t | 0] = (busiest[e.t | 0] || 0) + 1;
    if (e.dr) return;
    var bi = Math.floor(e.b / C.meter + 1e-6), bar = C.bars[bi], w = e.m - bar.tr, p = e.b - bi * C.meter, cn = C.chans[e.c];
    var pcs = bar.pcs[bar.pcs.length > 1 && p + 1e-6 >= (C.meter === 3 ? 2 : C.meter / 2) ? 1 : 0];
    if (ok.indexOf(((w % 12) + 12) % 12) < 0) strange.push((bi + 1) + ':' + cn + ':' + nameOf(w));
    // A held note a semitone over a chord note is the kind that hurts.
    if (e.d >= C.spb * .95) pcs.forEach(function (pc) { if (pcs.indexOf(((w % 12) + 12) % 12) < 0 && (((w - pc) % 12) + 12) % 12 === 1) clash.push((bi + 1) + ':' + cn + ':' + nameOf(w) + '/' + bar.ch); });
    (rows[bi] = rows[bi] || {})[cn] = (rows[bi][cn] || '') + nameOf(w) + ' ';
    cur = cur.filter(function (x) { return x.t + x.d > e.t + .12 && x.m !== e.m; });
    cur.forEach(function (x) { var d = Math.abs(x.m - e.m), both = Math.min(x.t + x.d, e.t + e.d) - e.t; if (d === 1 && both > C.spb * .9) clash.push((bi + 1) + ':' + C.chans[x.c] + ' ' + nameOf(x.m - bar.tr) + ' vs ' + cn + ' ' + nameOf(w)); });
    cur.push(e);
  });
  return {
    name: C.name, bars: n, seconds: Math.round(sec * 1000) / 1000, loop: C.len - C.loopT, loopFrom: C.loopT, notes: notes, perSecond: Math.round(notes / sec * 10) / 10,
    busiest: Math.max.apply(null, Object.keys(busiest).map(function (k) { return busiest[k]; })), outOfKey: strange, clashes: clash,
    score: C.bars.slice(0, n).map(function (b, i) { return (i + 1) + ' ' + b.sec + ' [' + b.ch + (b.tr ? ' ' + (b.tr > 0 ? '+' : '') + b.tr : '') + '] ' + Object.keys(rows[i] || {}).map(function (k) { return k + ': ' + rows[i][k].trim(); }).join(' | '); }).join('\n')
  };
}

A.lab = { SR: SR, SONGS: SONGS, weighted: weighted, hz: hz, EFFECTS: EFFECTS, DRUMS: DRUMS, STRUCK: STRUCK, HELD: HELD, Sketch: Sketch, settle: settle, compile: compile, loudest: loudest, player: function () { return player; }, ctx: function () { return ctx; } };

try { A.muted = localStorage.getItem('abuela-mute') === '1'; } catch (e) {}

// Left on for good: an iPhone can shut the sound off at any time (a call, Siri)
// and only a new touch may open it again. When all is well they do nothing.
if (typeof window.addEventListener === 'function') {
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (n) { window.addEventListener(n, guard(wake), { capture: true, passive: true }); });
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', guard(function () {
    if (!ctx || ctx.state === 'closed') return;
    if (document.hidden) { var p = ctx.suspend(); if (p && p.catch) p.catch(function () {}); }
    else { stuck.t = -1; wake(); }
  }));
}
})(window.GAME);

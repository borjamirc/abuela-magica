/* ---------------------------------------------------------------------------
 * GAME.UI -- the paper, ink and paint every menu is made of -- and the title.
 *
 * Nothing here is a plain rectangle: panels are torn paper, buttons are a
 * thick brush stroke with a lip you can press, and leaving a screen is one big
 * stroke across it. All of it is drawn once, pixel by pixel, into textures at
 * 1:1, so it sits on the same pixel grid as the sprites.
 *
 * Type is one family, Jersey, at the two sizes where its pixels land exactly
 * on ours: "Jersey 10" at 18.667px and "Jersey 15" at 27px (and doubles). Until it
 * loads, or if it never does, Press Start 2P stands in at 8 and 12px.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.UI = (() => {
  const U = {
    INK: 0x2a1f3d, PAPER: 0xf6ebcf, PAPER_HI: 0xfffaea, PAPER_MID: 0xecdcb6, PAPER_LO: 0xd6bd8b,
    LEAD: 0x5b5a70, GOLD: 0xffcb45, GO: 0x46b84a, RED: 0xe5484d,
    W: 640, H: 360,
  };

  // --- small maths -----------------------------------------------------------
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hash = (x, y = 0, s = 0) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const noise = (x, y = 0, s = 0) => {
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    return (hash(xi, yi, s) * (1 - a) + hash(xi + 1, yi, s) * a) * (1 - b) +
           (hash(xi, yi + 1, s) * (1 - a) + hash(xi + 1, yi + 1, s) * a) * b;
  };
  const mix = (a, b, t) => {
    const f = (sh) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t) << sh;
    return f(16) | f(8) | f(0);
  };
  const light = (c, t) => mix(c, 0xffffff, t);
  const dark = (c, t) => mix(c, 0x2a1240, t);
  const css = (c) => '#' + c.toString(16).padStart(6, '0');
  // Signed distance to a rounded box of size w x h (negative inside).
  const box = (x, y, w, h, r) => {
    const qx = Math.abs(x - w / 2) - w / 2 + r, qy = Math.abs(y - h / 2) - h / 2 + r;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  Object.assign(U, { clamp, hash, noise, mix, light, dark, css, box });

  U.sfx = (name, o) => { try { if (GAME.Audio && GAME.Audio.sfx) GAME.Audio.sfx(name, o || {}); } catch (e) { /* silent */ } };
  U.music = (name) => { try { if (GAME.Audio && GAME.Audio.music) GAME.Audio.music(name); } catch (e) { /* silent */ } };

  // --- drawing textures ------------------------------------------------------
  /** Draw a texture once: paint(put) with put(x, y, rgb, alpha = 255). */
  U.pixels = (scene, key, w, h, paint) => {
    if (scene.textures.exists(key)) return key;
    const tex = scene.textures.createCanvas(key, w, h), ctx = tex.getContext();
    const im = ctx.createImageData(w, h), d = im.data;
    paint((x, y, c, a = 255) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return;
      const i = (y * w + x) * 4;
      d[i] = c >> 16 & 255; d[i + 1] = c >> 8 & 255; d[i + 2] = c & 255; d[i + 3] = a;
    });
    ctx.putImageData(im, 0, 0);
    tex.refresh();
    return key;
  };

  const M = 8;                       // room around a shape for its outline and shadow
  const origins = {};
  /** An inked shape with an uneven edge, an optional lip (the thickness of a
   *  button) and a soft shadow. fill(x, y, d) gives the colour inside. */
  U.shape = (scene, key, w, h, o) => {
    const lip = o.lip || 0, W = w + 2 * M, H = h + 2 * M + lip;
    origins[key] = [(M + w / 2) / W, (M + h / 2) / H];
    const wob = o.wob === undefined ? 1.3 : o.wob, seed = o.seed || 1, line = o.line === undefined ? 2 : o.line;
    const sdf = o.sdf || ((x, y) => box(x, y, w, h, o.r === undefined ? 8 : o.r));
    const D = (x, y) => {
      const d = sdf(x + 0.5, y + 0.5);                 // the wobble only matters near the edge
      return d < -9 || d > 12 || !wob ? d : d + (noise(x / 9 + 50, y / 9 + 50, seed) - 0.5) * 2 * wob;
    };
    return U.pixels(scene, key, W, H, (put) => {
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const px = x - M, py = y - M, d = D(px, py);
          if (d < 0) { put(x, y, o.fill(px, py, d)); continue; }
          let e = d;
          if (lip) {
            for (let k = 1; k <= lip; k++) e = Math.min(e, D(px, py - k));
            if (e < 0) { put(x, y, o.lipColor); continue; }
          }
          if (e < line) { put(x, y, o.ink === undefined ? U.INK : o.ink); continue; }
          if (o.shadow !== 0 && D(px - 1, py - lip - (o.shadow || 4)) < line) put(x, y, 0x1a0e24, 82);
        }
      }
    });
  };
  /** An image of a shape, placed by the middle of its body. */
  U.put = (scene, x, y, key) => {
    const o = origins[key] || [0.5, 0.5];
    return scene.add.image(Math.round(x), Math.round(y), key).setOrigin(o[0], o[1]).setScrollFactor(0);
  };

  U.paperAt = (x, y, seed = 1) => {
    const n = noise(x / 24, y / 19, seed);
    const g = hash(x, y, seed);
    if (g < 0.010) return U.PAPER_LO;
    if (g > 0.985) return U.PAPER_HI;
    return n > 0.66 ? 0xfaf1da : n < 0.3 ? 0xf1e3c3 : U.PAPER;
  };
  const paperFill = (w, h, seed, tone) => (x, y, d) => {
    const c = d > -2 ? (y > h - 4 || x > w - 4 ? U.PAPER_LO : y < 4 || x < 4 ? U.PAPER_HI : U.PAPER_MID) : U.paperAt(x, y, seed);
    return tone === undefined ? c : mix(c, tone, 0.18);
  };
  const paintFill = (color, h, seed) => (x, y, d) => {
    if (d > -5 && d <= -2.5 && y < h * 0.45 && hash(x >> 1, y, seed) > 0.12) return light(color, 0.5);
    const s = noise(x / 26, y * 0.8, seed);           // bristle marks, along the stroke
    return s > 0.7 ? light(color, 0.16) : s < 0.27 ? dark(color, 0.1) : color;
  };
  U.woodAt = (x, y, seed = 3, base = 0x7a4a30) => {
    const grain = noise(x / 46, y / 2.2, seed) * 0.7 + noise(x / 11, y / 1.4, seed + 7) * 0.3;
    return grain > 0.64 ? light(base, 0.1) : grain < 0.34 ? dark(base, 0.2) : base;
  };
  const woodFill = (h, seed) => (x, y, d) => (d > -2 ? (y < h / 2 ? 0xa56a44 : 0x5a3222) : U.woodAt(x, y, seed));

  /** A sheet of paper (or a plank), placed by its centre. */
  U.panel = (scene, x, y, w, h, o = {}) => {
    const kind = o.kind || 'paper', seed = o.seed || 1;
    const key = ['ui', kind, w, h, seed, o.r === undefined ? '' : o.r, o.tone || ''].join('-');
    U.shape(scene, key, w, h, {
      r: o.r === undefined ? 5 : o.r, seed, wob: kind === 'wood' ? 0.8 : 1.5, shadow: o.shadow,
      fill: kind === 'wood' ? woodFill(h, seed) : paperFill(w, h, seed, o.tone),
    });
    return U.put(scene, x, y, key).setDepth(o.depth || 0);
  };

  /** One broad stroke of paint, to write a name on. */
  U.stroke = (scene, x, y, w, h, color) => {
    const key = ['ui-stroke', w, h, color].join('-');
    U.shape(scene, key, w, h, { r: 9, wob: 0, line: 0, shadow: 3, fill: paintFill(color, h, w),
      sdf: (a, b) => { const q = 16 * noise(b / 3, 1, 3) + 9 * hash(b, 1, 4) - 6, t = b > h / 2 ? h - b : b; return Math.max(q - a, a - w + 16 * noise(b / 3, 2, 3) + 9 * hash(b, 2, 4) - 6, 2.6 * noise(a / 20, b > h / 2 ? 5 : 9, 6) - t); } });
    return U.put(scene, x, y, key);
  };

  // --- type --------------------------------------------------------------------
  const FACES = { 18: ['Jersey 10', 8, 18.667], 27: ['Jersey 15', 12, 27], 36: ['Jersey 10', 16, 37.333], 54: ['Jersey 15', 24, 54] };
  let jersey = false;
  U.hasFont = () => jersey;
  U.texts = new Set();               // every text on screen, to redraw when the font arrives
  const face = (size) => {
    const f = FACES[size] || FACES[18];
    return jersey ? { fontFamily: '"' + f[0] + '", "Press Start 2P", monospace', fontSize: f[2] + 'px' }
      : { fontFamily: GAME.FONT || '"Press Start 2P", monospace', fontSize: f[1] + 'px' };
  };
  // Letters start on whole pixels, wherever the line is centred...
  const snap = (ctx) => {
    if (ctx.uiSnapped) return;
    ctx.uiSnapped = true;
    for (const f of ['fillText', 'strokeText']) ctx[f] = function (str, x, y) { CanvasRenderingContext2D.prototype[f].call(this, str, Math.round(x), Math.round(y)); };
  };
  // ...and canvas text has soft edges, but ours must be all pixel or nothing.
  // (Browsers thicken light text: 183 splits edge from letter for black and white alike.)
  const harden = (t) => {
    const c = t.canvas, w = c.width, h = c.height;
    if (!w || !h) return;
    const im = t.context.getImageData(0, 0, w, h), d = im.data;
    for (let i = 3; i < d.length; i += 4) d[i] = d[i] > 183 ? 255 : 0;
    t.context.putImageData(im, 0, 0);
    if (t.renderer && t.renderer.gl) t.frame.source.glTexture = t.renderer.canvasToTexture(c, t.frame.source.glTexture, true);
  };
  U.text = (scene, x, y, str, o = {}) => {
    const size = o.size || 18;
    const t = scene.add.text(Math.round(x), Math.round(y), str, Object.assign(face(size), {
      color: css(o.color === undefined ? U.INK : o.color), align: o.align || 'center',
    }));
    if (o.wrap) t.setWordWrapWidth(o.wrap, false);
    if (o.stroke !== undefined) t.setStroke(css(o.stroke), o.strokeW || 4);
    t.uiGap = o.gap || 0;
    t.setLineSpacing(t.uiGap + (jersey ? 0 : 6));           // the stand-in font has no air of its own
    snap(t.context);
    const draw = t.updateText;
    t.updateText = function () { draw.call(this); harden(this); return this; };
    t.updateText();
    t.uiSize = size;
    t.setOrigin(o.ox === undefined ? 0.5 : o.ox, o.oy === undefined ? 0.5 : o.oy).setScrollFactor(0).setDepth(o.depth || 0);
    U.texts.add(t);
    t.once('destroy', () => U.texts.delete(t));
    return t;
  };
  /** Write a sentence letter by letter with a murmur. Lines are broken first,
   *  so no word jumps down half written. Returns { finish(), done }. */
  U.say = (scene, t, str, o = {}) => {
    t.setWordWrapWidth(o.wrap || 560, false);
    const all = t.getWrappedText(str).map((l) => l.trim()).join('\n');
    t.setWordWrapWidth(null).setText(all);
    if (o.midY !== undefined) t.y = Math.round(o.midY - t.height / 2);
    t.setText('');
    let n = 0;
    const job = { done: false, finish: () => {
      if (job.done) return;
      job.done = true;
      timer.remove();
      if (t.scene) t.setText(all);
      if (o.then) o.then();
    } };
    const timer = scene.time.addEvent({ delay: 32, startAt: -(o.wait || 0), loop: true, callback: () => {
      if (!t.scene) { timer.remove(); return; }
      n++;
      t.setText(all.slice(0, n));
      if (n % 3 === 1 && /\S/.test(all[n - 1] || ' ')) U.sfx('say', { n: n % 5 });
      if (n >= all.length) job.finish();
    } });
    return job;
  };
  /** Ask for the font without depending on index.html having asked first. */
  U.fonts = () => {
    if (U.fontsAsked || !document.fonts || !document.fonts.load) return;
    U.fontsAsked = true;
    const ask = () => Promise.all([document.fonts.load('18px "Jersey 10"', 'aáñ¡'), document.fonts.load('27px "Jersey 15"', 'aáñ¡')])
      .then((got) => {
        if (jersey || !got[0].length || !got[1].length) return;
        jersey = true;
        U.texts.forEach((t) => { const f = face(t.uiSize); if (t.scene) t.setFontFamily(f.fontFamily).setFontSize(f.fontSize).setLineSpacing(t.uiGap); });
      }).catch(() => {});
    if (!document.querySelector('link[href*="Jersey+15"]')) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=Jersey+10&family=Jersey+15&display=swap';
      l.onload = ask;
      document.head.appendChild(l);
    }
    ask();
  };
  U.fonts();

  // --- icons ---------------------------------------------------------------------
  const poly = (c, col, pts) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill(); };
  const disc = (c, col, x, y, r) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
  const arc = (c, col, x, y, r, a, b, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); };
  const line = (c, col, w, pts) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.stroke(); };
  const five = (x, y, R, r) => [...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; return [x + q * Math.cos(a), y + q * Math.sin(a)]; });
  const WHITE = '#ffffff', ink = '#2a1f3d';
  const ICONS = {
    play: (c) => poly(c, WHITE, [[7, 3], [21, 12], [7, 21]]),
    pause: (c) => { c.fillStyle = '#e5484d'; c.fillRect(5, 4, 5, 16); c.fillStyle = '#2f8dff'; c.fillRect(14, 4, 5, 16); },
    next: (c) => poly(c, WHITE, [[3, 9], [12, 9], [12, 3], [22, 12], [12, 21], [12, 15], [3, 15]]),
    prev: (c) => poly(c, WHITE, [[21, 9], [12, 9], [12, 3], [2, 12], [12, 21], [12, 15], [21, 15]]),
    skip: (c) => { poly(c, WHITE, [[2, 4], [11, 12], [2, 20]]); poly(c, WHITE, [[10, 4], [19, 12], [10, 20]]); poly(c, WHITE, [[19, 4], [22, 4], [22, 20], [19, 20]]); },
    retry: (c) => { arc(c, WHITE, 12, 13, 7, -0.4, 4.3, 4); poly(c, WHITE, [[9, 1], [18, 5.5], [10, 11]]); },
    map: (c) => {
      poly(c, '#e8d4a4', [[2, 6], [12, 8], [12, 21], [2, 19]]); poly(c, '#fffaea', [[22, 6], [12, 8], [12, 21], [22, 19]]);
      c.fillStyle = ink; c.fillRect(11, 8, 1, 13);
      [[4, 14], [6, 12], [9, 13], [14, 12], [17, 14]].forEach((p) => { c.fillStyle = '#e5484d'; c.fillRect(p[0], p[1], 2, 2); });
      c.fillStyle = '#46b84a'; c.fillRect(18, 9, 3, 3);
    },
    album: (c) => { poly(c, '#b03a4a', [[4, 2], [20, 2], [20, 22], [4, 22]]); poly(c, '#7b2534', [[4, 2], [7, 2], [7, 22], [4, 22]]); poly(c, '#ffcb45', five(13.5, 12, 6, 2.6)); },
    page: (c) => { poly(c, '#fffaea', [[4, 2], [15, 2], [20, 7], [20, 22], [4, 22]]); poly(c, '#d6bd8b', [[15, 2], [15, 7], [20, 7]]); [['#e5484d', 10], ['#2f8dff', 14], ['#46b84a', 18]].forEach(([k, y]) => { c.fillStyle = k; c.fillRect(7, y, 10, 2); }); },
    nopage: (c) => { poly(c, '#cbbd9d', [[4, 2], [15, 2], [20, 7], [20, 22], [4, 22]]); poly(c, '#b3a482', [[15, 2], [15, 7], [20, 7]]); },
    star: (c) => { poly(c, '#ffcb45', five(12, 12.5, 11, 5)); poly(c, '#fff0a8', [[12, 3], [13.5, 9], [8, 11], [4.5, 9.5], [9.5, 8.5]]); },
    nostar: (c) => { poly(c, '#cbbd9d', five(12, 12.5, 11, 5)); },
    drop: (c) => { disc(c, WHITE, 12, 15, 7); poly(c, WHITE, [[12, 1], [18, 12], [6, 12]]); },
    kids: (c) => { disc(c, '#ffcf9c', 12, 13, 8); poly(c, '#8d5524', [[3, 12], [5, 5], [12, 2], [19, 5], [21, 12], [17, 9], [12, 8], [7, 10]]); c.fillStyle = ink; c.fillRect(8, 12, 2, 3); c.fillRect(14, 12, 2, 3); c.fillRect(10, 18, 4, 1); },
    sound: (c) => { poly(c, WHITE, [[2, 9], [6, 9], [12, 3], [12, 21], [6, 15], [2, 15]]); arc(c, WHITE, 12, 12, 5, -0.9, 0.9, 2.2); arc(c, WHITE, 12, 12, 9.5, -0.9, 0.9, 2.2); },
    mute: (c) => { poly(c, WHITE, [[2, 9], [6, 9], [12, 3], [12, 21], [6, 15], [2, 15]]); line(c, '#ff8a7a', 3, [[15, 9], [21, 15]]); line(c, '#ff8a7a', 3, [[21, 9], [15, 15]]); },
    screen: (c) => { for (const [x, y, a, b] of [[3, 4, 1, 1], [21, 4, -1, 1], [3, 20, 1, -1], [21, 20, -1, -1]]) line(c, WHITE, 3, [[x + 5 * a, y], [x, y], [x, y + 4 * b]]); },
    trash: (c) => { poly(c, WHITE, [[5, 7], [19, 7], [17, 22], [7, 22]]); c.fillStyle = WHITE; c.fillRect(3, 4, 18, 2); c.fillRect(9, 2, 6, 2); c.fillStyle = '#8d8aa0'; [9, 12, 15].forEach((x) => c.fillRect(x - 1, 10, 1, 9)); },
    check: (c) => line(c, WHITE, 4, [[4, 13], [10, 19], [20, 5]]),
    close: (c) => { line(c, WHITE, 4, [[5, 5], [19, 19]]); line(c, WHITE, 4, [[19, 5], [5, 19]]); },
    home: (c) => { poly(c, WHITE, [[12, 2], [23, 12], [19, 12], [19, 21], [5, 21], [5, 12], [1, 12]]); c.fillStyle = ink; c.fillRect(10, 14, 4, 7); },
    lock: (c) => { arc(c, '#d9d4e4', 12, 9, 5, Math.PI, 0, 3); c.fillStyle = '#ffcb45'; c.fillRect(5, 10, 14, 11); c.fillStyle = ink; c.fillRect(11, 13, 2, 5); },
    crown: (c) => poly(c, '#ffcb45', [[2, 19], [2, 6], [7, 11], [12, 3], [17, 11], [22, 6], [22, 19]]),
    clock: (c) => { disc(c, '#8d8aa0', 12, 12, 10); disc(c, '#fffaea', 12, 12, 7.5); c.fillStyle = ink; c.fillRect(11, 6, 2, 7); c.fillRect(11, 11, 6, 2); },
    jump: (c) => { poly(c, WHITE, [[12, 2], [21, 12], [15, 12], [15, 21], [9, 21], [9, 12], [3, 12]]); },
    brush: (c) => { line(c, '#c98a4a', 4, [[20, 3], [11, 13]]); poly(c, '#d9d4e4', [[8, 11], [13, 16], [10, 18], [6, 14]]); poly(c, WHITE, [[6, 13], [11, 18], [7, 22], [2, 22], [3, 18]]); },
  };
  /** Draw on a canvas S wide, keep only whole pixels and ink around them. */
  U.inked = (scene, key, S, draw) => {
    if (scene.textures.exists(key)) return key;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.translate(1, 1);
    draw(c);
    const d = c.getImageData(0, 0, S, S).data, on = (x, y) => x >= 0 && y >= 0 && x < S && y < S && d[(y * S + x) * 4 + 3] > 120;
    return U.pixels(scene, key, S, S, (put) => {
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        if (on(x, y)) put(x, y, d[i] << 16 | d[i + 1] << 8 | d[i + 2]);
        else if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1)) put(x, y, U.INK);
      }
    });
  };
  /** A 26px inked icon; returns its texture key. */
  U.icon = (scene, name) => U.inked(scene, 'ui-i-' + name, 26, ICONS[name]);
  /** Tiny counters for the map: 'page', 'star' or 'boss', found or not. */
  U.mini = (scene, x, y, kind, on) => {
    const key = U.inked(scene, 'ui-m-' + kind + (on ? 1 : 0), 17, (c) => {
      const box2 = (col, a, b, e, f) => { c.fillStyle = col; c.fillRect(a, b, e, f); };
      if (kind === 'page') {
        box2(on ? '#fffaea' : '#c9b991', 2, 1, 10, 12);
        if (on) { box2('#e5484d', 4, 3, 6, 2); box2('#2f8dff', 4, 6, 6, 2); box2('#46b84a', 4, 9, 4, 2); }
      } else if (kind === 'star') {
        poly(c, on ? '#ffcb45' : '#c9b991', five(7.5, 7.8, 7.6, 3.5));
        if (on) box2('#fff0a8', 6, 4, 2, 4);
      } else poly(c, on ? '#ffcb45' : '#c9b991', [[1, 13], [1, 3], [4.5, 7], [7.5, 1], [10.5, 7], [14, 3], [14, 13]]);
    });
    return scene.add.image(Math.round(x), Math.round(y), key).setScrollFactor(0);
  };
  U.addIcon = (scene, x, y, name) => scene.add.image(Math.round(x), Math.round(y), U.icon(scene, name)).setScrollFactor(0);

  // --- a scene's life ----------------------------------------------------------
  /** First line of every create(): fresh state, deaf for a moment so the tap
   *  that opened this screen can't also press something on it, and the paint
   *  stroke that covered the last screen carries on across. */
  U.begin = (scene) => {
    const st = scene.uiState = { open: false, leaving: false, modal: null };
    U.fonts();
    scene.time.delayedCall(250, () => { st.open = true; });
    if (!U.wipe) return;
    const img = stroke(scene, U.wipe.color).setX(-90);
    U.wipe = null;
    scene.tweens.add({ targets: img, x: U.W + 10, duration: 420, delay: 60, ease: 'Cubic.easeOut', onComplete: () => img.destroy() });
  };
  U.open = (scene) => !!(scene.uiState && scene.uiState.open && !scene.uiState.leaving);
  /** Paint over this screen and start another. Only the first call counts. */
  U.go = (scene, key, data, color) => {
    if (!U.open(scene)) return false;
    scene.uiState.leaving = true;
    U.wipe = { color: color || U.GOLD };
    const img = stroke(scene, U.wipe.color).setX(-840);
    scene.tweens.add({ targets: img, x: -90, duration: 300, ease: 'Cubic.easeIn', onComplete: () => scene.scene.start(key, data) });
    return true;
  };
  const stroke = (scene, color) => {
    const W = 840, H = 360;
    U.pixels(scene, 'ui-wipe', W, H, (put) => {
      for (let y = 0; y < H; y++) {
        const row = y >> 1;
        const a = 8 + 60 * noise(row / 7, 1, 5) + 18 * hash(row, 2, 5), b = W - 8 - 60 * noise(row / 6, 3, 5) - 18 * hash(row, 4, 5);
        for (let x = Math.floor(a); x < b; x++) {
          const s = noise(x / 90, y / 2.4, 8);
          put(x, y, s > 0.68 ? 0xffffff : s < 0.3 ? 0xd6d0dc : 0xeeeaf2);
        }
      }
    });
    return scene.add.image(0, 0, 'ui-wipe').setOrigin(0).setTint(color).setScrollFactor(0).setDepth(99999);
  };

  // Phones only allow sound from inside a real touch: any first tap will do.
  U.unlock = () => { try { if (GAME.Audio && GAME.Audio.unlock) GAME.Audio.unlock(); } catch (e) { /* silent */ } };
  /** A tap: down and up on the same thing, without dragging away. */
  U.tap = (scene, obj, fn, o = {}) => {
    let id = null;
    const up = () => { id = null; if (o.up) o.up(); };
    obj.on('pointerdown', (p) => { if (!U.open(scene)) return; id = p.id; if (o.down) o.down(p); });
    obj.on('pointerout', () => { if (id !== null) up(); });
    obj.on('pointerup', (p) => {
      if (!U.unlocked) { U.unlocked = true; U.unlock(); }
      if (id !== p.id) return;
      up();
      if (U.open(scene) && p.getDistance() < (o.slop || 30)) fn(p);
    });
    return obj;
  };
  U.zone = (scene, x, y, w, h, fn, o) =>
    U.tap(scene, scene.add.zone(x, y, w, h).setScrollFactor(0).setInteractive({ useHandCursor: true }), fn, o);

  /** A brush stroke you can press. o: { label, icon, color, size, depth, sfx,
   *  hold: ms to keep pressing before it counts }. Returns its container. */
  U.button = (scene, x, y, w, h, o, fn) => {
    const paper = o.color === undefined, color = paper ? U.PAPER : o.color, lip = 4, bh = h - lip;
    const key = ['ui-b', w, h, color].join('-');
    U.shape(scene, key, w, bh, {
      r: Math.min(11, bh / 2 - 2), wob: 1.5, seed: w + h, lip, lipColor: paper ? 0xc3a56f : dark(color, 0.42), shadow: 3,
      fill: paper ? paperFill(w, bh, w, undefined) : paintFill(color, bh, w + h),
    });
    const c = scene.add.container(Math.round(x), Math.round(y - lip / 2)).setDepth(o.depth || 10);
    const body = U.put(scene, 0, 0, key);
    c.add(body);
    c.face = scene.add.container(0, 0);
    let label = null, icon = null;
    if (o.label) {
      label = U.text(scene, 0, -1, o.label, { size: o.size || 18, color: paper ? U.INK : 0xffffff, stroke: paper ? undefined : dark(color, 0.62), strokeW: 4 });
      if (o.size === 36) label.setLetterSpacing(2);
      c.face.add(label);
    }
    if (o.icon) { icon = U.addIcon(scene, 0, 0, o.icon); c.face.add(icon); }
    if (o.pic) { icon = o.pic; c.face.add(icon); }
    c.lay = () => {
      if (!label || !icon) return;
      const iw = o.picW || 26, total = iw + 6 + label.width;
      const right = o.iconRight;
      icon.x = Math.round(right ? total / 2 - iw / 2 : -total / 2 + iw / 2);
      label.x = Math.round(right ? -total / 2 + label.width / 2 : total / 2 - label.width / 2);
    };
    c.lay();
    if (label) { const u = label.updateText; label.updateText = function () { u.call(this); c.lay(); return this; }; }
    c.add(c.face);
    c.label = label; c.icon = icon;
    c.w = w; c.h = h;
    let bar = null, timer = null;
    const drop = (on) => {
      scene.tweens.killTweensOf(c);
      body.y = c.face.y = on ? 2 : 0;
      c.setScale(1);
      if (!on) scene.tweens.add({ targets: c, scaleX: { from: 1.06, to: 1 }, scaleY: { from: 0.92, to: 1 }, duration: 220, ease: 'Back.easeOut' });
    };
    const fire = () => { U.sfx(o.sfx || 'tap'); fn(); };
    const stopHold = () => { if (timer) timer.remove(); timer = null; if (bar) bar.destroy(); bar = null; };
    const z = scene.add.zone(0, 0, Math.max(w + 6, 48), Math.max(h + 6, 44)).setInteractive({ useHandCursor: true });
    const push = {
      down: () => {
        stopHold();
        drop(true);
        if (!o.hold) return;
        bar = scene.add.rectangle(-w / 2 + 8, bh / 2 - 6, 1, 5, U.INK).setOrigin(0, 0.5).setScrollFactor(0);
        c.add(bar);
        scene.tweens.add({ targets: bar, width: w - 16, duration: o.hold });
        timer = scene.time.delayedCall(o.hold, () => { stopHold(); drop(false); fire(); });
      },
      up: () => { drop(false); stopHold(); },
    };
    U.tap(scene, z, () => { if (!o.hold) fire(); }, push);
    c.add(z);
    c.zone = z;
    U.pin(c);
    c.press = fire;
    /** Enter, down or up on it. */
    c.key = (on) => { if (!o.hold) { if (on) fire(); } else if (on) push.down(); else if (timer) push.up(); };
    return c;
  };

  // --- keys ----------------------------------------------------------------
  /** Arrows walk a ring around `items` (buttons, or anything with x, y, w, h
   *  and press()), Enter or space presses the one inside. The ring only shows
   *  when nobody is playing by touch.
   *  o: { at: first item, when(): is it listening?, quiet: no ring until an arrow is used } */
  U.focus = (scene, items, o = {}) => {
    const kb = scene.input.keyboard, ring = scene.add.graphics().setScrollFactor(0);
    let at = o.at || 0, seen = !o.quiet, dead = false, held = null;
    const listening = () => !dead && U.open(scene) && (!o.when || o.when());
    const show = () => {
      const it = items[at];
      it.add(ring);
      if (o.top) it.parentContainer.bringToTop(it);      // where buttons nearly touch
      ring.clear().setVisible(seen && !GAME.Device.touch);
      ring.lineStyle(5, U.INK).strokeRoundedRect(-it.w / 2 - 5, -it.h / 2 - 3, it.w + 10, it.h + 10, 11)
        .lineStyle(3, 0xffffff).strokeRoundedRect(-it.w / 2 - 5, -it.h / 2 - 3, it.w + 10, it.h + 10, 11);
    };
    const go = (dx, dy) => () => {
      if (!listening()) return;
      const from = items[at];
      let best = -1, least = Infinity;
      items.forEach((it, i) => {
        // The next row first; then whatever lies straight ahead, however wide it is.
        const x = it.x - from.x, y = it.y - from.y, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx);
        const gap = Math.max(0, off - (dy ? it.w + from.w : it.h + from.h) / 2), cost = along + 3 * gap + 0.1 * off;
        if (along > 6 && cost < least) { least = cost; best = i; }
      });
      if (seen && best < 0) return;
      seen = true;
      if (best >= 0) { let_go(); at = best; U.sfx('tap'); }
      show();
    };
    const let_go = () => { if (held && held.scene) held.key(false); held = null; };
    const press = () => {
      if (!listening()) return;
      const it = items[at];
      if (!it.key) { it.press(); return; }
      held = it;
      it.key(true);
    };
    const ears = [];
    const on = (names, fn) => names.split(' ').forEach((n) => { kb.on(n, fn); ears.push([n, fn]); });
    on('keydown-LEFT keydown-A', go(-1, 0)); on('keydown-RIGHT keydown-D', go(1, 0));
    on('keydown-UP keydown-W', go(0, -1)); on('keydown-DOWN keydown-S', go(0, 1));
    on('keydown-ENTER keydown-SPACE', press); on('keyup-ENTER keyup-SPACE', let_go);
    scene.game.events.on('blur', let_go);
    const off = GAME.Device.on(scene, () => { if (!dead) show(); });
    const f = { destroy: () => {
      if (dead) return;
      dead = true; held = null;
      ears.forEach(([n, fn]) => kb.off(n, fn));
      scene.game.events.off('blur', let_go);
      off();
      ring.destroy();
    } };
    scene.events.once('shutdown', f.destroy);
    show();
    return f;
  };

  /** A picture of the key that does `name`: 'left',
   *  'right', 'jump' or 'brush'. No words: many players can't read yet. */
  U.key = (scene, x, y, name) => {
    const c = scene.add.container(x, y), g = scene.add.graphics();
    c.w = name === 'jump' ? 52 : 24;
    const key = 'ui-key-' + c.w;
    U.shape(scene, key, c.w - 4, 18, { r: 4, wob: 0, lip: 3, lipColor: 0xc3a56f, shadow: 0, fill: paperFill(c.w - 4, 18, 3, undefined) });
    c.add([U.put(scene, 0, 0, key), g]);
    g.fillStyle(U.INK);
    if (name === 'left') g.fillTriangle(4, -5, 4, 5, -4, 0);
    else if (name === 'right') g.fillTriangle(-4, -5, -4, 5, 4, 0);
    else if (name === 'jump') g.fillRect(-14, 3, 28, 2).fillRect(-14, -1, 2, 5).fillRect(12, -1, 2, 5);
    else c.add(U.text(scene, 1, -1, 'X', { size: 18 }));
    return c;
  };

  /** Fix something and everything inside it to the screen. (Phaser's own
   *  updateChildren skips objects that never had a scroll factor set, and then
   *  their touch areas drift with the camera.) */
  U.pin = (o) => { o.setScrollFactor(0); if (o.list) o.list.forEach(U.pin); return o; };
  /** Things arrive one after another, with a bounce. */
  U.arrive = (scene, list, o = {}) => {
    list.forEach((t, i) => {
      if (!t) return;
      const y = t.y;
      t.y = y + (o.dy === undefined ? 26 : o.dy); t.alpha = 0;
      scene.tweens.add({ targets: t, y, alpha: { value: 1, duration: 120 }, duration: o.ms || 360, delay: (o.delay || 0) + i * (o.gap || 60), ease: 'Back.easeOut' });
    });
  };
  /** The gentle "touch me" of whatever is the next thing to do. */
  U.pulse = (scene, t) => scene.tweens.add({ targets: t, scaleX: 1.05, scaleY: 1.05, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  U.soundButton = (scene, x, y, depth) => {
    const b = U.button(scene, x, y, 46, 42, { icon: GAME.Audio && GAME.Audio.muted ? 'mute' : 'sound', color: 0x6a5a8c, depth }, () => {
      try { if (GAME.Audio && GAME.Audio.toggle) GAME.Audio.toggle(); } catch (e) { /* silent */ }
      b.icon.setTexture(U.icon(scene, GAME.Audio && GAME.Audio.muted ? 'mute' : 'sound'));
      U.sfx('tap');
    });
    return b;
  };

  /** Only where there's a mouse or a keyboard, and only if the browser can. */
  U.screenButton = (scene, x, y, depth) => {
    const b = U.button(scene, x, y, 46, 42, { icon: 'screen', color: 0x6a5a8c, depth }, GAME.Device.fullscreen);
    const show = () => { const on = !GAME.Device.touch && GAME.Device.canFill(); b.setVisible(on); if (b.zone.input) b.zone.input.enabled = on; };
    show();
    b.once('destroy', GAME.Device.on(scene, show));
    return b;
  };

  // --- paint -----------------------------------------------------------------------
  /** The edge of a blot `size` wide, as a distance; n picks its shape and
   *  `fat` thickens its tongues. */
  const blot = (size, n, R = size * 0.3, fat = 1) => {
    const C = size / 2, count = 7 + n;
    // Tongues of paint, thick where they leave the blot; some end in a loose drop.
    const arms = [...Array(count)].map((_, i) => {
      const a = (i + hash(i, n, 3) * 0.8) / count * Math.PI * 2, long = hash(i, n, 4), loose = hash(i, n, 6) > 0.55;
      const far = R * (1.02 + 0.3 * long), out = Math.min(C - 5, far + size * 0.09);
      return { x: C + far * Math.cos(a), y: C + far * Math.sin(a), r: size * (0.03 + 0.045 * hash(i, n, 5)) * fat, loose,
        ox: C + out * Math.cos(a), oy: C + out * Math.sin(a) };
    });
    return (x, y) => {
      const a = Math.atan2(y - C, x - C), r = Math.hypot(x - C, y - C);
      if (r > C) return 9;
      if (r < R * 0.8 && !(y < C - R * 0.25 && x < C)) return -9;
      let d = r - R * (0.86 + 0.34 * noise(4 + 1.9 * Math.cos(a), 4 + 1.9 * Math.sin(a), n + 9));
      for (const m of arms) {
        const t = clamp(((x - C) * (m.x - C) + (y - C) * (m.y - C)) / ((m.x - C) ** 2 + (m.y - C) ** 2), 0, 1);
        d = Math.min(d, Math.hypot(x - C - t * (m.x - C), y - C - t * (m.y - C)) - m.r * (3.1 - 2.2 * t));
        if (m.loose) d = Math.min(d, Math.hypot(x - m.ox, y - m.oy) - m.r * 0.75);
      }
      return d;
    };
  };
  /** A white splat to tint; n picks one of three. `size` is its diameter. */
  U.splat = (scene, x, y, color, size = 96, n = 0) => {
    const key = 'ui-splat-' + size + '-' + n, C = size / 2, R = size * 0.3, D = blot(size, n);
    U.pixels(scene, key, size, size, (put) => {
      for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) {
        const d = D(a, b);
        if (d < 0) put(a, b, d > -2 && b > C ? 0xcfc8d6 : d < -5 && d > -8 && b < C - R * 0.25 && a < C ? 0xffffff : 0xf2eef5);
      }
    });
    return scene.add.image(Math.round(x), Math.round(y), key).setTint(color).setScrollFactor(0);
  };
  /** The colours a paint has in this kid's hands. */
  U.paintColors = (paint, charId) => (paint && paint.colors) || [(GAME.byId(charId) || GAME.CHARACTERS[0]).color];
  /** A blot of poured paint with all its colours in it. `o.locked` leaves only
   *  the pencil drawing; `o.wash` (0-1) waters it down, to stand behind a kid. */
  U.paintSplat = (scene, x, y, colors, size = 50, n = 0, o = {}) => {
    const key = ['ui-paint', o.locked ? 'pencil' : colors.join('-'), size, n, o.wash || 0].join('-');
    const C = size / 2, R = size * (o.wash ? 0.3 : 0.33), D = o.wash ? blot(size, n, R) : blot(size, n, R, 1.75), k = colors.length;
    U.pixels(scene, key, size, size, (put) => {
      for (let b = 0; b < size; b++) for (let a = 0; a < size; a++) {
        const d = D(a, b);
        if (d >= 0) {
          if (!o.wash && Math.min(D(a - 1, b), D(a + 1, b), D(a, b - 1), D(a, b + 1)) < 0) put(a, b, o.locked ? U.LEAD : U.INK);
          continue;
        }
        if (o.locked) { put(a, b, (a + b) % 5 === 0 && noise(a / 9, b / 9, 5) > 0.42 ? 0xc9c3cc : U.PAPER_HI); continue; }
        // Bands that wander, the way colours poured together do.
        const v = ((a + b * 0.55 - C * 1.55) / (R * 2.6) + 0.5) + (noise(a / (R * 0.55), b / (R * 0.55), 12) - 0.5) * 0.2;
        let c = colors[clamp(Math.floor(v * k), 0, k - 1)];
        if (d > -2.2 && b > C) c = dark(c, 0.22);
        else if (!o.wash && d < -2 && d > -4.5 && b < C - R * 0.3 && a < C) c = light(c, 0.65);
        put(a, b, o.wash ? light(c, o.wash) : c);
      }
    });
    return scene.add.image(Math.round(x), Math.round(y), key).setScrollFactor(0);
  };
  /** Paint drops thrown from a point. */
  U.burst = (scene, x, y, color, n = 8, depth = 50) => {
    U.pixels(scene, 'ui-dot', 6, 6, (put) => { for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) if (Math.hypot(i - 2.5, j - 2.5) < 2.9) put(i, j, i + j < 4 ? 0xffffff : 0xe6e0ea); });
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.08 + 0.84 * (i + Math.random()) / n), v = 30 + Math.random() * 46;
      const p = scene.add.image(x, y, 'ui-dot').setTint(Array.isArray(color) ? color[i % color.length] : color).setDepth(depth).setScrollFactor(0);
      scene.tweens.add({ targets: p, x: x + Math.cos(a) * v, duration: 520 });
      scene.tweens.add({ targets: p, y: { value: y + Math.sin(a) * v, duration: 230, ease: 'Quad.easeOut' } });
      scene.tweens.add({ targets: p, y: y + 60, alpha: 0, delay: 235, duration: 380, ease: 'Quad.easeIn', onComplete: () => p.destroy() });
    }
  };
  U.colors = () => GAME.WORLDS.map((v) => v.color);

  // --- the cast ----------------------------------------------------------------------
  /** Does this kid go about on a cloud instead of on foot? */
  U.floats = (c) => !!(c && c.power && c.power.id === 'float');
  /** A kid at their real size, feet at (x, y). One on a cloud hangs just above
   *  that spot and bobs by themselves (`still` stops it). */
  U.kid = (scene, x, y, id) => {
    const c = GAME.byId(id) || GAME.CHARACTERS[0], cell = c.cell || [80, 80], an = c.anchor || [30, 78];
    const s = scene.add.sprite(Math.round(x), Math.round(y), GAME.sheetKey(c, 'idle'), 0)
      .setOrigin(an[0] / cell[0], an[1] / cell[1]).setScrollFactor(0);
    s.char = c;
    if (U.floats(c)) {
      const wait = s.preUpdate;
      s.preUpdate = (t, d) => {
        wait.call(s, t, d);
        s.setOrigin(an[0] / cell[0], (an[1] + (s.still ? 0 : 3 + Math.round(2 * Math.sin(t / 420)))) / cell[1]);
      };
    }
    s.act = (anim, frame) => {
      const sheet = GAME.sheetKey(c, anim);
      if (frame !== undefined) { s.stop(); s.doing = null; s.setTexture(sheet, frame); return s; }
      if (s.doing === anim) return s;
      s.doing = anim;
      const key = 'ui-' + sheet;
      if (!scene.anims.exists(key)) {
        scene.anims.create({ key, repeat: -1, frameRate: (c.anims[anim] && c.anims[anim].fps) || 10,
          frames: scene.anims.generateFrameNumbers(sheet, { start: 0, end: ((c.frames && c.frames[anim]) || 4) - 1 }) });
      }
      s.play(key);
      return s;
    };
    return s.act('idle');
  };
  /** The big drawing of a kid. While one isn't painted yet, their sprite at
   *  double size takes its place, under the same key. */
  U.portrait = (scene, x, y, c) => {
    const key = GAME.portraitKey(c);
    if (!scene.textures.exists(key)) {
      const f = scene.textures.getFrame(GAME.sheetKey(c, 'idle'), 0), [w, h] = c.figure, top = c.anchor[1] - h - 2;
      const cv = document.createElement('canvas');
      cv.width = f.cutWidth; cv.height = f.cutHeight;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.drawImage(f.source.image, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
      const d = g.getImageData(0, 0, cv.width, cv.height).data;
      let a = cv.width, b = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 120) { a = Math.min(a, (i >> 2) % cv.width); b = Math.max(b, (i >> 2) % cv.width); }
      const tex = scene.textures.createCanvas(key, 2 * (b - a + 1), 2 * (h + 3)), ctx = tex.getContext();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cv, a, top, b - a + 1, h + 3, 0, 0, 2 * (b - a + 1), 2 * (h + 3));
      tex.refresh();
    }
    return scene.add.image(Math.round(x), Math.round(y), key).setOrigin(0.5, 1).setScrollFactor(0);
  };
  /** Just the head, for buttons: cut from the standing frame. */
  U.head = (scene, id) => {
    const c = GAME.byId(id) || GAME.CHARACTERS[0], key = 'ui-head-' + c.id, S = 32;
    if (!scene.textures.exists(key)) {
      const tex = scene.textures.createCanvas(key, S, S), fig = c.figure || [30, 60], an = c.anchor || [30, 70];
      const src = scene.textures.get(GAME.sheetKey(c, 'idle')).getSourceImage();
      const g = tex.getContext(), top = an[1] - fig[1] - 1;
      let left = c.id === 'baltazar' ? an[0] - 2 : an[0] - 14;
      if (U.floats(c)) {                                   // wherever the head is, over the cloud
        const w = c.cell[0], rows = 18;
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = rows;
        const q = cv.getContext('2d', { willReadFrequently: true });
        q.drawImage(src, 0, top, w, rows, 0, 0, w, rows);
        const d = q.getImageData(0, 0, w, rows).data;
        let sum = 0, n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 120) { sum += (i >> 2) % w; n++; }
        if (n) left = Math.round(sum / n) - S / 2;
      }
      g.drawImage(src, left, top, S, S - 2, 0, 1, S, S - 2);
      tex.refresh();
    }
    return scene.add.image(0, 0, key).setScrollFactor(0);
  };
  /** Cast art by key and frame, or null while it doesn't exist. */
  U.cast = (scene, x, y, key, frame) => {
    if (!scene.textures.exists(key)) return null;
    return scene.add.sprite(Math.round(x), Math.round(y), key, frame || 0).setScrollFactor(0);
  };
  /** One frame of a sprite as it was before anyone coloured it in. */
  U.pencil = (scene, key, frame = 0) => {
    const f = scene.textures.getFrame(key, frame), w = f.cutWidth, h = f.cutHeight, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(f.source.image, f.cutX, f.cutY, w, h, 0, 0, w, h);
    const d = c.getImageData(0, 0, w, h).data;
    return U.pixels(scene, 'ui-pencil-' + key + '-' + frame, w, h, (put) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
        if (d[i + 3] > 120) put(x, y, l < 0.28 ? U.LEAD : l < 0.55 && (x + y) % 3 === 0 ? 0xa9a7b5 : U.PAPER_HI);
      }
    });
  };
  /** The grandmother's portrait: 0 happy, 1 proud, 2 worried, 3 magic. */
  U.abuela = (scene, x, y, mood = 0) => {
    const real = U.cast(scene, x, y, 'abuela_face', mood);
    if (real) return real;
    U.inked(scene, 'ui-abuela', 64, (c) => {
      disc(c, '#5b3420', 32, 44, 20); disc(c, '#5b3420', 18, 54, 9); disc(c, '#5b3420', 46, 54, 9);
      disc(c, '#f7bd8c', 32, 43, 14);
      poly(c, '#d43c3c', [[20, 64], [24, 57], [40, 57], [44, 64]]);
      poly(c, '#27439c', [[14, 27], [26, 8], [42, 3], [38, 12], [48, 25]]);
      poly(c, '#27439c', [[4, 32], [20, 24], [46, 22], [61, 27], [46, 32], [20, 35]]);
      poly(c, '#e4508a', [[15, 27], [18, 22], [46, 20], [47, 25]]);
      poly(c, '#ffcb45', five(33, 14, 4, 1.8)); poly(c, '#ffcb45', five(10, 31, 2.6, 1.1)); poly(c, '#ffcb45', five(52, 27, 2.6, 1.1));
      arc(c, '#2f8dff', 26, 43, 5, 0, 7, 1.6); arc(c, '#2f8dff', 39, 43, 5, 0, 7, 1.6);
      c.fillStyle = ink; c.fillRect(25, 42, 3, 4); c.fillRect(38, 42, 3, 4);
      poly(c, '#ffffff', [[26, 51], [39, 51], [35, 56], [30, 56]]);
    });
    return scene.add.image(Math.round(x), Math.round(y), 'ui-abuela').setScrollFactor(0);
  };

  // --- places --------------------------------------------------------------------------
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const step = (v, x, y, n) => Math.floor(v * n + BAYER[(y & 3) * 4 + (x & 3)] / 16) / n;
  /** Grandmother's library at night, lit by one lamp. */
  U.library = (scene) => {
    U.pixels(scene, 'ui-library', U.W, U.H, (put) => {
      const cloth = [0x8a3b3b, 0x9c5a2e, 0x3f6a58, 0x3d5788, 0x6d4584, 0xa37a35, 0x7a3350, 0x47705e, 0xb06a3c];
      const row = 58, floor = 214, bay = 128;
      const shelf = {};
      for (let r = 0; r < 4; r++) {
        for (let b = 0; b < 5; b++) {
          let x = b * bay + 8;
          const end = (b + 1) * bay - 2;
          for (let k = 0; x < end - 4; k++) {
            const q = hash(k, r * 7 + b, 21), wd = 6 + Math.floor(hash(k, r * 7 + b, 22) * 8);
            if (q < 0.1) { x += wd + 5; continue; }
            const book = { x, w: Math.min(wd, end - x), h: 30 + Math.floor(hash(k, r * 7 + b, 23) * 17), c: cloth[Math.floor(hash(k, r * 7 + b, 24) * cloth.length)], gilt: hash(k, r * 7 + b, 25) };
            for (let i = 0; i < book.w; i++) shelf[r * 1000 + x + i] = book;
            x += book.w;
          }
        }
      }
      for (let y = 0; y < U.H; y++) for (let x = 0; x < U.W; x++) {
        let c;
        if (y < floor) {
          const r = Math.floor((y + 18) / row), v = (y + 18) % row, bx = x % bay;
          const book = shelf[r * 1000 + x];
          if (bx < 6) c = bx < 1 || bx > 4 ? 0x2c1620 : U.woodAt(y, bx, 4, 0x6b3f2c);
          else if (v > 50) c = v === 51 ? 0xa06a45 : v > 56 ? 0x2c1620 : U.woodAt(x, v, 6, 0x6b3f2c);
          else if (book && v > 50 - book.h) {
            const i = x - book.x, top = v - (50 - book.h);
            c = i === 0 ? dark(book.c, 0.45) : i === 1 ? light(book.c, 0.18) : i === book.w - 1 ? dark(book.c, 0.25) : book.c;
            if (book.gilt > 0.5 && (top === 5 || top === 7 || top === book.h - 6)) c = 0xd9a94c;
            if (book.gilt < 0.25 && top > 9 && top < 17 && i > 1 && i < book.w - 2) c = 0xe6d3a4;
          } else c = 0x24131f;
        } else {
          const p = Math.floor((y - floor) / 22), j = (y - floor) % 22;
          c = j === 0 ? 0x3a1f1c : j === 1 ? 0x9a6240 : ((x + p * 97) % 190) < 1 ? 0x3a1f1c : U.woodAt(x, y, 8, 0x80502f);
        }
        const glow = 1 - Math.hypot((x - 320) / 390, (y - 150) / 235);
        const k = clamp(step(clamp(0.24 + 0.72 * glow, 0, 1), x, y, 7), 0.16, 0.92);
        put(x, y, mix(0x1b1030, mix(c, 0xffb35c, 0.1), k));
      }
    });
    return scene.add.image(0, 0, 'ui-library').setOrigin(0).setScrollFactor(0);
  };
  /** Her painting table, with old stains. */
  U.desk = (scene) => {
    U.pixels(scene, 'ui-desk', U.W, U.H, (put) => {
      const cols = U.colors(), stains = [...Array(16)].map((_, i) => {
        const s = i % 4;
        return [s === 0 ? hash(i, 1) * 640 : s === 1 ? hash(i, 1) * 640 : s === 2 ? 4 : 634, s < 2 ? 296 + hash(i, 2) * 60 : hash(i, 2) * 360, 2 + hash(i, 3) * 7, cols[i % 7]];
      });
      for (let y = 0, near; y < U.H; y++) for (let x = 0; x < U.W; x++) {
        if (x === 0) near = stains.filter((s) => Math.abs(y - s[1]) < 12);
        const p = Math.floor(y / 45), j = y % 45;
        let c = j === 0 ? 0x2e1720 : j === 1 ? 0x7d4f38 : U.woodAt(x + p * 211, y, 11 + p, 0x5d382c);
        for (const [sx, sy, sr, sc] of near) if (Math.abs(x - sx) < 12 && Math.hypot(x - sx, (y - sy) * 1.25) < sr + 2 * noise(x / 3, y / 3, 2)) c = mix(c, sc, 0.62);
        const v = clamp(step(1.12 - 0.62 * Math.hypot((x - 320) / 400, (y - 160) / 260), x, y, 7), 0.45, 1);
        put(x, y, mix(0x160c22, c, v));
      }
    });
    return scene.add.image(0, 0, 'ui-desk').setOrigin(0).setScrollFactor(0);
  };
  return U;
})();

/* ---------------------------------------------------------------------------
 * Title: the name of the book painting itself. Tap anywhere to play.
 * ------------------------------------------------------------------------- */
GAME.TitleScene = class TitleScene extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    const U = GAME.UI;
    this.drips = []; this.confirming = null;
    U.begin(this);
    U.music('title');
    this.stageSet();                     // the library, with all seven

    // Anywhere on the picture plays. The buttons sit on top of this.
    U.zone(this, 320, 180, 640, 360, () => this.play(), { down: () => this.wake() });
    this.curtain = this.add.graphics().setDepth(30);
    this.logo();

    const p = GAME.progress, started = p.totals().done > 0 || p.seen('comic-intro');
    const go = U.button(this, 320, 300, 196, 60, { label: 'JUGAR', size: 36, icon: 'play', color: U.GO, depth: 40 }, () => this.play());
    const full = U.screenButton(this, 554, 330, 40), side = [go, U.soundButton(this, 608, 330, 40), full];
    if (started) {
      side.push(U.button(this, 84, 332, 148, 40, { label: 'Borrar partida', icon: 'trash', color: 0x6a5a8c, depth: 40 }, () => this.askReset()));
    }
    U.arrive(this, side, { delay: 1100, gap: 90 });
    this.time.delayedCall(1900, () => U.pulse(this, go));

    const kb = this.input.keyboard;
    for (const k of ['ENTER', 'SPACE']) kb.on('keydown-' + k, () => this.wake());
    // Start with the ring on JUGAR, so Enter plays.
    U.focus(this, side, { quiet: true, when: () => !this.confirming });
    kb.on('keydown-ESC', () => this.closeReset());
  }

  // The browser only lets sound start from a finger or a key.
  wake() {
    GAME.UI.unlock();
    GAME.UI.music('title');
  }

  play() {
    const U = GAME.UI;
    if (!U.open(this) || this.confirming) return;
    this.wake();
    U.sfx('win');
    U.burst(this, 320, 290, U.colors(), 16);
    // The story opens every game, saved or not; the comic has its own skip button.
    U.go(this, 'comic', { id: 'intro', next: 'select', data: {} }, U.GO);
  }

  /** Until the painted cover exists: the library, the open book, the family. */
  stageSet() {
    const U = GAME.UI;
    U.library(this);
    const key = 'ui-openbook', w = 250, h = 60;
    U.pixels(this, key, w, h, (put) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const u = Math.abs(x - w / 2) / (w / 2), top = 8 + 9 * Math.sin(u * Math.PI) * -0.8 + 12 * u * u + 6 * Math.max(0, 0.08 - u) * 12;
        const bot = 40 + 12 * u * u - 6 * Math.sin(u * Math.PI);
        if (u > 0.985) { if (y >= top - 1 && y < bot + 13) put(x, y, U.INK); continue; }
        if (y >= top - 2 && y < top) put(x, y, U.INK);
        else if (y >= top && y < bot) put(x, y, u < 0.03 ? U.PAPER_LO : u < 0.09 ? U.PAPER_MID : (y | 0) % 6 === 2 && u > 0.14 && u < 0.88 ? 0xc9b78f : U.paperAt(x, y));
        else if (y >= bot && y < bot + 7) put(x, y, (y | 0) % 2 ? U.PAPER_LO : U.PAPER_HI);
        else if (y >= bot + 7 && y < bot + 12) put(x, y, 0x8e2f42);
        else if (y >= bot + 12 && y < bot + 14) put(x, y, U.INK);
      }
    });
    GAME.CHARACTERS.filter((c) => !U.floats(c)).forEach((c, i) => {
      const x = [46, 104, 158, 484, 540, 596][i];
      const k = U.kid(this, x, 262, c.id).setFlipX(x > 320);
      k.anims.setProgress((i * 0.23) % 1);
    });
    // The newborn drifts over them on her cloud, clear of the logo.
    const baby = GAME.CHARACTERS.find(U.floats);
    this.cloud = baby ? U.kid(this, 92, 158, baby.id).setDepth(1) : null;
    if (this.cloud) this.cloud.still = true;
    this.add.image(320, 262, key).setDepth(1);
    // Colours escaping from the open page.
    U.colors().forEach((color, i) => {
      for (let k = 0; k < 3; k++) {
        const d = this.add.image(0, 0, U.icon(this, 'drop')).setTint(color).setScale(0.5).setDepth(1);
        const x = 262 + i * 19;
        this.tweens.add({ targets: d, duration: 2600 + 210 * ((i * 3 + k) % 5), delay: k * 900 + i * 170, repeat: -1,
          x: { from: x, to: x + (i - 3) * 26 }, y: { from: 244, to: 150 }, alpha: { from: 1, to: 0 }, ease: 'Sine.easeOut' });
      }
    });
  }

  logo() {
    const U = GAME.UI, cols = U.colors(), G = GAME.LOGO, place = [];
    let x = 320 - 126;
    for (const ch of 'Mi Abuela') { if (ch === ' ') { x += 16; continue; } place.push(['s' + ch, x, 82]); x += G['s' + ch][4] + 2; }
    x = 320 - 144;
    for (const ch of 'Mágica') { place.push(['L' + ch, x, 158]); x += G['L' + ch][4] + 3; }
    this.letters = place.map(([id, px, base], i) => {
      const color = cols[(i * 3 + (id[0] === 'L' ? 1 : 0)) % 7], [w, h, dx, dy] = G[id];
      const cx = px + dx + w / 2, cy = base + dy + h / 2;
      const grey = this.add.image(cx, cy, this.letter(id, null)).setDepth(32);
      const full = this.add.image(cx, cy, this.letter(id, color)).setDepth(33).setAlpha(0);
      this.tweens.add({ targets: full, alpha: { value: 1, duration: 90 }, scaleX: { from: 1.5, to: 1 }, scaleY: { from: 0.6, to: 1 },
        duration: 380, delay: 420 + i * 95, ease: 'Back.easeOut',
        onStart: () => { U.sfx('drop', { n: i }); U.burst(this, cx, cy, color, 5, 34); grey.setVisible(false); },
        onComplete: () => { full.bob = true; } });
      return { full, y: cy, color, bottom: cy + h / 2, i };
    });
    const tag = this.add.container(320, 202).setDepth(35);
    tag.add(U.panel(this, 0, 0, 260, 34, { seed: 5, r: 3 }));
    tag.add(U.text(this, 0, -1, 'El libro sin colores', { size: 27, color: U.LEAD }));
    U.arrive(this, [tag], { delay: 1750 });
  }

  /** One logo letter: painted in `color`, or still in pencil (null). */
  letter(id, color) {
    const U = GAME.UI, [w, h, , , , runs] = GAME.LOGO[id], P = 7, W = w + 2 * P, H = h + 2 * P + 3;
    const key = 'ui-logo-' + id + '-' + color;
    if (this.textures.exists(key)) return key;
    const AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const bits = new Uint8Array(w * h);
    let at = 0, v = 0;
    for (const ch of runs) { const n = AL.indexOf(ch); if (v) bits.fill(1, at, at + n); at += n; v ^= 1; }
    const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && bits[y * w + x] === 1;
    const near = (x, y, r) => {
      for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (a * a + b * b <= r * r + 1 && on(x + a, y + b)) return true;
      return false;
    };
    return U.pixels(this, key, W, H, (put) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const a = x - P, b = y - P;
        if (on(a, b)) {
          if (color === null) { put(x, y, !near(a, b, 0) || (a + b) % 5 === 0 ? 0xa9a7b5 : U.paperAt(a, b)); continue; }
          const edgeTop = !on(a, b - 2) || !on(a - 2, b), edgeLow = !on(a, b + 3) || !on(a + 2, b + 1), t = b / h;
          const s = U.noise(a / 9, b / 1.7, id.charCodeAt(1));
          let c = U.mix(U.light(color, 0.18), U.dark(color, 0.12), Math.floor(t * 4) / 3);
          if (s > 0.7) c = U.light(c, 0.14);
          if (edgeLow) c = U.dark(color, 0.32); else if (edgeTop) c = U.light(color, 0.6);
          put(x, y, c);
        } else if (near(a, b, 2) || near(a, b - 3, 2)) put(x, y, color === null ? U.LEAD : U.INK);
        else if (near(a, b, 5) || near(a, b - 3, 5)) put(x, y, U.PAPER_HI);
      }
    });
  }

  /** Seven colours running down from the top edge, for ever. */
  drawCurtain(t) {
    const U = GAME.UI, g = this.curtain.clear(), cols = U.colors();
    const band = 640 / 7;
    for (let x = 0; x < 640; x += 2) {
      const shift = 12 * Math.sin(x / 31 + t / 2600), k = U.clamp(Math.floor((x + shift) / band), 0, 6);
      const run = Math.pow(U.noise(x / 13, 3, 2), 3) * 46 * (0.62 + 0.38 * Math.sin(t / 1500 + x / 37));
      const h = Math.round(7 + run + 3 * U.noise(x / 40 + t / 3000, 1, 6));
      g.fillStyle(U.INK).fillRect(x, 0, 2, h + 2);
      g.fillStyle(cols[k]).fillRect(x, 0, 2, h);
      g.fillStyle(U.dark(cols[k], 0.25)).fillRect(x, h - 2, 2, 2);
      if (run > 12 && x % 8 === 2) g.fillStyle(U.light(cols[k], 0.55)).fillRect(x, 3, 2, Math.round(h * 0.5));
    }
  }

  update(t) {
    const U = GAME.UI;
    this.drawCurtain(t);
    if (this.cloud) this.cloud.setPosition(Math.round(92 + 14 * Math.sin(t / 2700)), Math.round(158 + 5 * Math.sin(t / 900)));
    for (const l of this.letters) if (l.full.bob) l.full.y = l.y + Math.round(1.6 * Math.sin(t / 620 + l.i * 0.7));
    // Now and then a letter that is still wet lets go of a drop.
    if (t > (this.nextDrip || 0)) {
      this.nextDrip = t + 700;
      const l = this.letters[Math.floor(Math.random() * this.letters.length)];
      if (l.full.bob) {
        const d = this.add.image(Math.round(l.full.x + (Math.random() - 0.5) * 16), l.bottom, U.icon(this, 'drop')).setTint(l.color).setScale(0.5).setDepth(31);
        this.tweens.add({ targets: d, y: 250, duration: 950, ease: 'Quad.easeIn', onComplete: () => { U.burst(this, d.x, 246, l.color, 4, 31); d.destroy(); } });
      }
    }
  }

  askReset() {
    const U = GAME.UI;
    if (this.confirming) return;
    const box = this.confirming = this.add.container(0, 0).setDepth(80);
    const dim = this.add.rectangle(0, 0, 640, 360, 0x160c22, 0.72).setOrigin(0).setInteractive();
    const sheet = this.add.container(0, 0);
    box.add([dim, sheet]);
    sheet.add(U.panel(this, 320, 180, 440, 214, { seed: 9 }));
    sheet.add(U.abuela(this, 158, 128, 2));
    sheet.add(U.text(this, 372, 118, '¿Borrar todo lo pintado?', { size: 27, wrap: 310 }));
    sheet.add(U.text(this, 372, 154, 'El libro vuelve a quedar sin colores.', { size: 18, wrap: 310, color: U.LEAD }));
    const no = U.button(this, 220, 226, 196, 58, { label: 'No, seguir', size: 27, icon: 'close', color: U.GO }, () => this.closeReset());
    const yes = U.button(this, 432, 226, 196, 58, { label: 'Sí, borrar', size: 27, icon: 'trash', color: U.RED, hold: 1200, sfx: 'splat' }, () => {
      GAME.progress.reset();
      this.closeReset();
      U.go(this, 'title', {}, U.LEAD);
    });
    sheet.add([no, yes]);
    this.asking = U.focus(this, [no, yes]);
    sheet.add(U.text(this, 432, 269, GAME.Device.touch ? 'deja el dedo apretado' : 'deja apretado', { size: 18, color: U.LEAD }));
    sheet.y = 40; sheet.alpha = 0;
    this.tweens.add({ targets: sheet, y: 0, alpha: 1, duration: 260, ease: 'Back.easeOut' });
  }
  closeReset() {
    if (!this.confirming) return;
    GAME.UI.sfx('back');
    this.asking.destroy();
    this.confirming.destroy();
    this.confirming = null;
  }
};

/* The logo's letters, drawn once with the brush font Kavoon (OFL) and kept as
 * runs of off/on pixels: [w, h, dx, dy, advance, runs]. */
GAME.LOGO = {
  'sM': [44, 38, 1, -38, 47, 'FNJMHREQHRERFSERFTDRGSDRGSEQKOHOJPGGBHIGBJGGBHIGBJGFCHIGBJFGCHIGCJEGCIHGCJEGCIHGCJEGCIHHBJEGCIHHCIDHCIGICJCGDJFICJCGDJFICJCGDJFIDIBHDJFIDPEJFIDPEJFIDPEJFIENFKEHFNFKDIFNGJDIGLHJDIGLHJDIGLHUGKIUHKHUGLHUGMGUGMGTHMFKBIIMFJEEMIIHC'],
  'si': [16, 40, 1, -40, 17, 'FGIJGLFLFLFLGKGJJFqGIKENDNDNDNDNEMHJHJGKGKGKGJHJHJHJHJHIIIIICBFMENDNDNDMELGJJFF'],
  'sA': [33, 38, 0, -38, 34, 'FTMWLWLXKXKXLXNUPICIPICJOICJOICJOIDINJDJMIEJMIEJMIEKKJFJKJFJKJFJKYIZIZIZIaGbGbGJIKGJIKFKJKBMKXKXKXKWLWLKBKMKEGOHC'],
  'sb': [29, 40, 0, -40, 30, 'EFWITLSMRMRMRMRMUJUJUJUJHFIJFJGJELFIENEIDOEICQDICQDICQDIBRDIBRDHCFBLDHBFDKDHBFDKDMEJELFJELFJEKGJEKGJEJHJEJHIFJGJFKFJFMDJFXGXGWHVIHBMLEGGI'],
  'su': [30, 29, 1, -29, 31, 'DHJGGKGJEMDMDMDNCNCNCNCNCNCNCNDMFKFKFKFKFJGJGJGJGJGJGJGJGJGJGJFKGJEKHIFKHIELHIDMHICMCBFIBREOBLEOBMDNCMEMCLFLDKHJFIKFIFF'],
  'se': [24, 29, 2, -29, 28, 'JINOJQHSFUDWBXBXBJFTGRHRH/AQBVDUEJPJPKPJKDCLEHCXCWDUFSHPKNOHI'],
  'sl': [16, 40, 1, -40, 17, 'EGIJFMEMENDNDNDNGKGKGKGKGJHJHJHJHJHJHJHJHJHJHIIIIIIIHJHJHJHIIIIIDBENDNDOCODMELGIJGF'],
  'sa': [27, 29, 2, -29, 28, 'GKOQKSIUHVGVGWFWGVGDIKSJSJIICJGVFWFWEWFJFIFJFIFJEJFJDJCCCaBaBOBaBMBMCLDLCKFJEHIGHFF'],
  'LM': [70, 60, 1, -59, 73, 'LSPROYKXLbHZLbGaLbGaLcFbKcFbKcFbKcGaKdFbPXKWPXLVPXLJBLPICOKJBLPICOJJCMOJBOJJCMOJBOJJCMOJCOIJCMNKCOIJCMNKCOHKCNMKCOHKCNMKDOGJDNMLCOGJDNMLCOFKDNMLCOFKDNMLDOEKDOLLDOEKDOKMDOEJEOKMDODKEOKMEOCKEOKMEOCKEOKMEOCJFPJMEOBKGOJMFYGOJMFXHOJMFXHOINGWHOINGWHOINGVIPHNGVIPHMIUIPHMITJPHMITJPHMITKOHMJRLOGNJRLOGNJRLPBRKPMPBRKQLhKQLhKQLhJSKhJSKgKSKgKSJhJUIPCPKUIPDNLUIOFLOQKOHHTKOKF'],
  'Lá': [42, 69, 3, -68, 44, 'SCnFkHjIhKfMdObPaRYSXTWSXSYRYQbOcMfJiFmC/A/ApMaUUZPcNeLgKhJiIiIiJiIiJhJhKGJRKCPPcOcOcOcOOJFOLfKgJhIiHiIiHjHPHNHOIMIOIMININIOGODCDOFOCFCPCYBpBWCRBWCoBTBVBSCUCRESEPGREOIPGMKMIKPGNGJ'],
  'Lg': [41, 70, 2, -54, 44, 'dJfMdNcNcNcNdMdMdMOKFMKSBMIgHiGjFjFjFkEkFkFkEmDmDOJPDOKODOKODNMNDNMNDNMMFNLMFNKNFPINGiHiIgKeMcOaRWUTVRXIgKfKeLeLDQLhIiHjGjHjGjHiIhKfNcFBWNEEUNDIRNCMOMDQJNCmDmDlFjGiIfLdNaSUYMS'],
  'Li': [25, 63, 2, -62, 27, 'HJONLPJRIRIRHTGTHRIRJPLNNLQH/AdIONKQISGUFUFUFUFUFUFUFUGTKPKPKPKPKPKPKOLOLOKPKPKOLOLOLOLNMNMNMNMMECHMCFGTGUFUFUFVEUFTHRIQKOMLQHJ'],
  'Lc': [37, 46, 2, -45, 41, 'QMVVOYMaJdHfGfFgEhDiDiCjCiDPFOCQHMCPJLCPJLCPJKDPJKDOKKCPKJDPKJDPNDGPWPWPXOXPWPWPWPRBEQOEEQLGERHKDiEiDiEhFfHdIcKaNWQUTQYKM'],
  'La': [42, 46, 3, -45, 44, 'LMaUUZPcNeLgKhJiIiIiJiIiJhJhKGJRKCPPcOcOcOcOOJFOLfKgJhIiHiIiHjHPHNHOIMIOIMININIOGODCDOFOCFCPCYBpBWCRBWCoBTBVBSCUCRESEPGREOIPGMKMIKPGNGJ'],
};

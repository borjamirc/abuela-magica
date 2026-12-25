/* ---------------------------------------------------------------------------
 * The enemies: ink blots and stationery that got away from the drawing desk.
 *
 * GAME.FOES[letter](scene, x, y) makes one (docs/DISENO.md, part 7). (x, y) is
 * the feet of whatever stands and the centre of whatever flies or swims. Two
 * letters, J and F, live in critters.js; the bosses are in bosses.js and build
 * on the kit at the bottom of this file (load order: critters, foes, bosses).
 *
 * The rules they all keep, because the players are 4 to 9 years old:
 *   - every attack is announced: the shared alert icon, a pose and a sound,
 *     for 700 ms or more, always near enough to be on screen;
 *   - after an attack there is a harmless pause, long enough to paint it;
 *   - nobody dies: a painted enemy bursts into the kid's colour and turns into
 *     something nice (GAME.foeJoy).
 *
 * Everything runs on a clock of its own that stops while the scene isn't
 * updating (the pause menu), and an enemy far from the kid sleeps.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.FOE_TUNING = {
  sleep: 480,                     // further than this from the kid: asleep (px)
  H: { walk: 26, sight: 96, windupMs: 750, hopX: 84, hopY: 270, restMs: 950, everyMs: 2400 },
  Y: { walk: 30, sight: 160, windupMs: 900, charge: 195, chargeMs: 950, dizzyMs: 2000, bonkMs: 2800, everyMs: 2200 },
  N: { sight: 250, windupMs: 900, everyMs: 2500, flightMs: [1150, 1650], arc: 74 },
  A: { speed: 42, lane: 64, bounce: 590 },
  U: { walk: 16 },
  E: { walk: 18, chase: 26, hp: 3, stomp: 0.5, sizes: [0.62, 0.8, 1], stunMs: 1000, push: 130, bounce: 610 },
  O: { speed: 34, lane: 72, wave: 10, sight: 120, windupMs: 700, dart: 150, dartMs: 480, everyMs: 3000 },
  ball: { back: 330, swim: 92, lifeMs: 3600 },
};

(() => {
  const F = GAME.FOE_TUNING, INK = '#2b2140';
  const sfx = (name, o) => { if (GAME.Audio && GAME.Audio.sfx) GAME.Audio.sfx(name, o); };
  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rect = (x, y, w, h) => new Phaser.Geom.Rectangle(x, y, w, h);
  const over = (a, b) => Phaser.Geom.Intersects.RectangleToRectangle(a, b);
  /** The colour this kid paints with. */
  const color = sc => (sc.char && (sc.char.color || sc.char.tint)) || (sc.world && sc.world.color) || 0xffffff;

  const tileAt = (sc, x, y) => {
    const t = sc.layer && sc.layer.getTileAtWorldXY(x, y);
    return t && t.index >= 0 ? t : null;
  };
  /** Solid on every side (ledges are not), or off the sides of the level. */
  const wallAt = (sc, x, y) => {
    if (x < 0 || x > sc.levelW) return true;
    const t = tileAt(sc, x, y);
    return !!t && t.index <= GAME.Level.SOLID_MAX;
  };

  /** One clock per scene for every enemy in it. Menus stop it, and rows of
   *  paper planes share it, so they never drift apart. */
  const clocks = new WeakMap();
  function tick(sc, time) {
    let c = clocks.get(sc);
    if (!c) clocks.set(sc, c = { now: 0, last: time });
    if (time !== c.last) { c.now += clamp(time - c.last, 0, 100); c.last = time; }
    return c.now;
  }
  const clockOf = sc => (clocks.get(sc) || { now: 0 }).now;

  // ===========================================================================
  // Drawing. Shapes on a canvas, then every pixel is snapped to the nearest
  // colour used and the figure gets the 1px outline the rest of the art has.
  // ===========================================================================
  function pen(c) {
    const used = new Set(), self = { c, used };
    const ink = (prop, col) => { used.add(col); c[prop] = col; };
    const path = p => { c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); };
    self.ell = (x, y, rx, ry, col, rot = 0) => { ink('fillStyle', col); c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill(); return self; };
    self.rect = (x, y, w, h, col) => { ink('fillStyle', col); c.fillRect(x, y, w, h); return self; };
    self.poly = (col, ...p) => { ink('fillStyle', col); path(p); c.closePath(); c.fill(); return self; };
    self.line = (col, w, ...p) => { ink('strokeStyle', col); c.lineWidth = w; c.lineCap = c.lineJoin = 'round'; path(p); c.stroke(); return self; };
    self.arc = (x, y, r, a, b, col, w) => { ink('strokeStyle', col); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, r, a, b); c.stroke(); return self; };
    self.curl = (col, w, x0, y0, cx, cy, x1, y1) => { ink('strokeStyle', col); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); return self; };
    /** A pair of eyes looking right. mood: open | angry | shut | dizzy | sad | hurt */
    self.eyes = (x, y, r, gap, mood = 'open') => {
      for (const s of [-1, 1]) {
        const ex = x + s * gap / 2;
        if (mood === 'shut') { self.line(INK, Math.max(1, r / 3), ex - r, y, ex + r, y); continue; }
        if (mood === 'hurt') { self.line(INK, Math.max(1.2, r / 3), ex - s * -r, y - r, ex - s * r * 0.4, y, ex - s * -r, y + r); continue; }
        self.ell(ex, y, r, r * 1.15, '#ffffff');
        if (mood === 'dizzy') { self.arc(ex, y, r * 0.55, 0.6, 5.6, INK, Math.max(1, r / 4)); continue; }
        self.ell(ex + r * 0.35, y + r * 0.1, r * 0.5, r * 0.62, INK);
        if (r > 3) self.ell(ex + r * 0.5, y - r * 0.25, r * 0.16, r * 0.2, '#ffffff');
        if (mood === 'angry') self.line(INK, Math.max(1.5, r / 2.6), ex - r, y - r * (1 + 0.45 * -s), ex + r, y - r * (1 - 0.45 * -s));
        if (mood === 'sad') self.line(INK, Math.max(1.5, r / 3), ex - r, y - r * (1.25 + 0.35 * s), ex + r, y - r * (1.25 - 0.35 * s));
      }
      return self;
    };
    return self;
  }

  /** draw(p, i) paints frame i with (0, 0) at the middle of its bottom edge. */
  function bake(sc, key, fw, fh, names, draw, outline = true) {
    if (sc.textures.exists(key)) return key;
    if (typeof names === 'number') names = Array.from({ length: names }, (_, i) => i);
    const W = fw * names.length, tex = sc.textures.createCanvas(key, W, fh);
    const c = tex.getContext(), p = pen(c);
    names.forEach((name, i) => {
      c.save();
      c.beginPath(); c.rect(i * fw, 0, fw, fh); c.clip();
      c.translate(i * fw + fw / 2, fh - 1);
      draw(p, name);
      c.restore();
    });
    const pal = [...p.used].map(h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)));
    const img = c.getImageData(0, 0, W, fh), d = img.data, on = new Uint8Array(W * fh);
    for (let i = 0; i < on.length; i++) {
      const k = i * 4;
      if (d[k + 3] < 120) { d[k + 3] = 0; continue; }
      let best = pal[0], bd = Infinity;
      for (const q of pal) {
        const e = (q[0] - d[k]) ** 2 + (q[1] - d[k + 1]) ** 2 + (q[2] - d[k + 2]) ** 2;
        if (e < bd) { bd = e; best = q; }
      }
      d[k] = best[0]; d[k + 1] = best[1]; d[k + 2] = best[2]; d[k + 3] = 255;
      on[i] = 1;
    }
    if (outline) for (let i = 0; i < on.length; i++) {
      if (on[i]) continue;
      const x = i % W, fx = x % fw;
      if ((fx > 0 && on[i - 1]) || (fx < fw - 1 && on[i + 1]) || on[i - W] || on[i + W]) {
        d[i * 4] = 43; d[i * 4 + 1] = 33; d[i * 4 + 2] = 64; d[i * 4 + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    tex.refresh();
    names.forEach((name, i) => tex.add(name, 0, i * fw, 0, fw, fh));
    return key;
  }

  /** If a sheet is missing the game must still run: an ink blot with eyes, of
   *  the size and number of frames the sheet would have. Frame 4 looks dizzy. */
  const SIZES = { manchita: [26, 30, 6], sacapuntin: [38, 32, 6], tintero: [36, 40, 3], avion: [40, 18, 2], chinche: [34, 28, 4], goma: [48, 45, 6], pezclip: [40, 22, 4],
    boss_sacapuntas: [140, 124, 6], boss_pulpo: [130, 122, 6], boss_tijera: [140, 120, 6], boss_borron: [120, 122, 6] };
  const standIn = (sc, key) => {
    const [w, h, n] = SIZES[key];
    return bake(sc, key + '-standin', w, h, n, (p, f) => {
      const k = f % 2 ? 2 : 0;
      p.ell(0, -h / 2 + 1, w / 2 - 2 - k, h / 2 - 2, '#3b3a78').ell(-1, -h / 2, w / 2 - 5 - k, h / 2 - 5, '#5f5cb8').ell(-w * 0.2, -h * 0.76, w * 0.12, h * 0.07, '#c9ccff');
      p.eyes(w * 0.14, -h * 0.55, h * 0.11, h * 0.3, f === 4 ? 'dizzy' : f === 2 || f === 3 ? 'angry' : 'open');
    });
  };

  /** Everything the code needs to know about a sprite, measured from its own
   *  pixels: {key, fw, fh, boxes: per frame {x0, y0, x1, y1, w, h, tip}, meta};
   *  tip = how far down its rightmost point is. */
  function art(sc, key) {
    let k = key;
    const meta = (sc.spriteMeta && sc.spriteMeta[key]) || {};
    if (!sc.textures.exists(k)) k = standIn(sc, key);
    const tex = sc.textures.get(k);
    if (!tex.customData.foe) {
      const f0 = tex.get(0), fw = f0.width, fh = f0.height;
      const n = Math.max(1, tex.getFrameNames().length), boxes = [];
      const cv = document.createElement('canvas'); cv.width = fw; cv.height = fh;
      const c = cv.getContext('2d', { willReadFrequently: true });
      for (let i = 0; i < n; i++) {
        const f = tex.get(i), b = { x0: fw, y0: fh, x1: 0, y1: 0 };
        c.clearRect(0, 0, fw, fh);
        c.drawImage(f.source.image, f.cutX, f.cutY, fw, fh, 0, 0, fw, fh);
        const d = c.getImageData(0, 0, fw, fh).data;
        for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (d[(y * fw + x) * 4 + 3] > 60) {
          b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x + 1); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y + 1);
        }
        for (let y = 0; y < fh; y++) if (b.x1 && d[(y * fw + b.x1 - 1) * 4 + 3] > 60) { b.tip = y; break; }
        b.w = Math.max(1, b.x1 - b.x0); b.h = Math.max(1, b.y1 - b.y0);
        boxes.push(b);
      }
      tex.customData.foe = { key: k, fw, fh, n, boxes, meta };
    }
    const a = tex.customData.foe, last = a.n - 1;
    const walk = (meta.anims && (meta.anims.walk || Object.values(meta.anims)[0])) || [0, Math.min(key.startsWith('boss') ? 1 : 3, last)];
    if (!sc.anims.exists(k + '-walk')) {
      sc.anims.create({ key: k + '-walk', repeat: -1, frameRate: (meta.fps && meta.fps.walk) || (walk[1] - walk[0] > 1 ? 7 : 4),
        frames: sc.anims.generateFrameNumbers(k, { start: walk[0], end: walk[1] }) });
    }
    return a;
  }

  // ===========================================================================
  // Joy: what a painted enemy becomes.
  // ===========================================================================
  const PARTY = [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff, 0xff7eb6];

  const joySheet = sc => bake(sc, 'foe-joy', 26, 26,
    ['dot', 'splat', 'fly0', 'fly1', 'bird0', 'bird1', 'stem', 'petals', 'eye', 'bit'], (p, f) => {
      const W = '#ffffff', S = '#d8d8ea';
      if (f === 'dot') p.ell(0, -13, 3.5, 3.5, W).ell(1, -12, 1.5, 1.5, S);
      else if (f === 'splat') {
        p.ell(0, -13, 7, 6, W);
        for (const [x, y, r] of [[-9, -17, 2.5], [-8, -8, 2], [8, -19, 2.5], [10, -11, 2], [2, -23, 2], [0, -4, 2.5], [6, -5, 1.5]]) p.ell(x, y, r, r, W).line(W, 2, x, y, 0, -13);
      } else if (f === 'fly0') {
        p.ell(-6, -17, 5.5, 6, W, 0.5).ell(6, -17, 5.5, 6, W, -0.5).ell(-5, -8, 4, 4, S).ell(5, -8, 4, 4, S);
        p.ell(0, -13, 1.3, 7, INK).line(INK, 1, 0, -20, -3, -24).line(INK, 1, 0, -20, 3, -24);
      } else if (f === 'fly1') {
        p.ell(-3, -18, 2.4, 6.5, W, 0.2).ell(3, -18, 2.4, 6.5, W, -0.2).ell(-2, -8, 2, 4, S).ell(2, -8, 2, 4, S);
        p.ell(0, -13, 1.3, 7, INK).line(INK, 1, 0, -20, -3, -24).line(INK, 1, 0, -20, 3, -24);
      } else if (f === 'bird0' || f === 'bird1') {
        const up = f === 'bird0' ? -22 : -4;                       // folded paper: flat planes, one shaded
        p.poly(S, -11, -14, -3, -10, -12, -7).poly(W, -6, -11, 6, -16, 11, -13, 5, -8, -4, -8);
        p.poly(up < -10 ? W : S, -4, -11, 4, -13, -3, up);
        p.rect(7, -14, 1, 1, INK);
      } else if (f === 'stem') p.line('#3f9d4b', 2, 0, 0, -1, -8, 0, -15).ell(-4, -5, 3.5, 1.8, '#6fd06a', 0.5).ell(4, -7, 3.5, 1.8, '#6fd06a', -0.5);
      else if (f === 'petals') for (let i = 0; i < 5; i++) p.ell(5.2 * Math.sin(i * 1.257), -13 - 5.2 * Math.cos(i * 1.257), 3.8, 3.8, i % 2 ? W : S);
      else if (f === 'eye') p.ell(0, -13, 3, 3, '#ffd23f').ell(-1, -14, 1, 1, '#fff6c0');
      else p.rect(-1.5, -15, 3, 5, W);
    });

  /** One tween drives a whole little show; everything it made goes with it. */
  function show(sc, ms, parts, step, delay = 0) {
    const o = { t: 0 };
    sc.tweens.add({ targets: o, t: 1, duration: ms, delay,
      onUpdate: () => { if (parts[0].scene) step(o.t); },
      onComplete: () => parts.forEach(p => p.destroy()) });
  }

  /** Where little things that fall come to rest. */
  const floorUnder = (sc, x, y) => { let f = y; while (f < y + 160 && !tileAt(sc, x, f)) f += 4; return Math.max(y, f - 1); };

  /** Wet colour bursting out of (x, y): blots that spread, drops that fly. */
  function splash(sc, x, y, col, size = 1, n = 8) {
    const key = joySheet(sc), real = sc.textures.exists('splat'), v = [], blots = [], drops = [];
    for (let i = 0; i < Math.max(1, Math.round(size * 1.6)); i++) {
      const r = i ? 13 * size : 0, a = i * 2.4 + rnd(0, 1), k = real ? sc.textures.get('splat').frameTotal - 1 : 1;
      blots.push(sc.add.image(x + r * Math.cos(a), y + r * Math.sin(a), real ? 'splat' : key, real ? i % Math.max(1, k) : 'splat')
        .setTint(col).setDepth(18).setScale(0.3).setAngle(Phaser.Math.Between(0, 3) * 90));
    }
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (i + rnd(0.1, 0.9)) / n, s = rnd(70, 150) * Math.sqrt(size);
      v.push([Math.cos(a) * s, Math.sin(a) * s]);
      drops.push(sc.add.image(x, y, key, 'dot').setTint(col).setDepth(20).setScale(rnd(0.5, 1.15)));
    }
    const top = Math.min(1.25, 0.55 + 0.5 * size);
    const floor = floorUnder(sc, x, y);
    show(sc, 560, [...blots, ...drops], t => {
      for (const b of blots) b.setScale(top * Math.min(1, 0.3 + t * 5)).setAlpha(Math.min(1, 2.2 - 2.2 * t));
      drops.forEach((p, i) => p.setPosition(x + v[i][0] * t * 0.56, Math.min(y + v[i][1] * t * 0.56 + 110 * t * t, floor)).setAlpha(Math.min(1, 3 - 3 * t)));
    });
  }

  /** kind: butterfly | flower (y = the floor) | bird | confetti */
  function joy(sc, x, y, kind, o = {}) {
    const key = joySheet(sc), col = o.color || color(sc), size = o.size || 1;
    if (!o.dry) splash(sc, x, y - (kind === 'flower' ? 10 : 0), col, size);
    const add = f => sc.add.image(x, y, key, f).setDepth(19);
    if (kind === 'butterfly') {
      const b = add('fly0').setTint(col), side = Math.random() < 0.5 ? -1 : 1, k = rnd(0, 6);
      show(sc, 2200, [b], t => b.setFrame(Math.floor(t * 24) % 2 ? 'fly1' : 'fly0').setScale(Math.min(1, 0.2 + t * 7))
        .setPosition(x + 18 * Math.sin(t * 10 + k) - 18 * Math.sin(k) + side * 46 * t, y - 8 - 115 * t - 5 * Math.sin(t * 23)).setAlpha(Math.min(1, 5 - 5 * t)), o.delay);
    } else if (kind === 'bird') {
      const away = sc.player && sc.player.x > x ? -1 : 1, b = add('bird0').setTint(Phaser.Display.Color.GetColor(...mix(col))).setFlipX(away < 0);
      show(sc, 1700, [b], t => b.setFrame(Math.floor(t * 17) % 2 ? 'bird1' : 'bird0').setScale(Math.min(1.25, 0.3 + t * 8))
        .setPosition(x + away * (30 * t + 210 * t * t), y - 130 * t * (1.5 - t) + 4 * Math.sin(t * 26)).setAlpha(Math.min(1, 5 - 5 * t)), o.delay);
    } else if (kind === 'flower') {
      const stem = add('stem').setOrigin(0.5, 1), head = add('petals').setTint(col), eye = add('eye');
      show(sc, 2600, [stem, head, eye], t => {
        const g = Math.min(1, t * 6), k = 1 + 2.7 * (g - 1) ** 3 + 1.7 * (g - 1) ** 2, sway = 1.6 * Math.sin(t * 14);
        stem.setScale(1, k).setAngle(sway);
        for (const p of [head, eye]) p.setPosition(x + sway / 2, y - 16 * k).setScale(Math.max(0.01, k)).setAlpha(Math.min(1, 6 - 6 * t));
        head.setAngle(40 * t); stem.setAlpha(head.alpha);
      }, o.delay);
    } else {
      const n = Math.round(14 * size), v = Array.from({ length: n }, () => [rnd(-85, 85) * size, rnd(-190, -70), rnd(0, 6)]);
      const floor = floorUnder(sc, x, y), bits = v.map((_, i) => add('bit').setTint(i % 3 ? PARTY[i % PARTY.length] : col).setDepth(20));
      show(sc, 1300, bits, t => bits.forEach((b, i) => b.setAngle(t * 700 + i * 40).setAlpha(Math.min(1, 4 - 4 * t))
        .setPosition(x + v[i][0] * Math.sqrt(t) + 4 * Math.sin(t * 18 + v[i][2]), Math.min(floor, y + v[i][1] * t + 210 * t * t))), o.delay);
    }
  }
  const mix = col => { const c = Phaser.Display.Color.IntegerToRGB(col); return [c.r, c.g, c.b].map(v => Math.round(v * 0.45 + 140)); };
  GAME.foeJoy = joy;

  // ===========================================================================
  // The base of everything in scene.enemies.
  // ===========================================================================
  class Thing {
    constructor(scene, sprite) {
      this.scene = scene; this.sprite = sprite;
      this.state = 'idle'; this.now = this.since = clockOf(scene);
      this.danger = true;               // touching it hurts right now
      this.ghost = false;               // can't be touched or painted right now
      this.nearSince = 0;               // the friend steps in after a while
      this.dir = 1;
      this.fling = 0;
    }

    get alive() { return this.state !== 'dead'; }
    get solid() { return this.alive && !this.ghost; }
    get harmful() { return this.solid && this.danger; }
    get stompable() { return true; }
    get age() { return this.now - this.since; }

    to(state) { this.state = state; this.since = this.now; }

    /** [width, height] around the sprite's origin; bodies measure themselves. */
    bounds() {
      const s = this.sprite, b = s.body;
      if (b) return rect(b.x, b.y, b.width, b.height);
      const [w, h, up = 0] = this.box;
      return rect(s.x - w / 2, s.y - up - (this.stands ? h : h / 2), w, h);
    }

    update(time, player) {
      const now = tick(this.scene, time), dt = Math.min(50, now - this.now) / 1000;
      this.now = now;
      if (!this.alive) return;
      const s = this.sprite, dx = player.x - s.x, dy = player.y - s.y;
      if (this.sleeps) {
        if (Math.abs(dx) > F.sleep) { this.doze(true); return; }
        if (this.asleep) this.doze(false);
        if (s.y > this.scene.levelH + 40) { this.remove(); return; }
        this.nearSince = Math.abs(dx) < 100 && Math.abs(dy) < 60 && this.harmful ? this.nearSince || time : 0;
      }
      if (this.fling) {                 // a high bounce for whoever landed on it
        const b = player.body;
        if (b && b.velocity.y < 0 && b.velocity.y > -this.fling) b.setVelocityY(-this.fling);
        this.fling = 0;
      }
      this.think(dt, dx, dy, player);
    }

    doze(on) {
      if (this.asleep === on) return;
      const b = this.sprite.body;
      this.asleep = on; this.nearSince = 0;
      if (b) { b.setVelocity(0, 0); b.enable = !on; }
      if (this.sprite.anims) this.sprite.anims[on ? 'pause' : 'resume']();
    }

    pose(i) { const s = this.sprite; if (s.anims) s.anims.stop(); s.setFrame(Math.min(i, this.art.n - 1)); }
    walk(rate = 1) { this.sprite.play(this.art.key + '-walk', true); this.sprite.anims.timeScale = rate; }

    /** Out of the world without a party (fell in a pit, its boss is gone). */
    remove() {
      if (this.state === 'dead') return;
      this.state = 'dead'; this.nearSince = 0;
      if (this.collider) this.collider.destroy();
      this.sprite.destroy();
    }
  }

  /** An enemy with a sheet of its own. o.fit: share of the drawn figure that
   *  counts, o.w / o.h: the sizes it may have whatever the drawing. */
  class Foe extends Thing {
    constructor(scene, x, y, key, o) {
      const a = art(scene, key), f = a.boxes[0], m = a.meta.body;
      const w = Math.round(clamp(m ? m[0] : f.w * o.fit[0], ...o.w)), h = Math.round(clamp(m ? m[1] : f.h * o.fit[1], ...o.h));
      const s = o.body ? scene.physics.add.sprite(x, y, a.key, 0) : scene.add.sprite(x, y, a.key, 0);
      super(scene, s);
      this.art = a; this.sleeps = true; this.stands = !o.flies;
      this.x0 = x; this.y0 = y;
      s.setOrigin(0.5, o.flies ? (f.y0 + f.y1) / 2 / a.fh : 1).setDepth(10);
      this.box = [w, h];
      this.happy = o.joy; this.reward = o.reward === undefined ? 1 : o.reward;
      if (o.body) {
        s.body.setSize(w, h, false).setOffset(Math.round((a.fw - w) / 2), a.fh - h);
        s.body.setMaxVelocityY(GAME.WORLD.maxFall);
        s.body.updateFromGameObject();
        this.collider = scene.physics.add.collider(s, scene.layer);
      }
    }

    /** Turn round before a wall or the end of the ground. */
    blockedAhead(dir = this.dir, more = 2) {
      const b = this.sprite.body, x = this.sprite.x + dir * (b.width / 2 + more);
      return wallAt(this.scene, x, b.bottom - 8) || !tileAt(this.scene, x, b.bottom + 3);
    }

    warn(ms) {
      this.to('windup');
      GAME.enemyAlert(this, ms, this.sprite.y - this.bounds().y + 18);
    }

    patrol(speed) {
      const b = this.sprite.body;
      if (b.blocked.down && this.blockedAhead()) this.dir *= -1;
      if (b.blocked.left) this.dir = 1; else if (b.blocked.right) this.dir = -1;
      b.setVelocityX(this.dir * speed);
    }

    hit(dir, how) {
      if (this.alive) this.defeat(dir);
    }

    defeat() {
      if (!this.alive) return;
      const sc = this.scene, s = this.sprite, b = this.bounds();
      this.state = 'dead'; this.nearSince = 0;
      if (s.body) s.body.enable = false;
      if (this.collider) this.collider.destroy();
      sfx('foe');
      joy(sc, s.x, this.happy === 'flower' ? b.bottom : b.centerY, this.happy, { size: Math.max(1, b.height / 30) });
      if (Math.random() < this.reward) sc.dropReward(s.x, b.centerY);
      if (s.anims) s.anims.stop();
      s.setTintFill(color(sc));                      // painted all over, then it lets go
      sc.tweens.add({ targets: s, scaleX: s.scaleX * 1.35, scaleY: 0.05, alpha: 0.4, duration: 170, ease: 'Quad.easeIn', onComplete: () => s.destroy() });
    }
  }

  // ===========================================================================
  // H  Manchita: a blot. Wanders; crouches for a good while, then hops.
  // ===========================================================================
  class Manchita extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'manchita', { body: true, fit: [0.72, 0.84], w: [16, 26], h: [24, 26], joy: 'butterfly', reward: 0.5 });
      this.dir = Math.random() < 0.5 ? -1 : 1;
      this.next = this.now + 900;
      this.to('walk'); this.walk();
    }
    think(dt, dx, dy) {
      const C = F.H, s = this.sprite, b = s.body, near = Math.abs(dx) < C.sight && Math.abs(dy) < 52;
      if (this.state === 'walk') {
        if (near && Math.abs(dx) > 6) {
          this.dir = Math.sign(dx);
          b.setVelocityX(this.blockedAhead() ? 0 : this.dir * C.walk);
          if (this.now > this.next && b.blocked.down) { this.pose(4); b.setVelocityX(0); this.warn(C.windupMs); }
        } else this.patrol(C.walk);
      } else if (this.state === 'windup') {
        s.setScale(1 + 0.05 * Math.sin(this.age / 38), 1);
        if (this.age < C.windupMs) return;
        s.setScale(1);
        // Never off its ledge: with no floor where it would land, it hops in place.
        const land = s.x + this.dir * (C.hopX * 2 * C.hopY / this.scene.physics.world.gravity.y + b.width / 2);
        const safe = tileAt(this.scene, land, b.bottom + 3) && tileAt(this.scene, (land + s.x) / 2, b.bottom + 3);
        this.vx = safe ? this.dir * C.hopX : 0;
        b.setVelocityY(-C.hopY);
        this.pose(5); this.to('hop');
      } else if (this.state === 'hop') {
        b.setVelocityX(this.vx);
        if (this.age > 90 && b.blocked.down) {
          b.setVelocityX(0); this.pose(4); this.danger = false; this.to('rest');
          splash(this.scene, s.x, s.y - 3, 0x4a478f, 0.5, 4);
        }
      } else {
        b.setVelocityX(0);
        if (this.age > C.restMs) { this.danger = true; this.next = this.now + C.everyMs; this.walk(); this.to('walk'); }
      }
      s.setFlipX(this.dir < 0);
    }
  }

  // ===========================================================================
  // Y  Sacapuntín: backs up, charges in a straight line, ends up seeing stars.
  // ===========================================================================
  class Sacapuntin extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'sacapuntin', { body: true, fit: [0.74, 0.84], w: [20, 32], h: [18, 30], joy: 'confetti' });
      this.dir = Math.random() < 0.5 ? -1 : 1;
      this.next = this.now + 700;
      this.to('patrol'); this.walk(0.6);
    }
    think(dt, dx, dy) {
      const C = F.Y, s = this.sprite, b = s.body, sc = this.scene;
      if (this.state === 'patrol') {
        this.patrol(C.walk);
        if (this.now > this.next && Math.abs(dx) < C.sight && Math.abs(dy) < 40 && b.blocked.down) {
          this.dir = Math.sign(dx) || this.dir;
          this.pose(4); this.warn(C.windupMs);
        }
      } else if (this.state === 'windup') {
        const k = this.age / C.windupMs;
        b.setVelocityX(this.blockedAhead(-this.dir) ? 0 : -this.dir * 16);
        s.setAngle(-this.dir * 9 * k + 2 * Math.sin(this.age / 25) * k);
        if (k < 1) return;
        s.setAngle(0); this.walk(2.2); this.to('charge');
        sc.fx.say(s.x, b.y - 6, '¡RRRRAS!');
      } else if (this.state === 'charge') {
        b.setVelocityX(this.dir * C.charge);
        const wall = this.dir > 0 ? b.blocked.right : b.blocked.left;
        if (wall) {
          b.setVelocity(-this.dir * 75, -190);
          sc.fx.say(s.x, b.y - 6, '¡BONK!');
          sfx('bounce');
          this.daze(C.bonkMs);
        } else if (this.blockedAhead() || this.age > C.chargeMs) this.daze(C.dizzyMs);
      } else {                                        // dizzy: harmless, waiting to be painted
        b.setVelocityX(this.blockedAhead(Math.sign(b.velocity.x) || 1) ? 0 : b.velocity.x * 0.93);
        s.setAngle(7 * Math.sin(this.age / 130));
        if (this.now > this.star) { this.star = this.now + 240; sc.fx.sparkles(s.x + 9 * Math.sin(this.age / 90), b.y - 4, 0xffe27a, 1); }
        if (this.age > this.dazeMs) {
          s.setAngle(0); this.danger = true; this.next = this.now + C.everyMs; this.walk(0.6); this.to('patrol');
        }
      }
      s.setFlipX(this.dir < 0);
    }
    daze(ms) { this.dazeMs = ms; this.star = 0; this.danger = false; this.pose(5); this.to('dizzy'); }
  }

  /** Throw from (x, y) to land on (tx, ty) after ms, peaking `arc` above the
   *  higher end but never above the screen: a child can follow it all the way.
   *  Returns [vx, vy, gravity]. */
  function lob(sc, x, y, tx, ty, ms, arc) {
    const t = ms / 1000, room = Math.min(y, ty) - sc.cameras.main.scrollY - 14;
    const up = Math.max(0, y - ty) + Math.max(8, Math.min(arc, room)), down = ty - y + up;
    const g = ((Math.sqrt(2 * up) + Math.sqrt(2 * down)) / t) ** 2;
    return [(tx - x) / t, -Math.sqrt(2 * g * up), g];
  }

  // ===========================================================================
  // N  Tintero: never moves; swells up and lobs a slow ball of ink. Paint the
  // ball and it goes back in your colour.
  // ===========================================================================
  class InkBall extends Thing {
    /** o: {owner, to: {x, y}, ms, arc, float, key, frame, box} -- float: straight, for the sea. */
    constructor(sc, x, y, o) {
      const s = sc.add.image(x, y, o.key || ballSheet(sc), o.frame || 'ink').setDepth(13);
      super(sc, s);
      this.owner = o.owner; this.box = o.box || [15, 15];
      this.x0 = x; this.y0 = y; this.o = o; this.trail = 0;
      const ms = this.ms = o.ms || 1400;
      if (o.float) {
        const d = Math.hypot(o.to.x - x, o.to.y - y) || 1;
        this.v = [(o.to.x - x) / d * F.ball.swim, (o.to.y - y) / d * F.ball.swim, 0];
      } else {
        this.v = lob(sc, x, y, o.to.x, o.to.y, ms, o.arc);
      }
      this.to('fly');
      sc.enemies.push(this);
      sfx('ink');
    }
    think(dt) {
      const sc = this.scene, s = this.sprite;
      if (this.state === 'fly') {
        const t = this.age / 1000, [vx, vy, g] = this.v;
        s.setPosition(this.x0 + vx * t, this.y0 + vy * t + g * t * t / 2 + (g ? 0 : 5 * Math.sin(this.age / 160)));
        s.setAngle(this.age * 0.2).setScale(1 + 0.08 * Math.sin(this.age / 60));
        if (this.age > 200 && (g ? vy + g * t > 0 && tileAt(sc, s.x, s.y + 6) : wallAt(sc, s.x, s.y)) ||
            this.age > (g ? this.ms + 1500 : F.ball.lifeMs)) this.plop();
        return;
      }
      // On its way back, chasing whoever threw it (or anyone in front).
      if (this.now > this.trail) { this.trail = this.now + 55; sc.fx.sparkles(s.x, s.y, color(sc), 1); }
      const t = this.mark && this.mark.alive ? this.mark : this.mark = this.nearest();
      if (t) {
        const b = t.bounds(), a = Math.atan2(b.centerY - s.y, b.centerX - s.x);
        this.vx = Math.cos(a) * F.ball.back; this.vy = Math.sin(a) * F.ball.back;
      }
      s.x += this.vx * dt; s.y += this.vy * dt; s.angle += 900 * dt;
      const me = this.bounds();
      for (const e of sc.enemies) {
        if (e === this || !e.solid || e.boss || !over(me, e.bounds())) continue;
        if (e.inkBack) e.inkBack(Math.sign(this.vx) || 1); else e.hit(Math.sign(this.vx) || 1, 'splat');
        this.plop(color(sc)); return;
      }
      if (this.age > 1600 || wallAt(sc, s.x, s.y)) this.plop(color(sc));
    }
    nearest() {
      const s = this.sprite;
      let best = null, bd = 260;
      for (const e of this.scene.enemies) {
        if (e === this || !e.solid || e.boss || e instanceof InkBall || (e.sprite.x - s.x) * this.dir < -10) continue;
        const d = Math.hypot(e.sprite.x - s.x, e.sprite.y - s.y);
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }
    hit(dir, how) {
      if (!this.alive || this.state === 'back') return;
      const sc = this.scene;
      sfx('ink', { n: 4 });
      this.dir = dir; this.vx = dir * F.ball.back; this.vy = -40;
      this.mark = this.owner && this.owner.alive ? this.owner : null;
      this.danger = false; this.ghost = true;         // it's yours now
      this.sprite.setTexture(ballSheet(sc), 'mine').setTint(color(sc)).setScale(1.15);
      sc.fx.hit(this.sprite.x, this.sprite.y);
      this.trail = 0; this.to('back');
    }
    plop(col) {
      if (!this.alive) return;
      splash(this.scene, this.sprite.x, this.sprite.y, col || this.o.color || 0x4a478f, 0.7, 5);
      this.remove();
    }
    defeat() { if (this.alive) { joy(this.scene, this.sprite.x, this.sprite.y, 'confetti', { size: 0.6 }); this.remove(); } }
  }
  const ballSheet = sc => bake(sc, 'foe-ball', 20, 20, ['ink', 'mine'], (p, f) => {
    const [a, b, c] = f === 'ink' ? ['#3b3a78', '#6462b8', '#c9ccff'] : ['#dcdcec', '#ffffff', '#ffffff'];
    p.ell(0, -9, 7.5, 7.5, a).ell(-1, -10, 5.5, 5.5, b).ell(-3, -12, 2, 2, c).ell(5, -3, 2.5, 2.5, a).ell(-6, -4, 2, 2, a);
  });

  class Tintero extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'tintero', { fit: [0.8, 0.85], w: [20, 34], h: [24, 40], joy: 'flower' });
      this.next = this.now + 700;
    }
    think(dt, dx, dy) {
      const C = F.N, s = this.sprite, sc = this.scene;
      const near = Math.abs(dx) < C.sight && Math.abs(dy) < 130;
      if (this.state === 'idle') {
        this.pose(0);
        s.setScale(1, 1 + 0.025 * Math.sin(this.now / 260));
        if (near) this.dir = Math.sign(dx) || 1;
        if (near && this.now > this.next && !(this.ball && this.ball.alive)) { this.pose(1); this.warn(C.windupMs); }
      } else if (this.state === 'windup') {
        const k = this.age / C.windupMs, w = 0.03 * Math.sin(this.age / 30) * k;
        s.setScale(1 + 0.14 * k + w, 1 - 0.1 * k - w);                       // filling up
        if (k < 1) return;
        s.setScale(0.88, 1.16); this.pose(2);
        const b = this.bounds(), from = { x: s.x + this.dir * 8, y: b.y - 4 };
        const ms = clamp(Math.abs(dx) * 6.5, ...C.flightMs);
        // Aimed at where the kid is now: keep walking and it misses.
        this.ball = new InkBall(sc, from.x, from.y, { owner: this, to: { x: s.x + dx, y: s.y + dy - (sc.swim ? 24 : 0) }, ms, arc: C.arc, float: sc.swim });
        this.to('shot');
      } else if (this.age > 420) { s.setScale(1); this.next = this.now + C.everyMs; this.to('idle'); }
      s.setFlipX(this.dir < 0);
    }
  }

  // ===========================================================================
  // A  Avión de papel: flies its lane, level and steady. A trampoline.
  // ===========================================================================
  class Avion extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'avion', { flies: true, fit: [0.8, 0.7], w: [30, 44], h: [12, 18], joy: 'bird' });
      const C = F.A, half = this.box[0] / 2;
      const reach = d => { let n = 0; while (n < C.lane && !wallAt(sc, x + d * (n + half + 4), y)) n += 4; return n; };
      this.l = x - reach(-1); this.r = Math.max(this.l + 24, x + reach(1));
      this.dip = 0; this.dipV = 0; this.safeUntil = 0;
      this.walk();
    }
    get bouncy() { return 1.2; }              // for the scene: launch a bit harder; update() evens it out
    get bridge() { return true; }             // kids cross on it: friends leave it alone
    get grounded() { const p = this.scene.player; return !!p && p.body.blocked.down; }
    /** Bumping into it in mid-air is free: a missed landing is trouble enough.
     *  Only a kid on the ground gets a paper cut. */
    get harmful() { return this.solid && this.now > this.safeUntil && this.grounded; }
    /** To a kid in the air it reaches lower, so feet that come in a bit late
     *  still catch it. */
    bounds() {
      const r = super.bounds();
      if (!this.grounded) { r.y += 8; r.height += 4; }
      return r;
    }
    think(dt) {
      const s = this.sprite, w = this.r - this.l, d = (this.now * F.A.speed / 1000 + w / 2) % (2 * w);
      this.dir = d < w ? 1 : -1;
      this.dipV += (-150 * this.dip - 9 * this.dipV) * dt;
      this.dip += this.dipV * dt;
      s.setPosition(this.l + (d < w ? d : 2 * w - d), this.y0 + this.dip + 2 * Math.sin(this.now / 420));
      s.setFlipX(this.dir < 0).setAngle(this.dir * clamp(this.dipV * 0.08, -14, 14));
    }
    hit(dir, how) {
      if (how !== 'stomp') { super.hit(dir, how); return; }
      if (!this.alive) return;
      this.fling = F.A.bounce; this.safeUntil = this.now + 600; this.dipV = 190;
      sfx('bounce');
      this.scene.fx.sparkles(this.sprite.x, this.sprite.y - 6, 0xffffff, 6);
    }
  }

  // ===========================================================================
  // U  Chinche: slow, and nothing you'd want to land on.
  // ===========================================================================
  class Chinche extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'chinche', { body: true, fit: [0.8, 0.9], w: [18, 28], h: [24, 26], joy: 'flower', reward: 0.5 });
      this.dir = Math.random() < 0.5 ? -1 : 1;
      this.to('walk'); this.walk(0.8);
    }
    get stompable() { return false; }
    think() { this.patrol(F.U.walk); this.sprite.setFlipX(this.dir < 0); }
    hit(dir, how) { if (how === 'stomp') { sfx('spike'); return; } super.hit(dir, how); }
  }

  // ===========================================================================
  // E  Goma: an eraser. Big, slow, soft; wears away with every stroke.
  // ===========================================================================
  class Goma extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'goma', { body: true, fit: [0.78, 0.88], w: [34, 56], h: [30, 50], joy: 'confetti' });
      this.hp = F.E.hp; this.size = 1; this.safeUntil = 0; this.dir = Math.random() < 0.5 ? -1 : 1; this.crumb = 0;
      this.to('walk'); this.walk(0.7);
    }
    get bouncy() { return 1.2; }
    think(dt, dx, dy) {
      const C = F.E, s = this.sprite, b = s.body, near = Math.abs(dx) < 130 && Math.abs(dy) < 60;
      const goal = C.sizes[clamp(Math.ceil(this.hp) - 1, 0, 2)];
      this.size += (goal - this.size) * Math.min(1, dt * 9);
      let squash = 0;
      if (this.state === 'walk') {
        if (near && Math.abs(dx) > 10) { this.dir = Math.sign(dx); b.setVelocityX(this.blockedAhead() ? 0 : this.dir * C.chase); } else this.patrol(C.walk);
        squash = 0.03 * Math.sin(this.now / 150);
        if (this.now > this.crumb) { this.crumb = this.now + 520; crumbs(this.scene, s.x - this.dir * b.width / 2, s.y - 3, 2); }
      } else {
        const v = this.push * Math.max(0, 1 - this.age / 420);
        b.setVelocityX(v && this.blockedAhead(Math.sign(v)) ? 0 : v);
        squash = 0.22 * Math.exp(-this.age / 170) * Math.cos(this.age / 55);
        if (this.age > C.stunMs) { this.danger = true; this.walk(0.7); this.to('walk'); }
      }
      s.setScale(this.size * (1 + squash), this.size * (1 - squash)).setFlipX(this.dir < 0);
    }
    hit(dir, how) {
      if (!this.alive) return;
      const C = F.E, s = this.sprite, stomp = how === 'stomp';
      if (!stomp && this.now < this.safeUntil) return;       // a stroke and its splat count once
      this.safeUntil = this.now + 260;
      this.hp -= stomp ? C.stomp : 1;
      if (stomp) { this.fling = C.bounce; sfx('bounce'); }
      if (this.hp <= 0) { this.defeat(); return; }
      this.push = stomp ? 0 : dir * C.push;
      this.danger = false; this.pose(4); this.to('stun');
      crumbs(this.scene, s.x, s.y - 20, stomp ? 4 : 9);
      if (!stomp) { splash(this.scene, s.x - dir * 14, s.y - 22, color(this.scene), 0.9, 6); sfx('foe', { n: C.hp - this.hp }); }
      s.setTintFill(0xffffff);
      this.scene.time.delayedCall(80, () => { if (this.alive) s.clearTint(); });
    }
  }
  /** Eraser crumbs. */
  function crumbs(sc, x, y, n) {
    const key = joySheet(sc), v = [], bits = [];
    for (let i = 0; i < n; i++) { v.push([rnd(-40, 40), rnd(-90, -30)]); bits.push(sc.add.image(x, y, key, 'bit').setTint(i % 2 ? 0xffb3c4 : 0xfff0e0).setScale(0.8, 0.5).setDepth(11)); }
    show(sc, 480, bits, t => bits.forEach((b, i) => b.setPosition(x + v[i][0] * t, y + v[i][1] * t + 60 * t * t).setAngle(400 * t).setAlpha(Math.min(1, 3 - 3 * t))));
  }

  // ===========================================================================
  // O  Pez clip: a paper clip that thinks it's a fish.
  // ===========================================================================
  class PezClip extends Foe {
    constructor(sc, x, y) {
      super(sc, x, y, 'pezclip', { flies: true, fit: [0.8, 0.8], w: [24, 38], h: [14, 24], joy: 'butterfly', reward: 0.6 });
      this.dir = Math.random() < 0.5 ? -1 : 1;
      this.next = this.now + 900; this.y = y;
      this.to('swim'); this.walk();
    }
    think(dt, dx, dy) {
      const C = F.O, s = this.sprite, sc = this.scene, half = this.box[0] / 2 + 3;
      const shut = d => wallAt(sc, s.x + d * half, s.y);
      const kidY = dy - 26;                            // the kid's middle, not the feet
      if (this.state === 'swim') {
        if (shut(this.dir) || (s.x - this.x0) * this.dir > C.lane) this.dir *= -1;
        s.x += this.dir * C.speed * dt;
        this.y += clamp(this.y0 - this.y, -40 * dt, 40 * dt);
        s.setAngle(this.dir * 8 * Math.cos(this.now / 520));
        if (this.now > this.next && Math.hypot(dx, kidY) < C.sight) { this.dir = Math.sign(dx) || 1; this.warn(C.windupMs); this.walk(3); }
      } else if (this.state === 'windup') {
        s.setAngle(5 * Math.sin(this.age / 30));
        if (!shut(-this.dir)) s.x -= this.dir * 14 * dt;
        if (this.age < C.windupMs) return;
        const a = clamp(Math.atan2(kidY, Math.abs(dx)), -0.7, 0.7);
        this.v = [this.dir * Math.cos(a) * C.dart, Math.sin(a) * C.dart];
        s.setAngle(this.dir * a * 57);
        this.to('dart');
      } else {
        const k = 1 - 0.5 * this.age / C.dartMs, [vx, vy] = this.v;
        if (!shut(this.dir)) s.x += vx * k * dt;
        if (!wallAt(sc, s.x, this.y + Math.sign(vy) * 12)) this.y += vy * k * dt;
        if (this.age > C.dartMs) { this.next = this.now + C.everyMs; this.walk(); this.to('swim'); }
      }
      s.y = this.y + C.wave * Math.sin(this.now / 520);
      s.setFlipX(this.dir < 0);
    }
  }

  // ===========================================================================
  GAME.FOES = {
    H: (sc, x, y) => new Manchita(sc, x, y),
    Y: (sc, x, y) => new Sacapuntin(sc, x, y),
    J: (sc, x, y) => new GAME.Critter(sc, x, y, 'J'),
    F: (sc, x, y) => new GAME.Critter(sc, x, y, 'F'),
    N: (sc, x, y) => new Tintero(sc, x, y),
    A: (sc, x, y) => new Avion(sc, x, y),
    U: (sc, x, y) => new Chinche(sc, x, y),
    E: (sc, x, y) => new Goma(sc, x, y),
    O: (sc, x, y) => new PezClip(sc, x, y),
  };
  GAME.FoeKit = { Thing, InkBall, art, bake, joy, splash, crumbs, show, lob, sfx, color, tileAt, wallAt, rnd, clamp, rect, over, INK, PARTY };
})();

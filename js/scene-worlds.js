/* ---------------------------------------------------------------------------
 * The map is the book. Each world is a double page: a window onto its own
 * landscape, in pencil until its stages are painted. Every stage won spills
 * its colour around its medallion; when all are won the whole page is painted.
 *
 * Nothing is locked: these are small children sharing a phone. The next stage
 * only pulses. A tap on a medallion walks there; a second tap (or JUGAR) plays.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.WorldScene = class WorldScene extends Phaser.Scene {
  constructor() { super('worlds'); }

  init(data) {
    const P = GAME.progress, d = data || {};
    this.charId = d.characterId || P.kid() || GAME.CHARACTERS[0].id;
    this.last = GAME.STAGES.find((s) => s.id === (d.stageId || P.load().last)) || null;
    this.page = null; this.content = null; this.kid = null; this.walk = null; this.turning = false; this.album = null;
    this.nodes = []; this.sel = -1; this.auto = null; this.spilling = null; this.tabs = [];
  }

  create() {
    const U = GAME.UI, P = GAME.progress, char = GAME.byId(this.charId);
    // The spread: page left, top, half width, height.
    this.B = { x: 10, y: 8, w: 285, h: 280 };
    U.begin(this);
    U.music('map');
    U.desk(this).setDepth(-20);
    this.cover();
    this.bookmarks();
    this.swipe();

    const y = 329;
    const head = U.head(this, this.charId);
    const kids = U.button(this, 68, y, 126, 50, { label: 'Personajes', pic: head, picW: 30, sfx: 'back' }, () => U.go(this, 'select', {}, char.color));
    const album = U.button(this, 188, y, 102, 50, { label: 'Álbum', icon: 'album' }, () => this.openAlbum());
    this.albumButton = album;
    const T = P.totals();
    const tag = this.add.container(320, y - 1).setDepth(9);
    tag.add(U.panel(this, 0, 0, 144, 34, { seed: 41, r: 3, tone: 0xb98f58 }));
    tag.add(U.addIcon(this, -56, -1, 'page'));
    tag.add(U.text(this, -40, -1, T.pages + '/' + T.pageMax, { ox: 0 }));
    tag.add(U.addIcon(this, 16, -1, 'star'));
    tag.add(U.text(this, 32, -1, T.stars + '/' + T.starMax, { ox: 0 }));
    const sound = U.soundButton(this, 424, y, 10);
    this.go = U.button(this, 545, y, 172, 56, { label: '¡A pintar!', size: 27, icon: 'play', color: U.GO }, () => this.enter());
    U.arrive(this, [kids, album, tag, sound, this.go], { delay: 200 });
    this.news();

    // Open where the kid was. What they have just painted gets painted now.
    const next = P.next(this.last ? this.last.i : -1);
    const here = this.last || next || GAME.STAGES[0];
    const fresh = here.world.stages.filter((s) => P.sealed(s.id) && !P.seen('map-' + s.id));
    this.openAt(here.world, fresh);
    this.stand(here);
    fresh.forEach((s) => P.see('map-' + s.id));
    if (fresh.length) this.spill(here.world, fresh);
    // Then show the way: walk on, or turn the page, unless a finger decides first.
    if (this.last && P.sealed(this.last.id) && next && next !== this.last) {
      this.auto = this.time.delayedCall(fresh.length ? 2100 : 900, () => { this.auto = null; if (!this.album) this.choose(next.i, true); });
    }

    const kb = this.input.keyboard, S = GAME.STAGES, n = S.length, W = GAME.WORLDS;
    const key = (k, fn) => kb.on('keydown-' + k, () => { if (U.open(this) && !this.album) fn(); });
    key('LEFT', () => this.choose((this.sel - 1 + n) % n));
    key('RIGHT', () => this.choose((this.sel + 1) % n));
    key('UP', () => this.turnTo((W.indexOf(this.page) - 1 + W.length) % W.length));
    key('DOWN', () => this.turnTo((W.indexOf(this.page) + 1) % W.length));
    key('ENTER', () => this.enter());
    key('SPACE', () => this.enter());
    key('A', () => this.openAlbum());
    kb.on('keydown-ESC', () => { if (this.album) this.album.close(); else U.go(this, 'select', {}, char.color); });
  }

  // --- the book ---------------------------------------------------------------
  cover() {
    const U = GAME.UI, { x, y, w, h } = this.B;
    U.shape(this, 'ui-cover', 2 * w + 14, h + 14, { r: 7, wob: 0.5, seed: 2, shadow: 6,
      fill: (a, b, d) => (d > -2 ? 0xb14a58 : (a + b) % 7 === 0 || (a - b) % 7 === 0 ? 0x7a2737 : 0x8b2f41) });
    U.put(this, x + w, y + h / 2 + 1, 'ui-cover').setDepth(1);
    // The edges of all the other pages.
    const g = this.add.graphics().setDepth(1);
    for (let i = 4; i > 0; i--) g.fillStyle(i % 2 ? U.PAPER_LO : U.PAPER_MID).fillRect(x - i, y + i, 2 * w + 2 * i, h - i + 3);
    this.under = ['L', 'R'].map((f, i) => this.add.image(x + i * w, y, '__DEFAULT').setOrigin(0).setDepth(2));
    // Turning corners: big enough for a thumb, and they wave a little.
    this.corners = [-1, 1].map((d) => {
      const cx = d < 0 ? x + 24 : x + 2 * w - 24, c = this.add.container(cx, y + h - 26).setDepth(12);
      const pic = this.add.image(0, 0, this.corner()).setFlipX(d < 0);
      c.add([pic, U.addIcon(this, d * 2, 2, d < 0 ? 'prev' : 'next')]);
      U.zone(this, cx, y + h - 24, 60, 58, () => this.turnBy(d), { down: () => c.setScale(0.9), up: () => c.setScale(1) }).setDepth(13);
      this.tweens.add({ targets: c, x: cx + d * 3, duration: 640, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return c;
    });
  }
  corner() {
    const U = GAME.UI;
    return U.pixels(this, 'ui-corner', 48, 48, (put) => {
      for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) {
        const d = 40 - Math.hypot(47 - x, 47 - y) + (U.noise(x / 7, y / 7, 3) - 0.5) * 3;
        if (d < 0) continue;
        put(x, y, d < 2 ? U.INK : d < 5 ? U.light(U.GO, 0.45) : U.noise(x / 14, y / 2, 5) > 0.66 ? U.light(U.GO, 0.14) : U.GO);
      }
    });
  }

  /** Where a world's medallions go, in page pixels. Bosses end the path. */
  spots(w) {
    return { 1: [[285, 138]], 2: [[146, 124], [424, 134]], 3: [[92, 122], [214, 148], [420, 128]],
      4: [[72, 120], [202, 148], [352, 122], [494, 142]] }[w.stages.length] ||
      w.stages.map((_, i) => [70 + i * 430 / (w.stages.length - 1), 122 + (i % 2) * 24]);
  }

  /** The double page as one texture, painted wherever `done` stages are. */
  spread(world, done) {
    const U = GAME.UI, W = 2 * this.B.w, H = this.B.h, all = world && done.length === world.stages.length;
    const key = world ? 'ui-spread-' + world.id + '-' + done.map((s) => s.i).join('.') : 'ui-spread-blank';
    if (this.textures.exists(key)) return key;
    const X0 = 11, Y0 = 48, IW = W - 22, IH = H - Y0 - 9;                    // the picture on the page
    let px = null, sw = 0;
    if (world && this.textures.exists(world.id + '-far')) {
      const src = this.textures.get(world.id + '-far').getSourceImage(), th = world.thumb || [150, 120];
      const cv = document.createElement('canvas');
      cv.width = sw = IW + 2; cv.height = IH + 2;
      const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(src, -Math.max(0, Math.min(th[0], src.width - sw)), -Math.max(0, Math.min(th[1], src.height - IH - 2)));
      px = c.getImageData(0, 0, sw, IH + 2).data;
    }
    const grey = (i) => px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114;
    // Pale landscapes would vanish in pencil: stretch their greys first.
    let lo = 255, hi = 0;
    if (px) for (let i = 0; i < px.length; i += 4 * 37) { const v = grey(i); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const lum = (i) => (grey(i) - lo) / Math.max(60, hi - lo);
    const spots = world ? this.spots(world) : [], wash = U.colors();
    const blots = done.map((s) => spots[world.stages.indexOf(s)]);
    U.pixels(this, key, W, H, (put) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const gut = Math.abs(x - W / 2 + 0.5);
        let c = U.paperAt(x, y, 7);
        const ix = x - X0, iy = y - Y0;
        // The picture ends in an uneven brush edge, not in a frame.
        const rim = Math.min(ix, iy, IW - 1 - ix, IH - 1 - iy) - 7 * U.noise(x / 6, y / 6, 12);
        if (px && rim > 0) {
          const i = ((iy + 1) * sw + ix + 1) * 4;
          let far = -999;                                                       // how deep into painted ground
          if (all) far = 999;
          else for (const b of blots) far = Math.max(far, 112 - Math.hypot(x - b[0], (y - b[1]) * 1.05) + 34 * (U.noise(x / 17, y / 17, 9) - 0.5));
          if (far > 0) {
            c = px[i] << 16 | px[i + 1] << 8 | px[i + 2];
            // The last page is pencil by nature: the kids wash it in every colour.
            if (world.rainbow) c = U.mix(c, wash[U.clamp(Math.floor((ix * 0.8 + iy * 0.6 + 46 * U.noise(ix / 60, iy / 60, 8)) / 580 * wash.length), 0, wash.length - 1)], 0.42);
            if (far < 5) c = U.mix(c, U.light(world.color, 0.3), far < 2 ? 0.85 : 0.5);
          } else {
            const l = lum(i), line = Math.abs(lum(i + 4) - lum(i - 4)) + Math.abs(lum(i + sw * 4) - lum(i - sw * 4));
            let k = (1 - l) * 0.2 + Math.max(0, Math.min(1, line * 1.8 - 0.09)) * 0.6;
            if ((x + y) % 5 === 0 && l < 0.6) k += 0.16;
            if ((x - y + 600) % 5 === 0 && l < 0.33) k += 0.16;
            c = U.mix(c, 0x4d4f66, Math.min(0.85, Math.round(k * 14) / 14));
          }
          if (rim < 2) c = U.mix(c, U.PAPER, 0.5);
        }
        // Page thickness and the shadow of the fold.
        if (gut < 1) c = 0x9a7a52; else if (gut < 26) c = U.mix(c, 0x6b4a34, 0.42 * Math.pow(1 - gut / 26, 2));
        else if (gut > 60 && gut < 66) c = U.mix(c, 0xffffff, 0.1);
        const rimPage = Math.min(x, y, W - 1 - x, H - 1 - y);
        if (rimPage < 1) c = U.PAPER_LO;
        put(x, y, c);
      }
    });
    const t = this.textures.get(key);
    t.add('L', 0, 0, 0, W / 2, H);
    t.add('R', 0, W / 2, 0, W / 2, H);
    return key;
  }
  /** Draw the neighbouring pages while nobody is waiting for them. */
  ahead() {
    const W = GAME.WORLDS, n = W.length, i = W.indexOf(this.page);
    [1, -1].forEach((d, k) => this.time.delayedCall(900 + 500 * k, () => {
      const w = W[(i + d + n) % n];
      if (this.page === W[i] && !this.turning) this.spread(w, this.doneIn(w));
    }));
  }
  doneIn(w) { return w.stages.filter((s) => GAME.progress.sealed(s.id)); }

  bookmarks() {
    const U = GAME.UI, step = 40;
    this.tabs = GAME.WORLDS.map((w, i) => {
      const y = this.B.y + step * (i + 0.5), key = 'ui-tab-' + w.id;
      const cols = U.colors();
      U.shape(this, key, 74, 34, { r: 7, wob: 0.8, seed: i + 3, shadow: 3, fill: (a, b, d) => {
        const c = w.rainbow ? cols[U.clamp(Math.floor(b / 34 * cols.length), 0, cols.length - 1)] : w.color;
        return d > -2 ? (b < 17 ? U.light(c, 0.5) : U.dark(c, 0.2)) : U.noise(a / 16, b * 0.7, i) > 0.7 ? U.light(c, 0.15) : c;
      } });
      const c = this.add.container(0, y).setDepth(0);
      c.add(U.put(this, 0, 0, key));
      c.add(U.head(this, w.kid).setPosition(18, -1));
      if (GAME.progress.worldDone(w)) c.add(U.mini(this, 33, -12, 'star', true));
      U.zone(this, 614, y, 52, step, () => this.turnTo(i)).setDepth(14);
      return c;
    });
  }
  showTab() {
    const at = GAME.WORLDS.indexOf(this.page);
    this.tabs.forEach((c, i) => {
      this.tweens.killTweensOf(c);
      this.tweens.add({ targets: c, x: i === at ? 600 : 584, duration: 220, ease: 'Back.easeOut' });
    });
  }

  openAt(world, hidden = []) {
    this.page = world;
    const key = this.spread(world, this.doneIn(world).filter((s) => !hidden.includes(s)));
    this.under[0].setTexture(key, 'L'); this.under[1].setTexture(key, 'R');
    this.showTab();
    this.write(world, hidden);
    this.ahead();
  }

  /** Everything on the page that isn't print: names, path, medallions.
   *  `fresh`: already on the page, only these stages have just changed. */
  write(world, hidden, fresh) {
    const U = GAME.UI, P = GAME.progress, { x, y } = this.B;
    if (this.content) this.content.destroy();
    const box = this.content = this.add.container(x, y).setDepth(6);
    const name = U.text(this, 18, 8, world.name, { size: 27, ox: 0, oy: 0, color: this.doneIn(world).length ? U.dark(world.color, 0.42) : U.LEAD });
    const blurb = U.text(this, 303, 4, world.blurb || '', { size: 18, ox: 0, oy: 0, align: 'left', wrap: 256, gap: -1, color: 0x6a5748 });
    box.add([name, blurb]);

    const spots = this.spots(world), n = spots.length, g = this.add.graphics();
    box.add(g);
    const pts = [[14, spots[0][1] + 26], ...spots, [556, spots[n - 1][1] + 22]];
    this.path = new Phaser.Curves.Spline(pts.flat());
    const len = this.path.getLength(), count = Math.round(len / 9);
    this.path.getSpacedPoints(count).forEach((p, i) => {
      if (i % 2) return;
      g.fillStyle(U.INK).fillRect(Math.round(p.x) - 3, Math.round(p.y) - 2, 7, 5);
      g.fillStyle(U.PAPER_HI).fillRect(Math.round(p.x) - 2, Math.round(p.y) - 1, 5, 3);
    });

    const next = P.next(this.last ? this.last.i : -1);
    this.nodes = world.stages.map((s, i) => this.medallion(box, s, spots[i], P.sealed(s.id) && !hidden.includes(s), s === next, i, fresh));
    this.badge = this.add.container(0, 0).setVisible(false);
    this.badge.add([this.add.image(0, 0, this.disc('ui-badge', 14, U.GO, false)), U.addIcon(this, 1, 0, 'play')]);
    box.add(this.badge);
  }

  disc(key, r, color, pale) {
    const U = GAME.UI;
    U.shape(this, key, 2 * r, 2 * r, { sdf: (a, b) => Math.hypot(a - r, b - r) - r, wob: 0.7, lip: r > 20 ? 4 : 2, seed: r,
      lipColor: pale ? 0xb79d72 : U.dark(color, 0.45), shadow: 3,
      fill: (a, b, d) => (d > -4 ? (pale ? U.PAPER_LO : U.light(color, b < r ? 0.6 : 0.3)) : d > -5 ? U.dark(color, 0.3)
        : pale ? U.paperAt(a, b, 5) : U.noise(a / 14, b * 0.8, 3) > 0.68 ? U.light(color, 0.14) : color) });
    return key;
  }
  /** Bosses are a blot with eyes. Beaten, it wears the colour and smiles. */
  blot(world, done) {
    const U = GAME.UI, r = 25, key = 'ui-blot-' + (done ? world.id : 'ink');
    const c = done ? (world.rainbow ? 0xff7eb6 : world.color) : 0x443a63;
    const edge = (a, b) => { const q = Math.atan2(b - r, a - r); return Math.hypot(a - r, b - r) - r - 2.4 * Math.cos(q * 9) - 1.5 * Math.cos(q * 5 + 1); };
    U.shape(this, key, 2 * r, 2 * r, { sdf: edge, wob: 0.8, lip: 4, lipColor: U.dark(c, 0.5), seed: 6, shadow: 3, fill: (a, b, d) => {
      const x = a - r, y = b - r;
      for (const s of [-1, 1]) {
        const e = Math.hypot((x - s * 8) / 5.6, (y + 4) / 7);
        if (e < 1) return Math.hypot(x - s * 7, y + 3) < 2.8 ? U.INK : 0xffffff;
        if (e < 1.25) return U.dark(c, 0.45);
        if (!done && Math.abs(y + 13 + s * (x - s * 8) * 0.35) < 1.6 && Math.abs(x - s * 8) < 7) return U.INK;
      }
      const m = done ? Math.abs(Math.hypot(x, y - 5) - 7) < 1.2 && y > 8 : Math.abs(y - 11 + (Math.round(x) % 4 < 2 ? 1 : 0)) < 1.2 && Math.abs(x) < 8;
      if (m) return done ? U.INK : 0xffffff;
      return d > -3 && y < 0 ? U.light(c, 0.45) : c;
    } });
    return key;
  }

  medallion(box, s, [x, y], done, isNext, i, fresh) {
    const U = GAME.UI, P = GAME.progress, cols = U.colors(), color = s.world.rainbow ? cols[(s.i * 2 + 1) % cols.length] : s.world.color;
    const c = this.add.container(x, y);
    box.add(c);
    if (isNext) {
      const ring = this.add.graphics();
      ring.lineStyle(4, U.GOLD).strokeCircle(0, 0, 33);
      ring.lineStyle(2, U.INK).strokeCircle(0, 0, 36);
      c.add(ring);
      this.tweens.add({ targets: ring, scale: { from: 0.86, to: 1.22 }, alpha: { from: 1, to: 0 }, duration: 1100, repeat: -1, ease: 'Sine.easeOut' });
    }
    if (s.boss) c.add(U.put(this, 0, 0, this.blot(s.world, done)));
    else {
      c.add(U.put(this, 0, 0, this.disc('ui-disc-' + (done ? color : 'pale'), 23, done ? color : U.LEAD, !done)));
      c.add(U.text(this, 0, 0, String(s.i + 1), { size: 27, color: done ? 0xffffff : U.LEAD, stroke: done ? U.dark(color, 0.6) : undefined }));
    }
    // Name, and what has been found there.
    const label = U.text(this, 0, 0, s.name, { size: 18, wrap: 112, gap: -3, oy: 0 });
    const pad = U.hasFont() ? 0 : 4, th = label.height + pad + (s.boss ? 4 : 20), tag = this.add.container(0, 31);
    tag.add(U.panel(this, 0, th / 2 + 1, Math.max(76, label.width + 14), th, { seed: 50 + i, r: 3, shadow: 3 }));
    label.y = pad;
    tag.add(label);
    if (!s.boss) {
      const got = P.gems(s.id), ry = label.height + pad + 8;
      for (let k = 0; k < 3; k++) tag.add(U.mini(this, -28 + k * 14, ry, 'page', got.includes(k)));
      tag.add(U.mini(this, 24, ry, 'star', P.star(s.id)));
    }
    c.add(tag);
    if (!fresh) U.arrive(this, [c], { dy: 14, delay: 90 + i * 70 });
    else if (fresh.includes(s)) this.tweens.add({ targets: c, scaleX: { from: 1.35, to: 1 }, scaleY: { from: 0.7, to: 1 }, duration: 420, ease: 'Back.easeOut' });
    const h = 62 + th;
    const z = U.zone(this, 0, h / 2 - 32, 116, h, () => (this.sel === s.i && !this.walk ? this.enter() : this.choose(s.i)), { slop: 16 });
    c.add(z);
    return { s, c, x, y, box: tag };
  }

  // --- the kid ------------------------------------------------------------------
  /** Where on the path a stage is: the spline runs through its points evenly. */
  spotAt(i) { return (i + 1) / (this.nodes.length + 1); }
  place(u) {
    const p = this.path.getPoint(Phaser.Math.Clamp(u, 0, 1));
    this.kid.at = u;
    this.kid.setPosition(Math.round(this.B.x + p.x), Math.round(this.B.y + p.y - 15));
  }
  stand(s) {
    if (!this.kid) this.kid = GAME.UI.kid(this, 0, 0, this.charId).setDepth(8);
    this.place(this.spotAt(s.world.stages.indexOf(s)));
    this.mark(s.i);
  }
  mark(i) {
    const U = GAME.UI, node = this.nodes.find((n) => n.s.i === i);
    this.sel = i;
    if (!node || !this.badge) return;
    this.badge.setPosition(node.x + 25, node.y + 12).setVisible(true).setScale(0);
    this.tweens.killTweensOf(this.badge);
    this.tweens.add({ targets: this.badge, scale: 1, duration: 260, ease: 'Back.easeOut' });
    if (!this.pulsing && this.go) { this.pulsing = true; this.time.delayedCall(700, () => { if (this.go.active) U.pulse(this, this.go); }); }
  }
  /** Go and stand on a stage, turning pages if it's in another world. */
  choose(i, byItself) {
    const U = GAME.UI, s = GAME.STAGES[i];
    if (!byItself) { this.stopAuto(); U.sfx('tap'); }
    if (this.turning) return;
    if (s.world !== this.page) { this.turnTo(GAME.WORLDS.indexOf(s.world), s); return; }
    this.sel = i;
    this.badge.setVisible(false);
    this.walkTo(this.spotAt(s.world.stages.indexOf(s)), () => this.mark(i));
  }
  walkTo(u, done) {
    const from = this.kid.at, far = Math.abs(u - from) * this.path.getLength();
    if (this.walk) this.walk.remove();
    if (far < 2) { this.walk = null; done(); return; }
    this.kid.act('run').setFlipX(u < from);
    const o = { u: from };
    this.walk = this.tweens.add({ targets: o, u, duration: Math.max(260, far * 4.2), onUpdate: () => this.place(o.u), onComplete: () => {
      this.walk = null; this.place(u); this.kid.act('idle').setFlipX(false); done();
    } });
  }
  stopAuto() { if (this.auto) this.auto.remove(); this.auto = null; }

  enter() {
    const U = GAME.UI, P = GAME.progress, s = GAME.STAGES[this.sel];
    if (!U.open(this) || this.turning || this.album || !s) return;
    this.stopAuto();
    P.load().last = s.id; P.save();
    if (this.walk) { this.walk.remove(); this.walk = null; this.place(this.spotAt(s.world.stages.indexOf(s))); }
    U.sfx('goal');
    this.kid.act('jump', 2);
    this.tweens.add({ targets: this.kid, y: this.kid.y - 22, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
    U.burst(this, this.kid.x, this.kid.y, s.world.color, 14, 9);
    U.go(this, 'play', { characterId: this.charId, worldId: s.id }, s.world.color);
  }

  // --- turning pages --------------------------------------------------------------
  turnBy(d) { const n = GAME.WORLDS.length; this.turnTo((GAME.WORLDS.indexOf(this.page) + d + n) % n, null, d); }
  turnTo(i, stage, way) {
    const U = GAME.UI, world = GAME.WORLDS[i], from = GAME.WORLDS.indexOf(this.page);
    this.stopAuto();
    if (this.turning || world === this.page || this.album) return;
    if (this.spilling) this.spilling();
    this.turning = true;
    if (this.walk) { this.walk.remove(); this.walk = null; }
    const dir = way || Math.sign(i - from), old = this.under[0].texture.key, key = this.spread(world, this.doneIn(world));
    const { x, y, w } = this.B, spine = x + w, leaves = Math.min(3, way ? 1 : Math.abs(i - from)), blank = leaves > 1 ? this.spread(null, []) : key;
    this.tweens.add({ targets: [this.content, this.kid], alpha: 0, duration: 110 });
    this.page = world;
    this.showTab();
    // The half being uncovered already shows the new page.
    const front = dir > 0 ? 'R' : 'L', back = dir > 0 ? 'L' : 'R', half = (f) => (f === 'L' ? 0 : 1);
    this.time.delayedCall(90, () => this.under[half(front)].setTexture(key, front));
    for (let k = 0; k < leaves; k++) {
      const a = k ? blank : old, b = k === leaves - 1 ? key : blank, leaf = this.add.image(spine, y, a, front).setOrigin(dir > 0 ? 0 : 1, 0).setDepth(5 - k * 0.1);
      const o = { t: 0 };
      this.tweens.add({ targets: o, t: 1, duration: 430, delay: 90 + k * 110, ease: 'Sine.easeInOut',
        onStart: () => U.sfx('page', { n: k }),
        onUpdate: () => {
          const c = Math.cos(Math.PI * o.t), over = c < 0;
          if (over && leaf.frame.name !== back) leaf.setTexture(b, back).setOrigin(dir > 0 ? 1 : 0, 0).setDepth(5 + k * 0.1);
          leaf.scaleX = Math.max(0.01, Math.abs(c));
          leaf.scaleY = 1 + 0.035 * Math.sin(Math.PI * o.t); leaf.y = y - 5 * Math.sin(Math.PI * o.t);
          const v = Math.round(255 - 95 * Math.sin(Math.PI * o.t)); leaf.setTint(v << 16 | v << 8 | v);
        },
        onComplete: () => {
          if (k === leaves - 1) this.landed(world, dir, stage, key);
          leaf.destroy();
        } });
    }
  }
  landed(world, dir, stage, key) {
    const P = GAME.progress;
    this.under[0].setTexture(key, 'L'); this.under[1].setTexture(key, 'R');
    this.turning = false;
    this.write(world, []);
    this.ahead();
    this.doneIn(world).forEach((s) => P.see('map-' + s.id));
    const go = stage || world.stages.find((s) => !P.sealed(s.id)) || world.stages[0];
    this.kid.setAlpha(1);
    this.place(dir > 0 ? 0 : 1);
    this.choose(go.i, true);
  }

  /** Fresh paint: the colour spreads from the stage they have just won. */
  spill(world, fresh) {
    const U = GAME.UI, { x, y, w } = this.B, spots = this.spots(world), key = this.spread(world, this.doneIn(world));
    const over = ['L', 'R'].map((f, i) => this.add.image(x + i * w, y, key, f).setOrigin(0).setDepth(3));
    const g = this.make.graphics({ add: false }), mask = g.createGeometryMask(), o = { r: 0 };
    over.forEach((im) => im.setMask(mask));
    const at = fresh.map((s) => spots[world.stages.indexOf(s)]);
    const end = () => {
      if (!this.spilling) return;
      this.spilling = null;
      flow.remove();
      this.under[0].setTexture(key, 'L'); this.under[1].setTexture(key, 'R');
      over.forEach((im) => { im.clearMask(); im.destroy(); });
      g.destroy();
    };
    this.spilling = end;
    const flow = this.tweens.add({ targets: o, r: 1, duration: 1250, delay: 650, ease: 'Sine.easeInOut',
      onStart: () => { U.sfx('paint'); at.forEach((p) => U.burst(this, x + p[0], y + p[1], world.color, 16, 9)); },
      onUpdate: () => {
        g.clear().fillStyle(0xffffff);
        for (const [a, b] of at) for (let k = 0; k < 14; k++) {
          const q = k / 14 * Math.PI * 2, R = o.r * 430;
          g.fillCircle(x + a + Math.cos(q) * R * 0.55, y + b + Math.sin(q) * R * 0.5, R * (0.42 + 0.22 * U.hash(k, 3)));
        }
        for (const [a, b] of at) g.fillCircle(x + a, y + b, o.r * 330);
      },
      onComplete: () => {
        end();
        this.write(world, [], fresh);
        if (!this.walk) this.mark(this.sel);
        if (GAME.progress.worldDone(world)) { U.sfx('win'); U.burst(this, x + w, y + 120, U.colors(), 26, 9); }
      } });
  }

  /** A quick drag across the pages turns them, like a real book. */
  swipe() {
    let x0 = null, y0 = 0;
    this.input.on('pointerdown', (p) => { x0 = p.x; y0 = p.y; });
    this.input.on('pointerup', (p) => {
      if (x0 === null || !GAME.UI.open(this) || this.album) return;
      const dx = p.x - x0, dy = p.y - y0;
      x0 = null;
      if (y0 < this.B.y + this.B.h && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) this.turnBy(dx < 0 ? 1 : -1);
    });
  }

  // --- the album -------------------------------------------------------------------
  /** A gold dot on the album while there's a paint nobody has looked at. */
  news() {
    const P = GAME.progress, fresh = GAME.PAINTS.slice(1, P.paintsOpen()).some((c) => !P.seen('paint-' + c.id));
    if (this.dot) this.dot.destroy();
    this.dot = null;
    if (!fresh) return;
    this.dot = GAME.UI.mini(this, 44, -20, 'star', true);
    this.albumButton.add(this.dot);
    this.tweens.add({ targets: this.dot, y: -25, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }
  openAlbum() {
    if (!GAME.UI.open(this) || this.album || this.turning) return;
    this.stopAuto();
    this.album = new GAME.Album(this, this.charId, (world) => {
      this.album = null;
      this.news();
      if (world && world !== this.page) this.turnTo(GAME.WORLDS.indexOf(world));
    });
  }

  update(t) {
    if (this.album) this.album.update(t);
  }
};

/* ---------------------------------------------------------------------------
 * The album: every page found, and the paints they unlock.
 * ------------------------------------------------------------------------- */
GAME.Album = class Album {
  constructor(scene, charId, onClose) {
    const U = GAME.UI, P = GAME.progress, T = P.totals();
    Object.assign(this, { scene, charId, onClose, cells: [] });
    U.sfx('page');
    const box = this.box = scene.add.container(0, 0).setDepth(100);
    const dim = scene.add.rectangle(0, 0, 640, 360, 0x160c22, 0.72).setOrigin(0).setInteractive().setScrollFactor(0);
    U.tap(scene, dim, () => this.close());
    const sheet = this.sheet = scene.add.container(0, 0);
    box.add([dim, sheet]);
    const paper = U.panel(scene, 320, 181, 612, 338, { seed: 71, r: 6 }).setInteractive();       // taps on paper do nothing
    sheet.add(paper);
    const g = scene.add.graphics();
    for (let i = 0; i < 14; i++) g.fillStyle(0x6b4a34, 0.2 * (1 - i / 14)).fillRect(320 + i, 14, 1, 334).fillRect(319 - i, 14, 1, 334);
    sheet.add(g);

    // Left: pages, world by world.
    sheet.add(U.addIcon(scene, 40, 37, 'page'));
    sheet.add(U.text(scene, 60, 37, 'Páginas  ' + T.pages + ' de ' + T.pageMax, { size: 27, ox: 0 }));
    GAME.WORLDS.forEach((w, r) => {
      const y = 78 + r * 40, row = scene.add.container(0, y);
      const strip = U.panel(scene, 169, 0, 284, 36, { seed: 80 + r, r: 5, shadow: 0, tone: w.color });
      row.add([strip, U.head(scene, w.kid).setPosition(47, -1)]);
      w.stages.forEach((s, k) => {
        const x = 80 + k * 59;
        if (s.boss) { row.add(U.mini(scene, x + 20, 1, 'boss', P.sealed(s.id))); return; }
        const got = P.gems(s.id);
        for (let j = 0; j < 3; j++) row.add(U.mini(scene, x + j * 13, 1, 'page', got.includes(j)));
        row.add(U.mini(scene, x + 41, 1, 'star', P.star(s.id)));
      });
      row.add(U.zone(scene, 169, 0, 284, 40, () => this.close(w)));
      sheet.add(row);
    });

    // Right: the kid trying paints. Stains land on the page, under everything else.
    this.stains = scene.add.container(0, 0);
    this.kid = U.kid(scene, 376, 154, charId);
    sheet.add([this.stains, this.kid]);
    sheet.add(U.text(scene, 452, 37, 'Pinturas', { size: 27, ox: 0 }));
    this.name = U.text(scene, 452, 70, '', { size: 18, ox: 0, color: U.dark(GAME.byId(charId).color, 0.4) });
    const open = P.paintsOpen(), every = GAME.PAINT_EVERY, left = open * every - T.pages;
    sheet.add(this.name);
    sheet.add(U.text(scene, 452, 84, open >= GAME.PAINTS.length ? '¡Ya las tienes todas!'
      : (left === 1 ? 'Falta 1 página' : 'Faltan ' + left + ' páginas') + ' para la próxima pintura.', { size: 18, ox: 0, oy: 0, align: 'left', wrap: 140, color: U.LEAD }));
    this.sparks = scene.add.graphics();
    GAME.PAINTS.forEach((paint, i) => {
      const x = 362 + (i % 5) * 54, y = 210 + Math.floor(i / 5) * 72, ok = i < open;
      const c = scene.add.container(x, y);
      const slot = U.panel(scene, 0, 0, 48, 62, { seed: 90 + (i % 3), r: 6, shadow: 2, tone: ok ? undefined : 0x5b5a70 });
      const ring = scene.add.graphics();
      ring.lineStyle(3, U.GO).strokeRoundedRect(-25, -32, 50, 64, 8);
      const pic = U.paintSplat(scene, 0, ok ? 0 : -8, U.paintColors(paint, charId), ok ? 48 : 44, i % 3, { locked: !ok });
      c.add([slot, ring, pic]);
      if (!ok) {
        c.add(U.addIcon(scene, 0, -8, 'lock'));
        c.add(U.mini(scene, -10, 22, 'page', true));
        c.add(U.text(scene, -1, 22, String(i * every), { size: 18, ox: 0 }));
      } else if (i && !P.seen('paint-' + paint.id)) {
        const star = U.mini(scene, 17, -25, 'star', true);
        c.add(star);
        scene.tweens.add({ targets: star, scale: 1.4, duration: 360, yoyo: true, repeat: -1 });
        P.see('paint-' + paint.id);
      }
      c.w = 48; c.h = 62;
      c.press = () => {
        if (ok) this.use(paint, pic);
        else { U.sfx('back'); scene.tweens.add({ targets: c, x: { from: x - 3, to: x + 3 }, duration: 50, yoyo: true, repeat: 2, onComplete: () => { c.x = x; } }); }
      };
      c.add(U.zone(scene, 0, 0, 54, 70, c.press));
      this.cells.push({ c, paint, ring, x, y, glitter: ok && paint.glitter });
      sheet.add(c);
    });
    sheet.add(this.sparks);
    const shut = U.button(scene, 596, 38, 46, 42, { icon: 'close', color: U.RED, sfx: 'back' }, () => this.close());
    sheet.add(shut);
    this.focus = U.focus(scene, [...this.cells.map((q) => q.c), shut],
      { at: Math.max(0, this.cells.findIndex((q) => q.paint.id === P.paint().id)), when: () => !this.closing });
    U.pin(box);
    this.show();
    sheet.y = 60; sheet.alpha = 0;
    scene.tweens.add({ targets: sheet, y: 0, alpha: 1, duration: 280, ease: 'Back.easeOut' });
  }
  /** The chosen paint: ringed, named, and in a big blot behind the kid. */
  show() {
    const U = GAME.UI, now = this.now = GAME.progress.paint();
    this.cells.forEach((q) => q.ring.setVisible(q.paint.id === now.id));
    this.name.setText(now.name);
    if (this.blot) this.blot.destroy();
    this.blot = U.paintSplat(this.scene, 378, 121, U.paintColors(now, this.charId), 132, 1, { wash: 0.5 });
    this.sheet.addAt(this.blot, this.sheet.getIndex(this.stains) + 1);
  }
  use(paint, pic) {
    GAME.progress.setPaint(paint.id);
    GAME.UI.sfx('tap');
    this.scene.tweens.add({ targets: pic, scale: { from: 0.8, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    this.swing = { t0: null, hit: false };
  }
  /** The brush comes down: that paint, all over the page. */
  splash() {
    const U = GAME.UI, s = this.scene, colors = U.paintColors(GAME.progress.paint(), this.charId);
    U.sfx('star');
    this.show();
    s.tweens.add({ targets: this.blot, scale: { from: 0.35, to: 1 }, duration: 260, ease: 'Back.easeOut' });
    const tall = (this.kid.char.figure || [30, 66])[1];                // from the tip of the brush
    U.burst(s, Math.round(402 + tall * 0.33), Math.round(154 - tall * 0.45), colors, 14, 101);
    [[474, 154, 52], [534, 150, 76], [592, 118, 60], [352, 60, 56], [350, 178, 60], [440, 246, 72], [590, 246, 70], [508, 318, 76]].forEach(([x, y, size], i) => {
      const spot = U.splat(s, x, y, colors[i % colors.length], size, i % 3).setScale(0);
      this.stains.add(spot);
      s.tweens.add({ targets: spot, scale: 1, delay: 40 + 32 * i, duration: 150, ease: 'Back.easeOut' });
      s.tweens.add({ targets: spot, alpha: 0, delay: 1000 + 60 * i, duration: 420, onComplete: () => spot.destroy() });
    });
  }
  close(world) {
    if (this.closing || !GAME.UI.open(this.scene)) return;
    this.closing = true;
    this.focus.destroy();
    GAME.UI.sfx('back');
    this.scene.tweens.add({ targets: this.sheet, y: 60, alpha: 0, duration: 160, onComplete: () => { this.box.destroy(); this.onClose(world); } });
  }
  update(t) {
    if (this.closing) return;
    const w = this.swing, g = this.sparks.clear();
    if (w) {
      if (w.t0 === null) w.t0 = t;
      const e = t - w.t0;
      if (e > 200 && !w.hit) { w.hit = true; this.splash(); }
      if (e > 560) { this.swing = null; this.kid.act('idle'); }
      else this.kid.act('attack', e < 70 ? 0 : e < 200 ? 1 : e < 340 ? 2 : 3);
    }
    // Glitter: a few points of light, each blinking in its own time.
    const twinkle = (x, y, r, n, seed) => {
      for (let i = 0; i < n; i++) {
        const beat = t / 620 + i / n + seed * 0.37, turn = Math.floor(beat), k = Math.sin((beat - turn) * Math.PI);
        const a = GAME.UI.hash(turn, i, seed) * Math.PI * 2, d = r * Math.sqrt(GAME.UI.hash(turn, i, seed + 5));
        const px = Math.round(x + d * Math.cos(a)), py = Math.round(y + d * Math.sin(a)), arm = Math.round(k * 4);
        if (arm < 1) continue;
        g.fillStyle(0xfff6c9).fillRect(px - arm, py, arm * 2 + 1, 1).fillRect(px, py - arm, 1, arm * 2 + 1);
        g.fillStyle(0xffffff).fillRect(px - 1, py - 1, 3, 3);
      }
    };
    this.cells.forEach((q, i) => { if (q.glitter) twinkle(q.x, q.y, 14, 3, i); });
    if (this.now.glitter) twinkle(378, 121, 46, 6, 20);
  }
};

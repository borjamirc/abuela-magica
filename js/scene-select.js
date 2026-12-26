/* ---------------------------------------------------------------------------
 * Who paints today? The kids stand in the library at their real relative
 * sizes. A tap picks one and a tiny theatre shows what they can do, played by
 * their own sprites; a second tap, or the big button, goes in.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.SelectScene = class SelectScene extends Phaser.Scene {
  constructor() { super('select'); }

  create() {
    const U = GAME.UI, kids = GAME.CHARACTERS, n = kids.length, foot = 205;
    U.begin(this);
    U.music('title');
    U.library(this).setDepth(-10);
    this.index = -1;

    const title = this.add.container(320, 25).setDepth(5);
    title.add(U.panel(this, 0, 0, 264, 36, { seed: 21, r: 3 }));
    title.add(U.text(this, 0, -1, '¿Quién pinta hoy?', { size: 27 }));
    const home = U.button(this, 34, 27, 48, 42, { icon: 'home', color: 0x6a5a8c, sfx: 'back' }, () => U.go(this, 'title', {}, U.GOLD));
    const sound = U.soundButton(this, 606, 27, 10);

    U.panel(this, 320, 214, 624, 20, { kind: 'wood', r: 3, seed: 5 }).setDepth(1);
    // Side by side with the same air between them, whatever each one's width.
    const pics = kids.map((c) => U.portrait(this, 0, foot, c).setDepth(2));
    const air = (640 - pics.reduce((sum, p) => sum + p.width, 0)) / n;
    let left = 0;
    this.slots = kids.map((c, i) => {
      const img = pics[i], room = img.width + air, x = Math.round(left + room / 2);
      left += room;
      img.x = x;
      const splat = U.splat(this, x, foot - 62, c.color, 150, i % 3).setDepth(-1).setScale(0);
      const name = U.text(this, x, 213, c.name, { size: 18, color: 0xffe9c4, depth: 3 });
      U.zone(this, x, 134, Math.floor(room) - 1, 178, () => (this.index === i ? this.confirm() : this.select(i)));
      return { c, x, splat, img, name };
    });

    // The paper with the chosen kid's card.
    U.panel(this, 320, 292, 628, 118, { seed: 33 }).setDepth(4);
    this.demo = new GAME.PowerDemo(this, 17, 240, 214, 104);
    this.name = U.text(this, 246, 238, '', { size: 27, ox: 0, oy: 0, align: 'left', depth: 5 });
    this.brush = U.addIcon(this, 258, 278, 'brush').setDepth(5);
    this.power = U.text(this, 276, 269, '', { size: 18, ox: 0, oy: 0, align: 'left', depth: 5 });
    this.how = U.text(this, 246, 291, '', { size: 18, ox: 0, oy: 0, align: 'left', wrap: 212, depth: 5 });
    this.stars = [];
    this.go = U.button(this, 544, 312, 146, 62, { label: '¡Vamos!', size: 27, icon: 'play', color: U.GO }, () => this.confirm());

    U.arrive(this, [title, home, sound], { dy: -30, delay: 120 });
    U.arrive(this, this.slots.map((s) => s.img), { dy: 24, delay: 160, gap: 55 });
    const last = kids.findIndex((c) => c.id === GAME.progress.kid());
    this.time.delayedCall(620, () => { if (this.index < 0) this.select(Math.max(0, last), true); });
    this.time.delayedCall(1400, () => { if (this.go.active) U.pulse(this, this.go); });

    const kb = this.input.keyboard;
    const step = (d) => () => { if (U.open(this)) this.select((Math.max(0, this.index) + d + n) % n); };
    kb.on('keydown-LEFT', step(-1));
    kb.on('keydown-RIGHT', step(1));
    kb.on('keydown-SPACE', () => this.confirm());
    kb.on('keydown-ENTER', () => this.confirm());
    kb.on('keydown-ESC', () => U.go(this, 'title', {}, U.GOLD));
  }

  select(i, quiet) {
    const U = GAME.UI;
    if (this.index === i) return;
    this.index = i;
    if (!quiet) U.sfx('tap');
    this.slots.forEach((s, j) => {
      const on = i === j;
      this.tweens.killTweensOf([s.splat, s.img]);
      s.img.setAlpha(1);
      s.name.setColor(on ? '#ffffff' : '#c9a883');
      s.img.y = 205; s.img.setScale(1);
      if (!on) { this.tweens.add({ targets: s.splat, scale: 0, duration: 160 }); return; }
      this.tweens.add({ targets: s.splat, scale: 1, duration: 340, ease: 'Back.easeOut' });
      this.tweens.chain({ targets: s.img, tweens: [
        { scaleY: 0.92, scaleX: 1.06, duration: 70 },
        { y: 191, scaleY: 1.05, scaleX: 0.96, duration: 140, ease: 'Quad.easeOut' },
        { y: 205, scaleY: 1, scaleX: 1, duration: 150, ease: 'Quad.easeIn' },
        { scaleY: 0.96, scaleX: 1.03, duration: 60, yoyo: true },
      ] });
      U.burst(this, s.x, 200, s.c.color, 9, 3);
    });
    const c = this.slots[i].c, P = c.power || { name: '', how: '' };
    this.name.setText(c.name).setColor(U.css(U.dark(c.color, 0.38)));
    this.brush.setTint(U.light(c.color, 0.25));
    this.power.setText(P.name).setColor(U.css(U.dark(c.color, 0.5)));
    this.how.setText(P.how);
    this.demo.set(c);
    // Their own stars: the ones only their power reaches easily.
    this.stars.forEach((s) => s.destroy());
    const mine = GAME.STAGES.filter((s) => s.star === c.id);
    this.stars = mine.map((s, k) => U.addIcon(this, 544 + (k - (mine.length - 1) / 2) * 34, 257, GAME.progress.star(s.id) ? 'star' : 'nostar').setDepth(5));
    U.arrive(this, this.stars, { dy: 10, gap: 70 });
  }

  confirm() {
    const U = GAME.UI;
    if (!U.open(this) || this.index < 0) return;
    const s = this.slots[this.index];
    GAME.progress.setKid(s.c.id);
    U.sfx('win');
    this.tweens.killTweensOf(s.img);
    s.img.y = 205; s.img.setScale(1);
    this.tweens.add({ targets: s.img, y: 176, duration: 170, yoyo: true, ease: 'Quad.easeOut' });
    U.burst(this, s.x, 150, s.c.color, 14, 6);
    U.go(this, 'worlds', { characterId: s.c.id }, s.c.color);
  }

  update(t, delta) {
    this.demo.update(t, delta);
    // Whoever has a cloud hangs over the shelf instead of standing on it.
    for (const s of this.slots) if (GAME.UI.floats(s.c)) s.img.setOrigin(0.5, 1 + (5 + Math.round(2 * Math.sin(t / 420))) / s.img.height);
  }
};

/* ---------------------------------------------------------------------------
 * The little theatre: one looped scene per power, w x h, floor near the
 * bottom. Everything is a function of the time since the loop began.
 * ------------------------------------------------------------------------- */
GAME.PowerDemo = class PowerDemo {
  constructor(scene, x, y, w, h) {
    const U = GAME.UI;
    Object.assign(this, { scene, x, y, w, h, floor: h - 11, start: 0, fired: {} });
    const back = scene.add.graphics().setDepth(5).setScrollFactor(0);
    this.cam = 0;
    back.fillStyle(U.INK).fillRect(x - 3, y - 2, w + 6, h + 4).fillRect(x - 2, y - 3, w + 4, h + 6);
    this.box = scene.add.container(x, y).setDepth(6).setScrollFactor(0);
    const shape = scene.make.graphics({ add: false });
    shape.fillStyle(0xffffff).fillRect(x, y, w, h);
    this.box.setMask(shape.createGeometryMask());
    scene.events.once('shutdown', () => shape.destroy());
    this.far = null;
    this.g = scene.add.graphics();
    this.front = scene.add.graphics();
    this.kid = null;
    this.block = scene.textures.exists('cracked') ? scene.add.image(0, 0, 'cracked').setOrigin(0, 1) : null;
    this.box.add(this.block ? [this.g, this.block, this.front] : [this.g, this.front]);
    // Which button does it.
    this.keys = ['jump', 'brush'].map((name, i) => {
      const k = scene.add.container(0, y + 17).setDepth(7).setScrollFactor(0);
      const chip = scene.add.circle(0, 0, 14, U.INK, 0.72).setScrollFactor(0);
      k.add([chip, U.addIcon(scene, 0, 0, name)]);
      k.chip = chip;
      return k;
    });
    // By keyboard, the key hangs under the button it stands for.
    this.caps = [];
    const caps = () => {
      this.caps.forEach((c) => c.destroy());
      this.caps = GAME.Device.touch ? [] : this.keys.map((k, i) => {
        const cap = U.key(scene, 0, 30, ['jump', 'brush'][i]);
        k.add(U.pin(cap));
        return cap;
      });
      this.capsAt();
    };
    GAME.Device.on(scene, caps);
    caps();
  }

  set(c) {
    const s = this.scene, world = GAME.WORLDS.find((v) => v.kid === c.id) || GAME.WORLDS[0];
    if (this.far) this.far.destroy();
    if (this.kid) this.kid.destroy();
    this.char = c; this.color = c.color;
    const key = world.id + '-far', th = world.thumb || [300, 120];
    this.far = s.textures.exists(key) ? s.add.image(-th[0], -th[1] - 60, key).setOrigin(0) : s.add.rectangle(0, 0, this.w, this.h, GAME.UI.light(c.color, 0.5)).setOrigin(0);
    this.far.setScrollFactor(0);
    this.farY = this.far.y;
    this.box.addAt(this.far, 0);
    this.kid = GAME.UI.kid(s, 0, this.floor, c.id);
    this.box.addAt(this.kid, 2);
    this.start = null;
    const kind = (c.power && c.power.id) || 'double';
    if (this.umbrella) this.umbrella.destroy();
    this.umbrella = null;
    if (kind === 'glide' && GAME.HeroFx) {            // the very one she carries in the game
      this.umbrella = GAME.HeroFx.prototype.makeUmbrella.call({ scene: { char: c, textures: s.textures, add: s.add } }).setScrollFactor(0);
      this.box.addAt(this.umbrella, 3);
    }
    this.room = kind === 'glide' ? 34 : 4;
    this.play = this[kind] || this.double;
    this.keys[0].setVisible(!['wave', 'dash'].includes(kind));
    this.keys[1].setVisible(['wave', 'pound', 'dash'].includes(kind));
    // Top left, out of the way of where the jumps end (the baby is short).
    this.keys[0].x = this.x + 18;
    this.keys[1].x = kind === 'wave' ? this.x + this.w - 18 : this.x + (kind === 'dash' ? 18 : 50);
    this.cam = 0;
    this.capsAt();
  }
  /** A wide key next to the edge is nudged inwards. */
  capsAt() { this.caps.forEach((c, i) => { c.x = Math.max(0, this.x + 4 + c.w / 2 - this.keys[i].x); }); }

  update(t, delta) {
    if (!this.char) return;
    if (this.start === null || t - this.start > this.len) { this.start = t; this.fired = {}; this.trail = []; }
    this.g.clear(); this.front.clear();
    if (this.block) this.block.setVisible(false);
    if (this.umbrella) this.umbrella.setVisible(false);
    this.kid.setVisible(true).setFlipX(false);
    this.press = {};
    this.play(t - this.start);
    // Look up when they fly out of the frame.
    const want = this.kid.visible ? Math.max(0, (this.char.figure ? this.char.figure[1] : 60) + (this.room || 4) - this.kid.y) : 0;
    this.cam += (want - this.cam) * (1 - Math.exp(-(delta || 16) / 90));
    this.box.y = this.y + Math.round(this.cam);
    this.far.y = this.farY - Math.round(this.cam * 0.6);
    this.keys.forEach((k, i) => {
      const on = !!this.press[i ? 'brush' : 'jump'];
      k.setScale(on ? 1.2 : 1);
      k.chip.setFillStyle(on ? this.color : GAME.UI.INK, on ? 1 : 0.72);
    });
  }

  // --- pieces -----------------------------------------------------------------
  ground(x0 = 0, x1 = this.w, y = this.floor) {
    const U = GAME.UI, g = this.g, c = this.color;
    g.fillStyle(U.INK).fillRect(x0 - 1, y - 1, x1 - x0 + 2, this.h - y + 2);
    g.fillStyle(U.dark(c, 0.45)).fillRect(x0, y, x1 - x0, this.h - y);
    g.fillStyle(c).fillRect(x0, y, x1 - x0, 4);
    g.fillStyle(U.light(c, 0.5)).fillRect(x0, y, x1 - x0, 1);
    for (let x = x0 + 5; x < x1 - 3; x += 13) g.fillStyle(U.dark(c, 0.6)).fillRect(x, y + 7, 4, 2);
  }
  crack(x, y, t0, t) {                              // a cracked block, whole or in pieces
    const U = GAME.UI, g = this.front;
    const one = (px, py, s) => { g.fillStyle(U.INK).fillRect(px, py, s, s); g.fillStyle(0xd9b98a).fillRect(px + 1, py + 1, s - 2, s - 2); g.fillStyle(0xf3dfb8).fillRect(px + 1, py + 1, s - 2, 2); };
    if (t < t0) {
      if (this.block) { this.block.setPosition(x - 2, y).setVisible(true); return; }
      one(x, y - 28, 28);
      g.fillStyle(U.INK).fillRect(x + 13, y - 27, 2, 7).fillRect(x + 9, y - 20, 5, 2).fillRect(x + 8, y - 19, 2, 9).fillRect(x + 14, y - 20, 7, 2).fillRect(x + 20, y - 18, 2, 8);
      return;
    }
    const k = (t - t0) / 700;
    if (k < 1) for (let i = 0; i < 6; i++) one(Math.round(x + 10 + (i % 3 - 1) * (9 + 60 * k)), Math.round(y - 24 + (i > 2 ? 12 : 0) - 70 * k * (1 + (i % 2) * 0.5) + 190 * k * k), 9);
  }
  dots(from = 0) {                                   // where the jump went
    this.trail.forEach((p, i) => { if (i % 4 === 0 && i > from) this.g.fillStyle(0xffffff, 0.85).fillRect(p[0] - 1, p[1] - 1, 3, 3); });
  }
  flower(x, y, color) {                              // in pencil until it has a colour
    const U = GAME.UI, g = this.g;
    g.fillStyle(U.INK).fillRect(x - 1, y - 14, 3, 14);
    g.fillStyle(U.INK).fillRect(x - 6, y - 23, 13, 9).fillRect(x - 4, y - 25, 9, 13);
    g.fillStyle(color || 0xb9b5c4).fillRect(x - 5, y - 22, 11, 7).fillRect(x - 3, y - 24, 7, 11);
    g.fillStyle(color ? 0xfff0a8 : 0xe5e2ea).fillRect(x - 1, y - 20, 3, 3);
  }
  once(name, t, at, fn) { if (t >= at && !this.fired[name]) { this.fired[name] = true; fn(); } }
  puff(x, y, color = 0xffffff, n = 6) {
    const s = this.scene;
    for (let i = 0; i < n; i++) {
      const p = s.add.rectangle(x, y, 4, 4, color).setScrollFactor(0);
      this.box.add(p);
      s.tweens.add({ targets: p, x: x + (i - (n - 1) / 2) * 9, y: y - 5 - (i % 3) * 5, alpha: 0, duration: 340, onComplete: () => p.destroy() });
    }
  }
  at(x, y) { this.kid.setPosition(Math.round(x), Math.round(y)); if (this.kid.doing === null) this.trail.push([Math.round(x), Math.round(y) - 26]); }
  /** A jump from (x0,y0) to (x1,y1), u = 0..1, h = height of the arc. */
  arc(u, x0, y0, x1, y1, h) {
    this.kid.act('jump', u < 0.22 ? 1 : u < 0.42 ? 2 : u < 0.62 ? 3 : 4);
    this.at(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 4 * h * u * (1 - u));
  }
  run(t, t0, t1, x0, x1, y = this.floor) { this.kid.act('run'); this.at(x0 + (x1 - x0) * (t - t0) / (t1 - t0), y); }

  // --- the seven -------------------------------------------------------------------
  double(t) {
    this.len = 3300;
    const F = this.floor, top = F - 26;
    this.ground(); this.ground(150, this.w, top);
    if (t < 650) this.run(t, 0, 650, -20, 40);
    else if (t < 1000) { this.press.jump = t < 820; this.arc((t - 650) / 520, 40, F, 104, F, 16); }
    else if (t < 1680) { this.press.jump = t < 1200; this.once('two', t, 1000, () => this.puff(this.kid.x, this.kid.y, this.color, 8)); this.arc((t - 1000) / 680, 83, F - 12, 172, top, 26); }
    else if (t < 1780) { this.kid.act('jump', 5); this.at(172, top); }
    else this.kid.act('idle').setPosition(172, top);
    this.dots();
  }
  glide(t) {
    this.len = 3600;
    const U = GAME.UI, F = this.floor, top = F - 26;
    this.ground(); this.ground(0, 52, top);
    if (t < 500) this.run(t, 0, 500, -16, 36, top);
    else if (t < 820) { this.press.jump = true; this.arc((t - 500) / 640, 36, top, 92, top, 18); }
    else if (t < 2650) {
      const u = (t - 820) / 1830, x = 64 + 118 * u, y = top - 18 + 44 * u + Math.sin(t / 170) * 1.5;
      this.press.jump = true;
      this.kid.act('jump', 2); this.at(x, y);
      // It pops open as she lets go of the ground, and folds just before she lands.
      const open = Math.min(1, (t - 820) / 120, (2650 - t) / 90);
      if (this.umbrella) {
        this.umbrella.setVisible(true).setPosition(Math.round(x) + 7, Math.round(y - this.char.figure[1] * 0.62))
          .setAngle(Math.sin(t / 260) * 5).setScale(0.35 + 0.65 * open, 0.6 + 0.4 * open);
      }
      for (let i = 0; i < 4; i++) this.g.fillStyle(0xffffff, 0.7).fillRect(Math.round(x - 40 - ((t / 9 + i * 23) % 40)), Math.round(y - 52 + i * 15), 12, 1);
    } else if (t < 2760) { this.kid.act('jump', 5); this.at(182, F); }
    else this.kid.act('idle').setPosition(182, F);
    this.dots();
  }
  dash(t) {
    this.len = 2900;
    const F = this.floor, g = this.g;
    this.ground();
    this.crack(128, F, 1120, t);
    if (t < 850) this.run(t, 0, 850, -20, 52);
    else if (t < 1350) {
      const u = (t - 850) / 500, x = 52 + 122 * (1 - (1 - u) * (1 - u));
      this.press.brush = t < 1060;
      this.kid.act('run', Math.floor(t / 45) % 6).setPosition(Math.round(x), F - 1);
      for (let i = 0; i < 6; i++) g.fillStyle(i % 2 ? this.color : 0xffffff, 0.85).fillRect(Math.round(x - 26 - i * 7 - 20 * (1 - u)), F - 12 - i * 9, Math.round(30 * (1 - u) + 6), 3);
      this.once('hit', t, 1120, () => this.puff(142, F - 14, 0xf3dfb8, 8));
    } else if (t < 2200) this.run(t, 1350, 2200, 174, 250);
    else this.kid.setVisible(false);
  }
  pound(t) {
    this.len = 2900;
    const F = this.floor, top = F - 28;
    this.ground();
    this.crack(96, F, 1330, t);
    if (t < 500) this.run(t, 0, 500, -16, 44);
    else if (t < 980) { this.press.jump = t < 700; const u = (t - 500) / 480; this.kid.act('jump', u < 0.5 ? 1 : 2); this.at(44 + 66 * u, F - 40 * Math.sin(u * Math.PI / 2)); }
    else if (t < 1200) { this.press.brush = true; this.kid.act('jump', 3).setPosition(110 + (Math.floor(t / 40) % 2), F - 42); }
    else if (t < 1330) { this.press.brush = true; this.kid.act('jump', 3).setPosition(110, Math.round(F - 42 + (top - F + 42) * (t - 1200) / 130)); this.g.fillStyle(this.color, 0.8).fillRect(100, 0, 3, 40).fillRect(118, 6, 3, 34); }
    else if (t < 1420) this.kid.act('jump', 5).setPosition(110, Math.round(top + 28 * (t - 1330) / 90));
    else if (t < 1750) {
      this.once('boom', t, 1420, () => this.puff(110, F - 2, 0xfff4df, 10));
      this.kid.act('jump', 5).setPosition(110 + (t < 1600 && Math.floor(t / 35) % 2 ? 1 : 0), F);
      const r = (t - 1420) / 5; this.g.lineStyle(2, this.color, 1 - (t - 1420) / 330).strokeEllipse(110, F, r * 2, 10);
    } else this.kid.act('idle').setPosition(110, F);
  }
  wave(t) {
    this.len = 4000;
    const U = GAME.UI, F = this.floor, g = this.g, f = this.front;
    this.ground();
    // A tunnel only he fits through.
    f.fillStyle(U.INK).fillRect(47, 0, 62, F - 43);
    f.fillStyle(U.dark(this.color, 0.5)).fillRect(48, 0, 60, F - 44);
    f.fillStyle(this.color).fillRect(48, F - 48, 60, 3);
    for (let i = 0; i < 6; i++) f.fillStyle(U.dark(this.color, 0.65)).fillRect(54 + (i % 3) * 18, 10 + (i > 2 ? 18 : 0), 7, 4);
    const cry = t > 1900 && t < 2900, done = t > 2150;
    [132, 184, 202].forEach((x, i) => this.flower(x, F, done && U.colors()[(i * 2 + 2) % 7]));
    if (t < 1850) this.run(t, 0, 1850, -20, 156);
    else this.kid.act('idle').setPosition(156 + (cry && Math.floor(t / 45) % 2 ? 1 : 0), F);
    if (cry) {
      this.press.brush = t < 2250;
      for (let i = 0; i < 3; i++) {
        const r = ((t - 1900) / 4 + i * 26) % 78;
        f.lineStyle(3, i % 2 ? 0xffffff : this.color, 1 - r / 84).strokeCircle(164, F - 20, 12 + r);
      }
    }
  }
  float(t) {
    const U = GAME.UI, F = this.floor, f = this.front, C = GAME.FLOAT || { ms: 900, rainMs: 90 };
    const up = 900, off = up + C.ms, high = F - 50, x0 = 78, x1 = 172;        // she hangs from `up` to `off`
    const at = (u) => x0 + (x1 - x0) * U.clamp((u - up) / C.ms, 0, 1), fall = 170;
    this.len = off + 1700;
    this.ground();
    // Flowers in pencil: each wakes when the rain gets to it, with a little hop.
    [86, 109, 132, 155].forEach((x, i) => {
      const wet = t - (up + (x - x0 + 6) / (x1 - x0) * C.ms + fall), hop = wet > 0 && wet < 240 ? Math.round(5 * Math.sin(wet / 240 * Math.PI)) : 0;
      this.flower(x, F - hop, wet > 0 && U.colors()[(i * 2 + 2) % 7]);
    });
    if (t < 520) this.run(t, 0, 520, -20, 40);
    else if (t < up) {
      const u = (t - 520) / (up - 520);
      this.press.jump = true;
      this.kid.act('jump', u < 0.55 ? 1 : 2); this.at(40 + (x0 - 40) * u, F + (high - F) * Math.sin(u * Math.PI / 2));
    } else if (t < off) { this.press.jump = true; this.kid.act('jump', 2); this.at(at(t), high); }
    else if (t < off + 300) { const u = (t - off) / 300; this.kid.act('jump', 4); this.at(x1 + 16 * u, high + (F - high) * u * u); }
    else if (t < off + 400) this.kid.act('jump', 5).setPosition(x1 + 16, F);
    else this.kid.act('idle').setPosition(x1 + 16, F);
    // Her rain, in the paint she carries.
    const paint = U.paintColors(GAME.progress.paint(), this.char.id);
    for (let i = 0; i * C.rainMs < 2 * C.ms; i++) {
      const born = up + i * C.rainMs / 2, u = (t - born) / fall, x = Math.round(at(born) + (i * 7 % 5 - 2) * 6), color = paint[i % paint.length];
      if (u >= 0 && u < 1) {
        const y = Math.round(high + 2 + (F - high - 8) * u * u);
        f.fillStyle(U.INK).fillRect(x - 1, y - 5, 3, 11).fillRect(x - 2, y - 3, 5, 9).fillRect(x - 3, y - 1, 7, 6)
          .fillStyle(color).fillRect(x, y - 4, 1, 9).fillRect(x - 1, y - 2, 3, 7).fillRect(x - 2, y, 5, 4).fillStyle(0xffffff).fillRect(x - 1, y + 1, 1, 2);
      }
      if (i % 2) this.once('rain' + i, t, born + fall, () => this.puff(x, F, color, 3));
    }
    this.dots();
  }
  wall(t) {
    this.len = 3200;
    const U = GAME.UI, F = this.floor, g = this.g, L = 46, R = 162;
    const hops = Math.max(0, (t - 700) / 480), k = Math.min(4.6, hops), cam = Math.round(Math.max(0, k - 0.6) * 30);
    for (const [x, w] of [[0, L], [R, this.w - R]]) {
      g.fillStyle(U.INK).fillRect(x - 1, 0, w + 2, this.h);
      g.fillStyle(U.dark(this.color, 0.4)).fillRect(x, 0, w, this.h);
      for (let r = -1; r < 10; r++) for (let b = 0; b < 3; b++) {
        const by = r * 13 + cam % 26, bx = x + b * 22 - (Math.abs(r) % 2 ? 11 : 0);
        const a = Math.max(x, bx), e = Math.min(x + w, bx + 20);
        if (e > a) g.fillStyle(this.color).fillRect(a, by, e - a, 11).fillStyle(U.light(this.color, 0.35)).fillRect(a, by, e - a, 2);
      }
    }
    if (cam < 12) { g.fillStyle(U.INK).fillRect(L, F + cam - 1, R - L, 20); g.fillStyle(U.dark(this.color, 0.5)).fillRect(L, F + cam, R - L, 20); }
    const base = F - 4;
    if (t < 700) { this.kid.act('idle').setPosition(L + 34, F); return; }
    const i = Math.min(4, Math.floor(k)), u = Math.min(1, k - i), right = i % 2 === 0;
    const a = i === 0 ? L + 34 : right ? L + 16 : R - 16, b = right ? R - 16 : L + 16;
    this.press.jump = u < 0.4;
    this.kid.act('jump', u < 0.3 ? 1 : u < 0.6 ? 2 : u < 0.85 ? 3 : 4);
    this.kid.setFlipX(!right).setPosition(Math.round(a + (b - a) * u), Math.round(base - 4 * 15 * u * (1 - u) - Math.min(1, k) * 6));
    if (i > 0) this.once('w' + i, u, 0, () => this.puff(right ? L + 2 : R - 2, this.kid.y - 8, 0xffffff, 5));
  }
};

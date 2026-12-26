/* ---------------------------------------------------------------------------
 * A stage of the book: scrolling level, one kid, the world's friend, ink
 * creatures, the grandmother's hats and the great blank page at the end.
 *
 * Can't-lose rules: a hit costs a heart; running out, or falling in a pit,
 * puts you back at the last hat with full hearts. No lives, no game over.
 *
 * Who does what: hero.js moves the kid, paint.js paints, foes.js and bosses.js
 * are the enemies, mover.js the platforms. This file wires them together and
 * owns what lies around: pages, stars, drops, hats, kites, the goal, the HUD.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.PlayScene = class PlayScene extends Phaser.Scene {
  constructor() { super('play'); }

  init(data) {
    this.char = GAME.byId(data.characterId) || GAME.CHARACTERS[0];
    this.stage = GAME.STAGES.find(s => s.id === data.worldId) || GAME.STAGES[0];
    this.world = this.stage.world;
  }

  create() {
    const c = this.char, w = this.world, T = GAME.WORLD.tile;
    const W = GAME.WORLD.width, H = GAME.WORLD.height;
    this.fx = new GAME.Fx(this);
    this.spriteMeta = GAME.SPRITES;
    this.registerAnims();

    // --- level --------------------------------------------------------------
    this.worldMeta = this.cache.json.get(w.id + '-meta') || {};
    GAME.Level.configure(this.worldMeta.tileset);
    const lvl = this.lvl = GAME.Level.parse(this.cache.text.get(this.stage.id + '-level') || GAME.EMPTY_LEVEL);
    this.levelW = lvl.w * T; this.levelH = lvl.h * T;
    this.swim = (lvl.info.mode || this.stage.mode) === 'swim';
    this.cart = (lvl.info.mode || this.stage.mode) === 'cart';
    this.paint = new GAME.Paint(this);
    const scenery = o => this.paint.scenery(o);

    // Far: one painted panorama, a little wider than the screen, slid across
    // once over the whole level. Mid: hills that tile, slower than the camera.
    this.bgFar = scenery(this.add.image(0, 0, w.id + '-far').setOrigin(0).setScrollFactor(0).setDepth(-90));
    this.bgMid = scenery(this.add.tileSprite(0, 0, W, H, w.id + '-mid').setOrigin(0).setScrollFactor(0).setDepth(-80));

    const map = this.make.tilemap({ data: lvl.data, tileWidth: T, tileHeight: T });
    const tiles = map.addTilesetImage(w.id + '-tiles', w.id + '-tiles', T, T, 0, 0);
    this.layer = scenery(map.createLayer(0, tiles, 0, 0).setDepth(0));
    this.layer.setCollisionBetween(0, GAME.Level.SOLID_MAX);
    // Ledges are one-way: only the top face is solid, so you jump up through them.
    this.layer.forEachTile(t => {
      if (t.index >= GAME.Level.LEDGE) t.setCollision(false, false, true, false);
    });
    this.decorateTerrain(lvl);
    this.physics.world.setBounds(0, this.swim ? 0 : -200, this.levelW, this.levelH + 500);
    this.physics.world.setBoundsCollision(true, true, this.swim, false);

    // --- objects --------------------------------------------------------------
    // Phaser reuses this scene object on every run, so anything a previous run
    // left set must be cleared here.
    Object.assign(this, { enemies: [], pickups: [], saves: [], movers: [], crumbles: [], bounces: [], pages: [],
      beats: [], kites: [], kite: null, rope: null, blocks: [], jets: [], spikes: [], arrows: [], tips: [],
      goal: null, star: null, finishing: false, boss: null, drops: 0, combo: 0, comboAt: 0, shield: false,
      menu: null, tip: null, startedAt: this.time.now });
    this.dropTotal = lvl.objects.filter(o => o.type === 'm').length;
    // Pages are numbered left to right, whatever row they're on.
    const pageOrder = lvl.objects.filter(o => o.type === 'X').sort((a, b) => a.tx - b.tx);
    const tipOrder = lvl.objects.filter(o => o.type === '?').sort((a, b) => a.tx - b.tx);
    // The grass tips stand 8px above a dirt top: a drop right on the ground
    // floats a little higher so it never sits in them.
    const G = GAME.Level.TERRAIN.G, grass = (x, y) => {
      const i = y + 1 < lvl.h ? lvl.data[y + 1][x] : -1;
      return i >= G && i < G + 4 * GAME.Level.KIND_STRIDE;
    };
    const trees = (this.worldMeta.trees || [0]).length;
    this.slippery = (this.worldMeta.tileset && this.worldMeta.tileset.slippery) || [];
    let spawn = { x: 3 * T, y: 20 * T };
    for (const o of lvl.objects) {
      const p = GAME.Level.place(o, T), k = o.type;
      if (k === 'P') spawn = p;
      else if (k === 'T') scenery(this.add.image(p.x, p.y + 4, w.id + '-tree-' + ((o.tx * 7) % trees)).setOrigin(0.5, 1).setDepth(-5));
      else if (k === 'M') this.movers.push(new GAME.Mover(this, p.x, p.y, o.travel * T, 0));
      else if (k === 'V') this.movers.push(new GAME.Mover(this, p.x, p.y, 0, -o.travel * T));
      else if (k === 'C') this.crumbles.push(new GAME.Crumble(this, p.x, p.y));
      else if (k === '1' || k === '2') this.beats.push(new GAME.Beat(this, p.x, p.y, +k));
      else if (k === 'D' || k === 'd') this.paint.sketches.push(new GAME.Sketch(this, p.x, p.y, k === 'd'));
      else if (k === 'Q') this.blocks.push(new GAME.Block(this, p.x, p.y));
      else if (k === 'u') this.jets.push(new GAME.Jet(this, p.x, p.y, (o.travel + 1) * T));
      else if (k === 'B') this.addBounce(p.x, p.y);
      else if (k === 'W') this.addKite(p.x, p.y);
      else if (k === 'X') this.addPage(p.x, p.y, pageOrder.indexOf(o));
      else if (k === 'Z') this.addStar(p.x, p.y);
      else if (k === 'm') this.addPickup('drop', p.x, p.y - (grass(o.tx, o.ty) ? 5 : 0));
      else if (k === 'h') this.addPickup('heart', p.x, p.y);
      else if (k === 'S') this.addHat(p.x, p.y);
      else if (k === 'K') this.addGoal(p.x, p.y);
      else if (k === '^') this.spikes.push(this.add.image(p.x, p.y + 1, 'spike').setOrigin(0.5, 1).setDepth(3));
      else if (k === '>') this.arrows.push(this.add.image(p.x, p.y - 2, 'arrow').setOrigin(0.5, 1).setDepth(3).setTint(w.color));
      else if (k === '?') this.addTip(p.x, p.y, lvl.info.hints[tipOrder.indexOf(o)] || '');
      else if (GAME.FOES && GAME.FOES[k]) this.enemies.push(GAME.FOES[k](this, p.x, p.y));
    }
    this.respawn = { x: spawn.x, y: spawn.y };
    this.spawn = spawn;
    this.paint.front = this.paint.goal = spawn.x + 40;

    // --- the kid ------------------------------------------------------------
    const [cw, ch] = c.cell, [ax, ay] = c.anchor;
    // In the cart the kid sits higher than the wheels.
    const lift = this.cart ? 13 : 0;
    const pl = this.physics.add.sprite(spawn.x, spawn.y - 1, GAME.sheetKey(c, 'idle'), 0);
    pl.setOrigin(ax / cw, (ay + lift) / ch).setDepth(15);
    const bw = Phaser.Math.Clamp(Math.round(c.figure[0] * 0.42), 10, 22);
    const bh = c.bodyH || Math.round(c.figure[1] * 0.86);
    pl.body.setSize(bw, bh, false);
    // Body bottom = the bottom edge of the feet row, so standing puts the feet
    // exactly on the tile top.
    pl.body.setOffset(ax - Math.floor(bw / 2), ay + 1 - bh + lift);
    pl.body.setMaxVelocityY(GAME.WORLD.maxFall);
    pl.setCollideWorldBounds(true);
    this.physics.add.collider(pl, this.layer);
    for (const list of [this.movers, this.crumbles, this.beats, this.paint.sketches, this.blocks]) {
      for (const m of list) this.physics.add.collider(pl, m.sprite);
    }
    this.player = pl;
    // The cart comes in two layers, so the kid sits inside: all of it behind them, its front panel over them.
    const cartLayer = (f, d) => this.add.image(spawn.x, spawn.y, 'cart', f).setOrigin(0.5, 1).setDepth(d);
    this.cartImg = this.cart ? [cartLayer(0, 13.5), cartLayer(this.textures.get('cart').frameTotal > 2 ? 1 : 0, 15.5)] : null;
    if (this.cart && this.textures.get('cart').frameTotal <= 2) this.cartImg[0].setVisible(false);
    this.swoosh = this.add.image(0, 0, 'swoosh').setDepth(17).setVisible(false).setTint(c.color);

    this.facing = 1;
    this.hearts = GAME.COMBAT.hearts;
    this.swing = null;
    this.lastGround = 0; this.lastJumpPress = -9999;
    this.jumpCut = false; this.wasOnGround = true; this.landTimer = 0;
    this.invulnUntil = 0; this.knockUntil = 0;
    this.busy = false;                  // fainting, respawning or finishing

    const friend = w.friend && this.spriteMeta[w.friend] && !this.cart && !this.stage.boss ? w.friend : null;
    this.friend = friend ? new GAME.Companion(this, spawn.x, spawn.y - 1, friend) : null;
    this.riders = [pl];
    if (this.friend) {
      for (const list of [this.crumbles, this.beats, this.paint.sketches, this.blocks]) {
        for (const k of list) this.physics.add.collider(this.friend.sprite, k.sprite);
      }
      this.riders.push(this.friend.sprite);
    }

    // --- camera -------------------------------------------------------------
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.levelW, this.levelH).setRoundPixels(true);
    cam.startFollow(pl, true, 0.14, 0.12);
    cam.setDeadzone(40, 40);
    this.look = 0;
    cam.fadeIn(350, 0, 0, 0);

    // --- input + hud ----------------------------------------------------------
    this.controls = new GAME.Controls(this);
    this.hero = new GAME.Hero(this);
    this.heroFx = new GAME.HeroFx(this);
    this.aura = this.add.graphics().setDepth(16);
    const bossAt = lvl.objects.find(o => o.type === '!');
    if (bossAt && GAME.BOSSES) {
      const p = GAME.Level.place(bossAt, T), id = lvl.info.boss || this.stage.boss;
      this.boss = GAME.BOSSES[id](this, p.x, p.y);
      this.enemies.push(this.boss);
    }
    this.buildHud();
    this.announce();
    this.motes();
    for (const k of ['ESC', 'P']) this.input.keyboard.on('keydown-' + k, () => (this.menu ? this.closeMenu() : this.openMenu()));
    GAME.UI.begin(this);                          // the stroke that covered the book sweeps off
    if (GAME.Audio) {
      GAME.Audio.duck(false);
      GAME.Audio.music(this.boss ? (this.stage.boss === 'borron' ? 'borron' : 'jefe') : this.cart ? 'carrera' : w.id);
    }
  }

  /** Floating platforms drawn from their art pieces over the (hidden)
   *  one-way ledge tiles, and the grass tips along every dirt top. */
  decorateTerrain(lvl) {
    const T = GAME.WORLD.tile, id = this.world.id, L = GAME.Level, meta = this.worldMeta;
    const scenery = o => this.paint.scenery(o);
    const idx = (x, y) => (y < 0 || y >= lvl.h || x < 0 || x >= lvl.w) ? -1 : lvl.data[y][x];
    const pm = meta.platform;
    if (pm && this.textures.exists(id + '-platform')) {
      this.layer.forEachTile(t => { if (t.index >= L.LEDGE) t.setAlpha(0); });
      const F = pm.frames, isLedge = (x, y) => idx(x, y) >= L.LEDGE;
      for (let y = 0; y < lvl.h; y++) {
        for (let x = 0; x < lvl.w; x++) {
          if (!isLedge(x, y)) continue;
          const l = isLedge(x - 1, y), r = isLedge(x + 1, y);
          const f = !l && !r ? F.single : !l ? F.left : !r ? F.right : F.mid + (x % pm.mids);
          scenery(this.add.image(x * T, y * T - pm.surface, id + '-platform', f).setOrigin(0, 0).setDepth(1));
        }
      }
    }
    const fr = meta.tileset && meta.tileset.fringe;
    if (fr && this.textures.exists(id + '-fringe')) {
      const G = L.TERRAIN.G, top = (x, y) => { const i = idx(x, y); return i >= G && i < G + 4 * L.KIND_STRIDE; };
      for (let y = 0; y < lvl.h; y++) {
        for (let x = 0; x < lvl.w;) {
          if (!top(x, y)) { x++; continue; }
          let x1 = x;
          while (top(x1, y)) x1++;
          const ts = this.add.tileSprite(x * T, y * T - fr, (x1 - x) * T, fr, id + '-fringe').setOrigin(0, 0).setDepth(1);
          ts.tilePositionX = x * T;
          scenery(ts);
          x = x1;
        }
      }
    }
  }

  registerAnims() {
    const A = this.anims;
    for (const c of GAME.CHARACTERS) {
      for (const name of ['idle', 'run']) {
        const key = GAME.animKey(c, name);
        if (!A.exists(key)) A.create({
          key, frameRate: c.anims[name].fps, repeat: -1,
          frames: A.generateFrameNumbers(GAME.sheetKey(c, name), { start: 0, end: c.frames[name] - 1 }),
        });
      }
    }
    // Everyone else's animations come from cast.json: '<sheet>-<anim>'.
    for (const [key, meta] of Object.entries(this.spriteMeta)) {
      if (!this.textures.exists(key)) continue;
      for (const [name, [start, end]] of Object.entries(meta.anims || {})) {
        const k = key + '-' + name;
        if (!A.exists(k)) A.create({ key: k, frameRate: (meta.fps && meta.fps[name]) || 8, repeat: -1,
          frames: A.generateFrameNumbers(key, { start, end }) });
      }
    }
  }

  // ===========================================================================
  update(time, delta) {
    if (this.menu) return;                       // paused under the menu
    const p = this.player, b = p.body, ctl = this.controls;
    ctl.update();
    this.updateCamera(delta);
    for (const m of this.movers) m.update(time, delta, this.riders);
    for (const k of this.crumbles) k.update(time, this.riders);
    if (this.beats.length) { const t = GAME.Beat.clock(this); for (const k of this.beats) k.update(t); }
    for (const j of this.jets) j.update(time, this.riders);
    this.checkBounces();

    const onGround = b.blocked.down || b.touching.down;
    if (onGround) this.lastGround = time;
    if (onGround && !this.wasOnGround) { this.landTimer = GAME.LAND_MS; if (this.fallV > 260) GAME.sfx('land'); }
    this.fallV = b.velocity.y;
    this.wasOnGround = onGround;
    if (this.landTimer > 0) this.landTimer -= delta;

    if (this.busy) b.setVelocityX(0);
    else if (this.kite) this.updateKite(time, ctl);
    else this.hero.move(time, delta, onGround);

    p.setFlipX(this.facing < 0);
    this.updateSwing(time);
    this.updateAnim(time, onGround);
    this.heroFx.draw(time, delta, onGround);
    this.drawShield(time);
    if (!this.finishing) this.paint.reach(p.x + (this.cart ? GAME.FRONT.cart : GAME.FRONT.lead));
    this.paint.update(time, delta);

    if (!this.finishing) for (const e of this.enemies) e.update(time, p);
    this.enemies = this.enemies.filter(e => e.alive);
    if (!this.busy) {
      this.checkEnemyContact(time);
      this.checkHazards(time);
      this.checkPickups(time);
      this.checkHats(time);
      this.checkTips();
      this.checkGoal();
      if (p.y > this.levelH + 24) this.fellInPit();
    }
    if (this.friend) this.friend.update(time, delta, p, this.hearts);
    p.setAlpha(time < this.invulnUntil && !this.hero.mighty && Math.floor(time / 70) % 2 ? 0.35 : 1);
    this.drawHud(delta);
  }

  // --- pages and the star ------------------------------------------------------
  /** Three lost pages per level: a stroke of paint opens one. */
  addPage(x, y, index) {
    const had = GAME.progress.gems(this.stage.id).includes(index);
    const img = this.add.sprite(x, y - 4, 'page', 0).setOrigin(0.5, 1).setDepth(5).setAlpha(had ? 0.6 : 1);
    this.tweens.add({ targets: img, y: y - 9, duration: 850, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.pages.push({ x, y, img, index, open: false, next: 0 });
  }

  openPage(c) {
    if (c.open) return;
    c.open = true;
    const had = GAME.progress.gems(this.stage.id).includes(c.index);
    GAME.progress.addGem(this.stage.id, c.index);      // kept even if you leave right now
    GAME.sfx('page');
    this.fx.sparkles(c.x, c.y - 16, 0xffe27a, 14);
    this.fx.say(c.x, c.y - 50, had ? '¡Ya la tenías!' : '¡Una página!');
    if (this.hearts < GAME.COMBAT.hearts) this.dropHeart(c.x, c.y - 20, c.x + 24);
    const img = c.img;
    this.tweens.killTweensOf(img);
    img.setFrame(1).setAlpha(1).setDepth(1001);
    this.tweens.add({ targets: img, y: c.y - 34, scale: 1.7, duration: 380, ease: 'Back.easeOut' });
    this.time.delayedCall(700, () => this.toHud(img, this.pageIcons[c.index], () => this.drawPages()));
  }

  /** The grandmother's star. Any kid may take it, but it's hidden where one
   *  of them in particular can get. */
  addStar(x, y) {
    const had = GAME.progress.star(this.stage.id);
    const img = this.add.image(x, y, 'star').setDepth(6).setAlpha(had ? 0.55 : 1);
    this.tweens.add({ targets: img, y: y - 5, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.star = { x, y, img, had, taken: false };
  }

  takeStar() {
    const s = this.star;
    s.taken = true;
    GAME.progress.addStar(this.stage.id);
    GAME.sfx('star');
    this.cameras.main.flash(220, 255, 236, 160);
    this.fx.sparkles(s.x, s.y, 0xffc53d, 26);
    this.fx.say(s.x, s.y - 30, '¡La estrella de la Abuela!');
    this.tweens.killTweensOf(s.img);
    s.img.setAlpha(1).setDepth(1001);
    this.tweens.add({ targets: s.img, scale: 2, angle: 360, y: s.y - 26, duration: 480, ease: 'Back.easeOut' });
    this.time.delayedCall(760, () => this.toHud(s.img, this.starIcon, () => this.drawPages()));
  }

  /** Something won flies from where it is on screen to its place in the HUD. */
  toHud(img, slot, done) {
    if (!img.active || !slot) return;
    const cam = this.cameras.main;
    img.setScrollFactor(0).setPosition(img.x - cam.scrollX, img.y - cam.scrollY);
    this.tweens.killTweensOf(img);
    this.tweens.add({ targets: img, x: slot.x, y: slot.y, scale: 1, angle: 0, duration: 460, ease: 'Quad.easeIn',
      onComplete: () => { img.destroy(); done(); this.tweens.add({ targets: slot, scale: 1.7, duration: 130, yoyo: true }); } });
  }

  /** Is the kid standing on slippery ground? */
  onIce() {
    if (!this.slippery.length) return false;
    const b = this.player.body;
    for (const x of [b.left + 2, b.center.x, b.right - 2]) {
      const t = this.layer.getTileAtWorldXY(x, b.bottom + 2);
      if (t && this.slippery.some(([a, z]) => t.index >= a && t.index <= z)) return true;
    }
    return false;
  }

  // --- bounce pads ----------------------------------------------------------------
  addBounce(x, y) {
    const img = this.add.image(x, y + 3, this.world.id + '-bounce').setOrigin(0.5, 1).setDepth(4);
    this.bounces.push({ x, y: y + 3, img, w: img.width, h: img.height });
  }

  checkBounces() {
    for (const pad of this.bounces) {
      for (const r of this.riders) {
        const b = r.body;
        if (!b || !b.enable || b.velocity.y < 0) continue;
        // The friend only takes a pad when it's trying to get up somewhere.
        if (this.friend && r === this.friend.sprite && !this.friend.wantsUp) continue;
        if (r === this.player && this.kite) continue;
        if (b.right < pad.x - pad.w / 2 + 6 || b.left > pad.x + pad.w / 2 - 6) continue;
        if (b.bottom < pad.y - pad.h + 2 || b.bottom > pad.y + 3) continue;
        if (r === this.player) {
          if (this.hero.pound) this.hero.endPound();
          this.jumpCut = false; this.lastGround = -9999; this.landTimer = 0;
          this.hero.airJump = this.hero.airDash = true;
          GAME.sfx('bounce');
        }
        b.setVelocityY(-GAME.BOUNCE);
        this.tweens.killTweensOf(pad.img);
        pad.img.setScale(1.15, 0.6);
        this.tweens.add({ targets: pad.img, scaleX: 1, scaleY: 1, duration: 260, ease: 'Back.easeOut' });
        this.fx.splash(pad.x, pad.y - pad.h, this.world.color, 6);
      }
    }
  }

  // --- kites to swing from -----------------------------------------------------------
  addKite(x, y) {
    const img = this.add.image(x, y, 'kite').setDepth(3);
    this.tweens.add({ targets: img, angle: { from: -7, to: 7 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.kites.push({ x, y, img, lastAt: -99999 });
  }

  /** In the air near a kite (and below it): grab its tail. */
  tryKite(time) {
    const p = this.player, b = p.body, K = GAME.KITE;
    const grip = this.char.figure[1] * 0.85;
    for (const w of this.kites) {
      if (time - w.lastAt < K.cooldownMs) continue;
      const dx = p.x - w.x, dy = p.y - grip - w.y;
      if (dy < 20) continue;                                   // hands must be below it
      const d = Math.hypot(dx, dy);
      if (d > K.reach) continue;
      const dir = Math.abs(b.velocity.x) > 20 ? Math.sign(b.velocity.x) : this.facing;
      const th0 = Math.atan2(dx, dy) * dir;                    // < 0: behind the kite
      if (th0 > K.endAngle - 0.45) continue;                   // already past it
      this.kite = { w, R: Phaser.Math.Clamp(d, K.minLen, K.maxLen), th0, dir, start: time, grip };
      this.swing = null; this.jumpCut = false; this.facing = dir;
      this.hero.reset();
      b.setAllowGravity(false);
      if (!this.rope) this.rope = this.add.graphics().setDepth(14);
      GAME.sfx('swing_rope');
      return;
    }
  }

  updateKite(time, ctl) {
    const s = this.kite, p = this.player, b = p.body, K = GAME.KITE;
    const t = Math.min(1, (time - s.start) / K.swingMs);
    const k = (1 - Math.cos(Math.PI * t)) / 2;                   // a pendulum: fast at the bottom
    const th = (s.th0 + (K.endAngle - s.th0) * k) * s.dir;
    const gx = s.w.x + s.R * Math.sin(th), gy = s.w.y + s.R * Math.cos(th);
    // Steer by velocity, so walls and floors still stop the kid.
    b.setVelocity((gx - p.x) * 60, (gy + s.grip - p.y) * 60);
    this.drawTail(s, p);
    const bumped = time - s.start > 60 && (b.blocked.left || b.blocked.right || b.blocked.down || b.blocked.up);
    if (bumped) this.releaseKite(time, false);
    else if (t >= 1 || ctl.pressed('jump')) this.releaseKite(time, true);
  }

  /** The kite's tail: a string with coloured bows. */
  drawTail(s, p) {
    const g = this.rope.clear(), x1 = p.x, y1 = p.y - s.grip;
    g.lineStyle(3, 0x3a2440, 1).lineBetween(s.w.x, s.w.y + 8, x1, y1);
    g.lineStyle(1, 0xfff3d6, 1).lineBetween(s.w.x, s.w.y + 8, x1, y1);
    for (let i = 1; i < 6; i++) {
      const x = Math.round(s.w.x + (x1 - s.w.x) * i / 6), y = Math.round(s.w.y + 8 + (y1 - s.w.y - 8) * i / 6);
      g.fillStyle([0xffd23f, 0xff7eb6, 0x4fc34a, 0x2f8dff, 0xff9a2e][i % 5]).fillTriangle(x, y, x - 5, y - 3, x - 5, y + 3).fillTriangle(x, y, x + 5, y - 3, x + 5, y + 3);
    }
  }

  /** Let go: flung forward and up (or just dropped, after bumping into something). */
  releaseKite(time, fling) {
    const s = this.kite, b = this.player.body;
    if (!s) return;
    this.kite = null;
    s.w.lastAt = time;
    b.setAllowGravity(true);
    if (fling) b.setVelocity(s.dir * GAME.KITE.fling[0], GAME.KITE.fling[1]);
    else b.setVelocity(0, 0);
    this.lastGround = -9999; this.lastJumpPress = -9999; this.jumpCut = false;
    this.hero.airJump = this.hero.airDash = true;
    if (this.rope) this.rope.clear();
  }

  // --- camera ---------------------------------------------------------------------
  updateCamera(delta) {
    const cam = this.cameras.main, W = GAME.WORLD.width, p = this.player;
    // Look ahead of where the kid is going, more so in the cart.
    const want = this.boss ? 0 : (this.cart ? 150 : Math.abs(p.body.velocity.x) > 60 ? this.facing * 62 : this.look);
    this.look += (want - this.look) * (1 - Math.exp(-delta / 520));
    cam.setFollowOffset(-Math.round(this.look), this.swim ? 0 : 26);
    const maxX = Math.max(1, this.levelW - W), maxY = this.levelH - GAME.WORLD.height;
    this.bgFar.x = -Math.round((this.bgFar.width - W) * Phaser.Math.Clamp(cam.scrollX / maxX, 0, 1));
    // Slides down at most 10px as the camera climbs, never past its top edge.
    this.bgFar.y = Math.round(10 * Phaser.Math.Clamp((maxY - cam.scrollY) / Math.max(1, maxY), 0, 1)) - 10;
    this.bgMid.tilePositionX = Math.round(cam.scrollX * 0.3);
    this.bgMid.y = Math.round(Math.max(0, maxY - cam.scrollY) * 0.2);
  }

  // --- looks ------------------------------------------------------------------------
  updateAnim(time, onGround) {
    const c = this.char, p = this.player, v = p.body.velocity;
    const jump = f => { p.anims.stop(); p.setTexture(GAME.sheetKey(c, 'jump'), f); };
    if (this.cartImg) {
      const y = Math.round(p.y) + 3 - (onGround && Math.floor(time / 90) % 2 ? 1 : 0), tilt = onGround ? 0 : Phaser.Math.Clamp(v.y / 40, -9, 9);
      for (const q of this.cartImg) q.setPosition(Math.round(p.x) + 13, y).setAngle(tilt);
    }
    if (this.finishing) return;                  // finish() directs the celebration
    if (this.kite) { jump(this.jumpFrame(-GAME.MOVE.jump * 0.6)); return; }
    if (this.hero.pound) { jump(3); return; }
    if (this.hero.dashing) { p.anims.stop(); p.setTexture(GAME.sheetKey(c, 'run'), 0); return; }
    if (this.swing) {
      p.anims.stop();
      p.setTexture(GAME.sheetKey(c, 'attack'), Math.max(0, this.slashFrame(this.time.now - this.swing.start)));
      return;
    }
    if (this.swim && !onGround) {
      // Reach on the stroke, tuck while gliding on.
      jump(v.y < -90 ? 1 : v.y < 0 ? 2 : Math.abs(v.x) > 40 ? 4 : 3);
      return;
    }
    if (this.cartImg) { if (onGround) { p.anims.stop(); p.setTexture(GAME.sheetKey(c, 'idle'), 0); } else jump(2); return; }
    if (this.hero.gliding || this.hero.floating) { jump(2); return; }
    if (this.hero.sliding) { jump(4); return; }
    if (!onGround) jump(this.jumpFrame(v.y));
    else if (this.landTimer > 0) jump(GAME.LAND_FRAME);
    else if (Math.abs(v.x) > 10) p.play(GAME.animKey(c, 'run'), true);
    else p.play(GAME.animKey(c, 'idle'), true);
  }

  jumpFrame(vy) {
    const n = vy / GAME.MOVE.jump;
    for (const [bound, f] of GAME.JUMP_FRAMES) if (n <= bound) return f;
    return 5;
  }

  // --- the brush ----------------------------------------------------------------------
  startSwing(time) {
    this.swing = { start: time, hit: new Set(), thrown: false };
    this.stroke = this.nextPaint();
    this.swoosh.setTint(this.stroke);
    GAME.sfx('swing');
  }

  /** The colour of the next stroke: the kid's own, or the paint from the album. */
  nextPaint() {
    const c = GAME.progress.paint().colors;
    this.strokes = (this.strokes || 0) + 1;
    return c ? c[this.strokes % c.length] : this.char.color;
  }

  /** Which frame of the stroke shows t ms into it; -1 when done. */
  slashFrame(t) {
    const ms = GAME.COMBAT.slashMs;
    let acc = 0;
    for (let i = 0; i < ms.length; i++) { acc += ms[i]; if (t < acc) return i; }
    return -1;
  }

  updateSwing(time) {
    const s = this.swing, C = GAME.COMBAT;
    if (!s) { this.swoosh.setVisible(false); return; }
    const t = time - s.start, ms = C.slashMs, total = ms.reduce((a, b) => a + b, 0);
    if (t >= total) { this.swing = null; this.swoosh.setVisible(false); return; }
    const strikeAt = ms.slice(0, C.hitFrame).reduce((a, b) => a + b, 0);
    const from = strikeAt - C.hitLead, to = strikeAt + ms[C.hitFrame] + (ms[C.hitFrame + 1] || 0) / 2;
    const p = this.player, f = this.facing, fig = this.char.figure[1], reach = this.char.attackReach;
    if (t < from) { this.swoosh.setVisible(false); return; }
    const sc = Phaser.Math.Clamp(fig / 66, 0.6, 1);
    this.swoosh.setVisible(true)
      .setPosition(Math.round(p.x + f * 6 * sc), Math.round(p.y - fig * 0.55))
      .setScale(f * sc, sc).setAlpha(Math.max(0, 1 - (t - from) / (total - from)));
    if (!s.thrown) {
      s.thrown = true;
      if (this.hero.power === 'wave') this.wail(s);
      else this.paint.throwSplat(p.x + f * (reach - 14), p.y - fig * 0.5, f, this.stroke,
        GAME.PAINT.splatRange * (this.hero.power === 'wall' ? 1.65 : 1));
    }
    if (t <= to) {
      const back = p.x - f * 6, top = p.y - fig - 8;
      this.paint.touch(new Phaser.Geom.Rectangle(f > 0 ? back : back - reach - 6, top, reach + 6, p.y + 4 - top), f, 'swing', s.hit);
    }
  }

  /** Baltazar's cry: a ring of paint, all around him. */
  wail(s) {
    const p = this.player, r = 86, y = p.y - 18;
    GAME.sfx('wave');
    this.fx.say(p.x, p.y - 48, '¡BUAAA!');
    this.fx.ring(p.x, y, this.stroke, r, 380);
    this.time.delayedCall(90, () => this.fx.ring(p.x, y, 0xffffff, r * 0.8, 340));
    this.cameras.main.shake(130, 0.004);
    for (let i = 0; i < 10; i++) this.fx.splash(p.x + Math.cos(i * 0.63) * r * 0.6, y + Math.sin(i * 0.63) * r * 0.4, this.nextPaint(), 1);
    this.paint.touch(new Phaser.Geom.Rectangle(p.x - r, y - r * 0.72, r * 2, r * 1.35), this.facing, 'wave', s.hit);
  }

  // --- getting hurt ------------------------------------------------------------------------
  checkEnemyContact(time) {
    const p = this.player, b = p.body, hero = this.hero;
    const pr = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const er = e.bounds();
      if (!Phaser.Geom.Intersects.RectangleToRectangle(pr, er)) continue;
      // Landing on top beats it and bounces you -- you never need the button.
      const above = b.velocity.y > 30 && b.bottom - er.top < 16;
      if (e.solid && above && e.stompable !== false && !hero.pound) {
        e.hit(p.x < e.sprite.x ? 1 : -1, 'stomp');
        const up = e.bouncy || 1;
        b.setVelocityY(-up * (this.controls.held('jump') ? GAME.MOVE.jump * 0.95 : GAME.COMBAT.stompBounce));
        this.jumpCut = false; hero.airJump = hero.airDash = true;
        this.lastGround = -9999;
        GAME.sfx('stomp');
      } else if (e.harmful && !hero.mighty) this.hurt(e.sprite.x, time);
    }
  }

  checkHazards(time) {
    const p = this.player, b = p.body;
    for (const s of this.spikes) {
      if (Math.abs(p.x - s.x) < b.halfWidth + 5 && p.y > s.y - 11 && b.top < s.y) { GAME.sfx('spike'); this.hurt(s.x, time, true); break; }
    }
    for (const a of this.arrows) {
      if (Math.abs(p.x - a.x) < 16 && Math.abs(p.y - a.y) < 18 && time > (a.next || 0)) {
        a.next = time + 500;
        this.hero.boost(GAME.ARROW.speed, GAME.ARROW.ms, time);
        this.facing = 1;
        GAME.sfx('arrow');
        this.fx.splash(a.x, a.y - 6, this.world.color, 8);
        this.tweens.add({ targets: a, scaleX: 1.35, duration: 90, yoyo: true });
      }
    }
  }

  hurt(fromX, time, upward) {
    if (time < this.invulnUntil || this.busy) return;
    const C = GAME.COMBAT, b = this.player.body;
    if (this.kite) this.releaseKite(time, false);
    this.hero.reset();
    if (this.shield) {
      this.shield = false;
      this.invulnUntil = time + 1200;
      this.fx.bubbles(this.player.x, this.player.y - 26, 9);
      GAME.sfx('shield');
      if (upward) b.setVelocityY(-C.knockY * 1.3);
      return;
    }
    GAME.sfx('hurt');
    this.hearts = Math.max(0, this.hearts - 1);
    this.drawHearts();
    this.invulnUntil = time + C.hurtMs;
    this.knockUntil = time + 240;
    this.swing = null;
    this.combo = 0;
    b.setVelocity((this.player.x < fromX ? -1 : 1) * C.knockX * (this.swim ? 0.7 : 1), -C.knockY * (this.swim ? 0.4 : upward ? 1.3 : 1));
    this.cameras.main.shake(120, 0.006);
    if (this.hearts <= 0) this.backToHat(GAME.COMBAT.hearts);
  }

  fellInPit() {
    GAME.sfx('fall');
    this.backToHat(this.hearts > 1 ? this.hearts - 1 : GAME.COMBAT.hearts);
  }

  /** Fade, reappear at the last hat, fade back in. */
  backToHat(hearts) {
    if (this.kite) this.releaseKite(this.time.now, false);
    this.hero.reset();
    this.hearts = hearts;
    this.busy = true;
    const cam = this.cameras.main;
    cam.fadeOut(260, 18, 12, 32);
    cam.once('camerafadeoutcomplete', () => {
      const p = this.player;
      p.setPosition(this.respawn.x, this.respawn.y - 1);
      p.body.setVelocity(0, 0);
      this.swing = null; this.facing = 1; this.look = 0;
      this.drawHearts();
      this.invulnUntil = this.time.now + 1000;
      if (this.friend) this.friend.reset(p.x, p.y);
      cam.centerOn(p.x, p.y);
      cam.fadeIn(300, 18, 12, 32);
      this.busy = false;
    });
  }

  // --- drops and hearts ------------------------------------------------------------------------
  addPickup(kind, x, y) {
    const img = this.add.image(x, y, kind, 0).setDepth(5);
    if (kind === 'drop') img.setTint(!this.world.rainbow ? this.world.color : [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff][Math.round(x / 16) % 6]);
    this.tweens.add({ targets: img, y: y - 3, duration: 640, delay: (x * 3) % 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const pk = { kind, img, live: true, readyAt: 0 };
    this.pickups.push(pk);
    return pk;
  }

  /** A beaten enemy lets go of a heart -- when the kid could use one. */
  dropReward(x, y) {
    if (this.hearts < GAME.COMBAT.hearts) this.dropHeart(x, y, this.player.x);
  }

  dropHeart(x, y, towardX) {
    const pk = this.addPickup('heart', x, y);
    pk.readyAt = this.time.now + 250;
    this.tweens.killTweensOf(pk.img);
    const tx = x + Phaser.Math.Clamp(towardX - x, -40, 40);
    this.tweens.add({ targets: pk.img, x: tx, duration: 420 });
    this.tweens.add({ targets: pk.img, y: y - 22, duration: 210, yoyo: true, ease: 'Quad.easeOut' });
  }

  checkPickups(time) {
    const b = this.player.body, now = this.time.now, cx = b.center.x, cy = b.center.y;
    for (const pk of this.pickups) {
      if (!pk.live || now < pk.readyAt) continue;
      const dx = pk.img.x - cx, dy = pk.img.y - cy;
      if (Math.abs(dx) > b.halfWidth + 13 || Math.abs(dy) > b.halfHeight + 13) continue;
      pk.live = false;
      this.tweens.killTweensOf(pk.img);
      if (pk.kind === 'drop') this.takeDrop(pk, time);
      else {
        this.hearts = Math.min(GAME.COMBAT.hearts, this.hearts + 1);
        this.drawHearts();
        GAME.sfx('heart');
        this.fx.sparkles(pk.img.x, pk.img.y, 0xff7fb2, 8);
        this.tweens.add({ targets: pk.img, y: pk.img.y - 14, alpha: 0, duration: 200, onComplete: () => pk.img.destroy() });
      }
    }
    this.pickups = this.pickups.filter(p => p.live);
    const s = this.star;
    if (s && !s.taken && Math.abs(s.img.x - cx) < b.halfWidth + 13 && Math.abs(s.img.y - cy) < b.halfHeight + 13) this.takeStar();
  }

  /** Drops taken in a row climb a scale; ten of them make a bubble. */
  takeDrop(pk, time) {
    this.combo = time - this.comboAt < 1300 ? this.combo + 1 : 0;
    this.comboAt = time;
    this.drops++;
    GAME.sfx('drop', { n: this.combo });
    this.fx.splash(pk.img.x, pk.img.y, pk.img.tintTopLeft, 3);
    this.tweens.add({ targets: pk.img, x: this.player.x, y: this.player.y - 40, scale: 0.2, duration: 130, onComplete: () => pk.img.destroy() });
    this.drawDrops();
    if (this.drops === this.dropTotal) this.fx.say(this.player.x, this.player.y - 74, '¡Todas las gotas!');
    if (this.drops % 10) return;
    if (this.shield) { this.hearts = Math.min(GAME.COMBAT.hearts, this.hearts + 1); this.drawHearts(); GAME.sfx('heart'); return; }
    this.shield = true;
    GAME.sfx('shield');
    this.fx.say(this.player.x, this.player.y - 68, '¡Burbuja!');
  }

  drawShield(time) {
    const g = this.aura.clear();
    if (!this.shield || this.finishing) return;
    const p = this.player, r = Math.round(this.char.figure[1] * 0.58 + Math.sin(time / 180) * 2), y = Math.round(p.body.center.y - 2);
    g.fillStyle(0xbff4ff, 0.10).fillCircle(p.x, y, r);
    g.lineStyle(2, 0xbff4ff, 0.8).strokeCircle(p.x, y, r);
    g.lineStyle(2, 0xffffff, 0.9).beginPath().arc(p.x, y, r - 5, 3.6, 4.5).strokePath();
  }

  // --- the grandmother's hats ----------------------------------------------------------------------
  addHat(x, y) {
    const img = this.add.sprite(x, y + 1, 'hat', 0).setOrigin(0.5, 1).setDepth(4);
    this.saves.push({ x, y, img, on: false, nextRise: 0 });
  }

  checkHats(time) {
    const p = this.player;
    for (const s of this.saves) {
      if (time > s.nextRise) { this.fx.rise(s.x, s.y - 18, s.on ? 0xffc53d : 0x9fb4ff); s.nextRise = time + (s.on ? 420 : 300); }
      // Walking through it or flying over it both count, like crossing a line.
      if (s.on || Math.abs(p.x - s.x) > 20 || p.y > s.y + 8) continue;
      s.on = true;
      s.img.setFrame(1);
      this.respawn = { x: s.x, y: s.y };
      this.hearts = GAME.COMBAT.hearts;
      this.drawHearts();
      GAME.sfx('hat');
      this.tweens.add({ targets: s.img, scaleY: 1.35, duration: 110, yoyo: true });
      this.fx.sparkles(s.x, s.y - 20, 0xffc53d, 14);
      this.greet(s);
    }
  }

  /** She peeks out of the hat, waves, and goes back in. */
  greet(s) {
    const lines = GAME.STORY.cheers, line = lines[(this.stage.i * 3 + this.saves.indexOf(s)) % lines.length].replace('{n}', this.char.name);
    this.fx.say(s.x, s.y - 92, line, 1700);
    if (!this.textures.exists('abuela')) return;
    const a = this.add.sprite(s.x, s.y - 14, 'abuela', 2).setOrigin(0.5, 1).setDepth(3.5).setAlpha(0).setScale(0.4);
    if (this.anims.exists('abuela-wave')) a.play('abuela-wave');
    this.tweens.add({ targets: a, alpha: 0.95, scale: 1, y: s.y - 20, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: a, alpha: 0, scale: 0.4, y: s.y - 12, delay: 1700, duration: 220, onComplete: () => a.destroy() });
  }

  // --- her advice -----------------------------------------------------------------------------------
  addTip(x, y, text) {
    const g = this.add.graphics().setDepth(4).setPosition(x, y);
    g.fillStyle(0x1c1226).fillCircle(0, 0, 11).fillStyle(0xffc53d).fillCircle(0, 0, 9);
    const q = GAME.text(this, x + 1, y + 1, '?', 11, '#5a2a12').setOrigin(0.5).setDepth(4.1);
    this.tweens.add({ targets: [g, q], y: '-=5', duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.tips.push({ x, y, text, seen: false });
  }

  checkTips() {
    const p = this.player;
    for (const t of this.tips) {
      const near = Math.abs(p.x - t.x) < 44 && Math.abs(p.y - 30 - t.y) < 80;
      if (near && !t.near) this.showTip(t.text);
      t.near = near;
    }
  }

  showTip(text) {
    if (this.tip) { this.tweens.killTweensOf(this.tip); this.tip.destroy(); }
    if (!GAME.Device.touch) { this.showSmallTip(text); return; }
    const U = GAME.UI, face = this.textures.exists('abuela_face');
    const t = U.text(this, face ? 34 : 0, 0, text, { size: 18, wrap: 340 });
    const w = Math.ceil(Math.max(180, t.width + (face ? 116 : 44)) / 8) * 8, h = Math.ceil(Math.max(face ? 66 : 40, t.height + 24) / 8) * 8;
    const parts = [U.panel(this, 0, 0, w, h, { tone: this.world.color })];
    if (face) { parts.push(this.add.image(-w / 2 + 40, 0, 'abuela_face', 0)); t.x = Math.round(-w / 2 + 76 + t.width / 2); }
    this.popTip([...parts, t], 82, text);
  }

  /** On a computer's big screen: one slim strip under the counters, with just
   *  her face. The letters keep their size, the smallest that stays sharp. */
  showSmallTip(text) {
    const U = GAME.UI, S = 34, face = this.textures.exists('abuela_face');
    const t = U.text(this, 0, 0, text, { size: 18, wrap: 400 }), room = face ? S + 8 : 0;
    const w = Math.ceil((t.width + room + 24) / 8) * 8, h = Math.ceil(Math.max(face ? S - 4 : 24, t.height + 8) / 2) * 2;
    const parts = [U.panel(this, 0, 0, w, h, { tone: this.world.color, shadow: 2 })];
    if (face) {
      const tex = this.textures.get('abuela_face');
      if (!tex.has('close')) tex.add('close', 0, 14, 24, S, S);
      parts.push(this.add.image(-w / 2 + 6 + S / 2, -3, 'abuela_face', 'close'));
      t.x = Math.round(room / 2);
    }
    this.popTip([...parts, t], 46, text);
  }

  popTip(parts, y, text) {
    const U = GAME.UI, box = this.tip = U.pin(this.add.container(320, y, parts)).setDepth(995).setAlpha(0);
    GAME.sfx('say');
    this.tweens.add({ targets: box, alpha: 1, y: y + 10, duration: 200, ease: 'Back.easeOut' });
    this.tweens.add({ targets: box, alpha: 0, delay: 2600 + text.length * 45, duration: 300, onComplete: () => { box.destroy(); if (this.tip === box) this.tip = null; } });
  }

  // --- the great page ------------------------------------------------------------------------------------
  addGoal(x, y) {
    const img = this.add.sprite(x, y + 1, 'easel', 0).setOrigin(0.5, 1).setDepth(4);
    this.goal = { x, y, img, nextRise: 0 };
  }

  checkGoal() {
    const k = this.goal, p = this.player;
    if (!k || this.finishing) return;
    if (this.time.now > k.nextRise) { this.fx.rise(k.x, k.y - 50, 0xffd25a); k.nextRise = this.time.now + 200; }
    // No need to paint it: arriving, even mid-jump, counts.
    if (Math.abs(p.x - k.x) < 34 && Math.abs(p.y - k.y) < (this.swim ? 400 : 80)) this.finish();
  }

  /** The boss calls this once, when its goodbye is over. */
  bossDown() {
    if (this.finishing) return;
    this.finish();
  }

  /** The page is painted, and its colour runs over the whole level. */
  finish() {
    if (this.finishing) return;
    if (this.kite) this.releaseKite(this.time.now, false);
    this.hero.reset();
    this.busy = this.finishing = true;
    this.shield = false;
    this.swing = null;
    const p = this.player, c = this.char, k = this.goal, x = k ? k.x : p.x, y = k ? k.y - 44 : p.y - 40;
    p.body.setVelocityX(0);
    if (k) this.facing = k.x >= p.x ? 1 : -1;
    p.anims.stop(); p.setTexture(GAME.sheetKey(c, 'attack'), 1);
    if (GAME.Audio) GAME.Audio.music(null);
    this.time.delayedCall(260, () => {
      p.setTexture(GAME.sheetKey(c, 'attack'), 2);
      GAME.sfx('splat');
      if (k) { k.img.setFrame(1); this.tweens.add({ targets: k.img, scaleX: 1.12, scaleY: 0.92, duration: 90, yoyo: true, repeat: 1 }); }
      this.cameras.main.flash(320, 255, 250, 225);
      this.fx.confetti(x, y, [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff, 0xff7eb6], 60);
      this.fx.ring(x, y, this.world.color, 150, 700);
      this.paint.reach(this.levelW + 400);
      GAME.sfx('win');
      this.enemies.filter(e => e.alive).forEach((e, i) => this.time.delayedCall(80 + i * 90, () => e.alive && e.defeat()));
    });
    // A little dance: hop, hop, hop.
    this.time.delayedCall(640, () => {
      p.setTexture(GAME.sheetKey(c, 'jump'), 2);
      const hop = n => {
        if (!n || !p.active) return;
        p.body.setVelocityY(this.swim ? -90 : -250);
        p.setTexture(GAME.sheetKey(c, 'jump'), 2);
        this.facing *= -1;
        this.time.delayedCall(430, () => hop(n - 1));
      };
      hop(4);
    });
    this.time.delayedCall(2500, () => this.showResults());
  }

  showResults() {
    const s = this.stage, P = GAME.progress, first = !P.sealed(s.id);
    P.seal(s.id);
    if (this.dropTotal) P.addCoins(s.id, Math.floor(100 * this.drops / this.dropTotal));
    const r = { stage: s, char: this.char, drops: this.drops, dropTotal: this.dropTotal, pages: P.gems(s.id),
      star: P.star(s.id), newStar: !!(this.star && this.star.taken && !this.star.had), first,
      timeMs: this.time.now - this.startedAt, next: P.next(s.i) };
    if (GAME.Results) GAME.Results.show(this, r);
    else this.scene.start('worlds', { characterId: this.char.id });
  }

  // --- the welcome ---------------------------------------------------------------------------------------
  announce() {
    const U = GAME.UI, s = this.stage, tone = this.world.color;
    const t = U.text(this, 0, -8, s.name, { size: 27 }), u = U.text(this, 0, 16, this.boss ? '¡Cuidado!' : this.world.name, { size: 18, color: U.dark(tone, 0.45) });
    const w = Math.ceil((Math.max(t.width, u.width) + 64) / 8) * 8;
    const box = U.pin(this.add.container(320, -50, [U.panel(this, 0, 2, w, 58, { tone }), t, u])).setDepth(995);
    this.tweens.add({ targets: box, y: 88, duration: 480, ease: 'Back.easeOut' });
    this.tweens.add({ targets: box, y: -60, delay: 2300, duration: 320, ease: 'Back.easeIn', onComplete: () => box.destroy() });
  }

  /** Specks adrift in the air (or bubbles in the sea). */
  motes() {
    for (let i = 0; i < 18; i++) {
      const m = this.add.image((i * 137) % 640, 40 + (i * 53) % 300, this.swim ? 'bubble' : 'sparkle').setScrollFactor(0)
        .setDepth(1.2).setTint(this.world.color).setAlpha(0.5);
      if (this.swim) m.setScale(0.12 + (i % 4) * 0.08);
      this.tweens.add({ targets: m, y: m.y - (this.swim ? 90 : 32), x: m.x + 15, alpha: 0.05,
        duration: 1700 + i * 97, repeat: -1, yoyo: !this.swim, ease: 'Sine.easeInOut' });
    }
  }

  // --- hud ---------------------------------------------------------------------------------------------------
  buildHud() {
    const W = GAME.WORLD.width, D = 1000, fix = o => o.setScrollFactor(0).setDepth(D);
    this.heartIcons = [];
    for (let i = 0; i < GAME.COMBAT.hearts; i++) this.heartIcons.push(fix(this.add.image(16 + i * 15, 15, 'heart', 0)));
    fix(this.add.image(15, 34, 'drop').setTint(this.world.color));
    this.dropText = fix(GAME.text(this, 26, 30, '', 8, '#ffffff').setStroke('#2a1220', 4));
    this.dropBar = fix(this.add.graphics());
    this.pageIcons = [];
    if (!this.boss) {
      for (let i = 0; i < 3; i++) this.pageIcons.push(fix(this.add.sprite(W / 2 - 40 + i * 25, 17, 'page', 1)));
      this.starIcon = this.star ? fix(this.add.image(W / 2 + 40, 17, 'star')) : null;
    }
    this.drawPages(); this.drawDrops(); this.drawHearts();
    this.bossBar = this.boss ? fix(this.add.graphics()) : null;
    this.bossName = this.boss ? GAME.UI.text(this, W / 2, 34, this.boss.name || this.stage.name, { size: 18, color: 0xfffaea, stroke: 0x2a1f3d, strokeW: 5, depth: D }) : null;
    this.bossShown = 0;
    // Big enough for a small finger. It pauses and asks: play on, the book, another kid.
    GAME.UI.button(this, W - 30, 24, 46, 38, { icon: 'pause', depth: D }, () => this.openMenu());
  }

  drawHud() {
    if (!this.bossBar) return;
    // Bar and name come up when the fight starts.
    const on = this.boss.active !== false || this.bossShown > 0.5;
    this.bossBar.setVisible(on); this.bossName.setVisible(on);
    if (!on) return;
    const b = this.boss, W = GAME.WORLD.width, k = Phaser.Math.Clamp(b.hp / b.maxHp, 0, 1);
    this.bossShown += (k - this.bossShown) * 0.12;
    this.bossBar.clear().fillStyle(0x1c1226, 0.85).fillRoundedRect(W / 2 - 122, 9, 244, 12, 6)
      .fillStyle(0xfff3d6, 0.25).fillRoundedRect(W / 2 - 119, 12, 238, 6, 3);
    if (this.bossShown > 0.02) this.bossBar.fillStyle(this.world.color).fillRoundedRect(W / 2 - 119, 12, Math.max(6, 238 * this.bossShown), 6, 3);
  }

  drawPages() {
    const got = GAME.progress.gems(this.stage.id);
    this.pageIcons.forEach((ic, i) => (got.includes(i) ? ic.clearTint().setAlpha(1) : ic.setTintFill(0x1c1226).setAlpha(0.45)));
    if (!this.starIcon) return;
    if (GAME.progress.star(this.stage.id)) this.starIcon.clearTint().setAlpha(1); else this.starIcon.setTintFill(0x1c1226).setAlpha(0.45);
  }

  drawDrops() {
    this.dropText.setText(this.dropTotal ? this.drops + '/' + this.dropTotal : '');
    const g = this.dropBar.clear();
    if (!this.dropTotal) return;
    for (let i = 0; i < 10; i++) g.fillStyle(i < this.drops % 10 ? 0xbff4ff : 0x1c1226, i < this.drops % 10 ? 1 : 0.4).fillRect(10 + i * 7, 44, 5, 4);
  }

  drawHearts() { this.heartIcons.forEach((h, i) => h.setFrame(i < this.hearts ? 0 : 1)); }

  // --- pause -----------------------------------------------------------------------------------------------------
  openMenu() {
    if (this.menu || this.finishing) return;
    const U = GAME.UI, W = GAME.WORLD.width, H = GAME.WORLD.height, D = 3000;
    this.physics.world.pause();
    this.time.paused = true;
    this.tweens.pauseAll();
    this.anims.pauseAll();
    this.uiState.open = true;                              // its opening delay runs on the paused clock
    if (GAME.Audio) GAME.Audio.duck(true);
    const go = (scene, data) => { this.closeMenu(); this.scene.start(scene, data); };
    const put = (o, d) => o.setScrollFactor(0).setDepth(D + d);
    const dim = put(this.add.rectangle(0, 0, W, H, 0x1c1226, 0.72).setOrigin(0), 0).setInteractive();    // swallows taps behind
    const kid = put(this.add.image(136, 214, GAME.portraitKey(this.char)).setOrigin(0.5, 1), 2).setY(178);
    kid.setScale(Math.min(1, 112 / kid.height));
    const buttons = [
      U.button(this, 360, 134, 288, 54, { label: 'Seguir', icon: 'play', color: U.GO, size: 27, depth: D + 3 }, () => this.closeMenu()),
      U.button(this, 286, 200, 140, 48, { label: 'El libro', icon: 'map', depth: D + 3 }, () => go('worlds', { characterId: this.char.id })),
      U.button(this, 434, 200, 140, 48, { label: 'Personajes', icon: 'kids', depth: D + 3 }, () => go('select')),
      U.button(this, 286, 260, 140, 48, { label: 'De nuevo', icon: 'retry', depth: D + 3 }, () => go('play', { characterId: this.char.id, worldId: this.stage.id })),
    ];
    // On a computer the sound button makes room for the full-screen one.
    if (GAME.Device.touch || !GAME.Device.canFill()) buttons.push(U.soundButton(this, 434, 260, D + 3));
    else buttons.push(U.soundButton(this, 402, 260, D + 3), U.screenButton(this, 466, 260, D + 3));
    this.menu = [dim, put(U.panel(this, W / 2, H / 2, 512, 272, { kind: 'paper', seed: 4 }), 1), kid,
      put(U.text(this, W / 2 + 40, 78, 'Pausa', { size: 36 }), 2),
      put(U.text(this, 136, 194, this.char.power.name, { size: 18, color: U.dark(this.char.color, 0.35) }), 2),
      put(U.text(this, 136, 208, this.char.power.how, { size: 18, wrap: 136, oy: 0 }), 2),
      ...buttons,
    ];
    this.menuFocus = U.focus(this, buttons);
  }

  closeMenu() {
    if (!this.menu) return;
    this.menuFocus.destroy();
    this.menu.forEach(m => m.destroy());
    this.menu = null;
    this.physics.world.resume();
    this.time.paused = false;
    this.tweens.resumeAll();
    this.anims.resumeAll();
    if (GAME.Audio) GAME.Audio.duck(false);
    this.controls.settle();
  }
};

/* Shown for a stage whose map isn't written yet. */
GAME.EMPTY_LEVEL = Array.from({ length: 24 }, (_, y) => (y < 21 ? (y === 20 ? '...P..................................K.....' : '.'.repeat(44)) : 'G'.repeat(44))).join('\n');

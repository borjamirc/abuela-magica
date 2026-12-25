/* ---------------------------------------------------------------------------
 * Moving platforms.
 *
 * In the level text, 'M' is a platform that slides right over the '-' after
 * it and back; 'V' rises over the '|' above it and back down. Both ease in
 * and out at the ends (a sine), so a kid can see where it will stop and step
 * on while it's slow.
 *
 * Only the top is solid, like a ledge: you can jump up through it from below.
 * A kid standing on it moves with it, up, down and sideways.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.MOVER = {
  speed: 46,             // px/s average along the track
  minPeriodMs: 3200,     // there and back, for short tracks
};

GAME.Mover = class Mover {
  /** (x, y) = top-left of the platform at its start; (dx, dy) = travel. */
  constructor(scene, x, y, dx, dy) {
    this.scene = scene;
    const meta = scene.worldMeta.mover;
    const surface = meta ? meta.surface : 0;
    const s = scene.physics.add.image(x, y - surface, scene.world.id + '-mover').setOrigin(0, 0).setDepth(2);
    const b = s.body;
    b.setAllowGravity(false).setImmovable(true);
    b.moves = false;                       // positioned by update(), not by velocity
    b.setSize(s.width, 8).setOffset(0, surface);
    b.checkCollision.down = false; b.checkCollision.left = false; b.checkCollision.right = false;
    this.sprite = s;
    this.x0 = s.x; this.y0 = s.y; this.dx = dx; this.dy = dy;
    const dist = Math.hypot(dx, dy);
    this.period = Math.max(GAME.MOVER.minPeriodMs, (2 * dist / GAME.MOVER.speed) * 1000);
    this.elapsed = 0;
    // Trace the centre of the route, including both stops. A first-time
    // rider can see how far an elevator will climb before stepping on it.
    const rail = scene.add.graphics().setDepth(1.5);
    const n = Math.max(1, Math.round(dist / 10));
    for (let i = 0; i <= n; i++) {
      const u = Math.round(x + s.width / 2 + dx * i / n);
      const v = Math.round(y + 5 + dy * i / n);
      const r = i === 0 || i === n ? 4 : 2;
      rail.fillStyle(0x26193f, 0.6).fillRect(u - r, v - r, r * 2, r * 2);
      rail.fillStyle(0xffedb5, 0.9).fillRect(u - r + 1, v - r + 1, r * 2 - 2, r * 2 - 2);
    }
  }

  /** Where the platform should be at time t: 0 -> 1 -> 0 along the track. */
  at(t) {
    const k = (1 - Math.cos((2 * Math.PI * t) / this.period)) / 2;
    return { x: this.x0 + this.dx * k, y: this.y0 + this.dy * k };
  }

  /** riders: the sprites that can stand on it (the kid, their friend). */
  update(time, delta, riders) {
    // Gameplay can be paused under the menu. Never teleport a rider
    // forward by the time the menu stayed open.
    this.elapsed += delta;
    const s = this.sprite, p = this.at(this.elapsed);
    const dx = p.x - s.x, dy = p.y - s.y;
    // Placed exactly on its track every frame (driving it with velocity
    // overshot whenever physics ran two steps in one frame), and whoever is
    // standing on it is carried by the same amount.
    const on = riders.filter(r => r.body && r.body.enable && this.riding(r.body));
    s.setPosition(p.x, p.y);
    s.body.updateFromGameObject();
    // Only the sprite: Arcade copies it into the body at the next step (syncing
    // the body here as well makes postUpdate apply the carry twice).
    for (const r of on) { r.x += dx; r.y += dy; }
  }

  riding(pb) {
    const b = this.sprite.body;
    return pb.velocity.y >= -1 && pb.right > b.left + 2 && pb.left < b.right - 2 &&
      Math.abs(pb.bottom - b.top) < 6;
  }
};

/* ---------------------------------------------------------------------------
 * Crumbling ice ('C' in the level text, 4 tiles wide, placed by its top-left
 * corner). Stand on it and it shivers for a moment, then cracks and drops;
 * a few seconds later it freezes back into place. Only the top is solid.
 * ------------------------------------------------------------------------- */
/** A beat platform: 4 tiles of neon that come and go with the
 *  music. Group 1 glows pink, group 2 cyan (see GAME.BEAT). While it's gone
 *  a faint ghost shows where it will come back. */
GAME.Beat = class Beat {
  constructor(scene, x, y, group) {
    this.scene = scene;
    this.group = group;
    const meta = scene.worldMeta.beat || { surface: 0 };
    const s = scene.physics.add.image(x, y - meta.surface, scene.world.id + '-beat', group - 1)
      .setOrigin(0, 0).setDepth(2);
    const b = s.body;
    b.setAllowGravity(false).setImmovable(true);
    b.moves = false;
    b.setSize(s.width, 8).setOffset(0, meta.surface);
    b.checkCollision.down = false; b.checkCollision.left = false; b.checkCollision.right = false;
    this.sprite = s;
    // A soft glow that pulses on every beat.
    this.glow = scene.add.rectangle(s.x - 3, s.y - 3, s.width + 6, s.height + 6, group === 1 ? 0xff4fb0 : 0x3fe6ff, 1)
      .setOrigin(0, 0).setDepth(1.7).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    this.on = true;
    this.timer = scene.add.graphics().setDepth(3);
  }

  riding(pb) { return GAME.Mover.prototype.riding.call(this, pb); }

  /** Is this group there on beat n? */
  static isOn(group, n) { return !!GAME.BEAT.on[group][((n % 4) + 4) % 4]; }

  /** The clock the platforms dance to: the song itself while it's playing,
   *  so they really land on the beat; the scene's clock when it's muted. */
  static clock(scene) {
    const t = GAME.Beat.useMusic && GAME.Audio && GAME.Audio.clock();
    return t === null || t === undefined || t === false ? scene.time.now : t;
  }

  update(time) {
    const B = GAME.BEAT, s = this.sprite;
    const n = Math.floor(time / B.beatMs), t = (time % B.beatMs) / B.beatMs;
    const on = Beat.isOn(this.group, n), next = Beat.isOn(this.group, n + 1);
    if (on !== this.on) {
      this.on = on;
      s.body.enable = on;
      if (on) s.body.updateFromGameObject();
      this.scene.fx.sparkles(s.x + s.width / 2, s.y + 4, this.group === 1 ? 0xff7fc8 : 0x7ff0ff, on ? 6 : 4);
    }
    // A shrinking strip forewarns of the drop without rapid flashing.
    this.timer.clear();
    if (on && !next) {
      const w = Math.ceil((1 - t) * (s.width - 4));
      this.timer.fillStyle(0x201031).fillRect(s.x, s.body.top, s.width, 4)
        .fillStyle(0xffde74).fillRect(s.x + 2, s.body.top + 1, w, 2);
    }
    s.setAlpha(on ? (next ? 1 : 1 - t * 0.32) : 0.13 + 0.24 * t);
    this.glow.setAlpha(on ? Math.max(0, 0.32 - t) : 0);
  }
};

GAME.Crumble = class Crumble {
  constructor(scene, x, y) {
    this.scene = scene;
    const meta = scene.worldMeta.crumble || { surface: 0 };
    const s = scene.physics.add.image(x, y - meta.surface, scene.world.id + '-crumble').setOrigin(0, 0).setDepth(2);
    const b = s.body;
    b.setAllowGravity(false).setImmovable(true);
    b.moves = false;
    b.setSize(s.width, 8).setOffset(0, meta.surface);
    b.checkCollision.down = false; b.checkCollision.left = false; b.checkCollision.right = false;
    this.sprite = s;
    this.x0 = s.x; this.y0 = s.y;
    this.state = 'solid';
    this.until = 0;
    this.timer = scene.add.graphics().setDepth(3);
    this.elapsed = 0;
  }

  riding(pb) { return GAME.Mover.prototype.riding.call(this, pb); }

  update(time, riders) {
    const s = this.sprite, C = GAME.CRUMBLE;
    this.elapsed += this.lastUpdate === undefined ? 0 : Math.min(100, time - this.lastUpdate);
    this.lastUpdate = time;
    time = this.elapsed;
    if (this.state === 'solid') {
      if (riders.some(r => r.body && r.body.enable && this.riding(r.body))) {
        this.state = 'shaking'; this.until = time + C.shakeMs;
      }
    } else if (this.state === 'shaking') {
      s.x = this.x0 + (Math.floor(time / 45) % 2 ? 1 : -1);
      const w = Math.max(0, Math.ceil((this.until - time) / C.shakeMs * (s.width - 4)));
      this.timer.clear().fillStyle(0x311736).fillRect(s.x, s.body.top, s.width, 4)
        .fillStyle(0xffb565).fillRect(s.x + 2, s.body.top + 1, w, 2);
      if (time > this.until) this.fall(time);
    } else if (this.state === 'gone' && time > this.until) {
      // Come back only when nobody is standing where it will appear.
      const home = new Phaser.Geom.Rectangle(this.x0, this.y0 - 8, s.width, s.height + 8);
      const blocked = riders.some(r => r.body && Phaser.Geom.Intersects.RectangleToRectangle(home,
        new Phaser.Geom.Rectangle(r.body.x, r.body.y, r.body.width, r.body.height)));
      if (!blocked) this.restore();
    }
  }

  fall(time) {
    const s = this.sprite, sc = this.scene;
    this.state = 'gone'; this.until = time + GAME.CRUMBLE.goneMs;
    this.timer.clear();
    s.x = this.x0;
    s.body.enable = false;
    sc.fx.sparkles(s.x + s.width / 2, s.y + 6, 0xdff4ff, 10);
    sc.tweens.add({ targets: s, y: this.y0 + 70, alpha: 0, duration: 450, ease: 'Quad.easeIn' });
  }

  restore() {
    const s = this.sprite;
    this.state = 'solid';
    this.scene.tweens.killTweensOf(s);
    s.setPosition(this.x0, this.y0).setAlpha(0);
    s.body.enable = true;
    s.body.updateFromGameObject();
    this.scene.tweens.add({ targets: s, alpha: 1, duration: 300 });
    this.scene.fx.sparkles(s.x + s.width / 2, s.y + 4, 0xdff4ff, 6);
  }
};
GAME.Beat.useMusic = true;

/* ---------------------------------------------------------------------------
 * A jet ('u' with '|' above it, 3 tiles wide): a watering can, a geyser, a
 * current, a fan. Step in and it carries you to the top and holds you there.
 * ------------------------------------------------------------------------- */
GAME.Jet = class Jet {
  constructor(scene, x, y, height) {
    this.scene = scene;
    const T = GAME.WORLD.tile;
    this.box = new Phaser.Geom.Rectangle(x, y + T - height, 3 * T, height);
    this.g = scene.add.graphics().setDepth(2.5);
    this.seed = x * 0.37;
    this.heard = 0;
  }

  update(time, riders) {
    const B = this.box, cam = this.scene.cameras.main;
    if (B.right < cam.scrollX - 60 || B.left > cam.scrollX + GAME.WORLD.width + 60) { this.g.clear(); return; }
    const c = this.scene.world.color, g = this.g.clear();
    g.fillStyle(c, 0.16).fillRect(B.x + 5, B.y + 6, B.width - 10, B.height - 6);
    g.fillStyle(0xffffff, 0.16).fillRect(B.x + 13, B.y + 6, B.width - 26, B.height - 6);
    // Streaks running upward, and foam at the top.
    for (let i = 0; i < 11; i++) {
      const u = ((time * (0.16 + 0.02 * (i % 4)) + i * 71 + this.seed) % B.height);
      const h = 10 + (i % 3) * 6, top = Math.max(B.y + 4, B.bottom - u - h);
      g.fillStyle(i % 2 ? 0xffffff : c, 0.75).fillRect(Math.round(B.x + 7 + (i * 13) % (B.width - 14)), Math.round(top), 2, Math.min(h, Math.max(0, B.bottom - top)));
    }
    for (let i = 0; i < 7; i++) {
      const w = 7 + Math.round(3 * Math.sin(time / 110 + i * 1.7));
      g.fillStyle(i % 2 ? 0xffffff : c, 0.9).fillRect(Math.round(B.x + 2 + i * 6), Math.round(B.y + 5 - Math.abs(Math.sin(time / 160 + i)) * 7), w, 4);
    }
    for (const r of riders) {
      const b = r.body;
      if (!b || !b.enable || b.right < B.x + 6 || b.left > B.right - 6 || b.bottom < B.y || b.top > B.bottom) continue;
      const hero = this.scene.hero;
      if (r === this.scene.player) {
        if (hero && hero.pound) continue;             // a stomp goes through
        this.scene.jumpCut = false;
        if (hero) hero.jetAt = time;
        if (time > this.heard) { this.heard = time + 520; GAME.sfx('jet'); }
      }
      // Strong at the bottom, gentle near the top, where it balances you.
      const k = Phaser.Math.Clamp((b.bottom - B.y) / 60, 0, 1);
      const want = GAME.JET.lift * k;
      if (b.velocity.y > want) b.setVelocityY(Math.max(want, b.velocity.y - 60));
    }
  }
};

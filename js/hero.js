/* ---------------------------------------------------------------------------
 * How a kid moves: running, jumping, swimming, riding the cart, and the one
 * power that belongs to each of them (see GAME.CHARACTERS[].power).
 *
 * There are only four buttons, so a power is never a new button: it's what
 * jump or paint does in a situation the others can't use.
 *   wave   (Baltazar)  paint = a wail that paints all around him
 *   pound  (Francisco) paint in the air = drop like a rock
 *   double (Jo)        jump again in the air
 *   glide  (Olimpia)   hold jump while falling
 *   dash   (Pedro)     paint while running = charge ahead
 *   wall   (Sara)      jump off a wall; longer splats
 *   float  (Julieta)   hold jump while falling = hang in the air a moment, raining paint
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.sfx = (name, o) => { if (GAME.Audio) GAME.Audio.sfx(name, o); };

GAME.Hero = class Hero {
  constructor(scene) {
    this.scene = scene;
    this.power = scene.char.power.id;
    this.cutAfter = 0; this.attackUntil = 0;
    this.airJump = false;               // Jo's second jump, still unused
    this.airDash = true;
    this.dashUntil = 0; this.nextDash = 0;
    this.boostUntil = 0; this.boostV = 0;
    this.steerFrom = 0;                 // after a wall jump, steering waits
    this.pound = null;                  // null | {hover until} | 'fall'
    this.nextStroke = 0;
    this.gliding = false; this.sliding = 0;
    this.floating = false; this.floatLeft = 0;   // the cloud: ms of air it has left
    this.stuck = 0;
    if (scene.swim) scene.player.body.setGravityY(GAME.SWIM.gravity - GAME.WORLD.gravity);
  }

  get dashing() { return this.scene.time.now < this.dashUntil; }
  /** Charging or stomping: enemies can't hurt you, and you go through them. */
  get mighty() { return this.dashing || this.pound === 'fall'; }

  move(time, delta, onGround) {
    const s = this.scene, ctl = s.controls, b = s.player.body;
    if (ctl.pressed('jump')) s.lastJumpPress = time;
    if (ctl.pressed('attack')) this.attackUntil = time + 150;
    this.gliding = false; this.sliding = 0;
    if (onGround) { this.airJump = true; this.airDash = true; }
    if (time < s.knockUntil) {
      this.pound = null; this.dashUntil = 0; s.jumpCut = false; s.lastGround = -9999;
      return;
    }
    const dir = Number(ctl.held('right')) - Number(ctl.held('left'));
    if (this.pound) { this.updatePound(time, onGround); return; }
    if (this.dashing) { this.updateDash(time); return; }
    if (dir && !s.swing) s.facing = dir;

    if (s.swim) this.swim(time, delta, dir);
    else if (s.cart) this.ride(time, delta, dir, onGround);
    else this.run(time, delta, dir, onGround);

    this.attack(time, dir, onGround);
    if (!onGround && s.kites.length) s.tryKite(time);
  }

  approach(target, rate, delta) {
    const b = this.scene.player.body, step = rate * Math.min(delta, 40) / 1000, d = target - b.velocity.x;
    b.setVelocityX(Math.abs(d) <= step ? target : b.velocity.x + Math.sign(d) * step);
  }

  // --- on foot -------------------------------------------------------------------
  run(time, delta, dir, onGround) {
    const s = this.scene, b = s.player.body, M = GAME.MOVE, ctl = s.controls;
    let target = dir * M.speed;
    if (time < this.boostUntil) target = this.boostV;
    if (time >= this.steerFrom) {
      if (onGround && s.onIce()) {
        const grip = 1 - (1 - GAME.ICE.grip) ** (delta * 0.06);          // the same on 60 and 120 Hz
        b.setVelocityX(b.velocity.x + (target - b.velocity.x) * grip);
      } else {
        // Faster than running (a swing, an arrow): keep it until you brake.
        const keeping = !onGround && dir && dir * b.velocity.x > M.speed;
        const braking = !dir || dir * b.velocity.x < 0;
        if (!keeping) this.approach(target, onGround ? (braking ? M.brake : M.accel) : M.airAccel, delta);
      }
    }

    const wall = this.power === 'wall' && !onGround ? this.wallSide(b) : 0;
    if (wall && b.velocity.y > 0 && dir === wall) {
      this.sliding = wall;
      if (b.velocity.y > 85) b.setVelocityY(85);
    }

    const wants = time - s.lastJumpPress < M.bufferMs;
    if (wants && time - s.lastGround < M.coyoteMs && b.velocity.y >= -1) this.leap(time, M.jump, 'jump');
    else if (wants && wall && time - s.lastGround > 90) {
      this.leap(time, 500, 'wall');
      b.setVelocityX(-wall * 215);
      s.facing = -wall;
      this.steerFrom = time + 170;
      s.fx.sparkles(s.player.x + wall * 10, s.player.y - 18, s.char.color, 6);
    } else if (this.power === 'double' && this.airJump && !onGround && ctl.pressed('jump') && time - s.lastGround >= M.coyoteMs) {
      this.airJump = false;
      this.leap(time, 465, 'doublejump');
      s.fx.ring(s.player.x, s.player.y - 4, s.char.color);
    }

    if (s.jumpCut && time >= this.cutAfter && !ctl.held('jump') && b.velocity.y < 0) {
      b.setVelocityY(b.velocity.y * M.jumpCut);
      s.jumpCut = false;
    }
    if (b.velocity.y >= 0) s.jumpCut = false;

    if (this.power === 'glide' && !onGround && ctl.held('jump') && b.velocity.y > 0) {
      if (!this.wasGliding) GAME.sfx('glide');
      this.gliding = true;
      b.setVelocityY(Math.min(b.velocity.y, 62));
    }
    this.wasGliding = this.gliding;
    if (this.power === 'float') this.cloud(time, delta, onGround);
  }

  endFloat() {
    if (this.floating) this.scene.player.body.setAllowGravity(true);
    this.floating = false;
  }

  /** Julieta's cloud holds its height while jump is held, once per jump. */
  cloud(time, delta, onGround) {
    const s = this.scene, b = s.player.body, C = GAME.FLOAT;
    // A jet holds her up by itself, so the cloud is still whole when she leaves it.
    if (onGround || time === this.jetAt) { this.floatLeft = C.ms; this.endFloat(); return; }
    const falling = b.velocity.y > 0 || (this.floating && b.velocity.y > -60);
    const on = falling && this.floatLeft > 0 && s.controls.held('jump');
    if (on && !this.floating) { GAME.sfx('glide'); this.rained = new Set(); this.nextRain = 0; }
    if (!on) {
      if (this.floating) { this.floatLeft = 0; s.fx.sparkles(s.player.x, s.player.y - 4, 0xffffff, 6); }
      this.endFloat();
      return;
    }
    // Off, not cancelled by hand: physics keeps its own 60 steps a second, whatever the screen does.
    this.floating = true;
    this.floatLeft -= delta;
    b.setAllowGravity(false); b.setVelocityY(0);
    if (time < this.nextRain) return;
    this.nextRain = time + C.rainMs;
    const p = s.player, color = s.nextPaint();
    let deep = 8;                                              // rain stops at the first floor
    while (deep < C.reach) { const t = s.layer.getTileAtWorldXY(p.x, p.y + deep); if (t && t.index >= 0) break; deep += 8; }
    // It paints when the drop arrives, not when it leaves; one cloud paints each thing once.
    const box = new Phaser.Geom.Rectangle(p.x - 16, p.y, 32, deep), dir = s.facing, done = this.rained;
    s.fx.rain(p.x + (Math.random() - 0.5) * 30, p.y + 2, deep, color, () => { if (!s.finishing) s.paint.touch(box, dir, 'splat', done); });
  }

  leap(time, v, sound) {
    const s = this.scene;
    s.player.body.setVelocityY(-v);
    s.lastJumpPress = s.lastGround = -9999;
    s.jumpCut = true; s.landTimer = 0;
    this.cutAfter = time + 100;          // a quick tap still clears a low step
    GAME.sfx(sound);
  }

  /** -1 | 1 = a wall within reach of the hand on that side, 0 = none. */
  wallSide(b) {
    const L = this.scene.layer, solid = (x, y) => {
      const t = L.getTileAtWorldXY(x, y);
      return t && t.index >= 0 && t.index <= GAME.Level.SOLID_MAX;
    };
    for (const side of [1, -1]) {
      const x = side > 0 ? b.right + 4 : b.left - 5;
      if (solid(x, b.top + 8) && solid(x, b.bottom - 8)) return side;
    }
    return 0;
  }

  // --- in the sea -------------------------------------------------------------------
  swim(time, delta, dir) {
    const s = this.scene, b = s.player.body, W = GAME.SWIM, ctl = s.controls;
    const v = time < this.boostUntil ? this.boostV : dir * W.speed;
    this.approach(v, W.accel, delta);
    if ((ctl.pressed('jump') || (ctl.held('jump') && time > this.nextStroke)) && time > this.nextStroke - 190) {
      this.nextStroke = time + W.everyMs;
      b.setVelocityY(this.power === 'double' ? W.stroke * 1.25 : W.stroke);
      s.lastGround = -9999; s.landTimer = 0;
      GAME.sfx('swim');
      s.fx.bubbles(s.player.x, s.player.y - 8, 3);
    }
    const sink = this.power === 'glide' && ctl.held('jump') ? 14 : W.sink;
    if (b.velocity.y > sink) b.setVelocityY(b.velocity.y - Math.min(b.velocity.y - sink, 900 * delta / 1000));
  }

  // --- in the cart --------------------------------------------------------------------
  ride(time, delta, dir, onGround) {
    const s = this.scene, b = s.player.body, C = GAME.CART, M = GAME.MOVE, ctl = s.controls;
    s.facing = 1;
    let v = dir > 0 ? C.fast : dir < 0 ? C.slow : C.speed;
    if (time < this.boostUntil) v = Math.max(v, this.boostV);
    this.approach(v, C.accel, delta);
    if (time - s.lastJumpPress < M.bufferMs && time - s.lastGround < M.coyoteMs && b.velocity.y >= -1) this.leap(time, M.jump, 'jump');
    if (s.jumpCut && time >= this.cutAfter && !ctl.held('jump') && b.velocity.y < 0) { b.setVelocityY(b.velocity.y * M.jumpCut); s.jumpCut = false; }
    if (b.velocity.y >= 0) s.jumpCut = false;
    // Never left stranded against a step: the cart hops by itself.
    this.stuck = b.blocked.right && onGround ? this.stuck + delta : 0;
    if (this.stuck > 260) { this.stuck = 0; b.setVelocityY(-440); }
  }

  // --- painting, and the powers on the same button ------------------------------------------
  attack(time, dir, onGround) {
    const s = this.scene, ctl = s.controls, b = s.player.body;
    const pressed = this.attackUntil > time;
    if (s.swing || !(pressed || ctl.held('attack'))) return;
    if (pressed && this.power === 'pound' && !onGround && !s.swim && !s.cart && time - s.lastGround > 110 && this.meansToStomp()) {
      this.attackUntil = 0;
      this.pound = { until: time + 130 };
      b.setVelocity(0, 0); b.setAllowGravity(false);
      GAME.sfx('dash');
      return;
    }
    if (pressed && this.power === 'dash' && dir && time > this.nextDash && !s.cart &&
        (onGround || s.swim || this.airDash) && Math.abs(b.velocity.x) > 60) {
      this.attackUntil = 0; this.airDash = false;
      this.dashUntil = s.time.now + 270; this.nextDash = time + 620;
      this.dashHits = new Set();
      s.facing = dir;
      b.setAllowGravity(false);
      GAME.sfx('dash');
      return;
    }
    this.attackUntil = 0;
    s.startSwing(time);
  }

  /** In the air the brush is also a stomp. A small child presses it for both, so it only
   *  drops when there's floor to land on (never into a pit) and nothing to paint right ahead. */
  meansToStomp() {
    const s = this.scene, p = s.player, T = GAME.WORLD.tile, h = s.char.figure[1];
    const ahead = new Phaser.Geom.Rectangle(s.facing > 0 ? p.x : p.x - 96, p.y - h, 96, h - 6);
    const meets = r => Phaser.Geom.Intersects.RectangleToRectangle(ahead, r);
    if (s.pages.some(c => !c.open && meets(c.img.getBounds())) || s.paint.sketches.some(k => !k.painted && meets(k.box)) ||
        s.enemies.some(e => e.alive && e.solid && meets(e.bounds()))) return false;
    for (let y = p.y; y < s.lvl.h * T; y += T) {
      const t = s.layer.getTileAtWorldXY(p.x, y);
      if (t && t.index >= 0) return true;
    }
    const under = r => p.x > r.x - 8 && p.x < r.right + 8 && r.bottom > p.y;
    return s.blocks.some(q => !q.broken && under(q.box)) || s.paint.sketches.some(k => k.painted && under(k.box)) ||
      s.crumbles.some(k => k.state !== 'gone' && under(k.sprite.getBounds())) || s.movers.some(m => under(m.sprite.getBounds()));
  }

  updateDash(time) {
    const s = this.scene, p = s.player, b = p.body;
    b.setVelocity(s.facing * (s.swim ? 300 : 370), 0);
    s.paint.touch(new Phaser.Geom.Rectangle(p.x - 16 + s.facing * 12, p.y - s.char.figure[1], 32, s.char.figure[1] + 2),
      s.facing, 'dash', this.dashHits);
    if (time > (this.nextGhost || 0)) { this.nextGhost = time + 45; s.fx.ghost(p, s.char.color); }
    const blocked = s.facing > 0 ? b.blocked.right : b.blocked.left;
    if (blocked || s.time.now >= this.dashUntil - 17) this.endDash();
  }

  endDash() {
    const s = this.scene, b = s.player.body;
    this.dashUntil = 0;
    b.setAllowGravity(true);
    b.setVelocityX(s.facing * GAME.MOVE.speed);
  }

  updatePound(time, onGround) {
    const s = this.scene, p = s.player, b = p.body;
    if (this.pound !== 'fall') {
      b.setVelocity(0, 0);
      p.setAngle(s.facing * 360 * (1 - Math.max(0, this.pound.until - time) / 130));
      if (time < this.pound.until) return;
      p.setAngle(0);
      this.pound = 'fall';
      b.setAllowGravity(true);
      this.poundHits = new Set();
    }
    b.setVelocity(0, GAME.WORLD.maxFall);
    const box = new Phaser.Geom.Rectangle(b.left - 6, b.bottom - 6, b.width + 12, 20);
    for (const q of s.blocks) {
      if (!q.broken && Phaser.Geom.Intersects.RectangleToRectangle(box, q.box)) { q.smash(); b.setVelocityY(GAME.WORLD.maxFall); return; }
    }
    s.paint.touch(box, s.facing, 'pound', this.poundHits);
    if (time > (this.nextGhost || 0)) { this.nextGhost = time + 40; s.fx.ghost(p, s.char.color); }
    if (!onGround) return;
    this.endPound();
    s.paint.touch(new Phaser.Geom.Rectangle(p.x - 62, p.y - 34, 124, 40), s.facing, 'pound', this.poundHits);
    s.fx.shock(p.x, p.y, s.char.color);
    s.cameras.main.shake(140, 0.008);
    b.setVelocityY(-190);
    GAME.sfx('pound');
  }

  endPound() {
    this.pound = null;
    this.scene.player.setAngle(0);
    this.scene.player.body.setAllowGravity(true);
  }

  /** Anything that interrupts: a hit, a respawn, the end of the level. */
  reset() {
    this.dashUntil = 0; this.boostUntil = 0; this.steerFrom = 0;
    if (this.pound) this.endPound();
    this.endFloat();
    this.scene.player.body.setAllowGravity(true);
    this.scene.player.setAngle(0);
  }

  boost(v, ms, time) { this.boostV = v; this.boostUntil = time + ms; this.scene.player.body.setVelocityX(v); }
};

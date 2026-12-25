/* ---------------------------------------------------------------------------
 * The bosses: Don Sacapuntas, El Pulpo Tintero, La Gran Tijera and Borrón.
 *
 * GAME.BOSSES[id](scene, x, y) -- (x, y) = the floor under them. A boss is an
 * enemy like any other (docs/DISENO.md, part 7) with name, hp, maxHp, phase and
 * `active` (false until the kid walks in: that's when to draw the health bar).
 * It calls scene.bossDown(this) once, when its goodbye is over; its sprite stays
 * there, painted and pleased, until the scene ends.
 *
 * Every fight has the same rhythm, so a child who learns one knows them all:
 *   a warning (pose + alert icon + a mark where it will hurt, >= 700 ms)
 *   -> the attack, with a safe place to be
 *   -> an opening: he sees stars, an arrow says "here!", touching him is safe.
 * An opening waits for a kid who is still far away. Two hits close it; three
 * hits end a phase. His weapons are enemies too: paint undoes them.
 *
 * The arena is found by probing the ground around the boss. Nothing here ever
 * takes the floor away.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.FOE_TUNING.boss = {
  phaseHits: 3, openHits: 2, safeMs: 520, waitMs: 3500, wakeAt: 300,
  sacapuntas: { walk: 95, aimMs: [1050, 900, 780], charge: [255, 295, 335], turnMs: 850, stuckMs: [3000, 2700, 2500], tiredMs: 2400,
    brewMs: 850, chips: [3, 4, 5], chipMs: [1400, 1250, 1150], everyMs: [430, 370, 320] },
  pulpo: { peekMs: [950, 850, 750], warnMs: [1050, 950, 850], arms: [3, 4, 5], armMs: 800, balls: [2, 3, 3], puffMs: [800, 750, 700],
    flyMs: 1500, openMs: [3200, 2900, 2600] },
  tijera: { fly: 175, trackMs: [900, 750, 600], lockMs: [900, 800, 720], fall: 620, stuckMs: [3100, 2800, 2500], tiredMs: 2500,
    strips: [3, 4, 5], stripMs: 2500, lineMs: [1150, 1000, 900], cut: [280, 320, 350] },
  borron: { warnMs: [950, 850, 760], waves: [2, 2], waveV: [135, 155, 170], balls: 3, flyMs: 1500, openMs: [3100, 2800, 2600],
    eraseMs: 4200, leaps: 2, leapMs: 820, crouchMs: 760, small: 0.6 },
};

(() => {
  const K = GAME.FoeKit, B = GAME.FOE_TUNING.boss;
  const { Thing, InkBall, art, bake, joy, splash, show, lob, sfx, color, tileAt, wallAt, rnd, clamp, rect, INK, PARTY } = K;
  const T = 16, pick = a => a[Math.floor(Math.random() * a.length)];

  // ===========================================================================
  // What bosses throw, grow and draw.
  // ===========================================================================
  const chipSheet = sc => bake(sc, 'boss-chip', 38, 26, ['wood0', 'wood1', 'strip0', 'strip1'], (p, f) => {
    const k = +f[f.length - 1];
    if (f.startsWith('wood')) {
      p.arc(0, -11, 7, k * 1.4, 4.6 + k * 1.4, '#e9b072', 5).arc(0, -11, 9, k * 1.4, 4.4 + k * 1.4, '#e8503f', 1.6).arc(0, -11, 4.6, 0.4 + k * 1.4, 4 + k * 1.4, '#c98a4b', 1.4);
    } else {
      const u = 4 * k, v = 3 * k;                              // a folded ribbon of paper, one edge pink
      p.poly('#fffaf0', -16, -18 + u, -6, -11 - v, 6, -18 + u, 17, -11 - v, 16, -4 - v, 5, -10 + u, -6, -3 - v, -17, -10 + u);
      p.poly('#d9d2e8', -6, -11 - v, 6, -18 + u, 5, -10 + u, -6, -3 - v).poly('#ff7eb6', -16, -18 + u, -6, -11 - v, -6, -8 - v, -16, -15 + u).poly('#ff7eb6', 6, -18 + u, 17, -11 - v, 17, -8 - v, 6, -15 + u);
    }
  });
  const stalkSheet = sc => bake(sc, 'boss-stalk', 44, 134, ['arm', 'scribble'], (p, f) => {
    if (f === 'arm') {
      const at = t => [15 * Math.sin(t * 5.4 + 0.2) * t, -132 * t + 12];       // tapering, curling, with suckers
      for (let i = 0; i <= 60; i++) { const t = i / 60 * 0.92, [x, y] = at(t); p.ell(x, y, 11 * (1 - t * 0.72), 6, '#3b3a78'); }
      for (let i = 0; i <= 60; i++) { const t = i / 60 * 0.92, [x, y] = at(t); p.ell(x - 1, y, 8 * (1 - t * 0.78), 5, '#5f5cb8'); }
      for (let i = 1; i < 11; i++) { const t = i / 12, [x, y] = at(t); p.ell(x + 5 * (1 - t * 0.7), y, 2.6 * (1 - t * 0.5), 2.2, '#c9b6ff'); }
    } else {
      for (const [c, w, k] of [['#2b2140', 5, 0], ['#6a6480', 2.5, 2], ['#2b2140', 1.5, 4]]) {
        const q = [];
        for (let i = 0; i <= 26; i++) { const t = i / 26; q.push((i % 2 ? 1 : -1) * (15 * (1 - t) + 2) + k * Math.sin(i * 2.3), -130 * t - 1); }
        p.line(c, w, ...q);
      }
    }
  });
  const waveSheet = sc => bake(sc, 'boss-wave', 52, 36, [0, 1], (p, f) => {
    // The loops of someone practising the letter e, rolling along.
    for (const [c, w, d] of [['#2b2140', 5, 0], ['#7a7392', 2, 1], ['#b9b2d0', 1, 2]]) {
      const q = [];
      for (let i = 0; i <= 60; i++) {
        const t = i / 60, a = t * 6.283 * 3 + 2.6 + f * 1.5, r = 5 + 9 * Math.sin(Math.PI * t) - d * 0.4;
        q.push(-15 + 32 * t + r * Math.cos(a), -r - 4 + r * Math.sin(a));
      }
      p.line(c, w, ...q);
    }
    p.eyes(6, -16, 3.6, 9, 'angry');
  });
  const poolSheet = sc => bake(sc, 'boss-pool', 124, 16, ['pool'], p => {
    p.ell(0, -7, 58, 6, '#26275c').ell(-44, -5, 12, 4, '#26275c').ell(47, -8, 12, 4, '#26275c').ell(-4, -8, 50, 3.6, '#3b3a78').ell(-22, -9, 16, 1.4, '#8f8cf0');
  });
  const scrawlBall = sc => bake(sc, 'boss-scrawl', 24, 24, ['ball'], p => {
    p.ell(0, -11, 8, 8, '#6a6480');
    const q = []; for (let i = 0; i < 40; i++) { const a = i * 1.9, r = 9 - (i % 5) * 1.3; q.push(r * Math.cos(a), -11 + r * Math.sin(a * 1.13)); }
    p.line('#2b2140', 1.6, ...q);
  });

  /** A boss's weapon: in scene.enemies like anyone, gone when he is. While it
   *  only warns, `mark` says where: {x, w, k} with k running 0 -> 1. */
  class Bit extends Thing {
    constructor(boss, sprite) {
      super(boss.scene, sprite);
      this.boss = boss; this.mark = null; this.danger = false;
      boss.bits.push(this); boss.scene.enemies.push(this);
    }
    hit() { if (this.alive) { sfx('foe'); this.defeat(); } }
    defeat() {
      if (!this.alive) return;
      const b = this.bounds();
      joy(this.scene, b.centerX, b.centerY, 'confetti', { size: 0.6 });
      this.remove();
    }
  }

  /** Falls on its mark: a pencil shaving (lobbed) or a strip of paper (it
   *  flutters). It leaves its thrower in plain sight and lies there a moment. */
  class Falling extends Bit {
    constructor(boss, x, y, o) {
      const sc = boss.scene;
      super(boss, sc.add.image(x, y, chipSheet(sc), o.kind + '0').setDepth(13));
      this.o = o; this.x0 = x; this.y0 = y; this.box = [20, 16];
      this.v = o.kind === 'wood' ? lob(sc, x, y, o.x, boss.floor - 8, o.ms, 80) : null;
      this.mark = { x: o.x, w: 30, k: 0 };
      this.to('fall');
    }
    think() {
      const s = this.sprite, o = this.o, k = this.age / o.ms, floor = this.boss.floor;
      if (this.state === 'fall') {
        s.setFrame(o.kind + (Math.floor(this.age / 110) % 2));
        if (this.v) {
          const t = this.age / 1000, [vx, vy, g] = this.v;
          s.setPosition(this.x0 + vx * t, this.y0 + vy * t + g * t * t / 2).setAngle(this.age * 0.45);
          this.danger = vy + g * t > 0;
        } else {
          const e = Math.min(1, k * 1.7), up = 26 * Math.sin(Math.min(1, k * 3) * Math.PI);
          s.setPosition(this.x0 + (o.x - this.x0) * (1 - (1 - e) ** 2) + 16 * (1 - k) * Math.sin(this.age / 210),
            this.y0 + (floor - 8 - this.y0) * k * k * (1.5 - 0.5 * k) - up).setAngle(14 * Math.sin(this.age / 210));
          this.danger = k > 0.2;
        }
        this.mark.k = k;
        if (k < 1) return;
        this.mark = null; this.danger = false;
        s.setPosition(o.x, floor - 8);
        splash(this.scene, o.x, floor - 6, this.v ? 0xe9b072 : 0xfffaf0, 0.6, 5);
        this.to('rest');
      } else {
        s.setAlpha(1 - this.age / 420);
        if (this.age > 420) this.remove();
      }
    }
  }

  /** Grows out of a mark on the floor, stays a while, sinks back. */
  class Stalk extends Bit {
    constructor(boss, x, o) {
      const sc = boss.scene;
      super(boss, sc.add.image(x, boss.floor, stalkSheet(sc), o.kind).setOrigin(0.5, 1).setDepth(12).setVisible(false));
      this.o = o; this.x = x; this.up = 0; this.stands = true;
      this.mark = { x, w: 34, k: 0 };
      this.to('mark');
    }
    bounds() { const h = this.o.h * this.up; return rect(this.x - 9, this.boss.floor - h, 18, h); }
    think() {
      const o = this.o, s = this.sprite, floor = this.boss.floor;
      if (this.state === 'mark') {
        this.ghost = true;
        this.mark.k = clamp((this.age - (o.delay || 0)) / o.warnMs, 0, 1);
        if (this.now > (this.bub || 0)) { this.bub = this.now + 130; this.scene.fx.rise(this.x, floor - 2, o.kind === 'arm' ? 0x8f8cf0 : 0x6a6480); }
        if (this.mark.k < 1) return;
        this.mark = null; this.ghost = false; s.setVisible(true);
        sfx('spike'); this.to('up');
      } else if (this.state === 'up') {
        this.up = Math.min(1, this.age / 170);
        if (this.age > 170 + o.ms) this.to('down');
      } else {
        this.up = 1 - this.age / 260;
        if (this.up <= 0) { this.remove(); return; }
      }
      this.danger = this.up > 0.45 && this.state === 'up';
      const h = Math.max(1, o.h * this.up), H = s.height;
      s.setCrop(0, 0, s.width, h).setPosition(this.x + 1.5 * Math.sin(this.now / 90), floor + H - h);
    }
    defeat() {
      if (!this.alive) return;
      const y = this.boss.floor;
      joy(this.scene, this.x, y, 'flower');
      this.remove();
    }
  }

  /** Something scribbled that runs along the floor: jump it. */
  class Wave extends Bit {
    constructor(boss, dir, v) {
      const sc = boss.scene;
      super(boss, sc.add.sprite(boss.sprite.x + dir * 34, boss.floor, waveSheet(sc), 0).setOrigin(0.5, 1).setDepth(12).setFlipX(dir < 0));
      this.dir = dir; this.v = v; this.box = [28, 24]; this.stands = true;
      this.to('run');
    }
    get harmful() { return super.harmful && !hopping(this.scene, this.boss.floor); }
    think(dt) {
      const s = this.sprite, k = Math.min(1, this.age / 260);
      this.danger = k >= 1;
      s.setFrame(Math.floor(this.age / 120) % 2).setScale(1, k);
      s.x += this.dir * this.v * k * dt;
      if (s.x < this.boss.l + 10 || s.x > this.boss.r - 10) { splash(this.scene, s.x, s.y - 10, 0x6a6480, 0.7, 6); this.remove(); }
    }
    defeat() { if (this.alive) { joy(this.scene, this.sprite.x, this.sprite.y - 14, 'butterfly'); this.remove(); } }
  }

  /** A late jump still counts: on the way up, just off the ground, what runs
   *  along the floor doesn't hurt. */
  const hopping = (sc, floor) => { const p = sc.player; return p.body.velocity.y < -120 && p.y < floor - 5; };

  // ===========================================================================
  // What all four share.
  // ===========================================================================
  class Boss extends Thing {
    constructor(sc, x, y, key, name, id) {
      const a = art(sc, key), f = a.boxes[0], m = a.meta.body;
      super(sc, sc.add.sprite(x, y, a.key, 0).setOrigin(0.5, 1).setDepth(9));
      this.art = a; this.name = name; this.C = B[id];
      this.maxHp = this.hp = 3 * B.phaseHits;
      this.x0 = x; this.y0 = y; this.floor = y; this.l = x - 200; this.r = x + 200;
      this.fig = [f.w, f.h];
      this.body = [Math.round(m ? m[0] : f.w * 0.66), Math.round(m ? m[1] : f.h * 0.86)];
      this.danger = false; this.active = false;
      this.dir = -1; this.turn = 0; this.bits = [];
      this.safeUntil = this.frozen = 0; this.joltAt = -999; this.jolt = 0; this.away = 0;
      this.marks = []; this.tilt = 0;
      this.floorInk = sc.add.graphics().setDepth(8.9);     // marks, under the kid
      this.topInk = sc.add.graphics().setDepth(18);      // the stars and the arrow
      this.party = ['confetti', 'butterfly', 'bird', 'flower'];
      this.to('wait'); this.walk();
      this.sprite.setFlipX(true);
    }

    get phase() { return clamp(4 - Math.ceil(this.hp / B.phaseHits), 1, 3); }
    /** Landing on him is always safe, even mid-charge: boing. */
    get stompable() { return true; }
    get harmful() { return super.harmful && !(this.sweeping && hopping(this.scene, this.floor)); }
    per(list) { return Array.isArray(list) ? list[this.phase - 1] : list; }
    /** [w, h, up, ahead] of what can be painted, and hurts when harmful. */
    shape() { return this.body; }
    bounds() {
      const s = this.sprite, [w, h, up = 0, ahead = 0] = this.shape();
      return rect(s.x - w / 2 + this.dir * ahead, s.y - up - h, w, h);
    }

    /** The flat ground around him, up to a screen and a half, and whether it
     *  ends in walls. */
    survey() {
      const sc = this.scene;
      let fy = this.y0;
      for (let i = 0; i < 20 && !tileAt(sc, this.x0, fy + 2); i++) fy += T;
      this.floor = fy = Math.floor((fy + 2) / T) * T;
      const clear = x => !wallAt(sc, x, fy - 8) && !wallAt(sc, x, fy - 24) && tileAt(sc, x, fy + 2);
      let l = this.x0, r = this.x0;
      while (this.x0 - l < 960 && clear(l - 4)) l -= 4;
      while (r - this.x0 < 960 && clear(r + 4)) r += 4;
      if (r - l > 960) {
        if (r - this.x0 < 480) l = r - 960; else if (this.x0 - l < 480) r = l + 960; else { l = this.x0 - 480; r = this.x0 + 480; }
      }
      this.l = l; this.r = r;
      this.wallL = wallAt(sc, l - 6, fy - 8); this.wallR = wallAt(sc, r + 6, fy - 8);
    }

    think(dt, dx, dy, player) {
      this.dx = dx; this.dy = dy; this.player = player;
      if (this.state === 'wait') {
        if (Math.abs(dx) < B.wakeAt && Math.abs(dy) < 260) this.begin();
        return;
      }
      if (this.now < this.frozen) { this.since += dt * 1000; return; }       // the hit lands
      const out = player.x < this.l - 70 || player.x > this.r + 70 || player.y > this.floor + 120;
      this.away = out ? this.away + dt : 0;
      if (this.away > 0.9) { this.rest(); return; }                           // back at a save point
      this.bits = this.bits.filter(b => b.alive);
      this['do_' + this.state](dt);
      if (this.alive && this.state !== 'wait') this.draw();
    }

    begin() {
      this.survey(); this.active = true; this.away = 0; this.turn = 0;
      this.face(); this.pose(2);
      this.scene.fx.say(this.sprite.x, this.sprite.y - this.fig[1] - 6, '¡' + this.name.toUpperCase() + '!');
      sfx('windup');
      this.to('intro');
    }
    do_intro() {
      this.sprite.setAngle(4 * Math.sin(this.age / 90) * Math.max(0, 1 - this.age / 900));
      if (this.age > 1300) { this.sprite.setAngle(0); this.next(); }
    }

    /** The kid went back to a save point: wait where he began, keeping his bruises. */
    rest() {
      this.clearBits(); this.floorInk.clear(); this.topInk.clear(); this.marks = [];
      this.active = false; this.danger = this.ghost = false;
      this.sprite.setPosition(this.x0, this.y0).setAngle(0).setScale(1).setAlpha(1).clearTint();
      this.to('wait'); this.walk();
    }

    face() { this.dir = Math.sign(this.dx) || this.dir; this.sprite.setFlipX(this.dir < 0); }
    clearBits() {
      for (const b of this.bits) b.defeat();
      this.bits = [];
      for (const e of this.scene.enemies) if (e.owner === this) e.defeat();
    }

    /** Announce an attack: alert icon and sound, for ms, in the state given. */
    warnTo(state, ms, up) {
      this.warnMs = ms; this.to(state);
      GAME.enemyAlert(this, ms, up || this.fig[1] * this.sprite.scaleY + 22);
    }
    get k() { return this.age / this.warnMs; }

    // --- the opening ------------------------------------------------------------
    openUp(ms) {
      this.openMs = ms; this.openHits = 0; this.waited = 0;
      this.danger = this.ghost = false;
      this.pose(4); this.to('open');
    }
    do_open(dt) {
      // It waits for a kid who is still on the way.
      if (Math.abs(this.dx) > 120 && this.waited < B.waitMs) { this.waited += dt * 1000; this.since += dt * 1000; }
      this.sprite.setAngle(this.tilt + 2.5 * Math.sin(this.now / 170) + this.jolt * 9 * Math.exp(-(this.now - this.joltAt) / 110));
      if (this.age > this.openMs) { this.sprite.setAngle(0); this.recover(); }
    }
    recover() { this.next(); }

    hit(dir, how) {
      if (!this.alive || this.now < this.safeUntil) return;
      if (this.state === 'open') { this.wound(dir); return; }
      // Not now: a dull tap, so the arrow and the stars mean something.
      this.safeUntil = this.now + 300;
      const b = this.bounds();
      this.scene.fx.sparkles(b.centerX - dir * b.width / 2, b.centerY, 0xffffff, 3);
      sfx('tap');
    }
    /** His own ink came back in the kid's colour: he's open at once. */
    inkBack(dir) {
      if (!this.alive || this.ghost || this.state === 'angry') return;
      if (this.state !== 'open') this.openUp(this.per(this.C.openMs));
      if (this.now >= this.safeUntil) this.wound(dir);
    }

    wound(dir) {
      const sc = this.scene, s = this.sprite, b = this.bounds();
      this.hp--; this.openHits++;
      this.safeUntil = this.now + B.safeMs; this.frozen = this.now + 110;
      this.jolt = dir; this.joltAt = this.now + 110;
      sfx('bosshit', { n: this.maxHp - this.hp });
      sc.cameras.main.shake(150, 0.009);
      sc.fx.hit(b.centerX - dir * b.width * 0.3, b.centerY);
      splash(sc, b.centerX - dir * b.width * 0.2, b.centerY, color(sc), 1.7, 12);
      s.setTintFill(0xffffff);
      sc.time.delayedCall(100, () => { if (s.scene) s.clearTint(); });
      if (this.hp <= 0) { this.defeat(); return; }
      if (this.hp % B.phaseHits === 0) this.anger();
      else if (this.openHits >= B.openHits) this.openMs = Math.min(this.openMs, this.age + 420);
    }

    // --- between phases -----------------------------------------------------------
    anger() {
      this.clearBits();
      this.pose(2); this.to('angry');
      this.scene.dropReward(this.sprite.x, this.sprite.y - 40);
      this.scene.fx.say(this.sprite.x, this.bounds().y - 8, this.lines[this.phase - 2]);
    }
    do_angry() {
      this.sprite.setAngle(3 * Math.sin(this.age / 24));
      if (this.age > 1300) { this.sprite.setAngle(0); this.angered(); }
    }
    angered() { this.recover(); }

    // --- the end ---------------------------------------------------------------------
    defeat() {
      if (!this.alive) return;
      const s = this.sprite;
      this.hp = 0;
      this.clearBits();
      this.state = 'dead'; this.danger = false; this.marks = [];
      this.floorInk.destroy(); this.topInk.destroy();
      s.clearTint().setAngle(0).setAlpha(1);
      this.pose(5);
      sfx('bossdown');
      this.scene.cameras.main.shake(260, 0.01);
      this.farewell();
    }
    /** Colour bursts out all over him; he stays there, painted and pleased. */
    farewell() {
      const sc = this.scene, s = this.sprite, [w, h] = this.fig, o = { t: 0 }, x = s.x, y0 = s.y, y1 = this.floor;
      let n = 0;
      sc.tweens.add({ targets: o, t: 1, duration: 2000,
        onUpdate: () => {
          const y = y0 + (y1 - y0) * Math.min(1, o.t * 5);
          s.setPosition(x, y - 16 * Math.abs(Math.sin(o.t * 12.6)) * (1 - o.t)).setAngle(5 * Math.sin(o.t * 25.2) * (1 - o.t));
          while (n < PARTY.length && o.t > n / 8) {
            const kind = this.party[n % this.party.length];
            joy(sc, x + rnd(-0.4, 0.4) * w, kind === 'flower' ? this.floor : y - rnd(0.25, 0.85) * h, kind, { size: 1.5, color: PARTY[n] });
            if (n) sfx('paint', { n });
            n++;
          }
        },
        onComplete: () => { s.setPosition(x, y1).setAngle(0); this.finish(); } });
    }
    finish() {
      if (this.told) return;
      this.told = true;
      if (this.scene.bossDown) this.scene.bossDown(this);
    }

    // --- ink on the floor and over his head -----------------------------------------
    draw() {
      const g = this.floorInk.clear(), top = this.topInk.clear(), s = this.sprite;
      this.marks = this.bits.map(b => b.mark).filter(Boolean);
      if (this.extraMarks) this.marks.push(...this.extraMarks());
      for (const m of this.marks) this.drawMark(g, m.x, m.w, m.k);
      if (this.drawMore) this.drawMore(g);
      if (this.state !== 'open') return;
      const b = this.bounds(), t = this.now / 1000, y = Math.round(b.y - 6);
      for (let i = 0; i < 3; i++) {
        const a = t * 4 + i * 2.1, x = Math.round(s.x + 26 * Math.cos(a)), v = Math.round(y + 6 * Math.sin(a));
        top.fillStyle(0x2b2140).fillRect(x - 4, v - 2, 9, 5).fillRect(x - 2, v - 4, 5, 9);
        top.fillStyle(0xffe27a).fillRect(x - 3, v - 1, 7, 3).fillRect(x - 1, v - 3, 3, 7);
      }
      const ay = Math.max(this.scene.cameras.main.scrollY + 40, y - 14) + Math.round(4 * Math.sin(t * 9)), x = Math.round(s.x);
      top.fillStyle(0x2b2140).fillTriangle(x - 15, ay - 13, x + 15, ay - 13, x, ay + 6).fillRect(x - 7, ay - 24, 14, 13);
      top.fillStyle(0xffffff).fillTriangle(x - 12, ay - 11, x + 12, ay - 11, x, ay + 3).fillRect(x - 5, ay - 22, 10, 12);
      top.fillStyle(color(this.scene)).fillTriangle(x - 9, ay - 10, x + 9, ay - 10, x, ay).fillRect(x - 3, ay - 20, 6, 11);
    }
    /** "Not here!": a ring on the floor that fills up as the time runs out. */
    drawMark(g, x, w, k, y = this.floor) {
      x = Math.round(x); y = Math.round(y);
      const beat = 0.5 + 0.5 * Math.sin(this.now / 60);
      g.fillStyle(0xff5a3c, 0.30 + 0.2 * beat).fillEllipse(x, y - 1, w, 10);
      g.fillStyle(0xffca48, 0.85).fillEllipse(x, y - 1, w * k, 8 * k + 1);
      g.lineStyle(3, 0x2b2140, 0.9).strokeEllipse(x, y - 1, w + 3, 12);
      g.lineStyle(1.5, 0xfff3ac, 1).strokeEllipse(x, y - 1, w + 1, 10);
    }
  }

  // ===========================================================================
  // Don Sacapuntas. Lowers his head and charges; the wall keeps his blade.
  // ===========================================================================
  class Sacapuntas extends Boss {
    constructor(sc, x, y) {
      super(sc, x, y, 'boss_sacapuntas', 'Don Sacapuntas', 'sacapuntas');
      this.lines = ['¡Le saco punta a todo!', '¡Ahora sí que giro!'];
      // Head down: he must fit under a jump, however tall he's drawn.
      this.low = Math.min(1, 84 / this.art.boxes[Math.min(3, this.art.n - 1)].h);
    }
    get sweeping() { return this.state === 'charge'; }
    shape() { return this.sweeping ? [this.body[0] * 0.85, 48] : this.body; }
    next() { this.turn++; this.plan = this.turn % 2 ? 'aim' : 'brew'; this.walk(1.5); this.to('near'); }
    do_near(dt) {
      this.face();
      const s = this.sprite, far = Math.abs(this.dx) > 280, hw = this.body[0] / 2;
      if (far) s.x += this.dir * this.C.walk * dt;
      else if (this.plan === 'aim' && Math.abs(this.dx) < 150 && this.age < 1500) {      // too close for a fair charge: he steps back
        const x = clamp(s.x - this.dir * this.C.walk * 1.2 * dt, this.l + hw, this.r - hw);
        if (x !== s.x) { s.x = x; return; }
      }
      if (this.age < 550 || (far && this.age < 5000)) return;
      if (this.plan === 'aim') { this.laps = this.phase === 3 ? 2 : 1; this.pose(2); this.warnTo('aim', this.per(this.C.aimMs)); }
      else { this.pose(2); this.warnTo('brew', this.C.brewMs); }
    }
    do_aim(dt) {
      const s = this.sprite, k = this.k;
      s.x = clamp(s.x - this.dir * 34 * dt, this.l + this.body[0] / 2, this.r - this.body[0] / 2);
      s.setAngle(-this.dir * 6 * Math.min(1, k * 2) + Math.sin(this.age / 22) * k * 1.5);
      if (k < 1) return;
      this.pose(3); this.v = 60; this.dust = 0; this.danger = true;
      s.setAngle(0).setScale(this.low < 1 ? 1.12 : 1, this.low);
      sfx('dash'); this.to('charge');
    }
    do_charge(dt) {
      const s = this.sprite, hw = 50;                         // his moustache reaches the wall
      this.v = Math.min(this.per(this.C.charge), this.v + 700 * dt);
      s.x += this.dir * this.v * dt;
      if (this.now > this.dust) { this.dust = this.now + 70; this.scene.fx.rise(s.x - this.dir * hw, s.y - 3, 0xe9b072); }
      const edge = this.dir > 0 ? s.x >= this.r - hw : s.x <= this.l + hw;
      if (!edge) return;
      const wall = this.dir > 0 ? this.wallR : this.wallL;
      s.x = this.dir > 0 ? this.r - hw : this.l + hw;
      s.setScale(1); this.danger = false;
      this.scene.cameras.main.shake(180, 0.01);
      sfx('spike');
      if (--this.laps > 0) {
        this.dir *= -1; s.setFlipX(this.dir < 0);
        this.pose(2); this.warnTo('aim', this.C.turnMs);
      } else {
        this.scene.fx.say(s.x, s.y - this.fig[1] - 34, wall ? '¡CLAVADO!' : '¡UY, EL BORDE!');
        this.openUp(this.per(this.C.stuckMs));
      }
    }
    do_brew() {
      this.sprite.setAngle(Math.sin(this.age / 28) * 3).setScale(1, 1 + 0.03 * Math.sin(this.age / 40));
      if (this.k < 1) return;
      this.sprite.setAngle(0).setScale(1); this.pose(3);
      this.left = this.per(this.C.chips); this.nextChip = 0; this.to('rain');
    }
    do_rain() {
      const s = this.sprite;
      s.setAngle(2 * Math.sin(this.age / 40));
      if (this.left && this.now > this.nextChip) {
        this.left--; this.nextChip = this.now + this.per(this.C.everyMs);
        const x = this.spot(this.player.x, 78);
        if (x !== null) new Falling(this, s.x + this.dir * 34, s.y - this.body[1] * 0.8, { x, kind: 'wood', ms: this.per(this.C.chipMs) });
        sfx('swing');
      }
      if (!this.left && !this.bits.some(b => b.state === 'fall')) { s.setAngle(0); this.openUp(this.C.tiredMs); }
    }
    recover() { this.from = this.sprite.x; this.pose(0); this.to('free'); }
    do_free() {
      const s = this.sprite, k = Math.min(1, this.age / 450), side = this.from > (this.l + this.r) / 2 ? -1 : 1;
      s.setPosition(this.from + side * 46 * k, this.floor - 20 * Math.sin(k * Math.PI));
      if (k === 1) this.next();
    }
    drawMore(g) {
      if (this.state !== 'aim') return;
      // The way he's about to go, all along the floor.
      const s = this.sprite, end = this.dir > 0 ? this.r : this.l, n = Math.floor(Math.abs(end - s.x) / 26);
      for (let i = 1; i < n; i++) {
        const x = Math.round(s.x + this.dir * (i * 26 + (this.age / 22) % 26)), y = this.floor - 1, d = this.dir * 8;
        const a = Math.max(0.15, 1 - i / 14) * Math.min(1, this.k * 4);
        g.fillStyle(0x2b2140, a).fillTriangle(x - d - this.dir * 2, y - 8, x - d - this.dir * 2, y + 8, x + d + this.dir * 3, y);
        g.fillStyle(i % 2 ? 0xffca48 : 0xff8053, a).fillTriangle(x - d, y - 5, x - d, y + 5, x + d, y);
      }
    }
  }
  /** A spot to strike: on the kid first, then around, `gap` from every other. */
  Boss.prototype.spot = function (x, gap) {
    const taken = this.bits.filter(b => b.mark).map(b => b.mark.x), side = Math.random() < 0.5 ? -1 : 1;
    for (const d of [0, side * gap, -side * gap, 2 * side * gap, -2 * side * gap, 3 * side * gap, -3 * side * gap]) {
      const c = x + d + (d ? rnd(0, 14) * Math.sign(d) : 0);
      if (c > this.l + 16 && c < this.r - 16 && taken.every(t => Math.abs(t - c) >= gap - 1)) return c;
    }
    return null;
  };

  // ===========================================================================
  // El Pulpo Tintero. Three pools of ink; he and his jar sink into one and come
  // up from another.
  // ===========================================================================
  class Pulpo extends Boss {
    constructor(sc, x, y) {
      super(sc, x, y, 'boss_pulpo', 'El Pulpo Tintero', 'pulpo');
      this.lines = ['¡Ocho brazos, mucha tinta!', '¡Adivina dónde estoy!'];
      this.wells = [this.pool(x)];
      this.at = 0; this.out = 0.55;
      this.surface();
    }
    pool(x) { return this.scene.add.image(x, this.floor + 7, poolSheet(this.scene)).setOrigin(0.5, 1).setDepth(8.5); }
    shape() { return [this.body[0], Math.max(8, this.body[1] * this.out)]; }
    bounds() { const [w, h] = this.shape(), s = this.sprite; return rect(s.x - w / 2, this.floor - h, w, h); }
    /** Draws the part of him that's above the ink. */
    surface() {
      const s = this.sprite, H = this.art.fh, h = Math.max(1, H * this.out);
      s.setCrop(0, 0, this.art.fw, h).setY(this.floor + H - h).setVisible(this.out > 0.02);
      this.ghost = this.out < 0.4;
    }
    begin() {
      super.begin();
      const sc = this.scene, w = this.r - this.l, half = Math.min(w / 2, 320), mid = (this.l + this.r) / 2;
      // Three places within one screen, whatever the arena measures.
      this.spots = [mid - half * 0.66, mid, mid + half * 0.66].map(Math.round);
      this.wells.forEach(p => p.destroy());
      this.wells = this.spots.map(x => this.pool(x));
      this.at = 0;
      this.spots.forEach((x, i) => { if (Math.abs(x - this.x0) < Math.abs(this.spots[this.at] - this.x0)) this.at = i; });
      this.sprite.x = this.spots[this.at];
    }
    do_intro() { this.out = Math.min(1, 0.55 + this.age / 900); this.surface(); super.do_intro(); }
    rest() {
      super.rest();
      this.wells.forEach((p, i) => { if (i) p.destroy(); });
      this.wells = [this.wells[0].setPosition(this.x0, this.floor + 7)];
      this.out = 0.55; this.surface();
    }
    /** Attack from where he is. Turn by turn: arms, ink, arms, ink... then both. */
    next() {
      this.turn++;
      this.todo = this.phase === 3 ? ['arms', 'ink'] : [this.turn % 2 ? 'arms' : 'ink'];
      this.act();
    }
    act() {
      this.face();
      const what = this.todo.shift();
      if (what === 'arms') {
        const ms = this.per(this.C.warnMs), n = this.per(this.C.arms), h = this.scene.swim ? 118 : 60;
        this.pose(2); this.warnTo('arms', ms);
        for (let i = 0; i < n; i++) {
          const x = this.spot(this.player.x, 96);
          if (x !== null) new Stalk(this, x, { kind: 'arm', h, warnMs: ms, delay: this.phase > 1 ? i * 130 : 0, ms: this.C.armMs });
        }
      } else if (what === 'ink') { this.left = this.per(this.C.balls); this.pose(2); this.warnTo('puff', this.per(this.C.puffMs)); }
      else this.openUp(this.per(this.C.openMs));
    }
    do_arms() {
      const s = this.sprite;
      if (this.k >= 1 && !this.struck) { this.struck = true; this.pose(3); }
      s.setAngle(this.k < 1 ? 1.5 * Math.sin(this.age / 30) : 0);
      if (this.bits.length || this.age < this.warnMs + 300) return;
      this.struck = false; s.setAngle(0); this.act();
    }
    do_puff() {
      const s = this.sprite;
      s.setScale(1 + 0.06 * Math.min(1, this.k) + 0.015 * Math.sin(this.age / 25), 1);
      if (this.k < 1) return;
      s.setScale(1); this.face(); this.pose(3);
      const sc = this.scene, p = this.player, swim = sc.swim;
      new InkBall(sc, s.x + this.dir * this.body[0] * 0.35, this.floor - this.body[1] * 0.62, {
        owner: this, to: { x: clamp(p.x, this.l + 10, this.r - 10), y: swim ? p.y - 24 : this.floor }, ms: this.C.flyMs, arc: 54, float: swim });
      this.left--; this.to('shot');
    }
    do_shot() {
      if (this.age < 520) return;
      if (this.left > 0) { this.pose(2); this.warnTo('puff', this.per(this.C.puffMs)); return; }
      if (this.scene.enemies.some(e => e.owner === this && e.alive) && this.age < 2600) return;   // give it time to come back
      this.act();
    }
    recover() { this.pose(0); this.to('down'); }
    do_down() {
      this.out = Math.max(0, 1 - this.age / 420); this.surface();
      if (this.out > 0) return;
      this.at = (this.at + 1 + (this.phase > 1 && Math.random() < 0.5 ? 1 : 0)) % 3;
      this.sprite.x = this.spots[this.at];
      splash(this.scene, this.sprite.x, this.floor - 4, 0x5552a6, 0.8, 5);
      this.to('hidden');
    }
    do_hidden() {
      // Every well bubbles from phase 2 on; only his boils over.
      if (this.now > (this.bub || 0)) {
        this.bub = this.now + 90;
        this.scene.fx.rise(this.spots[this.at], this.floor - 2, 0xc9b6ff);
        if (this.phase > 1 && Math.random() < 0.3) this.scene.fx.rise(this.spots[(this.at + 1) % 3], this.floor - 2, 0x6462b8);
      }
      this.wells[this.at].setScale(1 + 0.05 * Math.sin(this.age / 40), 1 + 0.25 * Math.sin(this.age / 28));
      if (this.age < this.per(this.C.peekMs)) return;
      this.wells[this.at].setScale(1);
      this.face(); this.pose(0); this.to('up');
    }
    do_up() {
      this.out = Math.min(1, this.age / 380); this.surface();
      if (this.age > 700) { this.walk(); this.next(); }
    }
    drawMore(g) {
      if (this.state !== 'hidden') return;
      for (let i = 0; i < 3; i++) {
        const t = (this.age / 700 + i / 3) % 1;
        g.lineStyle(2, 0xc9b6ff, 1 - t).strokeEllipse(this.spots[this.at], this.floor - 1, 30 + 90 * t, 4 + 12 * t);
      }
    }
    pose(i) { super.pose(i); if (this.wells) this.surface(); }
    inkBack(dir) { if (this.out < 0.9) return; super.inkBack(dir); this.struck = false; this.sprite.setScale(1); }
    farewell() {
      this.out = 1; this.surface(); this.sprite.setCrop();
      const wells = this.wells;
      show(this.scene, 700, wells, t => wells.forEach(p => p.setAlpha(1 - t)), 1200);
      super.farewell();
    }
  }

  // ===========================================================================
  // La Gran Tijera, a wading bird whose beak is the scissors. Stalks from above,
  // then dives beak first at a mark, or cuts straight along a dotted line.
  // ===========================================================================
  class Tijera extends Boss {
    constructor(sc, x, y) {
      super(sc, x, y, 'boss_tijera', 'La Gran Tijera', 'tijera');
      this.lines = ['¡Chas, chas, chas!', '¡Corto por lo sano!'];
      this.party = ['bird', 'confetti', 'bird', 'butterfly'];
      this.lane = null;
    }
    get sweeping() { return this.state === 'cut' && this.low; }
    get sky() { return this.floor - 78; }                      // her feet, out of reach
    laneY(low) { return this.floor - (low ? 30 : 118); }
    /** What her position means: where she stands, the point of her beak
     *  (diving) or her middle (cutting). Frame 3 is her stretched out, beak
     *  first. */
    stance(how) {
      const s = this.sprite, b = this.art.boxes[Math.min(3, this.art.n - 1)], { fw, fh } = this.art;
      const x = how === 'beak' ? b.x1 / fw : how === 'middle' ? (b.x0 + b.x1) / 2 / fw : 0.5;
      s.setOrigin(this.dir < 0 ? 1 - x : x, how === 'beak' ? b.tip / fh : how === 'middle' ? (b.y0 + b.y1) / 2 / fh : 1);
      this.tilt = how === 'beak' ? 90 * this.dir : 0;
      s.setFlipX(this.dir < 0);
      if (how === 'feet') s.setAngle(0);
    }
    shape() {
      switch (this.state) {
        case 'fall': return [34, 74];
        case 'cut': return [84, 30, -23, 32];                 // the head and the beak; the rest trails behind
        case 'open': return [this.body[0], 96];
        case 'land': return this.body;
        default: return [...this.body, 15];
      }
    }
    fly(x, y, dt, v = this.C.fly) {
      const s = this.sprite;
      s.x += clamp((x - s.x) * 4, -v, v) * dt;
      s.y += (y - s.y) * (1 - Math.exp(-dt * 5));
    }
    next() {
      this.stance('feet');
      this.turn++; this.plan = ['strips', 'track', 'aside'][this.turn % 3];
      this.walk(1.4); this.to('hover');
    }
    do_hover(dt) {
      this.face();
      this.fly(clamp(this.player.x - this.dir * 95, this.l + 40, this.r - 40), this.sky + 7 * Math.sin(this.now / 260), dt);
      if (this.age < 1000 || (Math.abs(this.dx) > 290 && this.age < 5000)) return;
      if (this.plan === 'track') { this.dives = this.phase === 3 ? 2 : 1; this.track(); }
      else if (this.plan === 'strips') { this.pose(2); this.warnTo('snipsnip', 850); }
      else this.goAside();
    }

    // --- the dive ---
    track() { this.walk(2.4); this.warnTo('track', this.per(this.C.trackMs)); }
    do_track(dt) {
      this.fly(clamp(this.player.x, this.l + 24, this.r - 24), this.sky, dt, 260);
      if (this.k < 1) return;
      this.aim = this.sprite.x;                              // from here on she won't change her mind
      this.pose(3); this.stance('beak');
      this.warnTo('lock', this.per(this.C.lockMs), -20);
    }
    do_lock() {
      this.sprite.setPosition(this.aim + 1.5 * Math.sin(this.age / 18), this.floor - 100 - 12 * Math.min(1, this.k))
        .setAngle(this.tilt * Math.min(1, this.age / 200));
      if (this.k < 1) return;
      this.danger = true; sfx('dash'); this.to('fall');
    }
    do_fall(dt) {
      const s = this.sprite;
      s.x = this.aim; s.y += this.C.fall * Math.min(1, 0.35 + this.age / 200) * dt;
      if (s.y < this.floor + 6) return;
      s.y = this.floor + 10; this.danger = false;
      this.scene.cameras.main.shake(180, 0.01);
      sfx('spike');
      splash(this.scene, s.x, this.floor - 2, 0xfff3d6, 1, 8);
      if (--this.dives > 0) { this.to('pull'); return; }
      this.scene.fx.say(s.x, s.y - 160, '¡CLAVADA!');
      this.openUp(this.per(this.C.stuckMs));
      this.pose(3); this.upAt = this.now + 800;              // beak in the ground, then on her feet, seeing stars
    }
    do_open(dt) {
      if (this.tilt && this.now > this.upAt) { this.stance('feet'); this.pose(4); this.sprite.setY(this.floor); }
      super.do_open(dt);
    }
    do_pull(dt) {
      const s = this.sprite;
      if (this.age < 260) { s.setAngle(this.tilt + 6 * Math.sin(this.age / 20)); return; }
      if (this.tilt) { this.stance('feet'); this.walk(2.4); }
      this.fly(s.x, this.sky, dt);
      if (this.age > 700) this.track();
    }

    // --- paper strips ---
    do_snipsnip(dt) {
      this.fly(this.sprite.x, this.sky - 6, dt);
      this.sprite.setFrame(Math.floor(this.age / 110) % 2 ? 0 : Math.min(2, this.art.n - 1));
      if (this.k < 1) return;
      const n = this.per(this.C.strips), s = this.sprite;
      sfx('swing');
      for (let i = 0; i < n; i++) {
        const x = this.spot(this.player.x, 84);
        if (x !== null) new Falling(this, s.x + this.dir * 40, s.y - 84, { x, kind: 'strip', ms: this.C.stripMs + i * 160 });
      }
      this.walk(1.4); this.to('watch');
    }
    do_watch(dt) {
      this.fly(this.sprite.x, this.sky + 6 * Math.sin(this.now / 200), dt);
      if (!this.bits.some(b => b.state === 'fall')) this.land();
    }

    // --- the long cut: a dotted line, high or low ---
    goAside() {
      const p = this.player.x, room = d => (d > 0 ? this.r - p : p - this.l), side = room(1) > room(-1) ? 1 : -1;
      this.aim = clamp(p + side * 250, this.l + 60, this.r - 60);
      this.end = clamp(p - side * 250, this.l + 60, this.r - 60);
      this.dir = -side; this.low = this.turn % 2 === 0;
      this.cuts = this.phase === 3 ? 2 : 1;
      this.stance('feet'); this.walk(2); this.to('aside');
    }
    do_aside(dt) {
      this.fly(this.aim, Math.min(this.laneY(this.low) + 70, this.floor + 12), dt, 520);
      if (this.age < 800) return;
      this.pose(3); this.stance('middle');
      this.sprite.setPosition(this.aim, this.laneY(this.low));
      this.lane = { y: this.lineY(this.low), low: this.low };
      this.warnTo('line', this.per(this.C.lineMs), 46);
    }
    lineY(low) { return this.laneY(low) + 8; }
    do_line() {
      this.sprite.setPosition(this.aim - this.dir * 14 * Math.min(1, this.k), this.laneY(this.low) + Math.sin(this.age / 20));
      if (this.k < 1) return;
      this.danger = true; sfx('dash'); this.to('cut');
    }
    do_cut(dt) {
      const s = this.sprite;
      s.x += this.dir * this.per(this.C.cut) * dt;
      if (this.now > (this.scrap || 0)) { this.scrap = this.now + 60; this.scene.fx.rise(s.x - this.dir * 50, this.lane.y + 6, 0xfff3d6); }
      if ((this.end - s.x) * this.dir > 0) return;
      this.danger = false; this.lane = null; sfx('swing');
      if (--this.cuts > 0) {                                  // and back, along the other line
        [this.aim, this.end] = [this.end, this.aim];
        this.dir *= -1; this.low = !this.low;
        this.stance('feet'); this.walk(2); s.y += 60; this.to('aside');
        return;
      }
      s.y += 60; this.land();
    }

    /** Worn out: down to the ground, where a kid can reach her. */
    land() {
      const s = this.sprite;
      this.stance('feet'); this.walk(1);
      this.x1 = s.x; this.y1 = Math.min(s.y, this.floor); this.to('land');
    }
    do_land() {
      const k = Math.min(1, this.age / 520), e = k * k * (3 - 2 * k);
      this.sprite.setPosition(this.x1 + (clamp(this.x1, this.l + 40, this.r - 40) - this.x1) * e, this.y1 + (this.floor - this.y1) * e);
      if (k === 1) this.openUp(this.C.tiredMs);
    }
    anger() { this.lane = null; this.stance('feet'); this.sprite.setY(this.floor); super.anger(); }
    rest() { this.lane = null; this.stance('feet'); super.rest(); }
    defeat() { if (this.alive) this.stance('feet'); super.defeat(); }
    extraMarks() { return this.state === 'lock' ? [{ x: this.aim, w: 44, k: Math.min(1, this.k) }] : []; }
    drawMore(g) {
      if (this.state === 'lock') for (let y = this.sprite.y + 8; y < this.floor - 8; y += 12) g.fillStyle(0x2b2140, 0.8).fillRect(this.aim - 2, y - 1, 4, 8).fillStyle(0xffca48).fillRect(this.aim - 1, y, 2, 6);
      if (!this.lane) return;
      const y = this.lane.y, on = this.state === 'line' ? Math.min(1, this.age / 300) : 1, from = this.aim, to = this.aim + (this.end + this.dir * 70 - this.aim) * on;
      const a = Math.min(from, to), w = Math.abs(to - from);
      g.fillStyle(0xff5a3c, this.state === 'line' ? 0.2 + 0.1 * Math.sin(this.now / 60) : 0.12).fillRect(a, y - 15, w, 30);
      for (let x = a; x < a + w; x += 18) g.fillStyle(0x2b2140, 0.9).fillRect(x - 1, y - 3, 13, 6).fillStyle(0xfff3ac).fillRect(x, y - 2, 11, 4);
    }
  }

  // ===========================================================================
  // Borrón, on the last page: a drawing nobody finished.
  // ===========================================================================
  /** One of his copies: grey, and gone at the first touch of paint. */
  class Copy extends Bit {
    constructor(boss, x) {
      const s = boss.sprite, sc = boss.scene;
      super(boss, sc.add.sprite(x, boss.floor, s.texture.key, 0).setOrigin(0.5, 1).setScale(boss.C.small).setDepth(8.5).setTint(0x9c9aa8).setAlpha(0.8));
      this.stands = true;
    }
    get box() { return this.boss.shape(); }
    think() {
      const b = this.boss;
      this.danger = b.danger;
      this.mark = this.leap && b.landing !== null ? { x: this.leap[1], w: 40, k: b.landing } : null;
      if (this.leap) b.place(this.sprite, this.leap);
      if (b.state === 'open') this.sprite.setAngle(-3 * Math.sin(this.now / 150)).setFrame(Math.min(4, b.art.n - 1));
      else this.sprite.setFrame(b.sprite.frame.name).setAngle(0);
      this.sprite.setFlipX(b.player.x < this.sprite.x);
    }
    defeat() {
      if (!this.alive) return;
      const b = this.bounds();
      splash(this.scene, b.centerX, b.centerY, 0x9c9aa8, 1.2, 9);
      joy(this.scene, b.centerX, b.centerY, 'confetti', { dry: true, size: 0.7 });
      this.remove();
    }
  }

  class Borron extends Boss {
    constructor(sc, x, y) {
      super(sc, x, y, 'boss_borron', 'Borrón', 'borron');
      this.lines = ['¡Lo borro todo!', '¡Yo también quiero color!'];
      this.size = 1; this.rubbed = [];
    }
    shape() { return [this.body[0] * this.size * (this.danger ? 0.75 : 1), this.body[1] * this.size]; }
    get small() { return this.phase === 3; }
    next() {
      this.turn++;
      if (this.small) { this.swirl(); return; }
      this.plan = this.phase === 1 ? (this.turn % 2 ? 'scrawl' : 'bars') : (this.turn % 2 ? 'throw' : 'scrawl');
      // A harmless hop to the far side of the kid, or nearer if he's far.
      const s = this.sprite, side = Math.sign(this.dx) || 1;
      const goal = Math.abs(this.dx) > 260 ? this.player.x - side * 190 : s.x + side * clamp(Math.abs(this.dx) - 170, -90, 90);
      this.hop = [s.x, clamp(goal, this.l + 50, this.r - 50)];
      this.walk(2); this.to('hop');
    }
    do_hop() {
      const k = Math.min(1, this.age / 620), s = this.sprite;
      s.setPosition(this.hop[0] + (this.hop[1] - this.hop[0]) * k, this.floor - 46 * Math.sin(k * Math.PI));
      if (k < 1 || this.age < 900) return;
      this.face();
      const ms = this.per(this.C.warnMs);
      this.pose(2);
      if (this.plan === 'scrawl') { this.left = this.per(this.C.waves); this.warnTo('scrawl', ms); }
      else if (this.plan === 'bars') {
        this.warnTo('bars', ms);
        for (let i = 0; i < 3; i++) { const x = this.spot(this.player.x, 100); if (x !== null) new Stalk(this, x, { kind: 'scribble', h: 54, warnMs: ms, delay: i * 90, ms: 900 }); }
      } else { this.left = this.C.balls; this.rub(); this.warnTo('puff', ms); }
    }
    do_scrawl() {
      this.sprite.setAngle(3 * Math.sin(this.age / 26));
      if (this.k < 1) return;
      this.sprite.setAngle(0); this.face(); this.pose(3); sfx('wave');
      new Wave(this, this.dir, this.per(this.C.waveV));
      if (this.phase > 1) new Wave(this, -this.dir, this.per(this.C.waveV));
      this.left--; this.to('wrote');
    }
    do_wrote() {
      if (this.left > 0 ? this.age < 450 : this.bits.length && this.age < 2400) return;
      if (this.left > 0) { this.pose(2); this.warnTo('scrawl', 750); } else this.openUp(this.per(this.C.openMs));
    }
    do_bars() {
      this.sprite.setAngle(this.k < 1 ? 3 * Math.sin(this.age / 26) : 0);
      if (this.k >= 1 && this.k < 1.1) this.pose(3);
      if (!this.bits.length && this.age > this.warnMs + 200) this.openUp(this.per(this.C.openMs));
    }
    do_puff() {
      const s = this.sprite, sc = this.scene;
      s.setScale(1 + 0.07 * Math.min(1, this.k) + 0.02 * Math.sin(this.age / 25), 1);
      if (this.k < 1) return;
      s.setScale(1); this.face(); this.pose(3);
      new InkBall(sc, s.x + this.dir * 26, s.y - this.body[1] * 0.8, { owner: this, key: scrawlBall(sc), frame: 'ball', color: 0x6a6480,
        to: { x: clamp(this.player.x, this.l + 10, this.r - 10), y: this.floor }, ms: this.C.flyMs, arc: 60 });
      this.left--; this.to('shot');
    }
    do_shot() {
      if (this.age < 480) return;
      if (this.left > 0) { this.pose(2); this.warnTo('puff', 720); return; }
      if (this.scene.enemies.some(e => e.owner === this && e.alive) && this.age < 2600) return;
      this.openUp(this.per(this.C.openMs));
    }

    // --- rubbing out the ledges above (never the floor) ---
    rub() {
      if (this.rubbed.length || !this.scene.layer) return;
      const sc = this.scene, L = GAME.Level.LEDGE, tiles = [];
      sc.layer.forEachTile(t => { if (t.index >= L && t.pixelX >= this.l && t.pixelX < this.r && t.pixelY < this.floor && t.pixelY > this.floor - 260) tiles.push(t); });
      if (!tiles.length) return;
      const runs = [];                                        // whole ledges, not single tiles
      tiles.sort((a, b) => a.y - b.y || a.x - b.x).forEach(t => {
        const r = runs[runs.length - 1], z = r && r[r.length - 1];
        if (z && z.y === t.y && z.x === t.x - 1) r.push(t); else runs.push([t]);
      });
      // Not the one the kid stands on, if there's another.
      const p = this.player, on = r => Math.abs(p.y - r[0].pixelY) < 6 && p.x > r[0].pixelX - 8 && p.x < r[r.length - 1].pixelX + 24;
      const run = pick(runs.filter(r => !on(r)).length ? runs.filter(r => !on(r)) : runs);
      const x = run[0].pixelX, y = run[0].pixelY, w = run.length * T;
      // The scene may draw its ledges with pictures over hidden tiles.
      const pics = sc.children.list.filter(o => o.texture && /-platform$/.test(o.texture.key) && o.x >= x - 2 && o.x < x + w && Math.abs(o.y - y) < 24)
        .concat(...sc.children.list.filter(o => o.type === 'Layer').map(l => l.list.filter(o => o.texture && /-platform$/.test(o.texture.key) && o.x >= x - 2 && o.x < x + w && Math.abs(o.y - y) < 24)));
      this.rubbed = [{ tiles: run, pics, x, y, w, at: this.now + 1100, gone: false, alpha: run[0].alpha }];
    }
    tendLedges() {
      for (const r of this.rubbed) {
        if (!r.gone && this.now < r.at) {
          const a = Math.floor(this.now / 90) % 2 ? 0.35 : 1;
          r.tiles.forEach(t => { if (r.alpha) t.setAlpha(a); });
          r.pics.forEach(o => o.setAlpha(a));
        } else if (!r.gone) {
          r.gone = true; r.at = this.now + this.C.eraseMs;
          r.tiles.forEach(t => { t.setCollision(false); t.setAlpha(Math.min(t.alpha, 0.12)); });
          r.pics.forEach(o => o.setAlpha(0.12));
          for (let i = 0; i < r.tiles.length; i += 2) K.crumbs(this.scene, r.x + i * T + 8, r.y + 4, 3);
          sfx('break');
        } else if (r.gone && this.now > r.at) this.mend();
      }
    }
    mend() {
      for (const r of this.rubbed) if (r.gone) {
        r.tiles.forEach(t => { t.setCollision(false, false, true, false); t.setAlpha(r.alpha); });
        r.pics.forEach(o => o.setAlpha(1));
        this.scene.fx.sparkles(r.x + r.w / 2, r.y + 4, 0xffffff, 8);
      }
      this.rubbed = [];
    }

    // --- phase 3: small, frantic, and not alone ---
    angered() { if (this.small) { this.mend(); this.to('shrink'); } else super.angered(); }
    do_shrink() {
      const k = Math.min(1, this.age / 600);
      this.size = 1 + (this.C.small - 1) * k;
      this.sprite.setScale(this.size).setAngle(720 * k);
      if (k === 1) { this.sprite.setAngle(0); this.next(); }
    }
    /** He and two copies whirl together and land in three places. */
    swirl() {
      this.clearBits();
      // Around the kid, never on top.
      const s = this.sprite, p = this.player, places = Phaser.Utils.Array.Shuffle([-140, 140, -240, 240, -330, 330]
        .map(d => p.x + d).filter(x => x > this.l + 24 && x < this.r - 24).slice(0, 3));
      this.jump = [s.x, places[0]];
      this.walk(3); this.ghost = true; this.leapsLeft = this.C.leaps; this.to('swirl');
      for (const x of places.slice(1)) { const c = new Copy(this, s.x); c.ghost = true; c.leap = [s.x, x]; }
      sfx('swing');
    }
    /** Where someone is on the way from a to b, k through a leap. */
    place(s, [a, b]) {
      if (this.state === 'swirl') { const k = Math.min(1, this.age / 900); s.setPosition(a + (b - a) * k + 26 * Math.sin(k * 12 + b) * (1 - k), this.floor - 70 * Math.sin(k * Math.PI)); }
      else if (this.state === 'leap') { const k = Math.min(1, this.age / this.C.leapMs); 
        // Over the mark first, then straight down onto it.
        const e = Math.min(1, k / 0.62), h = k < 0.4 ? Math.sin(k / 0.4 * Math.PI / 2) : k < 0.62 ? 1 : 1 - ((k - 0.62) / 0.38) ** 2;
        s.setPosition(a + (b - a) * e * e * (3 - 2 * e), this.floor - 100 * h);
      }
      else s.setPosition(this.state === 'crouch' ? a : b, this.floor);
    }
    do_swirl() {
      this.place(this.sprite, this.jump);
      if (this.age < 1000) return;
      this.ghost = false; this.bits.forEach(c => { c.ghost = false; });
      this.crouch();
    }
    crouch() {
      if (!this.leapsLeft) { this.openUp(this.per(this.C.openMs)); return; }
      this.leapsLeft--;
      // Everyone aims at a spot of their own: on the kid, and well to each side.
      const all = [this, ...this.bits.filter(b => b instanceof Copy)], x = this.player.x;
      const spots = [x, x - 112, x + 112].filter(v => v > this.l + 20 && v < this.r - 20);
      all.forEach((who, i) => {
        const from = who === this ? this.sprite.x : who.sprite.x, to = spots[(i + this.leapsLeft) % 3];
        const leap = [from, to === undefined ? from : to];
        if (who === this) this.jump = leap; else who.leap = leap;
      });
      this.pose(2); this.warnTo('crouch', this.C.crouchMs);
    }
    do_crouch() {
      this.face();
      this.sprite.setScale(this.size * 1.12, this.size * (0.85 + 0.03 * Math.sin(this.age / 25)));
      if (this.k < 1) return;
      this.sprite.setScale(this.size); this.pose(3); sfx('jump'); this.to('leap');
    }
    do_leap() {
      const k = this.age / this.C.leapMs;
      this.place(this.sprite, this.jump);
      this.danger = k > 0.64 && k < 1;                        // only on the way down
      if (k < 1) return;
      this.danger = false;
      [this, ...this.bits].forEach(w => { if (w.sprite.scene) splash(this.scene, w.sprite.x, this.floor - 3, 0x6a6480, 0.6, 4); });
      this.scene.cameras.main.shake(70, 0.004);
      this.jump = [this.jump[1], this.jump[1]]; this.pose(0); this.to('landed');
    }
    do_landed() {
      for (const c of this.bits) if (c.leap) c.leap = [c.leap[1], c.leap[1]];
      if (this.age > 260) this.crouch();
    }
    recover() {
      if (this.small) for (const c of this.bits) { splash(this.scene, c.sprite.x, this.floor - 20, 0x9c9aa8, 1, 6); c.remove(); }
      super.recover();
    }

    think(dt, dx, dy, player) { super.think(dt, dx, dy, player); if (this.alive && this.active) this.tendLedges(); }
    rest() { this.mend(); super.rest(); this.sprite.setScale(this.size); }
    /** 0 -> 1 from the crouch to the ground, or null. */
    get landing() {
      const { crouchMs, leapMs } = this.C;
      return this.state === 'crouch' ? this.age / (crouchMs + leapMs) : this.state === 'leap' ? Math.min(1, (crouchMs + this.age) / (crouchMs + leapMs)) : null;
    }
    extraMarks() { return this.landing === null ? [] : [{ x: this.jump[1], w: 44, k: this.landing }]; }
    drawMore() {
      if (!this.small || this.ghost) return;
      // The colours he drank show through: only the real one has them.
      const g = this.topInk, b = this.bounds();
      PARTY.forEach((c, i) => {
        const a = this.now / 300 + i * 0.9, x = Math.round(b.centerX + b.width * 0.62 * Math.cos(a)), y = Math.round(b.centerY + b.height * 0.5 * Math.sin(a));
        g.fillStyle(0x2b2140).fillRect(x - 4, y - 4, 8, 8).fillStyle(c).fillRect(x - 3, y - 3, 6, 6);
      });
    }
    /** He doesn't burst. The colours leave, and what's left sits down. */
    farewell() {
      this.mend();
      const sc = this.scene, s = this.sprite, o = { t: 0 }, x0 = s.x, from = this.size, kid = sc.player.x;
      // He shuffles out from behind the kid: everyone should see this.
      const side = Math.sign(x0 - kid) || 1;
      let x1 = Math.abs(x0 - kid) > 60 ? x0 : kid + side * 64;
      if (x1 < this.l + 30 || x1 > this.r - 30) x1 = kid - side * 64;
      s.setFlipX(x1 > kid);
      let n = 0, x = x0;
      sc.tweens.add({ targets: o, t: 1, duration: 2600,
        onUpdate: () => {
          while (n < PARTY.length && o.t > n * 0.1) { joy(sc, x, s.y - this.fig[1] * from * 0.5, n % 2 ? 'bird' : 'butterfly', { color: PARTY[n], size: 1.2 }); if (n) sfx('paint', { n }); n++; }
          const k = Math.min(1, o.t * 1.4);
          x = x0 + (x1 - x0) * Math.min(1, o.t * 2.5);
          s.setPosition(x, this.floor).setScale((from + (0.45 - from) * k) * (1 + 0.05 * Math.sin(o.t * 40) * (1 - k)));
        },
        onComplete: () => { s.setScale(0.45); this.finish(); } });
    }
  }

  GAME.BOSSES = {
    sacapuntas: (sc, x, y) => new Sacapuntas(sc, x, y),
    pulpo: (sc, x, y) => new Pulpo(sc, x, y),
    tijera: (sc, x, y) => new Tijera(sc, x, y),
    borron: (sc, x, y) => new Borron(sc, x, y),
  };
})();

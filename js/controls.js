/* ---------------------------------------------------------------------------
 * Input: four on-screen buttons plus keyboard.
 * The buttons are only there (to see and to press) while playing by touch.
 *
 * Held state comes from BOTH sources, unioned:
 *   1. polling every active pointer against the button circles each frame, and
 *   2. explicit pointerdown/move/up bookkeeping.
 * Either alone has a failure mode. Polling misses a tap that goes down and up
 * between two frames -- which is exactly what a jump or an attack is, while a
 * direction is held for many frames and is never missed. Events alone lose a
 * finger that slides off a button or is swallowed by a browser gesture.
 *
 * Presses are additionally LATCHED on pointerdown, so a tap shorter than one
 * frame still fires. That is the difference between "jump doesn't work" and
 * "jump works".
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.Controls = class Controls {
  constructor(scene) {
    this.scene = scene;
    const H = GAME.WORLD.height;

    // On a landscape phone the 360-tall screen is shown ~1.08x, so a radius of
    // 42 is ~91 physical px across. The hit radius is far larger than the
    // circle you can see -- small hands land wide.
    const W = GAME.WORLD.width;
    const R = 42, HIT = 64, y = H - 62;
    this.buttons = [
      { id: 'left',   x: 58,      y: y, r: R, hit: HIT, glyph: 'left' },
      { id: 'right',  x: 156,     y: y, r: R, hit: HIT, glyph: 'right' },
      { id: 'attack', x: W - 156, y: y, r: R, hit: HIT, glyph: 'blade' },
      { id: 'jump',   x: W - 58,  y: y, r: R, hit: HIT, glyph: 'up' },
    ];

    this.state = this.blank();
    this.prev = this.blank();
    this.latch = this.blank();     // set by pointerdown, consumed by update()
    this.consumed = this.blank();
    this.byPointer = {};           // pointerId -> button id
    this.stale = { jump: true, attack: true };   // held since before: see settle()

    // main.js already allocates four touch pointers for the whole game.
    // Adding more per level would exhaust Phaser's global pointer pool.

    scene.input.on('pointerdown', (p) => {
      if (scene.menu) return;
      const b = this.hitTest(p.x, p.y);
      if (b) { this.byPointer[p.id] = b.id; this.latch[b.id] = true; }
    });
    scene.input.on('pointermove', (p) => {
      if (!p.isDown) { delete this.byPointer[p.id]; return; }
      const b = this.hitTest(p.x, p.y, this.byPointer[p.id]);
      if (b) this.byPointer[p.id] = b.id; else delete this.byPointer[p.id];
    });
    const release = (p) => { delete this.byPointer[p.id]; };
    scene.input.on('pointerup', release);
    scene.input.on('pointerupoutside', release);
    scene.input.on('pointercancel', release);
    scene.input.on('gameout', () => { this.byPointer = {}; });
    const reset = () => {
      this.byPointer = {};
      this.latch = this.blank();
      this.state = this.blank();
      this.draw();
    };
    scene.game.events.on('blur', reset);
    scene.events.once('shutdown', () => scene.game.events.off('blur', reset));

    const kb = scene.input.keyboard;
    this.keys = kb.addKeys({
      left: Phaser.Input.Keyboard.KeyCodes.LEFT,
      right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
      up: Phaser.Input.Keyboard.KeyCodes.UP,
      space: Phaser.Input.Keyboard.KeyCodes.SPACE,
      z: Phaser.Input.Keyboard.KeyCodes.Z,
      x: Phaser.Input.Keyboard.KeyCodes.X,
      f: Phaser.Input.Keyboard.KeyCodes.F,
      a: Phaser.Input.Keyboard.KeyCodes.A,
      d: Phaser.Input.Keyboard.KeyCodes.D,
      w: Phaser.Input.Keyboard.KeyCodes.W,
    });
    kb.addCapture([
      Phaser.Input.Keyboard.KeyCodes.LEFT, Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.UP, Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
    ]);

    this.gfx = scene.add.graphics().setScrollFactor(0).setDepth(1000);
    const blade = this.buttons.find(b => b.glyph === 'blade');
    if (scene.textures.exists('brush')) {
      this.bladeIcon = scene.add.image(blade.x, blade.y, 'brush')
        .setScale(1.6).setAngle(-35).setScrollFactor(0).setDepth(1001).setAlpha(0.8);
    }
    this.draw();
    this.teach();
    GAME.Device.on(scene, () => { reset(); this.teach(); });
  }

  blank() { return { left: false, right: false, jump: false, attack: false }; }

  /** Nearest containing button, so overlapping hit zones can't fire two
   *  directions at once. */
  hitTest(px, py, previous) {
    if (!GAME.Device.touch) return null;
    let best = null, bestD = Infinity;
    for (const b of this.buttons) {
      const d = Phaser.Math.Distance.Squared(px, py, b.x, b.y);
      // Allow thumbs to drift. Require a deliberate slide to change buttons.
      const radius = b.hit + (previous === b.id ? 21 : 0);
      const cost = d - (previous === b.id ? 1300 : 0);
      if (d <= radius * radius && cost < bestD) { bestD = cost; best = b; }
    }
    return best;
  }

  update() {
    this.prev = this.state;
    this.consumed = this.latch;
    this.latch = this.blank();

    const s = this.blank();

    // (1) polled pointers
    for (const p of this.scene.input.manager.pointers) {
      if (!p || !p.isDown) continue;
      const b = this.hitTest(p.x, p.y, this.byPointer[p.id]);
      if (b) s[b.id] = true;
    }
    // (2) event bookkeeping
    for (const id in this.byPointer) s[this.byPointer[id]] = true;
    // (3) a press latched since the last frame counts as held this frame too,
    //     so a sub-frame tap still reads as a real button press.
    for (const n in this.consumed) if (this.consumed[n]) s[n] = true;

    const k = this.keys;
    const own = {
      left: k.left.isDown || k.a.isDown,
      right: k.right.isDown || k.d.isDown,
      jump: k.space.isDown || k.up.isDown || k.w.isDown,
      attack: k.z.isDown || k.x.isDown || k.f.isDown,
    };
    for (const n in own) {
      if (!own[n]) this.stale[n] = false;
      else if (!this.stale[n]) s[n] = true;
    }
    this.learn(s);

    const changed = ['left', 'right', 'jump', 'attack'].some(n => s[n] !== this.state[n]);
    this.state = s;
    if (changed) this.draw();
  }

  pressed(name) {
    return (this.state[name] && !this.prev[name]) || this.consumed[name];
  }
  held(name) { return this.state[name]; }

  /** Back from a menu: the press that closed it must not become a jump or a
   *  stroke, so what is held right now only counts once it's been let go. */
  settle() {
    this.byPointer = {}; this.latch = this.blank();
    this.stale = { jump: true, attack: true };
  }

  // --- which key does what ------------------------------------------------------
  /** Small pictures of the keys where the buttons would be. Each goes away
   *  once it has been used, and doesn't come back until the page is reloaded. */
  teach() {
    const U = GAME.UI, H = GAME.WORLD.height, W = GAME.WORLD.width;
    if (this.lesson) this.lesson.forEach((c) => c.destroy());
    this.lesson = [];
    if (GAME.Device.touch) return;
    const card = (what, x, keys, icon) => {
      if (GAME.Controls.known[what]) return;
      const c = this.scene.add.container(0, H - 24).setDepth(1000);
      let at = 0;
      for (const key of keys) { const p = U.key(this.scene, 0, 0, key); p.x = at + p.w / 2; at += p.w + 4; c.add(p); }
      if (icon) { c.add(U.addIcon(this.scene, at + 13, 0, icon)); at += 26; }
      c.x = Math.round(x < W / 2 ? x : x - at);
      c.what = what;
      U.pin(c);
      this.lesson.push(c);
    };
    card('move', 14, ['left', 'right']);
    card('attack', W - 118, ['brush'], 'brush');
    card('jump', W - 14, ['jump'], 'jump');
  }
  learn(s) {
    if (!this.lesson.length) return;
    const used = { move: s.left || s.right, jump: s.jump, attack: s.attack };
    this.lesson = this.lesson.filter((c) => {
      if (!used[c.what]) return true;
      GAME.Controls.known[c.what] = true;
      this.scene.tweens.add({ targets: c, alpha: 0, y: c.y - 8, delay: 900, duration: 350, onComplete: () => c.destroy() });
      return false;
    });
  }

  draw() {
    const g = this.gfx;
    g.clear();
    if (this.bladeIcon) this.bladeIcon.setVisible(GAME.Device.touch);
    if (!GAME.Device.touch) return;
    for (const b of this.buttons) {
      const on = this.state[b.id];
      const accent = b.id === 'jump' ? 0x7dffe3 : b.id === 'attack' ? 0xffd26f : 0xe7eeff;
      const y = b.y + (on ? 3 : 0);
      g.fillStyle(0x15142b, on ? 0.58 : 0.32).fillCircle(b.x, b.y + 3, b.r);
      g.fillStyle(on ? accent : 0x211e43, on ? 0.49 : 0.19).fillCircle(b.x, y, b.r - 1);
      g.lineStyle(on ? 3 : 2, accent, on ? 1 : 0.77).strokeCircle(b.x, y, b.r - 1);
      g.fillStyle(on ? 0xffffff : accent, on ? 1 : 0.92);
      this.glyph(g, { ...b, y });
    }
  }

  glyph(g, b) {
    const s = b.r * 0.42;
    switch (b.glyph) {
      case 'left':
        g.fillTriangle(b.x + s * 0.55, b.y - s, b.x + s * 0.55, b.y + s, b.x - s * 0.75, b.y);
        break;
      case 'right':
        g.fillTriangle(b.x - s * 0.55, b.y - s, b.x - s * 0.55, b.y + s, b.x + s * 0.75, b.y);
        break;
      case 'up':
        g.fillRect(b.x - 6, b.y + 6, 12, 12);
        g.fillTriangle(b.x - s, b.y + s * 0.55, b.x + s, b.y + s * 0.55, b.x, b.y - s * 0.75);
        break;
      case 'blade':
        if (this.bladeIcon) this.bladeIcon.setY(b.y).setAlpha(this.state.attack ? 1 : 0.95);
        else g.fillCircle(b.x, b.y, s * 0.85);
        break;
    }
  }
};
GAME.Controls.known = {};            // which keys have been used

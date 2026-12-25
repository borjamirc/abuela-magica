/* What surrounds the kids: dust at their feet, the shadow that shows where
 * they'll land, and Olimpia's umbrella while she glides. */
window.GAME = window.GAME || {};

GAME.HeroFx = class HeroFx {
  constructor(scene) {
    this.scene = scene;
    this.umbrella = this.makeUmbrella();
    this.open = 0;
    this.shadow = scene.add.graphics().setDepth(3);
    this.wasGrounded = true;
    this.dust = [];
    this.nextStep = 0;
    // Physics applies its final displacement after Scene.update.
    scene.events.on('postupdate', this.align, this);
    scene.events.once('shutdown', () => scene.events.off('postupdate', this.align, this));
  }

  align() {
    const p = this.scene.player;
    if (!this.umbrella.visible) return;
    const s = this.scene, tilt = Phaser.Math.Clamp(p.body.velocity.x / 14, -11, 11);
    this.umbrella.setPosition(Math.round(p.x + s.facing * 7), Math.round(p.y - s.char.figure[1] * 0.62)).setAngle(tilt).setAlpha(p.alpha);
  }

  draw(time, delta, onGround) {
    const s = this.scene, p = s.player, v = p.body.velocity;
    const speed = Math.min(1, Math.abs(v.x) / GAME.MOVE.speed);
    // It pops open, and folds as soon as she lets go.
    this.open = Phaser.Math.Clamp(this.open + (s.hero.gliding ? delta / 110 : -delta / 80), 0, 1);
    this.umbrella.setVisible(this.open > 0).setScale(0.35 + 0.65 * this.open, 0.6 + 0.4 * this.open);
    this.shadow.clear();
    this.projectShadow(p, onGround);
    const grounded = onGround && v.y >= 0;
    if (!s.busy && !s.kite && !s.swim && !s.cart) {
      if (grounded !== this.wasGrounded) this.puff(time, p, 0);
      else if (grounded && speed > 0.65 && time > this.nextStep) {
        this.puff(time, p, -Math.sign(v.x));
        this.nextStep = time + 165;
      }
    }
    this.wasGrounded = grounded;
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i], t = (time - d.start) / 260;
      if (t >= 1) { this.dust.splice(i, 1); continue; }
      const r = Math.ceil(3 * (1 - t));
      const x = Math.round(d.x + t * d.dx), y = Math.round(d.y - t * d.dy);
      this.shadow.fillStyle(d.color, 0.9 - t * 0.8).fillRect(x - r, y - 1, 2 * r, 2);
      if (r > 1) this.shadow.fillRect(x - 1, y - r, 2, 2 * r);
    }
  }

  puff(time, p, side) {
    for (const dir of (side ? [side] : [-1, 1])) {
      for (let i = 0; i < 3; i++) this.dust.push({
        x: p.x + dir * (4 + i * 2), y: p.y - 2, dx: dir * (7 + 7 * i), dy: [12, 6, 3][i],
        start: time, color: i === 1 ? this.scene.char.color : 0xfff4df,
      });
    }
  }

  // A landing marker narrows with altitude. Never draw one over a pit.
  projectShadow(p, onGround) {
    const s = this.scene, x = Math.round(p.x), feet = Math.round(p.y) + 1;
    let y = onGround ? feet : Infinity;
    if (!onGround) {
      const T = GAME.WORLD.tile;
      for (let h = Math.ceil((feet - 2) / T) * T; h < feet + 200; h += T) {
        const tile = s.layer.getTileAtWorldXY(x, h);
        if (tile && tile.index >= 0) { y = h; break; }
      }
      for (const group of [s.movers, s.crumbles, s.beats, s.paint.sketches, s.blocks]) {
        for (const platform of group) {
          const b = platform.sprite.body;
          if (b.enable && b.top >= feet - 2 && b.left <= x && b.right >= x) y = Math.min(b.top, y);
        }
      }
    }
    if (y - feet >= 200) return;
    const r = Math.round(14 - (y - feet) / 22);
    y = Math.round(y);
    this.shadow.fillStyle(0x19112b, 0.42).fillRect(x - r, y - 1, 2 * r, 2)
      .fillRect(x - r + 4, y - 2, 2 * r - 8, 1).fillRect(x - r + 4, y + 1, 2 * r - 8, 1);
  }

  /** Drawn once per colour: a round umbrella with a curved handle. */
  makeUmbrella() {
    const sc = this.scene, paint = GAME.progress.paint().colors, own = sc.char.color;
    const cols = paint || [own, 0xfff3d6], key = 'umbrella-' + cols.join('-');
    if (!sc.textures.exists(key)) {
      const W = 58, H = 62, cv = sc.textures.createCanvas(key, W, H), c = cv.getContext(), ink = '#1c1226';
      const hex = n => '#' + n.toString(16).padStart(6, '0');
      const cx = W / 2, R = 27, inside = (x, y) => {
        const u = (x - cx) / R, d = Math.sqrt(Math.max(0, 1 - u * u)) * 24;
        const rim = 28 - 4 * Math.abs(Math.sin((x - cx + R) / (2 * R) * Math.PI * 4));     // scalloped hem
        return Math.abs(u) < 1 && y >= 28 - d && y <= rim;
      };
      for (let y = 0; y < 34; y++) for (let x = 0; x < W; x++) {
        if (inside(x, y)) {
          const k = (x - cx) / Math.max(1, Math.sqrt(Math.max(0, 1 - ((28 - y) / 24) ** 2)) * R);
          const seg = Math.min(3, Math.floor((k + 1) * 2));
          c.fillStyle = hex(cols[seg % cols.length]); c.fillRect(x, y, 1, 1);
          if (k < -0.45 && y < 18) { c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(x, y, 1, 1); }
          if (y > 22) { c.fillStyle = 'rgba(28,18,38,.18)'; c.fillRect(x, y, 1, 1); }
        } else if (inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1)) { c.fillStyle = ink; c.fillRect(x, y, 1, 1); }
      }
      c.fillStyle = ink; c.fillRect(cx - 2, 0, 3, 4); c.fillRect(cx - 2, 28, 4, 29); c.fillRect(cx - 2, 55, 9, 5); c.fillRect(cx + 4, 52, 4, 6);
      c.fillStyle = '#c98f56'; c.fillRect(cx - 1, 28, 2, 29); c.fillRect(cx, 56, 6, 2); c.fillRect(cx + 5, 53, 2, 4);
      cv.refresh();
    }
    return sc.add.image(0, 0, key).setOrigin(0.5, 0.86).setDepth(14).setVisible(false);
  }
};

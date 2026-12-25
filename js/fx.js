/* ---------------------------------------------------------------------------
 * Little visual effects. Tween-driven pixel sprites rather than a particle
 * system: there are never more than a few dozen on screen, and each one stays
 * on whole pixels.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.Fx = class Fx {
  constructor(scene) { this.scene = scene; }

  sparkles(x, y, tint, n) {
    const sc = this.scene;
    for (let i = 0; i < (n || 8); i++) {
      const a = Math.random() * Math.PI * 2, r = 10 + Math.random() * 18;
      const p = sc.add.image(x, y, 'sparkle').setDepth(20).setTint(tint || 0xffffff);
      sc.tweens.add({
        targets: p, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r - 6, alpha: 0,
        duration: 380 + Math.random() * 260, ease: 'Quad.easeOut', onComplete: () => p.destroy(),
      });
    }
  }

  rise(x, y, tint) {
    const sc = this.scene;
    const p = sc.add.image(x + (Math.random() - 0.5) * 20, y, 'sparkle').setDepth(6).setTint(tint).setAlpha(0.9);
    sc.tweens.add({ targets: p, y: y - 40 - Math.random() * 20, alpha: 0, duration: 1100, onComplete: () => p.destroy() });
  }

  hit(x, y) {
    const sc = this.scene;
    const s = sc.add.image(x, y, 'hitstar').setDepth(21).setScale(1);
    sc.tweens.add({ targets: s, scale: 2, alpha: 0, angle: 45, duration: 220, onComplete: () => s.destroy() });
    this.sparkles(x, y, 0xffffff, 6);
  }

  /** One drop of Julieta's rain, down to the floor `deep` pixels below. */
  rain(x, y, deep, color, land) {
    const sc = this.scene, d = sc.add.image(x, y, 'drop').setTint(color).setDepth(12).setScale(0.8);
    sc.tweens.add({ targets: d, y: y + deep, duration: 90 + deep * 1.7, ease: 'Quad.easeIn', onComplete: () => { d.destroy(); this.splash(x, y + deep, color, 2); if (land) land(); } });
  }

  /** What a defeated enemy leaves behind: a heart, floating up and away. */
  heartRelease(x, y) {
    const sc = this.scene;
    const h = sc.add.image(x, y, 'heart-small').setDepth(21);
    sc.tweens.add({ targets: h, y: y - 46, duration: 1000, ease: 'Sine.easeOut' });
    sc.tweens.add({ targets: h, x: x + 6, duration: 250, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' });
    sc.tweens.add({ targets: h, alpha: 0, delay: 600, duration: 400, onComplete: () => h.destroy() });
  }

  say(x, y, str, ms = 950) {
    const sc = this.scene;
    const t = GAME.UI.text(sc, x, y, str, { size: 18, color: 0xfffaea, stroke: 0x2a1f3d, strokeW: 5, oy: 1, depth: 30 }).setScrollFactor(1);
    sc.tweens.add({ targets: t, y: y - 10, duration: ms, ease: 'Quad.easeOut' });
    sc.tweens.add({ targets: t, alpha: 0, delay: ms - 300, duration: 300, onComplete: () => t.destroy() });
  }

  /** Wet paint flying: droplets that fall. */
  splash(x, y, tint, n = 7) {
    const sc = this.scene;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.1 + 0.8 * Math.random()), v = 16 + Math.random() * 26;
      const p = sc.add.image(x, y, 'drop').setDepth(20).setTint(tint).setScale(0.35 + Math.random() * 0.45);
      sc.tweens.add({ targets: p, x: x + Math.cos(a) * v, duration: 420, ease: 'Quad.easeOut' });
      sc.tweens.add({ targets: p, y: y + Math.sin(a) * v, duration: 170, ease: 'Quad.easeOut',
        onComplete: () => sc.tweens.add({ targets: p, y: p.y + 30, alpha: 0, duration: 260, ease: 'Quad.easeIn', onComplete: () => p.destroy() }) });
    }
  }

  ring(x, y, tint, r = 22, ms = 260) {
    const sc = this.scene, g = sc.add.graphics().setDepth(14).setPosition(x, y), o = { t: 0 };
    sc.tweens.add({ targets: o, t: 1, duration: ms, ease: 'Quad.easeOut',
      onUpdate: () => g.clear().lineStyle(3 - 2 * o.t, tint, 1 - o.t).strokeEllipse(0, 0, 2 * r * o.t, r * o.t),
      onComplete: () => g.destroy() });
  }

  /** Francisco lands: paint thrown along the floor on both sides. */
  shock(x, y, tint) {
    this.ring(x, y - 3, tint, 60, 320);
    for (const d of [-1, 1]) for (let i = 1; i < 5; i++) {
      this.scene.time.delayedCall(i * 32, () => this.splash(x + d * i * 14, y - 4, tint, 2));
    }
  }

  /** An after-image of the kid in their own colour. */
  ghost(p, tint) {
    const sc = this.scene;
    const g = sc.add.image(p.x, p.y, p.texture.key, p.frame.name).setOrigin(p.originX, p.originY)
      .setFlipX(p.flipX).setTintFill(tint).setAlpha(0.5).setDepth(13);
    sc.tweens.add({ targets: g, alpha: 0, duration: 240, onComplete: () => g.destroy() });
  }

  bubbles(x, y, n) {
    const sc = this.scene;
    for (let i = 0; i < n; i++) {
      const b = sc.add.image(x + Phaser.Math.Between(-8, 8), y, 'bubble').setDepth(17).setScale(0.12 + Math.random() * 0.22).setAlpha(0.8);
      sc.tweens.add({ targets: b, y: y - 34 - Math.random() * 40, x: b.x + Phaser.Math.Between(-10, 10), alpha: 0,
        duration: 700 + Math.random() * 500, onComplete: () => b.destroy() });
    }
  }

  confetti(x, y, colors, n = 40) {
    const sc = this.scene;
    for (let i = 0; i < n; i++) {
      const c = sc.add.rectangle(x, y, 3, 5, colors[i % colors.length]).setDepth(40);
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 130;
      sc.tweens.add({ targets: c, x: x + Math.cos(a) * v, duration: 1300, ease: 'Cubic.easeOut' });
      sc.tweens.add({ targets: c, y: y + Math.sin(a) * v * 0.7 - 30, duration: 500, ease: 'Quad.easeOut',
        onComplete: () => sc.tweens.add({ targets: c, y: c.y + 120, alpha: 0, duration: 900, ease: 'Sine.easeIn', onComplete: () => c.destroy() }) });
      sc.tweens.add({ targets: c, angle: 720, duration: 1400 });
    }
  }
};

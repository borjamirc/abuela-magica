/* ---------------------------------------------------------------------------
 * Comic: the story, one picture at a time. comic { id, next, data }
 *
 * The picture is drawn 1:1 and drifts by whole pixels behind a paper frame, so
 * it never shimmers. A tap finishes the sentence; the next tap turns the page.
 * A panel is { img, text } (art/story) or { bg: worldId, text } (that world's
 * own landscape, with the family walking through it).
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.ComicScene = class ComicScene extends Phaser.Scene {
  constructor() { super('comic'); }

  init(data) {
    this.id = data.id; this.next = data.next || 'select'; this.data2 = data.data || {};
    this.panels = ((GAME.STORY && GAME.STORY.comics) || {})[this.id] || [];
    this.at = -1; this.pic = null; this.job = null; this.speaker = null; this.dots = []; this.walkers = [];
    this.turning = false;
  }

  create() {
    const U = GAME.UI;
    U.begin(this);
    U.music(this.id === 'final' ? 'final' : 'story');
    if (!this.panels.length) { this.time.delayedCall(10, () => this.scene.start(this.next, this.data2)); return; }
    this.color = (GAME.WORLDS.find((w) => w.id === this.id) || { color: U.GOLD }).color;
    this.add.rectangle(0, 0, 640, 360, 0x1b1030).setOrigin(0).setDepth(-5);
    this.frame();

    U.zone(this, 320, 180, 640, 360, () => this.advance());
    this.sheet = this.add.container(320, 311).setDepth(20);
    this.sheet.add(U.panel(this, 0, 0, 612, 80, { seed: 14, r: 4 }));
    this.text = U.text(this, 0, 0, '', { size: 27, align: 'left', ox: 0, oy: 0 });
    this.sheet.add(this.text);
    this.more = U.addIcon(this, 286, 20, 'play').setTint(this.color);
    this.sheet.add(this.more);
    this.tweens.add({ targets: this.more, x: 291, duration: 320, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const n = this.panels.length;
    for (let i = 0; i < n; i++) {
      const d = this.add.image(0, 0, this.dot()).setPosition((i - (n - 1) / 2) * 16, 33);
      this.dots.push(d); this.sheet.add(d);
    }
    this.sheet.y = 420;
    this.tweens.add({ targets: this.sheet, y: 311, duration: 420, delay: 380, ease: 'Back.easeOut' });
    U.button(this, 602, 32, 48, 42, { icon: 'skip', color: 0x6a5a8c, depth: 30, sfx: 'back' }, () => this.leave());

    const kb = this.input.keyboard, go = () => this.advance();
    for (const k of ['SPACE', 'ENTER', 'RIGHT']) kb.on('keydown-' + k, go);
    kb.on('keydown-LEFT', () => { if (U.open(this) && this.at > 0) this.show(this.at - 1); });
    kb.on('keydown-ESC', () => this.leave());
    this.show(0);
  }

  dot() {
    const U = GAME.UI;
    return U.pixels(this, 'ui-comic-dot', 10, 10, (put) => {
      for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) {
        const r = Math.hypot(x - 4.5, y - 4.5);
        if (r < 3.4) put(x, y, 0xffffff); else if (r < 4.8) put(x, y, U.INK);
      }
    });
  }

  /** The page the picture is printed on: hides its edges as it drifts. */
  frame() {
    const U = GAME.UI, B = 13;
    U.pixels(this, 'ui-comic-frame', 640, 360, (put) => {
      for (let y = 0; y < 360; y++) for (let x = 0; x < 640; x++) {
        const d = Math.min(x, y, 639 - x, 359 - y) + (U.noise(x / 13, y / 13, 4) - 0.5) * 3;
        if (d < B - 2) put(x, y, U.paperAt(x, y, 3)); else if (d < B) put(x, y, U.INK); else if (d < B + 3) put(x, y, 0x1a0e24, 70);
      }
    });
    this.add.image(0, 0, 'ui-comic-frame').setOrigin(0).setDepth(10);
  }

  show(i) {
    const U = GAME.UI, p = this.panels[i], before = this.panels[this.at];
    const first = this.at < 0;
    this.at = i;
    if (!before || before.img !== p.img || before.bg !== p.bg) this.picture(p, first);
    else if (this.pan.t >= 1) {                  // same picture: travel on, then back; never jump
      const q = this.pan;
      Object.assign(q, { x0: q.x1, x1: q.x0, y0: q.y1, y1: q.y0, t: 0 });
    }
    this.dots.forEach((d, k) => d.setTint(k === i ? this.color : k < i ? U.mix(this.color, 0xffffff, 0.45) : 0xcbbd9d).setScale(k === i ? 1.3 : 1));
    if (this.speaker) this.speaker.destroy();
    this.speaker = this.voice(p);
    const left = this.speaker ? -214 : -286, wrap = this.speaker ? 480 : 560;
    if (this.speaker) {
      this.sheet.add(this.speaker);
      this.tweens.add({ targets: this.speaker, scaleX: { from: 0.8, to: 1 }, scaleY: { from: 1.15, to: 1 }, duration: 300, ease: 'Back.easeOut' });
    }
    this.more.setVisible(false);
    if (this.job) this.job.finish();
    this.text.x = left;
    this.job = U.say(this, this.text, p.text, { wrap, midY: -5, wait: first ? 700 : 160, then: () => this.more.setVisible(true) });
  }

  /** Who is talking: a line in quotes brings a face. */
  voice(p) {
    const U = GAME.UI, who = p.who || (!/«/.test(p.text) ? null : p.img === 'final_1' ? 'borroncito' : 'abuela');
    if (!who) return null;
    if (who === 'abuela') return U.abuela(this, -256, -3, p.img === 'intro_3' ? 2 : 0);
    const s = U.cast(this, -256, 26, who, 0);
    if (!s) return null;
    // Borrón hasn't been finished yet when he says it.
    if (who === 'borroncito') s.setTexture(U.pencil(this, who, 0));
    return s.setOrigin(0.5, 1);
  }

  picture(p, first) {
    const U = GAME.UI, old = this.pic, oldWalk = this.walkers;
    const key = p.img && this.textures.exists('story-' + p.img) ? 'story-' + p.img
      : p.bg && this.textures.exists(p.bg + '-far') ? p.bg + '-far' : null;
    const wide = key && !p.img, missing = p.img && !key;
    const box = this.pic = this.add.container(0, 0).setDepth(old ? 1 : 0);
    box.img = key ? this.add.image(0, 0, key).setOrigin(0) : U.library(this);
    box.add(box.img);
    this.walkers = [];
    if (wide) this.family(box);
    if (missing) this.standIn(box);
    this.drift(this.at, first);
    if (!old) return;
    // The new page slides over the old one.
    this.turning = true;
    U.sfx('page');
    const edge = this.add.rectangle(-9, 0, 9, 360, U.PAPER_LO).setOrigin(0);
    box.add(edge);
    box.x = 660;
    this.tweens.add({ targets: old, x: -160, duration: 420, ease: 'Cubic.easeInOut' });
    this.tweens.add({ targets: box, x: 0, duration: 420, ease: 'Cubic.easeInOut', onComplete: () => {
      oldWalk.length = 0; old.destroy(); edge.destroy(); box.setDepth(0); this.turning = false;
    } });
  }

  /** Slow travel over the picture, in whole pixels (see update). */
  drift(i) {
    const img = this.pic.img, w = img.width, wide = w > 660;
    const from = wide ? (i % 2 ? w - 640 - 20 : 20) : (i % 2 ? 9 : -9);
    this.pan = wide ? { x0: -from, x1: -(w - 640 - from), y0: 0, y1: 0, t: 0, ms: 16000 }
      : { x0: from, x1: -from, y0: i % 2 ? -52 : 0, y1: i % 2 ? 0 : -52, t: 0, ms: 9000 };
    this.pan.img = img;
  }

  /** On a landscape the seven go along the top of the caption. */
  family(box) {
    const U = GAME.UI;
    ['sara', 'pedro', 'olimpia', 'jo', 'francisco', 'baltazar', 'julieta'].forEach((id, i) => {
      const k = U.kid(this, 0, U.floats(GAME.byId(id)) ? 262 : 272, id).act('run');
      k.anims.setProgress((i * 0.29) % 1);
      k.walked = -40 - i * 58;
      box.add(k);
      this.walkers.push(k);
    });
  }

  /** While a picture isn't painted yet: her, the book's colours and the kids. */
  standIn(box) {
    const U = GAME.UI;
    U.colors().forEach((c, i) => box.add(U.splat(this, 90 + i * 77, 96 + (i % 2) * 56, c, 96, i % 3)));
    const her = U.cast(this, 320, 206, 'abuela', 0);
    box.add(her ? her.setOrigin(0.5, 1) : U.abuela(this, 320, 150, 0));
    this.family(box);
  }

  update(t, delta) {
    const p = this.pan;
    if (p && p.img.active) {
      p.t = Math.min(1, p.t + delta / p.ms);
      const k = 0.5 - 0.5 * Math.cos(Math.PI * p.t);
      p.img.x = Math.round(p.x0 + (p.x1 - p.x0) * k);
      p.img.y = Math.round(p.y0 + (p.y1 - p.y0) * k);
    }
    for (const k of this.walkers) {
      if (!k.active) continue;
      k.walked += delta * 0.062;
      k.x = Math.round((k.walked + 460) % 1100) - 460;
    }
  }

  advance() {
    const U = GAME.UI;
    if (!U.open(this) || this.turning || this.at < 0) return;
    if (!this.job.done) { this.job.finish(); return; }
    U.sfx('tap');
    if (this.at + 1 < this.panels.length) this.show(this.at + 1); else this.leave();
  }

  leave() {
    const U = GAME.UI;
    if (!U.open(this)) return;
    GAME.progress.see('comic-' + this.id);
    U.go(this, this.next, this.data2, this.color);
  }
};

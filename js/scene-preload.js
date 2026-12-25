/* ---------------------------------------------------------------------------
 * Preload: every sprite, the seven worlds, the story pictures and the maps.
 *
 * Real pixel art is tiny, so everything loads once here and choosing a kid or
 * a world is instant. Two passes: the first reads the JSON files that say how
 * big the frames are, the second loads the sheets.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.PreloadScene = class PreloadScene extends Phaser.Scene {
  constructor() { super('preload'); }

  preload() {
    const W = GAME.WORLD.width, H = GAME.WORLD.height;
    // A pencil line that gets painted as things load.
    const g = this.add.graphics(), hue = [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff, 0xff7eb6];
    this.cameras.main.setBackgroundColor('#f6efe0');
    const line = (v) => {
      g.clear().lineStyle(2, 0x8a8794, 0.6);
      for (let x = 0; x < 300; x += 6) g.lineBetween(170 + x, H / 2 + Math.sin(x / 11) * 5, 175 + x, H / 2 + Math.sin((x + 5) / 11) * 5);
      for (let x = 0; x < 300 * v; x += 2) g.fillStyle(hue[Math.floor(x / 300 * hue.length)]).fillCircle(170 + x, H / 2 + Math.sin(x / 11) * 5, 6);
    };
    line(0);
    this.load.on('progress', line);
    this.load.on('loaderror', f => console.warn('falta ' + f.src));

    this.load.json('manifest', 'art/pixel/manifest.json');
    this.load.json('cast', 'art/cast/cast.json');
    for (const c of GAME.CHARACTERS) this.load.image(GAME.portraitKey(c), 'art/pixel/portraits/' + c.folder + '.png');
    for (const w of GAME.WORLDS) {
      const d = w.art + '/';
      this.load.json(w.id + '-meta', d + 'world.json');
      this.load.image(w.id + '-far', d + 'far.png');
      this.load.image(w.id + '-mid', d + 'mid.png');
      this.load.spritesheet(w.id + '-tiles', d + 'tiles.png', { frameWidth: 16, frameHeight: 16 });
    }
    for (const s of GAME.STAGES) this.load.text(s.id + '-level', s.level);
    const pictures = new Set();
    for (const panels of Object.values(GAME.STORY.comics)) for (const p of panels) if (p.img) pictures.add(p.img);
    for (const p of pictures) this.load.image('story-' + p, 'art/story/' + p + '.png');

    const d = 'art/cast/';
    this.load.spritesheet('heart', d + 'heart.png', { frameWidth: 11, frameHeight: 10 });
    for (const k of ['swoosh', 'heart-small', 'sparkle', 'hitstar']) this.load.image(k, d + k.replace('-', '_') + '.png');
  }

  create() {
    const manifest = this.cache.json.get('manifest');
    if (!manifest) { this.fail('No se pudo leer art/pixel/manifest.json'); return; }
    for (const c of GAME.CHARACTERS) {
      const m = manifest[c.folder];
      if (!m) { this.fail('Falta en el manifiesto: ' + c.folder); return; }
      c.cell = m.cell; c.anchor = m.anchor; c.figure = m.figure; c.hand = m.hand;
      c.frames = m.animations;
      c.portrait = m.portrait;
      c.bladeTip = m.bladeTip;
      c.attackReach = m.attackReach || 42;
      const [cw, ch] = c.cell;
      for (const anim of Object.keys(c.anims)) {
        this.load.spritesheet(GAME.sheetKey(c, anim), 'art/pixel/' + c.folder + '/' + anim + '.png', { frameWidth: cw, frameHeight: ch });
      }
    }

    // World art whose sizes world.json describes.
    for (const w of GAME.WORLDS) {
      const meta = this.cache.json.get(w.id + '-meta') || {}, d = w.art + '/';
      const sheet = (name, frame) => this.load.spritesheet(w.id + '-' + name, d + name + '.png', { frameWidth: frame[0], frameHeight: frame[1] });
      (meta.trees || []).forEach((_, i) => this.load.image(w.id + '-tree-' + i, d + 'tree_' + i + '.png'));
      if (meta.platform) sheet('platform', meta.platform.frame);
      if (meta.beat) sheet('beat', meta.beat.frame);
      for (const k of ['mover', 'crumble', 'bounce']) if (meta[k]) this.load.image(w.id + '-' + k, d + k + '.png');
      if (meta.tileset && meta.tileset.fringe) this.load.image(w.id + '-fringe', d + 'grass_fringe.png');
      if (meta.kite) this.load.image('kite', d + 'kite.png');
    }

    // The cast: friends, creatures, bosses, the grandmother and the props.
    GAME.SPRITES = this.cache.json.get('cast') || {};
    for (const [key, m] of Object.entries(GAME.SPRITES)) {
      this.load.spritesheet(key, 'art/cast/' + (m.file || key + '.png'), { frameWidth: m.frame[0], frameHeight: m.frame[1] });
    }
    this.load.once('complete', () => { this.stopgaps(); this.scene.start(GAME.TitleScene ? 'title' : 'select'); });
    this.load.start();
  }

  /** Plain shapes for anything the artists haven't delivered, so the game
   *  always runs. Each is a strip of `n` frames. */
  stopgaps() {
    const make = (key, w, h, n, draw) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0, add: false });
      for (let i = 0; i < n; i++) draw(g, i * w, i);
      g.generateTexture(key, w * n, h);
      g.destroy();
      if (n > 1) for (let i = 0; i < n; i++) this.textures.get(key).add(i, 0, i * w, 0, w, h);
    };
    const ink = 0x1c1226;
    make('brush', 30, 10, 1, g => g.fillStyle(ink).fillRect(0, 2, 30, 6).fillStyle(0xb9773a).fillRect(1, 3, 17, 4).fillStyle(0xffc53d).fillRect(17, 2, 5, 6).fillStyle(0xffffff).fillRect(22, 1, 7, 8));
    make('snowball', 10, 10, 1, (g, x) => g.fillStyle(ink).fillCircle(5, 5, 5).fillStyle(0xff9ecb).fillCircle(5, 5, 4).fillStyle(0xffffff).fillRect(3, 3, 2, 2));
    make('drop', 9, 11, 1, g => g.fillStyle(0xffffff).fillCircle(4.5, 7, 4).fillTriangle(4.5, 0, 1, 6, 8, 6));
    make('splat', 24, 24, 3, (g, x, i) => { g.fillStyle(0xffffff).fillCircle(x + 12, 12, 7); for (let k = 0; k < 6; k++) g.fillCircle(x + 12 + Math.cos(k + i) * 9, 12 + Math.sin(k + i) * 9, 2 + (k + i) % 2); });
    make('page', 20, 22, 2, (g, x, i) => g.fillStyle(ink).fillRect(x, 0, 20, 22).fillStyle(i ? 0xfff3d6 : 0xcbbfae).fillRect(x + 2, 2, 16, 18).fillStyle(0xff9a2e).fillRect(x + 5, 6, 10, 2).fillRect(x + 5, 11, 7, 2));
    make('star', 18, 18, 1, g => g.fillStyle(ink).fillCircle(9, 9, 9).fillStyle(0xffc53d).fillCircle(9, 9, 7));
    make('hat', 34, 34, 2, (g, x, i) => g.fillStyle(ink).fillEllipse(x + 17, 28, 34, 11).fillTriangle(x + 6, 28, x + 28, 28, x + 20, 0).fillStyle(i ? 0x2f63d8 : 0x4a5478).fillEllipse(x + 17, 28, 30, 7).fillTriangle(x + 8, 27, x + 26, 27, x + 19, 4).fillStyle(i ? 0xff4f8a : 0x77707f).fillRect(x + 9, 22, 17, 3));
    make('easel', 64, 84, 2, (g, x, i) => {
      g.fillStyle(0x6b4226).fillRect(x + 10, 60, 4, 24).fillRect(x + 50, 60, 4, 24).fillStyle(ink).fillRect(x + 2, 6, 60, 58).fillStyle(0xfff8e8).fillRect(x + 5, 9, 54, 52);
      if (i) [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff].forEach((c, k) => g.fillStyle(c).fillRect(x + 5 + k * 9, 9, 9, 52));
    });
    make('kite', 28, 34, 1, g => g.fillStyle(ink).fillTriangle(14, 0, 0, 13, 28, 13).fillTriangle(14, 34, 0, 13, 28, 13).fillStyle(0xff4a4a).fillTriangle(14, 3, 3, 13, 14, 13).fillTriangle(14, 30, 25, 14, 14, 14).fillStyle(0xffd23f).fillTriangle(14, 3, 25, 13, 14, 13).fillTriangle(14, 30, 3, 14, 14, 14));
    make('sketch', 64, 20, 1, g => { g.lineStyle(2, 0x55576a); for (let x = 2; x < 62; x += 10) g.lineBetween(x, 2, x + 6, 2).lineBetween(x, 17, x + 6, 17); g.lineBetween(1, 2, 1, 8).lineBetween(1, 12, 1, 17).lineBetween(63, 2, 63, 8).lineBetween(63, 12, 63, 17); });
    make('cracked', 32, 32, 1, g => g.fillStyle(ink).fillRect(0, 0, 32, 32).fillStyle(0xb98a5a).fillRect(1, 1, 30, 30).lineStyle(2, 0x5a3a26).lineBetween(8, 1, 14, 12).lineBetween(14, 12, 6, 20).lineBetween(14, 12, 24, 17).lineBetween(24, 17, 20, 31));
    make('spike', 16, 16, 1, g => { for (let i = 0; i < 2; i++) g.fillStyle(ink).fillTriangle(i * 8, 16, i * 8 + 8, 16, i * 8 + 4, 1).fillStyle(0xf2c48b).fillTriangle(i * 8 + 1, 15, i * 8 + 7, 15, i * 8 + 4, 5); });
    make('arrow', 32, 14, 1, g => { for (let i = 0; i < 3; i++) g.fillStyle(0xffffff, 0.5 + i * 0.25).fillTriangle(i * 10, 1, i * 10, 13, i * 10 + 11, 7); });
    make('bubble', 24, 24, 1, g => g.lineStyle(2, 0xffffff, 0.9).strokeCircle(12, 12, 10).fillStyle(0xffffff, 0.8).fillCircle(8, 8, 2));
    make('ink', 10, 10, 1, g => g.fillStyle(0x1c2350).fillCircle(5, 5, 5).fillStyle(0x6f7fe0).fillRect(3, 2, 2, 2));
    make('cart', 52, 34, 1, g => g.fillStyle(ink).fillRect(3, 6, 46, 18).fillStyle(0xc98f56).fillRect(5, 8, 42, 14).fillStyle(0xff4a4a).fillCircle(12, 26, 8).fillStyle(0x2f8dff).fillCircle(40, 26, 8).fillStyle(0xfff3d6).fillCircle(12, 26, 3).fillCircle(40, 26, 3));
  }

  fail(msg) {
    GAME.text(this, 20, GAME.WORLD.height / 2 + 30, msg, 8, '#b03030');
    console.error(msg);
  }
};

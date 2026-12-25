/* Saltabrote (J) and Farolita (F). Draw their cards once at native resolution,
 * including the alert shared by all the enemies. No external fonts or images.
 * The other enemies, and GAME.foeJoy (what a painted one becomes), are in foes.js. */
window.GAME = window.GAME || {};

(() => {
  const sheet = 'garden-critters', W = 40, H = 34;
  const palette = {
    k: '#251838', p: '#583870', v: '#9257ae', m: '#f579bc', b: '#ffc0cb',
    d: '#195361', t: '#158e82', g: '#53d18a', l: '#bffc77', c: '#5fe4ee',
    a: '#ccfff1', o: '#c34a37', r: '#ff8053', y: '#ffca48', h: '#fff3ac', w: '#ffffff'
  };

  function prepare(scene) {
    if (scene.textures.exists(sheet)) return;
    const tex = scene.textures.createCanvas(sheet, W * 8, H);
    const ctx = tex.getContext();
    let left = 0;
    function frame(name) {
      tex.add(name, 0, left, 0, W, H);
      ctx.setTransform(1, 0, 0, 1, left + W / 2, 0);
      left += W;
    }

    // Each row describes the right half, from the midline to the outer edge.
    function mirror(x, y, rows) {
      rows.forEach((row, i) => {
        for (let j = 0; j < row.length; j++) {
          if (row[j] === '.') continue;
          ctx.fillStyle = palette[row[j]];
          ctx.fillRect(x + j, y + i, 1, 1);
          ctx.fillRect(-x - j - 1, y + i, 1, 1);
        }
      });
    }

    // The feet stay planted through breathing, blinking, and winding up.
    for (const [name, dy] of [['frog', 0], ['inhale', -1], ['blink', 0], ['ready', 3], ['jump', -3]]) {
      frame(name);
      const up = name === 'jump', tuck = name === 'ready';
      mirror(5, 25, up ? [
        '...kkk', '..kggtk', '.kgggtk', 'kggttk', 'kttdk', '.kdk', '.kgtk', '..kggk', '...kkk'
      ] : [
        '...kkk', '..klggk', '.klgggtk', '.kgggtdk', '.kgttdk', '.ktddk', 'kkggggkk', 'kttttttdk', 'kkkkkkkk'
      ]);
      mirror(0, 15 + dy, [
        '....kkkkk', '...kllgggk', 'kkkklgggggk', 'lllgghhhhgk', 'lggghwwwwhgk',
        'gggghwkkwhgk', 'gggghkkkkhgk', 'gggghkkkkhgk', 'ggggghhhhgttk', 'gkdggggbbmgtk',
        'gggggkkgggttk', 'kkkkkggggttdk', 'gggggggtttdk', 'hhhhhhggtdk', 'hhhhygggtk', 'hyyyggtdk'
      ]);
      if (tuck) mirror(0, 31, ['ggggggtdk', 'ttttttdk', 'kkkkkkk']);
      else mirror(0, 31 + dy, ['yyytttdk', 'ttdddk', 'kkkkk']);
      if (name === 'blink' || tuck) mirror(4, 19 + dy, ['gggggg', 'gggggg', 'gkkkkg', 'kggggk', 'gggggg']);
      mirror(2, up ? 24 : 28, ['.kkk', 'klggk', 'kgltk', 'kggtk', 'kttdk', '.kkk']);
      mirror(0, 5 + dy, [
        '......kkkk', '....kklllgk', '...kllgggtk', '..klgggttdk', '.klggttddk', 'kggttkkkk',
        'kgdkk', 'kgdk', 'kgdk', 'kgdk', 'kttk', 'kdk'
      ]);
      mirror(0, 10 + dy, ['kk.kk', 'mrkbrk', 'brrrmk', 'yhrmk', 'yormk', 'mrrrk', 'kkkk']);
    }

    for (const open of [true, false]) {
      frame(open ? 'wings' : 'flutter');
      mirror(4, 15, [
        '..kkkkk', '.kbbmmmk', 'kmmmvvmk', 'kmvvpmmbk', 'kmvpmmmmbk', 'kvpmmyyymk',
        'kvpmmyhymk', '.kvmmmyrmk', '..kvvmmmk', '...kpppk', '....kkk'
      ]);
      if (open) mirror(4, 1, [
        '..........kkkk', '........kkaack', '......kkaccctk', '.....kaccccttk', '....kaccctvvmk',
        '...kaccctvmhbk', '..kaccctvmhymk', '..kcccttvmmvpk', '.kacctttvvvpk', '.kccctttpvpk',
        'kcctttppppk', 'kcttppcack', 'kttpcackk', 'ktpackk', 'kppkk', 'kkk'
      ]);
      else mirror(4, 10, [
        '.......kkkkkk', '....kkkacccctkk', '..kkacccttvvmmbk', '.kaccctttvmhyymk',
        'kccctttpvvmmmvpk', 'kctttppcccppppk', 'kttppccpppkkkk', 'kpppppkkk', 'kkkkk'
      ]);
      mirror(0, 4, [
        '.....kkk', '....kyyhk', '....koyyk', '...kpkkk', '..kpk', '.kpk', 'kkkkk', 'vvvppk',
        'pvvvvpk', 'pvkkkppk', 'ppwkkppk', 'ppkykppk', 'ppkkkppk', 'kpppmbpk', 'ppppppk', 'kkkppk',
        'hhyyork', 'yyroork', 'pppppk', 'yyrrok', 'hhhyrok', 'whhyrok', 'hhyyrk', 'yyrrok', 'rrrok', 'kkk'
      ]);
    }
    frame('alert');
    mirror(0, 0, [
      'kkk', 'hyykk', 'yyrrrk', 'wwrorok', 'whroook', 'whroook', 'hhroook', 'hhroook',
      'hrooook', 'ooooook', 'hhoook', 'hhoook', 'ooook', 'kkok', '.kk'
    ]);
    ctx.resetTransform();
    tex.refresh();
  }

  // Shared silhouette, colour and sound for every imminent attack, by an enemy
  // or a boss. A child who cannot read learns one signal for the whole book.
  // It follows whoever is about to attack and goes as soon as they aren't.
  GAME.enemyAlert = function (enemy, duration, height) {
    const sc = enemy.scene, s = enemy.sprite;
    prepare(sc);
    if (GAME.Audio && GAME.Audio.sfx) GAME.Audio.sfx('windup');
    const icon = sc.add.image(s.x, s.y - height, sheet, 'alert').setDepth(19), o = { t: 0 };
    const state = enemy.state;
    sc.tweens.add({
      targets: o, t: 1, duration,
      onUpdate: () => {
        if (enemy.state !== state) { icon.setVisible(false); return; }
        const pop = Math.min(1, o.t * 7);
        const y = Math.max(sc.cameras.main.scrollY + 46, s.y - height);      // never above the screen, or under the HUD
        icon.setPosition(Math.round(s.x), Math.round(y - 5 * Math.abs(Math.sin(o.t * Math.PI * 2))))
          .setScale(pop < 1 ? 0.5 + 0.7 * pop : 1);
      },
      onComplete: () => icon.destroy()
    });
  };

  GAME.Critter = class Critter {
    constructor(scene, x, y, type) {
      prepare(scene);
      this.scene = scene;
      this.flies = type === 'F';
      this.x0 = x;
      this.y0 = y;
      this.state = this.flies ? 'fly' : 'idle';
      this.now = Math.random() * 3000;      // its own clock: menus and naps stop it
      this.nearSince = this.nextJump = 0;
      const s = this.sprite = scene.physics.add.sprite(x, y, sheet, this.flies ? 'wings' : 'frog')
        .setOrigin(0.5, this.flies ? 0.5 : 1).setDepth(10);
      // Tall enough for a splat thrown at chest height to meet it.
      if (this.flies) s.body.setSize(20, 17, false).setOffset(10, 9);
      else s.body.setSize(22, 24, false).setOffset(9, 10);
      s.body.updateFromGameObject();
      if (this.flies) {
        s.body.setAllowGravity(false);
        s.body.moves = false;  // Place directly on the flight path.
        this.nextGlint = 0;
      } else this.collider = scene.physics.add.collider(s, scene.layer);
    }

    get alive() { return this.state !== 'dead'; }
    get solid() { return this.alive; }
    get stompable() { return true; }
    get harmful() {
      // Even the tallest kid can walk under a low moth. A sleeping frog
      // grants a brief safe passage after each hop.
      if (this.flies) return this.alive && this.scene.player.y - this.sprite.y < 28;
      return this.alive && this.state !== 'rest';
    }

    bounds() {
      const b = this.sprite.body;
      return new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
    }

    update(time, player) {
      const step = this.last === undefined ? 0 : Math.min(100, Math.max(0, time - this.last));
      this.last = time;
      if (!this.alive) return;
      const s = this.sprite, b = s.body;
      const far = Math.abs(player.x - s.x) > ((GAME.FOE_TUNING && GAME.FOE_TUNING.sleep) || 480);
      if (far !== !b.enable) { b.enable = !far; b.setVelocity(0, 0); }
      if (far) { this.nearSince = 0; return; }
      if (s.y > this.scene.levelH + 40) { this.leave(); s.destroy(); return; }
      const now = this.now += step;
      const near = Math.abs(player.x - s.x) < 112 && Math.abs(player.y - s.y) < 60;
      this.nearSince = near && this.harmful ? this.nearSince || time : 0;
      if (this.flies) {
        // A figure eight, with no sudden dives towards the player.
        const t = now / 620;
        s.setPosition(this.x0 + 24 * Math.sin(t), this.y0 + 9 * Math.sin(t * 2));
        b.updateFromGameObject();
        s.setFrame(Math.floor(now / 105) % 2 ? 'wings' : 'flutter');
        if (now >= this.nextGlint && Math.abs(player.x - s.x) < 340) {
          this.nextGlint = now + 380;
          this.scene.fx.sparkles(s.x, s.y + 7, 0xffca48, 1);
        }
      } else if (this.state === 'idle') {
        s.setFrame(now % 2800 < 100 ? 'blink' : now % 840 < 420 ? 'inhale' : 'frog');
        if (near && b.blocked.down && now > this.nextJump) {
          this.state = 'windup';
          this.until = now + 720;
          s.setFrame('ready');
          GAME.enemyAlert(this, 720, 38);
        }
      } else if (this.state === 'windup' && now >= this.until) {
        this.state = 'jump';
        s.setFrame('jump');
        b.setVelocityY(-Math.sqrt(2 * GAME.WORLD.gravity * 36));
      } else if (this.state === 'jump' && b.blocked.down && b.velocity.y >= 0) {
        this.state = 'rest';
        this.until = now + 780;
        s.setFrame('blink');
        this.scene.fx.sparkles(s.x, s.y - 4, 0xbffc77, 3);
      } else if (this.state === 'rest' && now >= this.until) {
        this.state = 'idle';
        this.nextJump = now + 600;
      }
    }

    hit() { this.defeat(); }

    leave() {
      this.state = 'dead';
      this.nearSince = 0;
      if (this.collider) this.collider.destroy();
    }

    /** The frog leaves a flower where it sat; the moth sheds its night colours
     *  and flies on as a butterfly. */
    defeat() {
      if (!this.alive) return;
      const sc = this.scene, s = this.sprite;
      this.leave();
      s.body.enable = false;
      if (GAME.Audio && GAME.Audio.sfx) GAME.Audio.sfx('foe');
      GAME.foeJoy(sc, s.x, s.y, this.flies ? 'butterfly' : 'flower');
      sc.dropReward(s.x, s.y - (this.flies ? 0 : 10));
      s.setTintFill((sc.char && sc.char.color) || sc.world.color);
      sc.tweens.add({
        targets: s, scaleX: 1.35, scaleY: 0.05, alpha: 0.4, duration: 170,
        ease: 'Quad.easeIn', onComplete: () => s.destroy()
      });
    }
  };
})();

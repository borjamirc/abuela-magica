/* ---------------------------------------------------------------------------
 * Results: the page is painted. GAME.Results.show(scene, r)
 *
 * r = { stage, char, drops, dropTotal, pages: [i...], star, newStar, timeMs,
 *       next: stage | null }
 *
 * Laid over the finished level. The buttons work from the first second -- the
 * counting is a show, not a toll -- and a tap on the paper hurries it up.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.Results = {
  show(scene, r) {
    const U = GAME.UI, P = GAME.progress, s = r.stage, world = s.world, char = r.char, D = 5000;
    const color = world.rainbow ? 0xff7eb6 : world.color, cols = U.colors();
    U.wipe = null;                                   // the stroke that opened the level is long dry
    U.begin(scene);
    U.music('map');
    P.seal(s.id);
    P.load().last = s.id; P.save();

    const box = scene.add.container(0, 0).setDepth(D).setScrollFactor(0);
    const dim = scene.add.rectangle(0, 0, 640, 360, 0x160c22, 0.62).setOrigin(0).setInteractive();
    const blots = [[60, 70, 0, 200], [596, 110, 1, 200], [560, 300, 2, 200], [64, 306, 1, 200]].map(([x, y, n, size], i) =>
      U.splat(scene, x, y, world.rainbow ? cols[i * 2 % cols.length] : i % 2 ? U.light(color, 0.2) : color, size, n));
    const sheet = scene.add.container(0, 0);
    box.add([dim, ...blots, sheet]);
    const put = (...o) => { sheet.add(o); return o[0]; };
    put(U.panel(scene, 320, 151, 596, 252, { seed: 61, r: 6 }));

    // The name of the stage, on a stroke of the world's paint.
    const ribbon = scene.add.container(320, 30);
    const name = U.text(scene, 0, -1, s.name, { size: 27, color: 0xffffff, stroke: U.dark(color, 0.62) });
    ribbon.add([U.stroke(scene, 0, 0, Math.max(300, name.width + 90), 42, color), name]);
    put(ribbon);

    // The kid, delighted, on a blot of their own colour.
    const cx = 120, foot = 262;
    put(U.splat(scene, cx, foot - 72, char.color, 176, 2));
    const kid = put(U.portrait(scene, cx, foot, char));
    scene.tweens.chain({ targets: kid, loop: -1, loopDelay: 380, tweens: [
      { scaleY: 0.92, scaleX: 1.07, duration: 110, delay: 200 },
      { y: foot - 22, scaleY: 1.05, scaleX: 0.96, duration: 190, ease: 'Quad.easeOut' },
      { y: foot, scaleY: 1, scaleX: 1, duration: 190, ease: 'Quad.easeIn' },
      { scaleY: 0.94, scaleX: 1.05, duration: 70, yoyo: true },
    ] });

    // Drops, poured into a tube of paint.
    const steps = [];
    const X = 226, TW = 250;
    if (r.dropTotal) {
      put(U.addIcon(scene, X + 8, 78, 'drop').setTint(color));
      const tube = put(scene.add.graphics()), total = U.text(scene, X + 290, 78, '0/' + r.dropTotal, { size: 27, ox: 0 });
      put(total);
      const pour = (k) => {
        const w = Math.round((TW - 6) * k);
        tube.clear().fillStyle(U.INK).fillRoundedRect(X + 28, 66, TW, 24, 8).fillStyle(U.PAPER_MID).fillRoundedRect(X + 30, 68, TW - 4, 20, 6);
        if (w > 8) tube.fillStyle(color).fillRoundedRect(X + 30, 68, w + 2, 20, 6).fillStyle(U.light(color, 0.5)).fillRect(X + 35, 71, w - 8, 3).fillStyle(U.dark(color, 0.22)).fillRect(X + 35, 84, w - 8, 3);
      };
      pour(0);
      const goal = r.drops / r.dropTotal, o = { n: 0 };
      let shown = -1, ping = 0;
      const tick = () => {
        const n = Math.round(o.n);
        if (n === shown) return;
        shown = n; total.setText(n + '/' + r.dropTotal); pour(n / r.dropTotal);
        if (scene.time.now > ping) { ping = scene.time.now + 70; U.sfx('drop', { n: Math.floor(n / Math.max(1, r.drops) * 9) }); }
      };
      steps.push({ ms: 300 + 900 * goal, run: (ms) => scene.tweens.add({ targets: o, n: r.drops, duration: ms, ease: 'Sine.easeOut', onUpdate: tick, onComplete: tick }),
        end: () => { o.n = r.drops; tick(); if (goal >= 1) { U.sfx('star'); U.burst(scene, X + 28 + TW, 78, U.colors(), 14, D + 1); } } });
    }

    // Pages and star; or, after a boss, a friend.
    if (!s.boss) {
      for (let i = 0; i < 3; i++) {
        const x = X + 48 + i * 46, got = r.pages.includes(i);
        put(U.panel(scene, x, 127, 36, 40, { seed: 64 + i, r: 5, shadow: 0, tone: 0x9a835c }));
        put(U.addIcon(scene, x, 126, 'nopage').setAlpha(0.6));
        const pic = put(U.addIcon(scene, x, 126, 'page').setVisible(false));
        if (got) steps.push(this.pop(scene, pic, x, 126, 'page', i, D));
      }
      const x = X + 212;
      put(U.panel(scene, x, 127, 52, 40, { seed: 67, r: 5, shadow: 0, tone: 0x9a835c }), U.addIcon(scene, x, 126, 'nostar').setAlpha(0.6));
      const star = put(U.addIcon(scene, x, 126, 'star').setVisible(false));
      if (r.star || r.newStar) steps.push(this.pop(scene, star, x, 126, 'star', r.newStar ? 1 : 0, D));
      const sec = Math.max(0, Math.round((r.timeMs || 0) / 1000));
      if (sec) put(U.addIcon(scene, X + 294, 127, 'clock'), U.text(scene, X + 312, 127, Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), { size: 18, ox: 0, color: U.LEAD }));
    } else {
      put(U.addIcon(scene, X + 8, 126, 'crown'), U.text(scene, X + 28, 126, '¡Un amigo nuevo!', { size: 27, ox: 0, color: U.dark(color, 0.45) }));
    }

    // What the grandmother says about it.
    const bubble = put(scene.add.container(0, 0));
    bubble.add(U.panel(scene, 452, 211, 300, 92, { seed: 68, r: 10, shadow: 2, tone: U.light(color, 0.3) }));
    const tail = scene.add.graphics();
    tail.fillStyle(U.INK).fillTriangle(304, 200, 304, 222, 288, 214).fillStyle(U.mix(U.PAPER, U.light(color, 0.3), 0.18)).fillTriangle(306, 203, 306, 219, 293, 213);
    bubble.add([tail, U.abuela(scene, 252, 214, P.worldDone(world) ? 1 : 0)]);
    const words = U.text(scene, 314, 211, '', { size: 27, ox: 0, oy: 0, align: 'left' });
    bubble.add(words);

    // Where to now.
    const char2 = { characterId: char.id }, stages = GAME.STAGES;
    const last = s === stages[stages.length - 1], comics = (GAME.STORY && GAME.STORY.comics) || {};
    const after = r.next || stages[s.i + 1] || null;
    const play = after ? ['play', Object.assign({ worldId: after.id }, char2)] : ['worlds', Object.assign({ stageId: s.id }, char2)];
    const onward = () => {
      if (last && comics.final) return U.go(scene, 'comic', { id: 'final', next: 'worlds', data: Object.assign({ stageId: s.id }, char2) }, U.GOLD);
      if (P.worldDone(world) && comics[world.id] && !P.seen('comic-' + world.id)) return U.go(scene, 'comic', { id: world.id, next: play[0], data: play[1] }, color);
      return U.go(scene, play[0], play[1], after ? after.world.color : color);
    };
    const map = () => U.go(scene, 'worlds', Object.assign({ stageId: s.id }, char2), color);
    const again = () => U.go(scene, 'play', Object.assign({ worldId: s.id }, char2), color);
    const y = 322;
    const buttons = [
      U.button(scene, 92, y, 146, 54, { label: 'Repetir', icon: 'retry', color: 0x6a5a8c, size: 27 }, again),
      U.button(scene, 244, y, 138, 54, { label: 'Mapa', icon: 'map', color: 0x6a5a8c, size: 27, sfx: 'back' }, map),
      U.button(scene, 474, y, 302, 60, { label: 'Siguiente', icon: 'next', iconRight: true, color: U.GO, size: 36, sfx: 'arrow' }, onward),
    ];
    buttons.forEach((b) => box.add(b));
    U.pin(box);

    // Curtain up.
    dim.alpha = 0;
    scene.tweens.add({ targets: dim, alpha: 1, duration: 260 });
    blots.forEach((b, i) => { b.setScale(0); scene.tweens.add({ targets: b, scale: 1, duration: 360, delay: 80 + i * 90, ease: 'Back.easeOut' }); });
    sheet.y = -330;
    scene.tweens.add({ targets: sheet, y: 0, duration: 520, delay: 160, ease: 'Back.easeOut' });
    U.arrive(scene, buttons, { delay: 620, dy: 60 });

    // One thing after another; a tap on the paper finishes them all.
    let job = null, k = -1, timer = null, hurried = false;
    const speak = () => {
      job = U.say(scene, words, s.story || '', { wrap: 280, midY: 211 });
      if (hurried) job.finish();
      if (buttons[2].active) U.pulse(scene, buttons[2]);
    };
    const step = () => {
      if (k >= 0) steps[k].end();
      k++;
      if (k >= steps.length) { timer = null; speak(); return; }
      const ms = hurried ? 1 : steps[k].ms;
      steps[k].tween = steps[k].run(ms);
      timer = scene.time.delayedCall(ms + (hurried ? 0 : 90), step);
    };
    timer = scene.time.delayedCall(820, step);
    U.tap(scene, dim, () => {
      if (hurried) return;
      hurried = true;
      if (timer) { timer.remove(); if (k >= 0 && steps[k].tween) steps[k].tween.stop(); step(); } else if (job) job.finish();
    });

    // Deaf to keys for a moment: the last jump of the level is often still being pressed.
    const born = scene.time.now, ready = () => scene.time.now - born > 1000;
    const kb = scene.input.keyboard, key = (code, fn) => kb.on('keydown-' + code, () => { if (U.open(scene) && ready()) fn(); });
    key('ESC', map); key('R', again);
    U.focus(scene, buttons, { at: 2, when: ready, top: true });
    this.confetti(scene, box);
    return box;
  },

  /** A page or star stamped onto the paper. */
  pop(scene, pic, x, y, sound, n, D) {
    const U = GAME.UI;
    return { ms: sound === 'star' ? 420 : 240, run: (ms) => {
      pic.setVisible(true).setScale(1);
      U.sfx(sound, { n });
      if (ms < 10) return null;
      U.burst(scene, x, y, sound === 'star' ? U.GOLD : U.colors(), sound === 'star' && n ? 18 : 6, D + 1);
      return scene.tweens.add({ targets: pic, scale: { from: 2.4, to: 1 }, angle: { from: -25, to: 0 }, duration: Math.min(ms, 300), ease: 'Back.easeOut' });
    }, end: () => pic.setVisible(true).setScale(1).setAngle(0) };
  },

  confetti(scene, box) {
    const U = GAME.UI, cols = U.colors();
    for (let i = 0; i < 26; i++) {
      const c = scene.add.rectangle(20 + Math.random() * 600, -12, 4 + i % 3 * 2, 5, cols[i % 7]).setScrollFactor(0);
      box.add(c);
      scene.tweens.add({ targets: c, y: 380, angle: 360 * (i % 2 ? 1 : -1), x: c.x + (i % 5 - 2) * 26, duration: 2300 + Math.random() * 1800, delay: 300 + Math.random() * 1500, onComplete: () => c.destroy() });
    }
  },
};

/* ---------------------------------------------------------------------------
 * Playtest bot -- a developer tool, never loaded by the game.
 *
 * In the browser console on the running game:
 *
 *   await import('./tools/playtest.js')
 *   PT.start('jo', 'jardin_1')               // take over the game clock
 *   PT.run('pedro', { stage: 'sabana_1' })   // a bot plays it; returns a report
 *   PT.run('sara', { passive: true })        // ...one that never paints enemies
 *   PT.all('jardin_1')                       // all six kids, one line each
 *   await PT.fight('jo', 'pagina_jefe')      // a boss, with the child-like fighter of test-foes.html
 *   await PT.shot(120)                       // PNG data URL with the kid at tile 120
 *
 * PT.start() stops the real-time loop and steps the game by hand, 60 steps per
 * simulated second, with Date.now() following along. Reload to get the normal
 * game back. One run takes 5-15 real seconds: split long batches.
 *
 * The bot only uses what a small child would: hold right, jump at walls and
 * gaps, paint what's in front. It rides platforms, paints sketches, takes
 * jets, bounce pads and kites. It does not look for secrets or use powers on
 * purpose, so "the bot arrives" means the main path is fair to everybody.
 * ------------------------------------------------------------------------- */
window.PT = (() => {
  let t = 0, off = 0;
  const realNow = Date.now.bind(Date);
  const scene = () => GAME.game.scene.getScene('play');

  function start(characterId = 'olimpia', stageId = GAME.STAGES[0].id) {
    t = performance.now() + 1e6; off = 0;
    Date.now = () => realNow() + off;
    GAME.Beat.useMusic = false;                  // the song plays in real time; the bot doesn't
    GAME.progress.save = () => {};               // a bot's finds are not the family's
    GAME.game.loop.stop();
    const from = GAME.game.scene.getScenes(true)[0];
    (from ? from.scene : GAME.game.scene).start('play', { characterId, worldId: stageId });
    step(3);
    return 'ok';
  }

  function step(n = 1) {
    for (let i = 0; i < n; i++) { t += 16.667; off += 16.667; GAME.game.step(t, 16.667); }
    return scene();
  }

  /** Replace the controls with a function returning {left,right,jump,attack}. */
  function drive(s, want) {
    s.controls.update = function () {
      this.prev = this.state;
      this.state = Object.assign({ left: false, right: false, jump: false, attack: false }, want());
      this.consumed = {};
    };
  }

  function open(characterId, stageId) {
    if (!GAME.STAGES.some(v => v.id === stageId)) throw new Error('No existe el nivel ' + stageId);
    scene().scene.restart({ characterId, worldId: stageId });
    step(3);
    return scene();
  }

  /** Put the kid at tile column tx (on the first floor from the top, or row ty). */
  function put(tx, ty) {
    const s = scene(), T = GAME.WORLD.tile, p = s.player;
    if (ty === undefined) { ty = 5; for (let y = 1; y < s.lvl.h; y++) if (s.lvl.data[y][tx] >= 0) { ty = y; break; } }
    p.setPosition(tx * T + 8, ty * T - 1); p.body.reset(p.x, p.y);
    if (s.friend) s.friend.reset(p.x - 30, p.y);
    s.cameras.main.centerOn(p.x, p.y);
    return s;
  }

  function bot(s, opts, st) {
    const L = s.layer, T = GAME.WORLD.tile;
    const at = (x, y) => { const q = L.getTileAtWorldXY(x, y); return q ? q.index : -1; };
    const solid = (x, y) => { const i = at(x, y); return (i >= 0 && i <= GAME.Level.SOLID_MAX) || s.blocks.some(b => !b.broken && b.box.contains(x, y)); };
    const plats = () => [...s.crumbles.filter(k => k.state !== 'gone'), ...s.paint.sketches.filter(k => k.painted)];
    const onPlat = (x, y) => plats().some(k => x >= k.sprite.x && x <= k.sprite.x + k.sprite.width && y >= k.sprite.y && y <= k.sprite.y + 16);
    const floor = (x, y, deep = 7) => { for (let d = 4; d < deep * T; d += 8) if (at(x, y + d) >= 0 || onPlat(x, y + d)) return true; return false; };
    const steady = k => k.on && GAME.Beat.isOn(k.group, Math.floor(s.time.now / GAME.BEAT.beatMs) + 1);
    let hold = 0, held = 0, lift = null, wait = 0, lastX = 0, still = 0;

    return () => {
      const p = s.player, b = p.body, onG = b.blocked.down || b.touching.down, k = {};
      const f = st.frame;
      // Fight whatever is close in front.
      const foe = s.enemies.filter(e => e.alive && e.solid && Math.abs(e.sprite.x - p.x) < 130 && e.sprite.x > p.x - 20 && Math.abs(e.sprite.y - p.y) < 60)
        .sort((a, c) => a.sprite.x - c.sprite.x)[0];
      const fd = foe ? foe.sprite.x - p.x : 999;
      // Francisco's stroke in the air is a stomp: he paints standing, as a child soon learns.
      const canPaint = onG || s.swim || s.hero.power !== 'pound';
      if (!opts.passive && foe && canPaint && fd < 95 && !s.swing && f % 14 === 0) k.attack = true;
      // Pages and sketches in reach.
      const todo = [...s.pages.filter(c => !c.open).map(c => c.img.getBounds()), ...s.paint.sketches.filter(q => !q.painted).map(q => q.box)];
      if (!s.swing && canPaint && f % 16 === 3 && todo.some(r => r.right > p.x && r.left - p.x < 130 && Math.abs(r.centerY - (p.y - 30)) < 46)) k.attack = true;

      if (s.swim) return Object.assign(k, swim());
      if (s.cart) {
        k.right = false;
        if (onG && hold === 0 && (!floor(p.x + 34, p.y, 9) || solid(p.x + 44, p.y - 10) || (foe && foe.harmful && fd < 60) || s.spikes.some(q => q.x > p.x && q.x - p.x < 48 && Math.abs(q.y - p.y) < 24))) hold = 20;
        if (hold > 0) { k.jump = true; hold--; }
        return k;
      }

      const riding = s.movers.find(m => m.riding(b));
      if (riding && riding.dy) {
        lift = null;
        const top = Math.abs(riding.sprite.y - (riding.y0 + riding.dy)) < 6;
        k.right = top;
        if (top && hold === 0) hold = 8;
      } else if (riding) {
        const q = (riding.sprite.x - riding.x0) / riding.dx;
        if (q > 0.9 && hold === 0) hold = 20;
        k.right = q > 0.9 || hold > 0;
      } else {
        k.right = !(foe && foe.harmful && fd > 0 && fd < 34 && onG);
        const below = s.movers.find(m => p.x > m.sprite.x + 10 && p.x < m.sprite.x + m.sprite.width - 10 && m.sprite.y > p.y - 4 && m.sprite.y - p.y < 130);
        if (!onG && below && b.velocity.y > 0) k.right = false;
        const wall = solid(p.x + 22, p.y - 8) || solid(p.x + 22, p.y - 24);
        const tall = wall && solid(p.x + 22, p.y - 6 * T) && solid(p.x + 22, p.y - 7 * T);
        const gap = onG && !floor(p.x + 28, p.y);
        const spike = onG && s.spikes.some(q => q.x > p.x && q.x - p.x < 40 && Math.abs(q.y - p.y) < 24);
        const elev = s.movers.find(m => m.dy && Math.abs(m.sprite.x + m.sprite.width / 2 - p.x) < 320);
        const back = [...s.bounces.map(q => ({ x: q.x, y: q.y })), ...s.jets.map(j => ({ x: j.box.centerX, y: j.box.bottom, jet: true }))]
          .filter(q => q.x < p.x + 30 && p.x - q.x < 420 && Math.abs(q.y - p.y) < 40).sort((a, c) => c.x - a.x)[0];
        const inJet = s.jets.find(j => p.x > j.box.x && p.x < j.box.right && b.bottom > j.box.y - 4 && b.top < j.box.bottom);
        if (tall && elev) lift = elev;
        if (inJet && !gap) k.right = b.bottom < inJet.box.y + 34 || !tall;
        if (tall && !elev && back && onG) { k.right = p.x < back.x - 8; k.left = p.x > back.x + 8; }
        const nextBeat = s.beats.find(q => Math.abs(q.sprite.y - p.y) < 40 && q.sprite.x + q.sprite.width > p.x + 20 && q.sprite.x - p.x < 90 && !q.riding(b));
        if (lift) {
          const cx = lift.sprite.x + lift.sprite.width / 2, low = Math.abs(lift.sprite.y - lift.y0) < 6;
          k.right = p.x < cx - 12; k.left = p.x > cx + 12;
          if (Math.abs(p.x - cx) < 20 && low && onG && hold === 0) hold = 8;
        } else if (gap) {
          const sketch = s.paint.sketches.find(q => !q.painted && q.box.x > p.x - 10 && q.box.x - p.x < 150 && Math.abs(q.box.y - p.y) < 70);
          const slider = s.movers.find(m => m.dx && m.sprite.x > p.x - 40 && m.sprite.x - p.x < 240);
          if (!sketch) wait = 0;
          if (sketch && wait++ < 90) { k.right = false; if (f % 24 === 0) k.attack = true; }
          else if (nextBeat) { k.right = hold > 0; if (steady(nextBeat) && hold === 0) { hold = nextBeat.sprite.x - p.x > 50 ? 16 : 9; k.right = true; } }
          else if (slider) { k.right = false; if (slider.sprite.x - (p.x + 12) < 80 && hold === 0) hold = 18; if (hold > 0) k.right = true; }
          else if (hold === 0) { hold = 22; wait = 0; }
        } else if ((wall || spike) && onG && hold === 0) hold = 22;
        const here = x => s.beats.find(q => Math.abs(q.sprite.y - p.y) < 8 && x >= q.sprite.x && x <= q.sprite.x + q.sprite.width);
        const ahead = here(p.x + 22), under = here(p.x);
        if (onG && ahead && ahead !== under && !steady(ahead) && hold === 0) k.right = false;
      }
      // Stuck for a while: hop.
      still = Math.abs(p.x - lastX) < 2 ? still + 1 : 0; lastX = p.x;
      if (still > 150 && hold === 0 && !lift && onG) { hold = 22; still = 60; }
      // A key held through a landing never counts as a new press: let go of it.
      held = onG && hold > 0 ? held + 1 : 0;
      if (held > 30) hold = held = 0;
      if (hold > 0) { k.jump = true; hold--; }
      return k;

      function swim() {
        const o = { right: true };
        const open = y => { for (let x = p.x + 14; x < p.x + 60; x += 12) if (solid(x, y - 1) || solid(x, y - 30) || solid(x, y - b.height - 4)) return false; return y > 60 && y < s.levelH - 10; };
        const danger = s.enemies.find(e => e.harmful && Math.abs(e.sprite.x - p.x) < 80 && e.sprite.x > p.x - 10 && Math.abs(e.sprite.y - (p.y - 24)) < 44);
        let goal = p.y;
        if (!open(p.y)) for (let d = 16; d < 330; d += 16) { if (open(p.y - d)) { goal = p.y - d; break; } if (open(p.y + d)) { goal = p.y + d; break; } }
        if (danger && open(p.y + (danger.sprite.y < p.y - 24 ? 34 : -34))) goal = p.y + (danger.sprite.y < p.y - 24 ? 34 : -34);
        if (goal < p.y - 6 || (goal === p.y && b.velocity.y > 40 && p.y > s.levelH * 0.55)) o.jump = f % 14 < 5;
        if (!open(p.y) && Math.abs(goal - p.y) > 26) o.right = f % 20 < 6;
        return o;
      }
    };
  }

  function run(characterId, opts = {}) {
    if (typeof opts === 'string') opts = { stage: opts };
    const max = opts.frames || 10800;
    let s = scene();
    const stageId = opts.stage || (s.stage && s.stage.id) || GAME.STAGES[0].id;
    s = open(characterId, stageId);
    if (opts.from !== undefined) put(opts.from);
    const st = { frame: 0 }, log = [];
    let hurts = 0, falls = 0, faints = 0, maxX = 0, done = -1;
    const own = (name, wrap) => { const f = Object.getPrototypeOf(s)[name]; s[name] = wrap(f.bind(s)); };
    own('hurt', f => (x, tm, up) => { if (tm >= s.invulnUntil && !s.busy) { hurts++; log.push(`daño@${Math.round(s.player.x / 16)}`); } f(x, tm, up); });
    own('fellInPit', f => () => { falls++; log.push(`cae@${Math.round(s.player.x / 16)}`); f(); });
    own('backToHat', f => h => { faints++; f(h); });
    own('showResults', () => () => {});
    drive(s, (opts.bot || bot)(s, opts, st));
    for (let i = 0; i < max; i++) {
      st.frame = i; step(1);
      maxX = Math.max(maxX, s.player.x);
      if (s.finishing) { done = i; break; }
      if (opts.until && opts.until(s, i)) break;
    }
    for (const n of ['hurt', 'fellInPit', 'backToHat', 'showResults']) delete s[n];
    return { kid: characterId, stage: stageId, ok: done >= 0, secs: +(st.frame / 60).toFixed(1), falls, hurts, returns: faints,
      x: Math.round(s.player.x / 16), maxX: Math.round(maxX / 16), w: s.lvl.w, drops: s.drops + '/' + s.dropTotal,
      pages: s.pages.filter(c => c.open).map(c => c.index).join(',') || '-', star: !!(s.star && s.star.taken), log: log.slice(0, 14) };
  }

  /** A whole boss stage: the usual bot walks in, a distracted child (350 ms late) fights. */
  let fighter = null;
  async function fight(characterId, stage, opts = {}) {
    if (!fighter) {
      const page = await (await fetch('./tools/test-foes.html?v=' + Date.now())).text();
      const a = page.indexOf('  function bot(s, o = {}) {'), b = page.indexOf('  function fight(id', a);
      if (a < 0 || b < 0) throw new Error('test-foes.html ya no tiene el bot de combate');
      fighter = new Function('REACT', page.slice(a, b) + '; return bot;')(21);
    }
    return run(characterId, Object.assign({ stage, frames: 14400 }, opts, { bot: (s, o, st) => {
      const walk = bot(s, o, st), hit = fighter(s, opts);
      if (s.floorY === undefined) s.floorY = s.boss.sprite.y;
      return () => (s.boss.active ? hit() : walk());
    } }));
  }

  const line = r => `${r.kid} ${r.ok ? 'LLEGA' : 'NO LLEGA (' + r.maxX + '/' + r.w + ')'} ${r.secs}s caídas ${r.falls} daño ${r.hurts} gotas ${r.drops} páginas ${r.pages}${r.star ? ' estrella' : ''} ${r.log.join(' ')}`;
  const all = (stage, opts = {}, kids = GAME.CHARACTERS.map(c => c.id)) => kids.map(k => line(run(k, Object.assign({ stage }, opts))));

  /** A picture of the current stage with the kid at a tile. painted: show it in full colour. */
  function shot(tx, { ty, painted = true, frames = 50, hud = true } = {}) {
    const s = put(tx, ty);
    if (painted) s.paint.reach(s.levelW + 400);
    drive(s, () => ({}));
    s.invulnUntil = 1e12;
    if (!hud) { s.controls.gfx.setVisible(false); if (s.controls.bladeIcon) s.controls.bladeIcon.setVisible(false); s.controls.lesson.forEach(c => c.setVisible(false)); }
    step(frames);
    return new Promise(r => { GAME.game.renderer.snapshot(img => r(img.src)); step(1); });
  }

  return { start, step, drive, open, put, run, fight, all, line, shot, bot, scene };
})();

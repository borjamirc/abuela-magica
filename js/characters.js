/* ---------------------------------------------------------------------------
 * Roster + world tuning.
 *
 * This is the ONLY place a character is described. The preloader, the select
 * screen and the animation registration all iterate GAME.CHARACTERS, so adding a
 * kid is one block here plus a run of the art pipeline.
 *
 * Sizes are no longer here. With real pixel art nothing may be scaled at
 * runtime -- every sprite is drawn 1:1 or the pixels stop matching -- so the
 * hand-tuned sizes moved into art/pixel_spec.json, and cell / anchor / figure /
 * brush grip are read from art/pixel/manifest.json, which tools/pixelize.py
 * writes.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.WORLD = {
  width: 640,          // the pixel-art screen; Scale.FIT blows it up to the phone
  height: 360,
  tile: 16,
  gravity: 1250,
  maxFall: 620,
};

/* Everyone runs and jumps the same, so every level is fair to all seven. What
 * sets them apart is their power (js/hero.js), which only opens shortcuts. */
GAME.MOVE = {
  speed: 180,          // px/s
  accel: 1500,         // px/s^2 on the ground: full speed in ~0.12 s
  brake: 2100,
  airAccel: 1250,
  jump: 520,           // launch speed -> ~108px (6.7 tiles) at full height
  jumpCut: 0.55,       // releasing jump early multiplies the rise by this
  coyoteMs: 140,       // can still jump this long after running off a ledge
  bufferMs: 160,       // a jump pressed this long before landing still fires
};

GAME.COMBAT = {
  hearts: 4,
  hurtMs: 1300,        // invulnerable after a hit
  knockX: 150, knockY: 250,
  // Brush swing. With a generated slash the sheet's frames are spread over
  // the swing: ready -> wind-up -> strike -> follow-through, and the strike is
  // held a moment so the hit reads. Frame times in ms, one per sheet frame.
  slashMs: [40, 70, 110, 90],
  hitFrame: 2,               // the strike: the swing connects while it shows
  hitLead: 20,               // ...starting this long before it, so it feels instant
  swingMs: 300,        // old overlay swing (no generated slash)
  hitFrom: 40, hitTo: 210,
  reach: { w: 42 },          // hit box depth in front of the kid; height = the kid
  stompBounce: 360,
};

/* Velocity-driven jump frames (unchanged from milestone 1). vy is normalised
 * against the launch speed: -1 = takeoff, 0 = apex, +1 = falling fast.
 * Sheet: f0 crouch, f1-f2 rising, f3 tucked apex, f4 descending, f5 landing. */
GAME.JUMP_FRAMES = [
  [-0.55, 1],
  [-0.18, 2],
  [ 0.18, 3],
  [ 0.60, 4],
  [ Infinity, 5],
];
GAME.LAND_FRAME = 0;
GAME.LAND_MS = 90;

const kidAnims = (run) => ({ idle: { fps: 6 }, run: { fps: run }, jump: {}, attack: {} });
/* Each kid owns a colour: the world the grandmother painted for them. */
GAME.CHARACTERS = [
  { id: 'baltazar',  name: 'Baltazar',  folder: 'Baltazar',  color: 0xff9a2e, bodyH: 30, anims: kidAnims(12),
    power: { id: 'wave', name: '¡BUAAA!', how: 'Cabe en túneles chiquitos y su llanto pinta todo a su alrededor.' } },
  { id: 'francisco', name: 'Francisco', folder: 'Francisco', color: 0x4fc34a, anims: kidAnims(13),
    power: { id: 'pound', name: 'Pisotón', how: 'Pinta en el aire y cae como una roca. Rompe bloques.' } },
  { id: 'jo',        name: 'Jo',        folder: 'Jo',        color: 0xff7eb6, anims: kidAnims(13),
    power: { id: 'double', name: 'Doble salto', how: 'Salta otra vez cuando estás en el aire.' } },
  { id: 'olimpia',   name: 'Olimpia',   folder: 'Olimpia',   color: 0x9b5cff, anims: kidAnims(13),
    power: { id: 'glide', name: 'Paraguas mágico', how: 'Deja apretado el salto y baja flotando.' } },
  { id: 'pedro',     name: 'Pedro',     folder: 'Pedro',     color: 0x2f8dff, anims: kidAnims(13),
    power: { id: 'dash', name: 'Embestida', how: 'Pinta mientras corres y sale disparado. Rompe bloques.' } },
  { id: 'sara',      name: 'Sara',      folder: 'Sara',      color: 0xff4a4a, anims: kidAnims(13),
    power: { id: 'wall', name: 'Salto de pared', how: 'Salta contra un muro para subir. Su pintura llega más lejos.' } },
  // Newborn: she rides a little cloud. Too tall for the tunnels, which are Baltazar's.
  { id: 'julieta',   name: 'Julieta',   folder: 'Julieta',   color: 0xffc53d, bodyH: 38, anims: kidAnims(8),
    power: { id: 'float', name: 'Nubecita', how: 'Deja apretado el salto: flota un ratito y llueve pintura.' } },
];
GAME.CHARACTERS.forEach(c => { c.tint = c.color; });

/* The seven painted worlds, in the order of the book. `thumb` is the corner of
 * the window onto the far background shown on the book's page. */
GAME.WORLDS = [
  { id: 'jardin',  name: 'El jardín gigante',    kid: 'francisco', color: 0x4fc34a, friend: 'brote',
    blurb: 'Lo pinté para Francisco, que quería ser del porte de una hormiga.' },
  { id: 'sabana',  name: 'La sabana naranja',    kid: 'baltazar',  color: 0xff9a2e, friend: 'bolita',
    blurb: 'Lo pinté para Baltazar, con un hipopótamo para sus siestas.' },
  { id: 'helado',  name: 'Montañas de helado',   kid: 'jo',        color: 0xff7eb6, friend: 'cucurucho',
    blurb: 'Lo pinté para Jo, que un día pidió helado de desayuno.' },
  { id: 'mar',     name: 'El mar de tinta',      kid: 'pedro',     color: 0x2f8dff, friend: 'burbuja',
    blurb: 'Lo pinté para Pedro, que aguanta más que nadie bajo el agua.' },
  { id: 'ciudad',  name: 'La ciudad musical',    kid: 'olimpia',   color: 0x9b5cff, friend: 'bemol',
    blurb: 'Lo pinté para Olimpia, que baila hasta cuando camina.' },
  { id: 'tejados', name: 'Los tejados rojos',    kid: 'sara',      color: 0xff4a4a, friend: 'chispa',
    blurb: 'Lo pinté para Sara, que siempre sube un poco más alto.' },
  { id: 'pagina',  name: 'La última página',     kid: 'julieta',   color: 0xffd23f, friend: null, rainbow: true,
    blurb: 'La guardé para Julieta, que recién llega. Está en blanco, como su cuento.' },
];
GAME.WORLDS.forEach(w => { w.art = 'art/world/' + w.id; w.thumb = [300, 120]; });

/* The friends met in each world. 'pounce' leaps onto the enemy; 'throw' lobs
 * something at it (ball: texture, arc: how high it flies). */
GAME.FRIENDS = {
  brote:     { help: 'pounce', shout: '¡GUAU!',   heart: '¡TOMA!' },
  bolita:    { help: 'pounce', shout: '¡RUEDO!',  heart: '¡TOMA!' },
  cucurucho: { help: 'throw',  shout: '¡HELADO!', heart: '¡TOMA!', ball: 'snowball', arc: 30 },
  burbuja:   { help: 'throw',  shout: '¡BLUP!',   heart: '¡TOMA!', ball: 'bubble', arc: 6 },
  bemol:     { help: 'pounce', shout: '¡MIAU!',   heart: '¡TOMA!' },
  chispa:    { help: 'pounce', shout: '¡CHIP!',   heart: '¡TOMA!' },
};

/* Platforms and toys. */
GAME.BOUNCE = 690;          // bounce pad launch speed (~190px high)
GAME.CRUMBLE = { shakeMs: 650, goneMs: 2600 };
GAME.ICE = { grip: 0.06 };  // on slippery ice, speed moves this much toward the target per frame

/* Beat platforms come and go with the music, four beats to a bar.
 * Group 1 is gone on beat 4, group 2 on beat 2 -- never both at once, and
 * each blinks for a whole beat before it goes. */
GAME.BEAT = { beatMs: 750, on: { 1: [1, 1, 1, 0], 2: [1, 0, 1, 1] } };

/* Kites to swing from. Jump near one and the kid grabs its tail by
 * themselves, swings forward and is flung on -- no button needed (jump lets
 * go early). reach: how far from the kite a grab works; the swing runs from
 * wherever you grabbed to endAngle (radians past straight down). */
GAME.KITE = { reach: 150, minLen: 56, maxLen: 136, swingMs: 620, endAngle: 0.95,
  fling: [230, -330], cooldownMs: 600 };

/* How far ahead of the kid the world is already in colour, in px. Keeps the moving
 * pencil edge out of the way of the action: it sits about 3/4 across the screen.
 * The cart's camera looks further ahead, so its edge does too. */
GAME.FRONT = { lead: 230, cart: 330 };

/* The brush. Up close it hits like a broom; it also throws a splat ahead. */
GAME.PAINT = { splatSpeed: 330, splatRange: 112, sketchBackMs: 6000 };

GAME.JET = { lift: -270 };
GAME.ARROW = { speed: 350, ms: 340 };

/* Underwater every jump is a stroke; holding jump keeps swimming up. */
GAME.SWIM = { speed: 145, accel: 520, gravity: 230, sink: 82, stroke: -185, everyMs: 340 };
/* The soapbox cart rolls by itself: left brakes, right hurries. */
/* Julieta's cloud: how long it holds her up, and the paint it rains meanwhile. */
GAME.FLOAT = { ms: 900, rainMs: 90, reach: 200 };
GAME.CART = { speed: 225, slow: 150, fast: 275, accel: 420 };

GAME.byId = function (id) {
  return GAME.CHARACTERS.find(function (c) { return c.id === id; });
};

/* Texture keys are derived, never hand-written, so they cannot drift. */
GAME.sheetKey = function (c, anim) { return c.id + '-' + anim; };
GAME.portraitKey = function (c) { return c.id + '-portrait'; };
GAME.animKey = function (c, anim) { return c.id + '-' + anim + '-anim'; };

GAME.FONT = '"Press Start 2P", monospace';

/** A button a small finger can hit on a phone: a rounded panel with a label
 *  (and an optional icon image), and an invisible tap zone `pad` px bigger on
 *  every side than what you see. Fixed to the screen. Returns its parts. */
GAME.button = function (scene, x, y, w, h, label, onTap, opts = {}) {
  const depth = opts.depth || 1000, pad = opts.pad !== undefined ? opts.pad : 12;
  const g = scene.add.graphics().setScrollFactor(0).setDepth(depth);
  const draw = (down) => {
    g.clear();
    g.fillStyle(down ? 0x5a3a7a : 0x2a1a3e, opts.alpha !== undefined ? opts.alpha : 0.85);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, 6);
    g.lineStyle(2, 0xffd27c, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 6);
  };
  draw(false);
  const parts = [g];
  let tx = x;
  if (opts.icon) {
    const icon = scene.add.image(x - w / 2 + 6 + (opts.iconW || 20) / 2, y, opts.icon)
      .setScale(opts.iconScale || 1).setScrollFactor(0).setDepth(depth + 1);
    parts.push(icon);
    tx = x + (opts.iconW || 20) / 2;
  }
  const t = GAME.text(scene, tx, y, label, opts.size || 8, '#fff3d0').setOrigin(0.5)
    .setScrollFactor(0).setDepth(depth + 1);
  parts.push(t);
  const zone = scene.add.zone(x, y, w + pad * 2, h + pad * 2).setScrollFactor(0).setDepth(depth + 2)
    .setInteractive({ useHandCursor: true });
  zone.on('pointerdown', () => draw(true));
  zone.on('pointerout', () => draw(false));
  zone.on('pointerup', () => { draw(false); onTap(); });
  parts.push(zone);
  return { parts, zone, destroy: () => parts.forEach(o => o.destroy()) };
};
GAME.text = function (scene, x, y, str, size, color) {
  return scene.add.text(Math.round(x), Math.round(y), str, {
    fontFamily: GAME.FONT, fontSize: (size || 8) + 'px', color: color || '#ffffff',
  });
};

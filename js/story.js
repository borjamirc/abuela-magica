/* ---------------------------------------------------------------------------
 * The book: its stages, its story, the paints and what the family has saved.
 *
 * Every word the player reads about the story lives here, so it can be
 * rewritten without touching the game. Stages are listed in order; the text
 * after the name is what the grandmother says when it's won.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.STAGES = [
  // id, name, extras, what the grandmother says at the end
  ['jardin_1',    'Entre gigantes', { star: 'francisco' },
    '¡El pasto volvió a ser verde! Sigue, que falta regar.'],
  ['jardin_2',    'La regadera loca', { star: 'jo' },
    '¡Volvió todo el jardín! Hasta las hormigas aplauden.'],

  ['sabana_1',    'La siesta del hipopótamo', { star: 'baltazar' },
    'Shhh... que el hipopótamo sigue durmiendo.'],
  ['sabana_2',    'El cañón flotante', { star: 'olimpia' },
    '¡Qué linda se ve la sabana desde aquí arriba!'],
  ['sabana_3',    'La gran carrera', { mode: 'cart' },
    '¡Qué carrera! Casi se me vuela el sombrero.'],
  ['sabana_jefe', 'Don Sacapuntas', { boss: 'sacapuntas' },
    'No era malo. Solo extrañaba sus colores.'],

  ['helado_1',    'La laguna de vainilla', { star: 'jo' },
    'Se puede patinar, pero no lamer el piso. Bueno, un poquito.'],
  ['helado_2',    'Cumbre de barquillo', { star: 'sara' },
    '¡Llegaste a la cereza! Todo es rosado otra vez.'],

  ['mar_1',       'Brazadas de color', { mode: 'swim', star: 'pedro' },
    'Los peces ya no están en blanco y negro. ¡Mira cómo brillan!'],
  ['mar_2',       'El barco de papel', { mode: 'swim', star: 'baltazar' },
    'Ese barco lo doblamos juntos una tarde de lluvia.'],
  ['mar_jefe',    'El Pulpo Tintero', { mode: 'swim', boss: 'pulpo' },
    'Tantos brazos y nadie le había dado un abrazo.'],

  ['ciudad_1',    'Paseo musical', { star: 'olimpia' },
    'Escucha... ¡la música está volviendo!'],
  ['ciudad_2',    'La torre del ritmo', { star: 'pedro' },
    '¡La ciudad entera volvió a cantar!'],

  ['tejados_1',   'Cometas y tejados', { star: 'sara' },
    '¡Volaste de cometa en cometa! Qué valiente.'],
  ['tejados_2',   'El faro de la tarde', { star: 'francisco' },
    '¡Encendiste el faro! Ya casi puedo verte.'],
  ['tejados_jefe','La Gran Tijera', { boss: 'tijera' },
    'Cortaba todo de aburrida. ¡Ahora hace copos de papel!'],

  ['pagina_1',    'La última página', { star: 'julieta' },
    '¡Pintaste la hoja en blanco! Borrón está ahí adelante.'],
  ['pagina_jefe', 'Borrón', { boss: 'borron' },
    'No era malo. Solo estaba sin terminar.'],
].map(([id, name, extra, story], i) => {
  const world = GAME.WORLDS.find(w => w.id === id.split('_')[0]);
  return Object.assign({ i, id, name, world, kid: world.kid, story, star: null, mode: null, boss: null,
    level: 'levels/' + id + '.txt' }, extra);
});
GAME.WORLDS.forEach(w => { w.stages = GAME.STAGES.filter(s => s.world === w); });

/* The comics. Each picture tells one thing, in one to three short lines: a tap
 * brings the next line, and after the last one the page turns.
 *   onPicture('intro_1', ...)  a picture in art/story/ (texture 'story-intro_1')
 *   onWorld('jardin', ...)     that world's own background, with the children running by
 * A line in «quotes» brings the face of whoever is talking. */
const onPicture = (img, ...lines) => lines.map(text => ({ img, text }));
const onWorld = (bg, ...lines) => lines.map(text => ({ bg, text }));

GAME.STORY = {
  comics: {
    intro: [
      ...onPicture('intro_1',
        'Cada noche, la Abuela Mágica les lee a sus nietos.',
        'Su libro es mágico: ¡todos sus dibujos están vivos!'),
      ...onPicture('intro_2',
        'En la última página vivía Borrón, un dibujo sin terminar.',
        'Era el único sin colores, y eso lo ponía muy triste.',
        'Una noche, ¡se tomó todos los colores del libro!'),
      ...onPicture('intro_3',
        'El libro quedó en blanco y negro. ¡Y la Abuela también!',
        '«¡Niños, usen mi pincel mágico!»',
        '«¡Lo que pinten recuperará su color!»'),
      ...onPicture('intro_4',
        'Los niños tomaron el pincel y saltaron dentro del libro.',
        '¡Hay que encontrar a Borrón y rescatar a la Abuela!'),
    ],
    jardin: [
      ...onWorld('jardin',
        '¡El jardín recuperó todos sus colores!',
        'Entre las flores había una carta de la Abuela:'),
      ...onWorld('sabana',
        '«Borrón escapó a la sabana. ¡Síganlo!»'),
    ],
    sabana: [
      ...onWorld('sabana',
        'Con sus colores de vuelta, Don Sacapuntas se alegró.',
        'Les contó que Borrón huyó a las montañas de helado.'),
      ...onWorld('helado',
        '¡Brrr, qué frío! ¿Y por qué huele a frutilla?'),
    ],
    helado: [
      ...onWorld('helado',
        '¡Las montañas de helado volvieron a ser rosadas!',
        'Pero Borrón se tiró al mar y se escondió en el fondo.'),
      ...onWorld('mar',
        '«¿Listos para nadar? ¡Respiren hondo!»'),
    ],
    mar: [
      ...onWorld('mar',
        'El Pulpo solo quería un abrazo. ¡Le dieron uno enorme!',
        'Feliz, los empujó con sus ocho brazos hacia arriba.'),
      ...onWorld('ciudad',
        'Salieron en una ciudad sin música. ¡Qué silencio!'),
    ],
    ciudad: [
      ...onWorld('ciudad',
        '¡La ciudad volvió a cantar y a bailar!',
        'Borrón la escuchó desde lejos... ¡y le gustó!'),
      ...onWorld('tejados',
        '«Está cerca. ¡Búsquenlo por los tejados!»'),
    ],
    tejados: [
      ...onWorld('tejados',
        '¡Ya volvieron casi todos los colores!',
        'Solo falta una página: la última, donde vive Borrón.'),
      ...onWorld('pagina',
        'Está en blanco. ¡Hay que pintar el camino para llegar!'),
    ],
    final: [
      ...onPicture('final_1',
        'Borrón soltó los colores y quedó muy, muy chiquitito.',
        '«Perdón. Yo solo quería tener colores».'),
      ...onPicture('final_2',
        'Entonces los niños tuvieron una idea: ¡terminarlo!',
        'Le pintaron ojos, patas y una sonrisa enorme.'),
      ...onPicture('final_3',
        '¡El libro y la Abuela recuperaron todos sus colores!',
        'Hubo un abrazo gigante, y Borrón también cupo.',
        'Desde esa noche, él también escucha los cuentos.'),
    ],
  },
  // Said from a hat when a checkpoint lights up. {n} = the kid's name.
  cheers: ['¡Así se hace, {n}!', '¡Te estoy viendo, {n}!', '¡Qué bien pintas!', '¡Eso, {n}!',
    '¡Un poquito más!', '¡Cuidado con la tinta!', '¡Esa es mi familia!', '¡Vas volando, {n}!'],
};

/* Paints for the brush, one more for every GAME.PAINT_EVERY pages found.
 * colors: the ones each stroke goes through, in turn; null = the kid's own.
 * glitter: the stroke leaves sparks behind. */
GAME.PAINT_EVERY = 5;
GAME.PAINTS = [
  { id: 'propia',   name: 'Mi color',         colors: null },
  { id: 'jardin',   name: 'Jardín',           colors: [0x4fc34a, 0xb8e986, 0xffd23f] },
  { id: 'helado',   name: 'Tres sabores',     colors: [0xff9ecb, 0xfff3d6, 0x8a5a3c] },
  { id: 'fuego',    name: 'Atardecer',        colors: [0xff4a4a, 0xff9a2e, 0xffd23f] },
  { id: 'mar',      name: 'Mar',              colors: [0x2f8dff, 0x5fe4ee, 0xffffff] },
  { id: 'noche',    name: 'Noche estrellada', colors: [0x3a2a7a, 0x6f5bd6, 0xffc53d], glitter: true },
  { id: 'oro',      name: 'Oro',              colors: [0xffc53d, 0xfff2b0], glitter: true },
  { id: 'arcoiris', name: 'Arcoíris',         colors: [0xff4a4a, 0xff9a2e, 0xffd23f, 0x4fc34a, 0x2f8dff, 0x9b5cff] },
  { id: 'abuela',   name: 'Magia de la Abuela', colors: [0x1f4aa8, 0xff4f8a, 0xffc53d, 0xe8432e], glitter: true },
];

/* What this device remembers. Without storage (private mode) it lasts for the
 * session, so the story can always be finished. */
GAME.progress = {
  KEY: 'abuela-magica-v1',
  data: null,
  load() {
    if (this.data) return this.data;
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { /* private mode */ }
    this.data = Object.assign({ sealed: {}, gems: {}, stars: {}, coins: {}, seen: {}, paint: 'propia' }, d || {});
    return this.data;
  },
  save() { try { localStorage.setItem(this.KEY, JSON.stringify(this.load())); } catch (e) { /* session only */ } },
  reset() { this.data = null; try { localStorage.removeItem(this.KEY); } catch (e) { /* nothing kept */ } },

  sealed(id) { return !!this.load().sealed[id]; },
  seal(id) { this.load().sealed[id] = true; this.save(); },
  /** Pages found in a stage, by their order from left to right. */
  gems(id) { return this.load().gems[id] || []; },
  addGem(id, i) {
    const d = this.load();
    d.gems[id] = [...new Set([...(d.gems[id] || []), i])].sort();
    this.save();
  },
  star(id) { return !!this.load().stars[id]; },
  addStar(id) { this.load().stars[id] = true; this.save(); },
  /** Best share of a stage's drops ever collected in one go, 0-100. */
  coins(id) { return this.load().coins[id] || 0; },
  addCoins(id, pct) { const d = this.load(); if (pct > (d.coins[id] || 0)) { d.coins[id] = pct; this.save(); } },
  seen(k) { return !!this.load().seen[k]; },
  see(k) { this.load().seen[k] = true; this.save(); },
  kid() { return this.load().kid || null; },
  setKid(id) { this.load().kid = id; this.save(); },

  totals() {
    const S = GAME.STAGES, count = f => S.reduce((n, s) => n + f(s), 0);
    return {
      stages: S.length, done: count(s => +this.sealed(s.id)),
      pages: count(s => this.gems(s.id).length), pageMax: count(s => (s.boss ? 0 : 3)),
      stars: count(s => +this.star(s.id)), starMax: count(s => (s.boss ? 0 : 1)),
    };
  },
  worldDone(w) { return w.stages.every(s => this.sealed(s.id)); },
  /** The next stage to play: the first unfinished one after `from`, or null. */
  next(from = -1) {
    const S = GAME.STAGES;
    for (let d = 1; d <= S.length; d++) {
      const s = S[(from + d) % S.length];
      if (!this.sealed(s.id)) return s;
    }
    return null;
  },
  paintsOpen() { return Math.min(GAME.PAINTS.length, 1 + Math.floor(this.totals().pages / GAME.PAINT_EVERY)); },
  paint() {
    const i = GAME.PAINTS.findIndex(c => c.id === this.load().paint);
    return GAME.PAINTS[i > 0 && i < this.paintsOpen() ? i : 0];
  },
  setPaint(id) { this.load().paint = id; this.save(); },
};

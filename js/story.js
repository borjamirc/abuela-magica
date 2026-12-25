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
    '¡El pasto ya huele a verde! Sigue, que falta regar.'],
  ['jardin_2',    'La regadera loca', { star: 'jo' },
    'Todo el jardín de Francisco volvió. ¡Hasta las hormigas aplauden!'],

  ['sabana_1',    'La siesta del hipopótamo', { star: 'baltazar' },
    'Shhh... que el hipopótamo sigue durmiendo.'],
  ['sabana_2',    'El cañón flotante', { star: 'olimpia' },
    'Desde arriba se ve todo naranja, como a Baltazar le gusta.'],
  ['sabana_3',    'La gran carrera', { mode: 'cart' },
    '¡Qué manera de correr! Ese carrito lo armamos con cajas.'],
  ['sabana_jefe', 'Don Sacapuntas', { boss: 'sacapuntas' },
    'Don Sacapuntas solo quería que alguien le vaciara la viruta.'],

  ['helado_1',    'La laguna de vainilla', { star: 'jo' },
    'Se puede patinar, pero no lamer el piso. Bueno, un poquito.'],
  ['helado_2',    'Cumbre de barquillo', { star: 'sara' },
    'Llegaste a la cereza. ¡El rosado de Jo está de vuelta!'],

  ['mar_1',       'Brazadas de color', { mode: 'swim', star: 'pedro' },
    'Los peces ya no son de lápiz. Mira cómo brillan.'],
  ['mar_2',       'El barco de papel', { mode: 'swim', star: 'baltazar' },
    'Ese barco lo doblamos juntos una tarde de lluvia.'],
  ['mar_jefe',    'El Pulpo Tintero', { mode: 'swim', boss: 'pulpo' },
    'Tantos brazos y nadie le había dado un abrazo.'],

  ['ciudad_1',    'Paseo musical', { star: 'olimpia' },
    'Escucha: la ciudad está afinando.'],
  ['ciudad_2',    'La torre del ritmo', { star: 'pedro' },
    '¡Volvió el violeta de Olimpia! Y con orquesta.'],

  ['tejados_1',   'Cometas y tejados', { star: 'sara' },
    'Agárrate fuerte de la cola, que el viento sabe el camino.'],
  ['tejados_2',   'El faro de la tarde', { star: 'francisco' },
    'Encendiste el faro. Ya casi puedo verte.'],
  ['tejados_jefe','La Gran Tijera', { boss: 'tijera' },
    'Cortaba porque nadie le enseñó a hacer copos de papel.'],

  ['pagina_1',    'La última página', { star: 'julieta' },
    'Esta hoja la están pintando ustedes. ¡Qué bonita les queda!'],
  ['pagina_jefe', 'Borrón', { boss: 'borron' },
    'No era malo. Solo estaba sin terminar.'],
].map(([id, name, extra, story], i) => {
  const world = GAME.WORLDS.find(w => w.id === id.split('_')[0]);
  return Object.assign({ i, id, name, world, kid: world.kid, story, star: null, mode: null, boss: null,
    level: 'levels/' + id + '.txt' }, extra);
});
GAME.WORLDS.forEach(w => { w.stages = GAME.STAGES.filter(s => s.world === w); });

/* Comic panels. img = a picture in art/story/ (texture 'story-<img>'). A world
 * without its own picture shows its own background. */
GAME.STORY = {
  comics: {
    intro: [
      { img: 'intro_1', text: 'Cada noche, la Abuela Mágica abre su gran libro y lee un cuento.' },
      { img: 'intro_1', text: 'Pintó un mundo para cada nieto. La última página la guardó para Julieta, recién llegada.' },
      { img: 'intro_2', text: 'Pero en esa hoja en blanco vivía Borrón, un garabato que nadie terminó de dibujar.' },
      { img: 'intro_2', text: 'Cansado de no tener color, una noche se bebió todos los del libro.' },
      { img: 'intro_3', text: '«¡Niños, el pincel!», gritó la Abuela, y se fue quedando a lápiz.' },
      { img: 'intro_4', text: 'Lo que se pinta con el Gran Pincel vuelve a ser real. ¡Vamos, adentro!' },
    ],
    jardin: [
      { bg: 'jardin', text: 'El verde volvió. En una hoja del jardín, la Abuela dejó una nota:' },
      { bg: 'sabana', text: '«Estoy bien. Sigan el color, que yo les dejo mis sombreros en el camino».' },
    ],
    sabana: [
      { bg: 'sabana', text: 'Don Sacapuntas barrió su viruta y les abrió la siguiente página.' },
      { bg: 'helado', text: 'Adentro hacía frío. Y olía, clarito, a frutilla.' },
    ],
    helado: [
      { bg: 'helado', text: 'Con el rosado de vuelta, un río de helado derretido corrió hacia el mar.' },
      { bg: 'mar', text: '«¿Saben nadar en tinta?», preguntó la Abuela desde un sombrero.' },
    ],
    mar: [
      { bg: 'mar', text: 'El Pulpo les prestó ocho abrazos y un empujón hacia arriba.' },
      { bg: 'ciudad', text: 'Salieron en una ciudad que llevaba días en silencio.' },
    ],
    ciudad: [
      { bg: 'ciudad', text: 'La ciudad tocó tan fuerte que se oyó en todas las páginas.' },
      { bg: 'tejados', text: 'También la oyó Borrón. Y por primera vez, se quedó escuchando.' },
    ],
    tejados: [
      { bg: 'tejados', text: 'Volvieron seis colores. Falta uno: el dorado de Julieta.' },
      { bg: 'pagina', text: 'La última página está en blanco. Alguien los espera ahí.' },
    ],
    final: [
      { img: 'final_1', text: 'Sin los colores, Borrón era muy chiquitito. Un dibujo a medio hacer.' },
      { img: 'final_1', text: '«Yo solo quería que alguien me terminara», dijo bajito.' },
      { img: 'final_2', text: 'Los siete se miraron. Y le pintaron ojos, patas y una sonrisa enorme.' },
      { img: 'final_3', text: '¡Y la Abuela saltó fuera del lápiz, con todos sus colores!' },
      { img: 'final_3', text: '«La última página estaba en blanco porque esta historia la escriben ustedes».' },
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

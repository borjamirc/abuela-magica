/* ---------------------------------------------------------------------------
 * What the child is playing with: 'touch' or 'keys'.
 *
 * One page for phone and computer. The first guess comes from the browser (is
 * the main pointer a finger or a mouse?), and from then on whatever was used
 * last wins: a touch brings the round buttons back, a key puts them away. A
 * laptop with a touch screen is both, so nothing here looks at screen size or
 * at the browser's name.
 *
 * In 'touch' the game must look and behave exactly as it does on the phone.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

GAME.Device = (() => {
  const D = { mode: 'touch' };
  const heard = new Set();
  try { if (window.matchMedia('(pointer: fine)').matches) D.mode = 'keys'; } catch (e) { /* stay on touch */ }

  Object.defineProperty(D, 'touch', { get: () => D.mode === 'touch' });

  D.set = (mode) => {
    if (mode === D.mode) return;
    D.mode = mode;
    heard.forEach((fn) => fn(mode));
    if (GAME.fit) GAME.fit();
  };
  /** Hear about changes until the scene closes. Returns a way to stop sooner. */
  D.on = (scene, fn) => {
    const off = () => heard.delete(fn);
    heard.add(fn);
    scene.events.once('shutdown', off);
    return off;
  };

  // --- fingers, mouse and keys --------------------------------------------------
  // Only the game's own keys count: a phone's volume buttons are "keys" too.
  const OURS = /^(Arrow(Left|Right|Up|Down)|Key[WASDZXFPR]|Space|Enter|Escape|F11)$/;
  const cursor = (on) => document.documentElement.classList.toggle('no-cursor', !on);
  window.addEventListener('pointerdown', (e) => D.set(e.pointerType === 'mouse' ? 'keys' : 'touch'), true);
  window.addEventListener('touchstart', () => D.set('touch'), { capture: true, passive: true });
  window.addEventListener('mousemove', (e) => { if (e.movementX || e.movementY) cursor(true); }, true);
  window.addEventListener('keydown', (e) => {
    if (!OURS.test(e.code) || e.ctrlKey || e.metaKey || e.altKey) return;
    D.set('keys');
    cursor(false);
    if (e.code === 'F11') { e.preventDefault(); if (!e.repeat) D.fullscreen(); return; }
    // A key held down must not run through one screen after another.
    if (e.repeat && /^(Space|Enter|Escape|KeyP)$/.test(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // --- full screen ---------------------------------------------------------------
  D.canFill = () => !!document.fullscreenEnabled;
  D.filled = () => !!document.fullscreenElement;
  D.fullscreen = () => {
    if (!D.canFill()) return;
    if (D.filled()) { document.exitFullscreen().catch(() => {}); return; }
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      // Esc is the pause key. Where the browser allows it, leaving full screen takes holding it.
      if (navigator.keyboard && navigator.keyboard.lock) return navigator.keyboard.lock(['Escape']);
    }).catch(() => {});
  };

  // --- size ------------------------------------------------------------------------
  /** How much to enlarge the 640x360 picture, in CSS pixels per game pixel.
   *  `fill` fills the window. Every game pixel comes out the same size only
   *  when the enlargement is a whole number of REAL screen pixels (Windows at
   *  125% has 1.25 of them per CSS pixel). */
  D.zoom = (fill, ratio) => {
    if (D.touch) return fill;                    // a phone needs all of its small screen
    const real = fill * ratio, whole = Math.floor(real + 0.01);
    // Sharper is worth an empty margin of up to 15%; past that, fill the window.
    return whole >= 1 && whole / real >= 0.85 ? whole / ratio : fill;
  };
  return D;
})();

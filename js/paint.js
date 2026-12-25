/* ---------------------------------------------------------------------------
 * Painting: the verb of the game.
 *
 *  - The colour front. Scenery lives in one Phaser Layer drawn through a small
 *    shader: ahead of the front it looks like a pencil sketch on paper, behind
 *    it it's in full colour. The front follows the furthest the kid has been,
 *    so walking paints the world, and nothing painted ever goes grey again.
 *    Things you can touch are NOT in that layer: they're always in colour.
 *  - Splats. Every brush stroke throws one; it paints whatever it meets.
 *  - Sketches ('D' and 'd' in a level): platforms drawn in pencil that hold
 *    you up only once they're painted.
 * ------------------------------------------------------------------------- */
window.GAME = window.GAME || {};

(() => {
  const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform float uFront;    // screen x (0..1) up to where the world is painted
uniform float uTime;
uniform vec2 uCam;       // world pixels, so the pencil strokes stick to the world
uniform vec3 uColor;
uniform float uRainbow;  // 1 on the last page, where all the colours come back at once
varying vec2 outTexCoord;
const vec2 RES = vec2(640.0, 360.0);

float lum(vec2 uv) { return dot(texture2D(uMainSampler, uv).rgb, vec3(0.299, 0.587, 0.114)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

// The kids' six colours, in the order of their worlds.
vec3 hue(float i) {
  if (i < 0.5) return vec3(0.36, 0.80, 0.33);
  if (i < 1.5) return vec3(1.00, 0.64, 0.20);
  if (i < 2.5) return vec3(1.00, 0.55, 0.76);
  if (i < 3.5) return vec3(0.27, 0.62, 1.00);
  if (i < 4.5) return vec3(0.66, 0.45, 1.00);
  return vec3(1.00, 0.38, 0.36);
}

void main() {
  vec4 src = texture2D(uMainSampler, outTexCoord);
  vec2 px = floor(outTexCoord * RES);
  float y = px.y;
  // A ragged, dripping brush edge, in whole pixels.
  float row = floor((y + uCam.y) / 5.0);
  float edge = uFront * RES.x + 9.0 * sin(row * 0.9 + uTime * 1.3) + 7.0 * (hash(vec2(row, 3.0)) - 0.5)
             + 5.0 * sin(y * 0.045 + uTime * 0.8);
  float d = px.x - edge;
  if (d < 0.0) {
    // Wet paint right behind the edge.
    float wet = clamp(1.0 + d / 14.0, 0.0, 1.0);
    vec3 tint = uColor;
    if (uRainbow > 0.5) {
      // Broad bands of watercolour, laid down with visible crayon strokes. Multiplied, so every line stays readable.
      vec2 q = px + floor(uCam);
      float at = (q.x + q.y * 0.45 + 16.0 * sin(q.y * 0.035) + 9.0 * sin(q.x * 0.05)) / 118.0;
      float i = floor(at), f = at - i;
      tint = mix(hue(mod(i, 6.0)), hue(mod(i + 1.0, 6.0)), smoothstep(0.72, 1.0, f));
      float stroke = hash(vec2(floor((q.x + q.y) / 3.0), floor((q.x - q.y) / 26.0)));
      float bright = dot(src.rgb, vec3(0.299, 0.587, 0.114));
      src.rgb *= mix(vec3(1.0), tint, (0.34 + 0.30 * stroke) * smoothstep(0.25, 0.95, bright));
    }
    vec3 c = mix(src.rgb, mix(tint, vec3(1.0), 0.35), wet * 0.55);
    gl_FragColor = vec4(c, src.a);
    return;
  }
  vec2 t = 1.0 / RES;
  float l = dot(src.rgb, vec3(0.299, 0.587, 0.114));
  float gx = lum(outTexCoord + vec2(t.x, 0.0)) - lum(outTexCoord - vec2(t.x, 0.0));
  float gy = lum(outTexCoord + vec2(0.0, t.y)) - lum(outTexCoord - vec2(0.0, t.y));
  float line = clamp((abs(gx) + abs(gy)) * 1.7 - 0.10, 0.0, 1.0);
  vec2 w = px + floor(uCam);
  // Shading by pencil hatching: one direction for mid tones, crossed for darks.
  float h1 = step(mod(w.x + w.y, 5.0), 0.5), h2 = step(mod(w.x - w.y, 5.0), 0.5);
  float shade = (1.0 - smoothstep(0.30, 0.62, l)) * h1 * 0.34 + (1.0 - smoothstep(0.12, 0.34, l)) * h2 * 0.34;
  float tone = (1.0 - l) * 0.22;
  float grain = (hash(w) - 0.5) * 0.035;
  vec3 paper = vec3(0.965, 0.937, 0.875) + grain;
  vec3 lead = vec3(0.30, 0.31, 0.40);
  vec3 c = mix(paper, lead, clamp(tone + shade + line * 0.72, 0.0, 0.92));
  gl_FragColor = vec4(c, src.a);
}`;

  let SketchFX = null;
  const pipelineClass = () => SketchFX || (SketchFX = class extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
    constructor(game) {
      super({ game, name: 'SketchFX', fragShader: FRAG });
      this.front = 0; this.camX = 0; this.camY = 0; this.rgb = [1, 0.8, 0.3]; this.rainbow = 0;
    }
    onPreRender() {
      this.set1f('uFront', this.front);
      this.set1f('uTime', this.game.loop.time / 1000 % 1000);
      this.set2f('uCam', this.camX, this.camY);
      this.set3f('uColor', this.rgb[0], this.rgb[1], this.rgb[2]);
      this.set1f('uRainbow', this.rainbow);
    }
  });

  GAME.Paint = class Paint {
    constructor(scene) {
      this.scene = scene;
      this.layer = scene.add.layer().setDepth(0);
      this.front = 0;                 // world x
      this.goal = 0;
      this.splats = [];
      this.decals = [];
      this.sketches = [];
      this.glitter = !!GAME.progress.paint().glitter;
      const r = scene.game.renderer;
      this.pipe = null;
      if (r && r.pipelines && r.type === Phaser.WEBGL) {
        try {
          if (!r.pipelines.has('SketchFX')) r.pipelines.addPostPipeline('SketchFX', pipelineClass());
          this.layer.setPostPipeline('SketchFX');
          const p = this.layer.getPostPipeline('SketchFX');
          this.pipe = Array.isArray(p) ? p[0] : p;
          const c = Phaser.Display.Color.IntegerToRGB(scene.world.color);
          this.pipe.rgb = [c.r / 255, c.g / 255, c.b / 255];
          this.pipe.rainbow = scene.world.rainbow ? 1 : 0;
        } catch (e) { this.pipe = null; }        // no shader: the world is simply in colour
      }
    }

    /** Put scenery behind the front. Depth still sorts inside the layer. */
    scenery(obj) { this.layer.add(obj); return obj; }

    /** Never goes back: painted is painted. */
    reach(x) { if (x > this.goal) this.goal = x; }

    update(time, delta) {
      const cam = this.scene.cameras.main;
      this.front += (this.goal - this.front) * (1 - Math.exp(-delta / 170));
      if (this.pipe) {
        this.pipe.front = (this.front - cam.scrollX) / GAME.WORLD.width;
        this.pipe.camX = cam.scrollX; this.pipe.camY = cam.scrollY;
      }
      this.moveSplats(time, delta);
      for (const s of this.sketches) s.update(time);
    }

    // --- splats ----------------------------------------------------------------
    throwSplat(x, y, dir, color, range = GAME.PAINT.splatRange) {
      const sc = this.scene;
      const img = sc.add.image(x, y, 'splat', 0).setTint(color).setDepth(16).setFlipX(dir < 0).setScale(0.8);
      this.splats.push({ img, x, y, x0: x, dir, color, range, vy: -40, hit: new Set() });
    }

    moveSplats(time, delta) {
      const sc = this.scene, dt = Math.min(delta, 34) / 1000;
      for (const s of this.splats) {
        s.x += s.dir * GAME.PAINT.splatSpeed * dt;
        s.vy += 330 * dt;
        s.y += s.vy * dt;
        s.img.setPosition(Math.round(s.x), Math.round(s.y));
        if (this.glitter && Math.random() < 0.6) sc.fx.sparkles(s.x, s.y, 0xfff2b0, 1);
        const box = new Phaser.Geom.Rectangle(s.x - 12, s.y - 13, 24, 26);
        if (this.touch(box, s.dir, 'splat', s.hit)) { this.burst(s); continue; }
        const t = sc.layer.getTileAtWorldXY(s.x + s.dir * 6, s.y);
        if (t && t.index >= 0 && t.index <= GAME.Level.SOLID_MAX) { this.decal(s.x + s.dir * 7, s.y, s.color); this.burst(s); continue; }
        if (Math.abs(s.x - s.x0) > s.range) {
          // Spent: it falls on whatever floor is just below.
          for (let dy = 0; dy < 44; dy += 8) {
            const f = sc.layer.getTileAtWorldXY(s.x, s.y + dy);
            if (f && f.index >= 0) { this.decal(s.x, f.pixelY + 5, s.color); break; }
          }
          this.burst(s);
        }
      }
      this.splats = this.splats.filter(s => !s.done);
    }

    burst(s) {
      s.done = true;
      s.img.destroy();
      this.scene.fx.splash(s.x, s.y, s.color);
      GAME.sfx('splat');
    }

    /** Everything a stroke, a splat or a wave can paint inside `box`.
     *  Returns true if it met something that stops a splat. */
    touch(box, dir, how, already) {
      const sc = this.scene, over = Phaser.Geom.Intersects.RectangleToRectangle;
      let met = false;
      for (const e of sc.enemies) {
        if (!e.alive || !e.solid || already.has(e) || !over(box, e.bounds())) continue;
        already.add(e); e.hit(dir, how); met = true;
      }
      for (const k of this.sketches) {
        if (k.painted || !over(box, k.box)) continue;
        k.paint(sc.stroke || sc.char.color); met = true;
      }
      for (const c of sc.pages) {
        if (!c.open && over(box, c.img.getBounds())) { sc.openPage(c); met = true; }
      }
      for (const q of sc.blocks) {
        if (q.broken || !over(box, q.box)) continue;
        q.knock(how); met = true;
      }
      const g = sc.goal;
      if (g && !sc.finishing && over(box, g.img.getBounds())) { sc.finish(); met = true; }
      return met;
    }

    /** A stain left on the terrain. Children love these; the oldest dry off. */
    decal(x, y, color) {
      const f = Phaser.Math.Between(0, Math.max(0, this.scene.textures.get('splat').frameTotal - 2));
      const d = this.scene.add.image(Math.round(x), Math.round(y), 'splat', f).setTint(color).setAlpha(0.85)
        .setDepth(1.6).setAngle(90 * Phaser.Math.Between(0, 3));
      this.decals.push(d);
      if (this.decals.length > 70) this.decals.shift().destroy();
    }
  };

  /** A platform somebody only drew in pencil. Paint it and it's real. */
  GAME.Sketch = class Sketch {
    constructor(scene, x, y, fades) {
      this.scene = scene; this.fades = fades;
      this.w = 64;
      const meta = scene.worldMeta.platform || { surface: 0 };
      this.outline = scene.add.image(x, y, 'sketch').setOrigin(0, 0).setDepth(2);
      scene.tweens.add({ targets: this.outline, alpha: 0.55, duration: 700, yoyo: true, repeat: -1 });
      // The real platform: this world's own art, waiting invisibly.
      this.art = [];
      const F = meta.frames;
      if (F) for (let i = 0; i < 4; i++) {
        const f = i === 0 ? F.left : i === 3 ? F.right : F.mid + (i % meta.mids);
        this.art.push(scene.add.image(x + i * 16, y - meta.surface, scene.world.id + '-platform', f)
          .setOrigin(0, 0).setDepth(2).setVisible(false));
      }
      const s = this.sprite = scene.physics.add.image(x, y, 'sketch').setOrigin(0, 0).setVisible(false);
      const b = s.body;
      b.setAllowGravity(false).setImmovable(true); b.moves = false;
      b.setSize(this.w, 8).setOffset(0, 0);
      b.checkCollision.down = b.checkCollision.left = b.checkCollision.right = false;
      b.enable = false;
      this.painted = false;
      this.box = new Phaser.Geom.Rectangle(x, y - 6, this.w, 30);
    }

    get on() { return this.painted; }

    paint(color) {
      const sc = this.scene;
      this.painted = true; this.until = sc.time.now + GAME.PAINT.sketchBackMs;
      this.sprite.body.enable = true;
      this.outline.setVisible(false);
      this.art.forEach((a, i) => {
        sc.tweens.killTweensOf(a);
        a.setVisible(true).setAlpha(1).setTintFill(color);
        sc.time.delayedCall(70 + i * 55, () => a.active && a.clearTint());
      });
      sc.fx.splash(this.box.centerX, this.box.y + 8, color);
      sc.fx.sparkles(this.box.centerX, this.box.y + 6, color, 10);
      GAME.sfx('paint');
    }

    update(time) {
      if (!this.painted || !this.fades) return;
      const left = this.until - this.scene.time.now;
      if (left < 0) {
        this.painted = false;
        this.sprite.body.enable = false;
        this.art.forEach(a => a.setVisible(false));
        this.outline.setVisible(true);
      } else if (left < 1800) {
        const a = Math.floor(left / 110) % 2 ? 0.45 : 1;
        this.art.forEach(o => o.setAlpha(a));
      }
    }
  };

  /** A cracked block, two tiles square. Only a stomp or a charge breaks it. */
  GAME.Block = class Block {
    constructor(scene, x, y) {
      this.scene = scene; this.broken = false;
      const s = this.sprite = scene.physics.add.image(x + 16, y + 16, 'cracked').setDepth(3);
      s.body.setAllowGravity(false).setImmovable(true); s.body.moves = false;
      s.body.setSize(32, 32);
      this.box = new Phaser.Geom.Rectangle(x, y, 32, 32);
      this.nextTip = 0;
    }
    /** Painted from afar or hit with the brush: it only shakes. */
    knock(how) {
      if (how === 'dash' || how === 'pound') { this.smash(); return; }
      const sc = this.scene;
      sc.tweens.add({ targets: this.sprite, angle: { from: -4, to: 4 }, duration: 50, yoyo: true, repeat: 2,
        onComplete: () => this.sprite.active && this.sprite.setAngle(0) });
      if (sc.time.now > this.nextTip) {
        this.nextTip = sc.time.now + 4000;
        sc.fx.say(this.box.centerX, this.box.y - 6, '¡Está agrietado!');
      }
    }
    smash() {
      if (this.broken) return;
      const sc = this.scene;
      this.broken = true;
      this.sprite.body.enable = false;
      this.sprite.setVisible(false);
      for (let i = 0; i < 9; i++) {
        const p = sc.add.image(this.box.centerX, this.box.centerY, 'cracked')
          .setCrop(10 * (i % 3), 10 * Math.floor(i / 3), 10, 10).setDepth(18);
        sc.tweens.add({ targets: p, x: p.x + (i % 3 - 1) * 46 + Phaser.Math.Between(-10, 10), duration: 620 });
        sc.tweens.add({ targets: p, y: p.y + 90, angle: 200, alpha: 0, duration: 620, ease: 'Back.easeIn', onComplete: () => p.destroy() });
      }
      sc.cameras.main.shake(110, 0.006);
      GAME.sfx('break');
    }
  };
})();

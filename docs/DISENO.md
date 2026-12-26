# Mi Abuela Mágica · El libro sin colores

Documento de diseño y contrato técnico. Si algo del código contradice esto, manda este archivo.

El juego es para los nietos (4 a 9 años, más Baltazar, que es bebé, y Julieta, recién nacida) y nace de un libro de la propia
familia, *Mi abuela mágica*. **Todo es creación original**: mundos, amigos, enemigos, jefes y música.
No se usan personajes, nombres, melodías ni diseños de películas, series u otros juegos.

## 1. Historia

Cada noche la Abuela Mágica les lee a sus nietos. Su libro es mágico: los dibujos están vivos. En la
última página vive **Borrón**, un dibujo sin terminar, el único sin colores. Triste, una noche se toma
todos los del libro: queda en blanco y negro, y la Abuela también, atrapada adentro.

Ella les deja su **pincel mágico**: lo que pinten recuperará su color. Los niños saltan al libro para
encontrar a Borrón, que huye de página en página, y rescatarla. La Abuela los acompaña desde los
sombreros que dejó por el camino.

**Final:** Borrón suelta los colores y se encoge. No era malo: solo quería tener colores. Los niños lo
terminan de dibujar, hay un abrazo gigante y, desde esa noche, él también escucha los cuentos.

**Reglas de los textos** (todos en `js/story.js`): frases de una línea; una a tres por imagen, una idea por
imagen. Se dice «en blanco y negro», nunca «a lápiz» ni «boceto». No se explica que cada mundo va con un
nieto (es la tabla de abajo, solo para diseñar) ni se nombra a ninguno en la historia.

Tono: cálido, divertido, frases de menos de 60 caracteres, español neutro/chileno suave, sin sarcasmo.
Nadie muere: a los enemigos se los **pinta** y se vuelven algo alegre (mariposa, flor, confeti).

| # | Mundo (`id`) | Color | Nieto | Idea jugable |
|---|---|---|---|---|
| 1 | `jardin` · El jardín gigante | verde `0x4fc34a` | Francisco | Somos diminutos. Flores que rebotan, chorros de regadera |
| 2 | `sabana` · La sabana naranja | naranja `0xff9a2e` | Baltazar | Hipopótamo trampolín, arenisca que se rompe, carrera en carrito |
| 3 | `helado` · Montañas de helado | rosado `0xff7eb6` | Jo | Hielo resbaloso, barquillos, ascensores |
| 4 | `mar` · El mar de tinta | azul `0x2f8dff` | Pedro | Se nada: saltar es una brazada |
| 5 | `ciudad` · La ciudad musical | violeta `0x9b5cff` | Olimpia | Plataformas que van y vienen con la música |
| 6 | `tejados` · Los tejados rojos | rojo `0xff4a4a` | Sara | Balancearse en cometas (volantines) entre azoteas |
| 7 | `pagina` · La última página | arcoíris (el suyo es dorado `0xffd23f`) | Julieta | Mundo a lápiz sobre papel: hay que pintar el camino |

## 2. El verbo: PINTAR

- **Atacar = brochazo.** Golpea de cerca y además lanza una mancha de pintura hacia adelante (~110 px).
- La pintura: pinta enemigos (`hit`), vuelve reales los **bocetos** (`D`), abre las páginas (`X`),
  devuelve las bolas de tinta, activa la meta (`K`).
- **El mundo se colorea a tu paso.** Fondo y terreno se ven a lápiz por delante y a todo color por
  detrás de un frente que avanza con el jugador (`js/paint.js`). El borde va a unos 3/4 de la pantalla
  (`GAME.FRONT`): más cerca del niño distrae. Lo interactivo siempre está en color.

## 3. Controles y poderes

Cuatro botones: izquierda, derecha, pincel, saltar. Base igual para todos: `GAME.MOVE`.
**Cualquier nieto termina cualquier nivel.** El poder abre atajos y la estrella de su nivel.

| Nieto | Poder | Cómo |
|---|---|---|
| Baltazar | Gateo y ¡BUAAA! | Cabe en túneles de 2 casillas. Su brochazo es una onda que pinta todo alrededor |
| Francisco | Pisotón | Pincel en el aire: cae como piedra, rompe bloques `Q` y sacude |
| Jo | Doble salto | Saltar otra vez en el aire |
| Olimpia | Paraguas mágico | Mantener saltar al caer: abre un paraguas y baja flotando |
| Pedro | Embestida | Pincel corriendo: sale disparado y rompe bloques `Q` |
| Sara | Salto de pared | Saltar contra un muro. Su pintura llega más lejos |
| Julieta | Nubecita | Mantener saltar al caer: flota 0,9 s a la misma altura y llueve pintura hacia abajo |

## 4. Coleccionables

- `m` **gotas de color** (del color del mundo). Cada 10 dan una burbuja protectora.
- `X` **páginas perdidas**: 3 por nivel (fácil / media / difícil), todas alcanzables por cualquiera.
- `Z` **estrella de la Abuela**: 1 por nivel, pensada para el poder de un nieto (`#star: jo`).
- `h` corazón.

## 5. Mapas (`levels/*.txt`)

Una letra = una casilla de 16 px. Líneas con `#` son comentarios; algunas son **directivas**:

```
#star: jo            nieto cuyo poder alcanza la estrella Z
#mode: swim          swim (nadar) | cart (carrito, corre solo) | (nada) normal
#boss: sacapuntas    jefe que aparece en '!'
#hint: texto         en orden, uno por cada '?' de izquierda a derecha
```

| Letra | Qué es |
|---|---|
| `G` `R` `I` | suelo, roca, suelo resbaloso |
| `=` | plataforma de un solo sentido |
| `P` `S` `K` | inicio, sombrero (punto de control), página gigante (meta) |
| `T` | decorado |
| `m` `h` `X` `Z` | gota, corazón, página perdida, estrella |
| `?` | la Abuela da una pista (directiva `#hint`) |
| `M---` `V` + `\|` arriba | plataforma móvil horizontal, ascensor (5 casillas de ancho) |
| `C` | plataforma que se rompe (4 de ancho) |
| `D` | boceto: 4 de ancho, invisible-a-lápiz hasta que se pinta; queda real para siempre |
| `d` | boceto que se borra a los 6 s |
| `1` `2` | plataformas de ritmo (4 de ancho) |
| `B` | rebote |
| `u` + `\|` arriba | chorro que eleva (3 de ancho, tan alto como los `\|`) |
| `>` | flecha de pintura: impulso horizontal |
| `W` | cometa de la que balancearse |
| `Q` | bloque agrietado de 2×2 (esquina superior izquierda), lo rompen Francisco y Pedro |
| `^` | punta de lápiz: pincha |
| `H` | Manchita (mancha de tinta, la básica) |
| `Y` | Sacapuntín (embiste) |
| `J` `F` | Saltabrote, Farolita |
| `N` | Tintero (dispara tinta que se puede devolver) |
| `A` | Avión de papel (vuela recto; se puede rebotar encima en cadena) |
| `U` | Chinche (no se puede pisar; hay que pintarla) |
| `E` | Goma (grande y lenta, 3 brochazos) |
| `O` | Pez clip (solo mar; patrulla nadando) |
| `!` | jefe |

### Reglas para que sea justo y divertido

1. Cada nivel tiene **una idea**: se enseña sin peligro, se complica, se le da una vuelta y se remata.
2. Algo nuevo o distinto **cada pantalla y media** (~60 casillas). Nada de tramos planos de más de 14.
3. **Camino alto y camino bajo** en al menos la mitad del nivel. Siempre hay un lugar curioso que mirar.
4. Salto completo: ~9 casillas de largo, 6,7 de alto. Huecos del camino principal: 6 o menos. Un borde
   atrapa los pies hasta 16 px por debajo: para que algo NO se alcance saltando, ponlo a 8+ filas.
5. Aterrizajes de 8 casillas tras un hueco. Un sombrero `S` antes de cada zona difícil.
6. Enemigos donde se vean venir: nunca en el aterrizaje de un salto, rebote o balanceo.
7. Gotas = flechas: marcan la trayectoria del salto. Nunca pegadas debajo de una plataforma.
8. Los niños chicos ganan por el camino principal; los secretos son para los grandes.

## 6. Reparto de archivos (un solo dueño)

| Archivo | Dueño |
|---|---|
| `js/characters.js` `js/level.js` `js/story.js` `js/paint.js` `js/hero-fx.js` `js/powers.js` `js/scene-play.js` `js/scene-preload.js` `js/mover.js` `js/companion.js` `index.html` `sw.js` | núcleo |
| `js/device.js` `js/controls.js` | núcleo: toque o teclado, y tamaño en pantalla. En modo toque nada debe cambiar |
| `js/audio.js` | audio |
| `js/foes.js` `js/critters.js` `js/bosses.js` | enemigos |
| `js/scene-title.js` `js/scene-comic.js` `js/scene-select.js` `js/scene-worlds.js` `js/results.js` | interfaz |
| `tools/build_gen_art.py`, `art/world/*` | arte de mundos |
| `tools/build_cast.py`, `art/cast/*`, `art/story/*`, `art/pixel/*` | arte de personajes |
| `levels/*`, `tools/levels/*` | niveles |

## 7. Interfaces

### Enemigos: `GAME.FOES[letra](scene, x, y) -> enemigo`

`(x, y)` = pies centrados si está de pie; centro si vuela. Todo enemigo (también balas y jefes) tiene:

```
sprite               GameObject con .x .y (con body de Arcade o sin él)
alive                sigue existiendo
solid                se le puede golpear / pisar
harmful              tocarlo quita un corazón
stompable            (opcional, true) false = pisarlo también duele
bounds()             Phaser.Geom.Rectangle
update(time, player)
hit(dir, how)        dir 1|-1; how 'swing' | 'splat' | 'stomp' | 'wave' | 'dash' | 'pound' | 'friend'
defeat()             fin alegre, sin violencia
```

`scene.enemies.push(e)` añade uno en vuelo (balas). Un muerto se quita solo de la lista.

La escena ofrece: `scene.player` (sprite, pies en `x,y`), `scene.layer` (tiles), `scene.fx`
(`sparkles(x,y,tint,n)`, `hit(x,y)`, `say(x,y,texto)`, `rise(x,y,tint)`, `splash(x,y,tint)`),
`scene.world` (`.color`), `scene.levelW/levelH`, `scene.hurt(fromX, time)`, `scene.dropReward(x,y)`,
`scene.swim` (bool), `scene.cameras.main`, `scene.time.now`, `scene.spriteMeta[key]`.

### Jefes: `GAME.BOSSES[id](scene, x, y) -> jefe`

Cumple la interfaz de enemigo y además `name`, `hp`, `maxHp`. Al morir llama `scene.bossDown(this)` una
vez. Reglas: 3 fases claras, cada ataque avisa ≥ 700 ms antes, siempre hay un lugar seguro, y tras cada
ataque queda vulnerable. Un niño de 6 debe ganarle en 1 a 2 minutos.

### Sonido: `GAME.Audio`

```
sfx(nombre, {n})     n = índice de combo (sube el tono)
music(pista | null)  cruza con la anterior; repetir la misma no la reinicia
duck(bool)           baja/pausa con el menú
clock()              ms desde que empezó la pista, o null
muted, toggle(), unlock()
```

Efectos: `jump doublejump land swing splat paint drop heart shield hurt fall bounce stomp foe windup page
star hat goal win tap back say dash pound glide wall wave break jet swim ink bosshit bossdown spike arrow
swing_rope`.
Pistas: `title map story jardin sabana carrera helado mar ciudad tejados pagina jefe borron final`.
`ciudad` va a 160 BPM: las plataformas de ritmo cambian cada 750 ms (dos negras).

### Escenas

`title` → (primera vez) `comic{id:'intro',next:'select'}` → `select` → `worlds{characterId}` →
`play{characterId, worldId: stageId}` → `GAME.Results.show(scene, r)` → siguiente / mapa / `comic`.

`GAME.progress`: `sealed(id) seal(id) gems(id) addGem(id,i) star(id) addStar(id) coins(id) addCoins(id,pct)
seen(clave) see(clave) totals()`. Clave de guardado: `abuela-magica-v1`.

### Arte

- Mundos: `art/world/<id>/` con `world.json`, `sprites.json`, `far mid tiles platform mover crumble bounce
  grass_fringe tree_N.png` (y `beat` en ciudad y página). Mismo formato que genera `tools/build_gen_art.py`.
- Reparto: `art/cast/` + `cast.json` con `{clave: {file, frame:[w,h], anims:{walk:[0,3]}, fps:{}, ...}}`.
  Origen del sprite: abajo al centro. Miran a la derecha.
  - `abuela` 6 cuadros: 0-1 quieta, 2-3 saluda, 4 hace magia, 5 preocupada. ~72 px de alto.
  - `abuela_face` 4 retratos de 64×64: feliz, orgullosa, preocupada, mágica.
  - `hat` 2 cuadros: apagado, encendido. `page` 2: doblada, abierta. `easel` meta: 2: en blanco, pintada.
  - `star` 1. `drop` 1 (gota blanca, se tiñe). `brush` 1. `splat` 3 (blancas, se tiñen).
  - `manchita` 6: caminar 0-3, agachada 4, salto 5. `sacapuntin` 6: rodar 0-3, avisa 4, mareado 5.
  - `tintero` 3: quieto, carga, dispara. `avion` 2. `chinche` 4. `goma` 5: caminar 0-3, golpe 4. `pezclip` 4.
  - `boss_sacapuntas`, `boss_pulpo`, `boss_tijera`, `boss_borron`: 6 cuadros c/u: 0-1 quieto, 2 avisa,
    3 ataca, 4 aturdido, 5 vencido. 110-140 px de alto. `borroncito`: el Borrón pequeño y terminado, 2.
  - Amigos (caminar 0-3, ayuda 4, aire 5): `brote`, `bolita`, `cucurucho`, `burbuja`, `bemol`, `chispa`.
- Historia: `art/story/*.png` de 640×360.

| Amigo | Mundo | Qué es | Ayuda |
|---|---|---|---|
| Brote | jardín | perrito de hojas con una flor en la cola | salta sobre el enemigo |
| Bolita | sabana | armadillo naranja que rueda | rueda contra el enemigo |
| Cucurucho | helado | pingüino con un barquillo de sombrero | lanza bolas de helado |
| Burbuja | mar | caballito de mar | nada a tu lado, lanza burbujas |
| Bemol | ciudad | gato negro con audífonos | salta |
| Chispa | tejados | ardilla roja con lentes de aviador | salta |

## 8. Cómo se prueba

`tools/playtest.js` juega cada nivel con los siete nietos (cámara lenta, paso a paso). Un nivel vale si los
siete llegan a la meta sin caerse. `node tools/check-levels.js` revisa la geometría sin navegador.

# Mi Abuela Mágica · El libro sin colores

Cada noche la Abuela Mágica abre su gran libro y lee un cuento. Una noche, Borrón, un dibujo sin terminar, se toma todos los colores y la Abuela queda atrapada entre las páginas. Sus siete nietos entran al libro con su pincel gigante para pintarlo de nuevo.

Un juego de plataformas para niños de 4 a 9 años, para jugar en el celular o en el computador. Personajes, mundos, música y niveles son originales.

**Jugar:** https://borjamirc.github.io/abuela-magica/

## Cómo se juega

Cuatro botones: izquierda, derecha, saltar y pintar. El mundo empieza en blanco y negro y se colorea a medida que avanzas.

| | Celular | Teclado |
| --- | --- | --- |
| Moverse | flechas de la izquierda | flechas o A / D |
| Saltar | flecha verde | espacio, W o arriba |
| Pintar | pincel | X, Z o F |
| Pausa | botón de arriba a la derecha | Esc o P |
| Pantalla completa | | F11 o su botón |

Es la misma página para todos: los botones redondos aparecen al tocar la pantalla y se esconden al usar teclas o mouse. En los menús, las flechas mueven el borde blanco y Enter elige.

- **Pintar** despierta a los enemigos de su mal humor, abre páginas y vuelve firmes las plataformas dibujadas a lápiz.
- **Tres páginas perdidas** por nivel, una fácil, una media y una difícil. Desbloquean pinturas nuevas para el pincel.
- **Una estrella** por nivel, pensada para el poder de uno de los niños.
- **Los sombreros de la Abuela** guardan el lugar y devuelven los corazones. No hay límite de vidas.
- Todas las etapas están abiertas desde el principio. El progreso se guarda en cada navegador.

## Los siete

| | Poder | Cómo se usa |
| --- | --- | --- |
| Baltazar | ¡BUAAA! | Cabe en túneles chiquitos y su llanto pinta todo a su alrededor |
| Francisco | Pisotón | Pintar en el aire; rompe bloques |
| Jo | Doble salto | Saltar otra vez en el aire |
| Olimpia | Paraguas mágico | Dejar apretado el salto |
| Pedro | Embestida | Pintar mientras corre; rompe bloques |
| Sara | Salto de pared | Saltar contra un muro; su pintura llega más lejos |
| Julieta | Nubecita | Dejar apretado el salto: flota un ratito y llueve pintura |

## El libro

Dieciocho etapas en siete mundos: el jardín gigante, la sabana, las montañas de helado, el mar, la ciudad de la música, los tejados y la última página. Hay etapas de nado, una carrera en carrito y cuatro jefes.

## Para desarrollar

No hay compilación ni dependencias que instalar. Phaser 3.90 se descarga de una CDN.

```
python tools/serve.py          # http://localhost:8000, y la dirección para el teléfono
node tools/check-levels.js     # revisa la geometría de los mapas
python tools/portable.py       # una copia de un solo archivo, Abuela-Magica.html
python tools/make_icons.py     # los íconos de la pantalla de inicio
```

- **Diseño del juego:** [docs/DISENO.md](docs/DISENO.md). Historia, poderes, letras de los mapas y quién hace qué en el código.
- **Diseño de niveles:** [docs/NIVELES.md](docs/NIVELES.md). Los mapas se escriben en `tools/levels/*.py`, que generan `levels/*.txt`.
- **Textos del cuento y orden de las etapas:** `js/story.js`.
- **Probar con bots:** en la consola del navegador, `await import('./tools/playtest.js')`, luego `PT.start()` y `PT.run('jo', 'jardin_1')`, o `await PT.fight('jo', 'pagina_jefe')` para un jefe. Recarga para volver al juego normal.
- **Bancos de prueba:** `tools/test-foes.html` (enemigos y jefes) y `tools/audio-test.html` (música y efectos).

Las fuentes de arte originales son grandes y se mantienen fuera del repositorio.

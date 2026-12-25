# Guía para diseñar niveles

Complementa `docs/DISENO.md` (letras, reglas, poderes). Los niveles se escriben como código Python con
`tools/levels/kit.py` en `tools/levels/<etapa>.py`, que genera `levels/<etapa>.txt`.

## Qué los hace entretenidos

1. **Una idea por nivel**, en cuatro tiempos: se enseña donde no se puede fallar, se practica con riesgo,
   se combina con algo ya conocido, y se remata con un momento grande justo antes de la meta.
2. **Ritmo:** alterna tensión y descanso. Una sorpresa cada ~60 casillas. Nunca 14 casillas planas y vacías.
3. **Verticalidad:** al menos tres veces por nivel se sube o se baja más de una pantalla (22 filas).
4. **Bifurcaciones:** camino alto (difícil, más gotas) y bajo (fácil) que se vuelven a juntar.
5. **El nivel responde:** bocetos que pintar, bloques que romper, chorros, rebotes en cadena, aviones
   de papel como puente. Que se juegue *con* el nivel, no *sobre* él.
6. **Curiosidad:** algo que se ve y no se alcanza todavía. Los secretos se insinúan con una gota suelta.
7. **La estrella** exige el poder del nieto de `#star`, y al verla se tiene que entender cuál.
8. **Páginas:** fácil (a la vista), media (hay que atreverse), difícil (secreta), todas posibles con los siete.
9. Los **enemigos son parte del recorrido**, no obstáculos sueltos: el que embiste junto a un muro, el avión
   sobre el hueco, el Tintero cuya tinta se devuelve. De 6 a 12 por nivel, de 3 o 4 tipos.

## Medidas

- Salto 6,7 de alto, ~9 de largo. Doble salto de Jo ~11 de alto. Olimpia planea ~45 casillas desde 15 de altura.
  Julieta flota ~10 casillas sin perder altura (en plano salta ~19); bajo un techo bajo gana a Olimpia.
- Camino principal: huecos de 3 a 6, subidas de 1 a 4, aterrizaje de 8. Difícil: huecos de 7 con ayuda.
- Rebote `B`: ~11 de alto, pegado al muro que ayuda a subir, o bajo una plataforma `=`.
- Chorro `u`: 3 de ancho; te deja flotando arriba. Pon la plataforma al lado del tope, no encima.
- Cometa `W`: ~15 filas sobre el techo del que se salta y ~8 casillas más allá del borde; lleva ~14 casillas y
  después se dirige ~8 más. Dos cometas a 14 de distancia se encadenan.
- `M`: 5 de ancho más el recorrido. `V`: 5 de ancho. Entre su tope y la plataforma de llegada, 0 a 1 casillas.
- Boceto `D`: se pinta desde ~7 casillas; ponlo a la altura de la mano (0 a 3 filas sobre los pies).
- Túnel de Baltazar: 2 filas de alto. Los demás necesitan 5.
- Bloque `Q`: 2x2, apoyado o tapando un pozo (Francisco lo rompe desde arriba, Pedro de lado).
- Mar: pasillos de 6 filas o más, sin gravedad fuerte; todo el mapa es agua, borde superior cerrado por el juego.
- Carrito: 14 casillas por segundo; salto de ~12 de largo; avisa con gotas lo que viene. Sin muros.
- Alto típico 34 a 44 filas. Largo 260 a 380.

## Comprobar

`PT.all('etapa')` en `tools/playtest.js`: los siete deben llegar con 0 caídas, y `{passive:true}` también debe llegar.
El bot juega como un niño chico: corre a la derecha y salta. Si se cae, cámbiale el nivel, no el bot.

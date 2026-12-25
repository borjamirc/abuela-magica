"""pagina_1 · La última página (estrella: Julieta). El examen final, sobre papel.

Idea: la hoja está en blanco y el camino lo pintas tú, corriendo.

 1. SE ENSEÑA   Puentes de bocetos con suelo debajo. Con el pincel apretado se corre y el puente va
                apareciendo bajo los pies. Una escalera pintada lleva a la página 1.
 2. SE PRACTICA La Goma cuida los bocetos (y sirve de trampolín a la repisa de gotas). Primer vacío de
                verdad, y otro con trazos que se borran.
 3. SE COMBINA  Plataformas de ritmo o puente de aviones; Sacapuntín contra el muro; chorro; cometa y
                una caída de 20 filas; papel que se rompe.
    LA NUBE     Un valle de Julieta, la recién llegada: un chorro sube hasta un techo de papel y al frente,
                a la misma altura, espera la estrella.
 4. SE REMATA   Nueve bocetos seguidos sobre el vacío con aviones cruzando, dos chorros, y la escalera
                a la meta, que también la dibujas tú.

Páginas: 1 en lo alto de la escalera pintada; 2 en la isla del puente de aviones; 3 debajo del puente
que se rompe: hay que dejarse caer, y un chorro devuelve arriba.
Estrella: el chorro aprieta contra el techo, así que nadie sale con altura de sobra ni importa cuándo se
apretó el salto: al salir, la nube flota las casillas que faltan. El que no llega cae 14 filas a un valle
sin peligro, al lado del chorro.
"""
from jardin_1 import Jardin


VALLE = 32          # casillas que ocupa
HUECO = 10          # del chorro al piso de la estrella. Saliendo del chorro, Julieta llega a 13; si suelta
                    # 100 ms antes, a 12. Jo, con el doble salto perfecto, a 9,3; Pedro embistiendo, a 7,8.


def valle(L):
    """El valle de la nube, de 236 a 236 + VALLE."""
    L.ground(236, 241, 29); L.tip(238, 25)                   # desde la loma se ve la estrella
    L.ground(241, 262, 35); L.ground(262, 268, 32)
    L.jet(244, 34, 17)                                       # termina justo bajo el techo
    x = 247 + HUECO
    L.block(242, x + 9, 15, 17)                              # techo de papel: 4 filas libres
    # Piso macizo (con una repisa, Jo entraría por abajo) y de una fila (Sara no tiene muro que trepar).
    L.block(x, x + 7, 21, 22, 'G'); L.block(x + 7, x + 9, 17, 22)
    L.at(x + 2, 19, 'Z'); L.drops(249, x, 19, 2)
    L.column(243, 33, 22); L.trail(249, 262, 4, below=23); L.put(258, 'T', 23)


def build_final(L, d):
    """Lo que sigue al valle, corrido `d` casillas."""
    L.ground(236 + d, 252 + d, 29); L.put(240 + d, 'T'); L.put(248 + d, 'N')
    L.ground(252 + d, 261 + d, 31); L.put(255 + d, 'S'); L.tip(259 + d)
    L.ground(261 + d, 272 + d, 30); L.put(267 + d, 'E')
    L.ground(272 + d, 286 + d, 28); L.put(278 + d, 'T')
    for i in range(9): L.sketch(286 + d + 4 * i, 28)
    # Tres aviones justo sobre la cabeza son el camino alto; el cuarto pasa a la altura de los ojos.
    for x in (294, 300, 306): L.at(x + d, 23, 'A')
    L.at(316 + d, 25, 'A')
    L.drops(288 + d, 322 + d, 26, 4); L.drops(292 + d, 310 + d, 15, 3)
    L.ground(322 + d, 332 + d, 28); L.jet(329 + d, 27, 8); L.rock(332 + d, 344 + d, 21)
    L.column(328 + d, 26, 20)
    L.jet(341 + d, 20, 9); L.ground(344 + d, 352 + d, 13); L.column(340 + d, 19, 12); L.put(346 + d, 'T')
    # Lo último que se hace en el libro es dibujar la escalera a la meta. Debajo, un bolsillo con premio
    # y un chorro contra el muro: quien se cae también llega, nadie se queda atrapado.
    L.ground(352 + d, 367 + d, 17); L.put(359 + d, 'h', 14); L.trail(354 + d, 363 + d, 3, below=14); L.jet(364 + d, 16, 10)
    for i, y in enumerate((13, 11, 9)):
        L.sketch(352 + d + 4 * i, y); L.at(354 + d + 4 * i, y - 2, 'm')
    L.ground(367 + d, 388 + d, 7); L.put(371 + d, 'T'); L.put(379 + d, 'K')


def build():
    L = Jardin(388 + VALLE, 52)

    # 1. ------------------------------------------------ la hoja en blanco
    L.ground(0, 10, 34); L.put(3, 'P'); L.put(1, 'T'); L.tip(6)
    L.ground(10, 38, 42); L.ground(34, 38, 38)
    L.sketch(10, 34); L.sketch(14, 34)
    L.ledge(18, 22, 34); L.tip(20, 30)
    for x in (22, 26, 30, 34): L.sketch(x, 34)
    L.drops(11, 38, 32, 3); L.trail(12, 32, 4, below=36); L.put(27, 'H', 36)
    L.sketch(24, 30); L.sketch(29, 27); L.ledge(34, 41, 24); L.put(38, 'X')
    L.at(26, 28, 'm'); L.at(31, 25, 'm')

    # 2. ------------------------------------------------ la Goma cuida los bocetos
    # Un escalón antes de la Goma: hay que saltar, y saltando se le cae encima. Rebota como resorte
    # y lanza unas 12 casillas, así que detrás siempre va una loma ancha, nunca el vacío.
    L.ground(38, 49, 34); L.ground(49, 60, 33); L.put(42, 'S'); L.put(45, 'T'); L.put(55, 'E'); L.tip(47)
    L.ledge(50, 58, 24); L.drops(50, 58, 23)
    L.ground(60, 74, 31); L.put(66, 'T')
    for x in (74, 78, 82, 86): L.sketch(x, 31)
    L.drops(75, 90, 29, 3)
    L.ground(90, 95, 31); L.ground(95, 98, 29); L.ground(98, 106, 26); L.put(92, 'T'); L.put(101, 'U'); L.tip(103)
    # Dos filas más alto que la otra orilla, que asoma con un lápiz: el impaciente que salta desde el
    # primer trazo, hasta parado, también llega.
    L.ledge(114, 118, 28)
    for x in (106, 110, 114): L.sketch(x, 26, True)
    L.drops(107, 118, 24, 3)

    # 3. ------------------------------------------------ ritmo, aviones, viento
    L.ground(118, 126, 28); L.put(120, 'S')
    L.beats(126, 28, 5); L.drops(128, 146, 26, 2)
    # Quien pierde el ritmo cae al renglón de abajo, y el chorro lo devuelve a la orilla.
    L.ledge(126, 143, 36); L.trail(128, 142, 6, below=30); L.jet(143, 51, 25)
    L.ledge(120, 125, 23); L.at(131, 20, 'A'); L.at(137, 20, 'A')
    for x in (129, 134, 139): L.at(x, 14, 'm')
    L.island(143, 151, 16); L.put(148, 'X')
    L.ground(146, 164, 28); L.put(149, 'T'); L.put(155, 'Y')
    L.jet(161, 27, 12); L.ground(164, 176, 17); L.put(167, 'S'); L.tip(172)
    L.kite(184, 2)
    for x, y in ((180, 10), (184, 12), (188, 11), (194, 10), (198, 14), (201, 19)): L.at(x, y, 'm')
    L.ground(190, 206, 30); L.put(193, 'T')
    L.ground(206, 220, 27); L.put(212, 'H'); L.put(217, 'S')
    L.crumble(220, 27, 3); L.drops(221, 236, 25, 3)
    L.at(228, 33, 'm'); L.ledge(224, 231, 36); L.put(226, 'X', 33)
    L.jet(233, 51, 24)

    valle(L)

    build_final(L, VALLE)
    return L


HINTS = [
    'Esta hoja no tiene camino. ¡Píntalo tú!',
    'Corre con el pincel apretado.',
    'La Goma borra todo. ¡Píntala tres veces!',
    'Estos trazos se borran. ¡Rápido!',
    '¡Salta y agárrate de la cometa!',
    '¡Julieta! Sube, aprieta el salto y flota.',
    'El último puente. ¡No sueltes el pincel!',
]

if __name__ == '__main__':
    build().save('pagina_1', 'La última página', star='julieta', hints=HINTS)

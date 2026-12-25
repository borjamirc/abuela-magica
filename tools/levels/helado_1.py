"""La laguna de vainilla (estrella: Jo).

Idea: EL HIELO TE LLEVA. Patinar es fácil; lo divertido es a dónde sales volando.

  1. Se enseña   (0-82)    Una poza donde no se cae nadie y un primer tobogán con labio. Debajo del
                           labio, para el que se devuelve, un escondite.
  2. Se practica (82-156)  La laguna: puente de barquillos que se quiebra (caer lleva a la cueva de
                           abajo, no al vacío), aviones por arriba, y la primera flecha: salto largo.
  3. Se combina  (156-239) Tobogán bajo tierra, por debajo de una farolita y por encima de las puntas,
                           hasta un chorro de aire frío que te dispara 24 filas hacia arriba. A la
                           izquierda del chorro: la cima escondida (página y, más arriba, la estrella).
  4. Remate      (239-fin) El gran tobogán: 30 filas de bajada y tres flechas. Quien salta en el primer
                           labio encuentra el camino de las nubes (página difícil).
"""
from kit import Level

L = Level(350, 50, floor=22)
SLOW, FAST = 11.25, 21.875                         # casillas por segundo: corriendo, con flecha


def ice(x0, x1, top, deep=3):
    """Hielo de `deep` filas sobre tierra."""
    L.ground(x0, x1, top); L.fill(x0, x1, top, top + deep, 'I')


def slope(x, top, steps, run=3):
    """Tobogán: baja una fila cada `run` casillas. Devuelve (x, top) del final."""
    for _ in range(steps):
        top += 1
        ice(x, x + run, top); x += run
    return x, top


def fly(x, top, v=FAST, up=32.5, start=0.0, end=1.0, every=0.085):
    """Gotas en la trayectoria real de un salto (up=0: sin saltar) desde el borde x, fila top."""
    t = start
    while t <= end:
        fall = 39.06 * t * t - up * t
        c, r = int(x + v * t), int(top + fall - 1.8)
        if 0 <= r < L.h and L.g[r][c] == '.' and L.g[r + 1][c] not in 'GRI=': L.g[r][c] = 'm'
        t += every


# --- 1. la poza -------------------------------------------------------------------------
L.ground(0, 13, 22)
slope(13, 22, 3)                                   # 13-22, hasta 25
ice(22, 33, 25)
L.ground(33, 39, 23); L.ground(39, 52, 21)
L.ledge(22, 27, 20); L.ledge(29, 34, 17); L.ledge(39, 47, 14)
L.put(4, 'P'); L.put(1, 'T'); L.put(50, 'T', 17)
L.tip(9)
L.trail(15, 33, 4, 21)
L.drops(23, 27, 19); L.drops(30, 34, 16); L.drops(39, 43, 13)
L.put(45, 'X')
L.put(46, 'H', 17)

slope(52, 21, 4)                                   # 52-64, hasta 25
ice(64, 67, 25)
ice(67, 82, 31)
L.carve(55, 67, 28, 31); L.fill(55, 67, 31, 33, 'I')   # escondite debajo del labio
L.put(56, 'h', 28); L.drops(58, 66, 29)
L.trail(53, 64, 4)
fly(67, 25, SLOW, end=0.95)

# --- 2. la laguna -------------------------------------------------------------------------
L.ground(82, 90, 31)
L.put(85, 'S'); L.put(80, 'T')
L.carve(73, 90, 37, 43); L.pit(90, 114)
ice(73, 114, 43)
L.block(94, 97, 34, 37, 'R'); L.block(103, 105, 34, 38, 'R')      # témpanos colgando
L.fill(93, 98, 33, 34, 'I'); L.fill(102, 106, 33, 34, 'I')
L.crumble(90, 31, 5)
L.ground(114, 130, 31)
L.jet(111, 42, 12)
L.put(74, 'h', 37); L.trail(76, 90, 3, 37); L.drops(92, 109, 41, 4)
L.column(112, 39, 32, 3)
L.at(99, 28, 'F')
L.ledge(87, 93, 26); L.at(100, 23, 'A'); L.ledge(107, 114, 21); L.ledge(97, 103, 16); L.ledge(120, 126, 19)
L.drops(88, 93, 25); L.drops(108, 114, 20); L.drops(98, 103, 15); L.drops(121, 126, 18)
L.put(125, 'Y', 22); L.put(117, 'T', 22)

L.ground(130, 135, 29); L.ground(135, 140, 27)
L.put(136, 'S')
slope(140, 27, 2, 4); L.put(144, '>')              # 140-148, hasta 29
ice(148, 152, 30)
L.pit(152, 156)
fly(152, 30, end=1.0)

# --- 3. la cueva azul y el chorro ------------------------------------------------------------
ice(156, 164, 36)
slope(164, 36, 8)                                  # 164-188, hasta 44
ice(188, 200, 44)
for i in range(8):                                 # el techo baja con el tobogán
    L.block(173 + 3 * i, 176 + 3 * i, 24, min(29 + i, 36), 'R')
L.block(173, 197, 24, 26, 'G')
L.carve(186, 197, 26, 33); L.block(186, 197, 33, 36, 'R')          # nido a mitad del chorro
L.drops(187, 194, 31); L.put(187, 'h', 26)
L.ground(200, 209, 21)
L.jet(197, 43, 23)
L.column(198, 41, 21, 4)
L.at(178, 37, 'F'); L.spikes(190, 192, 38)
L.trail(166, 187, 4, 33)
L.at(166, 26, 'A')

L.put(177, 'X', 20); L.put(191, 'T', 20); L.put(184, 'U', 20)
L.ledge(181, 187, 14); L.at(184, 11, 'Z')
L.column(182, 22, 16, 3)

# un pozo con rebote: el boceto se aprende donde caerse no cuesta nada
L.put(203, 'S')
L.ground(209, 217, 30); L.carve(209, 217, 0, 30)
L.sketch(209, 21); L.put(216, 'B')
L.drops(209, 214, 28); L.column(216, 27, 19, 3)
L.ground(217, 239, 21)
L.put(229, 'N'); L.put(222, 'T')
L.ledge(224, 229, 16); L.ledge(218, 223, 12); L.ledge(226, 232, 8)
L.drops(225, 229, 15); L.drops(219, 223, 11); L.drops(227, 232, 7)

# --- 4. el gran tobogán ------------------------------------------------------------------------
L.ground(239, 250, 8)
L.lift(234, 20, 12)
L.put(242, 'S'); L.tip(246)
slope(250, 8, 4); L.put(258, '>')                  # 250-262, hasta 12
ice(262, 265, 12)
ice(265, 271, 20)
L.carve(253, 265, 15, 20); L.fill(253, 265, 20, 22, 'I')           # otro escondite
L.put(254, 'h', 15); L.drops(256, 264, 18)
L.put(267, 'B', 13)                                # para volver a intentar el camino de arriba
fly(265, 12, up=0, end=0.45); fly(265, 12, start=0.08, end=0.7)
slope(271, 20, 6); L.put(285, '>')                 # 271-289, hasta 26
ice(289, 293, 26)
L.put(272, 'S', 12)
L.trail(274, 284, 3, 14)
L.pit(293, 299)
L.ledge(276, 288, 9); L.drops(280, 288, 8)
L.at(297, 10, 'A'); L.ledge(304, 313, 6); L.put(310, 'X'); L.drops(304, 309, 5)
fly(293, 26, end=0.95)
ice(299, 314, 34)
L.pit(314, 326)
for i in range(3): L.crumble(314 + 4 * i, 34 + i)
ice(326, 332, 37); L.put(327, '>', 30)
fly(332, 37, end=0.45)
L.ground(332, 350, 41)
L.rock(346, 350, 0)
L.put(344, 'K', 30)

L.save('helado_1', 'La laguna de vainilla', star='jo', hints=[
    'El helado resbala. ¡Déjate llevar!',
    '¡Afírmate! Este tobogán no tiene frenos.',
])
if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1: L.picture(sys.argv[1])

"""Cumbre de barquillo (estrella: Sara).

Idea: SUBIR. Cada piso de la montaña se gana con un aparato distinto, y a mitad de camino la montaña
te tira de vuelta para abajo.

  1. Se enseña   (0-60)    Un ascensor sin prisa (o barquillos en zigzag a la izquierda) y un rebote.
  2. Se practica (60-102)  La grieta: chorro de aire frío y ascensor; o, para valientes, cinco barquillos
                           en zigzag por las nubes. Arriba, la falsa cumbre.
  3. La vuelta   (102-200) ¡Avalancha! 35 filas de bajada: hielo, flecha, escalera de barquillos que se
                           cae detrás de uno, y otra flecha al vacío. Caerse solo cambia de camino.
  4. Remate      (200-fin) La torre: rebote, ascensor, goma y chorro, 43 filas hasta la cereza. La
                           chimenea de la estrella solo se sube saltando de muro en muro (Sara);
                           en su techo, la página difícil.
"""
from kit import Level

L = Level(270, 70, floor=62)
SLOW, FAST = 11.25, 21.875                         # casillas por segundo: corriendo, con flecha


def ice(x0, x1, top, deep=3, bottom=None):
    """Hielo de `deep` filas; debajo tierra, o aire si se da `bottom` (losa flotante)."""
    L.fill(x0, x1, top, bottom or L.h, 'G'); L.fill(x0, x1, top, top + deep, 'I')


def slope(x, top, steps, run=3):
    for _ in range(steps):
        top += 1
        ice(x, x + run, top); x += run
    return x, top


def fly(x, top, v=FAST, up=32.5, start=0.0, end=1.0, every=0.085):
    """Gotas en la trayectoria real de un salto (up=0: sin saltar) desde el borde x, fila top."""
    t = start
    while t <= end:
        c, r = int(x + v * t), int(top + 39.06 * t * t - up * t - 1.8)
        if 0 <= r < L.h and L.g[r][c] == '.' and L.g[r + 1][c] not in 'GRI=': L.g[r][c] = 'm'
        t += every


# --- 1. la falda --------------------------------------------------------------------------
L.ground(0, 26, 62)
L.ground(26, 46, 49); L.ground(46, 60, 39); L.fill(51, 58, 39, 41, 'I')
L.fill(26, 28, 51, 70, 'R'); L.fill(46, 48, 41, 49, 'R')
L.put(5, 'P'); L.put(2, 'T'); L.tip(13, 57)
L.lift(21, 61, 12); L.column(20, 58, 48, 4)
L.crumble(13, 58); L.crumble(7, 54); L.crumble(13, 50); L.ledge(4, 11, 46)
L.drops(14, 17, 57); L.drops(8, 11, 53); L.drops(14, 17, 49); L.drops(6, 11, 45); L.put(4, 'h', 44)
L.put(29, 'S'); L.put(32, 'T')
L.put(39, 'J', 45)
L.ledge(31, 38, 45); L.put(34, 'X'); L.drops(31, 33, 44); L.drops(36, 38, 44)
L.put(45, 'B', 40); L.column(45, 46, 37, 3)
L.at(54, 35, 'F'); L.trail(49, 60, 3, 36)

# --- 2. la grieta ---------------------------------------------------------------------------
L.ground(60, 84, 45); L.ground(84, 92, 31); L.ground(92, 102, 17)
L.fill(84, 86, 33, 45, 'R'); L.fill(92, 94, 19, 31, 'R')
L.put(62, 'S'); L.put(76, 'Y')
L.jet(81, 44, 14); L.column(82, 42, 30, 3)
for i, x in enumerate((70, 64, 70, 64, 70)):
    L.crumble(x, 41 - 4 * i); L.drops(x + 1, x + 3, 40 - 4 * i)
L.ledge(61, 68, 21); L.put(63, 'X'); L.drops(65, 68, 20)
L.ledge(72, 77, 18); L.ledge(81, 86, 16)           # por las nubes también se llega, y sin esperar
L.drops(73, 77, 17); L.drops(82, 86, 15)
L.at(77, 25, 'A')
L.lift(87, 30, 13); L.column(86, 28, 19, 4)
L.put(94, 'S'); L.put(97, 'T'); L.tip(99)

# --- 3. la avalancha ---------------------------------------------------------------------------
slope(102, 17, 8, 2)                               # 102-118, hasta 25
L.put(113, '>')
ice(118, 121, 25)
L.trail(103, 112, 3)
fly(121, 25, end=0.95)
for i in range(8): L.crumble(125 + 4 * i, 30 + i // 2)
ice(121, 127, 41)                                  # el camino de abajo
slope(127, 41, 4, 7)                               # 127-155, hasta 45
L.ground(155, 159, 45)
L.put(156, 'S', 40)
L.trail(124, 154, 4, 36)
L.at(135, 38, 'F'); L.at(147, 39, 'F')
ice(157, 167, 34, 2, 37); L.put(163, '>'); L.block(159, 165, 37, 38, 'R')
ice(162, 170, 47)
slope(170, 47, 4)                                  # 170-182, hasta 51
ice(182, 189, 51); L.ground(189, 200, 51)
fly(167, 34, up=0, start=0.05, end=0.6); fly(167, 34, end=0.95)
L.put(192, 'S', 45); L.put(196, 'T', 45)

# --- 4. la torre ---------------------------------------------------------------------------------
L.ground(200, 217, 41); L.ground(217, 236, 28); L.ground(236, 248, 17); L.ground(248, 270, 9)
L.fill(200, 202, 43, 51, 'R'); L.fill(217, 219, 30, 41, 'R'); L.fill(236, 238, 19, 28, 'R')
L.put(199, 'B', 45); L.column(199, 48, 39, 3)
L.block(205, 211, 20, 36, 'R'); L.carve(206, 210, 22, 36)           # la chimenea de Sara
L.at(208, 23, 'Z')
for i, r in enumerate(range(38, 24, -3)): L.at(206 if i % 2 else 209, r, 'm')
L.lift(212, 40, 12); L.column(211, 38, 28, 4)
for i, x in enumerate((201, 195, 201, 195, 201)):  # por fuera, en zigzag, hasta el techo de la chimenea
    L.crumble(x, 37 - 4 * i - (i > 3)); L.drops(x + 1, x + 3, 36 - 4 * i - (i > 3))
L.crumble(219, 24); L.crumble(213, 21); L.drops(220, 223, 23)
L.put(207, 'X', 15); L.put(210, 'm', 15)
L.carve(223, 232, 28, 29); L.put(228, 'E')              # la goma vive en su batea
L.jet(233, 27, 11); L.column(234, 25, 15, 3)
L.put(239, 'S')
L.at(243, 12, 'A')
L.put(247, 'B', 10); L.column(247, 14, 6, 3)
L.put(259, 'K'); L.put(253, 'T'); L.put(266, 'T')
L.trail(250, 253, 2); L.trail(254, 258, 2)

L.save('helado_2', 'Cumbre de barquillo', star='sara', hints=[
    'Súbete al ascensor. ¡La cereza está arriba de todo!',
    '¡Avalancha! Corre y no mires para atrás.',
])
if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1: L.picture(sys.argv[1])

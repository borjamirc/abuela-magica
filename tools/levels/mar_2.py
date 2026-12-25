"""El barco de papel (estrella: Baltazar). Todo es agua.

Idea: EXPLORAR UN BARCO HUNDIDO por dentro. Tres cubiertas unidas por escotillas; las corrientes te
cambian de piso y casi siempre hay dos maneras de seguir.

  1. Se enseña   (0-112)   Se rodea el casco y se entra por la proa (o por arriba, por la cubierta al
                           aire libre). Primera cubierta: cajas, una lámpara y una escotilla.
  2. Se practica (108-206) Piso de en medio: la corriente te sube a la cubierta alta (flechas), o te
                           dejas caer por la escotilla a la bodega.
  3. Se combina  (80-206)  La bodega inundada: puntas en el piso, bocetos que las tapan, mamparos para
                           esquivar por arriba y por abajo, y una corriente que te devuelve arriba.
  4. Remate      (206-fin) El mástil: dos chorros encadenados, 40 filas hasta salir por la punta.

La página difícil está debajo de la popa: al salir del mástil hay que dar la vuelta y bajar.
La estrella está en el camarote cerrado del piso de en medio. Se entra gateando por debajo del chorro,
por un pasadizo de dos filas: solo Baltazar.
"""
import math
from kit import Level

L = Level(294, 50, floor=45)


def path(points, step=2):
    """Gotas por una curva suave que pasa por los puntos (x, fila)."""
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        for x in range(x0, x1, step):
            t = (x - x0) / (x1 - x0)
            r = round(y0 + (y1 - y0) * (1 - math.cos(math.pi * t)) / 2)
            if L.g[r][x] == '.': L.g[r][x] = 'm'


def ring(cx, cy, r, n=8):
    for i in range(n):
        x, y = round(cx + r * math.cos(2 * math.pi * i / n)), round(cy + r * 0.8 * math.sin(2 * math.pi * i / n))
        if L.g[y][x] == '.': L.g[y][x] = 'm'


# --- el casco: proa que vuela sobre la arena, popa, y la vela de papel ----------------------------
L.ground(0, 294, 45)
for x, top in ((44, 41), (48, 38), (53, 35), (57, 31), (61, 27)): L.ground(x, 80, top)   # la duna donde encalló
for r in range(15, 45):
    L.fill(round(56 + (r - 15) * 0.7), round(252 - (r - 15) * 0.45), r, r + 1, 'R')
for r in range(2, 15):
    L.fill(207, round(252 - (14 - r) * 0.75), r, r + 1, 'R')         # la vela, recta por delante
L.fill(207, 232, 0, 2, 'R')
L.fill(56, 60, 12, 15, 'R')                                         # la punta doblada de la proa

# --- las salas y escotillas, de proa a popa --------------------------------------------------------
L.carve(50, 113, 18, 25)   # cubierta alta, primera parte
L.carve(108, 113, 25, 27)   # escotilla al piso de en medio
L.carve(84, 88, 15, 18)
L.carve(202, 207, 15, 18)
L.carve(76, 150, 27, 34)
L.carve(118, 122, 34, 36)   # escotilla a la bodega
L.carve(147, 150, 25, 27)
L.carve(114, 207, 18, 25)   # cubierta alta, segunda parte
L.carve(203, 207, 25, 27)
L.carve(157, 177, 27, 34)
L.tunnel(150, 157, 34)
L.tunnel(177, 188, 34)
L.carve(80, 204, 36, 44)
L.carve(201, 204, 34, 36)
L.carve(188, 220, 27, 34)   # segundo piso, popa
L.carve(216, 220, 34, 36)
L.carve(206, 233, 36, 44)   # el pie del mástil
L.carve(230, 233, 17, 36)
L.carve(224, 242, 17, 24)   # la gavia
L.carve(239, 242, 3, 17)
L.carve(242, 262, 2, 9)

# --- 1. la proa ---------------------------------------------------------------------------------------
L.ground(0, 6, 30); L.ground(6, 9, 38)
L.put(12, 'P'); L.put(3, 'T'); L.put(20, 'T'); L.tip(17)
L.ground(24, 31, 37); L.ground(26, 30, 32); L.put(35, 'T'); L.put(50, 'T', 30)
L.block(40, 46, 18, 20, 'R'); L.put(43, 'h', 10); L.drops(40, 43, 17); L.drops(44, 46, 17)
L.at(38, 34, 'O')
path([(15, 41), (28, 29), (42, 28), (55, 22), (64, 21)])

L.put(70, 'S', 18)
L.block(80, 84, 22, 25, 'R'); L.block(88, 90, 18, 20, 'R'); L.block(96, 101, 23, 25, 'R')
L.put(98, 'X', 20); L.at(90, 22, 'O')
L.drops(74, 79, 22); L.drops(80, 84, 20); L.drops(103, 108, 22)
L.column(110, 32, 23, 3)

# la cubierta al aire libre: otra manera de llegar
path([(62, 11), (80, 7), (100, 11), (120, 5), (140, 11), (160, 6), (180, 10), (200, 8)], 3)
L.block(107, 115, 9, 15, 'R'); L.put(111, 'N', 5)
L.block(148, 156, 11, 15, 'R'); L.block(150, 154, 9, 11, 'R'); L.put(152, 'h', 3)
for x, r in ((96, 5), (130, 11), (168, 11), (186, 5)): L.at(x, r, 'O')
L.put(134, '>', 8); L.put(172, '>', 8); L.drops(203, 206, 12)

# --- 2. el piso de en medio y la cubierta alta ------------------------------------------------------------
L.trail(80, 104, 4, 27); L.put(78, 'h', 27); L.at(94, 30, 'O')
L.block(127, 131, 32, 34, 'R'); L.block(137, 139, 27, 29, 'R')
L.drops(113, 118, 31); L.drops(127, 131, 30); L.drops(133, 137, 32)
L.jet(147, 31, 11); L.column(148, 30, 20, 3)
L.block(126, 132, 23, 25, 'R'); L.trail(116, 126, 3, 18)
for x in (154, 166, 178): L.put(x, '>', 18)
L.block(160, 163, 18, 20, 'R'); L.block(172, 175, 18, 20, 'R')
L.drops(156, 160, 23); L.drops(168, 172, 23); L.drops(180, 186, 23)
L.at(192, 21, 'O')
L.column(204, 32, 20, 3)

# el camarote de la estrella: pasadizos de dos filas a los dos lados
L.at(167, 29, 'Z'); ring(167, 30, 4, 8); L.put(160, 'T', 27); L.put(174, 'T', 27)
L.drops(151, 157, 33, 3)

# --- 3. la bodega ---------------------------------------------------------------------------------------------
L.put(84, 'X', 37); L.trail(88, 116, 5, 37); L.at(100, 40, 'O'); L.spikes(92, 97, 37); L.spikes(104, 109, 37)
L.column(120, 42, 34, 3)
L.spikes(126, 142, 37)
for x in (126, 130, 134, 138): L.sketch(x, 41)
L.drops(128, 142, 39)
L.put(147, 'S', 37)
L.block(153, 156, 36, 40, 'R'); L.block(162, 165, 40, 44, 'R'); L.block(171, 174, 36, 40, 'R')
path([(149, 41), (154, 42), (163, 38), (172, 42), (182, 40), (196, 41)])
L.put(181, 'N', 37); L.at(168, 38, 'O'); L.at(190, 39, 'O')
L.jet(201, 43, 14); L.column(202, 41, 31, 3)

ring(191, 31, 2, 6); L.at(195, 30, 'O'); L.drops(195, 201, 32, 3)          # tesoro al fondo del piso
L.drops(208, 215, 31)
L.column(217, 41, 33, 3)

# --- 4. el mástil ------------------------------------------------------------------------------------------------
L.put(212, 'S', 37); L.tip(222, 39)
L.jet(230, 43, 21); L.column(231, 41, 24, 3)
L.put(224, 'h', 18); L.drops(225, 230, 21); L.drops(234, 239, 20)
L.jet(239, 23, 18); L.column(240, 21, 6, 3)
L.put(244, '>', 4)
path([(247, 6), (254, 10), (262, 22), (270, 17), (280, 25)])
L.ledge(258, 262, 25); L.put(259, '>', 20)                             # el último empujón
L.ground(266, 294, 39); L.ground(272, 294, 34); L.ground(276, 294, 28); L.fill(276, 278, 30, 45, 'R'); L.rock(289, 294, 0)
L.put(286, 'K', 20); L.put(279, 'T', 20)
L.at(266, 11, 'O')
# debajo de la popa, a tu espalda: la página más escondida
L.block(250, 253, 37, 45, 'R'); L.spikes(254, 259, 38); L.at(256, 33, 'O')
L.put(245, 'X', 36); L.at(259, 29, 'm'); L.at(255, 30, 'm'); L.at(251, 33, 'm'); L.at(248, 36, 'm'); L.at(246, 40, 'm')

L.save('mar_2', 'El barco de papel', star='baltazar', mode='swim', hints=[
    '¡Un barco de papel gigante! Entra por la proa.',
    '¡El mástil! La corriente te lleva hasta arriba.',
])
if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1: L.picture(sys.argv[1])

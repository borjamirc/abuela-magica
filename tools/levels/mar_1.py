"""Brazadas de color (estrella: Pedro). Todo es agua.

Idea: APRENDER A NADAR y después dejar que las corrientes naden por ti. Las gotas dibujan la brazada.

  1. Se enseña   (0-62)    Una ola de gotas: por encima del coral, por debajo del que cuelga.
  2. Se practica (62-134)  El arrecife: túnel de arriba (flechas, rápido) o de abajo (un chorro que te
                           mete en una cámara secreta y otro que te saca). Al fondo, detrás de los
                           bloques agrietados, se ve la estrella: la abre la embestida de Pedro.
  3. Se combina  (134-226) El gran salón: abierto por todos lados, un cardumen de clips, tesoros en
                           las esquinas y una cueva debajo de la entrada.
  4. Remate      (226-fin) La gran corriente: flechas por el fondo, 30 filas de chorro hacia arriba y
                           una montaña rusa de gotas y surtidores hasta la meta.
"""
import math
from kit import Level

L = Level(334, 44, floor=38)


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


# --- 1. la ola ------------------------------------------------------------------------
L.ground(0, 64, 37)
L.ground(20, 30, 31); L.ground(22, 28, 25)
L.block(38, 45, 9, 21, 'R'); L.block(36, 47, 8, 11, 'R')            # también se pasa por arriba
L.ground(37, 47, 35); L.ground(56, 62, 34)
L.block(50, 58, 20, 22, 'R'); L.put(55, 'X', 12)
L.put(5, 'P'); L.put(2, 'T'); L.put(15, 'T'); L.put(33, 'T', 30); L.put(52, 'T', 30)
L.tip(10); L.tip(33, 13)
path([(8, 33), (25, 20), (41, 27), (51, 17)])
ring(41, 4, 3, 6); L.at(41, 4, 'h')

# --- 2. el arrecife ----------------------------------------------------------------------
L.fill(64, 134, 0, 44, 'G')
L.carve(64, 71, 9, 38)                              # el vestíbulo: ¿arriba o abajo?
L.put(66, 'S', 20)
L.carve(71, 104, 9, 17)                             # túnel de arriba
L.carve(71, 103, 30, 38)                            # túnel de abajo
L.block(76, 79, 9, 11, 'R'); L.block(88, 91, 9, 11, 'R')
for x in (74, 83, 92): L.put(x, '>', 12)
L.drops(77, 82, 15); L.drops(86, 91, 15); L.drops(95, 99, 15)
L.carve(80, 94, 19, 26); L.carve(83, 86, 26, 30); L.carve(90, 94, 26, 30)   # la cámara
L.jet(83, 37, 14); L.column(84, 36, 25, 3)
L.drops(87, 93, 21); L.drops(88, 93, 23); L.put(81, 'h', 20)
L.trail(72, 82, 3, 31); L.drops(91, 93, 28)
L.spikes(87, 90, 31)
L.carve(100, 103, 17, 30); L.jet(100, 37, 24); L.column(101, 35, 13, 4)
L.carve(105, 115, 30, 38); L.carve(103, 105, 34, 38)
L.cracked(103, 34); L.cracked(103, 36)              # solo dos: con más, Baltazar se atora en las juntas
L.at(110, 34, 'Z'); ring(110, 34, 3, 6)
L.carve(104, 114, 9, 17); L.carve(114, 134, 12, 23)
L.at(110, 13, 'O'); path([(103, 14), (112, 14), (124, 19), (133, 18)], 3)
L.put(126, 'S', 13); L.put(120, 'T', 13)

# --- 3. el gran salón -------------------------------------------------------------------------
L.ground(134, 228, 40)
L.carve(118, 134, 29, 38); L.fill(134, 140, 38, 40, 'G')          # la cueva debajo de la entrada
L.put(121, 'X', 30); L.at(128, 33, 'O'); L.drops(130, 142, 35, 3)
L.block(147, 154, 27, 30, 'R'); L.block(149, 152, 30, 32, 'R')
L.block(160, 165, 8, 10, 'R'); L.ledge(168, 171, 22); L.put(169, '>', 17)
L.block(174, 184, 34, 44, 'G'); L.put(179, 'N', 28); L.put(176, 'T', 28)
L.block(188, 195, 16, 19, 'R')
L.block(198, 204, 0, 8, 'R'); L.block(200, 202, 8, 12, 'R')
L.block(206, 214, 28, 31, 'R'); L.put(210, 'T', 20)
for x, r in ((157, 16), (157, 34), (172, 11), (172, 28), (186, 24), (199, 21), (199, 35)): L.at(x, r, 'O')
path([(136, 17), (148, 23), (160, 25), (168, 20)])
path([(172, 20), (184, 21), (196, 25), (206, 22), (220, 32)])
ring(151, 6, 4); L.at(151, 6, 'h')                                  # tesoros en las esquinas
for dx, dy in ((0, 0), (2, -2), (4, -3), (6, -3), (8, -2), (10, 0), (8, 2), (6, 3), (4, 3), (2, 2), (12, -2), (13, -4), (13, 4), (12, 2), (13, 0)):
    L.at(208 + dx, 9 + dy, 'm')                                   # un pez dibujado con gotas
L.at(211, 8, 'h')
L.drops(186, 196, 38)

# --- 4. la gran corriente ----------------------------------------------------------------------------
L.fill(228, 264, 0, 44, 'G')
L.put(222, 'S', 32); L.tip(221, 16); L.column(226, 38, 14, 4)
L.carve(228, 236, 30, 39); L.carve(236, 260, 31, 39)
for x in (231, 239, 247): L.put(x, '>', 32)
L.drops(233, 238, 36); L.drops(241, 246, 36); L.drops(249, 254, 36)
L.carve(257, 260, 4, 39); L.jet(257, 38, 28); L.column(258, 36, 10, 3)
L.carve(245, 258, 17, 25); L.put(247, 'X', 18); L.drops(250, 257, 22)     # nicho a la izquierda
L.carve(260, 264, 4, 14)
L.put(262, '>', 5)
L.ground(264, 334, 40)
L.jet(275, 39, 13); L.jet(289, 39, 18); L.jet(304, 39, 26)
path([(264, 11), (270, 14), (276, 25), (283, 30), (290, 20), (298, 27), (305, 12), (316, 9)])
L.at(283, 14, 'O'); L.at(297, 17, 'O'); L.at(282, 36, 'O')
L.block(266, 271, 24, 27, 'R'); L.block(280, 283, 0, 7, 'R'); L.block(295, 299, 0, 10, 'R'); L.spikes(294, 300, 34)
L.ground(310, 334, 20); L.fill(310, 312, 22, 40, 'R'); L.rock(327, 334, 0)
L.put(322, 'K', 12); L.put(315, 'T', 12)

L.save('mar_1', 'Brazadas de color', star='pedro', mode='swim', hints=[
    'Saltar es dar una brazada. ¡Sigue las gotas!',
    'Para bajar, suelta el botón y déjate hundir.',
    'Abajo hay una corriente... ¡y es rapidísima!',
])
if __name__ == '__main__':
    import sys
    if len(sys.argv) > 1: L.picture(sys.argv[1])

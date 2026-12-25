"""Tejados 1 · Cometas y tejados.  Idea: cruzar las calles colgado de la cola de un volantín.

1. EL PRIMER VUELO (0-64)     un volantín sobre un techo bajo: soltarse o no agarrarlo da lo mismo.
2. LA CALLE (64-120)          dos volantines seguidos sobre una calle de verdad. Abajo se pasea y hay parlante para
                              volver a subir; soltarse antes (saltar) deja en un balcón secreto (página).
3. LA PERSECUCIÓN (120-221)   azoteas con vacíos cortos, chimeneas que aturden al sacapuntín y, por arriba,
                              cordeles de ropa en escalera y un avión de papel (página). Al final, un pozo entre dos
                              paredes: la estrella de quien rebota en los muros.
   EL PATIO DE LA ROPA (221-267)  respiro: se baja por los cordeles y se sube con el vapor.
4. EL CIELO (267-383)         cuatro volantines en fila, cada uno más alto, hasta la torre. Abajo, la feria y la
                              escalera de incendios. Un salto larguísimo a la meta.
"""
from kit import Level

L = Level(383, 46, floor=40)


def swing(kx, ky):
    """Volantín con gotas en su recorrido: el fondo del balanceo y la salida."""
    L.kite(kx, ky)
    for dx, dy in ((-3, 11), (0, 11), (3, 10), (6, 8), (8, 6)):
        if L.g[ky + dy][kx + dx] == '.': L.at(kx + dx, ky + dy, 'm')


# --- 1. El primer vuelo -------------------------------------------------------------
L.ground(0, 24, 30); L.put(4, 'P'); L.put(9, 'T'); L.tip(17); L.arc(20, 29, 26, 24, 1)
L.rock(24, 42, 34); swing(32, 17); L.put(37, 'T')
L.ground(42, 64, 30); L.ledge(49, 58, 25); L.put(54, 'X', 20); L.drops(50, 53, 24, 2)
L.block(44, 46, 27, 30); L.put(61, 'S')

# --- 2. La calle: dos seguidos ----------------------------------------------------------
L.ground(64, 100); swing(72, 16); swing(87, 15)
L.ledge(78, 85, 33); L.put(82, 'X', 28); L.at(77, 28, 'm'); L.at(79, 30, 'm')
L.put(67, 'T', 35); L.rock(72, 77, 37); L.put(83, 'Y', 36); L.drops(68, 72, 39); L.drops(78, 92, 39, 3)
L.rock(93, 100, 38); L.at(98, 37, 'B'); L.column(98, 34, 27)
L.rock(100, 120, 28); L.put(103, 'S')

# --- 3. La persecución --------------------------------------------------------------------
L.put(109, 'Y'); L.block(112, 114, 24, 28); L.drops(110, 117, 21, 2)
L.at(122, 33, 'A'); L.arc(118, 26, 126, 25, 4)
L.ground(125, 152, 27); L.put(130, 'J'); L.put(138, 'T'); L.drops(133, 148, 26, 4)
L.at(154, 32, 'A'); L.arc(150, 25, 157, 23, 4)
L.rock(157, 176, 25); L.block(163, 165, 21, 25); L.put(168, 'Y'); L.drops(161, 168, 18, 3)
L.rock(176, 181, 32); L.at(178, 31, 'm'); L.arc(175, 23, 181, 25, 3)          # callejón: aquí caerse no duele
L.ground(181, 221, 27); L.put(185, 'S'); L.put(193, 'H'); L.block(199, 201, 23, 27); L.tip(204, 23)
# por arriba: tres cordeles en escalera y un salto largo. El avión vuela bien abajo del cordel (la mascota
# espanta a los que rondan cerca de un niño quieto) y es la red: quien se queda corto rebota y llega igual.
L.ledge(127, 135, 21); L.drops(128, 135, 19, 2)
L.ledge(139, 146, 17); L.drops(140, 146, 15, 2)
L.ledge(149, 156, 13); L.drops(150, 156, 11, 2)
L.at(158, 17, 'A'); L.arc(156, 10, 162, 8, 2)
L.ledge(162, 171, 10); L.put(167, 'X', 2); L.drops(163, 166, 9, 2); L.drops(169, 171, 9, 2); L.arc(172, 10, 186, 22, 3)
# el pozo de las dos paredes
L.block(207, 211, 3, 22); L.block(217, 221, 3, 22); L.block(207, 221, 1, 3)
L.at(214, 5, 'Z'); L.column(214, 19, 8, 3)

# --- El patio de la ropa: bajar por los cordeles, subir con el vapor ---------------------------
L.rock(221, 229, 29); L.put(225, 'S'); L.arc(228, 27, 234, 31, 1)
L.ground(229, 267)
L.ledge(232, 241, 33); L.drops(233, 241, 31, 2); L.ledge(245, 254, 29); L.drops(246, 254, 27, 2)
L.put(252, 'N', 25); L.put(234, 'T', 35); L.put(243, 'H', 35); L.drops(237, 254, 39, 3)
L.rock(254, 259, 37); L.jet(264, 39, 13); L.column(265, 36, 27, 3)

# --- 4. El cielo ------------------------------------------------------------------------------
L.rock(267, 277, 27); L.put(270, 'S'); L.tip(273)
L.ground(277, 339)
for kx, ky in ((285, 14), (300, 11), (315, 8), (330, 7)): swing(kx, ky)
L.put(281, 'T', 35); L.rock(289, 295, 37); L.put(299, 'H', 36); L.ledge(301, 309, 35); L.drops(302, 309, 33, 2)
L.rock(311, 319, 37); L.put(316, 'J', 33); L.put(323, 'T', 35); L.drops(283, 289, 39); L.drops(319, 331, 39, 3); L.put(306, 'h', 30)
for i, row in enumerate((36, 32, 28, 24, 20)): L.ledge(332 - i % 2, 339, row); L.at(335, row - 1, 'm')
L.rock(339, 355, 18); L.put(344, 'S'); L.put(350, 'T'); L.drops(346, 355, 16, 3)
L.arc(356, 17, 365, 30, 3)
L.ground(355, 383, 34); L.put(376, 'K'); L.block(366, 368, 31, 34); L.block(368, 371, 32, 34); L.drops(366, 371, 29, 2); L.put(358, 'T', 30)

if __name__ == '__main__':
    L.save('tejados_1', 'Cometas y tejados', star='sara', hints=[
        '¡Salta cerca del volantín y te agarras solo!',
        'Dos paredes juntas... Sara sube rebotando.',
        '¡Cuatro volantines! Salta y deja que te lleven.'])

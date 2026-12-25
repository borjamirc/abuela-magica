"""Ciudad 1 · Paseo musical.  Idea: el suelo toca una canción (rosado = 1, celeste = 2).

1. AFINAR (0-52)      un piano hundido a ras de suelo: si la tecla se apaga caes cuatro escalones, nada más.
                      Una escalera de luz sube a la primera página, a la vista.
2. ESTRIBILLO (52-160) calle con sacapuntín y parlante, o escalera de luz por arriba. Se juntan en una azotea y
                      ahí la música cruza el vacío de verdad... con aviones debajo que te devuelven.
3. VARIACIÓN (160-262) parlantes que lanzan a través de las teclas; carril alto de un solo color (se apaga entero:
                      hay que correrlo de un tirón) sobre el carril bajo. Una tecla en el piso es una trampilla.
4. CONCIERTO (262-385) la gran escalera de luz, un ascensor que perdona, la torre y un salto larguísimo a la plaza.
                      Quien planea sigue las gotas hasta la estrella.
"""
from kit import Level

L = Level(386, 44, floor=37)


def light(x, row, n, dx, dy, first=1, drops=True):
    """Escalera de luz: n teclas que alternan color; cada una dx a la derecha y dy más arriba."""
    for i in range(n):
        L.beat(x + dx * i, row - dy * i, first if i % 2 == 0 else 3 - first)
        if drops: L.drops(x + dx * i + 1, x + dx * i + 4, row - dy * i - 2, 2)


def floor(x0, x1, row, step=3):
    """Gotas a ras de piso (`row` = fila del piso), saltándose lo que ya está ocupado."""
    L.drops(x0, x1, row - 1, step)


def equalizer(x, base, heights, w=3):
    """Edificios como barras de un ecualizador, con una gota sobre las más altas."""
    for i, h in enumerate(heights):
        L.block(x + i * w, x + (i + 1) * w, base - h, base)
        if h > 2: L.drops(x + i * w + w // 2, x + i * w + w // 2 + 1, base - h - 2)


def speaker(x, row, top):
    """Parlante apoyado en `row` (fila del piso) con gotas que suben hasta `top`."""
    L.at(x, row - 1, 'B'); L.column(x, row - 4, top, 2)


# --- 1. Afinar -------------------------------------------------------------------
L.ground(0, 14); L.put(4, 'P'); L.put(9, 'T')
L.rock(14, 19, 35); L.rock(19, 27, 33); L.drops(14, 19, 33); L.tip(22)
L.ground(27, 47, 37)
L.beats(27, 33, 5); L.drops(28, 47, 31, 3)
L.put(31, 'T', 34); floor(34, 46, 37, 4)
L.rock(47, 56, 33)
light(51, 30, 2, 5, 3, 2)
L.ledge(61, 69, 25); L.put(65, 'X', 20)

# --- 2. Estribillo: calle y escalera de luz ------------------------------------------
L.ground(56, 100); L.put(59, 'T', 30); L.put(69, 'Y', 30); floor(62, 74, 37)
equalizer(74, 37, [2, 4, 6, 3, 1])
L.put(92, 'H', 30); L.tip(94, 32)
light(71, 23, 3, 5, 2, 1)
L.ledge(86, 94, 17); L.put(90, 'h', 12); L.drops(87, 94, 15, 2)
L.arc(95, 17, 102, 24, 3)
speaker(98, 37, 25)
L.rock(100, 111, 27); L.put(104, 'S')
L.rock(111, 117, 25)

# Puente sobre los bastidores (caer no castiga: abajo hay otro parlante)...
L.rock(117, 133, 34); L.beats(117, 25, 4); L.drops(118, 133, 23, 3); L.at(124, 30, 'A')
speaker(131, 34, 27); floor(119, 129, 34)
# ...y el primer vacío, con teclas altas para quien quiera más
L.rock(133, 141, 25); L.put(136, 'T'); L.pit(141, 147); L.arc(140, 23, 147, 20, 3)
light(139, 21, 2, 5, 2, 1)
L.ledge(149, 158, 16); L.put(156, 'N', 10); L.drops(150, 155, 14, 2)
L.rock(147, 160, 22); L.put(150, 'S', 18)

# --- 3. Variación: parlantes ----------------------------------------------------------
L.ground(160, 262, 33); L.arc(160, 21, 166, 30, 2)
speaker(169, 33, 23); L.beat(167, 23, 1)
light(173, 21, 1, 0, 0, 2)
L.ledge(179, 189, 19); speaker(186, 19, 9); L.drops(180, 184, 17, 2)
L.ledge(190, 199, 9); L.put(195, 'X', 2)
L.put(178, 'T', 25); L.put(185, 'E', 25); floor(173, 184, 33)
equalizer(191, 33, [2, 4, 6, 5, 3])
L.put(210, 'S', 25)

# Carril alto: de un solo color.  Carril bajo: la calle y su trampilla.
L.arc(200, 9, 206, 17, 1)
L.ledge(204, 211, 19); L.beats(211, 19, 1); L.beat(215, 19, 1); L.beat(219, 19, 1); L.drops(212, 223, 17, 2)
L.ledge(223, 230, 19); L.drops(224, 230, 17, 2)
L.beat(230, 21, 2); L.beat(234, 21, 2); L.beat(238, 21, 2); L.drops(231, 242, 19, 2)
L.ledge(242, 250, 21); L.put(246, 'N', 15)
L.arc(251, 21, 259, 26, 2)

L.carve(214, 244, 35, 42); L.carve(228, 232, 33, 35); L.beat(228, 33, 1)
L.at(230, 36, 'm'); L.put(217, 'X', 36); floor(220, 238, 42)
L.carve(240, 244, 33, 35); L.ledge(240, 244, 33); speaker(242, 42, 34)
equalizer(222, 33, [2, 3], 2); equalizer(234, 33, [1, 3, 2], 2)
L.put(218, 'H', 30); L.put(248, 'T', 30); L.put(252, 'Y', 30); floor(214, 226, 33)

# --- 4. Concierto -----------------------------------------------------------------------
L.rock(258, 266, 30); L.rock(266, 281, 27); L.put(269, 'S'); L.tip(275)
L.ground(281, 304, 38); L.put(286, 'T', 30); L.put(289, 'H', 30); floor(284, 298, 38, 4)
light(282, 25, 3, 5, 2, 1)
L.carve(299, 304, 38, 39); L.lift(299, 38, 20); L.at(296, 16, 'A')
L.rock(304, 312, 19); L.drops(305, 312, 17, 2)
L.rock(312, 321, 23); speaker(319, 23, 13); L.drops(313, 317, 21, 2)
light(313, 17, 2, 4, 2, 2)
L.rock(321, 332, 12); L.put(324, 'T'); L.tip(328); L.drops(322, 332, 10, 3)

# La bajada y la plaza
L.ground(332, 386, 37)
# Trayectoria medida del planeo de Olimpia: baja 0,45 filas por casilla.
for i in range(6): L.at(337 + 5 * i, round(5.2 + 2.26 * i), 'm')
L.at(367, 18, 'Z')
L.arc(332, 11, 338, 22, 2)
L.ledge(336, 342, 24); L.drops(337, 342, 22, 2)
equalizer(343, 37, [1, 3, 5, 4, 2]); L.arc(343, 23, 349, 29, 1)
L.beat(359, 34, 1); L.beat(364, 33, 2); L.beat(369, 34, 1); L.drops(360, 373, 31, 3)
L.put(362, 'T', 35); L.put(367, 'H', 35); L.put(379, 'K')

if __name__ == '__main__':
    L.save('ciudad_1', 'Paseo musical', star='olimpia', hints=[
        'Rosado y celeste se turnan. ¡Espera el tuyo y cruza!',
        'Los parlantes te lanzan. ¡Sube con la música!',
        '¡El gran concierto! Si te caes, hay ascensor.',
        'Desde aquí Olimpia planea lejísimos. ¡Sigue las gotas!'])

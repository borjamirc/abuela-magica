"""La siesta del hipopótamo · estrella de Baltazar.

UNA IDEA: el hipopótamo dormido es un trampolín (sube 9 filas; en cadena, uno cada 11 casillas).
Junto a un muro va 2 casillas antes: así también lo pisa quien ya está pegado al muro.

  1. Se enseña   (0-50)     un muro que nadie salta, un hipopótamo al lado. Nada que temer.
  2. Se practica (50-86)    tres hipopótamos en fila: sin soltar la flecha se encadenan solos,
                            por terrazas que bajan, la segunda vez sobre un pozo.
  3. Se combina  (86-212)   el peñón: uno te lanza al camino del cielo (más hipopótamos), y si no,
                            por encima (saltabrote y sacapuntín) o por la madriguera. Abajo, un túnel de bebé.
                            Después la hondonada: rebotar por encima del sacapuntín que embiste.
  4. Se remata   (212-306)  la escalera de hipopótamos hasta las nubes, y el gran salto
                            al charco donde duermen los otros siete.

Páginas: fácil en la loma (36); media, volviendo a la izquierda en la escalera (223);
difícil, hacia atrás desde el camino del cielo (80).
"""
from kit import Level

W, H, BASE = 334, 46, 40
L = Level(W, H, floor=BASE)


def island(x0, x1, top, thick=3):
    """Isla flotante: pasto arriba, roca abajo, más angosta hacia el fondo."""
    L.block(x0, x1, top, top + 1, 'G')
    for i in range(1, thick):
        L.block(x0 + i, x1 - i, top + i, top + i + 1, 'R')


# --- 1. Se enseña -------------------------------------------------------------------
L.ground(0, 10); L.ground(10, 17, 38); L.ground(17, 27)
L.rock(27, 34, 31); L.rock(34, 39, 29); L.rock(39, 50, 31)
L.put(4, 'P'); L.put(12, 'T'); L.put(25, 'B')
L.tip(15, 34)
L.trail(7, 10, 2); L.trail(18, 22, 2)
L.column(25, 36, 28)                                  # la flecha: hacia arriba
L.drops(27, 31, 29)
L.ledge(16, 21, 30); L.put(17, 'h', 27); L.drops(18, 21, 29)   # quien rebota hacia atrás encuentra algo
L.put(30, 'T'); L.put(36, 'X'); L.put(45, 'H')

# --- 2. Se practica -------------------------------------------------------------------
# Terrazas que bajan: quien se salta un hipopótamo llega caminando al siguiente.
L.ground(50, 65, 34); L.ground(65, 76, 36); L.ground(80, 86, 38)
L.put(53, 'S'); L.put(56, 'T')
for x in (61, 72, 84): L.put(x, 'B')
L.arc(61, 30, 72, 32, 7); L.arc(72, 32, 83, 34, 7)

# --- 3. El peñón -----------------------------------------------------------------------
L.rock(86, 152, 29)
L.put(89, 'S'); L.put(96, 'B')
L.column(96, 25, 20)
L.carve(101, 105, 29, 40)                             # el pozo hacia la madriguera
L.carve(105, 152, 34, 40)
L.carve(107, 113, 33, 34); L.carve(126, 137, 32, 34)
L.carve(117, 121, 29, 34)                             # claraboya
L.column(103, 36, 30); L.column(119, 36, 30)
L.trail(107, 112, below=34); L.trail(139, 148, below=34)
L.block(113, 116, 38, 40)
L.put(125, 'H', 35)
L.carve(130, 134, 40, 42); L.spikes(130, 134, 40); L.sketch(130, 39)      # se pinta el puente, o se salta
L.block(143, 146, 38, 40); L.put(139, 'J', 35); L.put(149, 'h', 35)
#    el túnel de bebé y la siesta secreta
L.tunnel(97, 101, 40); L.carve(87, 97, 30, 40)
L.block(94, 97, 35, 38); L.put(91, 'B', 35)
L.at(95, 34, 'Z'); L.at(99, 39, 'm'); L.at(97, 39, 'm'); L.at(95, 39, 'm')
L.column(91, 36, 32)
L.tip(106, 36)
#    por encima
L.block(107, 113, 27, 29); L.put(109, 'T', 22); L.drops(108, 113, 26)
L.put(125, 'J', 22); L.put(142, 'Y', 22); L.block(149, 152, 27, 29)
L.drops(149, 152, 26)
#    camino del cielo
L.ledge(99, 107, 20); L.drops(101, 107, 19)
for x in (110, 121, 132):
    island(x, x + 8, 19); L.put(x + 4, 'B')
L.arc(114, 15, 125, 15, 7); L.arc(125, 15, 136, 15, 7); L.arc(136, 15, 147, 15, 7)
#    y hacia atrás, la página difícil
island(88, 93, 19); L.at(91, 18, 'm')
island(76, 83, 18); L.put(79, 'X')

# --- la hondonada: abajo embiste el sacapuntín, arriba se rompe la arenisca ----------------
L.ground(152, 168); L.ground(168, 172, 41); L.put(156, 'T'); L.put(163, 'S')
L.ground(172, 216, 43); L.put(180, 'B'); L.put(191, 'Y')
L.arc(180, 39, 191, 39, 7)
L.block(198, 203, 40, 43, 'G'); L.put(200, 'T', 36); L.put(214, 'B'); L.column(214, 39, 33)
L.ledge(185, 191, 34); L.crumble(191, 34, 3); island(203, 211, 34, 2); L.put(207, 'B', 30)
L.trail(186, 191, 2, below=30); L.drops(192, 203, 32, 3)
island(214, 221, 26, 2); L.put(217, 'X'); L.at(211, 25, 'm'); L.at(213, 24, 'm')
L.rock(216, 224, 34); L.ground(224, 230, 37); L.ground(230, 244)
L.put(219, 'T', 30); L.trail(224, 229, 2); L.put(236, 'H')

# --- 4. La escalera y el gran salto --------------------------------------------------------
X = 244
L.put(X - 5, 'S'); L.ground(X, X + 5); L.put(X + 3, 'B'); L.column(X + 3, 36, 31)
L.rock(X + 5, X + 16, 31); L.put(X + 14, 'B'); L.column(X + 14, 27, 22); L.put(X + 7, 'T')
L.rock(X + 16, X + 27, 22); L.put(X + 25, 'B'); L.column(X + 25, 18, 13); L.put(X + 19, 'T')
L.rock(X + 27, X + 39, 13); L.put(X + 30, 'S'); L.tip(X + 35, 9)
island(X + 3, X + 10, 22); L.put(X + 5, 'h', 18); L.trail(X + 6, X + 10, 2, below=18)      # rincón para quien vuelve atrás
L.ground(X + 39, X + 73)
for x in range(X + 47, X + 73, 4): L.put(x, 'B')
for x, y in [(40, 11), (42, 11), (44, 13), (46, 16), (48, 20), (50, 25), (52, 30), (54, 35)]: L.at(X + x, y, 'm')
L.arc(X + 55, 34, X + 66, 34, 7)
L.rock(X + 73, W, 31); L.put(X + 76, 'T'); L.put(X + 83, 'K')

if __name__ == '__main__':
    import sys
    L.save('sabana_1', 'La siesta del hipopótamo', star='baltazar', hints=[
        'Shhh... duerme. ¡Salta en su panza!',
        'Ese hoyito es chiquito. Solo un bebé cabe gateando.',
        '¡Salta sin miedo! Abajo duermen todos sus hermanos.',
    ])
    if len(sys.argv) > 1: L.picture(sys.argv[1])

"""El cañón flotante · estrella de Olimpia.

UNA IDEA: aquí el suelo se mueve, sube o se rompe. Casi siempre hay fondo de río debajo:
caerse es tomar el otro camino, no perder.

  1. Se enseña   (0-78)     tabla que va y viene, puente de arenisca y ascensor, cada uno sobre
                            un hoyo del que se sale de un salto.
  2. Se practica (78-172)   el cañón: arriba tablas, islas y arenisca; abajo el río seco, con pozos,
                            púas y chinches en la cueva de la página. Los junta la torre.
  3. Se combina  (172-270)  el ascensor del mirador y el salto más alto del nivel. Una tabla y un
                            puente que hay que pintar; después, aviones de papel como trampolín.
  4. Se remata   (270-397)  el puente de arenisca que se cae detrás de ti, de verdad sobre el vacío,
                            el último ascensor y la bajada rebotando en aviones hasta la meta.

Páginas: fácil (55) sobre el primer descanso; media (128) en la cueva del río;
difícil (303) debajo del puente que se rompe: hay que dejarse caer, y un ascensor devuelve.
Estrella: desde el mirador (168) sale una hilera de gotas que baja muy despacio: solo planeando
se llega a la isla (199), a 24 casillas.
"""
from kit import Level

W, H, BED = 397, 48, 41
L = Level(W, H, floor=BED)


def island(x0, x1, top, thick=3):
    """Isla flotante: pasto arriba, roca abajo, más angosta hacia el fondo."""
    L.block(x0, x1, top, top + 1, 'G')
    for i in range(1, thick):
        L.block(x0 + i, x1 - i, top + i, top + i + 1, 'R')


# --- 1. Se enseña -----------------------------------------------------------------------
L.ground(0, 14, 24); L.put(4, 'P'); L.put(2, 'T'); L.trail(7, 11, 2); L.tip(11, 20)
L.ground(14, 26, 29); L.slider(15, 24, 5); L.drops(16, 25, 21, 3); L.put(20, 'h', 25)
L.ground(26, 38, 24); L.put(29, 'T'); L.put(34, 'H')
L.ground(38, 50, 29); L.crumble(38, 24, 3); L.drops(40, 50, 22, 3)
L.ground(50, 66, 24); L.put(55, 'X'); L.lift(61, 23, 7)
L.rock(66, 78, 16); L.put(69, 'S'); L.put(73, 'T')

# --- 2. El cañón ---------------------------------------------------------------------------
#    arriba: tablas, islas y arenisca
L.slider(79, 17, 8); L.drops(82, 92, 14, 3)
island(93, 101, 18, 4); L.put(98, 'J')
L.crumble(101, 18, 3); L.drops(103, 113, 16, 3)
island(113, 121, 19, 4); L.put(116, 'T'); L.put(119, 'h')
L.slider(122, 20, 9); L.arc(121, 17, 137, 19, 4, 3)
island(137, 142, 22)
#    abajo: el río seco
L.ground(78, 148)
L.carve(92, 95, 36, H); L.carve(112, 117, 36, H)
L.trail(80, 86, below=30); L.put(88, 'H', 30); L.arc(90, 38, 97, 38, 3)
L.block(101, 104, 39, 41, 'G'); L.block(104, 108, 37, 41, 'G')
L.sketch(113, 40); L.trail(118, 121, 2, below=30)
L.rock(121, 135, 31); L.carve(121, 135, 36, 41); L.carve(124, 131, 35, 36); L.put(122, 'T', 26); L.drops(125, 134, 30, 2)
L.put(128, 'X', 36); L.put(132, 'U', 36)
L.put(139, 'B', 36); L.column(139, 37, 32); L.rock(141, 144, 32); L.rock(144, 148, 28); L.trail(142, 148, 2)
#    la torre
L.rock(148, 172, 24); L.put(151, 'S'); L.put(155, 'T')
L.lift(160, 23, 9)
L.block(165, 172, 14, 24, 'R'); L.tip(168, 10)

# --- 3. El mirador, los aviones y el puente dibujado ------------------------------------------
for i, x in enumerate(range(175, 194, 3)): L.at(x, 7 + round(i * 1.3), 'm')          # la línea que solo sigue el paraguas
island(196, 202, 18, 2); L.put(199, 'Z')                                               # 14 filas sobre la tabla: ni con doble salto
L.rock(172, 196, 33); L.put(177, 'T'); L.put(186, 'H'); L.put(192, 'S')
L.ground(196, 256); L.carve(208, 216, 41, 43); L.ground(208, 216, 43)
L.slider(197, 32, 8); L.drops(200, 210, 29, 3)
L.sketch(211, 33); L.sketch(215, 33)
L.trail(201, 206, 2, below=36); L.trail(209, 215, 2, below=36); L.block(219, 223, 39, 41, 'G'); L.put(227, 'h', 36)
island(221, 231, 31, 4); L.put(225, 'T')
for x in (237, 243, 249): L.at(x, 31, 'A')                                             # van a compás: cada 6 casillas
L.arc(231, 29, 238, 28, 3); L.arc(238, 28, 244, 28, 6); L.arc(244, 28, 250, 28, 6)
L.trail(233, 246, 3, below=36)                                                         # abajo, sin bichos: ya bastante es caerse
L.put(254, 'B', 36); L.column(254, 37, 34)
L.rock(256, 270, 32); L.put(259, 'T'); L.put(265, 'S'); L.tip(268, 28)

# --- 4. El puente que se cae ----------------------------------------------------------------------
L.crumble(270, 32, 4); L.drops(272, 286, 30, 3)
island(286, 291, 32, 4)
L.crumble(291, 33, 4); L.drops(293, 307, 31, 3)
island(307, 312, 33, 4)
L.crumble(312, 34, 4); L.drops(314, 328, 32, 3)
island(328, 341, 34, 5); L.put(330, 'h')
#    debajo, para quien se deja caer
L.block(298, 307, 42, 44, 'R'); L.put(303, 'X', 36); L.lift(292, 42, 8); L.at(300, 37, 'm'); L.at(300, 39, 'm')
#    arriba en dos tirones, y la bajada en aviones
L.lift(336, 33, 9)
L.rock(341, 350, 24); L.put(343, 'T'); L.put(348, 'B'); L.column(348, 20, 13)
L.rock(350, 359, 15); L.put(353, 'S'); L.put(356, 'T')
L.ground(359, W, 27); L.at(367, 22, 'A'); L.at(374, 22, 'A'); L.at(381, 22, 'A')
L.arc(360, 13, 368, 19, 3); L.arc(368, 19, 375, 19, 6); L.arc(376, 19, 383, 19, 6)
L.put(379, 'T'); L.put(390, 'K')

# Vetas del cañón: solo dibujo, roca entre la tierra.
for x in range(W):
    for y in range(4, H):
        if L.g[y][x] == 'G' and all(L.g[y - i][x] in 'GR' for i in (1, 2, 3)) and (y + (x // 23) % 2) % 9 in (0, 1, 2):
            L.g[y][x] = 'R'

if __name__ == '__main__':
    import sys
    L.save('sabana_2', 'El cañón flotante', star='olimpia', hints=[
        'La tabla va y viene. Espera a que llegue.',
        '¿Ves esas gotas? Bajan despacito, como bajo un paraguas.',
        'Ese puente se rompe. ¡Corre y no mires atrás!',
    ])
    if len(sys.argv) > 1: L.picture(sys.argv[1])

"""Tejados 2 · El faro de la tarde.  Idea: tejas que se sueltan bajo los pies, y al fondo, el faro.

1. TEJAS SUELTAS (0-70)      crujen sobre un desván bajito. Página a la vista. Bajo una tapa agrietada se ve,
                             pero no se alcanza, la bodega de la estrella (pisotón).
2. EL SALTO DEL PUERTO (70-140)  volantín, isla de tejas que se cae, volantín. Abajo, el mercado (página).
3. AZOTEAS ROTAS (140-212)   un puente largo que se desarma sobre el vacío; luego, por el tejado o por el altillo.
4. EL FARO (212-366)         la casa del farero, el ascensor, tejas en espiral, bocetos que hay que pintar para
                             encender la sala de la lámpara (página arriba) y tres volantines hasta el muelle.
"""
from kit import Level

L = Level(366, 66, floor=46)


def swing(kx, ky, low=11):
    """Volantín con gotas en su recorrido: el fondo del balanceo y la salida."""
    L.kite(kx, ky)
    for dx, dy in ((-3, low), (0, low), (3, low - 1), (6, low - 3), (8, low - 5)):
        if L.g[ky + dy][kx + dx] == '.': L.at(kx + dx, ky + dy, 'm')


def exit_pad(x, floor, top):
    """Salida de un sótano: parlante abajo y, arriba, una tapa por la que se sale pero no se entra."""
    L.carve(x - 1, x + 3, top, floor); L.ledge(x - 1, x + 3, top); L.at(x, floor - 1, 'B')
    L.column(x, floor - 4, top + 1)


# --- 1. Tejas sueltas ------------------------------------------------------------------
L.ground(0, 20); L.put(4, 'P'); L.put(8, 'T'); L.tip(15)
L.rock(20, 36, 50); L.crumble(20, 46, 4); L.drops(21, 36, 44, 3); L.drops(24, 34, 49, 4)
L.rock(36, 48, 44); L.ledge(38, 46, 39); L.put(43, 'X', 34); L.drops(39, 42, 38, 2)
L.ground(48, 70); L.put(50, 'T'); L.put(67, 'H')
L.carve(53, 66, 51, 56); L.carve(56, 58, 46, 51); L.cracked(56, 47); L.cracked(56, 49)
L.at(60, 53, 'Z'); L.tip(56, 41); exit_pad(63, 56, 46)

# --- 2. El salto del puerto ----------------------------------------------------------------
L.ground(70, 118, 56); swing(78, 32); L.crumble(88, 46, 3); L.drops(89, 100, 44, 3); swing(108, 32)
L.put(73, 'T', 48); L.rock(78, 84, 53); L.put(88, 'Y', 50); L.drops(84, 90, 55)
L.ledge(94, 102, 51); L.put(98, 'h', 48); L.rock(104, 110, 54); L.put(108, 'X', 50); L.put(105, 'N', 50)
L.drops(74, 78, 55, 2); L.drops(79, 84, 51, 2); L.drops(95, 102, 49, 2); L.drops(111, 115, 55, 2)
L.at(116, 55, 'B'); L.column(116, 52, 45)
L.rock(118, 134, 46); L.put(122, 'S'); L.put(126, 'T'); L.put(129, 'J')

# --- 3. Azoteas rotas ------------------------------------------------------------------------
L.at(137, 52, 'A'); L.arc(133, 44, 141, 42, 3)
L.ground(140, 158, 44); L.block(147, 149, 40, 44); L.put(153, 'S')
L.crumble(158, 44, 4); L.drops(159, 174, 42, 3)
L.ground(174, 212); L.rock(174, 180, 44)
L.at(178, 43, 'B'); L.column(178, 40, 33)
L.block(182, 206, 35, 38); L.block(182, 184, 31, 35); L.put(189, 'T', 28); L.put(195, 'H', 28); L.drops(186, 206, 33, 3)
L.at(200, 27, 'A'); L.put(196, 'E', 40); L.drops(182, 206, 45, 4)

# --- 4. El faro ---------------------------------------------------------------------------------
L.put(209, 'S', 40)
L.block(212, 228, 34, 36); L.block(212, 214, 36, 40); L.ground(212, 233)      # la casa
# Adentro, altillo con cajas para trepar; afuera, el techo es el atajo de quien viene saltando por arriba.
L.block(215, 219, 44, 46); L.ledge(219, 227, 41); L.drops(220, 227, 39, 2); L.put(222, 'H', 43); L.drops(219, 227, 45, 4)
L.drops(207, 212, 32, 2); L.drops(214, 228, 32, 3)
L.carve(228, 233, 46, 47); L.lift(228, 46, 13)
L.rock(233, 260, 34); L.put(237, 'S'); L.block(241, 243, 3, 28); L.block(241, 283, 1, 3)
L.carve(245, 253, 34, 38); L.put(249, 'U', 35); L.sketch(245, 34); L.sketch(249, 34); L.drops(245, 253, 32, 2)
L.carve(255, 260, 34, 35); L.lift(255, 34, 15)
for x, y in ((249, 29), (244, 25), (250, 21)): L.crumble(x, y); L.drops(x, x + 4, y - 2, 2)
L.rock(260, 288, 20); L.put(263, 'T', 14); L.tip(265, 15)
L.sketch(267, 16); L.sketch(273, 12); L.ledge(279, 287, 8); L.put(283, 'X', 3); L.drops(268, 271, 14); L.drops(274, 277, 10)
L.put(278, 'S', 14)
for kx, ky, low in ((296, 5, 11), (311, 7, 11), (329, 14, 8)): swing(kx, ky, low)
L.ground(288, 366, 50); L.put(300, 'T', 40); L.rock(306, 312, 47); L.put(320, 'H', 40); L.put(332, 'T', 47)
L.arc(338, 22, 350, 46, 2); L.put(356, 'K', 40)
# El muelle: cajones en escalera, gotas a ras del agua y el último cordel para los que caminan.
L.block(322, 326, 48, 50); L.block(326, 330, 46, 50); L.drops(327, 330, 44, 2); L.ledge(334, 341, 43); L.drops(335, 341, 41, 2)
L.drops(290, 299, 49, 3); L.drops(302, 306, 49, 2); L.drops(313, 319, 49, 3); L.drops(307, 312, 45, 2)

if __name__ == '__main__':
    L.save('tejados_2', 'El faro de la tarde', star='francisco', hints=[
        'Estas tejas se sueltan. ¡No te quedes parado!',
        '¡Francisco! Salta y pisotea la tapa agrietada.',
        'Pinta los dibujos: ¡la lámpara necesita escalones!'])

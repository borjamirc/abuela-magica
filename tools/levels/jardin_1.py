"""jardin_1 · Entre gigantes (estrella: Francisco). El tutorial.

Idea: somos diminutos y las flores son trampolines.

 1. SE ENSEÑA   Un barranco con una cama de flores abajo: basta con tirarse. De ahí, dos hojas con
                flor lanzan por encima de una quebrada. Nada de esto puede salir mal: debajo hay suelo.
 2. SE PRACTICA El pincel: una Manchita sola en un llano, y dos bocetos sobre una zanja (la zanja
                esconde una cueva: caerse también tiene premio).
 3. SE COMBINA  Flores contra la torre de macetas para subir 18 filas; arriba, un clavado de 22 filas a
                un campo de flores. Después: escalera de bocetos, colina o raíces, tres caminos.
 4. SE REMATA   El cañón de flores: tres rebotes en cadena, cada uno más alto, hasta la página gigante.

Páginas: 1 a la vista sobre la quebrada; 2 se ve desde el primer sombrero, pero se llega volviendo
desde la torre; 3 dentro de la torre, para quien se deja caer pegado a las macetas.
Estrella: cámara bajo dos bloques agrietados en la cima; una flor devuelve afuera.
"""
from kit import Level

T = 16


class Jardin(Level):
    """Atajos para jardín: islas, flores en hojas y gotas que siguen el vuelo real."""

    def island(self, x0, x1, top, thick=3):
        """Isla flotante: pasto arriba, roca que se afina hacia abajo."""
        self.fill(x0, x1, top, top + 1, 'G')
        for i in range(1, thick):
            self.fill(x0 + i, x1 - i, top + i, top + i + 1, 'R')

    def leaf(self, x, row, half=1):
        """Hoja con una flor que rebota en el medio."""
        self.ledge(x - half, x + half + 1, row)
        self.at(x, row - 1, 'B')

    def flowers(self, *xs, below=0):
        for x in xs: self.put(x, 'B', below)

    def flight(self, x, feet, v, dist=None, to=None, step=5, start=0.12, speed=180):
        """Gotas sobre la trayectoria de un salto (v=520) o rebote (v=690) desde (x, feet)."""
        t, n = start, 0
        while True:
            dx, up = speed * t / T, (v * t - 625 * t * t) / T
            if dist is not None and dx > dist: break
            if to is not None and v - 1250 * t < 0 and feet - up > to: break
            y, cx = round(feet - 1.6 - up), round(x + dx)
            if 0 <= y < self.h and 0 <= cx < self.w and self.g[y][cx] == '.': self.g[y][cx] = 'm'
            t += step / 60 * 1.6; n += 1
            if n > 60: break


def build():
    L = Jardin(302, 46)

    # 1. ------------------------------------------------ el barranco de las flores
    L.ground(0, 18, 19)
    L.put(3, 'P')
    L.block(9, 12, 17, 19)
    L.put(1, 'T'); L.put(14, 'T')
    L.tip(6); L.tip(16)
    L.at(8, 16, 'm'); L.at(10, 14, 'm'); L.at(12, 16, 'm')
    L.ground(18, 31, 28)
    L.flowers(20, 24, 28)
    L.carve(9, 18, 23, 28)                      # nicho a la vista, detrás de quien cae
    L.drops(10, 18, 27); L.drops(11, 17, 25)
    L.block(31, 43, 19, 23, 'G')                # la losa: por arriba rebotando, por abajo la cueva
    L.ground(31, 43, 28)
    L.flight(28, 27, 690, dist=8)
    L.trail(33, 43, 3, below=23)

    L.ground(43, 57, 30); L.ground(55, 57, 27)
    L.leaf(48, 25); L.leaf(53, 25)
    L.flight(48, 24, 690, dist=11, start=0.2)
    L.ledge(51, 58, 15); L.put(52, 'X')
    L.trail(45, 54, 3, below=26)

    # 2. ------------------------------------------------ el pincel
    L.ground(57, 69, 24); L.ground(69, 84, 22)
    L.put(58, 'T'); L.put(74, 'T')
    L.ledge(62, 69, 15); L.drops(65, 69, 14)
    # Un rebote en medio del paseo: sube a la repisa y desde ahí se divisa la página 2.
    L.put(61, 'B', 16); L.at(62, 20, 'm'); L.at(63, 17, 'm')
    L.tip(72); L.put(80, 'H')
    L.ground(84, 92, 30); L.ground(90, 92, 26)
    L.carve(73, 84, 25, 30)                     # la cueva de quien se cae
    L.drops(74, 83, 29); L.put(75, 'h', 25)
    L.tip(82)
    L.sketch(84, 22); L.sketch(88, 22)
    L.ground(92, 102, 22); L.put(96, 'S'); L.put(99, 'T')

    # 3. ------------------------------------------------ la torre de macetas y el gran clavado
    L.ground(102, 106, 26); L.ground(106, 115, 30)
    L.flowers(112)
    L.rock(115, 126, 21); L.flowers(123)
    L.rock(126, 140, 12)
    L.column(112, 26, 18); L.column(123, 17, 9)
    L.ledge(106, 111, 17); L.ledge(98, 103, 13); L.ledge(88, 94, 12)
    L.drops(107, 111, 16); L.drops(99, 103, 12); L.put(89, 'X')
    L.put(130, 'T'); L.tip(135)
    L.carve(133, 140, 17, 24); L.ledge(140, 142, 24); L.put(135, 'X', 18)
    L.at(140, 14, 'm')
    L.carve(130, 140, 29, 34); L.drops(131, 140, 33); L.drops(132, 139, 31)
    L.ground(140, 162, 34)
    L.flowers(148, 152, 156, 160)
    L.flight(140, 12, 520, to=30)
    for y in (18, 21, 24, 27): L.at(147, y, 'm')

    L.ground(162, 176, 26); L.put(166, 'T'); L.put(171, 'S')
    L.ground(176, 187, 23); L.put(181, 'J')
    L.ground(187, 195, 32)
    L.sketch(187, 23); L.sketch(191, 23)
    L.ground(195, 214, 21); L.carve(195, 214, 27, 32)
    L.trail(188, 214, 3, below=26); L.put(202, 'H', 27); L.put(209, 'H', 27)
    L.put(206, 'J'); L.put(199, 'T')
    # Escalera que hay que pintar: el camino alto. Lejos del escalón de 176: quien pinta en el aire
    # con Francisco da un pisotón y no sube.
    L.sketch(185, 19); L.sketch(190, 16)
    L.ledge(196, 202, 14); L.sketch(205, 13); L.ledge(211, 216, 14)
    L.drops(196, 202, 13); L.drops(206, 209, 11); L.drops(211, 216, 13)

    # 4. ------------------------------------------------ la cima y el cañón de flores
    L.ground(214, 220, 32); L.flowers(217, below=27); L.ledge(214, 220, 22)
    L.ground(220, 236, 18)
    L.carve(222, 230, 22, 27); L.carve(225, 227, 18, 22)
    L.cracked(225, 18); L.cracked(225, 20)
    L.at(225, 24, 'Z'); L.at(226, 26, 'B')
    L.put(233, 'N')

    L.ground(236, 243, 26); L.put(239, 'S')
    L.ground(243, 247, 30); L.flowers(245)
    L.rock(247, 249, 20)
    L.ground(249, 281, 34)
    L.leaf(253, 24, 2); L.leaf(264, 20, 2); L.leaf(275, 16, 2)
    L.flight(253, 23, 690, dist=10); L.flight(264, 19, 690, dist=10); L.flight(275, 15, 690, dist=10)
    L.block(258, 262, 32, 34); L.block(268, 272, 31, 34)         # macetas: la pradera también se salta
    L.trail(252, 276, 4, below=26); L.put(265, 'J', 26)
    L.flowers(279, below=26)
    L.ground(281, 287, 25); L.flowers(285)
    L.ground(287, 302, 16)
    L.put(290, 'T'); L.put(295, 'K')
    return L


HINTS = [
    '¡Ahora eres chiquitito! Corre y salta las piedras.',
    '¡Tírate sin miedo! Abajo todo rebota.',
    '¿Una mancha? ¡Píntala con el pincel!',
    'Pinta los dibujos en blanco y negro y se vuelven reales.',
    '¡Clavado! Salta y mira bien al caer.',
]

if __name__ == '__main__':
    build().save('jardin_1', 'Entre gigantes', star='francisco', hints=HINTS)

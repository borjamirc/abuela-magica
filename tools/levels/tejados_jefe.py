"""tejados_jefe · La Gran Tijera. La azotea.

Se llega por el techo vecino, tres filas más alto, con el sombrero y diez gotas. La azotea son 44 casillas
planas entre dos paredes macizas. Dos repisas a 5 filas con un corazón cada una: cuando ella corta bajito
se está a salvo arriba, y cuando corta alto se está a salvo abajo.
Siete filas de techo debajo, para que los botones no tapen las marcas de peligro.
"""
from kit import Level

FLOOR = 21


def build():
    L = Level(62, FLOOR + 7, floor=FLOOR)
    L.ground(0, 12, FLOOR - 3); L.rock(12, 56); L.ground(56, 62, FLOOR - 13)
    L.put(2, 'P'); L.put(5, 'S'); L.put(1, 'T'); L.put(59, 'T')
    L.drops(7, 12, FLOOR - 5, 1); L.at(12, FLOOR - 5, 'm'); L.at(13, FLOOR - 4, 'm'); L.at(14, FLOOR - 3, 'm')
    L.drops(15, 17, FLOOR - 1, 1)
    L.ledge(18, 24, FLOOR - 5); L.ledge(44, 50, FLOOR - 5)
    L.at(21, FLOOR - 6, 'h'); L.at(47, FLOOR - 6, 'h')
    L.tip(9, FLOOR - 8)
    L.put(41, '!')
    return L


HINTS = ['Si se clava de punta, ¡corre a pintarla!']

if __name__ == '__main__':
    build().save('tejados_jefe', 'La Gran Tijera', boss='tijera', hints=HINTS)

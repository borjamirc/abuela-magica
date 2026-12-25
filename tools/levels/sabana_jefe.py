"""sabana_jefe · Don Sacapuntas. La arena.

Se entra desde un balcón de roca, con el sombrero y diez gotas (una burbuja para bajar protegido):
desde ahí se ve todo. La arena son 44 casillas planas entre dos muros macizos, para que se estrelle.
Dos repisas a 5 filas, cada una con un corazón: sirven para dejarlo pasar por debajo.
Arriba del muro derecho, un hipopótamo que no se entera de nada.
Siete filas de suelo debajo, para que los botones no tapen las marcas de peligro.
"""
from kit import Level

FLOOR = 21


def build():
    L = Level(62, FLOOR + 7, floor=FLOOR)
    L.rock(0, 12, FLOOR - 3); L.ground(12, 56); L.rock(56, 62, FLOOR - 15)
    L.put(2, 'P'); L.put(5, 'S'); L.put(1, 'T'); L.put(59, 'B')
    L.drops(7, 12, FLOOR - 5, 1); L.at(12, FLOOR - 5, 'm'); L.at(13, FLOOR - 4, 'm'); L.at(14, FLOOR - 3, 'm')
    L.drops(15, 17, FLOOR - 1, 1)
    L.ledge(20, 26, FLOOR - 5); L.ledge(42, 48, FLOOR - 5)
    L.at(23, FLOOR - 6, 'h'); L.at(45, FLOOR - 6, 'h')
    L.put(32, 'T')
    L.tip(9, FLOOR - 8)
    L.put(41, '!')
    return L


HINTS = ['Cuando se clave en el muro, ¡píntalo!']

if __name__ == '__main__':
    build().save('sabana_jefe', 'Don Sacapuntas', boss='sacapuntas', hints=HINTS)

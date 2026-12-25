"""pagina_jefe · Borrón. La arena.

Afuera, a la izquierda, el sombrero y diez gotas (una burbuja para entrar protegido). Un murito de tres
filas separa la arena: 44 casillas planas entre muros, Borrón a dos tercios. Dos repisas a 5 filas,
con corazones: él las borra por un rato, así que tienen que verse. Si el niño vuelve al sombrero queda
fuera de la arena y Borrón lo espera, con lo que ya le hayan pintado.
Siete filas de suelo debajo, para que los botones no tapen las marcas de peligro.
"""
from kit import Level

FLOOR = 19


def build():
    L = Level(60, 26, floor=FLOOR)
    L.ground(0, 60)
    L.put(2, 'P'); L.put(5, 'S')
    L.block(10, 12, FLOOR - 3, FLOOR)                       # murito: la arena va de 12 a 56
    L.block(56, 60, 0, FLOOR)
    L.drops(7, 10, FLOOR - 2, 1); L.drops(7, 10, FLOOR - 4, 1); L.drops(9, 13, FLOOR - 6, 1)
    L.ledge(19, 25, FLOOR - 5); L.ledge(43, 49, FLOOR - 5)
    L.at(21, FLOOR - 6, 'h'); L.at(46, FLOOR - 6, 'h'); L.at(34, FLOOR - 4, 'h')
    L.tip(15, FLOOR - 7)
    L.put(41, '!')
    return L


HINTS = ['¡Es Borrón! Píntalo cuando vea estrellas.']

if __name__ == '__main__':
    build().save('pagina_jefe', 'Borrón', boss='borron', hints=HINTS)

"""mar_jefe · El Pulpo Tintero. El estanque (se nada).

A la izquierda, sobre un arrecife, el sombrero y diez gotas. Al otro lado, el fondo plano de 44 casillas
entre dos paredes: el pulpo asoma en tres lugares (centro y a 13 casillas de cada lado), así que ahí
no hay nada. Entre lugar y lugar, dos repisas altas con un corazón, para descansar por encima de sus brazos.
Diecinueve filas de agua abierta arriba; siete de fondo debajo, para que los botones no tapen las marcas.
"""
from kit import Level

FLOOR = 21


def build():
    L = Level(62, FLOOR + 7, floor=FLOOR)
    L.ground(0, 62)
    L.block(0, 9, FLOOR - 6, FLOOR, 'G'); L.block(9, 12, FLOOR - 4, FLOOR, 'G')    # el arrecife baja en escalones
    L.block(56, 58, FLOOR - 5, FLOOR); L.block(58, 62, 0, FLOOR)
    L.put(2, 'P'); L.put(5, 'S'); L.put(1, 'T'); L.put(7, 'T')
    L.drops(7, 12, FLOOR - 9, 1); L.drops(12, 17, FLOOR - 8, 1)
    L.ledge(25, 30, FLOOR - 10); L.ledge(38, 43, FLOOR - 10)
    L.at(27, FLOOR - 11, 'h'); L.at(40, FLOOR - 11, 'h')
    L.tip(10, FLOOR - 11)
    L.put(46, '!')
    return L


HINTS = ['¿De qué charco saldrá? Mira las burbujas.']

if __name__ == '__main__':
    build().save('mar_jefe', 'El Pulpo Tintero', mode='swim', boss='pulpo', hints=HINTS)

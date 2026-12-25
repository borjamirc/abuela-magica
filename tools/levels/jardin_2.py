"""jardin_2 · La regadera loca (estrella: Jo).

Idea: los chorros de agua. Suben, sostienen y se puede ir saltando de uno a otro.

 1. SE ENSEÑA   Un chorro pegado a un muro: entrar, flotar, bajarse. Luego dos chorros sobre un charco
                con una hoja en medio (página 1 a la vista).
 2. SE PRACTICA El jardín de surtidores: cinco chorros sobre el vacío. Basta con no soltar la derecha;
                el valiente se baja en la hoja y usa los aviones de papel como puente alto.
 3. SE COMBINA  Chorro + Tintero, el chorro de la estrella, un clavado de 19 filas y una cueva detrás.
 4. SE REMATA   La planta gigante: 30 filas hacia arriba con chorros, hojas y bocetos. Y de la cima,
                un tobogán de 28 filas con flechas que termina volando sobre el último charco.

Páginas: 1 entre los dos primeros chorros; 2 en la isla del puente de aviones; 3 en la chimenea de la
cueva que queda a la espalda de quien se tira del acantilado.
Estrella: flota sobre un chorro, justo más arriba de donde deja. Solo un segundo salto llega.
"""
from jardin_1 import Jardin


def build():
    L = Jardin(326, 52)

    # 1. ------------------------------------------------ un chorro, dos chorros
    L.ground(0, 20, 38); L.put(3, 'P'); L.put(6, 'T')
    L.tip(10)
    L.jet(17, 37, 11); L.ground(20, 30, 28)
    L.column(16, 34, 26)
    L.ledge(9, 14, 27); L.drops(9, 14, 26)
    L.put(26, 'H'); L.put(22, 'T')
    L.ground(30, 36, 26); L.tip(33)

    L.ground(36, 56, 35); L.ground(53, 56, 31)
    L.jet(40, 34, 10); L.jet(47, 34, 10)
    L.ledge(43, 47, 25); L.put(45, 'X')
    L.trail(37, 53, 4, below=27)

    # 2. ------------------------------------------------ el jardín de surtidores
    L.ground(56, 72, 27); L.put(60, 'S'); L.put(66, 'T'); L.put(67, 'H'); L.tip(70)
    # El primero recibe a quien camina, el segundo a quien salta; el último, pegado a la orilla,
    # sube a cualquiera que haya llegado hundido.
    for x, top in ((73, 26), (80, 22), (87, 24), (94, 22), (101, 25), (109, 25)): L.jet(x, 51, 51 - top)
    for x, y in ((74, 23), (77, 22), (81, 20), (88, 22), (91, 23), (95, 20), (98, 23), (102, 23), (106, 23)): L.at(x, y, 'm')
    L.ledge(83, 87, 23)
    L.at(95, 18, 'A')
    for x in (91, 94, 97): L.at(x, 13, 'm')
    L.ledge(100, 106, 14); L.island(106, 112, 14); L.put(109, 'X')
    L.at(119, 17, 'A')
    for x in (115, 118, 121, 124): L.at(x, 12, 'm')
    L.island(126, 134, 15); L.drops(127, 134, 14)

    # 3. ------------------------------------------------ tinta, estrella, clavado y cueva
    L.ground(112, 126, 27); L.put(116, 'S'); L.put(121, 'T')
    L.ground(126, 131, 33); L.jet(128, 32, 10); L.rock(131, 145, 23)
    L.put(138, 'N')                                                # lejos: no alcanza al chorro de la estrella
    L.ground(145, 164, 23); L.put(150, 'T'); L.block(144, 148, 21, 23); L.drops(144, 148, 19)
    L.jet(154, 22, 9); L.at(155, 7, 'Z'); L.column(155, 20, 14)
    L.at(164, 26, 'm'); L.at(165, 30, 'm'); L.at(165, 34, 'm')
    L.ground(164, 178, 42)
    L.carve(148, 164, 37, 42); L.carve(149, 152, 27, 42); L.carve(141, 149, 27, 33)
    L.jet(149, 41, 10); L.put(143, 'X', 27); L.drops(145, 149, 32)
    L.at(162, 41, 'm'); L.at(158, 41, 'm'); L.put(155, 'J', 37)

    # 4. ------------------------------------------------ la planta gigante
    L.put(169, 'S'); L.tip(172)
    L.jet(175, 41, 11); L.rock(178, 188, 32)
    L.ledge(168, 173, 31); L.drops(168, 173, 30)
    L.jet(185, 31, 11); L.ground(188, 208, 22)
    L.ledge(178, 183, 21); L.drops(178, 183, 20)
    L.carve(193, 201, 22, 29); L.carve(199, 201, 22, 25); L.ground(199, 201, 25)
    L.sketch(193, 22); L.sketch(197, 22); L.put(195, 'h', 23)
    L.jet(205, 21, 11); L.rock(208, 224, 12)
    L.ledge(198, 203, 11); L.drops(198, 203, 10)
    # La otra forma de subir: escaleras de bocetos, por fuera de los chorros
    L.sketch(168, 27); L.sketch(173, 24); L.sketch(190, 18); L.sketch(194, 14)
    for a, b in ((169, 26), (174, 23), (191, 17), (195, 13)): L.at(a, b, 'm'); L.at(a + 2, b, 'm')
    L.put(210, 'S'); L.put(219, 'T'); L.tip(221)
    L.jet(214, 11, 6)                                               # la flor de la cima
    for a, b in ((213, 4), (214, 2), (216, 2), (217, 4)): L.at(a, b, 'm')

    # El tobogán: escalones de una fila, flechas y una hilera de gotas
    x, top = 224, 12
    while top < 40:
        top += 1; L.ground(x, x + 2, top)
        if top % 3 != 1: L.at(x, top - 2, 'm')
        x += 2
    for ax in (227, 241, 255, 269): L.put(ax, '>')
    L.ground(x, x + 10, 40); L.put(x + 5, '>')                     # x = 280
    for jx in (290, 296, 302): L.jet(jx, 51, 13)
    L.flight(x + 9, 40, 520, dist=17, speed=350)
    L.ground(x + 25, 326, 38)
    L.put(x + 31, 'T'); L.put(x + 38, 'K')
    return L


HINTS = [
    '¡La regadera se volvió loca! Métete al chorro.',
    'Arriba te sostiene. Camina a la derecha.',
    '¡De chorro en chorro! No sueltes la derecha.',
    'Esta planta es enorme. ¡A escalar!',
    '¡Tobogán! Corre y salta al final.',
]

if __name__ == '__main__':
    build().save('jardin_2', 'La regadera loca', star='jo', hints=HINTS)

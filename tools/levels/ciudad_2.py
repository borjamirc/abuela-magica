"""Ciudad 2 · La torre del ritmo.  Idea: subir por dentro y por fuera de un edificio que suena.

1. LA CALLE (0-60)       un parlante enseña a subir (página a la vista) y un tintero, a devolver la tinta.
2. EL ÓRGANO (dentro)    tres tubos de aire, cada uno más alto. Desde el último, hacia atrás, el coro (página).
   DOS CAMINOS            afuera, a la derecha, un ascensor va directo al tejado vecino (los más chicos);
                         las luces vuelven a la torre, donde están las páginas, la vista y la estrella.
3. AFUERA / ADENTRO      escalera de luz por el lado derecho; sala de la banda; ascensor; una pista de un solo
                         color que hay que correr de un tirón (página); balcones con tinteros por el izquierdo;
                         el metrónomo; ascensor a la azotea.
4. LA BAJADA             desde arriba se ve todo; quien embiste entra por la ventana de la aguja (estrella).
                         Y después, tejado tras tejado, flechas, parlantes y un vuelo hasta la plaza.
Caerse nunca cuesta más de un piso: no hay vacíos.
"""
from kit import Level

L = Level(222, 86, floor=79)
WL, WR = 60, 104                                  # muros de la torre (2 de ancho)
F1, F2, F3, F4, TOP = 58, 46, 34, 20, 9           # pisos


def speaker(x, row, top):
    L.at(x, row - 1, 'B'); L.column(x, row - 4, top, 2)


def jet(x, base, top):
    """Tubo de aire: `base` = fila del piso, deja los pies flotando a la altura `top`."""
    L.jet(x, base - 1, base - 1 - top)
    for y in range(base - 3, top, -3): L.at(x + 1, y, 'm')


# --- 1. La calle ----------------------------------------------------------------
L.ground(0, WL); L.put(5, 'P', 70); L.put(9, 'T', 70); L.tip(13, 74)
L.block(24, 34, 24, 67)                           # el edificio en zancos
L.ledge(12, 21, 69); L.put(15, 'X', 64); speaker(22, 79, 69); L.drops(17, 21, 67, 2)
L.rock(38, 44, 77); L.rock(44, 52, 75); L.put(50, 'N', 70); L.drops(38, 48, 73, 3); L.drops(26, 34, 76, 3)
L.put(55, 'S', 70)

# --- La torre -----------------------------------------------------------------------
L.block(WL, WL + 2, 12, 86); L.carve(WL, WL + 2, 72, 79)
L.block(WR, WR + 2, TOP, 86)
L.ground(WL + 2, WR)

# --- 2. El órgano ----------------------------------------------------------------------
L.put(64, 'T', 70)
jet(67, 79, 71); L.rock(70, 74, 72)
jet(74, 79, 64); L.rock(77, 81, 65)
jet(81, 79, 57)
L.block(84, WR, F1, 86, 'R')
L.ledge(64, 79, F1); L.put(65, 'X', 50); L.drops(68, 79, 56, 3)           # el coro: arriba, pero a la izquierda
L.put(90, 'S', 50); L.put(97, 'T', 50)

# --- 3a. Afuera, a la derecha: escalera de luz ---------------------------------------------
L.carve(WR, WR + 2, F1 - 7, F1); L.ground(WR + 2, 134, F1); L.rock(134, 148, 32)
L.tip(107, 54)
for i in range(3):
    L.beat(110 + 5 * i, 55 - 3 * i, 1 + i % 2); L.drops(111 + 5 * i, 114 + 5 * i, 53 - 3 * i, 2)
L.ledge(123, 128, 47); speaker(126, F1, 49)
L.beat(117, 45, 2); L.beat(111, 45, 1); L.drops(111, 121, 43, 3)
L.carve(WR, WR + 2, F2 - 7, F2); L.ledge(WR + 2, 109, F2)
# Para los más chicos: el ascensor de afuera va directo al tejado de al lado, donde empieza la bajada.
L.carve(129, 134, F1, F1 + 1); L.lift(129, F1, F1 - 31);

# --- 3b. La sala de la banda (hacia la izquierda) ----------------------------------------------
L.block(WL + 2, WR, F2, F2 + 2)
L.block(90, 97, F2 - 3, F2); L.put(91, 'N', 36)
L.put(78, 'E', 38); L.beat(84, 42, 1); L.beat(79, 40, 2); L.beat(74, 42, 1); L.drops(75, 88, 38, 3)
L.drops(69, 74, 45, 2)
L.carve(63, 68, F2, F2 + 1); L.lift(63, F2, F2 - F3 + 1)

# --- 3c. La pista rosada: un solo color, de un tirón ------------------------------------------------
L.block(69, 78, F3, F3 + 2); L.block(94, WR, F3, F3 + 2)
for i in range(4): L.beat(78 + 4 * i, F3, 1)
L.drops(79, 94, 32, 3); L.put(100, 'X', 28); L.put(73, 'T', 28)

# --- 3d. Afuera, a la izquierda: los balcones ---------------------------------------------------------
L.carve(WL, WL + 2, F3 - 7, F3); L.ledge(34, WL, F3); L.put(56, 'S', 28)
L.ledge(38, 47, 29); L.put(39, 'N', 23); L.drops(42, 47, 27, 2)
L.ledge(49, 58, 25); L.put(57, 'N', 19); L.drops(50, 55, 23, 2)
L.put(27, 'T', 14); L.put(30, 'h', 14); L.drops(25, 34, 21, 2)
L.carve(WL, WL + 2, F4 - 7, F4)

# --- 3e. El metrónomo --------------------------------------------------------------------------------------
L.block(WL + 2, WR, F4, F4 + 6); L.carve(71, 84, F4, F4 + 4); L.carve(87, 95, F4, F4 + 4)
L.slider(71, F4, 8); L.put(79, 'U', F4 + 1); L.beats(87, F4, 2); L.drops(73, 95, 17, 3)
L.carve(98, 103, F4, F4 + 1); L.lift(98, F4, F4 - TOP + 1)

# --- 4. La azotea --------------------------------------------------------------------------------------------
L.block(WL, 97, TOP, TOP + 2); L.block(WR, 110, TOP, TOP + 2)
L.put(92, 'S', 2); L.put(64, 'T', 2); L.put(78, 'T', 2); L.put(67, 'h', 2); L.drops(70, 90, 8, 3); L.tip(107, 5)
# --- La bajada
roofs = [(106, 134, 20), (134, 148, 32), (148, 162, 44), (162, 176, 56), (176, 190, 68)]
for i, (a, b, top) in enumerate(roofs):
    if i != 1: L.rock(a, b, top) if i else L.block(a, b, top, top + 3)
    L.at(b - (9 if i == 2 else 5), top - 1, '>')
    L.drops(b - 12, b - 5, top - 2, 3)
    L.arc(b, top - 1, b + 8, top + 7, 1)
# El tercero termina en un parlante: flecha + parlante = un vuelo sobre los dos últimos.
L.at(160, 43, 'B')
for x, y in ((164, 35), (168, 32), (172, 31), (176, 33), (180, 37), (184, 43), (188, 51), (192, 61), (195, 70)): L.at(x, y, 'm')
L.ground(190, 222); L.put(213, 'K', 70); L.put(206, 'T', 70)

# Aviones de papel sobre dos de los tejados: rebotar en ellos da una vuelta más de gotas.
L.at(141, 27, 'A'); L.column(141, 23, 15, 2)
L.at(169, 51, 'A'); L.column(169, 47, 39, 2)

# La aguja de la azotea vecina: hay que entrar volando. Necesita más cielo: cuatro filas nuevas arriba.
L.g = [['.'] * L.w for _ in range(4)] + L.g; L.h += 4
L.block(117, 126, 0, 13); L.carve(117, 124, 3, 11); L.at(121, 7, 'Z')
for y in (3, 5, 7, 9): L.cracked(117, y)

# Subida entera por la torre, probada con los seis (x en casillas; el bot normal toma el ascensor de afuera):
#   calle 36, 41, 47, 55 · tubos 68, 75, 82 (el coro queda a la izquierda del tercero: página) · salir a la derecha
#   107, luces 112, 117, 122, cornisa 125 · volver por las luces 119, 113, 107 · sala 95, 87, luces 85, 81, 76, 71 ·
#   ascensor 65 · balcones 57, 49, 44, 51, 54, 62 · péndulo 71 -> 85, luces 88, 96 · ascensor 100 · azotea 106 · bajada.

if __name__ == '__main__':
    L.save('ciudad_2', 'La torre del ritmo', star='pedro', hints=[
        '¿El Tintero te tira tinta? ¡Devuélvesela con el pincel!',
        'El ascensor va directo. ¿O te atreves con la torre?',
        '¡Pedro! Corre, salta y embiste esa ventana agrietada.'])

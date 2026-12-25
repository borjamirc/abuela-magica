"""La gran carrera · el carrito corre solo.

UNA IDEA: la velocidad. El carrito va a 14 casillas por segundo y nunca hay un muro sin hipopótamo.
Todo se ve al menos un segundo antes, y las gotas dibujan la línea de carrera.

  1. Se enseña    la bajada, saltar por gusto, púas, dos zanjas, pintar una página al pasar.
  2. Se practica  dos pisos, los hipopótamos que suben la cuesta, la flecha y el salto largo,
                  el puente de arenisca que se cae detrás.
  3. Se combina   puentes de lápiz que se pintan en marcha (si no, se rueda por abajo),
                  el hoyo que no era un hoyo, y la línea de arriba: la de la estrella.
  4. Se remata    tres cuestas de hipopótamos hasta las nubes, islas en cadena, la gran bajada, y
                  tres flechas para volar por encima de la manada hasta la meta.

Páginas: fácil, de pie en el camino; media, arriba del puente de lápiz; difícil, dentro del hoyo
(no hay que saltarlo: una gota suelta apunta hacia abajo).
Estrella: pintar los dos bocetos, subirse, saltar al camino alto y volar con su flecha.
"""
from kit import Level

W, H = 1000, 53
L = Level(W, H, floor=40)
x, top = 0, 15


def road(n, step=0, ch='G'):
    """Camino de `n` casillas; step > 0 baja esas filas antes de empezar. Devuelve dónde empezó."""
    global x, top
    top += step
    L.fill(x, x + n, top, H, ch); x += n
    return x - n


def deck(x0, x1, row, thick=3):
    """Camino en el aire: por debajo también se rueda."""
    L.block(x0, x1, row, row + 1, 'G')
    for i in range(1, thick): L.block(x0 + i, x1 - i, row + i, row + i + 1, 'R')


def slope(steps, run=4):
    """Bajada: escalones de una fila, con su hilera de gotas."""
    for _ in range(steps):
        road(run, 1); L.at(x - run // 2, top - 2, 'm')


def gap(n, fall=0, height=4):
    """Hueco con las gotas del salto. `fall`: cuánto más abajo sigue el camino."""
    global x, top
    L.arc(x - 2, top - 3, x + n + 2, top + fall - 3, height)
    x += n; top += fall


def hop(at, n=10): L.arc(at, top - 2, at + n, top - 2, 3)


def climb(rows=8):
    """Cuesta: tres hipopótamos y una pared; pises el que pises, subes."""
    global top
    a = road(14)
    for i in (3, 7, 12): L.put(a + i, 'B')
    L.arc(a + 5, top - 7, a + 13, top - rows - 3, 1)
    top -= rows


# --- 1. Se enseña ---------------------------------------------------------------------------
road(22); L.put(4, 'P'); L.put(9, 'T'); L.tip(15, top - 4); L.drops(12, 22, top - 1)
slope(7)
road(24); L.put(x - 20, 'T'); hop(x - 13, 11)
a = road(24); L.spikes(a + 6, a + 8); hop(a + 2)
gap(5, 1); road(20); L.put(x - 8, 'T')
gap(6, 1); a = road(28); L.tip(a + 9, top - 4); L.put(a + 19, 'X'); L.put(a + 25, 'T')

# --- 2. Se practica --------------------------------------------------------------------------
slope(3)
a = road(76); L.put(a + 3, 'S')                                                  # dos pisos
L.put(a + 26, 'H'); L.spikes(a + 44, a + 46); L.put(a + 62, 'H')
hop(a + 40)
L.ledge(a + 15, a + 31, top - 5); L.ledge(a + 35, a + 51, top - 9); L.ledge(a + 56, a + 74, top - 7)
L.drops(a + 17, a + 30, top - 6); L.arc(a + 30, top - 8, a + 37, top - 11, 1); L.drops(a + 39, a + 51, top - 10); L.drops(a + 58, a + 74, top - 8)
climb()
road(12); L.put(x - 7, 'T')
a = road(12); L.put(a + 8, '>')
gap(12, 3); a = road(24); L.put(a + 19, 'T')
a = x; L.crumble(a, top, 8); x += 32                                              # la arenisca
L.drops(a + 2, a + 10, top - 2); hop(a + 11); L.drops(a + 23, a + 31, top - 2)
road(20); L.put(x - 5, 'H')

# --- 3. Se combina ----------------------------------------------------------------------------
a = road(20); L.put(a + 6, 'S'); L.put(a + 11, 'T')
b = x                                                                              # el puente de lápiz
L.ground(b, b + 76, top + 9)
L.sketch(b + 4, top - 1); L.sketch(b + 8, top - 1); L.arc(b - 2, top - 3, b + 7, top - 3, 3)
deck(b + 12, b + 36, top); L.put(b + 27, 'X', top - 6)
L.sketch(b + 40, top - 1); L.sketch(b + 44, top - 1); L.arc(b + 34, top - 3, b + 43, top - 3, 3)
deck(b + 48, b + 64, top); L.drops(b + 51, b + 63, top - 1); L.put(b + 57, 'h', top - 6)
L.trail(b + 12, b + 24, 2, below=top + 4); L.put(b + 34, 'Y', top + 4); L.spikes(b + 58, b + 60, top + 4)
x, top = b + 76, top + 9
road(14)
b = x                                                                              # el hoyo que no era
L.ground(b, b + 44, top + 10); deck(b + 7, b + 44, top, 4)
L.arc(b - 2, top - 3, b + 9, top - 3, 4); L.column(b + 5, top + 5, top, 2)
L.put(b + 17, 'T', top - 9); L.put(b + 28, 'H', top - 6)
L.trail(b + 10, b + 20, 2, below=top + 5); L.put(b + 27, 'X', top + 5)
L.arc(b + 43, top - 2, b + 54, top + 8, 2)
x, top = b + 44, top + 10
road(12); L.put(x - 6, 'T')
a = road(84)                                                                       # la línea de arriba
L.tip(a + 5, top - 4)
L.sketch(a + 24, top - 3); L.sketch(a + 28, top - 3); L.arc(a + 20, top - 3, a + 27, top - 5, 3)
L.ledge(a + 36, a + 62, top - 8); L.drops(a + 38, a + 58, top - 9, 3); L.at(a + 59, top - 9, '>')
L.at(a + 70, top - 14, 'Z')
L.put(a + 44, 'J', top - 6); L.spikes(a + 60, a + 62, top - 6); hop(a + 56); L.put(a + 76, 'H')

# --- 4. Se remata -------------------------------------------------------------------------------
climb(); road(5); climb(); road(5); climb()
a = road(20); L.put(a + 3, 'S'); L.put(a + 9, 'T'); L.tip(a + 14, top - 4)
for i in range(3):                                                                 # islas en cadena
    x += 4
    deck(x, x + 10, top, 4); L.put(x + 6, 'B')
    L.arc(x + 6, top - 5, x + 20, top - 4, 6)
    x += 10; top += 1
x += 4
road(18); L.put(x - 11, 'T')
slope(8, 3)
a = road(20); L.drops(a + 2, a + 10, top - 1); L.put(a + 10, '>'); L.put(a + 14, '>'); L.put(a + 18, '>')
b = x
L.ground(b, b + 16, top + 14)
for i in (2, 6, 10, 14): L.put(b + i, 'B', top + 8)
L.arc(b - 1, top - 3, b + 18, top + 2, 6)
x, top = b + 16, top + 5
a = road(48)
for i in range(2): L.arc(a + 10 + 13 * i, top - 2, a + 20 + 13 * i, top - 2, 3)
L.put(a + 6, 'T'); L.put(a + 26, 'T'); L.put(a + 42, 'K')

for r in L.g: del r[x:]
L.w = x
for cx in range(L.w):                                                              # vetas del cañón: solo dibujo
    for y in range(4, H):
        if L.g[y][cx] == 'G' and all(L.g[y - i][cx] in 'GR' for i in (1, 2, 3)) and (y + (cx // 23) % 2) % 9 in (0, 1, 2):
            L.g[y][cx] = 'R'

if __name__ == '__main__':
    import sys
    L.save('sabana_3', 'La gran carrera', mode='cart', hints=[
        '¡Agárrate! El carrito corre solo. Tú saltas.',
        '¡Pinta sin frenar! Hay algo en el camino.',
        'Pinta las tablas y sube al camino de arriba.',
        '¡La última bajada! Vuela por encima de la manada.',
    ])
    if len(sys.argv) > 1: L.picture(sys.argv[1])

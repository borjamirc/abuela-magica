"""Kit para escribir niveles como código y guardarlos en el texto que lee el juego.

    from kit import Level
    L = Level(260, 34, floor=28)          # ancho, alto, fila del suelo
    L.ground(0, 40); L.put(3, 'P'); ...
    L.save('jardin_1', 'Entre gigantes', star='francisco', hints=['...'])

(x, fila) son casillas de 16 px; la fila crece hacia abajo. `ground(x0, x1, top)`
llena desde la fila `top` hasta abajo: los pies quedan sobre `top`. Los rangos
no incluyen x1. Reglas y letras: docs/DISENO.md.

Alcance (GAME.MOVE): salto completo 6,7 casillas de alto y ~9 de largo; un borde
atrapa los pies hasta 1 casilla por debajo. Rebote ~11,9 de alto.
"""
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SOLID = 'GRI'
STAND = set('PHYJNUESKTBX^>!')               # van apoyados en la casilla de abajo


class Level:
    def __init__(self, w, h=34, floor=None):
        self.w, self.h = w, h
        self.floor = floor if floor is not None else h - 6
        self.g = [['.'] * w for _ in range(h)]

    # --- terreno -------------------------------------------------------------
    def fill(self, x0, x1, top, bottom, ch):
        """Rectángulo macizo: filas top..bottom-1."""
        for y in range(max(0, top), min(self.h, bottom)):
            for x in range(max(0, x0), min(self.w, x1)):
                self.g[y][x] = ch

    def ground(self, x0, x1, top=None): self.fill(x0, x1, self.floor if top is None else top, self.h, 'G')
    def rock(self, x0, x1, top=None): self.fill(x0, x1, self.floor if top is None else top, self.h, 'R')

    def ice(self, x0, x1, top=None):
        """Suelo con la primera fila resbalosa."""
        top = self.floor if top is None else top
        self.ground(x0, x1, top); self.fill(x0, x1, top, top + 1, 'I')

    def block(self, x0, x1, top, bottom, ch='R'): self.fill(x0, x1, top, bottom, ch)
    def carve(self, x0, x1, top, bottom): self.fill(x0, x1, top, bottom, '.')
    def pit(self, x0, x1): self.carve(x0, x1, 0, self.h)

    def tunnel(self, x0, x1, bottom, height=2):
        """Pasadizo excavado; `bottom` = fila del piso (sigue maciza). 2 de alto = solo Baltazar."""
        self.carve(x0, x1, bottom - height, bottom)

    def ledge(self, x0, x1, row):
        for x in range(x0, x1): self.g[row][x] = '='

    def stairs(self, x0, top0, steps, run=4, rise=2, ch='G'):
        """Escalones: cada uno `run` de ancho, `rise` más alto (rise<0 baja). Devuelve (x, top) final."""
        x, top = x0, top0
        for _ in range(steps):
            top -= rise
            self.fill(x, x + run, top, self.h, ch); x += run
        return x, top

    # --- objetos ---------------------------------------------------------------
    def surface(self, x, below=0):
        """Primera fila libre con algo donde pararse debajo, buscando desde `below`."""
        for y in range(below, self.h - 1):
            if self.g[y][x] in '.m' and self.g[y + 1][x] in SOLID + '=': return y
        raise ValueError(f'sin piso en x={x}')

    def at(self, x, row, ch):
        cur = self.g[row][x]
        assert cur in '.m', f'({x},{row}) ya tiene {cur!r}, no cabe {ch!r}'
        self.g[row][x] = ch

    def put(self, x, ch, below=0):
        """Apoya un objeto en el primer piso que haya bajo la fila `below`."""
        self.at(x, self.surface(x, below), ch)

    def sketch(self, x, row, fades=False): self._wide(x, row, 4, 'd' if fades else 'D')
    def crumble(self, x, row, n=1):
        for i in range(n): self._wide(x + 4 * i, row, 4, 'C')
    def beat(self, x, row, group): self._wide(x, row, 4, str(group))
    def beats(self, x, row, n, gap=0, first=1):
        for i in range(n): self.beat(x + i * (4 + gap), row, first if i % 2 == 0 else 3 - first)
    def cracked(self, x, row):
        self._wide(x, row, 2, 'Q')
        assert all(self.g[row + 1][x + i] in '.m' for i in range(2)), f'Q tapado en {x},{row}'

    def _wide(self, x, row, n, ch):
        for i in range(n):
            assert self.g[row][x + i] in '.m', f'{ch} choca en ({x + i},{row}) con {self.g[row][x + i]!r}'
            self.g[row][x + i] = '.'
        self.g[row][x] = ch

    def slider(self, x, row, travel):
        self.at(x, row, 'M')
        for i in range(1, travel + 1): self.at(x + i, row, '-')

    def lift(self, x, row, travel): self._up(x, row, travel, 'V')
    def jet(self, x, row, travel):
        """Chorro de 3 de ancho (x..x+2); `row` = base, sube `travel` filas."""
        self._up(x, row, travel, 'u')
    def _up(self, x, row, travel, ch):
        self.at(x, row, ch)
        for i in range(1, travel + 1): self.at(x, row - i, '|')

    def kite(self, x, row): self.at(x, row, 'W')
    def tip(self, x, row=None):
        self.at(x, (self.surface(x) - 4) if row is None else row, '?')
    def spikes(self, x0, x1, below=0):
        for x in range(x0, x1): self.put(x, '^', below)

    # --- gotas --------------------------------------------------------------------
    def drops(self, x0, x1, row, step=2):
        for x in range(x0, x1, step):
            if self.g[row][x] == '.': self.g[row][x] = 'm'

    def trail(self, x0, x1, step=3, below=0, up=0):
        """Gotas a ras de suelo."""
        for x in range(x0, x1, step):
            y = self.surface(x, below) - up
            if self.g[y][x] == '.': self.g[y][x] = 'm'

    def arc(self, x0, y0, x1, y1, height=3, step=2):
        """Gotas siguiendo un salto de (x0,y0) a (x1,y1)."""
        n = x1 - x0
        for i in range(0, n + 1, step):
            t = i / n
            y = round(y0 + (y1 - y0) * t - height * 4 * t * (1 - t))
            if 0 <= y < self.h and self.g[y][x0 + i] == '.': self.g[y][x0 + i] = 'm'

    def column(self, x, y0, y1, step=2):
        """Gotas hacia arriba (rebotes, chorros)."""
        for y in range(y0, y1, -step):
            if self.g[y][x] == '.': self.g[y][x] = 'm'

    # --- revisión y guardado ----------------------------------------------------------
    def problems(self):
        g, out, busy = self.g, [], set()
        find = lambda chars: [(x, y, g[y][x]) for y in range(self.h) for x in range(self.w) if g[y][x] in chars]
        for ch, n in (('P', 1),):
            if len(find(ch)) != n: out.append(f'debe haber {n} {ch}')
        for x, y, ch in find(STAND_STR):
            if y + 1 >= self.h or g[y + 1][x] not in SOLID + '=': out.append(f'{ch} flota en ({x},{y})')
        for x, y, ch in find('=CDd12MVXBSKu'):
            if ch == '=': busy.add((x, y + 1)); continue
            if ch in 'CDd12': busy |= {(x + i, y + j) for i in range(4) for j in (0, 1)}
            elif ch == 'M':
                t = 0
                while x + 1 + t < self.w and g[y][x + 1 + t] == '-': t += 1
                busy |= {(x + i, y + j) for i in range(5 + t) for j in (0, 1)}
            elif ch == 'V':
                t = 0
                while y - 1 - t >= 0 and g[y - 1 - t][x] == '|': t += 1
                busy |= {(x + i, y + j) for i in range(5) for j in range(-t, 2)}
            elif ch in 'XB': busy |= {(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0)}
            elif ch == 'S': busy |= {(x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0)}
            elif ch == 'K': busy |= {(x + i, y + j) for i in range(-2, 3) for j in range(-5, 1)}
        out += [f'gota tapada en ({x},{y})' for x, y, _ in find('m') if (x, y) in busy]
        return out

    def text(self, title, star=None, mode=None, boss=None, hints=()):
        head = [f'# {title}', '# Una letra = una casilla de 16 px. Que significa cada una: docs/DISENO.md']
        if star: head.append(f'#star: {star}')
        if mode: head.append(f'#mode: {mode}')
        if boss: head.append(f'#boss: {boss}')
        head += [f'#hint: {h}' for h in hints]
        return '\n'.join(head + [''.join(r) for r in self.g]) + '\n'

    def save(self, stage, title, **info):
        bad = self.problems()
        count = lambda ch: sum(r.count(ch) for r in self.g)
        if len(info.get('hints', ())) != count('?'): bad.append(f"{count('?')} '?' y {len(info.get('hints', ()))} pistas")
        if not info.get('boss'):
            for ch, n in (('X', 3), ('K', 1)):
                if count(ch) != n: bad.append(f'debe haber {n} {ch}, hay {count(ch)}')
        elif count('!') != 1: bad.append('falta el jefe !')
        with open(os.path.join(ROOT, 'levels', stage + '.txt'), 'w', encoding='utf-8', newline='\n') as fh:
            fh.write(self.text(title, **info))
        used = {ch: count(ch) for ch in 'mXZSBWMVuCDdQ12^>HYJFNAUEOhT' if count(ch)}
        print(f'{stage}: {self.w}x{self.h}', used)
        for b in bad: print('   !!', b)
        return not bad

    def picture(self, path, scale=4):
        """Vista general en PNG, partida en franjas."""
        from PIL import Image
        C = {'G': (110, 160, 70), 'R': (170, 140, 110), 'I': (150, 220, 255), '=': (235, 190, 90), 'm': (90, 200, 255),
             'X': (255, 255, 255), 'Z': (255, 200, 0), 'S': (60, 90, 230), 'K': (255, 80, 200), 'P': (255, 255, 0), 'T': (40, 90, 40),
             'B': (255, 120, 200), 'W': (255, 60, 60), 'M': (0, 200, 120), 'V': (0, 200, 120), '-': (0, 90, 60), '|': (0, 90, 60),
             'u': (120, 255, 255), 'C': (255, 140, 0), 'D': (190, 190, 210), 'd': (140, 140, 170), 'Q': (120, 70, 40),
             '1': (255, 90, 180), '2': (60, 230, 255), '^': (255, 0, 0), '>': (255, 170, 0), '?': (255, 255, 160), 'h': (255, 90, 120), '!': (255, 0, 0)}
        per = 130
        n = (self.w + per - 1) // per
        im = Image.new('RGB', (per * scale * 2, (self.h * scale * 2 + 8) * n), (24, 22, 40))
        px = im.load()
        s = scale * 2
        for y, r in enumerate(self.g):
            for x, ch in enumerate(r):
                if ch == '.': continue
                c = C.get(ch, (200, 60, 255))                       # enemigos en violeta
                w = {'C': 4, 'D': 4, 'd': 4, '1': 4, '2': 4, 'M': 5, 'V': 5, 'Q': 2}.get(ch, 1)
                ox, oy = (x % per) * s, (x // per) * (self.h * s + 8) + y * s
                for a in range(s * w):
                    for b in range(s * 2 if ch == 'Q' else s):
                        if ox + a < im.width and oy + b < im.height: px[ox + a, oy + b] = c
        im.save(path)


STAND_STR = ''.join(STAND)

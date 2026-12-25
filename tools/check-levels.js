// node tools/check-levels.js [etapa...] -- revisa los mapas sin abrir el juego:
// letras validas, objetos apoyados, conteos, pistas y huecos del suelo.
// No juzga si se puede llegar: de eso se encarga tools/playtest.js.
const fs = require('node:fs');
const path = require('node:path');
global.window = global;
require('../js/characters.js');
require('../js/story.js');
require('../js/level.js');

const root = path.join(__dirname, '..');
const only = process.argv.slice(2);
let bad = 0;
for (const stage of GAME.STAGES) {
  if (only.length && !only.includes(stage.id)) continue;
  const file = path.join(root, stage.level), errors = [];
  if (!fs.existsSync(file)) { console.log(`${stage.id}: FALTA el mapa`); bad++; continue; }
  const meta = JSON.parse(fs.readFileSync(path.join(root, stage.world.art, 'world.json'), 'utf8'));
  GAME.Level.configure(meta.tileset);
  const text = fs.readFileSync(file, 'utf8');
  const { w, h, data, objects, info } = GAME.Level.parse(text);
  const rows = text.split(/\r?\n/).filter(r => r && r[0] !== '#');
  const allowed = '.=-|' + GAME.Level.OBJECTS + Object.keys(meta.tileset.terrain).join('');
  rows.forEach((row, y) => {
    if (row.length !== w) errors.push(`fila ${y}: ${row.length} de ${w} casillas`);
    for (let x = 0; x < row.length; x++) if (!allowed.includes(row[x])) errors.push(`letra '${row[x]}' en (${x},${y})`);
  });
  const n = t => objects.filter(o => o.type === t).length;
  const want = (t, c) => { if (n(t) !== c) errors.push(`${n(t)} '${t}', deben ser ${c}`); };
  want('P', 1);
  if (stage.boss) want('!', 1); else { want('X', 3); want('K', 1); want('Z', 1); }
  if (n('?') !== info.hints.length) errors.push(`${n('?')} '?' para ${info.hints.length} pistas`);
  if ((info.boss || null) !== stage.boss) errors.push(`#boss: ${info.boss}, la historia dice ${stage.boss}`);
  if ((info.mode || null) !== stage.mode) errors.push(`#mode: ${info.mode}, la historia dice ${stage.mode}`);
  for (const o of objects) {
    if ('PXKSB^>YHJNUET!'.includes(o.type) && !(data[o.ty + 1] && data[o.ty + 1][o.tx] >= 0)) errors.push(`'${o.type}' flota en (${o.tx},${o.ty})`);
  }
  const foes = 'HYJFNAUEO'.split('').reduce((s, t) => s + n(t), 0);
  const kinds = 'HYJFNAUEO'.split('').filter(t => n(t)).join('');
  console.log(`${errors.length ? 'MAL ' : 'ok  '} ${stage.id.padEnd(13)} ${w}x${h}  gotas ${n('m')}  sombreros ${n('S')}  enemigos ${foes} (${kinds})`);
  errors.slice(0, 8).forEach(e => console.log('       ' + e));
  bad += errors.length;
}
process.exitCode = bad ? 1 : 0;

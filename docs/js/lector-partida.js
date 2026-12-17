// Lee el archivo de partida "main" de Rubí Omega / Zafiro Alfa (el que guarda Azahar).
// Todo ocurre en el navegador: el archivo NO se sube a ningún sitio.
// Formato documentado por PKHeX (github.com/kwsch/PKHeX): SAV6AO.cs, PokeCrypto.cs, PK6.cs.

export const TAM_ORAS = 0x76000;
const OFS = {
  estado: 0x14000,     // MyStatus: juego (+4) y nombre del entrenador (+0x48)
  medallas: 0x4200 + 0xC,
  equipo: 0x14200,     // 6 huecos de 0x104 bytes; número de Pokémon en +6*0x104
  cajas: 0x33000,      // 31 cajas x 30 huecos de 0xE8 bytes
};
const TAM_GUARDADO = 0xE8, TAM_EQUIPO = 0x104;
const JUEGOS = { 26: 'Zafiro Alfa', 27: 'Rubí Omega' };

const POS_BLOQUES = [
  0,1,2,3, 0,1,3,2, 0,2,1,3, 0,3,1,2, 0,2,3,1, 0,3,2,1, 1,0,2,3, 1,0,3,2,
  2,0,1,3, 3,0,1,2, 2,0,3,1, 3,0,2,1, 1,2,0,3, 1,3,0,2, 2,1,0,3, 3,1,0,2,
  2,3,0,1, 3,2,0,1, 1,2,3,0, 1,3,2,0, 2,1,3,0, 3,1,2,0, 2,3,1,0, 3,2,1,0,
  0,1,2,3, 0,1,3,2, 0,2,1,3, 0,3,1,2, 0,2,3,1, 0,3,2,1, 1,0,2,3, 1,0,3,2,
];

// XOR con el generador pseudoaleatorio del juego, de 2 en 2 bytes.
function cifrarXor(b, inicio, fin, semilla) {
  let s = semilla >>> 0;
  for (let i = inicio; i < fin; i += 2) {
    s = (Math.imul(0x41C64E6D, s) + 0x6073) >>> 0;
    const x = s >>> 16;
    b[i] ^= x & 0xFF; b[i + 1] ^= x >>> 8;
  }
}

export function descifrarPK6(cifrado) {
  const b = Uint8Array.from(cifrado);
  const dv = new DataView(b.buffer);
  const ec = dv.getUint32(0, true), sv = (ec >>> 13) & 31;
  cifrarXor(b, 8, TAM_GUARDADO, ec);
  if (b.length > TAM_GUARDADO) cifrarXor(b, TAM_GUARDADO, b.length, ec);
  // Reordenar los 4 bloques de 56 bytes: el bloque i sale de la posición POS_BLOQUES[sv*4+i].
  const orig = b.slice(8, TAM_GUARDADO);
  for (let i = 0; i < 4; i++) b.set(orig.subarray(POS_BLOQUES[sv * 4 + i] * 56, POS_BLOQUES[sv * 4 + i] * 56 + 56), 8 + i * 56);
  return b;
}

// Operación inversa (solo se usa en las pruebas para fabricar partidas de ejemplo).
export function cifrarPK6(claro) {
  const b = Uint8Array.from(claro);
  const ec = new DataView(b.buffer).getUint32(0, true), sv = (ec >>> 13) & 31;
  const orig = b.slice(8, TAM_GUARDADO);
  for (let i = 0; i < 4; i++) b.set(orig.subarray(i * 56, i * 56 + 56), 8 + POS_BLOQUES[sv * 4 + i] * 56);
  cifrarXor(b, 8, TAM_GUARDADO, ec);
  if (b.length > TAM_GUARDADO) cifrarXor(b, TAM_GUARDADO, b.length, ec);
  return b;
}

function sumaControl(b) {
  const dv = new DataView(b.buffer, b.byteOffset);
  let s = 0;
  for (let i = 8; i < TAM_GUARDADO; i += 2) s = (s + dv.getUint16(i, true)) & 0xFFFF;
  return s;
}

function texto(b, ofs, max = 0x1A) {
  let r = '';
  for (let i = 0; i < max; i += 2) {
    const c = b[ofs + i] | (b[ofs + i + 1] << 8);
    if (!c) break;
    r += String.fromCharCode(c);
  }
  return r.replace(/[-]/g, '').trim(); // quita símbolos especiales de la fuente del juego
}

function nivelPorExp(pokedex, especie, exp) {
  const g = pokedex.porId.get(especie)?.g, tabla = pokedex.exp?.[g];
  if (!tabla) return null;
  let n = 1;
  while (n < 100 && exp >= tabla[n]) n++;
  return n;
}

// Convierte los 232/260 bytes descifrados en una ficha del Dúo Locke.
export function leerPK6(b, pokedex) {
  const dv = new DataView(b.buffer, b.byteOffset);
  const especie = dv.getUint16(0x08, true);
  if (!especie) return null;
  const iv = dv.getUint32(0x74, true);
  const sp = pokedex.porId.get(especie);
  const exp = dv.getUint32(0x10, true);
  const enEquipo = b.length > TAM_GUARDADO;
  const p = {
    especie,
    valido: dv.getUint16(0x06, true) === sumaControl(b) && especie <= 721,
    huevo: ((iv >>> 30) & 1) === 1,
    mote: ((iv >>> 31) & 1) === 1 ? texto(b, 0x40) : '',
    // El nivel se calcula con la experiencia (vale en equipo y caja); si falla, se usa el del equipo.
    nivel: nivelPorExp(pokedex, especie, exp) || (enEquipo ? b[0xEC] : 1),
    tipos: sp ? [...sp.t] : [],
    habilidad: pokedex.habPorId?.[b[0x14]] || '',
    movimientos: [0x5A, 0x5C, 0x5E, 0x60].map(o => pokedex.movPorId?.[dv.getUint16(o, true)] || ''),
    pid: dv.getUint32(0x18, true),
    ec: dv.getUint32(0x00, true),
  };
  if (enEquipo) { p.ps = dv.getUint16(0xF0, true); p.psMax = dv.getUint16(0xF2, true); }
  return p;
}

// Lee la partida completa.
export function leerPartida(buffer, pokedex) {
  const b = new Uint8Array(buffer);
  if (b.length !== TAM_ORAS) {
    throw new Error(`Este archivo no parece una partida de Rubí Omega / Zafiro Alfa (tamaño ${b.length.toLocaleString('es-ES')} bytes; se esperaban ${TAM_ORAS.toLocaleString('es-ES')}). Elige el archivo llamado "main".`);
  }
  const juego = JUEGOS[b[OFS.estado + 4]];
  if (!juego) throw new Error('El archivo tiene el tamaño correcto pero no es de Rubí Omega / Zafiro Alfa.');
  const bitsMedallas = b[OFS.medallas];
  const leerHueco = (ofs, tam) => {
    const raw = b.subarray(ofs, ofs + tam);
    if (raw.every(x => x === 0)) return null;
    const p = leerPK6(descifrarPK6(raw), pokedex);
    return p && p.valido && !p.huevo ? p : null;
  };
  const nEquipo = Math.min(6, b[OFS.equipo + 6 * TAM_EQUIPO]);
  const equipo = [];
  for (let i = 0; i < nEquipo; i++) { const p = leerHueco(OFS.equipo + i * TAM_EQUIPO, TAM_EQUIPO); if (p) equipo.push(p); }
  const caja = [];
  for (let i = 0; i < 31 * 30; i++) { const p = leerHueco(OFS.cajas + i * TAM_GUARDADO, TAM_GUARDADO); if (p) caja.push(p); }
  return {
    juego,
    entrenador: texto(b, OFS.estado + 0x48),
    medallas: Array.from({ length: 8 }, (_, i) => ((bitsMedallas >> i) & 1) === 1),
    equipo, caja,
  };
}

// Compara lo leído con lo registrado en la web y propone cambios (no aplica nada).
// Empareja por "ec" (identificador único de cada Pokémon en el juego).
export function compararConRegistro(partida, jugador) {
  const registrados = jugador.pokemon || [];
  const porEc = new Map(registrados.filter(p => p.ec != null).map(p => [p.ec, p]));
  const cambios = [];
  const vistos = new Set();
  const todos = [...partida.equipo.map(p => ({ ...p, estado: 'equipo' })), ...partida.caja.map(p => ({ ...p, estado: 'caja' }))];
  // Pokémon apuntados a mano antes de importar (sin "ec"): se emparejan por especie.
  const sinEc = registrados.filter(p => p.ec == null && p.estado !== 'muerto');
  for (const p of todos) {
    let r = porEc.get(p.ec), vincula = false;
    if (!r) {
      const i = sinEc.findIndex(x => Number(x.especie) === p.especie);
      if (i >= 0) { r = sinEc.splice(i, 1)[0]; vincula = true; }
    }
    vistos.add(p.ec);
    const debilitado = p.estado === 'equipo' && p.ps === 0;
    if (!r) { cambios.push({ tipo: 'nuevo', p, debilitado }); continue; }
    if (r.estado === 'muerto') continue; // un muerto sigue muerto aunque esté en la caja
    const dif = [];
    if (Number(r.nivel) !== p.nivel) dif.push(`nivel ${r.nivel} → ${p.nivel}`);
    if (Number(r.especie) !== p.especie) dif.push('ha evolucionado');
    if (r.estado !== p.estado) dif.push(p.estado === 'equipo' ? 'al equipo' : 'a la caja');
    if (JSON.stringify(r.movimientos) !== JSON.stringify(p.movimientos)) dif.push('movimientos');
    if (r.habilidad !== p.habilidad) dif.push('habilidad');
    if (vincula) dif.push('enlazado con la partida');
    if (dif.length || debilitado) cambios.push({ tipo: 'actualizar', p, r, dif, debilitado });
  }
  // Registrados con ec que ya no están en la partida (liberados / muertos sin apuntar).
  for (const r of registrados) {
    if (r.ec != null && r.estado !== 'muerto' && !vistos.has(r.ec)) cambios.push({ tipo: 'desaparecido', r });
  }
  const medallas = partida.medallas.map((m, i) => m && !jugador.medallas?.[i] ? i : -1).filter(i => i >= 0);
  return { cambios, medallasNuevas: medallas };
}

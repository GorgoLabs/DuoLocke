// Cálculos automáticos de la competición: combates, clasificación y estadísticas.
// Funciones puras: reciben los datos y devuelven resultados, sin tocar la pantalla.

export const COMBATES = [
  { n: 1, nombre: 'Primer duelo',   req: 2 },
  { n: 2, nombre: 'Segundo duelo',  req: 4 },
  { n: 3, nombre: 'Tercer duelo',   req: 6 },
  { n: 4, nombre: 'Cuarto duelo',   req: 8 },
  { n: 5, nombre: 'Gran Final',     req: 'liga' },
];

export const numMedallas = j => (j?.medallas || []).filter(Boolean).length;
export const vivos = j => (j?.pokemon || []).filter(p => p.estado !== 'muerto');
export const equipo = j => (j?.pokemon || []).filter(p => p.estado === 'equipo');
export const muertos = j => (j?.pokemon || []).filter(p => p.estado === 'muerto');

function cumple(j, req) {
  return req === 'liga' ? !!j?.ligaPokemon : numMedallas(j) >= req;
}

// Estado de cada combate obligatorio.
// bloqueado → pendiente → preparado (uno listo) → listos (los dos) → por-confirmar → jugado
export function estadoCombates(liga, jugadores) {
  const ids = liga?.miembros || [];
  return COMBATES.map(c => {
    const reg = liga?.combates?.[c.n] || {};
    const desbloqueado = ids.length === 2 && ids.every(id => cumple(jugadores[id], c.req));
    const preparados = ids.filter(id => reg.preparados?.[id]);
    let estado = 'bloqueado';
    if (reg.resultado?.confirmadoPor) estado = 'jugado';
    else if (reg.resultado) estado = 'por-confirmar';
    else if (desbloqueado) estado = preparados.length === 2 ? 'listos' : preparados.length ? 'preparado' : 'pendiente';
    const faltan = {};
    ids.forEach(id => {
      faltan[id] = c.req === 'liga' ? (jugadores[id]?.ligaPokemon ? 0 : 1) : Math.max(0, c.req - numMedallas(jugadores[id]));
    });
    // Penalización: combate pendiente y alguien ya tiene la medalla siguiente.
    const adelantados = (estado !== 'jugado' && estado !== 'bloqueado' && c.req !== 'liga')
      ? ids.filter(id => numMedallas(jugadores[id]) > c.req) : [];
    return { ...c, ...reg, desbloqueado, preparados, estado, faltan, adelantados };
  });
}

export function proximoCombate(liga, jugadores) {
  return estadoCombates(liga, jugadores).find(c => c.estado !== 'jugado') || null;
}

export function clasificacion(liga, jugadores) {
  const r = liga?.reglas?.victoria || {};
  const pv = Number(r.puntosVictoria ?? 3), pe = Number(r.puntosEmpate ?? 1);
  const filas = (liga?.miembros || []).map(id => ({
    id, nombre: jugadores[id]?.nombre || '¿?', v: 0, d: 0, e: 0, puntos: 0,
    medallas: numMedallas(jugadores[id]), vivos: vivos(jugadores[id]).length, muertos: muertos(jugadores[id]).length,
  }));
  for (const c of estadoCombates(liga, jugadores)) {
    if (c.estado !== 'jugado') continue;
    const g = c.resultado.ganador;
    for (const f of filas) {
      if (g === 'empate') { f.e++; f.puntos += pe; }
      else if (g === f.id) { f.v++; f.puntos += pv; }
      else f.d++;
    }
  }
  return filas.sort((a, b) => b.puntos - a.puntos || b.vivos - a.vivos || b.medallas - a.medallas);
}

export function estadisticas(j) {
  const ps = j?.pokemon || [];
  const eq = equipo(j);
  const tipos = {};
  ps.forEach(p => (p.tipos || []).forEach(t => { tipos[t] = (tipos[t] || 0) + 1; }));
  const causas = {};
  muertos(j).forEach(p => { const c = p.causaMuerte || 'Sin apuntar'; causas[c] = (causas[c] || 0) + 1; });
  const niveles = eq.map(p => Number(p.nivel) || 0);
  return {
    capturas: ps.length,
    vivos: vivos(j).length,
    muertos: muertos(j).length,
    enEquipo: eq.length,
    medallas: numMedallas(j),
    nivelMedio: niveles.length ? Math.round(niveles.reduce((a, b) => a + b, 0) / niveles.length) : 0,
    nivelMax: niveles.length ? Math.max(...niveles) : 0,
    supervivencia: ps.length ? Math.round((vivos(j).length / ps.length) * 100) : 100,
    tipos, causas,
  };
}

// Límite de nivel actual según medallas y reglas.
export function limiteNivel(liga, j) {
  const n = liga?.reglas?.nivel;
  if (!n?.usarLimite) return null;
  const m = numMedallas(j);
  return m >= 8 ? Number(n.limiteLiga) : Number(n.limites?.[m]);
}

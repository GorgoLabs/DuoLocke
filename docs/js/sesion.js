// Pantallas rápidas para después de jugar: "Importar partida" y "Fin de sesión".
import { leerPartida, compararConRegistro } from './lector-partida.js';
import { MEDALLAS } from './datos.js';
import { anotar } from './almacen.js';

export const RUTA_PARTIDA = 'DuoLocke\\local\\azahar\\user\\sdmc\\Nintendo 3DS\\0000…\\0000…\\title\\00040000\\0011c500\\data\\00000001\\main';

// ctx: { A, P, jug, yo, abrirDialogo, aviso, intentar, esc, sprite, uid, reglas }
export function crearSesion(ctx) {
  const { P, esc, sprite } = ctx;
  const nombreDe = p => p.mote || P.porId.get(Number(p.especie))?.n || '¿?';
  const img = id => `<img class="spr-mini" src="${sprite(id)}" alt="" onerror="this.src='img/pokeball.svg'">`;
  const ahora = () => new Date().toISOString();

  function contarEquipo(lista) { return lista.filter(p => p.estado === 'equipo').length; }

  // ---------------------------------------------------------------- IMPORTAR
  async function importarArchivo(file) {
    const partida = leerPartida(await file.arrayBuffer(), P);
    const j = ctx.jug(ctx.yo());
    const { cambios, medallasNuevas } = compararConRegistro(partida, j);
    const muerteAuto = ctx.reglas()?.debilitado?.esMuerto !== false;
    if (!cambios.length && !medallasNuevas.length) {
      ctx.aviso(`Partida de ${partida.entrenador} leída: todo está ya al día ✔`);
      return;
    }
    const fila = (c, i) => {
      if (c.tipo === 'nuevo') return `<li class="imp-fila">
        <label class="check"><input type="checkbox" name="c${i}" checked> ${img(c.p.especie)}
        <b>${esc(nombreDe(c.p))}</b> Nv ${c.p.nivel} <span class="etq nuevo">NUEVO · ${c.p.estado}</span></label>
        <input name="zona${i}" list="lista-zonas" placeholder="¿Dónde lo capturaste?" class="mini-input">
        ${c.debilitado ? `<label class="check aviso-muerte"><input type="checkbox" name="m${i}" ${muerteAuto ? 'checked' : ''}> 💀 Tiene 0 PS: marcar como muerto</label>` : ''}</li>`;
      if (c.tipo === 'actualizar') return `<li class="imp-fila">
        <label class="check"><input type="checkbox" name="c${i}" checked> ${img(c.p.especie)}
        <b>${esc(nombreDe(c.r))}</b> <span class="etq">${esc(c.dif.join(' · ') || 'sin cambios')}</span></label>
        ${c.debilitado ? `<label class="check aviso-muerte"><input type="checkbox" name="m${i}" ${muerteAuto ? 'checked' : ''}> 💀 Tiene 0 PS: marcar como muerto</label>` : ''}</li>`;
      return `<li class="imp-fila"><div>${img(c.r.especie)} <b>${esc(nombreDe(c.r))}</b>
        <span class="etq aviso">ya no está en la partida</span></div>
        <select name="d${i}" class="mini-input"><option value="">Dejarlo como está</option>
        <option value="muerto">Ha muerto</option><option value="liberado">Lo he liberado (borrar)</option></select></li>`;
    };
    ctx.abrirDialogo(`<h2>📥 Importar partida</h2>
      <p class="sub">${esc(partida.juego)} · Entrenador <b>${esc(partida.entrenador)}</b> ·
        ${partida.medallas.filter(Boolean).length} medallas · ${partida.equipo.length} en el equipo · ${partida.caja.length} en cajas.
        Revisa los cambios y pulsa <b>Aplicar</b>. El archivo no se ha subido a ningún sitio.</p>
      ${medallasNuevas.length ? `<h3>🏅 Medallas nuevas</h3><div class="fila">${medallasNuevas.map(i =>
        `<label class="check"><input type="checkbox" name="med${i}" checked> ${esc(MEDALLAS[i].n)} (${esc(MEDALLAS[i].lider)})</label>`).join('')}</div>` : ''}
      ${cambios.length ? `<h3>Pokémon</h3><ul class="imp-lista">${cambios.map(fila).join('')}</ul>` : ''}
      <p class="sub">Los tipos salen de la Pokédex original: en randomizer, revísalos después en la ficha.</p>
      <div class="fila"><button class="boton" value="ok">Aplicar</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button></div>`,
    async d => ctx.intentar(() => aplicarImportacion(partida, cambios, medallasNuevas, d), 'Partida importada'));
  }

  async function aplicarImportacion(partida, cambios, medallasNuevas, d) {
    const notas = [];
    const yoN = ctx.jug(ctx.yo()).nombre;
    await ctx.A.actualizarJugador(ctx.yo(), j => {
      j.pokemon = j.pokemon || [];
      medallasNuevas.forEach(i => { if (d['med' + i]) { j.medallas[i] = true; notas.push([`${yoN} ha ganado la Medalla ${MEDALLAS[i].n} (${MEDALLAS[i].lider})`, 'medalla']); } });
      cambios.forEach((c, i) => {
        if (c.tipo === 'desaparecido') {
          const idx = j.pokemon.findIndex(x => x.id === c.r.id);
          if (d['d' + i] === 'muerto') { Object.assign(j.pokemon[idx], { estado: 'muerto', fechaMuerte: ahora(), causaMuerte: j.pokemon[idx].causaMuerte || 'Sin apuntar' }); notas.push([`${yoN} ha perdido a ${nombreDe(c.r)} ✝`, 'muerte']); }
          if (d['d' + i] === 'liberado') j.pokemon.splice(idx, 1);
          return;
        }
        if (!d['c' + i]) return;
        const muerto = !!d['m' + i];
        if (c.tipo === 'nuevo') {
          const sp = P.porId.get(c.p.especie);
          const nuevo = { id: ctx.uid(), ec: c.p.ec, especie: c.p.especie, mote: c.p.mote, nivel: c.p.nivel, tipos: sp ? [...sp.t] : [],
            habilidad: c.p.habilidad, movimientos: c.p.movimientos, zona: (d['zona' + i] || '').trim(), estado: muerto ? 'muerto' : c.p.estado,
            fechaCaptura: ahora(), ...(muerto ? { fechaMuerte: ahora(), causaMuerte: 'Debilitado' } : {}) };
          j.pokemon.push(nuevo);
          notas.push([`${yoN} ha capturado a ${nombreDe(nuevo)}${nuevo.zona ? ` en ${nuevo.zona}` : ''}`, 'captura']);
          if (muerto) notas.push([`${yoN} ha perdido a ${nombreDe(nuevo)} ✝`, 'muerte']);
        } else {
          const x = j.pokemon.find(q => q.id === c.r.id);
          const evoluciona = Number(x.especie) !== c.p.especie;
          if (evoluciona) { x.tipos = [...(P.porId.get(c.p.especie)?.t || x.tipos)]; notas.push([`¡El ${nombreDe(x)} de ${yoN} ha evolucionado en ${P.porId.get(c.p.especie)?.n}!`, 'captura']); }
          Object.assign(x, { ec: c.p.ec, especie: c.p.especie, nivel: c.p.nivel, habilidad: c.p.habilidad, movimientos: c.p.movimientos, mote: c.p.mote || x.mote, estado: c.p.estado });
          if (muerto) { Object.assign(x, { estado: 'muerto', fechaMuerte: ahora(), causaMuerte: x.causaMuerte || 'Debilitado' }); notas.push([`${yoN} ha perdido a ${nombreDe(x)} ✝`, 'muerte']); }
        }
      });
      if (contarEquipo(j.pokemon) > 6) throw new Error('quedarían más de 6 Pokémon en el equipo. Desmarca alguno o márcalo como muerto');
      j.ultimaSesion = ahora();
    });
    if (notas.length) await ctx.A.actualizarLiga(l => notas.forEach(([t, tipo]) => anotar(l, t, tipo, ctx.yo())));
  }

  // ---------------------------------------------------------------- FIN DE SESIÓN
  function finDeSesion() {
    const j = ctx.jug(ctx.yo());
    const vivos = (j.pokemon || []).filter(p => p.estado !== 'muerto')
      .sort((a, b) => (a.estado === 'equipo' ? 0 : 1) - (b.estado === 'equipo' ? 0 : 1));
    ctx.abrirDialogo(`<h2>⚡ Fin de sesión</h2>
      <p class="sub">Apunta en un momento lo que ha pasado hoy. Lo que no toques se queda igual.</p>
      <h3>🏅 Medallas</h3>
      <div class="medallas-check">${MEDALLAS.map((m, i) => `<label class="check chip" style="--c:${m.color}">
        <input type="checkbox" name="med${i}" ${j.medallas?.[i] ? 'checked' : ''}> ${esc(m.n)}</label>`).join('')}
        <label class="check chip"><input type="checkbox" name="liga" ${j.ligaPokemon ? 'checked' : ''}> 👑 Liga</label></div>
      <h3>🎒 Tus Pokémon</h3>
      ${vivos.length ? `<ul class="imp-lista">${vivos.map(p => `<li class="imp-fila sesion-fila">
        <div>${img(p.especie)} <b>${esc(nombreDe(p))}</b></div>
        <label>Nv <input type="number" min="1" max="100" name="n_${p.id}" value="${esc(p.nivel)}" class="mini-input nivel"></label>
        <select name="e_${p.id}" class="mini-input">${[['equipo', 'Equipo'], ['caja', 'Caja'], ['muerto', '💀 Muerto']].map(([v, t]) =>
          `<option value="${v}" ${p.estado === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <input name="c_${p.id}" placeholder="Causa (si ha muerto)" class="mini-input"></li>`).join('')}</ul>` : '<p class="vacio-txt">Aún no tienes Pokémon registrados.</p>'}
      <h3>🎯 Nuevas capturas</h3>
      ${[0, 1, 2].map(i => `<div class="fila-captura">
        <input name="ne${i}" list="lista-pokes" placeholder="Especie" class="mini-input" autocomplete="off">
        <input name="nn${i}" type="number" min="1" max="100" placeholder="Nv" class="mini-input nivel">
        <input name="nz${i}" list="lista-zonas" placeholder="Zona" class="mini-input" autocomplete="off">
        <select name="nx${i}" class="mini-input"><option value="equipo">Equipo</option><option value="caja">Caja</option></select></div>`).join('')}
      <div class="fila"><button class="boton" value="ok">💾 Guardar sesión</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button></div>`,
    async (d, form) => {
      // Validar especies antes de guardar
      for (const i of [0, 1, 2]) {
        const n = (d['ne' + i] || '').trim();
        if (n && !P.porNombre.get(n.toLowerCase())) { ctx.aviso(`"${n}" no está en la Pokédex: elígelo de la lista`, 'error'); form.elements['ne' + i].focus(); return false; }
      }
      const enEquipo = vivos.filter(p => d['e_' + p.id] === 'equipo').length + [0, 1, 2].filter(i => (d['ne' + i] || '').trim() && d['nx' + i] === 'equipo').length;
      if (enEquipo > 6) { ctx.aviso(`Pondrías ${enEquipo} Pokémon en el equipo (máximo 6)`, 'error'); return false; }
      await ctx.intentar(() => guardarSesion(d, vivos), '¡Sesión guardada!');
    });
  }

  async function guardarSesion(d, vivos) {
    const yoN = ctx.jug(ctx.yo()).nombre;
    const notas = [];
    await ctx.A.actualizarJugador(ctx.yo(), j => {
      MEDALLAS.forEach((m, i) => {
        const v = d['med' + i] === 'on';
        if (v && !j.medallas[i]) notas.push([`${yoN} ha ganado la Medalla ${m.n} (${m.lider})`, 'medalla']);
        j.medallas[i] = v;
      });
      const liga = d.liga === 'on';
      if (liga && !j.ligaPokemon) notas.push([`👑 ¡${yoN} es Campeón de la Liga Pokémon!`, 'medalla']);
      j.ligaPokemon = liga;
      for (const v of vivos) {
        const x = j.pokemon.find(q => q.id === v.id); if (!x) continue;
        x.nivel = Number(d['n_' + v.id]) || x.nivel;
        const e = d['e_' + v.id];
        if (e === 'muerto' && x.estado !== 'muerto') {
          Object.assign(x, { estado: 'muerto', fechaMuerte: ahora(), causaMuerte: (d['c_' + v.id] || '').trim() });
          notas.push([`${yoN} ha perdido a ${nombreDe(x)}${x.causaMuerte ? ` (${x.causaMuerte})` : ''} ✝`, 'muerte']);
        } else x.estado = e;
      }
      [0, 1, 2].forEach(i => {
        const sp = P.porNombre.get((d['ne' + i] || '').trim().toLowerCase()); if (!sp) return;
        const zona = (d['nz' + i] || '').trim();
        j.pokemon.push({ id: ctx.uid(), especie: sp.id, mote: '', nivel: Number(d['nn' + i]) || 5, tipos: [...sp.t], habilidad: sp.h[0] || '',
          movimientos: ['', '', '', ''], zona, estado: d['nx' + i], fechaCaptura: ahora() });
        notas.push([`${yoN} ha capturado a ${sp.n}${zona ? ` en ${zona}` : ''}`, 'captura']);
      });
      j.ultimaSesion = ahora();
    });
    if (notas.length) await ctx.A.actualizarLiga(l => notas.forEach(([t, tipo]) => anotar(l, t, tipo, ctx.yo())));
  }

  return { importarArchivo, finDeSesion };
}

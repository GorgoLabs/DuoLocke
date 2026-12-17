// Interfaz de la web del Dúo Locke.
import { FIREBASE } from './config.js';
import { crearAlmacen, anotar } from './almacen.js';
import { MEDALLAS, ZONAS, TIPO_COLOR, sprite, arte, cargarPokedex } from './datos.js';
import { estadoCombates, proximoCombate, clasificacion, estadisticas, limiteNivel, numMedallas, equipo } from './logica.js';
import { crearSesion, RUTA_PARTIDA } from './sesion.js';
import { revisarCopiaAutomatica, marcarDescarga, ultimaDescarga, hayQueAvisar, DIAS_COPIA } from './copias.js';

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fecha = iso => iso ? new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '';
const fechaHora = iso => iso ? new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const uid = () => Math.random().toString(36).slice(2, 10);

let A;            // almacén de datos
let P;            // pokédex
let D = { liga: null, jugadores: {} };
let S;            // pantallas de sesión (importar / fin de sesión)

// ------------------------------------------------------------------ utilidades de interfaz
function aviso(texto, tipo = 'ok') {
  const t = document.createElement('div');
  t.className = `aviso aviso-${tipo}`; t.textContent = texto;
  $('#avisos').append(t);
  setTimeout(() => t.classList.add('fuera'), 2600);
  setTimeout(() => t.remove(), 3100);
}

async function intentar(fn, ok) {
  try { await fn(); if (ok) aviso(ok); }
  catch (e) { console.error(e); aviso('Error: ' + (e.message || e), 'error'); }
}

const dlg = () => $('#dialogo');
function abrirDialogo(html, alEnviar) {
  const d = dlg();
  d.innerHTML = `<form method="dialog" class="dlg">${html}</form>`;
  const f = d.querySelector('form');
  f.addEventListener('submit', async e => {
    if (e.submitter?.value === 'cancelar') return;
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(f));
    if (await alEnviar(datos, f) !== false) d.close();
  });
  d.showModal();
  return f;
}

const chipTipo = t => `<span class="tipo" style="--c:${TIPO_COLOR[t] || '#888'}">${esc(P?.tipos?.[t] || t)}</span>`;
const yo = () => A.yo;
const jug = id => D.jugadores[id] || {};
const otro = id => (D.liga?.miembros || []).find(m => m !== id);
const esMio = id => id === yo();

function imgPoke(id, clase = 'spr', grande = false) {
  return `<img class="${clase}" loading="lazy" src="${grande ? arte(id) : sprite(id)}" alt="" onerror="this.onerror=null;this.src='img/pokeball.svg'">`;
}

function medallaHTML(i, ganada, clicable) {
  const m = MEDALLAS[i], tag = clicable ? 'button' : 'span';
  return `<${tag} ${clicable ? `type="button" data-acc="medalla" data-i="${i}"` : 'role="img"'} class="medalla ${ganada ? 'ganada' : ''}"
    style="--c:${m.color}" title="Medalla ${m.n} · ${m.lider}${ganada ? ' ✔' : ''}" aria-label="Medalla ${m.n}${ganada ? ' conseguida' : ' pendiente'}">
    <span class="gema"></span><small>${m.n}</small></${tag}>`;
}

// ------------------------------------------------------------------ vistas
const VISTAS = { panel, jugador, combates, estadisticasVista, reglas, ajustes };
const NAV = [
  ['panel', 'Panel', '🏠'], ['jugador', 'Mi equipo', '🎒'], ['combates', 'Combates', '⚔️'],
  ['estadisticasVista', 'Estadísticas', '📊'], ['reglas', 'Reglas', '📜'], ['ajustes', 'Ajustes', '⚙️'],
];

function ruta() {
  const [v, arg] = location.hash.replace(/^#\/?/, '').split('/');
  return { v: VISTAS[v] ? v : 'panel', arg };
}

function pintar() {
  const main = $('#principal');
  if (A.modo === 'firebase' && !A.usuario) { main.innerHTML = pantallaEntrar(); $('#nav').innerHTML = ''; return; }
  if (A.modo === 'firebase' && !D.liga) { main.innerHTML = pantallaLiga(); $('#nav').innerHTML = ''; return; }
  const { v, arg } = ruta();
  $('#nav').innerHTML = NAV.map(([k, t, i]) =>
    `<a href="#/${k}" class="${k === v ? 'activo' : ''}"><span>${i}</span>${t}</a>`).join('');
  $('#cabecera-liga').innerHTML = `${esc(D.liga.nombre)} ${D.liga.randomizer ? '<span class="sello">RANDOMIZER</span>' : ''}`;
  $('#cabecera-yo').innerHTML = A.modo === 'local'
    ? `<select data-cambio="yo" aria-label="Jugando como">${D.liga.miembros.map(id =>
        `<option value="${id}" ${id === yo() ? 'selected' : ''}>${esc(jug(id).nombre)}</option>`).join('')}</select>`
    : `<span class="yo-nombre">${esc(jug(yo()).nombre || '')}</span>`;
  const y = scrollY;
  main.innerHTML = `<div class="vista">${VISTAS[v](arg)}</div>`;
  scrollTo(0, y);
  if (v === 'ajustes') pintarCopias();
}

async function pintarCopias() {
  const caja = $('#lista-copias'); if (!caja) return;
  try {
    const copias = await A.listarCopias();
    if (!$('#lista-copias')) return;
    caja.innerHTML = copias.length ? `<ul class="copias">${copias.map((c, i) =>
      `<li>📦 ${fechaHora(c.fecha)} <button class="mini-boton" data-acc="bajarCopia" data-i="${i}">Descargar</button></li>`).join('')}</ul>`
      : 'Aún no hay copias automáticas.';
    caja._copias = copias;
  } catch (e) { caja.textContent = 'No se pudieron leer las copias: ' + e.message; }
}

// ---------- PANEL
function tarjetaJugador(id) {
  const j = jug(id), st = estadisticas(j);
  return `<a href="#/jugador/${id}" class="tarjeta jugador-card" style="--jc:${j.color || '#3fa9ff'}">
    <div class="jc-arte">${imgPoke(j.avatar, 'arte', true)}</div>
    <h2>${esc(j.nombre)}</h2>
    <div class="medallas mini">${MEDALLAS.map((_, i) => medallaHTML(i, j.medallas?.[i], false)).join('')}</div>
    <div class="cifras">
      <div><b>${st.medallas}</b><span>medallas</span></div>
      <div><b>${st.vivos}</b><span>vivos</span></div>
      <div><b class="rojo">${st.muertos}</b><span>caídos</span></div>
    </div>
    <div class="equipo-mini">${equipo(j).map(p => imgPoke(p.especie, 'spr-mini')).join('') || '<em>Sin equipo registrado</em>'}</div>
  </a>`;
}

function textoEstado(c) {
  return {
    bloqueado: 'Bloqueado', pendiente: '¡Desbloqueado! Pendiente', preparado: 'Esperando al rival',
    listos: '¡Los dos listos! A combatir', 'por-confirmar': 'Resultado por confirmar', jugado: 'Jugado',
  }[c.estado];
}

function panel() {
  const ids = D.liga.miembros;
  const prox = proximoCombate(D.liga, D.jugadores);
  const clas = clasificacion(D.liga, D.jugadores);
  const proxHTML = !prox ? '<p>¡Todos los combates jugados! 🏆</p>' : `
    <div class="prox-titulo">${esc(prox.nombre)}</div>
    <div class="estado est-${prox.estado}">${textoEstado(prox)}</div>
    <p class="prox-req">${prox.req === 'liga' ? 'Se desbloquea al ganar la Liga Pokémon' : `Se desbloquea con ${prox.req} medallas`}</p>
    ${prox.estado === 'bloqueado' ? `<ul class="faltan">${ids.map(id =>
      `<li>${esc(jug(id).nombre)}: ${prox.faltan[id] ? `faltan <b>${prox.faltan[id]}</b>` : '✅ listo'}</li>`).join('')}</ul>` : ''}
    <a class="boton" href="#/combates">Ver combates</a>`;
  return `
  ${hayQueAvisar(jug(yo())) ? `<div class="banner">💾 Hace tiempo que no descargas una copia de la liga a tu PC.
    <button class="mini-boton" data-acc="exportar">Descargar ahora</button></div>` : ''}
  <section class="vs">
    ${ids[0] ? tarjetaJugador(ids[0]) : ''}
    <div class="vs-centro tarjeta">
      <div class="vs-logo">VS</div>
      <h3>Próximo enfrentamiento</h3>
      ${proxHTML}
    </div>
    ${ids[1] ? tarjetaJugador(ids[1]) : `<div class="tarjeta jugador-card vacio"><h2>Esperando rival…</h2>
      <p>Comparte el código de la liga desde Ajustes.</p></div>`}
  </section>
  <section class="rejilla2">
    <div class="tarjeta">
      <h3>🏆 Clasificación</h3>
      <table class="tabla"><thead><tr><th>#</th><th>Jugador</th><th>Pts</th><th>V</th><th>E</th><th>D</th><th>Vivos</th><th>Med.</th></tr></thead>
      <tbody>${clas.map((f, i) => `<tr class="${i === 0 && f.puntos > 0 ? 'lider' : ''}"><td>${i + 1}</td><td>${esc(f.nombre)}</td>
        <td><b>${f.puntos}</b></td><td>${f.v}</td><td>${f.e}</td><td>${f.d}</td><td>${f.vivos}</td><td>${f.medallas}</td></tr>`).join('')}</tbody></table>
    </div>
    <div class="tarjeta">
      <h3>📰 Últimas novedades</h3>
      <ul class="historial">${(D.liga.historial || []).slice(0, 8).map(h =>
        `<li class="h-${h.tipo}"><time>${fecha(h.fecha)}</time>${esc(h.texto)}</li>`).join('') || '<li>Nada todavía</li>'}</ul>
    </div>
  </section>`;
}

// ---------- JUGADOR
function tarjetaPokemon(p, propio, lim) {
  const sp = P.porId.get(Number(p.especie));
  const supera = lim && Number(p.nivel) > lim && p.estado !== 'muerto';
  return `<article class="poke ${p.estado}" style="--c1:${TIPO_COLOR[p.tipos?.[0]] || '#888'};--c2:${TIPO_COLOR[p.tipos?.[1] || p.tipos?.[0]] || '#888'}">
    <div class="poke-img">${imgPoke(p.especie)}</div>
    <div class="poke-info">
      <h4>${esc(p.mote || sp?.n || '¿?')} <span class="nv ${supera ? 'supera' : ''}" title="${supera ? 'Supera el límite de nivel' : ''}">Nv ${esc(p.nivel)}</span></h4>
      ${p.mote ? `<div class="especie">${esc(sp?.n || '')}</div>` : ''}
      <div>${(p.tipos || []).map(chipTipo).join('')}</div>
      ${p.habilidad ? `<div class="hab">✦ ${esc(p.habilidad)}</div>` : ''}
      ${(p.movimientos || []).filter(Boolean).length ? `<ul class="movs">${p.movimientos.filter(Boolean).map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
      <div class="zona">📍 ${esc(p.zona || '—')} ${p.estado === 'muerto' ? `· ✝ ${esc(p.causaMuerte || '')} ${fecha(p.fechaMuerte)}` : ''}</div>
    </div>
    ${propio ? `<div class="poke-acc">
      <button type="button" data-acc="editarPoke" data-id="${p.id}" title="Editar">✏️</button>
      ${p.estado === 'equipo' ? `<button type="button" data-acc="moverPoke" data-id="${p.id}" data-a="caja" title="A la caja">📦</button>` : ''}
      ${p.estado === 'caja' ? `<button type="button" data-acc="moverPoke" data-id="${p.id}" data-a="equipo" title="Al equipo">🎒</button>` : ''}
      ${p.estado !== 'muerto' ? `<button type="button" data-acc="matarPoke" data-id="${p.id}" title="Ha caído">💀</button>` : ''}
    </div>` : ''}
  </article>`;
}

function jugador(arg) {
  const id = D.jugadores[arg] ? arg : yo();
  const j = jug(id), propio = esMio(id), lim = limiteNivel(D.liga, j);
  const grupos = [['equipo', '🎒 Equipo'], ['caja', '📦 Caja'], ['muerto', '🪦 Cementerio']];
  const otroId = otro(id);
  return `
  <section class="perfil tarjeta" style="--jc:${j.color || '#3fa9ff'}">
    <div class="perfil-arte">${imgPoke(j.avatar, 'arte', true)}</div>
    <div class="perfil-datos">
      <h2>${esc(j.nombre)} ${propio ? '<button class="mini-boton" data-acc="editarPerfil">Editar perfil</button>' : ''}</h2>
      <p class="sub">${propio ? 'Toca una medalla para marcarla' : 'Perfil de tu rival'} · Última sesión: ${fechaHora(j.ultimaSesion) || '—'}</p>
      <div class="medallas">${MEDALLAS.map((_, i) => medallaHTML(i, j.medallas?.[i], propio)).join('')}</div>
      <label class="check"><input type="checkbox" ${j.ligaPokemon ? 'checked' : ''} ${propio ? 'data-cambio="liga"' : 'disabled'}> 👑 Ha ganado la Liga Pokémon</label>
      ${lim ? `<p class="limite">Límite de nivel actual: <b>${lim}</b></p>` : ''}
    </div>
  </section>
  <div class="barra-acciones">
    ${propio ? `<button class="boton grande" data-acc="finSesion">⚡ Fin de sesión</button>
      <label class="boton grande sec" title="Lee tu archivo de partida de Azahar">📥 Importar partida<input type="file" data-cambio="partida" hidden></label>
      <button class="boton sec" data-acc="nuevoPoke">➕ Añadir Pokémon</button>
      <button class="mini-boton" data-acc="ayudaPartida">¿Dónde está mi partida?</button>` : ''}
    ${otroId ? `<a class="boton sec" href="#/jugador/${propio ? otroId : yo()}">Ver ${propio ? 'rival' : 'mi equipo'}</a>` : ''}
  </div>
  ${grupos.map(([estado, titulo]) => {
    const lista = (j.pokemon || []).filter(p => p.estado === estado);
    return `<section><h3 class="seccion">${titulo} <span>${lista.length}${estado === 'equipo' ? '/6' : ''}</span></h3>
      <div class="pokes">${lista.map(p => tarjetaPokemon(p, propio, lim)).join('') || '<p class="vacio-txt">Vacío</p>'}</div></section>`;
  }).join('')}`;
}

// ---------- COMBATES
function equipoCongelado(lista) {
  return `<div class="equipo-mini">${(lista || []).map(p => `<span title="${esc(p.nombre)} Nv ${esc(p.nivel)}">${imgPoke(p.especie, 'spr-mini')}</span>`).join('')}</div>`;
}

function combates() {
  const ids = D.liga.miembros, cs = estadoCombates(D.liga, D.jugadores);
  if (ids.length < 2) return '<div class="tarjeta"><h3>Falta tu rival</h3><p>Los combates se activan cuando los dos estéis en la liga.</p></div>';
  return `<h2 class="titulo">⚔️ Combates obligatorios</h2>
  <p class="sub">Se desbloquean solos cada 2 medallas (cuando <b>los dos</b> las tengáis). Reglas: ${esc(D.liga.reglas.combate.formato)} · ${esc(D.liga.reglas.combate.nivel)}.</p>
  <div class="linea">${cs.map(c => {
    const r = c.resultado;
    return `<article class="tarjeta combate est-${c.estado}">
      <div class="combate-cab"><span class="num">${c.n}</span><div><h3>${esc(c.nombre)}</h3>
        <small>${c.req === 'liga' ? 'Tras la Liga Pokémon' : `${c.req} medallas`}</small></div>
        <span class="estado est-${c.estado}">${textoEstado(c)}</span></div>
      ${c.estado === 'bloqueado' ? `<p>${ids.map(id => `${esc(jug(id).nombre)}: ${c.faltan[id] ? `faltan ${c.faltan[id]}` : '✅'}`).join(' · ')}</p>` : ''}
      ${c.adelantados.length ? `<p class="alerta">⚠️ Penalización: ${c.adelantados.map(id => esc(jug(id).nombre)).join(' y ')} ya ha conseguido otra medalla sin jugar este combate. ${esc(D.liga.reglas.penalizacion.texto)}</p>` : ''}
      ${c.estado !== 'bloqueado' ? `<div class="preparados">${ids.map(id => `<div>
          <b>${esc(jug(id).nombre)}</b> ${c.preparados.includes(id) ? '✅ preparado' : '⏳ no preparado'}
          ${D.liga.combates?.[c.n]?.preparados?.[id] ? equipoCongelado(D.liga.combates[c.n].preparados[id].equipo) : ''}
          ${esMio(id) && !r ? `<button class="mini-boton" data-acc="preparar" data-n="${c.n}">${c.preparados.includes(id) ? 'Actualizar equipo' : 'Estoy preparado'}</button>` : ''}
        </div>`).join('')}</div>` : ''}
      ${['listos', 'preparado', 'pendiente'].includes(c.estado) ? `<button class="boton" data-acc="resultado" data-n="${c.n}">Apuntar resultado</button>` : ''}
      ${r ? `<div class="resultado">🏁 ${r.ganador === 'empate' ? 'Empate' : `Gana <b>${esc(jug(r.ganador).nombre)}</b>`}
        ${r.notas ? `<p>“${esc(r.notas)}”</p>` : ''}<small>Apuntado por ${esc(jug(r.registradoPor).nombre)} · ${fechaHora(r.fecha)}
        ${r.confirmadoPor ? ` · confirmado por ${esc(jug(r.confirmadoPor).nombre)}` : ''}</small>
        ${!r.confirmadoPor && (r.registradoPor !== yo() || A.modo === 'local') ? `<div class="fila"><button class="boton" data-acc="confirmar" data-n="${c.n}">✔ Confirmar</button>
          <button class="boton sec" data-acc="rechazar" data-n="${c.n}">✖ No es correcto</button></div>` : ''}
        ${!r.confirmadoPor && r.registradoPor === yo() && A.modo !== 'local' ? '<p class="sub">Esperando a que tu rival lo confirme.</p>' : ''}
      </div>` : ''}
    </article>`;
  }).join('')}</div>`;
}

// ---------- ESTADÍSTICAS
function barras(obj, colores) {
  const total = Math.max(1, ...Object.values(obj));
  const filas = Object.entries(obj).sort((a, b) => b[1] - a[1]);
  return filas.length ? filas.map(([k, v]) => `<div class="barra"><span>${esc(colores ? (P.tipos[k] || k) : k)}</span>
    <div><i style="width:${(v / total) * 100}%;--c:${colores ? TIPO_COLOR[k] : 'var(--rojo)'}"></i></div><b>${v}</b></div>`).join('') : '<p class="vacio-txt">Sin datos</p>';
}

function estadisticasVista() {
  const ids = D.liga.miembros;
  const sts = ids.map(id => [id, estadisticas(jug(id))]);
  const filas = [['Medallas', 'medallas'], ['Capturas', 'capturas'], ['Vivos', 'vivos'], ['Caídos', 'muertos'],
    ['Supervivencia %', 'supervivencia'], ['Nivel medio del equipo', 'nivelMedio'], ['Nivel máximo', 'nivelMax']];
  const clas = clasificacion(D.liga, D.jugadores);
  return `<h2 class="titulo">📊 Estadísticas</h2>
  <div class="tarjeta"><table class="tabla comparar"><thead><tr><th></th>${ids.map(id => `<th style="color:${jug(id).color}">${esc(jug(id).nombre)}</th>`).join('')}</tr></thead>
  <tbody>${filas.map(([t, k]) => {
    const vals = sts.map(([, s]) => s[k]); const mejor = k === 'muertos' ? Math.min(...vals) : Math.max(...vals);
    return `<tr><td>${t}</td>${vals.map(v => `<td class="${vals.length > 1 && v === mejor ? 'mejor' : ''}">${v}</td>`).join('')}</tr>`;
  }).join('')}
  <tr><td>Combates ganados</td>${ids.map(id => `<td>${clas.find(f => f.id === id)?.v ?? 0}</td>`).join('')}</tr>
  <tr><td>Puntos</td>${ids.map(id => `<td><b>${clas.find(f => f.id === id)?.puntos ?? 0}</b></td>`).join('')}</tr>
  </tbody></table></div>
  <div class="rejilla2">${sts.map(([id, s]) => `<div class="tarjeta">
    <h3 style="color:${jug(id).color}">${esc(jug(id).nombre)}</h3>
    <h4>Tipos capturados</h4>${barras(s.tipos, true)}
    <h4>Causas de muerte</h4>${barras(s.causas, false)}
  </div>`).join('')}</div>
  <div class="tarjeta"><h3>📜 Historial completo</h3><ul class="historial largo">${(D.liga.historial || []).map(h =>
    `<li class="h-${h.tipo}"><time>${fechaHora(h.fecha)}</time>${esc(h.texto)}</li>`).join('')}</ul></div>`;
}

// ---------- REGLAS
function reglas() {
  const r = D.liga.reglas;
  const chk = (n, v, t) => `<label class="check"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}> ${t}</label>`;
  const txt = (n, v) => `<textarea name="${n}" rows="2">${esc(v)}</textarea>`;
  return `<h2 class="titulo">📜 Reglas de la liga</h2>
  <form id="form-reglas" class="reglas">
    <div class="tarjeta destacado"><h3>🎲 Tipo de partida</h3>
      ${chk('randomizer', D.liga.randomizer, '<b>Partida randomizer</b> (iniciales, salvajes, movimientos y tiendas aleatorios con pk3DS; se activa en el lanzador)')}
      <label>Nombre de la liga <input name="nombre" value="${esc(D.liga.nombre)}" maxlength="60"></label></div>
    <div class="rejilla2">
    <div class="tarjeta"><h3>🎯 Capturas</h3>
      ${chk('cap_primer', r.capturas.primerEncuentro, 'Solo el primer encuentro de cada zona')}
      ${chk('cap_dup', r.capturas.clausulaDuplicados, 'Cláusula de duplicados')}
      ${chk('cap_shiny', r.capturas.clausulaShiny, 'Cláusula shiny (los shiny siempre se pueden capturar)')}
      ${chk('cap_vinc', r.capturas.pokemonVinculados, 'Pokémon vinculados: si muere uno, muere su pareja del rival en la misma zona')}
      ${txt('cap_texto', r.capturas.texto)}</div>
    <div class="tarjeta"><h3>💀 Pokémon debilitados</h3>
      ${chk('deb_muerto', r.debilitado.esMuerto, 'Debilitado = muerto')}
      ${txt('deb_texto', r.debilitado.texto)}</div>
    <div class="tarjeta"><h3>📈 Límites de nivel</h3>
      ${chk('niv_usar', r.nivel.usarLimite, 'Usar límite de nivel')}
      <div class="limites">${MEDALLAS.map((m, i) => `<label title="Antes de la medalla ${m.n}">${m.lider}<input type="number" min="1" max="100" name="lim_${i}" value="${esc(r.nivel.limites[i])}"></label>`).join('')}
      <label>Liga<input type="number" min="1" max="100" name="lim_liga" value="${esc(r.nivel.limiteLiga)}"></label></div>
      <p class="sub">Valores sugeridos aproximados al Pokémon más fuerte de cada líder: compruébalos en tu partida (sobre todo si es randomizer).</p>
      ${txt('niv_texto', r.nivel.texto)}</div>
    <div class="tarjeta"><h3>🧪 Objetos</h3>
      ${chk('obj_curar', r.objetos.curarEnCombate, 'Permitido curar durante combates')}
      ${chk('obj_equip', r.objetos.objetosEquipados, 'Permitidos objetos equipados')}
      ${txt('obj_texto', r.objetos.texto)}</div>
    <div class="tarjeta"><h3>⚖️ Penalizaciones</h3>${txt('pen_texto', r.penalizacion.texto)}</div>
    <div class="tarjeta"><h3>⚔️ Reglas de combate entre vosotros</h3>
      <label>Formato <input name="com_formato" value="${esc(r.combate.formato)}"></label>
      <label>Nivel <input name="com_nivel" value="${esc(r.combate.nivel)}"></label>
      ${chk('com_leg', r.combate.legendarios, 'Se permiten legendarios')}
      ${txt('com_texto', r.combate.texto)}</div>
    <div class="tarjeta"><h3>🏆 Condiciones de victoria</h3>
      <label>Puntos por victoria <input type="number" min="0" name="vic_pv" value="${esc(r.victoria.puntosVictoria)}"></label>
      <label>Puntos por empate <input type="number" min="0" name="vic_pe" value="${esc(r.victoria.puntosEmpate)}"></label>
      ${chk('vic_sacr', r.victoria.perdedorSacrifica, 'El perdedor de un combate pierde a su Pokémon debilitado')}
      ${txt('vic_texto', r.victoria.texto)}</div>
    </div>
    <button class="boton grande" type="submit">💾 Guardar reglas</button>
  </form>`;
}

function guardarReglas(f) {
  const d = Object.fromEntries(new FormData(f)); const on = k => d[k] === 'on';
  return A.actualizarLiga(l => {
    const r = l.reglas;
    const antesRandom = l.randomizer;
    l.randomizer = on('randomizer'); l.nombre = (d.nombre || '').trim() || l.nombre;
    Object.assign(r.capturas, { primerEncuentro: on('cap_primer'), clausulaDuplicados: on('cap_dup'), clausulaShiny: on('cap_shiny'), pokemonVinculados: on('cap_vinc'), texto: d.cap_texto });
    Object.assign(r.debilitado, { esMuerto: on('deb_muerto'), texto: d.deb_texto });
    Object.assign(r.nivel, { usarLimite: on('niv_usar'), limites: MEDALLAS.map((_, i) => Number(d['lim_' + i]) || 100), limiteLiga: Number(d.lim_liga) || 100, texto: d.niv_texto });
    Object.assign(r.objetos, { curarEnCombate: on('obj_curar'), objetosEquipados: on('obj_equip'), texto: d.obj_texto });
    r.penalizacion.texto = d.pen_texto;
    Object.assign(r.combate, { formato: d.com_formato, nivel: d.com_nivel, legendarios: on('com_leg'), texto: d.com_texto });
    Object.assign(r.victoria, { puntosVictoria: Number(d.vic_pv) || 0, puntosEmpate: Number(d.vic_pe) || 0, perdedorSacrifica: on('vic_sacr'), texto: d.vic_texto });
    anotar(l, `${jug(yo()).nombre} ha cambiado las reglas${antesRandom !== l.randomizer ? (l.randomizer ? ' (ahora es RANDOMIZER)' : ' (ya no es randomizer)') : ''}`, 'reglas', yo());
  });
}

// ---------- AJUSTES
function ajustes() {
  const enNube = A.modo === 'firebase';
  return `<h2 class="titulo">⚙️ Ajustes</h2>
  <div class="tarjeta"><h3>${enNube ? '☁️ Conectado a la nube' : '💻 Modo local'}</h3>
    ${enNube ? `<p>Has entrado como <b>${esc(A.usuario?.email)}</b>.</p>
      <p>Código de la liga (pásaselo a tu amigo para que se una):</p>
      <div class="codigo"><code>${esc(A.ligaId)}</code><button class="mini-boton" data-acc="copiarCodigo">Copiar</button></div>
      <div class="fila"><button class="boton sec" data-acc="salir">Cerrar sesión</button></div>`
    : `<p>Los datos se guardan <b>solo en este navegador</b>. Sirve para probar. Para compartirlo con tu amigo hay que configurar Firebase (guía <code>guias/WEB-PUBLICAR.md</code>).</p>
      <p>Arriba puedes cambiar de jugador para probar como si fueras el otro.</p>`}
  </div>
  <div class="tarjeta"><h3>💾 Copias de seguridad de la web</h3>
    <p><b>Automáticas:</b> cada ${DIAS_COPIA} días la web guarda sola una copia ${enNube ? 'en la nube' : 'en este navegador'}.
      Última: <b>${fechaHora(D.liga.ultimaCopia) || 'ninguna todavía'}</b>.</p>
    <div id="lista-copias" class="sub">Cargando copias…</div>
    <p><b>En tu PC:</b> descarga un archivo con todo. Última descarga en este navegador: <b>${fechaHora(ultimaDescarga()) || 'nunca'}</b>.</p>
    <div class="fila"><button class="boton" data-acc="exportar">⬇️ Descargar copia</button>
    <label class="boton sec">⬆️ Restaurar copia<input type="file" accept=".json,application/json" data-cambio="importar" hidden></label></div>
    ${enNube ? '<p class="sub">En la nube, restaurar solo recupera <b>tus</b> datos (no los de tu amigo).</p>' : ''}
  </div>
  ${enNube ? '' : `<div class="tarjeta peligro"><h3>🧨 Empezar de cero</h3><p>Borra todos los datos de prueba de este navegador.</p>
    <button class="boton rojo" data-acc="borrar">Borrar datos locales</button></div>`}`;
}

// ---------- PANTALLAS DE ENTRADA (modo nube)
function pantallaEntrar() {
  return `<div class="bienvenida tarjeta">${imgPoke(382, 'arte', true)}
    <h2>Dúo Locke Zafiro Alfa</h2><p>Entra con tu cuenta de Google para ver la liga.</p>
    <button class="boton grande" data-acc="entrar">Entrar con Google</button></div>`;
}
function pantallaLiga() {
  if (D.error) return `<div class="bienvenida tarjeta"><h2>No se puede abrir la liga</h2><p>${esc(D.error)}</p>
    <button class="boton" data-acc="olvidarLiga">Volver</button></div>`;
  return `<div class="bienvenida tarjeta"><h2>¡Hola, ${esc(A.usuario?.displayName || '')}!</h2>
    <form id="form-liga" class="dlg">
      <label>Tu nombre de entrenador <input name="nombre" required maxlength="24" value="${esc((A.usuario?.displayName || '').split(' ')[0])}"></label>
      <h3>¿Eres el primero?</h3>
      <label>Nombre de la liga <input name="liga" value="Dúo Locke Zafiro Alfa" maxlength="60"></label>
      <button class="boton grande" name="acc" value="crear">Crear liga nueva</button>
      <h3>¿Tu amigo ya la creó?</h3>
      <label>Código de la liga <input name="codigo" placeholder="Pega aquí el código"></label>
      <button class="boton grande sec" name="acc" value="unirse">Unirme</button>
    </form></div>`;
}

// ------------------------------------------------------------------ formularios de Pokémon
function formPokemon(p = {}) {
  const nombreEsp = P.porId.get(Number(p.especie))?.n || '';
  const tipos = Object.keys(P.tipos);
  const optTipo = sel => `<option value="">—</option>` + tipos.map(t => `<option value="${t}" ${t === sel ? 'selected' : ''}>${P.tipos[t]}</option>`).join('');
  return `<h2>${p.id ? 'Editar' : 'Nuevo'} Pokémon</h2>
    <div class="form-poke">
      <div class="vista-previa"><img id="prev" src="${sprite(p.especie)}" alt="" onerror="this.src='img/pokeball.svg'"></div>
      <label>Especie <input name="especie" list="lista-pokes" required value="${esc(nombreEsp)}" autocomplete="off" placeholder="Ej.: Treecko"></label>
      <label>Mote <input name="mote" value="${esc(p.mote)}" maxlength="12"></label>
      <label>Nivel <input name="nivel" type="number" min="1" max="100" required value="${esc(p.nivel || 5)}"></label>
      <label>Tipo 1 <select name="tipo1">${optTipo(p.tipos?.[0])}</select></label>
      <label>Tipo 2 <select name="tipo2">${optTipo(p.tipos?.[1])}</select></label>
      <label>Habilidad <input name="habilidad" list="lista-habs" value="${esc(p.habilidad)}" autocomplete="off"></label>
      ${[0, 1, 2, 3].map(i => `<label>Movimiento ${i + 1} <input name="mov${i}" list="lista-movs" value="${esc(p.movimientos?.[i])}" autocomplete="off"></label>`).join('')}
      <label>Zona de captura <input name="zona" list="lista-zonas" value="${esc(p.zona)}" autocomplete="off"></label>
      <label>Estado <select name="estado">${[['equipo', 'En el equipo'], ['caja', 'En la caja'], ['muerto', 'Muerto']].map(([v, t]) =>
        `<option value="${v}" ${(p.estado || 'equipo') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="ancho">Causa de la muerte (si ha caído) <input name="causaMuerte" value="${esc(p.causaMuerte)}" placeholder="Ej.: Crítico del Mightyena de Aquiles"></label>
    </div>
    <p class="sub">Los tipos y la habilidad se rellenan solos al elegir la especie. En randomizer, cámbialos si son distintos.</p>
    <div class="fila"><button class="boton" value="guardar">Guardar</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button>
    ${p.id ? `<button class="boton rojo" value="borrar" formnovalidate>Borrar</button>` : ''}</div>`;
}

function conectarFormPokemon(f) {
  const esp = f.elements.especie;
  esp.addEventListener('input', () => {
    const sp = P.porNombre.get(esp.value.trim().toLowerCase());
    if (!sp) return;
    f.querySelector('#prev').src = sprite(sp.id);
    f.elements.tipo1.value = sp.t[0] || ''; f.elements.tipo2.value = sp.t[1] || '';
    if (!f.elements.habilidad.value || !sp.h.includes(f.elements.habilidad.value)) f.elements.habilidad.value = sp.h[0] || '';
  });
}

function editarPokemon(p) {
  const f = abrirDialogo(formPokemon(p), async (d, form) => {
    const accion = dlg().returnValue;
    if (accion === 'borrar') {
      if (!confirm('¿Borrar este Pokémon del registro? (Si ha muerto, mejor márcalo como muerto)')) return false;
      await intentar(() => A.actualizarJugador(yo(), j => { j.pokemon = j.pokemon.filter(x => x.id !== p.id); }), 'Borrado');
      return;
    }
    const sp = P.porNombre.get(d.especie.trim().toLowerCase());
    if (!sp) { aviso('Elige una especie de la lista', 'error'); form.elements.especie.focus(); return false; }
    const j = jug(yo());
    const enEquipo = (j.pokemon || []).filter(x => x.estado === 'equipo' && x.id !== p.id).length;
    if (d.estado === 'equipo' && enEquipo >= 6) { aviso('El equipo ya tiene 6 Pokémon: ponlo en la caja', 'error'); return false; }
    const nuevo = {
      ...p, id: p.id || uid(), especie: sp.id, mote: d.mote.trim(), nivel: Number(d.nivel),
      tipos: [d.tipo1, d.tipo2].filter(Boolean).filter((t, i, a) => a.indexOf(t) === i),
      habilidad: d.habilidad.trim(), movimientos: [0, 1, 2, 3].map(i => d['mov' + i].trim()),
      zona: d.zona.trim(), estado: d.estado, causaMuerte: d.causaMuerte.trim(),
      fechaCaptura: p.fechaCaptura || new Date().toISOString(),
    };
    if (nuevo.estado === 'muerto' && p.estado !== 'muerto') nuevo.fechaMuerte = new Date().toISOString();
    const nombre = nuevo.mote || sp.n;
    await intentar(async () => {
      await A.actualizarJugador(yo(), j => {
        j.pokemon = j.pokemon || [];
        const i = j.pokemon.findIndex(x => x.id === nuevo.id);
        if (i >= 0) j.pokemon[i] = nuevo; else j.pokemon.push(nuevo);
        j.ultimaSesion = new Date().toISOString();
      });
      const yoN = jug(yo()).nombre;
      if (!p.id) await A.actualizarLiga(l => anotar(l, `${yoN} ha capturado a ${nombre}${nuevo.zona ? ` en ${nuevo.zona}` : ''}`, 'captura', yo()));
      else if (nuevo.estado === 'muerto' && p.estado !== 'muerto') await A.actualizarLiga(l => anotar(l, `${yoN} ha perdido a ${nombre} ✝`, 'muerte', yo()));
    }, p.id ? 'Guardado' : `¡${nombre} registrado!`);
  });
  conectarFormPokemon(f);
}

// ------------------------------------------------------------------ acciones
function descargarJSON(obj, nombre) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const buscarPoke = id => (jug(yo()).pokemon || []).find(p => p.id === id);

const ACCIONES = {
  nuevoPoke: () => editarPokemon({}),
  finSesion: () => S.finDeSesion(),
  ayudaPartida: () => abrirDialogo(`<h2>📂 ¿Dónde está mi partida?</h2>
    <p>Azahar guarda tu partida en un archivo llamado <code>main</code>. Si usas el lanzador del Dúo Locke está en:</p>
    <p><code class="ruta">${esc(RUTA_PARTIDA)}</code></p>
    <p>El lanzador tiene un botón que abre esa carpeta. También puedes abrir Azahar → clic derecho sobre el juego → <b>Abrir ubicación de datos de guardado</b>.</p>
    <p class="sub">Guarda en el juego antes de importar. El archivo se lee en tu navegador y <b>no se sube a ningún sitio</b>.</p>
    <div class="fila"><button class="boton" value="cancelar">Entendido</button></div>`, () => {}),
  editarPoke: b => editarPokemon(buscarPoke(b.dataset.id)),
  moverPoke: b => {
    const a = b.dataset.a;
    if (a === 'equipo' && equipo(jug(yo())).length >= 6) return aviso('El equipo ya tiene 6 Pokémon', 'error');
    intentar(() => A.actualizarJugador(yo(), j => { j.pokemon.find(p => p.id === b.dataset.id).estado = a; }));
  },
  matarPoke: b => {
    const p = buscarPoke(b.dataset.id), sp = P.porId.get(p.especie), nombre = p.mote || sp?.n;
    abrirDialogo(`<h2>✝ ${esc(nombre)} ha caído</h2>
      <label>¿Qué pasó? <input name="causa" placeholder="Ej.: Petra, Nosepass, Placaje crítico" autofocus></label>
      <div class="fila"><button class="boton rojo" value="ok">Confirmar muerte</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button></div>`,
    async d => intentar(async () => {
      await A.actualizarJugador(yo(), j => {
        const x = j.pokemon.find(q => q.id === p.id);
        Object.assign(x, { estado: 'muerto', causaMuerte: d.causa.trim(), fechaMuerte: new Date().toISOString() });
      });
      await A.actualizarLiga(l => anotar(l, `${jug(yo()).nombre} ha perdido a ${nombre}${d.causa ? ` (${d.causa.trim()})` : ''} ✝`, 'muerte', yo()));
    }, 'Descanse en paz…'));
  },
  medalla: b => {
    const i = Number(b.dataset.i), tenia = !!jug(yo()).medallas?.[i], m = MEDALLAS[i];
    intentar(async () => {
      await A.actualizarJugador(yo(), j => { j.medallas[i] = !tenia; j.ultimaSesion = new Date().toISOString(); });
      if (!tenia) await A.actualizarLiga(l => anotar(l, `${jug(yo()).nombre} ha ganado la Medalla ${m.n} (${m.lider})`, 'medalla', yo()));
    }, tenia ? `Medalla ${m.n} quitada` : `¡Medalla ${m.n}!`);
  },
  editarPerfil: () => {
    const j = jug(yo());
    abrirDialogo(`<h2>Mi perfil</h2>
      <label>Nombre <input name="nombre" required maxlength="24" value="${esc(j.nombre)}"></label>
      <label>Pokémon favorito (avatar) <input name="avatar" list="lista-pokes" value="${esc(P.porId.get(Number(j.avatar))?.n || '')}"></label>
      <label>Color <input name="color" type="color" value="${esc(j.color || '#3fa9ff')}"></label>
      <div class="fila"><button class="boton" value="ok">Guardar</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button></div>`,
    d => intentar(() => A.actualizarJugador(yo(), x => {
      x.nombre = d.nombre.trim(); x.color = d.color;
      const sp = P.porNombre.get(d.avatar.trim().toLowerCase()); if (sp) x.avatar = sp.id;
    }), 'Perfil guardado'));
  },
  preparar: b => {
    const n = b.dataset.n;
    const eq = equipo(jug(yo())).map(p => ({ especie: p.especie, nombre: p.mote || P.porId.get(p.especie)?.n, nivel: p.nivel }));
    if (!eq.length) return aviso('Registra primero tu equipo en "Mi equipo"', 'error');
    intentar(() => A.actualizarLiga(l => {
      l.combates[n] = l.combates[n] || {};
      l.combates[n].preparados = { ...(l.combates[n].preparados || {}), [yo()]: { fecha: new Date().toISOString(), equipo: eq } };
      anotar(l, `${jug(yo()).nombre} está preparado para el combate ${n}`, 'combate', yo());
    }), 'Equipo registrado para el combate');
  },
  resultado: b => {
    const n = b.dataset.n, ids = D.liga.miembros;
    abrirDialogo(`<h2>Resultado del combate ${n}</h2>
      <label>¿Quién ha ganado? <select name="ganador">${ids.map(id => `<option value="${id}">${esc(jug(id).nombre)}</option>`).join('')}<option value="empate">Empate</option></select></label>
      <label>Comentario (opcional) <input name="notas" maxlength="140" placeholder="Ej.: ¡Remontada con el último Pokémon!"></label>
      <p class="sub">Tu rival tendrá que confirmarlo.</p>
      <div class="fila"><button class="boton" value="ok">Guardar</button><button class="boton sec" value="cancelar" formnovalidate>Cancelar</button></div>`,
    d => intentar(() => A.actualizarLiga(l => {
      l.combates[n] = l.combates[n] || {};
      l.combates[n].resultado = { ganador: d.ganador, notas: d.notas.trim(), registradoPor: yo(), confirmadoPor: null, fecha: new Date().toISOString() };
      anotar(l, `${jug(yo()).nombre} ha apuntado el resultado del combate ${n}`, 'combate', yo());
    }), 'Resultado guardado'));
  },
  confirmar: b => {
    const n = b.dataset.n, r = D.liga.combates[n].resultado;
    const quien = A.modo === 'local' && r.registradoPor === yo() ? otro(yo()) : yo();
    intentar(() => A.actualizarLiga(l => {
      l.combates[n].resultado.confirmadoPor = quien;
      const g = l.combates[n].resultado.ganador;
      anotar(l, g === 'empate' ? `Combate ${n}: ¡empate!` : `🏆 ${jug(g).nombre} gana el combate ${n}`, 'victoria', quien);
    }), 'Resultado confirmado');
  },
  rechazar: b => intentar(() => A.actualizarLiga(l => {
    delete l.combates[b.dataset.n].resultado;
    anotar(l, `${jug(yo()).nombre} no está de acuerdo con el resultado del combate ${b.dataset.n}`, 'combate', yo());
  }), 'Resultado anulado: apuntadlo de nuevo'),
  exportar: () => {
    const e = A.estado();
    descargarJSON({ app: 'duolocke', version: 1, fecha: new Date().toISOString(), liga: e.liga, jugadores: e.jugadores }, `duolocke-copia-${new Date().toISOString().slice(0, 10)}.json`);
    marcarDescarga(); pintar();
  },
  bajarCopia: b => {
    const c = $('#lista-copias')?._copias?.[Number(b.dataset.i)]; if (!c) return;
    descargarJSON(JSON.parse(c.datos), `duolocke-copia-auto-${c.fecha.slice(0, 10)}.json`);
  },
  borrar: () => { if (confirm('¿Seguro? Se borran todos los datos de este navegador.')) A.borrarTodo(); },
  entrar: () => intentar(() => A.entrar()),
  salir: () => intentar(() => A.salir()),
  olvidarLiga: () => A.olvidarLiga(),
  copiarCodigo: () => intentar(() => navigator.clipboard.writeText(A.ligaId), 'Código copiado'),
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-acc]');
  if (b && ACCIONES[b.dataset.acc]) { e.preventDefault(); ACCIONES[b.dataset.acc](b); }
});

document.addEventListener('change', e => {
  const c = e.target.dataset?.cambio;
  if (c === 'yo') A.cambiarYo(e.target.value);
  if (c === 'liga') intentar(async () => {
    const v = e.target.checked;
    await A.actualizarJugador(yo(), j => { j.ligaPokemon = v; });
    if (v) await A.actualizarLiga(l => anotar(l, `👑 ¡${jug(yo()).nombre} es Campeón de la Liga Pokémon!`, 'medalla', yo()));
  });
  if (c === 'partida') {
    const file = e.target.files[0]; e.target.value = '';
    if (file) intentar(() => S.importarArchivo(file));
  }
  if (c === 'importar') {
    const file = e.target.files[0]; if (!file) return;
    file.text().then(t => intentar(() => A.importar(JSON.parse(t)), 'Copia restaurada'));
  }
});

document.addEventListener('submit', e => {
  if (e.target.id === 'form-reglas') { e.preventDefault(); intentar(() => guardarReglas(e.target), 'Reglas guardadas'); }
  if (e.target.id === 'form-liga') {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target)), acc = e.submitter?.value;
    if (acc === 'unirse' && !d.codigo.trim()) return aviso('Pega el código que te ha pasado tu amigo', 'error');
    intentar(() => acc === 'crear' ? A.crearLiga(d.liga, d.nombre.trim()) : A.unirse(d.codigo, d.nombre.trim()));
  }
});

addEventListener('hashchange', () => { pintar(); scrollTo(0, 0); });

// ------------------------------------------------------------------ arranque
async function iniciar() {
  const forzarLocal = new URLSearchParams(location.search).has('local');
  try {
    [A, P] = await Promise.all([crearAlmacen(forzarLocal ? null : FIREBASE), cargarPokedex()]);
  } catch (e) {
    $('#principal').innerHTML = `<div class="tarjeta"><h2>No se pudo arrancar</h2><p>${esc(e.message)}</p></div>`;
    throw e;
  }
  $('#listas').innerHTML = `
    <datalist id="lista-pokes">${P.pokemon.map(p => `<option value="${esc(p.n)}">`).join('')}</datalist>
    <datalist id="lista-movs">${P.movimientos.map(([m]) => `<option value="${esc(m)}">`).join('')}</datalist>
    <datalist id="lista-habs">${P.habilidades.map(h => `<option value="${esc(h)}">`).join('')}</datalist>
    <datalist id="lista-zonas">${ZONAS.map(z => `<option value="${esc(z)}">`).join('')}</datalist>`;
  $('#modo').textContent = A.modo === 'local' ? 'MODO LOCAL' : 'EN LÍNEA';
  $('#modo').className = 'modo ' + A.modo;
  S = crearSesion({ A, P, jug, yo, abrirDialogo, aviso, intentar, esc, sprite, uid, reglas: () => D.liga?.reglas });
  let copiaRevisada = false;
  A.suscribir(d => {
    D = d; pintar();
    if (!copiaRevisada && D.liga && D.jugadores[yo()]) { copiaRevisada = true; revisarCopiaAutomatica(A, D).catch(e => console.warn('Copia automática:', e)); }
  });
}
iniciar();

// Para pruebas desde la consola del navegador.
window.__duolocke = { get A() { return A; }, get D() { return D; }, logica: { estadoCombates, clasificacion, numMedallas } };

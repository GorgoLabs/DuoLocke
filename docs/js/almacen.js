// Capa de datos. Dos modos con la misma forma de uso:
//  - LOCAL: guarda en este navegador (para probar sin cuentas).
//  - FIREBASE: guarda en la nube y sincroniza al instante entre los dos jugadores.
import { REGLAS_POR_DEFECTO } from './datos.js';

const FB = 'https://www.gstatic.com/firebasejs/13.5.1/';
const MAX_HISTORIAL = 300;
const CLAVE_COPIAS = 'duolocke-copias';
const MAX_COPIAS_LOCALES = 6;

export function nuevaLiga(nombre, miembros) {
  return {
    nombre: nombre || 'Dúo Locke Zafiro Alfa',
    juego: 'Pokémon Zafiro Alfa',
    randomizer: false,
    creada: new Date().toISOString(),
    miembros,
    reglas: structuredClone(REGLAS_POR_DEFECTO),
    combates: {},
    historial: [],
  };
}

export function nuevoJugador(nombre, color, avatar) {
  return { nombre, color, avatar, medallas: Array(8).fill(false), ligaPokemon: false, pokemon: [], ultimaSesion: null };
}

export function anotar(liga, texto, tipo = 'info', quien = null) {
  liga.historial = [{ fecha: new Date().toISOString(), texto, tipo, quien }, ...(liga.historial || [])].slice(0, MAX_HISTORIAL);
}

// ---------------------------------------------------------------- LOCAL
function almacenLocal() {
  const CLAVE = 'duolocke-v1';
  const oyentes = new Set();
  let datos = JSON.parse(localStorage.getItem(CLAVE) || 'null');
  if (!datos) {
    datos = {
      liga: nuevaLiga('Dúo Locke Zafiro Alfa', ['j1', 'j2']),
      jugadores: { j1: nuevoJugador('Jugador 1', '#3fa9ff', 382), j2: nuevoJugador('Jugador 2', '#ff4d3d', 383) },
    };
    anotar(datos.liga, '¡Empieza el Dúo Locke!', 'inicio');
  }
  let yo = localStorage.getItem('duolocke-yo') || 'j1';
  const guardar = () => { localStorage.setItem(CLAVE, JSON.stringify(datos)); oyentes.forEach(f => f(datos)); };
  // Si se abre en otra pestaña, se sincroniza también.
  addEventListener('storage', e => { if (e.key === CLAVE && e.newValue) { datos = JSON.parse(e.newValue); oyentes.forEach(f => f(datos)); } });
  return {
    modo: 'local', listo: true,
    get yo() { return yo; },
    cambiarYo(id) { yo = id; localStorage.setItem('duolocke-yo', id); oyentes.forEach(f => f(datos)); },
    estado: () => datos,
    suscribir(f) { oyentes.add(f); f(datos); return () => oyentes.delete(f); },
    async actualizarLiga(fn) { const l = structuredClone(datos.liga); fn(l); datos.liga = l; guardar(); },
    async actualizarJugador(id, fn) { const j = structuredClone(datos.jugadores[id]); fn(j); datos.jugadores[id] = j; guardar(); },
    async importar(obj) {
      if (!obj?.liga || !obj?.jugadores) throw new Error('El archivo no es una copia del Dúo Locke');
      datos = { liga: obj.liga, jugadores: obj.jugadores };
      if (!datos.jugadores[yo]) yo = datos.liga.miembros[0];
      guardar();
    },
    async borrarTodo() { localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_COPIAS); location.reload(); },
    async guardarCopia(copia) {
      const lista = JSON.parse(localStorage.getItem(CLAVE_COPIAS) || '[]');
      lista.unshift({ fecha: copia.fecha, datos: JSON.stringify(copia) });
      localStorage.setItem(CLAVE_COPIAS, JSON.stringify(lista.slice(0, MAX_COPIAS_LOCALES)));
    },
    async listarCopias() { return JSON.parse(localStorage.getItem(CLAVE_COPIAS) || '[]'); },
  };
}

// ---------------------------------------------------------------- FIREBASE
async function almacenFirebase(config) {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
  ]);
  const app = initializeApp(config);
  const a = auth.getAuth(app);
  const db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() });
  const oyentes = new Set();
  const datos = { liga: null, jugadores: {} };
  let ligaId = localStorage.getItem('duolocke-liga');
  let cancelar = [];
  const avisar = () => oyentes.forEach(f => f(datos));

  const yo = () => a.currentUser?.uid;
  const refLiga = () => fs.doc(db, 'ligas', ligaId);
  const refJug = id => fs.doc(db, 'ligas', ligaId, 'jugadores', id);

  function escuchar() {
    cancelar.forEach(c => c()); cancelar = [];
    datos.error = null;
    if (!ligaId || !yo()) { datos.liga = null; datos.jugadores = {}; avisar(); return; }
    // Si falla (liga borrada, sin permiso…), no seguimos enseñando lo que había guardado:
    // la web muestra "No se puede abrir la liga" con el botón Volver.
    const error = e => { console.error(e); datos.liga = null; datos.jugadores = {}; datos.error = e.message; avisar(); };
    cancelar.push(fs.onSnapshot(refLiga(), s => {
      // La liga ya no existe en el servidor (la habéis borrado): la olvidamos y volvemos a la pantalla de crear/unirse.
      if (!s.exists() && !s.metadata.fromCache) { ligaId = null; localStorage.removeItem('duolocke-liga'); escuchar(); return; }
      datos.liga = s.exists() ? s.data() : null; datos.error = null; avisar();
    }, error));
    cancelar.push(fs.onSnapshot(fs.collection(db, 'ligas', ligaId, 'jugadores'), q => {
      datos.jugadores = {}; q.forEach(d => { datos.jugadores[d.id] = d.data(); }); avisar();
    }, error));
  }

  const listo = new Promise(res => auth.onAuthStateChanged(a, () => { escuchar(); res(); }));
  await listo;

  async function transaccion(ref, fn) {
    await fs.runTransaction(db, async t => {
      const s = await t.get(ref);
      const d = s.data(); fn(d); t.set(ref, d);
    });
  }

  return {
    modo: 'firebase', listo: true,
    get yo() { return yo(); },
    get usuario() { return a.currentUser; },
    get ligaId() { return ligaId; },
    estado: () => datos,
    suscribir(f) { oyentes.add(f); f(datos); return () => oyentes.delete(f); },
    async entrar() { await auth.signInWithPopup(a, new auth.GoogleAuthProvider()); escuchar(); },
    async salir() { await auth.signOut(a); escuchar(); },
    async crearLiga(nombre, miNombre) {
      ligaId = fs.doc(fs.collection(db, 'ligas')).id;
      const liga = nuevaLiga(nombre, [yo()]);
      anotar(liga, `${miNombre} ha creado la liga`, 'inicio');
      const b = fs.writeBatch(db);
      b.set(refLiga(), liga);
      b.set(refJug(yo()), nuevoJugador(miNombre, '#3fa9ff', 382));
      await b.commit();
      localStorage.setItem('duolocke-liga', ligaId); escuchar();
      return ligaId;
    },
    async unirse(codigo, miNombre) {
      ligaId = codigo.trim();
      // No podemos leer la liga hasta ser miembros: primero nos añadimos.
      try {
        await fs.updateDoc(refLiga(), { miembros: fs.arrayUnion(yo()) });
      } catch (e) {
        ligaId = null;
        if (e.code === 'not-found') throw new Error('No existe ninguna liga con ese código. Revisa que esté bien copiado.');
        if (e.code === 'permission-denied') throw new Error('No puedes unirte: el código está mal, la liga ya tiene 2 jugadores, o tu correo no está autorizado en las reglas de Firebase.');
        throw e;
      }
      await fs.setDoc(refJug(yo()), nuevoJugador(miNombre, '#ff4d3d', 383));
      localStorage.setItem('duolocke-liga', ligaId); escuchar();
      await transaccion(refLiga(), l => anotar(l, `${miNombre} se ha unido a la liga`, 'inicio'));
    },
    olvidarLiga() { ligaId = null; localStorage.removeItem('duolocke-liga'); escuchar(); },
    async guardarCopia(copia) {
      await fs.setDoc(fs.doc(db, 'ligas', ligaId, 'copias', copia.fecha.replace(/[:.]/g, '-')), { fecha: copia.fecha, datos: JSON.stringify(copia) });
    },
    async listarCopias() {
      const q = await fs.getDocs(fs.query(fs.collection(db, 'ligas', ligaId, 'copias'), fs.orderBy('fecha', 'desc'), fs.limit(10)));
      return q.docs.map(d => d.data());
    },
    actualizarLiga: fn => transaccion(refLiga(), fn),
    actualizarJugador: (id, fn) => transaccion(refJug(id), fn),
    async importar(obj) {
      // En la nube solo se restaura TU jugador (el otro es de tu amigo).
      const mio = obj?.jugadores?.[yo()];
      if (!mio) throw new Error('En esta copia no hay datos de tu usuario');
      await fs.setDoc(refJug(yo()), mio);
    },
  };
}

export async function crearAlmacen(config) {
  if (config && config.apiKey) return almacenFirebase(config);
  return almacenLocal();
}

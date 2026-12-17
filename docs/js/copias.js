// Copias de seguridad automáticas de los datos de la web.
// - Cada 7 días, al abrir la web, se guarda una foto completa de la liga
//   (en la nube si hay Firebase; en este navegador si es modo local).
// - Además, la web avisa si hace mucho que no descargas una copia a tu PC.

export const DIAS_COPIA = 7;
export const DIAS_AVISO_DESCARGA = 14;
const DIA = 24 * 3600 * 1000;
const CLAVE_DESCARGA = 'duolocke-ultima-descarga';

export async function revisarCopiaAutomatica(A, D) {
  const ult = D.liga?.ultimaCopia;
  if (ult && Date.now() - Date.parse(ult) < DIAS_COPIA * DIA) return false;
  const fecha = new Date().toISOString();
  await A.guardarCopia({ fecha, liga: D.liga, jugadores: D.jugadores });
  await A.actualizarLiga(l => { l.ultimaCopia = fecha; });
  return true;
}

export const marcarDescarga = () => localStorage.setItem(CLAVE_DESCARGA, new Date().toISOString());
export const ultimaDescarga = () => localStorage.getItem(CLAVE_DESCARGA);

// ¿Hay que recordar al jugador que descargue una copia?
export function hayQueAvisar(jugador) {
  if (!(jugador?.pokemon || []).length) return false; // nada que perder todavía
  const u = ultimaDescarga();
  return !u || Date.now() - Date.parse(u) > DIAS_AVISO_DESCARGA * DIA;
}

// =====================================================================
//  CONFIGURACIÓN DE FIREBASE
//  Mientras esté en null, la web funciona en MODO LOCAL (datos solo en este navegador).
//  Cuando crees tu proyecto de Firebase (ver guias/WEB-PUBLICAR.md), pega aquí
//  el bloque "firebaseConfig" que te da Firebase. Estos datos NO son secretos:
//  lo que protege la información son las reglas de seguridad (firestore.rules).
// =====================================================================
export const FIREBASE = {
  apiKey: "AIzaSyALDV8cnD3fMIEL8F7oczjgDksoZHAAt8Y",
  authDomain: "duolocke.firebaseapp.com",
  projectId: "duolocke",
  storageBucket: "duolocke.firebasestorage.app",
  messagingSenderId: "576535142576",
  appId: "1:576535142576:web:f0f5f83555869e85dd9b75"
};

/* Ejemplo de cómo quedará:
export const FIREBASE = {
  apiKey: "AIza...",
  authDomain: "duolocke-xxxx.firebaseapp.com",
  projectId: "duolocke-xxxx",
  storageBucket: "duolocke-xxxx.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abc123"
};
*/

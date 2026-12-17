// Datos fijos del juego y valores por defecto de la liga.

export const MEDALLAS = [
  { n: 'Piedra',     lider: 'Petra',        ciudad: 'Ciudad Férrica',  tipo: 'roca',      color: '#b08d57', cap: 15 },
  { n: 'Puño',       lider: 'Marcial',      ciudad: 'Pueblo Azuliza', tipo: 'lucha',     color: '#e0663a', cap: 19 },
  { n: 'Dinamo',     lider: 'Erico',        ciudad: 'Ciudad Malvalona', tipo: 'electrico', color: '#f5c518', cap: 24 },
  { n: 'Calor',      lider: 'Candela',      ciudad: 'Pueblo Lavacalda', tipo: 'fuego',     color: '#ff4d3d', cap: 29 },
  { n: 'Equilibrio', lider: 'Norman',       ciudad: 'Ciudad Petalia',   tipo: 'normal',    color: '#c9c9c9', cap: 31 },
  { n: 'Pluma',      lider: 'Alana',        ciudad: 'Ciudad Arborada',  tipo: 'volador',   color: '#7fb8ff', cap: 35 },
  { n: 'Mente',      lider: 'Vito y Leti',  ciudad: 'Ciudad Algaria',   tipo: 'psiquico',  color: '#ff6fb5', cap: 45 },
  { n: 'Lluvia',     lider: 'Galano',       ciudad: 'Arrecípolis',      tipo: 'agua',      color: '#3fa9ff', cap: 46 },
];
export const CAP_LIGA = 59;

// Zonas de Hoenn para autocompletar el lugar de captura (se puede escribir cualquier otra).
export const ZONAS = [
  'Regalo inicial', 'Ruta 101', 'Ruta 102', 'Ruta 103', 'Ruta 104', 'Bosque Petalia', 'Ruta 116',
  'Túnel Fervegal', 'Cueva Granito', 'Ruta 105', 'Ruta 106', 'Ruta 107', 'Ruta 108', 'Ruta 109',
  'Ruta 110', 'Ruta 117', 'Ruta 111', 'Desierto', 'Ruta 112', 'Ruta 113', 'Ruta 114', 'Ruta 115',
  'Cataratas Meteoro', 'Monte Cenizo', 'Senda Ígnea', 'Ruta 118', 'Ruta 119', 'Ruta 120', 'Ruta 121',
  'Ruta 122', 'Ruta 123', 'Monte Pírico', 'Zona Safari', 'Ruta 124', 'Ruta 125', 'Ruta 126',
  'Ruta 127', 'Ruta 128', 'Ruta 129', 'Ruta 130', 'Ruta 131', 'Ruta 132', 'Ruta 133', 'Ruta 134',
  'Cueva Cardumen', 'Isla Espejismo', 'Cueva Ancestral', 'Pilar Celeste', 'Calle Victoria',
  'Huevo', 'Regalo / evento', 'Otra',
];

export const REGLAS_POR_DEFECTO = {
  capturas: {
    primerEncuentro: true,
    clausulaDuplicados: true,
    clausulaShiny: true,
    pokemonVinculados: false,
    texto: 'Solo se puede capturar el primer Pokémon de cada zona. Si es repetido, se puede volver a intentar.',
  },
  debilitado: { esMuerto: true, texto: 'Un Pokémon debilitado está muerto: va al cementerio y no se puede volver a usar.' },
  nivel: { usarLimite: true, limites: MEDALLAS.map(m => m.cap), limiteLiga: CAP_LIGA,
    texto: 'No se puede superar el nivel del Pokémon más fuerte del próximo líder.' },
  objetos: { curarEnCombate: false, objetosEquipados: true, texto: 'Prohibido usar objetos de curación durante los combates contra líderes.' },
  penalizacion: { texto: 'Si conseguís la siguiente medalla sin haber jugado el combate obligatorio, el que vaya adelantado libera 1 Pokémon.' },
  combate: { formato: 'Individual 6 vs 6', nivel: 'Nivel 50', legendarios: false,
    texto: 'Sin legendarios, cláusula de sueño, sin objetos de curación.' },
  victoria: { puntosVictoria: 3, puntosEmpate: 1, perdedorSacrifica: false,
    texto: 'Gana quien más puntos tenga al terminar la Liga. Desempate: más Pokémon vivos.' },
};

export const TIPO_COLOR = {
  normal: '#a8a77a', fuego: '#ee8130', agua: '#6390f0', electrico: '#f7d02c', planta: '#7ac74c',
  hielo: '#96d9d6', lucha: '#c22e28', veneno: '#a33ea1', tierra: '#e2bf65', volador: '#a98ff3',
  psiquico: '#f95587', bicho: '#a6b91a', roca: '#b6a136', fantasma: '#735797', dragon: '#6f35fc',
  siniestro: '#705746', acero: '#b7b7ce', hada: '#d685ad',
};

const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/';
export const sprite = id => id ? `${SPRITES}${id}.png` : 'img/pokeball.svg';
export const arte = id => id ? `${SPRITES}other/official-artwork/${id}.png` : 'img/pokeball.svg';

let pokedex = null;
export async function cargarPokedex() {
  if (!pokedex) {
    const r = await fetch('data/pokedex.json');
    pokedex = await r.json();
    pokedex.porNombre = new Map(pokedex.pokemon.map(p => [p.n.toLowerCase(), p]));
    pokedex.porId = new Map(pokedex.pokemon.map(p => [p.id, p]));
  }
  return pokedex;
}

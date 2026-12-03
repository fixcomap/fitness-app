// Alimentos favoritos: los que el usuario marca con la estrella para tenerlos a mano en el buscador.
// Se guarda el alimento entero (como los productos de Open Food Facts), así un envasado favorito
// se puede cargar sin internet.
import { ALIMENTOS_CASEROS, leerAlimento, type Alimento } from './alimentos';

export const MAXIMO_FAVORITOS = 200;

// Sólo los alimentos que se pueden volver a elegir: caseros, envasados y propios. Lo cargado a
// mano sin guardar y lo estimado por el coach quedan sólo en su día.
export function puedeSerFavorito(a: Alimento): boolean {
  return a.origen === 'casera' || a.origen === 'envasado' || a.origen === 'propio';
}

export function esFavorito(favoritos: readonly Alimento[], id: string): boolean {
  return favoritos.some((a) => a.id === id);
}

// Lo agrega primero; si ya estaba, lo deja donde estaba.
export function agregarFavorito(favoritos: readonly Alimento[], alimento: Alimento): Alimento[] {
  if (esFavorito(favoritos, alimento.id) || !puedeSerFavorito(alimento)) return [...favoritos];
  return [alimento, ...favoritos].slice(0, MAXIMO_FAVORITOS);
}

// Si ya estaba, lo saca; si no, lo agrega primero.
export function alternarFavorito(favoritos: readonly Alimento[], alimento: Alimento): Alimento[] {
  if (esFavorito(favoritos, alimento.id)) return favoritos.filter((a) => a.id !== alimento.id);
  return agregarFavorito(favoritos, alimento);
}

// Con los valores de ahora: los caseros, de la base de la app; los propios, del guardado (si se
// volvió a crear con el mismo código de barras, el nuevo). Si ya no están, el guardado como estaba.
export function favoritosVigentes(
  favoritos: readonly Alimento[],
  propios: readonly Alimento[],
  caseras: readonly Alimento[] = ALIMENTOS_CASEROS,
): Alimento[] {
  const vigentes = favoritos.map((f) => {
    if (f.origen === 'casera') return caseras.find((c) => c.id === f.id) ?? f;
    if (f.origen === 'propio') {
      const mismoCodigo = f.codigo ? propios.find((p) => p.codigo === f.codigo) : undefined;
      return propios.find((p) => p.id === f.id) ?? mismoCodigo ?? f;
    }
    return f;
  });
  // Dos propios con el mismo código terminan siendo el mismo: queda uno.
  return vigentes.filter((a, i) => vigentes.findIndex((b) => b.id === a.id) === i);
}

export function leerFavoritosGuardados(datos: unknown): Alimento[] {
  if (!Array.isArray(datos)) return [];
  const leidos = datos.map(leerAlimento).filter((a): a is Alimento => a !== null && puedeSerFavorito(a));
  return leidos.filter((a, i) => leidos.findIndex((b) => b.id === a.id) === i).slice(0, MAXIMO_FAVORITOS);
}

// Para el lector de pantalla: lo que hace tocar la estrella.
export function etiquetaFavorito(nombre: string, marcado: boolean): string {
  return marcado ? `Sacar ${nombre} de favoritos` : `Agregar ${nombre} a favoritos`;
}

// ── Pestañas del buscador ──

export type PestanaBuscador = 'favoritos' | 'resultados' | 'recientes';

export const NOMBRE_PESTANA: Record<PestanaBuscador, string> = {
  favoritos: 'Favoritos',
  resultados: 'Resultados',
  recientes: 'Recientes',
};

// Con favoritos, su pestaña va primero y es la que se abre; sin ninguno, va al final (con el
// texto que explica cómo agregarlos) y se abre en Resultados.
export function pestanasBuscador(hayFavoritos: boolean): PestanaBuscador[] {
  return hayFavoritos ? ['favoritos', 'resultados', 'recientes'] : ['resultados', 'recientes', 'favoritos'];
}

export function pestanaInicial(hayFavoritos: boolean): PestanaBuscador {
  return pestanasBuscador(hayFavoritos)[0];
}

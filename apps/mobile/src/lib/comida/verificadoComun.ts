// Cómo entra un producto verificado a mano en los comunes de Argentina. Lo usa scripts/comunes-argentina.mjs,
// que lo importa directo con Node: este archivo no importa nada.
//
// El verificado gana siempre sobre Open Food Facts: de la ficha sólo se aprovecha el nombre y lo demás si es la
// misma (mismo código, o el verificado no fija código). Y entra aunque Open Food Facts no encuentre ninguna
// ficha ni haya código de barras: sus datos alcanzan (en el buscador se encuentra por nombre).

export interface Verificado {
  producto: string;
  codigo?: string;
  [campo: string]: unknown;
}

export interface Elegido<F extends { code?: string }, V> {
  f: F;
  v: V | Verificado;
  revision: { ok: boolean };
  nombre: string;
  verificado?: Verificado;
}

export const NOMBRE_SIN_FICHA = '(verificado a mano)';

export function aplicarVerificado<F extends { code?: string }, V>(
  mejor: Elegido<F, V> | null,
  verificado: Verificado | undefined,
): Elegido<F, V> | null {
  if (!verificado) return mejor;
  const deOff = mejor && (!verificado.codigo || mejor.f.code === verificado.codigo) ? mejor : null;
  const code = verificado.codigo ?? deOff?.f.code;
  return {
    f: { ...(deOff?.f ?? ({} as F)), ...(code ? { code } : { code: undefined }) },
    v: verificado,
    revision: { ok: true },
    nombre: deOff?.nombre ?? NOMBRE_SIN_FICHA,
    verificado,
  };
}

// Entra si hay una ficha con código o si es un verificado (con o sin código).
export const entraEnLaTabla = (mejor: { f: { code?: string }; verificado?: unknown } | null): boolean =>
  !!mejor && (!!mejor.f.code || !!mejor.verificado);

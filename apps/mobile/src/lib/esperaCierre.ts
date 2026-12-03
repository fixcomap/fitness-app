// En iOS, un modal no se puede abrir ni cerrar mientras otro se está cerrando: si se cierran a la vez una
// hoja y el modal de pantalla completa que la contiene (o se abre uno mientras el otro baja), el modal de
// abajo queda trabado y la pantalla queda en negro. Por eso lo que sigue se deja para cuando el modal
// termina de cerrarse (su onDismiss, que existe sólo en iOS). En Android se hace al toque.
//
// Por las dudas, si el aviso de cierre no llega (por ejemplo, el modal ya estaba cerrado), lo pendiente se
// hace igual pasado `MAXIMO_ESPERA_MS`: nunca se pierde.
export const MAXIMO_ESPERA_MS = 1000;

export interface EsperaCierre {
  // Hacer `accion` cuando el modal que se acaba de cerrar termine de irse (reemplaza a lo pendiente).
  despues: (accion: () => void) => void;
  // El onDismiss del modal.
  cerrado: () => void;
}

export function crearEsperaCierre(esIos: boolean, maximoMs: number = MAXIMO_ESPERA_MS): EsperaCierre {
  let pendiente: (() => void) | null = null;
  let reloj: ReturnType<typeof setTimeout> | null = null;

  const hacer = () => {
    if (reloj) clearTimeout(reloj);
    reloj = null;
    const accion = pendiente;
    pendiente = null;
    accion?.();
  };

  return {
    despues: (accion) => {
      if (!esIos) return accion();
      if (reloj) clearTimeout(reloj);
      pendiente = accion;
      reloj = setTimeout(hacer, maximoMs);
    },
    cerrado: hacer,
  };
}

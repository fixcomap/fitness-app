// "¿Traer tus datos?": al entrar con una cuenta que ya tiene copia en la nube, qué hacer con los datos de este
// celu. Hasta que se elija, la copia no sincroniza (nunca pisa la nube sin preguntar).

// Lo que se eligió: el modo con que se sincroniza esa vez (ver sincronizar.ts).
export type Decision = 'juntar' | 'reemplazar';

export type OpcionTraer = 'juntar' | 'reemplazar' | 'ahoraNo';

export const TEXTOS_TRAER = {
  titulo: '¿Traer tus datos?',
  detalle:
    'Tu cuenta ya tiene una copia en la nube. Podés juntarla con lo que hay en este celu o quedarte solo con la ' +
    'de la nube.',
  opciones: {
    juntar: { texto: 'Traer y juntar', ayuda: 'Suma lo de la nube a lo de este celu. Recomendado.' },
    reemplazar: { texto: 'Traer y reemplazar lo de este celu', ayuda: 'Lo de este celu se reemplaza por la copia.' },
    ahoraNo: { texto: 'Ahora no', ayuda: 'No se copia nada hasta que elijas. Podés hacerlo desde Perfil › Tu cuenta.' },
  },
  confirmarReemplazo: {
    titulo: '¿Reemplazar lo de este celu?',
    detalle:
      'Tus comidas, pesos, entrenos y el resto de lo que se copia en este celu se reemplazan por la copia de la ' +
      'nube. Lo de Apple Salud o Health Connect no se toca.',
    boton: 'Reemplazar',
  },
  pendiente: 'Tu cuenta ya tenía una copia en la nube. Elegí qué hacer con los datos de este celu para empezar a copiar.',
  elegir: 'Elegir qué hacer',
} as const;

// Lo que hace cada opción: juntar o reemplazar sincronizan con ese modo; "ahora no" no hace nada.
export function decisionDe(opcion: OpcionTraer): Decision | null {
  return opcion === 'ahoraNo' ? null : opcion;
}

// Reemplazar borra datos de este celu: se confirma aparte.
export const pideConfirmar = (opcion: OpcionTraer): boolean => opcion === 'reemplazar';

// Fuente de actividad de iOS: los pasos de Apple Salud (HealthKit), que guardan el iPhone, el reloj u otras
// apps. Solo lee pasos (HKQuantityTypeIdentifierStepCount). Si Salud no está disponible (Expo Go, el
// simulador, un iPad sin Salud o falla el módulo nativo), usa el podómetro de siempre, sin romper.
// Recibe la API de HealthKit desde afuera (ver fuente.ts), así se puede probar sin el módulo nativo.
import { NOMBRE_APPLE_SALUD } from './avisos';
import type { EstadoPermiso, FuenteActividad } from './FuenteActividad';

export const PASOS_SALUD = 'HKQuantityTypeIdentifierStepCount';
type Pasos = typeof PASOS_SALUD;

// Valores de AuthorizationRequestStatus en HealthKit.
export const PEDIDO_PENDIENTE = 1; // shouldRequest: todavía no se preguntó
export const PEDIDO_HECHO = 2; // unnecessary: ya se preguntó (iOS no dice si dijo que sí o que no)

type Filtro = { filter: { date: { startDate: Date; endDate: Date } }; unit: 'count' };
type Estadistica = { sumQuantity?: { quantity: number }; startDate?: Date };

// Lo que usa la fuente de @kingstinct/react-native-healthkit.
export interface ApiSaludPasos {
  isHealthDataAvailableAsync(): Promise<boolean>;
  getRequestStatusForAuthorization(tipos: { toRead: readonly Pasos[] }): Promise<number>;
  requestAuthorization(tipos: { toRead: readonly Pasos[] }): Promise<boolean>;
  queryStatisticsForQuantity(tipo: Pasos, estadisticas: readonly 'cumulativeSum'[], opciones: Filtro): Promise<Estadistica>;
  queryStatisticsCollectionForQuantity(
    tipo: Pasos,
    estadisticas: readonly 'cumulativeSum'[],
    ancla: Date,
    intervalo: { minute: number },
    opciones: Filtro,
  ): Promise<readonly Estadistica[]>;
}

const LECTURA = { toRead: [PASOS_SALUD] } as const;
const SUMA = ['cumulativeSum'] as const;

const cantidad = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0);
const filtro = (inicio: Date, fin: Date): Filtro => ({ filter: { date: { startDate: inicio, endDate: fin } }, unit: 'count' });

// api: null si el módulo nativo no cargó. abrir: la app Salud (para dar el permiso de pasos) o los Ajustes
// del sistema (el de movimiento, si se usa el podómetro).
export function crearFuenteAppleSalud(
  api: ApiSaludPasos | null,
  podometro: FuenteActividad,
  abrir: (donde: 'salud' | 'ajustes') => void,
): FuenteActividad {
  // Si Salud está disponible se pregunta una sola vez; si falla, se reintenta en la próxima consulta.
  let consulta: Promise<boolean> | null = null;
  let usaSalud = false;
  const saludLista = () => {
    if (!api) return Promise.resolve(false);
    consulta ??= api
      .isHealthDataAvailableAsync()
      .then((ok) => {
        usaSalud = ok === true;
        return usaSalud;
      })
      .catch(() => {
        consulta = null;
        return false;
      });
    return consulta;
  };

  // iOS no le dice a la app si le negaron la lectura: devuelve 0 pasos. Si Salud da 0 y el podómetro ya
  // tiene permiso (sin preguntarlo acá, para no sumar otro cartel), se usan los del podómetro.
  const respaldo = async (inicio: Date, fin: Date): Promise<number> => {
    try {
      if ((await podometro.permiso()) !== 'concedido') return 0;
      return cantidad(await podometro.pasosEntre(inicio, fin));
    } catch {
      return 0;
    }
  };

  return {
    get nombre() {
      return usaSalud ? NOMBRE_APPLE_SALUD : podometro.nombre;
    },

    async disponible() {
      return (await saludLista()) || podometro.disponible();
    },

    async permiso(): Promise<EstadoPermiso> {
      if (!(await saludLista()) || !api) return podometro.permiso();
      try {
        const estado = await api.getRequestStatusForAuthorization(LECTURA);
        if (estado === PEDIDO_PENDIENTE) return 'sin-preguntar';
        return estado === PEDIDO_HECHO ? 'concedido' : 'denegado';
      } catch {
        return 'denegado';
      }
    },

    async pedirPermiso(): Promise<EstadoPermiso> {
      if (!(await saludLista()) || !api) return podometro.pedirPermiso();
      try {
        // true: se mostró el cartel (o ya se había mostrado); no dice si eligió pasos.
        return (await api.requestAuthorization(LECTURA)) ? 'concedido' : 'denegado';
      } catch {
        return 'denegado';
      }
    },

    async pasosEntre(inicio, fin) {
      if (fin.getTime() <= inicio.getTime()) return 0;
      if (!(await saludLista()) || !api) return podometro.pasosEntre(inicio, fin);
      const { sumQuantity } = await api.queryStatisticsForQuantity(PASOS_SALUD, SUMA, filtro(inicio, fin));
      const pasos = cantidad(sumQuantity?.quantity);
      return pasos > 0 ? pasos : respaldo(inicio, fin);
    },

    async pasosPorIntervalos(inicio, fin, minutos) {
      const largo = minutos * 60_000;
      const total = Math.max(0, Math.ceil((fin.getTime() - inicio.getTime()) / largo));
      const pasos = new Array<number>(total).fill(0);
      if (total === 0) return pasos;
      const desde = (i: number) => new Date(inicio.getTime() + i * largo);
      const hasta = (i: number) => new Date(Math.min(fin.getTime(), inicio.getTime() + (i + 1) * largo));
      if ((await saludLista()) && api) {
        const grupos = await api.queryStatisticsCollectionForQuantity(PASOS_SALUD, SUMA, inicio, { minute: minutos }, filtro(inicio, fin));
        // Cada intervalo por su hora de inicio: Salud puede omitir los vacíos.
        for (const { sumQuantity, startDate } of grupos) {
          if (!startDate) continue;
          const i = Math.round((startDate.getTime() - inicio.getTime()) / largo);
          if (i >= 0 && i < total) pasos[i] += cantidad(sumQuantity?.quantity);
        }
        if (pasos.some((p) => p > 0)) return pasos;
        // Todo en 0: quizás negó la lectura; como en pasosEntre, el podómetro si ya tiene permiso.
        if ((await podometro.permiso().catch(() => 'denegado')) !== 'concedido') return pasos;
      }
      // El podómetro no agrupa: un intervalo por vez.
      return Promise.all(pasos.map((_, i) => podometro.pasosEntre(desde(i), hasta(i)).then(cantidad, () => 0)));
    },

    abrirAjustes() {
      try {
        abrir(usaSalud ? 'salud' : 'ajustes');
      } catch {
        // Si no se puede abrir, el aviso sigue mostrando cómo cargar a mano.
      }
    },
  };
}

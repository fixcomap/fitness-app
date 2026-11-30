// Fuente de actividad basada en Health Connect (Android). Lee sólo los pasos
// (permiso READ_STEPS) que guardan el celu, el reloj u otras apps.
// Recibe la API de Health Connect y la marca de "ya preguntamos" desde afuera
// (ver fuente.ts), así se puede probar sin el módulo nativo.
import type { FuenteActividad } from './FuenteActividad';

// Valor de SdkAvailabilityStatus.SDK_AVAILABLE en react-native-health-connect.
export const SDK_DISPONIBLE = 3;

interface PermisoSalud {
  accessType: string;
  recordType: string;
}

type Rango = { operator: 'between'; startTime: string; endTime: string };

// Lo que usa la fuente de react-native-health-connect.
export interface ApiHealthConnect {
  getSdkStatus(): Promise<number>;
  initialize(): Promise<boolean>;
  getGrantedPermissions(): Promise<PermisoSalud[]>;
  requestPermission(permisos: { accessType: 'read'; recordType: 'Steps' }[]): Promise<PermisoSalud[]>;
  aggregateRecord(pedido: { recordType: 'Steps'; timeRangeFilter: Rango }): Promise<{ COUNT_TOTAL: number }>;
  aggregateGroupByDuration(pedido: {
    recordType: 'Steps';
    timeRangeFilter: Rango;
    timeRangeSlicer: { duration: 'MINUTES'; length: number };
  }): Promise<{ result: { COUNT_TOTAL: number }; startTime: string }[]>;
  openHealthConnectSettings(): void;
}

// Health Connect no distingue "nunca preguntamos" de "dijo que no" (y después de
// dos rechazos ni muestra el diálogo), así que la app guarda si ya preguntó.
export interface MarcaPermiso {
  yaPreguntamos(): Promise<boolean>;
  marcarPreguntado(): Promise<void>;
}

const PERMISO_PASOS = { accessType: 'read', recordType: 'Steps' } as const;

const tienePasos = (permisos: readonly PermisoSalud[]) =>
  permisos.some((p) => p.accessType === PERMISO_PASOS.accessType && p.recordType === PERMISO_PASOS.recordType);

const rango = (inicio: Date, fin: Date): Rango => ({
  operator: 'between',
  startTime: inicio.toISOString(),
  endTime: fin.toISOString(),
});

const cantidad = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : 0);

export function crearFuenteHealthConnect(hc: ApiHealthConnect, marca: MarcaPermiso): FuenteActividad {
  // El cliente se inicializa una sola vez; si falla, se reintenta en la próxima consulta.
  let cliente: Promise<boolean> | null = null;
  const listo = () => {
    cliente ??= hc
      .getSdkStatus()
      .then((estado) => estado === SDK_DISPONIBLE && hc.initialize())
      .then((ok) => {
        if (!ok) cliente = null;
        return ok;
      })
      .catch(() => {
        cliente = null;
        return false;
      });
    return cliente;
  };

  return {
    nombre: 'Health Connect',

    disponible: listo,

    async permiso() {
      try {
        if (!(await listo())) return 'denegado';
        if (tienePasos(await hc.getGrantedPermissions())) return 'concedido';
        return (await marca.yaPreguntamos()) ? 'denegado' : 'sin-preguntar';
      } catch {
        return 'denegado';
      }
    },

    async pedirPermiso() {
      try {
        if (!(await listo())) return 'denegado';
        await marca.marcarPreguntado();
        return tienePasos(await hc.requestPermission([PERMISO_PASOS])) ? 'concedido' : 'denegado';
      } catch {
        return 'denegado';
      }
    },

    async pasosEntre(inicio, fin) {
      if (fin.getTime() <= inicio.getTime()) return 0;
      if (!(await listo())) throw new Error('Health Connect no está disponible');
      const { COUNT_TOTAL } = await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter: rango(inicio, fin) });
      return cantidad(COUNT_TOTAL);
    },

    async pasosPorIntervalos(inicio, fin, minutos) {
      const largo = minutos * 60_000;
      const total = Math.max(0, Math.ceil((fin.getTime() - inicio.getTime()) / largo));
      const pasos = new Array<number>(total).fill(0);
      if (total === 0) return pasos;
      if (!(await listo())) throw new Error('Health Connect no está disponible');
      const grupos = await hc.aggregateGroupByDuration({
        recordType: 'Steps',
        timeRangeFilter: rango(inicio, fin),
        timeRangeSlicer: { duration: 'MINUTES', length: minutos },
      });
      // Se ubica cada grupo por su hora de inicio: Health Connect puede omitir los intervalos vacíos.
      for (const { result, startTime } of grupos) {
        const i = Math.round((Date.parse(startTime) - inicio.getTime()) / largo);
        if (i >= 0 && i < total) pasos[i] += cantidad(result?.COUNT_TOTAL);
      }
      return pasos;
    },

    abrirAjustes() {
      try {
        hc.openHealthConnectSettings();
      } catch {
        // Si no se puede abrir, el aviso sigue mostrando cómo cargar a mano.
      }
    },
  };
}

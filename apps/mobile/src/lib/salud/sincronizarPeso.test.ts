import { CONFIGURACION_POR_DEFECTO, leerConfiguracion } from '../configuracion';
import { borrarPeso, type RegistroPeso } from '../peso';
import { cambiosParaSalud, combinarPesosDeSalud, type MuestraPeso } from './pesoSalud';
import {
  activarPesoEnSalud,
  desdeParaLeer,
  mandarCambiosASalud,
  traerPesosDeSalud,
  type ApiPesoSalud,
} from './sincronizarPeso';

// Una Salud de mentira que anota todo lo que se le pide.
function saludFalsa(muestras: MuestraPeso[] = []) {
  const llamadas: string[] = [];
  let siguiente = 0;
  const api: ApiPesoSalud = {
    disponible: jest.fn(async () => true),
    pedirPermiso: jest.fn(async () => {
      llamadas.push('permiso');
      return true;
    }),
    leer: jest.fn(async (desde: Date) => {
      llamadas.push(`leer desde ${desde.toISOString().slice(0, 10)}`);
      return muestras;
    }),
    escribir: jest.fn(async (kg: number) => {
      llamadas.push(`escribir ${kg}`);
      return `escrito-${++siguiente}`;
    }),
    borrar: jest.fn(async (uuid: string) => {
      llamadas.push(`borrar ${uuid}`);
    }),
  };
  return { api, llamadas };
}

const AHORA = new Date('2026-12-07T12:00:00.000Z');
const diaDe = (iso: string) => iso.slice(0, 10);
const mio = (dia: string, kg: number, idExterno?: string): RegistroPeso => ({
  id: `app-${dia}`,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  kg,
  origen: 'app',
  ...(idExterno && { idExterno }),
});

describe('el interruptor de Apple Salud', () => {
  test('arranca apagado', () => {
    expect(CONFIGURACION_POR_DEFECTO.pesoAppleSalud).toBe(false);
    expect(leerConfiguracion({}).pesoAppleSalud).toBe(false);
    expect(leerConfiguracion({ pesoAppleSalud: true }).pesoAppleSalud).toBe(true);
    expect(leerConfiguracion({ pesoAppleSalud: 'si' }).pesoAppleSalud).toBe(false);
  });

  test('al prenderlo pide sólo el permiso del peso; sin Salud, avisa', async () => {
    const { api, llamadas } = saludFalsa();
    expect(await activarPesoEnSalud(api)).toBe('activo');
    expect(llamadas).toEqual(['permiso']);
    expect(await activarPesoEnSalud(null)).toBe('no-disponible');
    const sinSalud = { ...api, disponible: async () => false };
    expect(await activarPesoEnSalud(sinSalud)).toBe('no-disponible');
    const falla = { ...api, disponible: async () => Promise.reject(new Error('sin módulo')) };
    expect(await activarPesoEnSalud(falla)).toBe('no-disponible');
  });
});

describe('prendido', () => {
  test('trae los pesos de los últimos 2 años', async () => {
    const muestra = { uuid: 'u1', kg: 80, medido: '2026-12-01T07:00:00.000Z', deLaApp: false };
    const { api, llamadas } = saludFalsa([muestra]);
    expect(await traerPesosDeSalud(api, true, AHORA)).toEqual([muestra]);
    expect(llamadas).toEqual([`leer desde ${desdeParaLeer(AHORA).toISOString().slice(0, 10)}`]);
    expect(desdeParaLeer(AHORA).toISOString().slice(0, 10)).toBe('2024-12-07');
  });

  test('escribe lo anotado, borra lo borrado y devuelve los ids de Salud', async () => {
    const { api, llamadas } = saludFalsa();
    const viejo = mio('2026-12-01', 80, 'u-viejo');
    const nuevo = mio('2026-12-02', 79.6);
    const cambios = cambiosParaSalud([viejo], [nuevo]);
    const escritos = await mandarCambiosASalud(api, true, cambios);
    expect(llamadas).toEqual(['borrar u-viejo', 'escribir 79.6']);
    expect(escritos).toEqual([{ registro: nuevo, uuid: 'escrito-1' }]);
  });

  test('si Salud falla, sigue con lo demás', async () => {
    const { api } = saludFalsa();
    const conFallas = { ...api, borrar: async () => Promise.reject(new Error('x')), escribir: async () => null };
    const cambios = { escribir: [mio('2026-12-02', 79)], borrar: ['u1'] };
    await expect(mandarCambiosASalud(conFallas, true, cambios)).resolves.toEqual([]);
  });
});

describe('al apagarlo', () => {
  test('deja de leer y de escribir en Salud, y no borra nada allá', async () => {
    const { api, llamadas } = saludFalsa([{ uuid: 'u1', kg: 80, medido: '2026-12-01T07:00:00.000Z', deLaApp: false }]);
    expect(await traerPesosDeSalud(api, false, AHORA)).toBeNull();
    const escrito = mio('2026-12-03', 81, 'u-escrito');
    // Aunque se anote, se edite o se borre en la app, en Salud no se hace nada.
    const cambios = cambiosParaSalud([escrito], [mio('2026-12-04', 80)]);
    expect(cambios.borrar).toEqual(['u-escrito']);
    expect(await mandarCambiosASalud(api, false, cambios)).toEqual([]);
    expect(llamadas).toEqual([]);
    expect(api.leer).not.toHaveBeenCalled();
    expect(api.escribir).not.toHaveBeenCalled();
    expect(api.borrar).not.toHaveBeenCalled();
  });

  test('los pesos que ya se trajeron quedan en la app', async () => {
    const { api } = saludFalsa([{ uuid: 'u1', kg: 80, medido: '2026-12-01T07:00:00.000Z', deLaApp: false }]);
    // Prendido: se traen.
    const muestras = (await traerPesosDeSalud(api, true, AHORA))!;
    const conImportados = combinarPesosDeSalud([mio('2026-12-02', 79)], muestras, [], diaDe, () => 'imp');
    expect(conImportados.map((r) => r.origen)).toEqual(['apple-health', 'app']);
    // Apagado: no se trae nada y no hay nada que combinar, así que los pesos quedan como estaban.
    expect(await traerPesosDeSalud(api, false, AHORA)).toBeNull();
    expect(conImportados).toHaveLength(2);
    // Borrar uno en la app tampoco toca Salud: el importado es de otra app y queda descartado.
    const sinUno = borrarPeso([...conImportados], 'imp');
    const cambios = cambiosParaSalud(conImportados, sinUno);
    expect(cambios).toEqual({ escribir: [], borrar: [], descartar: ['u1'] });
  });
});

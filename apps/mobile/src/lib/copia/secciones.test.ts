import { hashDe, hashLista, jsonCanonico } from './hash';
import { datosDeEjemplo, HOY_EJEMPLO, PERFIL_EJEMPLO, vacios } from './paraTests';
import {
  aplicarSecciones,
  armarSecciones,
  corteDe,
  esConocida,
  esMesViejo,
  esViejo,
  vacioDe,
  vistaLocal,
} from './secciones';
import type { RegistroPeso } from '../peso';

const ida = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('hash', () => {
  test('el mismo dato con las claves en otro orden da la misma huella', () => {
    expect(jsonCanonico({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe('{"a":[2,{"c":4,"d":3}],"b":1}');
    expect(hashDe({ a: 1, b: 2 })).toBe(hashDe({ b: 2, a: 1 }));
    expect(hashDe({ a: 1 })).not.toBe(hashDe({ a: 2 }));
    // Una clave con undefined es lo mismo que no tenerla (así queda al pasar por JSON).
    expect(hashDe({ a: 1, b: undefined })).toBe(hashDe({ a: 1 }));
  });

  test('en una lista con id no cuenta el orden', () => {
    expect(hashLista([{ id: 'b' }, { id: 'a' }])).toBe(hashLista([{ id: 'a' }, { id: 'b' }]));
    expect(hashLista([{ id: 'a' }])).not.toBe(hashLista([{ id: 'a' }, { id: 'b' }]));
  });
});

describe('armar las secciones', () => {
  test('una por tipo de dato, y el diario y el agua por mes', () => {
    const secciones = armarSecciones(datosDeEjemplo());
    const nombres = Object.keys(secciones).sort();
    expect(nombres).toEqual(
      expect.arrayContaining(['perfil', 'config', 'entrenos', 'pesos', 'medidas', 'comidas:2026-11', 'comidas:2026-12', 'agua:2026-12']),
    );
    // Las listas vacías no van.
    expect(nombres).not.toContain('rutinas');
    expect(nombres.every(esConocida)).toBe(true);
    const comidas = secciones['comidas:2026-12'] as { dia: string }[];
    expect(comidas.length).toBeGreaterThan(0);
    expect(comidas.every((c) => c.dia.startsWith('2026-12'))).toBe(true);
  });

  test('nunca sube lo leído de Salud ni lo que depende del celu', () => {
    const datos = datosDeEjemplo();
    const deSalud: RegistroPeso[] = [
      { id: 'hk1', dia: '2026-12-06', medido: '2026-12-06T08:00:00.000Z', kg: 61, origen: 'apple-health', idExterno: 'x' },
      { id: 'hc1', dia: '2026-12-05', medido: '2026-12-05T08:00:00.000Z', kg: 61.2, origen: 'health-connect', idExterno: 'y' },
    ];
    datos.pesos = [...datos.pesos, ...deSalud];
    datos.perfil = { ...PERFIL_EJEMPLO, esPremium: true };
    datos.config = { ...datos.config, pesoAppleSalud: true, avisoSinPasosCerrado: true };
    const secciones = armarSecciones(datos);

    const pesos = secciones.pesos as RegistroPeso[];
    expect(pesos.length).toBeGreaterThan(0);
    expect(pesos.every((p) => p.origen === 'app')).toBe(true);
    expect(secciones.perfil).not.toHaveProperty('esPremium');
    expect(secciones.config).not.toHaveProperty('pesoAppleSalud');
    expect(secciones.config).not.toHaveProperty('avisoSinPasosCerrado'); // el aviso de pasos es de cada celu
    // Ni chat, ni consejos, ni el historial de pasos de Salud, ni fotos: no hay sección para eso.
    const texto = JSON.stringify(secciones);
    for (const nada of ['chat', 'consejo', 'actividad', 'historial', 'foto', 'imagen":"file']) {
      expect(Object.keys(secciones).some((s) => s.includes(nada))).toBe(false);
    }
    expect(texto).not.toContain('hk1');
  });

  test('sin perfil (todavía en el onboarding) no hay sección perfil', () => {
    expect(armarSecciones(vacios())).toEqual({ config: expect.any(Object) });
  });
});

describe('aplicar lo de la nube', () => {
  test('armar y aplicar en un celu vacío deja los mismos datos', () => {
    const datos = datosDeEjemplo();
    const aplicados = aplicarSecciones(vacios(), ida(armarSecciones(datos)));
    expect(aplicados.perfil).toEqual(PERFIL_EJEMPLO);
    expect(aplicados.config).toEqual(datos.config);
    expect(hashLista(aplicados.comidas)).toBe(hashLista(datos.comidas));
    expect(hashLista(aplicados.agua)).toBe(hashLista(datos.agua));
    expect(hashLista(aplicados.entrenos)).toBe(hashLista(datos.entrenos));
    expect(hashLista(aplicados.pesos)).toBe(hashLista(datos.pesos));
    expect(hashLista(aplicados.medidas)).toBe(hashLista(datos.medidas));
  });

  test('lo que no se copia queda como estaba en el celu', () => {
    const local = { ...datosDeEjemplo(), perfil: { ...PERFIL_EJEMPLO, esPremium: true } };
    local.config = { ...local.config, pesoAppleSalud: true };
    const deSalud: RegistroPeso = { id: 'hk1', dia: '2026-10-01', medido: '2026-10-01T08:00:00.000Z', kg: 63, origen: 'apple-health' };
    local.pesos = [...local.pesos, deSalud];
    const nube = { perfil: { ...PERFIL_EJEMPLO, nombre: 'Ana María' }, config: { ...local.config, pesoAppleSalud: false, metaPasos: 12000 }, pesos: [] };
    const aplicados = aplicarSecciones(local, ida(nube));
    expect(aplicados.perfil).toEqual({ ...PERFIL_EJEMPLO, nombre: 'Ana María', esPremium: true });
    expect([aplicados.config.metaPasos, aplicados.config.pesoAppleSalud]).toEqual([12000, true]);
    expect(aplicados.pesos.map((p) => p.id)).toEqual(['hk1']);
  });

  test('el aviso sin pasos cerrado es de cada celu: lo de la nube no lo cambia, ni para cerrarlo ni para abrirlo', () => {
    for (const enElCelu of [true, false]) {
      const local = datosDeEjemplo();
      local.config = { ...local.config, avisoSinPasosCerrado: enElCelu };
      const nube = { config: { ...local.config, avisoSinPasosCerrado: !enElCelu, metaPasos: 12000 } };
      const aplicados = aplicarSecciones(local, ida(nube));
      expect([aplicados.config.metaPasos, aplicados.config.avisoSinPasosCerrado]).toEqual([12000, enElCelu]);
    }
  });

  test('un peso anotado gana al de Salud del mismo día', () => {
    const local = vacios();
    local.pesos = [{ id: 'hk1', dia: '2026-12-01', medido: '2026-12-01T08:00:00.000Z', kg: 63, origen: 'apple-health' }];
    const anotado: RegistroPeso = { id: 'p1', dia: '2026-12-01', medido: '2026-12-01T09:00:00.000Z', kg: 62.5, origen: 'app' };
    expect(aplicarSecciones(local, { pesos: [anotado] }).pesos).toEqual([anotado]);
  });

  test('un mes del diario reemplaza solo ese mes', () => {
    const local = datosDeEjemplo();
    const noviembre = local.comidas.filter((c) => c.dia.startsWith('2026-11'));
    const aplicados = aplicarSecciones(local, { 'comidas:2026-12': [] });
    expect(hashLista(aplicados.comidas)).toBe(hashLista(noviembre));
  });

  test('datos rotos de la nube no entran', () => {
    const local = datosDeEjemplo();
    const aplicados = aplicarSecciones(local, { perfil: { nombre: '' }, rutinas: [{ id: 3 }], 'comidas:2026-12': 'nada' });
    expect(aplicados.perfil).toEqual(PERFIL_EJEMPLO);
    expect(aplicados.rutinas).toEqual([]);
    expect(aplicados.comidas.some((c) => c.dia.startsWith('2026-12'))).toBe(false);
  });
});

describe('lo que el celu ya descartó por viejo', () => {
  const corte = corteDe(HOY_EJEMPLO);

  test('el corte son los días que guarda el celu', () => {
    expect(corte).toBe('2026-08-09');
  });

  test('un mes entero más viejo que el corte no se toca; el del corte sí', () => {
    expect(esMesViejo('comidas:2026-07', corte)).toBe(true);
    expect(esMesViejo('comidas:2026-08', corte)).toBe(false);
    expect(esMesViejo('agua:2026-12', corte)).toBe(false);
    expect(esMesViejo('perfil', corte)).toBe(false);
  });

  test('vista del celu: sin los registros más viejos que el corte', () => {
    const agosto = [{ id: 'a', dia: '2026-08-01' }, { id: 'b', dia: '2026-08-20' }];
    expect(vistaLocal('comidas:2026-08', agosto, corte)).toEqual([{ id: 'b', dia: '2026-08-20' }]);
    expect(vistaLocal('rutinas', agosto, corte)).toBe(agosto);
    expect(esViejo('rutinas', corte)).toBeNull();
    expect(esViejo('agua:2026-08', corte)?.({ dia: '2026-08-01' })).toBe(true);
  });

  test('vacío: lista o nada', () => {
    expect([vacioDe('rutinas'), vacioDe('comidas:2026-12'), vacioDe('perfil')]).toEqual([[], [], null]);
  });

  test('secciones que la app no conoce', () => {
    for (const s of ['otra', 'comidas', 'rutinas:2026-12', 'comidas:2026-12:x', 'perfil:2026-12']) expect(esConocida(s)).toBe(false);
  });
});

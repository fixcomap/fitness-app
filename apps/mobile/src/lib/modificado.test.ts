import { leerDiarioGuardado } from './comida/diario';
import { leerConfiguracion } from './configuracion';
import { leerRutinasGuardadas } from './entreno/rutinas';
import { fechaModificado, leerModificado, sellarLista, sellarObjeto } from './modificado';
import { leerPerfilGuardado } from './perfil';
import { leerPropiosGuardados } from './comida/propios';
import { datosDeEjemplo, PERFIL_EJEMPLO } from './copia/paraTests';

const AYER = '2026-12-06T10:00:00.000Z';
const AHORA = '2026-12-07T15:00:00.000Z';
const DE_LA_NUBE = '2026-12-07T09:00:00.000Z';

describe('sellarLista: la fecha de modificación al guardar', () => {
  const guardados = [
    { id: 'a', kg: 60, modificado: AYER },
    { id: 'b', kg: 61, modificado: AYER },
  ];

  test('lo que no cambió conserva su fecha, aunque la pantalla no la tenga', () => {
    expect(sellarLista(guardados, [{ id: 'a', kg: 60 }, guardados[1]], AHORA)).toEqual(guardados);
  });

  test('lo cambiado y lo nuevo llevan la de ahora', () => {
    const r = sellarLista(guardados, [{ ...guardados[0], kg: 59 }, { id: 'c', kg: 62 }], AHORA);
    expect(r).toEqual([
      { id: 'a', kg: 59, modificado: AHORA },
      { id: 'c', kg: 62, modificado: AHORA },
    ]);
  });

  test('lo que trae otra fecha (vino de la nube) queda con la suya', () => {
    expect(sellarLista(guardados, [{ id: 'a', kg: 58, modificado: DE_LA_NUBE }], AHORA)).toEqual([
      { id: 'a', kg: 58, modificado: DE_LA_NUBE },
    ]);
  });

  test('sin nada guardado antes (o guardado roto), todo lleva la de ahora', () => {
    expect(sellarLista(null, [{ id: 'a', kg: 60 }], AHORA)).toEqual([{ id: 'a', kg: 60, modificado: AHORA }]);
    expect(sellarLista('roto', [{ id: 'a', kg: 60 }], AHORA)).toEqual([{ id: 'a', kg: 60, modificado: AHORA }]);
  });
});

test('sellarObjeto: el perfil o la configuración enteros', () => {
  const perfil = { ...PERFIL_EJEMPLO, modificado: AYER };
  expect(sellarObjeto(perfil, { ...PERFIL_EJEMPLO }, AHORA).modificado).toBe(AYER);
  expect(sellarObjeto(perfil, { ...perfil, nombre: 'Ana María' }, AHORA).modificado).toBe(AHORA);
  expect(sellarObjeto(null, { ...PERFIL_EJEMPLO }, AHORA).modificado).toBe(AHORA);
});

test('fechaModificado y leerModificado: solo fechas válidas', () => {
  expect(fechaModificado({ modificado: AYER })).toBe(Date.parse(AYER));
  expect(fechaModificado({ modificado: 'mañana' })).toBeNull();
  expect(fechaModificado({})).toBeNull();
  expect(leerModificado(AYER)).toEqual({ modificado: AYER });
  expect(leerModificado(3)).toEqual({});
});

test('los validadores de lo guardado conservan la fecha (y descartan una rota)', () => {
  const comida = { ...datosDeEjemplo().comidas[0], modificado: AYER };
  expect(leerDiarioGuardado([comida])[0].modificado).toBe(AYER);
  expect(leerDiarioGuardado([{ ...comida, modificado: 'x' }])[0]).not.toHaveProperty('modificado');
  expect(leerPerfilGuardado({ ...PERFIL_EJEMPLO, modificado: AYER })?.modificado).toBe(AYER);
  expect(leerConfiguracion({ metaPasos: 8000, modificado: AYER }).modificado).toBe(AYER);
  const rutina = { id: 'r1', nombre: 'Push', dias: [0], ejercicios: [], modificado: AYER };
  expect(leerRutinasGuardadas([rutina])[0].modificado).toBe(AYER);
  const propio = {
    id: 'propio:1',
    nombre: 'Alfajor',
    origen: 'propio',
    marca: null,
    codigo: null,
    imagen: null,
    kcal: 440,
    proteinas: 5,
    carbos: 62,
    grasas: 19,
    porciones: [],
    fuente: 'x',
    modificado: AYER,
  };
  expect(leerPropiosGuardados([propio])[0].modificado).toBe(AYER);
});

import { CONFIGURACION_POR_DEFECTO, configuracionUsuarioNuevo, leerConfiguracion, validarMetaPasos } from './configuracion';

test('la meta de pasos por defecto es 10.000, el peso se ve en Inicio y el recordatorio está apagado', () => {
  expect(CONFIGURACION_POR_DEFECTO.metaPasos).toBe(10000);
  expect(CONFIGURACION_POR_DEFECTO.mostrarPesoEnInicio).toBe(true);
  expect(CONFIGURACION_POR_DEFECTO.recordatorioPeso.activo).toBe(false);
});

test('la meta de agua: por defecto la calcula el peso; la escrita a mano se guarda; si no vale, vuelve al peso', () => {
  expect(CONFIGURACION_POR_DEFECTO.metaAguaMl).toBeNull();
  expect(leerConfiguracion({}).metaAguaMl).toBeNull();
  expect(leerConfiguracion({ metaAguaMl: 3000 }).metaAguaMl).toBe(3000);
  expect(leerConfiguracion({ metaAguaMl: 3020 }).metaAguaMl).toBe(3000);
  expect(leerConfiguracion({ metaAguaMl: 50 }).metaAguaMl).toBeNull();
  expect(leerConfiguracion({ metaAguaMl: '3000' }).metaAguaMl).toBeNull();
  expect(leerConfiguracion({ metaAguaMl: null }).metaAguaMl).toBeNull();
});

test('el recordatorio guardado; si no cierra, apagado', () => {
  const recordatorioPeso = { activo: true, hora: 7, minuto: 0, dias: [1, 4] };
  expect(leerConfiguracion({ recordatorioPeso }).recordatorioPeso).toEqual(recordatorioPeso);
  expect(leerConfiguracion({ recordatorioPeso: { activo: true } }).recordatorioPeso.activo).toBe(false);
});

describe('validarMetaPasos', () => {
  test('redondea a la centena', () => {
    expect(validarMetaPasos(8049)).toBe(8000);
    expect(validarMetaPasos(8050)).toBe(8100);
  });

  test('rechaza valores fuera de rango o no numéricos', () => {
    expect(validarMetaPasos(500)).toBeNull();
    expect(validarMetaPasos(60000)).toBeNull();
    expect(validarMetaPasos(Number.NaN)).toBeNull();
  });
});

describe('leerConfiguracion', () => {
  test('sin nada guardado usa los valores por defecto', () => {
    expect(leerConfiguracion(null)).toEqual(CONFIGURACION_POR_DEFECTO);
    expect(leerConfiguracion('basura')).toEqual(CONFIGURACION_POR_DEFECTO);
  });

  test('usa la meta guardada si es válida', () => {
    expect(leerConfiguracion({ metaPasos: 8000 })).toEqual({ ...CONFIGURACION_POR_DEFECTO, metaPasos: 8000 });
  });

  test('el peso oculto en Inicio, si se eligió; si lo guardado no es un sí o un no, se ve', () => {
    expect(leerConfiguracion({ metaPasos: 8000, mostrarPesoEnInicio: false })).toEqual({
      ...CONFIGURACION_POR_DEFECTO,
      metaPasos: 8000,
      mostrarPesoEnInicio: false,
    });
    expect(leerConfiguracion({ mostrarPesoEnInicio: 'no' }).mostrarPesoEnInicio).toBe(true);
  });

  test('usuario nuevo: "Registrar el agua" apagado; si ya tenía un valor guardado, se respeta', () => {
    expect(configuracionUsuarioNuevo(null).registrarAgua).toBe(false);
    expect(configuracionUsuarioNuevo({ metaPasos: 8000 })).toEqual({ ...CONFIGURACION_POR_DEFECTO, metaPasos: 8000, registrarAgua: false });
    expect(configuracionUsuarioNuevo({ registrarAgua: true }).registrarAgua).toBe(true);
    expect(configuracionUsuarioNuevo({ registrarAgua: false }).registrarAgua).toBe(false);
    expect(configuracionUsuarioNuevo({ registrarAgua: 'no' }).registrarAgua).toBe(false);
  });

  test('a los que ya usaban la app no se les cambia: sin el campo guardado, queda prendido; se puede apagar', () => {
    expect(CONFIGURACION_POR_DEFECTO.registrarAgua).toBe(true);
    expect(leerConfiguracion({ registrarAgua: false }).registrarAgua).toBe(false);
    expect(leerConfiguracion({ registrarAgua: 'no' }).registrarAgua).toBe(true);
    // la configuración de antes (sin el campo) lo deja prendido
    expect(leerConfiguracion({ metaPasos: 8000 }).registrarAgua).toBe(true);
  });

  test('descarta una meta guardada inválida', () => {
    expect(leerConfiguracion({ metaPasos: -3 })).toEqual(CONFIGURACION_POR_DEFECTO);
  });
});

test('Tu semana: el peso se ve por defecto, el aviso de los lunes está apagado y la tarjeta sin cerrar', () => {
  expect(CONFIGURACION_POR_DEFECTO.pesoEnResumen).toBe(true);
  expect(CONFIGURACION_POR_DEFECTO.recordatorioResumen.activo).toBe(false);
  expect(CONFIGURACION_POR_DEFECTO.resumenCerrado).toBeNull();
  const leida = leerConfiguracion({
    pesoEnResumen: false,
    recordatorioResumen: { activo: true, hora: 10, minuto: 15, dias: [1] },
    resumenCerrado: '2026-11-30',
  });
  expect(leida.pesoEnResumen).toBe(false);
  expect(leida.recordatorioResumen).toEqual({ activo: true, hora: 10, minuto: 15, dias: [1] });
  expect(leida.resumenCerrado).toBe('2026-11-30');
  expect(leerConfiguracion({ pesoEnResumen: 'no', resumenCerrado: 'ayer' })).toMatchObject({
    pesoEnResumen: true,
    resumenCerrado: null,
  });
});

test('la meta adaptativa: apagada por defecto; lo guardado se lee y lo inválido se descarta', () => {
  expect(CONFIGURACION_POR_DEFECTO.metaAdaptativa).toBe(false);
  expect(CONFIGURACION_POR_DEFECTO.metaAdaptativaRespondida).toBeNull();
  expect(leerConfiguracion({ metaAdaptativa: true, metaAdaptativaRespondida: '2026-12-07' })).toMatchObject({
    metaAdaptativa: true,
    metaAdaptativaRespondida: '2026-12-07',
  });
  expect(leerConfiguracion({ metaAdaptativa: 1, metaAdaptativaRespondida: 7 })).toMatchObject({
    metaAdaptativa: false,
    metaAdaptativaRespondida: null,
  });
});

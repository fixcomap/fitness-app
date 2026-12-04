import {
  alternarDia,
  leerRecordatorioPeso,
  MENSAJES_RECORDATORIO_PESO,
  proximosAvisos,
  RECORDATORIO_PESO_POR_DEFECTO,
  textoRecordatorio,
  type RecordatorioPeso,
} from './recordatorioPeso';

const prendido: RecordatorioPeso = { activo: true, hora: 7, minuto: 30, dias: [1, 3, 5] };

test('apagado por defecto: los lunes a las 8:00 si se prende', () => {
  expect(RECORDATORIO_PESO_POR_DEFECTO).toEqual({ activo: false, hora: 8, minuto: 0, dias: [1] });
  expect(proximosAvisos(RECORDATORIO_PESO_POR_DEFECTO, new Date(2026, 11, 4), 10)).toEqual([]);
});

describe('leer lo guardado', () => {
  test('válido, con los días sin repetir y ordenados', () => {
    expect(leerRecordatorioPeso({ activo: true, hora: 7, minuto: 30, dias: [5, 1, 3, 3] })).toEqual(prendido);
  });

  test('si algo no cierra, el de por defecto (apagado)', () => {
    for (const malo of [
      null,
      'si',
      { ...prendido, activo: 'si' },
      { ...prendido, hora: 24 },
      { ...prendido, minuto: 7.5 },
      { ...prendido, dias: [] },
      { ...prendido, dias: [0, 8] },
    ]) {
      expect(leerRecordatorioPeso(malo)).toEqual(RECORDATORIO_PESO_POR_DEFECTO);
    }
  });
});

test('prender y apagar días, sin quedarse sin ninguno', () => {
  expect(alternarDia(prendido, 7).dias).toEqual([1, 3, 5, 7]);
  expect(alternarDia(prendido, 3).dias).toEqual([1, 5]);
  const uno = { ...prendido, dias: [2] as RecordatorioPeso['dias'] };
  expect(alternarDia(uno, 2)).toBe(uno);
});

describe('próximos avisos', () => {
  // jueves 3/12/2026 a las 10:00
  const desde = new Date(2026, 11, 3, 10, 0);
  const avisos = proximosAvisos(prendido, desde, 40); // lun, mié y vie a las 7:30

  test('los días y la hora elegidos, después de ahora', () => {
    expect(avisos).toHaveLength(40);
    expect(avisos.slice(0, 4).map((a) => a.fecha)).toEqual([
      new Date(2026, 11, 4, 7, 30), // vie
      new Date(2026, 11, 7, 7, 30), // lun
      new Date(2026, 11, 9, 7, 30), // mié
      new Date(2026, 11, 11, 7, 30), // vie
    ]);
    // el mismo día, si todavía no es la hora, entra (viernes 4 a las 6:00)
    const temprano = proximosAvisos({ ...prendido, dias: [5] }, new Date(2026, 11, 4, 6, 0), 1);
    expect(temprano[0].fecha).toEqual(new Date(2026, 11, 4, 7, 30));
    expect(proximosAvisos({ ...prendido, activo: false }, desde, 10)).toEqual([]);
  });

  test('rotan: usan todos los mensajes y nunca el mismo dos veces seguidas', () => {
    for (const dias of [[1], [1, 3, 5], [1, 2, 3, 4, 5, 6, 7], [6, 7]] as RecordatorioPeso['dias'][]) {
      const lista = proximosAvisos({ ...prendido, dias }, desde, 40).map((a) => a.mensaje);
      for (let i = 1; i < lista.length; i++) expect([dias, i, lista[i]]).not.toEqual([dias, i, lista[i - 1]]);
      expect(new Set(lista).size).toBe(MENSAJES_RECORDATORIO_PESO.length);
    }
  });

  test('reprogramar más tarde no cambia qué mensaje le toca a cada aviso', () => {
    const despues = proximosAvisos(prendido, new Date(2026, 11, 10, 12, 0), 10);
    for (const a of despues) {
      const antes = avisos.find((x) => x.fecha.getTime() === a.fecha.getTime());
      expect(a.mensaje).toBe(antes?.mensaje);
    }
  });

  test('mensajes cortos, con emoji, sin culpa ni reto ni nada sobre subir o bajar', () => {
    expect(MENSAJES_RECORDATORIO_PESO.length).toBeGreaterThanOrEqual(8);
    expect(new Set(MENSAJES_RECORDATORIO_PESO).size).toBe(MENSAJES_RECORDATORIO_PESO.length);
    for (const m of MENSAJES_RECORDATORIO_PESO) {
      expect(m.length).toBeLessThanOrEqual(70);
      expect(m).toMatch(/\p{Extended_Pictographic}/u);
      expect(m).not.toMatch(/olvid|abandon|extra[ñn]|baj|sub[ií]|engord|adelgaz|kilos de m[aá]s|culpa/i);
    }
  });
});

test('en texto', () => {
  expect(textoRecordatorio({ ...prendido, dias: [1], hora: 8, minuto: 0 })).toBe('Los lunes a las 8:00');
  expect(textoRecordatorio({ ...prendido, dias: [7] })).toBe('Los domingos a las 7:30');
  expect(textoRecordatorio(prendido)).toBe('Lun, mié y vie a las 7:30');
  expect(textoRecordatorio({ ...prendido, dias: [1, 2, 3, 4, 5, 6, 7] })).toBe('Todos los días a las 7:30');
});

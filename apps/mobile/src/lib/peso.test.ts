import {
  ALFA_TENDENCIA,
  anotarPeso,
  borrarPeso,
  cambioTendencia,
  diasEntre,
  editarPeso,
  leerKg,
  leerPesosGuardados,
  mensajeActualizarPerfil,
  resumenPeso,
  ofrecerActualizarPerfil,
  tendenciaEn,
  tendenciaPeso,
  textoCambio,
  textoKg,
  type RegistroPeso,
  momentoParaAnotar,
  primerDiaParaAnotar,
} from './peso';
import { metasNutricion, type PerfilUsuario } from './perfil';
import { formatearNumero } from './formato';

const registro = (dia: string, kg: number, extra: Partial<RegistroPeso> = {}): RegistroPeso => ({
  id: `p-${dia}`,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  kg,
  origen: 'app',
  ...extra,
});

describe('leer y mostrar el peso', () => {
  test('con coma o punto, a un decimal, entre 30 y 300 kg', () => {
    expect(leerKg('78,4')).toBe(78.4);
    expect(leerKg(' 78.45 ')).toBe(78.5);
    expect(leerKg('80')).toBe(80);
    expect(leerKg('29,9')).toBeNull();
    expect(leerKg('300,1')).toBeNull();
    for (const malo of ['', 'abc', '78,4kg', '-70', '7 8']) expect([malo, leerKg(malo)]).toEqual([malo, null]);
  });

  test('siempre con un decimal y coma', () => {
    expect(textoKg(78.4)).toBe('78,4');
    expect(textoKg(78)).toBe('78,0');
    expect(textoKg(78.449)).toBe('78,4');
  });
});

describe('anotar, editar y borrar', () => {
  test('uno por día: anotar el mismo día reemplaza (con el mismo id), y quedan ordenados', () => {
    let r = anotarPeso([], { kg: 80, dia: '2026-12-03', medido: '2026-12-03T08:00:00.000Z' }, 'a');
    r = anotarPeso(r, { kg: 80.6, dia: '2026-12-01', medido: '2026-12-01T08:00:00.000Z' }, 'b');
    r = anotarPeso(r, { kg: 79.84, dia: '2026-12-03', medido: '2026-12-03T21:00:00.000Z' }, 'c');
    expect(r).toEqual([
      { id: 'b', dia: '2026-12-01', medido: '2026-12-01T08:00:00.000Z', kg: 80.6, origen: 'app' },
      { id: 'a', dia: '2026-12-03', medido: '2026-12-03T21:00:00.000Z', kg: 79.8, origen: 'app' },
    ]);
  });

  test('de Apple Health o Health Connect, con su id de allá', () => {
    const [r] = anotarPeso(
      [],
      { kg: 80, dia: '2026-12-03', medido: '2026-12-03T08:00:00.000Z', origen: 'health-connect', idExterno: 'hc-1' },
      'a',
    );
    expect(r).toMatchObject({ origen: 'health-connect', idExterno: 'hc-1' });
  });

  test('para un día elegido en el calendario: ese día a la hora de ahora', () => {
    const ahora = new Date(2026, 11, 4, 8, 30);
    expect(momentoParaAnotar(ahora, '2026-12-04')).toEqual(ahora);
    expect(momentoParaAnotar(ahora, '2026-11-30')).toEqual(new Date(2026, 10, 30, 8, 30));
    expect(momentoParaAnotar(ahora, '2025-02-28')).toEqual(new Date(2025, 1, 28, 8, 30));
    expect(ahora).toEqual(new Date(2026, 11, 4, 8, 30)); // no lo cambia
    // desde un 31 a un mes de 30 días no se corre al mes siguiente
    expect(momentoParaAnotar(new Date(2026, 11, 31, 9, 0), '2026-11-30')).toEqual(new Date(2026, 10, 30, 9, 0));
  });

  test('se puede ir hasta 2 años atrás', () => {
    expect(primerDiaParaAnotar('2026-12-04')).toBe('2024-12-04');
  });

  test('anotar uno de un día anterior lo deja en su lugar y la tendencia lo cuenta', () => {
    let r = anotarPeso([], { kg: 80, dia: '2026-12-01', medido: '2026-12-01T08:00:00.000Z' }, 'a');
    r = anotarPeso(r, { kg: 79, dia: '2026-12-03', medido: '2026-12-03T08:00:00.000Z' }, 'b');
    const sinAyer = tendenciaPeso(r);
    r = anotarPeso(r, { kg: 79.2, dia: '2026-12-02', medido: '2026-12-03T08:05:00.000Z' }, 'c');
    expect(r.map((x) => x.dia)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(tendenciaPeso(r)).toHaveLength(3);
    expect(tendenciaPeso(r)[2].tendencia).not.toBe(sinAyer[1].tendencia);
  });

  test('editar el kg y borrar por id', () => {
    const r = [registro('2026-12-01', 80), registro('2026-12-02', 81)];
    expect(editarPeso(r, 'p-2026-12-02', 80.55)[1].kg).toBe(80.6);
    expect(borrarPeso(r, 'p-2026-12-01')).toEqual([r[1]]);
  });
});

describe('tendencia', () => {
  test('empieza en el primer peso y cada día se acerca un 10 % al peso nuevo', () => {
    const puntos = tendenciaPeso([registro('2026-12-02', 81), registro('2026-12-01', 80)]);
    expect(puntos.map((p) => p.dia)).toEqual(['2026-12-01', '2026-12-02']);
    expect(puntos[0].tendencia).toBe(80);
    expect(puntos[1].tendencia).toBeCloseTo(80 + ALFA_TENDENCIA * 1, 5);
  });

  test('una subida de un día casi no la mueve', () => {
    const dias = Array.from({ length: 10 }, (_, i) => registro(`2026-11-${String(i + 10).padStart(2, '0')}`, 80));
    const puntos = tendenciaPeso([...dias, registro('2026-11-20', 82)]);
    expect(puntos[puntos.length - 1].tendencia).toBeCloseTo(80.2, 5);
  });

  test('si pasaron días sin pesarse, se acerca como si se hubiera pesado esos días', () => {
    const puntos = tendenciaPeso([registro('2026-12-01', 80), registro('2026-12-08', 78)]);
    expect(puntos[1].tendencia).toBeCloseTo(80 - 2 * (1 - 0.9 ** 7), 5);
  });

  test('en un día: interpolada entre pesos, la última después, ninguna antes', () => {
    const puntos = tendenciaPeso([registro('2026-12-01', 80), registro('2026-12-11', 78)]);
    const fin = puntos[1].tendencia;
    expect(tendenciaEn(puntos, '2026-12-06')).toBeCloseTo((80 + fin) / 2, 5);
    expect(tendenciaEn(puntos, '2026-12-20')).toBe(fin);
    expect(tendenciaEn(puntos, '2026-11-30')).toBeNull();
    expect(tendenciaEn([], '2026-12-01')).toBeNull();
  });

  test('cambio en la última semana y en el último mes', () => {
    // bajando 0,1 kg por día durante 40 días
    const registros = Array.from({ length: 41 }, (_, i) => {
      const dia = new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
      return registro(dia, 90 - i * 0.1);
    });
    const puntos = tendenciaPeso(registros);
    const hoy = registros[40].dia;
    expect(cambioTendencia(puntos, hoy, 7)).toBeLessThan(-0.5);
    expect(cambioTendencia(puntos, hoy, 7)).toBeGreaterThan(-0.8);
    expect(cambioTendencia(puntos, hoy, 30)!).toBeLessThan(cambioTendencia(puntos, hoy, 7)!);
  });

  test('sin pesos de antes, o ninguno en el período: no se sabe', () => {
    const puntos = tendenciaPeso([registro('2026-12-01', 80), registro('2026-12-03', 79)]);
    expect(cambioTendencia(puntos, '2026-12-03', 7)).toBeNull();
    const viejos = tendenciaPeso([registro('2026-10-01', 80), registro('2026-10-20', 79)]);
    expect(cambioTendencia(viejos, '2026-12-03', 7)).toBeNull();
  });

  test('el cambio en texto, sin juicio', () => {
    expect(textoCambio(-0.43)).toBe('−0,4 kg');
    expect(textoCambio(0.3)).toBe('+0,3 kg');
    expect(textoCambio(0.04)).toBe('sin cambios');
    expect(textoCambio(-0.04)).toBe('sin cambios');
  });

  test('días entre dos fechas', () => {
    expect(diasEntre('2026-02-28', '2026-03-01')).toBe(1);
    expect(diasEntre('2026-12-03', '2026-11-26')).toBe(-7);
  });
});

describe('resumen para Inicio', () => {
  test('sin pesos: nada; con pesos: la tendencia y el cambio de la semana si se sabe', () => {
    expect(resumenPeso([], '2026-12-03')).toEqual({ tendencia: null, cambioSemana: null });
    const pocos = resumenPeso([registro('2026-12-02', 80)], '2026-12-03');
    expect(pocos).toEqual({ tendencia: 80, cambioSemana: null });
    const semana = resumenPeso([registro('2026-11-20', 81), registro('2026-12-03', 80)], '2026-12-03');
    expect(semana.cambioSemana).toBeLessThan(0);
  });
});

describe('actualizar el peso del perfil', () => {
  const registros = [registro('2026-12-01', 80), registro('2026-12-03', 79.4)];

  test('se ofrece si es el peso más reciente y es distinto al del perfil', () => {
    expect(ofrecerActualizarPerfil(registros, '2026-12-03', 80)).toBe(true);
    expect(ofrecerActualizarPerfil(registros, '2026-12-03', 79.4)).toBe(false);
    // un peso de un día anterior no cambia el perfil
    expect(ofrecerActualizarPerfil(registros, '2026-12-01', 75)).toBe(false);
    expect(ofrecerActualizarPerfil([], '2026-12-03', 80)).toBe(false);
  });
});

describe('qué cambia al actualizar el peso del perfil', () => {
  const perfil: PerfilUsuario = {
    nombre: 'Ana',
    sexo: 'mujer',
    edad: 30,
    alturaCm: 165,
    pesoKg: 70,
    objetivoPeso: 'bajar',
    objetivo: 'hipertrofia',
    diasEntrenoPorSemana: 3,
    nivel: null,
    lugar: null,
    kcalPersonalizadas: null,
    esPremium: false,
  };

  test('con las kcal recomendadas: de cuánto a cuánto pasa el objetivo', () => {
    const antes = formatearNumero(metasNutricion(perfil).kcal);
    const despues = formatearNumero(metasNutricion({ ...perfil, pesoKg: 68 }).kcal);
    expect(antes).not.toBe(despues);
    expect(mensajeActualizarPerfil(perfil, 68)).toBe(
      `Tu perfil dice 70,0 kg. Tu objetivo pasa de ${antes} a ${despues} kcal.`,
    );
  });

  test('con kcal elegidas por el usuario: no cambian, sólo la proteína', () => {
    const elegidas = { ...perfil, kcalPersonalizadas: 1800 };
    expect(mensajeActualizarPerfil(elegidas, 68)).toBe(
      'Tu perfil dice 70,0 kg. Tu objetivo de kcal no cambia (lo elegiste vos); la proteína pasa de 126 a 122 g.',
    );
    expect(mensajeActualizarPerfil(elegidas, 70.1)).toBe(
      'Tu perfil dice 70,0 kg. Tu objetivo de kcal no cambia: lo elegiste vos.',
    );
  });
});

describe('leer lo guardado', () => {
  test('descarta lo inválido y deja uno por día (el último medido), ordenados', () => {
    const bueno = registro('2026-12-02', 80);
    const datos = [
      registro('2026-12-03', 79, { medido: '2026-12-03T07:00:00.000Z' }),
      registro('2026-12-03', 79.5, { id: 'otro', medido: '2026-12-03T20:00:00.000Z' }),
      bueno,
      { ...bueno, dia: '2-12-2026' },
      { ...bueno, kg: 10 },
      { ...bueno, kg: '80' },
      { ...bueno, origen: 'balanza' },
      { ...bueno, medido: 'ayer' },
      { ...bueno, idExterno: 3 },
      null,
      'x',
    ];
    expect(leerPesosGuardados(JSON.parse(JSON.stringify(datos)))).toEqual([
      bueno,
      registro('2026-12-03', 79.5, { id: 'otro', medido: '2026-12-03T20:00:00.000Z' }),
    ]);
    expect(leerPesosGuardados(null)).toEqual([]);
    expect(leerPesosGuardados({})).toEqual([]);
  });
});

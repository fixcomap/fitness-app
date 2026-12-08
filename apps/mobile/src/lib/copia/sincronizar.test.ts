import type { RegistroPeso } from '../peso';
import type { ClienteCopia } from './apiCopia';
import { leerEstadoCopia } from './estado';
import { hashLista } from './hash';
import { juntarSeccion } from './juntar';
import { datosDeEjemplo, HOY_EJEMPLO, PERFIL_EJEMPLO, vacios } from './paraTests';
import type { DatosCopiables } from './secciones';
import { sincronizar, type Dependencias } from './sincronizar';

const CUENTA = '11111111-1111-4111-8111-111111111111';
const ida = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const peso = (id: string, dia: string, kg: number, origen: RegistroPeso['origen'] = 'app'): RegistroPeso => ({
  id,
  dia,
  medido: `${dia}T08:00:00.000Z`,
  kg,
  origen,
});

// La nube en memoria, con las mismas reglas de versión que la API.
function nubeFalsa() {
  const secciones = new Map<string, { version: number; datos: unknown }>();
  const subidas: string[] = [];
  const leidas: string[] = [];
  const borradas: string[] = [];
  let antesDeSubir: (seccion: string) => void = () => {};
  const cliente: ClienteCopia = {
    listar: async () => [...secciones].map(([seccion, s]) => ({ seccion, version: s.version })),
    leer: async (seccion) => {
      leidas.push(seccion);
      const s = secciones.get(seccion);
      return s ? { version: s.version, datos: ida(s.datos) } : null;
    },
    subir: async (seccion, version, datos) => {
      antesDeSubir(seccion);
      const actual = secciones.get(seccion)?.version ?? 0;
      if (actual !== version) return { ok: false };
      secciones.set(seccion, { version: actual + 1, datos: ida(datos) });
      subidas.push(seccion);
      return { ok: true, version: actual + 1 };
    },
    borrar: async (seccion) => {
      borradas.push(seccion);
      secciones.delete(seccion);
    },
  };
  return { secciones, subidas, leidas, borradas, cliente, alSubir: (f: (seccion: string) => void) => (antesDeSubir = f) };
}

// Un celu: sus datos, su estado de la copia y cuántas veces se desmontó la app para guardar lo bajado.
function celu(nube: ReturnType<typeof nubeFalsa>, datos: DatosCopiables) {
  const c = { datos: ida(datos), estado: null as unknown, desmontes: 0 };
  const deps: Dependencias = {
    cliente: nube.cliente,
    leerLocal: async () => ida(c.datos),
    guardarLocal: async (d) => void (c.datos = ida(d)),
    conAppDesmontada: async (tarea) => {
      c.desmontes++;
      await tarea();
    },
    leerEstado: async () => ida(c.estado),
    guardarEstado: async (e) => void (c.estado = ida(e)),
    hoy: () => HOY_EJEMPLO,
    ahora: () => new Date('2026-12-07T15:00:00.000Z'),
  };
  const sinc = (opciones: Parameters<typeof sincronizar>[2] = { puedeCambiarLocal: true }) => sincronizar(CUENTA, deps, opciones);
  return Object.assign(c, { sinc });
}

const conPesos = (pesos: RegistroPeso[]): DatosCopiables => ({ ...vacios(), perfil: PERFIL_EJEMPLO, pesos });

describe('la primera vez de la cuenta en este celu', () => {
  test('con la nube vacía sube todo, sin preguntar ni tocar el celu', async () => {
    const nube = nubeFalsa();
    const a = celu(nube, datosDeEjemplo());
    const r = await a.sinc();
    expect(r).toMatchObject({ resultado: 'listo', bajadas: 0, pendientes: 0, ultima: '2026-12-07T15:00:00.000Z' });
    expect([...nube.secciones.keys()].sort()).toEqual(
      expect.arrayContaining(['perfil', 'config', 'pesos', 'entrenos', 'comidas:2026-12', 'agua:2026-12']),
    );
    expect(r.resultado === 'listo' && r.subidas).toBe(nube.secciones.size);
    expect(a.desmontes).toBe(0);
    expect(leerEstadoCopia(a.estado, CUENTA)?.decision).toBe('lista');
  });

  test('si la nube ya tiene datos, pregunta y no sincroniza hasta que se elija', async () => {
    const nube = nubeFalsa();
    await celu(nube, conPesos([peso('p1', '2026-12-01', 62)])).sinc();
    const b = celu(nube, conPesos([peso('p2', '2026-12-02', 63)]));
    expect(await b.sinc()).toEqual({ resultado: 'preguntar' });
    expect(await b.sinc()).toEqual({ resultado: 'preguntar' });
    expect(nube.secciones.get('pesos')?.version).toBe(1);
    expect(b.datos.pesos.map((p) => p.id)).toEqual(['p2']);
  });

  test('traer y juntar: suma lo de los dos lados en el celu y en la nube', async () => {
    const nube = nubeFalsa();
    await celu(nube, conPesos([peso('p1', '2026-12-01', 62)])).sinc();
    const b = celu(nube, conPesos([peso('p2', '2026-12-02', 63)]));
    await b.sinc();
    const r = await b.sinc({ puedeCambiarLocal: true, modo: 'juntar' });
    expect(r).toMatchObject({ resultado: 'listo', pendientes: 0 });
    expect(b.desmontes).toBe(1);
    expect(b.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    expect((nube.secciones.get('pesos')?.datos as RegistroPeso[]).map((p) => p.id).sort()).toEqual(['p1', 'p2']);
    // Después ya sincroniza normal, sin preguntar.
    expect(await b.sinc()).toMatchObject({ resultado: 'listo', subidas: 0, bajadas: 0 });
  });

  test('traer y reemplazar: el celu queda con lo de la nube (y lo de Salud, que no se copia)', async () => {
    const nube = nubeFalsa();
    await celu(nube, { ...conPesos([peso('p1', '2026-12-01', 62)]), perfil: { ...PERFIL_EJEMPLO, nombre: 'Nube' } }).sinc();
    const b = celu(nube, conPesos([peso('p2', '2026-12-02', 63), peso('hk', '2026-12-03', 64, 'apple-health')]));
    await b.sinc();
    await b.sinc({ puedeCambiarLocal: true, modo: 'reemplazar' });
    expect(b.datos.pesos.map((p) => p.id).sort()).toEqual(['hk', 'p1']);
    expect(b.datos.perfil?.nombre).toBe('Nube');
    expect((nube.secciones.get('pesos')?.datos as RegistroPeso[]).map((p) => p.id)).toEqual(['p1']);
  });
});

describe('después: solo lo que cambió', () => {
  test('sin cambios no sube nada; con un peso nuevo sube solo los pesos', async () => {
    const nube = nubeFalsa();
    const a = celu(nube, datosDeEjemplo());
    await a.sinc();
    nube.subidas.length = 0;
    expect(await a.sinc()).toMatchObject({ subidas: 0, bajadas: 0 });
    a.datos.pesos.push(peso('nuevo', '2026-12-07', 61.8));
    expect(await a.sinc()).toMatchObject({ subidas: 1 });
    expect(nube.subidas).toEqual(['pesos']);
    expect(nube.leidas).toEqual([]);
  });

  test('nunca sube lo leído de Salud', async () => {
    const nube = nubeFalsa();
    const a = celu(nube, conPesos([peso('p1', '2026-12-01', 62), peso('hk', '2026-12-02', 63, 'apple-health')]));
    await a.sinc();
    a.datos.pesos.push(peso('hc', '2026-12-03', 63, 'health-connect'));
    await a.sinc();
    expect(JSON.stringify([...nube.secciones.values()])).not.toMatch(/"hk"|"hc"/);
  });
});

describe('dos celus con la misma cuenta', () => {
  async function dosCelus() {
    const nube = nubeFalsa();
    const a = celu(nube, conPesos([peso('p1', '2026-12-01', 62)]));
    await a.sinc();
    const b = celu(nube, vacios());
    await b.sinc();
    await b.sinc({ puedeCambiarLocal: true, modo: 'juntar' });
    return { nube, a, b };
  }

  test('lo nuevo de cada uno llega al otro', async () => {
    const { a, b } = await dosCelus();
    expect(b.datos.pesos.map((p) => p.id)).toEqual(['p1']);
    a.datos.pesos.push(peso('pa', '2026-12-02', 62.2));
    await a.sinc();
    b.datos.pesos.push(peso('pb', '2026-12-03', 62.4));
    // B subió sobre una versión vieja: baja la de la nube, junta y sube.
    expect(await b.sinc()).toMatchObject({ bajadas: 1, subidas: 1, pendientes: 0 });
    expect(b.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'pa', 'pb']);
    await a.sinc();
    expect(a.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'pa', 'pb']);
  });

  test('un borrado en un celu se borra en el otro, y no vuelve', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos = [];
    await a.sinc();
    await b.sinc();
    expect(b.datos.pesos).toEqual([]);
    await a.sinc();
    expect(a.datos.pesos).toEqual([]);
  });

  test('si cambió de los dos lados y no tienen fecha, gana el del celu que junta', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos = [peso('p1', '2026-12-01', 70)];
    await a.sinc();
    b.datos.pesos = [peso('p1', '2026-12-01', 71)];
    await b.sinc();
    expect(b.datos.pesos[0].kg).toBe(71);
    await a.sinc();
    expect(a.datos.pesos[0].kg).toBe(71);
  });

  // Un peso cambiado a tal hora (la fecha que pone el almacenamiento al guardar).
  const cambiado = (kg: number, hora: string): RegistroPeso => ({ ...peso('p1', '2026-12-01', kg), modificado: `2026-12-05T${hora}:00.000Z` });

  test('si cambió de los dos lados, gana el cambio más nuevo aunque lo junte el celu del cambio viejo', async () => {
    const { a, b } = await dosCelus();
    // B lo cambió primero (10:00) pero sin conexión; A lo cambió después (11:00) y lo subió.
    b.datos.pesos = [cambiado(71, '10:00')];
    a.datos.pesos = [cambiado(70, '11:00')];
    await a.sinc();
    expect(await b.sinc()).toMatchObject({ bajadas: 1, pendientes: 0 });
    expect(b.datos.pesos[0]).toMatchObject({ kg: 70, modificado: '2026-12-05T11:00:00.000Z' });
    await a.sinc();
    expect(a.datos.pesos[0].kg).toBe(70);
  });

  test('y si el más nuevo es el del celu que junta, queda ese en los dos', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos = [cambiado(70, '10:00')];
    await a.sinc();
    b.datos.pesos = [cambiado(71, '11:00')];
    await b.sinc();
    await a.sinc();
    expect([a.datos.pesos[0].kg, b.datos.pesos[0].kg]).toEqual([71, 71]);
  });

  test('si alguno no tiene fecha (guardado antes de esta versión), gana el del celu que junta', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos = [cambiado(70, '11:00')];
    await a.sinc();
    b.datos.pesos = [peso('p1', '2026-12-01', 71)]; // sin modificado
    await b.sinc();
    expect(b.datos.pesos[0].kg).toBe(71);
    await a.sinc();
    expect(a.datos.pesos[0].kg).toBe(71);
  });

  test('la primera vez que se juntan dos celus, con el mismo id gana el más nuevo', async () => {
    const nube = nubeFalsa();
    await celu(nube, { ...conPesos([cambiado(70, '12:00')]), perfil: { ...PERFIL_EJEMPLO, nombre: 'Nuevo', modificado: '2026-12-05T12:00:00.000Z' } }).sinc();
    const b = celu(nube, { ...conPesos([cambiado(71, '09:00')]), perfil: { ...PERFIL_EJEMPLO, nombre: 'Viejo', modificado: '2026-12-05T09:00:00.000Z' } });
    await b.sinc();
    await b.sinc({ puedeCambiarLocal: true, modo: 'juntar' });
    expect(b.datos.pesos.map((p) => p.kg)).toEqual([70]);
    expect(b.datos.perfil?.nombre).toBe('Nuevo');
  });

  test('un cambio de un solo lado gana aunque el reloj del otro celu esté adelantado', async () => {
    const { a, b } = await dosCelus();
    // B tiene la fecha de las 23:00 (su reloj adelantado) y no lo cambia más; A lo cambia a las 11:00.
    a.datos.pesos = [cambiado(70, '23:00')];
    await a.sinc();
    await b.sinc();
    a.datos.pesos = [cambiado(69, '11:00')];
    await a.sinc();
    await b.sinc();
    expect(b.datos.pesos[0].kg).toBe(69);
  });

  test('sin poder tocar el celu (en medio de un entreno): sube lo suyo y deja lo de la nube para después', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos.push(peso('pa', '2026-12-02', 62.2));
    await a.sinc();
    b.datos.perfil = { ...PERFIL_EJEMPLO, nombre: 'Beto' };
    const r = await b.sinc({ puedeCambiarLocal: false });
    expect(r).toMatchObject({ bajadas: 0, pendientes: 1, subidas: 1 });
    expect(b.desmontes).toBe(1); // solo el de "traer y juntar"
    expect(b.datos.pesos.map((p) => p.id)).toEqual(['p1']);
    // Después, cuando se puede, baja.
    expect(await b.sinc()).toMatchObject({ bajadas: 1, pendientes: 0 });
    expect(b.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'pa']);
  });

  test('si otro celu sube justo antes, esa sección queda pendiente y la próxima se junta', async () => {
    const { nube, a, b } = await dosCelus();
    b.datos.pesos.push(peso('pb', '2026-12-03', 62.4));
    nube.alSubir((seccion) => {
      const actual = nube.secciones.get(seccion);
      if (seccion === 'pesos' && actual) nube.secciones.set(seccion, { version: actual.version + 1, datos: [...(actual.datos as RegistroPeso[]), peso('pa', '2026-12-02', 62.2)] });
      nube.alSubir(() => {});
    });
    expect(await b.sinc()).toMatchObject({ subidas: 0, pendientes: 1 });
    expect(await b.sinc()).toMatchObject({ pendientes: 0, bajadas: 1, subidas: 1 });
    expect(b.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'pa', 'pb']);
    await a.sinc();
    expect(a.datos.pesos.map((p) => p.id).sort()).toEqual(['p1', 'pa', 'pb']);
  });
});

describe('lo viejo que el celu ya descartó (120 días) se borra también de la nube', () => {
  const comida = (id: string, dia: string) => ({ id, dia });

  test('un mes entero más viejo que el corte se borra de la nube, sin bajarlo', async () => {
    const nube = nubeFalsa();
    nube.secciones.set('comidas:2026-05', { version: 3, datos: [comida('viejo', '2026-05-10')] });
    nube.secciones.set('agua:2026-04', { version: 1, datos: [] });
    const a = celu(nube, datosDeEjemplo());
    a.estado = { cuenta: CUENTA, decision: 'lista', secciones: { 'comidas:2026-05': { version: 3, hash: 'x', base: {} } }, ultima: null };
    const r = await a.sinc();
    expect(r).toMatchObject({ borradas: 2, pendientes: 0 });
    expect(nube.leidas).not.toContain('comidas:2026-05');
    expect(nube.borradas.sort()).toEqual(['agua:2026-04', 'comidas:2026-05']);
    expect([...nube.secciones.keys()].some((s) => s.startsWith('comidas:2026-05') || s.startsWith('agua:2026-04'))).toBe(false);
    expect(Object.keys(leerEstadoCopia(a.estado, CUENTA)?.secciones ?? {})).not.toContain('comidas:2026-05');
    expect(a.datos.comidas.some((c) => c.dia.startsWith('2026-05'))).toBe(false);
  });

  test('de un mes a medias, lo descartado por el celu se va de la nube', async () => {
    const nube = nubeFalsa();
    // El corte de HOY_EJEMPLO es 2026-08-09: "a" ya es viejo, "b" no.
    const agosto = [comida('a', '2026-08-01'), comida('b', '2026-08-20')];
    nube.secciones.set('comidas:2026-08', { version: 1, datos: agosto });
    const a = celu(nube, vacios());
    a.estado = {
      cuenta: CUENTA,
      decision: 'lista',
      secciones: { 'comidas:2026-08': { version: 1, hash: hashLista(agosto), base: { a: 'x', b: 'y' } } },
      ultima: null,
    };
    // El celu ya no tiene "a" (lo descartó) y guarda "b" tal cual: sube la sección sin "a".
    a.datos.comidas = (ida(agosto) as unknown as DatosCopiables['comidas']).filter((c) => c.id === 'b');
    await a.sinc();
    expect((nube.secciones.get('comidas:2026-08')?.datos as { id: string }[]).map((c) => c.id)).toEqual(['b']);
  });

  test('al juntar, lo más viejo que el corte no queda, venga de donde venga', () => {
    const corte = '2026-08-09';
    const nube = [comida('a', '2026-08-01'), comida('b', '2026-08-20')];
    expect(juntarSeccion('comidas:2026-08', { base: null, local: [nube[1]], remoto: nube, corte })).toEqual([nube[1]]);
    expect(juntarSeccion('comidas:2026-08', { base: { a: 'x', b: 'y' }, local: [nube[1]], remoto: nube, corte })).toEqual([nube[1]]);
    expect(juntarSeccion('comidas:2026-08', { base: null, local: [], remoto: nube, corte, modo: 'reemplazar' })).toEqual([nube[1]]);
  });
});

describe('juntar', () => {
  test('pesos: uno por día, el medido más tarde', () => {
    const temprano = peso('x', '2026-12-01', 62);
    const tarde = { ...peso('y', '2026-12-01', 63), medido: '2026-12-01T20:00:00.000Z' };
    expect(juntarSeccion('pesos', { base: null, local: [temprano], remoto: [tarde], corte: '2026-01-01' })).toEqual([tarde]);
  });

  test('perfil sin fechas: sin base gana la nube; con base, el lado que cambió', () => {
    const nube = { ...PERFIL_EJEMPLO, nombre: 'Nube' };
    const celuPerfil = { ...PERFIL_EJEMPLO, nombre: 'Celu' };
    expect(juntarSeccion('perfil', { base: null, local: celuPerfil, remoto: nube, corte: '' })).toBe(nube);
    expect(juntarSeccion('perfil', { base: 'otra', local: celuPerfil, remoto: nube, corte: '' })).toBe(celuPerfil);
    expect(juntarSeccion('perfil', { base: null, local: celuPerfil, remoto: null, corte: '' })).toBe(celuPerfil);
  });
});

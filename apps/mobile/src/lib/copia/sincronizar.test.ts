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
  };
  return { secciones, subidas, leidas, cliente, alSubir: (f: (seccion: string) => void) => (antesDeSubir = f) };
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

  test('si cambió de los dos lados, gana el del celu que junta', async () => {
    const { a, b } = await dosCelus();
    a.datos.pesos = [peso('p1', '2026-12-01', 70)];
    await a.sinc();
    b.datos.pesos = [peso('p1', '2026-12-01', 71)];
    await b.sinc();
    expect(b.datos.pesos[0].kg).toBe(71);
    await a.sinc();
    expect(a.datos.pesos[0].kg).toBe(71);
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

describe('lo viejo que el celu ya descartó', () => {
  test('un mes viejo de la nube no se baja ni se toca', async () => {
    const nube = nubeFalsa();
    nube.secciones.set('comidas:2026-05', { version: 3, datos: [{ id: 'viejo', dia: '2026-05-10' }] });
    const a = celu(nube, datosDeEjemplo());
    a.estado = { cuenta: CUENTA, decision: 'lista', secciones: {}, ultima: null };
    await a.sinc();
    expect(nube.leidas).not.toContain('comidas:2026-05');
    expect(nube.secciones.get('comidas:2026-05')?.version).toBe(3);
    expect(a.datos.comidas.some((c) => c.dia.startsWith('2026-05'))).toBe(false);
  });

  test('lo descartado de un mes a medias no se borra de la nube', () => {
    const corte = '2026-08-09';
    const base = { a: 'x', b: 'y' };
    const nube = [{ id: 'a', dia: '2026-08-01' }, { id: 'b', dia: '2026-08-20' }];
    // El celu descartó "a" por viejo; "b" sigue. Con la base de antes, "a" parece borrado, pero se conserva.
    const conHash = juntarSeccion('comidas:2026-08', { base: null, local: [nube[1]], remoto: nube, corte });
    expect(hashLista(conHash as { id: string }[])).toBe(hashLista(nube));
    expect(juntarSeccion('comidas:2026-08', { base, local: [nube[1]], remoto: nube, corte })).toEqual(expect.arrayContaining(nube));
  });
});

describe('juntar', () => {
  test('pesos: uno por día, el medido más tarde', () => {
    const temprano = peso('x', '2026-12-01', 62);
    const tarde = { ...peso('y', '2026-12-01', 63), medido: '2026-12-01T20:00:00.000Z' };
    expect(juntarSeccion('pesos', { base: null, local: [temprano], remoto: [tarde], corte: '2026-01-01' })).toEqual([tarde]);
  });

  test('perfil: sin base gana la nube; con base, el lado que cambió', () => {
    const nube = { ...PERFIL_EJEMPLO, nombre: 'Nube' };
    const celuPerfil = { ...PERFIL_EJEMPLO, nombre: 'Celu' };
    expect(juntarSeccion('perfil', { base: null, local: celuPerfil, remoto: nube, corte: '' })).toBe(nube);
    expect(juntarSeccion('perfil', { base: 'otra', local: celuPerfil, remoto: nube, corte: '' })).toBe(celuPerfil);
    expect(juntarSeccion('perfil', { base: null, local: celuPerfil, remoto: null, corte: '' })).toBe(celuPerfil);
  });
});

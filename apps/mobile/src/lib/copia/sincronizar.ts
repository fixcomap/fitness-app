// Sincronizar la copia de una cuenta: sube lo que cambió en el celu y, si otro celu cambió algo en la nube, lo
// baja, lo junta (juntar.ts) y lo guarda en el celu. Cada sección por separado, con su versión.
//
// Bajar algo cambia los datos del celu: eso se hace con la app desmontada (conAppDesmontada) y solo si se
// puede (puedeCambiarLocal; por ejemplo, no en medio de un entreno). Si no se puede, esas secciones quedan
// para la próxima y el resto se sube igual.
//
// Lo que el celu descarta por viejo (el diario y el agua de más de 120 días) también se borra de la nube: los
// meses enteros se borran (DELETE) y de un mes a medias se sube solo lo que el celu guarda.
//
// La primera vez de una cuenta en este celu: si la nube está vacía, se sube todo; si ya tiene datos, se
// pregunta qué hacer ("¿Traer tus datos?") y no se sincroniza hasta que se elija (modo juntar o reemplazar).
import type { ClienteCopia } from './apiCopia';
import { estadoNuevo, leerEstadoCopia, type EstadoCopia } from './estado';
import { baseDe, hashSeccion, juntarSeccion, type ModoJuntar } from './juntar';
import {
  aplicarSecciones,
  armarSecciones,
  corteDe,
  esConocida,
  esMesViejo,
  vacioDe,
  vistaLocal,
  type DatosCopiables,
} from './secciones';

export interface Dependencias {
  cliente: ClienteCopia;
  leerLocal: () => Promise<DatosCopiables>;
  guardarLocal: (datos: DatosCopiables) => Promise<void>;
  conAppDesmontada: (tarea: () => Promise<void>) => Promise<void>;
  leerEstado: () => Promise<unknown>;
  guardarEstado: (estado: EstadoCopia) => Promise<void>;
  hoy: () => string; // 'AAAA-MM-DD' en hora local
  ahora: () => Date;
}

export interface Opciones {
  puedeCambiarLocal: boolean;
  // normal: la sincronización de siempre. juntar / reemplazar: lo que se eligió en "¿Traer tus datos?".
  modo?: 'normal' | ModoJuntar;
}

export type Resultado =
  | { resultado: 'preguntar' }
  | { resultado: 'listo'; subidas: number; bajadas: number; borradas: number; pendientes: number; ultima: string | null };

interface Paso {
  seccion: string;
  version: number; // la de la nube, de la que se parte para subir
  juntada: unknown; // lo que queda en la nube
  vista: unknown; // lo que queda en el celu
  bajar: boolean; // cambia el celu
  subir: boolean; // cambia la nube
}

export async function sincronizar(cuenta: string, deps: Dependencias, { puedeCambiarLocal, modo = 'normal' }: Opciones): Promise<Resultado> {
  const corte = corteDe(deps.hoy());
  const lista = (await deps.cliente.listar()).filter((s) => esConocida(s.seccion));
  const remotas = new Map(lista.filter((s) => !esMesViejo(s.seccion, corte)).map((s) => [s.seccion, s.version]));
  // Meses que el celu ya descartó enteros: se borran de la nube.
  const viejas = lista.filter((s) => esMesViejo(s.seccion, corte)).map((s) => s.seccion);

  let estado = leerEstadoCopia(await deps.leerEstado(), cuenta);
  if (modo !== 'normal') {
    estado = estadoNuevo(cuenta, 'lista');
  } else if (!estado) {
    if (remotas.size > 0) {
      await deps.guardarEstado(estadoNuevo(cuenta, 'pendiente'));
      return { resultado: 'preguntar' };
    }
    estado = estadoNuevo(cuenta, 'lista');
  } else if (estado.decision === 'pendiente') {
    return { resultado: 'preguntar' };
  }

  const local = armarSecciones(await deps.leerLocal());
  const nombres = new Set([...Object.keys(local), ...Object.keys(estado.secciones), ...remotas.keys()]);
  const pasos: Paso[] = [];
  let pendientes = 0;

  for (const seccion of nombres) {
    if (!esConocida(seccion) || esMesViejo(seccion, corte)) continue;
    let version = remotas.get(seccion) ?? 0;
    const anterior = estado.secciones[seccion];
    const enCelu = local[seccion] ?? vacioDe(seccion);
    const hashCelu = hashSeccion(seccion, enCelu);
    const cambioCelu = hashCelu !== anterior?.hash;
    const cambioNube = version !== (anterior?.version ?? 0);
    if (!cambioCelu && !cambioNube) continue;

    // Hace falta lo de la nube solo si cambió. Si no, se sube lo del celu tal cual (y así, de un mes que el
    // celu empezó a descartar, se va de la nube lo viejo).
    let enNube: unknown = null;
    if (version === 0) enNube = vacioDe(seccion);
    else if (cambioNube) {
      const leida = await deps.cliente.leer(seccion);
      enNube = leida?.datos ?? vacioDe(seccion);
      version = leida?.version ?? 0;
    }

    const juntada =
      enNube === null ? enCelu : juntarSeccion(seccion, { base: anterior?.base ?? null, local: enCelu, remoto: enNube, corte, modo: modo === 'reemplazar' ? 'reemplazar' : 'juntar' });
    if (juntada === null) continue; // un objeto que no hay en ningún lado (perfil antes del onboarding)
    const vista = vistaLocal(seccion, juntada, corte);
    const bajar = hashSeccion(seccion, vista) !== hashCelu;
    if (bajar && !puedeCambiarLocal) {
      pendientes++;
      continue;
    }
    const subir = enNube === null || hashSeccion(seccion, juntada) !== hashSeccion(seccion, enNube);
    pasos.push({ seccion, version, juntada, vista, bajar, subir });
  }

  let subidas = 0;
  let borradas = 0;
  const ultima = deps.ahora().toISOString();
  const aplicar = async () => {
    const aBajar = pasos.filter((p) => p.bajar);
    if (aBajar.length > 0) {
      // Se vuelve a leer: puede haber cambiado algo mientras se bajaba de la nube.
      const actual = await deps.leerLocal();
      await deps.guardarLocal(aplicarSecciones(actual, Object.fromEntries(aBajar.map((p) => [p.seccion, p.vista]))));
    }
    try {
      for (const paso of pasos) {
        let version = paso.version;
        if (paso.subir) {
          const subida = await deps.cliente.subir(paso.seccion, paso.version, paso.juntada);
          // Otro celu subió justo antes: queda para la próxima (se baja y se junta otra vez).
          if (!subida.ok) {
            pendientes++;
            continue;
          }
          version = subida.version;
          subidas++;
        }
        estado.secciones[paso.seccion] = {
          version,
          hash: hashSeccion(paso.seccion, paso.vista),
          base: baseDe(paso.seccion, paso.juntada),
        };
      }
      for (const seccion of viejas) {
        await deps.cliente.borrar(seccion);
        borradas++;
      }
      for (const seccion of Object.keys(estado.secciones)) {
        if (esMesViejo(seccion, corte)) delete estado.secciones[seccion];
      }
      if (pendientes === 0) estado.ultima = ultima;
    } finally {
      await deps.guardarEstado(estado);
    }
  };

  const bajadas = pasos.filter((p) => p.bajar).length;
  if (bajadas > 0) await deps.conAppDesmontada(aplicar);
  else await aplicar();
  return { resultado: 'listo', subidas, bajadas, borradas, pendientes, ultima: estado.ultima };
}

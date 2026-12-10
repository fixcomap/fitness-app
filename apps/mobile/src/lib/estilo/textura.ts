// Textura de cuero craquelado: grano y grietas finas que se pintan del color del fondo
// encima de un texto o un trazo, para que se vea "comido".
// Sale de una semilla: el mismo texto siempre da la misma textura (no titila al redibujar).

export type Marca =
  | { tipo: 'punto'; x: number; y: number; r: number }
  | { tipo: 'raya'; d: string; ancho: number };

interface OpcionesTextura {
  semilla: string;
  ancho: number;
  alto: number;
  densidad?: number; // 1 = normal
  dentro?: (x: number, y: number) => boolean; // para no generar marcas donde no hace falta
}

export const MAXIMO_PUNTOS = 700;

// FNV-1a: de un texto a un número de 32 bits.
export function hashTexto(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32: números pseudoaleatorios entre 0 y 1, repetibles.
export function aleatorio(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const red = (n: number) => Math.round(n * 10) / 10;

export function generarTextura({ semilla, ancho, alto, densidad = 1, dentro }: OpcionesTextura): Marca[] {
  if (ancho <= 0 || alto <= 0) return [];
  const r = aleatorio(hashTexto(`${semilla}|${Math.round(ancho)}x${Math.round(alto)}`));
  const area = ancho * alto;
  const sirve = (x: number, y: number) => x >= 0 && x <= ancho && y >= 0 && y <= alto && (!dentro || dentro(x, y));
  const marcas: Marca[] = [];
  let puntos = 0;
  const punto = (x: number, y: number, radio: number) => {
    if (puntos >= MAXIMO_PUNTOS || !sirve(x, y)) return;
    marcas.push({ tipo: 'punto', x: red(x), y: red(y), r: red(radio) });
    puntos++;
  };

  // Grano: puntitos muy chicos, el polvillo del cuero gastado.
  const granos = Math.round((area / 14) * densidad);
  for (let i = 0; i < granos; i++) punto(r() * ancho, r() * alto, 0.22 + r() ** 2 * 0.4);

  // Grietas: líneas finas que van quebrándose en tramos cortos y a veces se ramifican,
  // como el cuero craquelado.
  const grieta = (x: number, y: number, rumbo: number, tramos: number, ancho0: number) => {
    let d = `M${red(x)} ${red(y)}`;
    const mitad: [number, number, number][] = [];
    for (let k = 0; k < tramos; k++) {
      rumbo += (r() - 0.5) * 1.4;
      const largo = 0.8 + r() * 2;
      x += Math.cos(rumbo) * largo;
      y += Math.sin(rumbo) * largo;
      d += `L${red(x)} ${red(y)}`;
      if (k === Math.floor(tramos / 2)) mitad.push([x, y, rumbo]);
    }
    marcas.push({ tipo: 'raya', d, ancho: red(ancho0) });
    return mitad[0];
  };
  const grietas = Math.round((area / 40) * densidad);
  for (let i = 0; i < grietas; i++) {
    const x = r() * ancho;
    const y = r() * alto;
    if (!sirve(x, y)) continue;
    const grosor = 0.35 + r() * 0.45;
    const rama = grieta(x, y, r() * Math.PI * 2, 2 + Math.floor(r() * 5), grosor);
    if (rama && r() < 0.35) grieta(rama[0], rama[1], rama[2] + (r() < 0.5 ? 1 : -1) * (0.8 + r() * 0.6), 2 + Math.floor(r() * 3), grosor * 0.8);
  }

  return marcas;
}

// Junta las marcas en pocos trazos (los puntos en un relleno y las grietas agrupadas por
// grosor): con cientos de elementos SVG sueltos el dibujo se pone pesado, sobre todo en Android.
export function agruparMarcas(marcas: Marca[]): { relleno: string; trazos: { ancho: number; d: string }[] } {
  let relleno = '';
  const porAncho = new Map<number, string>();
  for (const m of marcas) {
    if (m.tipo === 'punto') {
      // Un círculo como dos medios arcos, siempre en el mismo sentido.
      relleno += `M${red(m.x - m.r)} ${m.y}a${m.r} ${m.r} 0 1 0 ${red(m.r * 2)} 0a${m.r} ${m.r} 0 1 0 ${red(-m.r * 2)} 0Z`;
    } else {
      const ancho = Math.round(m.ancho * 5) / 5; // de a 0,2
      porAncho.set(ancho, (porAncho.get(ancho) ?? '') + m.d);
    }
  }
  const trazos = [...porAncho].sort(([a], [b]) => a - b).map(([ancho, d]) => ({ ancho, d }));
  return { relleno, trazos };
}

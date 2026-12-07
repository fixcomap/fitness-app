// Huella de los datos de la copia, para saber si una sección o un registro cambió sin guardar una copia
// entera. No es criptográfica (cyrb53, 53 bits): solo compara datos del mismo usuario entre sí.

// JSON con las claves de los objetos ordenadas: el mismo dato da siempre el mismo texto.
export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map((v) => (v === undefined ? 'null' : jsonCanonico(v))).join(',')}]`;
  if (valor !== null && typeof valor === 'object') {
    const claves = Object.keys(valor as Record<string, unknown>)
      .filter((k) => (valor as Record<string, unknown>)[k] !== undefined)
      .sort();
    return `{${claves.map((k) => `${JSON.stringify(k)}:${jsonCanonico((valor as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(valor) ?? 'null';
}

function cyrb53(texto: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

export const hashDe = (valor: unknown): string => cyrb53(jsonCanonico(valor));

// Una lista de registros con id: el orden no cuenta (cada parte de la app la ordena a su manera).
export function hashLista(lista: readonly { id: string }[]): string {
  return hashDe([...lista].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)));
}

import { agruparMarcas, aleatorio, generarTextura, hashTexto, MAXIMO_PUNTOS } from './textura';

const base = { semilla: 'ENTRENO', ancho: 200, alto: 50 };

test('el mismo texto da siempre la misma textura', () => {
  expect(generarTextura(base)).toEqual(generarTextura(base));
});

test('textos distintos dan texturas distintas', () => {
  expect(generarTextura(base)).not.toEqual(generarTextura({ ...base, semilla: 'COMIDA' }));
});

test('los números aleatorios quedan entre 0 y 1 y se repiten con la misma semilla', () => {
  const a = aleatorio(hashTexto('x'));
  const b = aleatorio(hashTexto('x'));
  const valores = Array.from({ length: 50 }, () => a());
  expect(valores.every((v) => v >= 0 && v < 1)).toBe(true);
  expect(Array.from({ length: 50 }, () => b())).toEqual(valores);
});

test('los puntos quedan dentro del área y respetan el filtro', () => {
  const marcas = generarTextura({ ...base, dentro: (x) => x < 100 });
  const puntos = marcas.filter((m) => m.tipo === 'punto');
  expect(puntos.length).toBeGreaterThan(0);
  for (const p of puntos) {
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.x).toBeLessThanOrEqual(100);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeLessThanOrEqual(50);
  }
});

test('hay un tope de puntos aunque el área sea enorme', () => {
  const puntos = generarTextura({ semilla: 'a', ancho: 2000, alto: 2000 }).filter((m) => m.tipo === 'punto');
  expect(puntos.length).toBeLessThanOrEqual(MAXIMO_PUNTOS);
});

test('las marcas se juntan en pocos trazos para dibujar', () => {
  const marcas = generarTextura(base);
  const { relleno, trazos } = agruparMarcas(marcas);
  expect(marcas.length).toBeGreaterThan(100);
  const puntos = marcas.filter((m) => m.tipo === 'punto').length;
  expect(relleno.match(/M/g)).toHaveLength(puntos);
  expect(trazos.length).toBeLessThanOrEqual(6);
  const grietas = marcas.filter((m) => m.tipo === 'raya').length;
  expect(trazos.reduce((n, t) => n + (t.d.match(/M/g)?.length ?? 0), 0)).toBe(grietas);
});

test('sin marcas no hay nada que dibujar', () => {
  expect(agruparMarcas([])).toEqual({ relleno: '', trazos: [] });
});

test('sin tamaño no hay textura', () => {
  expect(generarTextura({ ...base, ancho: 0 })).toEqual([]);
});

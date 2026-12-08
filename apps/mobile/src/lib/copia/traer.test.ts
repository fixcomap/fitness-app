import { decisionDe, pideConfirmar, TEXTOS_TRAER } from './traer';

test('juntar y reemplazar sincronizan con ese modo; "Ahora no" no hace nada', () => {
  expect(decisionDe('juntar')).toBe('juntar');
  expect(decisionDe('reemplazar')).toBe('reemplazar');
  expect(decisionDe('ahoraNo')).toBeNull();
});

test('solo reemplazar (que borra lo del celu) pide confirmar', () => {
  expect([pideConfirmar('juntar'), pideConfirmar('reemplazar'), pideConfirmar('ahoraNo')]).toEqual([false, true, false]);
});

test('los textos dicen qué hace cada opción y que Salud no se toca', () => {
  expect(TEXTOS_TRAER.titulo).toBe('¿Traer tus datos?');
  expect(TEXTOS_TRAER.opciones.juntar.texto).toBe('Traer y juntar');
  expect(TEXTOS_TRAER.opciones.ahoraNo.ayuda).toMatch(/Perfil › Tu cuenta/);
  expect(TEXTOS_TRAER.confirmarReemplazo.detalle).toMatch(/Apple Salud o Health Connect no se toca/);
});

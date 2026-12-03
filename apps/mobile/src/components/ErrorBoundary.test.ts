import { ErrorBoundary } from './ErrorBoundary';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

// Sin herramientas para dibujar componentes en los tests: se prueba lo que decide qué se muestra.
describe('ErrorBoundary', () => {
  test('un error pasa a "Algo salió mal"', () => {
    const error = new Error('se rompió');
    expect(ErrorBoundary.getDerivedStateFromError(error)).toEqual({ error });
  });

  test('"Volver al inicio" saca el error y vuelve a montar la app desde cero', () => {
    const limite = new ErrorBoundary({ children: null });
    limite.state = { error: new Error('se rompió'), generacion: 2 };
    limite.setState = ((cambio: (e: typeof limite.state) => typeof limite.state) => {
      limite.state = { ...limite.state, ...cambio(limite.state) };
    }) as typeof limite.setState;
    limite.volverAlInicio();
    expect(limite.state).toEqual({ error: null, generacion: 3 });
  });
});

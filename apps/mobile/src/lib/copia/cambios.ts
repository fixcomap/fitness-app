// Aviso de que cambió algo que entra en la copia: almacenamiento.ts lo dispara al guardar, y la copia
// automática (estado/Copia.tsx) sube 30 segundos después del último cambio.
type Oyente = () => void;

const oyentes = new Set<Oyente>();

export function escucharCambios(oyente: Oyente): () => void {
  oyentes.add(oyente);
  return () => {
    oyentes.delete(oyente);
  };
}

export function avisarCambio(): void {
  for (const oyente of oyentes) oyente();
}

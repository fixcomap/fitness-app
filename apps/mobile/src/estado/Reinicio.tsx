// Volver a arrancar la app desde cero (después de "Borrar mis datos"): desmonta todos los estados, corre la
// tarea (borrar lo guardado) y los vuelve a montar, que leen el celu vacío y muestran el onboarding.
// Desmontar antes de borrar evita que algún estado vuelva a guardar lo que tenía en memoria.
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colores } from '../theme/tema';

type Reiniciar = (tarea: () => Promise<void>) => Promise<void>;

const Contexto = createContext<Reiniciar | null>(null);

export function ProveedorReinicio({ children }: { children: ReactNode }) {
  const [generacion, setGeneracion] = useState(0);
  const [desmontado, setDesmontado] = useState(false);

  const reiniciar = useCallback<Reiniciar>(async (tarea) => {
    setDesmontado(true);
    try {
      await tarea();
    } finally {
      setGeneracion((g) => g + 1);
      setDesmontado(false);
    }
  }, []);

  return (
    <Contexto.Provider value={reiniciar}>
      {desmontado ? (
        <View style={styles.vacio} />
      ) : (
        <View key={generacion} style={styles.app}>
          {children}
        </View>
      )}
    </Contexto.Provider>
  );
}

export function useReiniciarApp(): Reiniciar {
  const valor = useContext(Contexto);
  if (!valor) throw new Error('useReiniciarApp fuera de ProveedorReinicio');
  return valor;
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  vacio: { flex: 1, backgroundColor: colores.fondo },
});

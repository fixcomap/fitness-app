import { Ionicons } from '@expo/vector-icons';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colores, radios } from '../theme/tema';

interface Estado {
  error: Error | null;
  generacion: number; // "Volver al inicio" vuelve a montar la app desde cero
}

// Si algo de la app falla al dibujarse, en vez de la pantalla en negro: "Algo salió mal" y un botón para
// volver al inicio. Lo guardado en el celu no se toca; la app arranca de nuevo desde la pestaña Inicio.
export class ErrorBoundary extends Component<{ children: ReactNode }, Estado> {
  state: Estado = { error: null, generacion: 0 };

  static getDerivedStateFromError(error: Error): Partial<Estado> {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // En desarrollo queda en la consola de Expo, con dónde pasó.
    console.error('La app falló:', error, info.componentStack);
  }

  volverAlInicio = () => this.setState((e) => ({ error: null, generacion: e.generacion + 1 }));

  render() {
    if (this.state.error) return <AlgoSalioMal onVolver={this.volverAlInicio} />;
    return (
      <View key={this.state.generacion} style={styles.flex}>
        {this.props.children}
      </View>
    );
  }
}

function AlgoSalioMal({ onVolver }: { onVolver: () => void }) {
  return (
    <View style={styles.pantalla}>
      <Ionicons name="alert-circle-outline" size={48} color={colores.textoSecundario} />
      <Text style={styles.titulo}>Algo salió mal</Text>
      <Text style={styles.texto}>Lo que tenías guardado sigue ahí.</Text>
      <Pressable
        onPress={onVolver}
        style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
        accessibilityRole="button"
      >
        <Text style={styles.textoBoton}>Volver al inicio</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pantalla: {
    flex: 1,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800', marginTop: 8 },
  texto: { color: colores.textoSecundario, fontSize: 15, textAlign: 'center' },
  boton: {
    marginTop: 12,
    height: 52,
    paddingHorizontal: 28,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presionado: { opacity: 0.85 },
  textoBoton: { color: colores.texto, fontSize: 17, fontWeight: '800' },
});

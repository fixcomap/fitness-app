import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet } from 'react-native';

import { useComidas } from '../../estado/Comidas';
import type { Alimento } from '../../lib/comida/alimentos';
import { esFavorito, etiquetaFavorito, puedeSerFavorito } from '../../lib/comida/favoritos';
import { colores } from '../../theme/tema';

// La estrella para marcar o desmarcar un favorito. Lo cargado a mano sin guardar no la tiene.
export function BotonFavorito({ alimento, tamano = 22 }: { alimento: Alimento; tamano?: number }) {
  const { favoritos, alternarFavorito } = useComidas();
  if (!puedeSerFavorito(alimento)) return null;
  const marcado = esFavorito(favoritos, alimento.id);
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        alternarFavorito(alimento);
      }}
      hitSlop={8}
      style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
      accessibilityRole="button"
      accessibilityLabel={etiquetaFavorito(alimento.nombre, marcado)}
      accessibilityState={{ selected: marcado }}
    >
      <Ionicons
        name={marcado ? 'star' : 'star-outline'}
        size={tamano}
        color={marcado ? colores.oro : colores.textoSecundario}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  boton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  presionado: { opacity: 0.6 },
});

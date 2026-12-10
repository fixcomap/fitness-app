import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { esAproximado, subtituloAlimento, type Ingrediente } from '../../lib/comida/alimentos';
import { gramosDe } from '../../lib/comida/porciones';
import { colores, radios } from '../../theme/tema';
import { ControlPorcion } from './ControlPorcion';

interface IngredientesPlatoProps {
  ingredientes: readonly Ingrediente[];
  onCambiarGramos: (indice: number, gramos: number) => void;
  onQuitar: (indice: number) => void;
  onAgregar?: () => void; // abre el buscador para sumar un ingrediente (sin esto, no se ofrece)
  onCorregir?: (indice: number) => void; // en el diario: corregir los valores de un ingrediente aproximado
  textoAproximado?: string; // debajo de un ingrediente aproximado
  // En la foto del plato: "De la tabla · …" debajo de los que usan los valores de una tabla y no los de la IA.
  marcarTabla?: (alimento: Ingrediente['alimento']) => boolean;
}

// "Ver ingredientes (5)": desplegable con cada ingrediente del plato, sus gramos (− y +) y un tacho, y al
// final "+ Agregar ingrediente". Cambiar uno cambia lo que pesa y vale el plato; sacar el último saca el plato.
export function IngredientesPlato({
  ingredientes,
  onCambiarGramos,
  onQuitar,
  onAgregar,
  onCorregir,
  textoAproximado = 'Aproximado: estimado de la foto',
  marcarTabla,
}: IngredientesPlatoProps) {
  const [abierto, setAbierto] = useState(false);
  return (
    <View style={styles.contenedor}>
      <Pressable
        onPress={() => setAbierto((a) => !a)}
        style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
        accessibilityRole="button"
        accessibilityState={{ expanded: abierto }}
      >
        <Ionicons name={abierto ? 'chevron-down' : 'chevron-forward'} size={16} color={colores.textoSecundario} />
        <Text style={styles.textoBoton}>
          {abierto ? 'Ocultar ingredientes' : `Ver ingredientes (${ingredientes.length})`}
        </Text>
      </Pressable>
      {abierto &&
        ingredientes.map((ingrediente, j) => (
          <View key={`${ingrediente.alimento.id}-${j}`} style={styles.ingrediente}>
            <View style={styles.fila}>
              <View style={styles.flex}>
                <Text style={styles.nombre}>{ingrediente.alimento.nombre}</Text>
                <Text style={styles.subtitulo}>
                  {esAproximado(ingrediente.alimento)
                    ? textoAproximado
                    : `${marcarTabla?.(ingrediente.alimento) ? 'De la tabla · ' : ''}${subtituloAlimento(ingrediente.alimento)}`}
                </Text>
                {onCorregir && esAproximado(ingrediente.alimento) && (
                  <Pressable onPress={() => onCorregir(j)} hitSlop={6} accessibilityRole="button">
                    <Text style={styles.corregir}>Corregir valores</Text>
                  </Pressable>
                )}
              </View>
              <Pressable
                onPress={() => onQuitar(j)}
                hitSlop={8}
                style={styles.quitar}
                accessibilityRole="button"
                accessibilityLabel={`Quitar ${ingrediente.alimento.nombre}`}
              >
                <Ionicons name="trash-outline" size={16} color={colores.textoSecundario} />
              </Pressable>
            </View>
            <ControlPorcion
              alimento={ingrediente.alimento}
              cantidad={{ modo: 'gramos', gramos: ingrediente.gramos }}
              onCambiar={(cantidad) => onCambiarGramos(j, gramosDe(ingrediente.alimento, cantidad))}
              compacto
            />
          </View>
        ))}
      {abierto && onAgregar && (
        <Pressable
          onPress={onAgregar}
          style={({ pressed }) => [styles.agregar, pressed && styles.presionado]}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={18} color={colores.acento} />
          <Text style={styles.textoAgregar}>Agregar ingrediente</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { gap: 8 },
  flex: { flex: 1 },
  presionado: { opacity: 0.7 },
  boton: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', paddingVertical: 4 },
  textoBoton: { color: colores.textoSecundario, fontSize: 14, fontWeight: '700' },
  ingrediente: { backgroundColor: colores.tarjetaElevada, borderRadius: radios.medio, padding: 12, gap: 8 },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  nombre: { color: colores.texto, fontSize: 15, fontWeight: '700' },
  subtitulo: { color: colores.textoSecundario, fontSize: 12, marginTop: 2 },
  agregar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radios.medio,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colores.tarjetaElevada,
  },
  textoAgregar: { color: colores.acento, fontSize: 15, fontWeight: '700' },
  corregir: { color: colores.oro, fontSize: 13, fontWeight: '700', marginTop: 4 },
  quitar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

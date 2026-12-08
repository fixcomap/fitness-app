import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  cambiarGramosIngrediente,
  corregirIngredienteDe,
  esAproximado,
  escalarPlato,
  esPlato,
  gramosPlato,
  platoCambiado,
  quitarIngredienteDe,
  subtituloAlimento,
  type Alimento,
  type Nutrientes,
  type Plato,
} from '../../lib/comida/alimentos';
import { FUENTE_CORREGIDA } from '../../lib/comida/aproximados';
import { cantidadAlCambiar, esConvertido, otraVersion } from '../../lib/comida/coccion';
import { gramosDe, nutrientesCantidad, porcionDe, type Cantidad } from '../../lib/comida/porciones';
import { formatearNumero } from '../../lib/formato';
import { colores, radios } from '../../theme/tema';
import { AvisoCoccion } from './AvisoCoccion';
import { BotonFavorito } from './BotonFavorito';
import { ControlPorcion } from './ControlPorcion';
import { CorregirValores } from './CorregirValores';
import { IngredientesPlato } from './IngredientesPlato';
import { SelloSinTacc } from './SelloSinTacc';

interface HojaPorcionProps {
  // null = cerrada. La cantidad inicial viene con el alimento (al editar, la ya cargada). `guardado`: al
  // editar un plato, como está en el diario (para avisar antes de cerrar con cambios sin guardar).
  abierta: { alimento: Alimento; cantidad: Cantidad; guardado?: Alimento } | null;
  textoBoton: string; // "Agregar al almuerzo" o "Guardar cambios"
  onConfirmar: (alimento: Alimento, cantidad: Cantidad) => void;
  onBorrar?: () => void; // sólo al editar algo ya cargado
  // Sólo al editar algo ya cargado: corregir los valores cada 100 g de un alimento aproximado (el cargado
  // o, en un plato, uno de sus ingredientes).
  onCorregirValores?: (alimentoId: string, valores: Nutrientes) => void;
  // En un plato ya cargado, "+ Agregar ingrediente": con el plato como está en la hoja (la hoja se cierra
  // para abrir el buscador y vuelve con lo elegido).
  onAgregarIngrediente?: (plato: Alimento, cantidad: Cantidad) => void;
  onCerrar: () => void;
  onCerrada?: () => void; // terminó de cerrarse (iOS, ver esperaCierre.ts)
}

// Hoja de porción: cuánto, y las kcal y macros de eso.
export function HojaPorcion({
  abierta,
  textoBoton,
  onConfirmar,
  onBorrar,
  onCorregirValores,
  onAgregarIngrediente,
  onCerrar,
  onCerrada,
}: HojaPorcionProps) {
  const insets = useSafeAreaInsets();
  const [sinGuardar, setSinGuardar] = useState(false);
  // Con la X, el gesto de volver o tocando afuera: si el plato tiene cambios sin guardar, se pregunta.
  const intentarCerrar = () => {
    if (!sinGuardar) return onCerrar();
    Alert.alert('¿Descartar los cambios?', undefined, [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: onCerrar },
    ]);
  };
  return (
    <Modal
      visible={abierta !== null}
      transparent
      animationType="slide"
      onRequestClose={intentarCerrar}
      onDismiss={onCerrada}
    >
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.fondo} onPress={intentarCerrar} accessibilityLabel="Cerrar" />
        <View style={[styles.hoja, { paddingBottom: Math.max(insets.bottom, 16) }]}>
          <View style={styles.manija} />
          {abierta && (
            // key: al abrir otro alimento, el contenido arranca de cero.
            <Contenido
              key={abierta.alimento.id}
              alimento={abierta.alimento}
              inicial={abierta.cantidad}
              guardado={abierta.guardado}
              onSinGuardar={setSinGuardar}
              textoBoton={textoBoton}
              onConfirmar={onConfirmar}
              onBorrar={onBorrar}
              onCorregirValores={onCorregirValores}
              onAgregarIngrediente={onAgregarIngrediente}
              onCerrar={intentarCerrar}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// Un plato pesa lo que suman sus ingredientes.
const cantidadDePlato = (plato: Plato): Cantidad => ({ modo: 'gramos', gramos: gramosPlato(plato.ingredientes) });

function Contenido({
  alimento: original,
  inicial,
  guardado,
  onSinGuardar,
  textoBoton,
  onConfirmar,
  onBorrar,
  onCorregirValores,
  onAgregarIngrediente,
  onCerrar,
}: {
  alimento: Alimento;
  inicial: Cantidad;
  guardado?: Alimento;
  onSinGuardar: (sinGuardar: boolean) => void;
  textoBoton: string;
  onConfirmar: (alimento: Alimento, cantidad: Cantidad) => void;
  onBorrar?: () => void;
  onCorregirValores?: HojaPorcionProps['onCorregirValores'];
  onAgregarIngrediente?: HojaPorcionProps['onAgregarIngrediente'];
  onCerrar: () => void;
}) {
  // En un plato, lo que se edita en la hoja (sus ingredientes) se guarda al confirmar.
  const [alimento, setAlimento] = useState(original);
  const [cantidad, setCantidad] = useState(inicial);
  const [verFuente, setVerFuente] = useState(false);
  // "¿Lo pesaste crudo? Cambiar": el de antes de cambiar, para volver a él tal cual.
  const [antesDeCambiar, setAntesDeCambiar] = useState<Alimento | null>(null);
  const otra = antesDeCambiar ?? otraVersion(alimento)?.alimento ?? null;
  const cambiarCoccion = () => {
    if (!otra) return;
    setAntesDeCambiar(antesDeCambiar ? null : alimento);
    setCantidad(cantidadAlCambiar(alimento, cantidad));
    setAlimento(otra);
  };
  // Dentro de la misma hoja (otro modal encima no anda bien en iOS). 'alimento' o el índice de un ingrediente.
  const [corrigiendo, setCorrigiendo] = useState<'alimento' | number | null>(null);
  const corregible = onCorregirValores && esAproximado(alimento);
  const plato = esPlato(alimento) ? alimento : null;
  const cambiado = guardado !== undefined && platoCambiado(guardado, alimento);
  useEffect(() => {
    onSinGuardar(cambiado);
    return () => onSinGuardar(false);
  }, [cambiado, onSinGuardar]);
  const cambiarPlato = (nuevo: Plato) => {
    setAlimento(nuevo);
    setCantidad(cantidadDePlato(nuevo));
  };
  const enCorreccion =
    corrigiendo === 'alimento' ? alimento : corrigiendo !== null ? plato?.ingredientes[corrigiendo]?.alimento : undefined;
  const kcal = nutrientesCantidad(alimento, cantidad).kcal;
  const estimada = cantidad.modo === 'unidades' && porcionDe(alimento, cantidad.porcion)?.estimada;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.contenido}>
      <View style={styles.encabezado}>
        <View style={styles.flex}>
          <Text style={styles.titulo}>{alimento.nombre}</Text>
          <Text style={styles.subtitulo}>{subtituloAlimento(alimento)}</Text>
          <SelloSinTacc alimento={alimento} conAclaracion />
        </View>
        <BotonFavorito alimento={alimento} />
        <Pressable
          onPress={onCerrar}
          hitSlop={8}
          style={styles.cerrar}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
        >
          <Ionicons name="close" size={20} color={colores.texto} />
        </Pressable>
      </View>

      {enCorreccion && onCorregirValores ? (
        <>
          {corrigiendo !== 'alimento' && <Text style={styles.corrigiendo}>{enCorreccion.nombre}</Text>}
          <CorregirValores
            inicial={enCorreccion}
            onGuardar={(valores) => {
              onCorregirValores(enCorreccion.id, valores);
              if (plato) cambiarPlato(corregirIngredienteDe(plato, enCorreccion.id, valores, FUENTE_CORREGIDA));
              else setAlimento({ ...alimento, ...valores, fuente: FUENTE_CORREGIDA });
              setCorrigiendo(null);
            }}
            onVolver={() => setCorrigiendo(null)}
          />
        </>
      ) : (
        <>
          <AvisoCoccion
            alimento={alimento}
            gramos={gramosDe(alimento, cantidad)}
            estimado={esConvertido(alimento)}
            onCambiar={otra ? cambiarCoccion : undefined}
          />

          {/* En un plato, el − y + cambian todos sus ingredientes en proporción. */}
          <ControlPorcion
            alimento={alimento}
            cantidad={cantidad}
            onCambiar={(c) => (plato && c.modo === 'gramos' ? cambiarPlato(escalarPlato(plato, c.gramos)) : setCantidad(c))}
          />

          {plato && (
            <IngredientesPlato
              ingredientes={plato.ingredientes}
              onCambiarGramos={(j, gramos) => cambiarPlato(cambiarGramosIngrediente(plato, j, gramos))}
              onQuitar={(j) => {
                const sinUno = quitarIngredienteDe(plato, j);
                // Sacar el último ingrediente es borrar el plato (si está cargado).
                if (sinUno) cambiarPlato(sinUno);
                else onBorrar?.();
              }}
              onAgregar={onAgregarIngrediente && (() => onAgregarIngrediente(plato, cantidad))}
              onCorregir={onCorregirValores && ((j) => setCorrigiendo(j))}
              textoAproximado="Aproximado: valores estimados"
            />
          )}

          <Pressable onPress={() => setVerFuente((v) => !v)} accessibilityRole="button">
            <Text style={styles.fuente} numberOfLines={verFuente ? undefined : 1}>
              {estimada ? 'Porción estimada. ' : ''}Valores: {alimento.fuente}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onConfirmar(alimento, cantidad)}
            style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
            accessibilityRole="button"
          >
            <Text style={styles.textoBoton}>{textoBoton}</Text>
            <Text style={styles.textoBoton}>{formatearNumero(kcal)} kcal</Text>
          </Pressable>

          {corregible && (
            <Pressable onPress={() => setCorrigiendo('alimento')} style={styles.borrar} accessibilityRole="button">
              <Ionicons name="create-outline" size={18} color={colores.oro} />
              <Text style={[styles.textoBorrar, styles.textoCorregir]}>Corregir valores aproximados</Text>
            </Pressable>
          )}

          {onBorrar && (
            <Pressable onPress={onBorrar} style={styles.borrar} accessibilityRole="button">
              <Ionicons name="trash-outline" size={18} color={colores.acento} />
              <Text style={styles.textoBorrar}>Borrar del diario</Text>
            </Pressable>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  presionado: { opacity: 0.85 },
  fondo: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  hoja: { backgroundColor: colores.tarjeta, borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '90%' },
  manija: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: '#444', marginTop: 10 },
  contenido: { padding: 20, gap: 18 },
  encabezado: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  subtitulo: { color: colores.textoSecundario, fontSize: 14, marginTop: 4 },
  cerrar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colores.tarjetaElevada,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fuente: { color: colores.textoSecundario, fontSize: 12, lineHeight: 17 },
  boton: {
    height: 58,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  textoBoton: { color: colores.texto, fontSize: 17, fontWeight: '800' },
  borrar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  textoBorrar: { color: colores.acento, fontSize: 15, fontWeight: '700' },
  textoCorregir: { color: colores.oro },
  corrigiendo: { color: colores.texto, fontSize: 16, fontWeight: '700' },
});

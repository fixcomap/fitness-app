import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FotoTabla } from '../components/comida/FotoTabla';
import { InterruptorFavorito } from '../components/comida/HojaAgregarManual';
import { HojaPorcion } from '../components/comida/HojaPorcion';
import { SelectorUnidadPorcion } from '../components/comida/SelectorUnidadPorcion';
import { useComidas } from '../estado/Comidas';
import { useCoachHabilitado } from '../hooks/useCoachHabilitado';
import type { Alimento } from '../lib/comida/alimentos';
import { NOMBRE_COMIDA, textoAgregarA, type Comida } from '../lib/comida/diario';
import { cantidadInicial } from '../lib/comida/porciones';
import {
  alimentoDesdeBorrador,
  BORRADOR_ALIMENTO_VACIO,
  erroresAlimento,
  LIMITES_ALIMENTO,
  type BaseEtiqueta,
  type BorradorAlimento,
} from '../lib/comida/propios';
import { avisoValores, borradorDesdeTabla, type TablaFoto } from '../lib/comida/tablaFoto';
import { formatearNumero } from '../lib/formato';
import { colores, radios } from '../theme/tema';

const nuevoId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

interface CrearAlimentoScreenProps {
  dia: string;
  comida: Comida;
  nombreInicial?: string; // lo que se había buscado, o el nombre del producto sin datos
  marcaInicial?: string;
  codigoInicial?: string; // el código escaneado
  conFoto?: boolean; // se tocó "Sacale foto a la tabla nutricional": abre la cámara al entrar
  onVolver: () => void;
  onListo: () => void; // después de agregarlo al diario
}

// Crear un alimento propio con la tabla nutricional de la etiqueta: copiándola o, con Premium, sacándole una foto.
export function CrearAlimentoScreen({
  dia,
  comida,
  nombreInicial = '',
  marcaInicial = '',
  codigoInicial = '',
  conFoto = false,
  onVolver,
  onListo,
}: CrearAlimentoScreenProps) {
  const insets = useSafeAreaInsets();
  const { crearPropio, agregar } = useComidas();
  const { habilitado: fotoHabilitada, desbloquearDev, verPlanes } = useCoachHabilitado();
  const [borrador, setBorrador] = useState<BorradorAlimento>({
    ...BORRADOR_ALIMENTO_VACIO,
    nombre: nombreInicial,
    marca: marcaInicial,
    codigo: codigoInicial,
  });
  const [intentado, setIntentado] = useState(false); // los errores se ven al tocar "Crear"
  const [creado, setCreado] = useState<Alimento | null>(null);
  const [favorito, setFavorito] = useState(false); // acá siempre se guarda: sólo falta si es favorito
  const [desdeFoto, setDesdeFoto] = useState(false); // los valores los leyó la IA: se revisa que cierren

  const errores = intentado ? erroresAlimento(borrador) : {};
  const vistaPrevia = alimentoDesdeBorrador(borrador, 'vista-previa');
  const cambiar = (cambios: Partial<BorradorAlimento>) => setBorrador((b) => ({ ...b, ...cambios }));
  const porPorcion = borrador.base === 'porcion';
  // Con los valores de la foto: si las kcal no cierran con los macros o se salen de rango (cada 100).
  const aviso = desdeFoto && vistaPrevia ? avisoValores(vistaPrevia) : null;

  const leida = (tabla: TablaFoto) => {
    setBorrador((b) => borradorDesdeTabla(tabla, b));
    setDesdeFoto(true);
    setIntentado(true); // lo que la etiqueta no deja pasar se marca enseguida
  };

  const guardar = (alimento: Alimento) => {
    crearPropio(alimento, { favorito });
    setCreado(alimento);
  };

  const crear = () => {
    const alimento = alimentoDesdeBorrador(borrador, nuevoId());
    if (!alimento) return setIntentado(true);
    if (!aviso) return guardar(alimento);
    Alert.alert('¿Crearlo igual?', aviso, [
      { text: 'Revisar', style: 'cancel' },
      { text: 'Crear igual', onPress: () => guardar(alimento) },
    ]);
  };

  return (
    <KeyboardAvoidingView
      style={[styles.pantalla, { paddingTop: insets.top + 8 }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.encabezado}>
        <Pressable
          onPress={onVolver}
          hitSlop={8}
          style={styles.botonRedondo}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <Ionicons name="chevron-back" size={20} color={colores.texto} />
        </Pressable>
        <View>
          <Text style={styles.chico}>Para {NOMBRE_COMIDA[comida].toLowerCase()}</Text>
          <Text style={styles.titulo} accessibilityRole="header">
            Crear alimento
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.contenido, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <FotoTabla
          habilitada={fotoHabilitada}
          onDesbloquearDev={desbloquearDev}
          onVerPlanes={verPlanes}
          abrirCamara={conFoto}
          onLeida={leida}
        />

        <Campo etiqueta="Nombre" error={errores.nombre}>
          <TextInput
            value={borrador.nombre}
            onChangeText={(nombre) => cambiar({ nombre })}
            placeholder="Ej.: Alfajor de la cooperativa"
            placeholderTextColor={colores.textoSecundario}
            maxLength={LIMITES_ALIMENTO.nombre}
            style={[styles.entrada, errores.nombre && styles.entradaError]}
            accessibilityLabel="Nombre"
          />
        </Campo>

        <Campo etiqueta="Marca (opcional)" error={errores.marca}>
          <TextInput
            value={borrador.marca}
            onChangeText={(marca) => cambiar({ marca })}
            placeholder="Ej.: La Serenísima"
            placeholderTextColor={colores.textoSecundario}
            maxLength={LIMITES_ALIMENTO.marca}
            style={[styles.entrada, errores.marca && styles.entradaError]}
            accessibilityLabel="Marca"
          />
        </Campo>

        <Campo etiqueta="La etiqueta trae los valores…">
          <View style={styles.selector} accessibilityRole="tablist">
            {(['100g', 'porcion'] as BaseEtiqueta[]).map((base) => (
              <Pressable
                key={base}
                onPress={() => cambiar({ base })}
                style={[styles.opcion, borrador.base === base && styles.opcionActiva]}
                accessibilityRole="tab"
                accessibilityState={{ selected: borrador.base === base }}
              >
                <Text style={[styles.textoOpcion, borrador.base === base && styles.textoOpcionActiva]}>
                  {base === '100g' ? `Cada 100 ${borrador.unidadPorcion}` : 'Por porción'}
                </Text>
              </Pressable>
            ))}
          </View>
        </Campo>

        <View style={styles.fila}>
          <CampoNumero
            etiqueta={porPorcion ? 'Porción' : 'Porción (opcional)'}
            unidad={borrador.unidadPorcion}
            valor={borrador.porcionGramos}
            error={errores.porcionGramos}
            onCambiar={(porcionGramos) => cambiar({ porcionGramos })}
            accesorio={
              <SelectorUnidadPorcion valor={borrador.unidadPorcion} onCambiar={(unidadPorcion) => cambiar({ unidadPorcion })} />
            }
          />
          <Campo etiqueta="Se llama (opcional)" flex>
            <TextInput
              value={borrador.porcionNombre}
              onChangeText={(porcionNombre) => cambiar({ porcionNombre })}
              placeholder="alfajor, galletita…"
              placeholderTextColor={colores.textoSecundario}
              maxLength={20}
              autoCapitalize="none"
              style={styles.entrada}
              accessibilityLabel="Nombre de la porción"
            />
          </Campo>
        </View>

        <Text style={styles.subtitulo}>
          {porPorcion
            ? `Por porción${borrador.porcionGramos.trim() ? ` de ${borrador.porcionGramos.trim()} ${borrador.unidadPorcion}` : ''}`
            : `Cada 100 ${borrador.unidadPorcion}`}
        </Text>
        <View style={styles.fila}>
          <CampoNumero
            etiqueta="Calorías"
            unidad="kcal"
            valor={borrador.kcal}
            error={errores.kcal}
            onCambiar={(kcal) => cambiar({ kcal })}
          />
          <CampoNumero
            etiqueta="Proteínas"
            unidad="g"
            valor={borrador.proteinas}
            error={errores.proteinas}
            onCambiar={(proteinas) => cambiar({ proteinas })}
          />
        </View>
        <View style={styles.fila}>
          <CampoNumero
            etiqueta="Carbohidratos"
            unidad="g"
            valor={borrador.carbos}
            error={errores.carbos}
            onCambiar={(carbos) => cambiar({ carbos })}
          />
          <CampoNumero
            etiqueta="Grasas"
            unidad="g"
            valor={borrador.grasas}
            error={errores.grasas}
            onCambiar={(grasas) => cambiar({ grasas })}
          />
        </View>
        <Text style={styles.ayuda}>Si la etiqueta no trae algún macro, dejalo vacío y cuenta como 0.</Text>
        {aviso && (
          <View style={styles.aviso}>
            <Ionicons name="alert-circle-outline" size={18} color={colores.acentoSuave} />
            <Text style={[styles.ayuda, styles.flex]} accessibilityLiveRegion="polite">
              {aviso}
            </Text>
          </View>
        )}

        {codigoInicial ? (
          <View style={styles.codigo}>
            <Ionicons name="barcode-outline" size={18} color={colores.textoSecundario} />
            <Text style={styles.ayuda}>Código de barras: {codigoInicial}</Text>
          </View>
        ) : (
          <CampoNumero
            etiqueta="Código de barras (opcional)"
            valor={borrador.codigo}
            error={errores.codigo}
            largo={14}
            teclado="number-pad"
            onCambiar={(codigo) => cambiar({ codigo })}
          />
        )}

        {porPorcion && vistaPrevia && (
          <Text style={styles.ayuda}>
            Cada 100 {borrador.unidadPorcion}: {formatearNumero(vistaPrevia.kcal)} kcal · {formatearNumero(vistaPrevia.proteinas)} g prot. ·{' '}
            {formatearNumero(vistaPrevia.carbos)} g carbos · {formatearNumero(vistaPrevia.grasas)} g grasas
          </Text>
        )}

        <InterruptorFavorito valor={favorito} onCambiar={setFavorito} />

        <Pressable
          onPress={crear}
          style={({ pressed }) => [styles.boton, pressed && styles.presionado]}
          accessibilityRole="button"
        >
          <Text style={styles.textoBoton}>Crear alimento</Text>
        </Pressable>
        <Text style={styles.ayuda}>
          Queda guardado en tu celu y aparece en las búsquedas{codigoInicial ? ' y al escanearlo' : ''}.
        </Text>
      </ScrollView>

      <HojaPorcion
        abierta={creado && { alimento: creado, cantidad: cantidadInicial(creado) }}
        textoBoton={textoAgregarA(comida)}
        onConfirmar={(alimento, cantidad) => {
          agregar(dia, comida, alimento, cantidad);
          setCreado(null);
          onListo();
        }}
        // Si no se agrega ahora, igual queda creado.
        onCerrar={() => {
          setCreado(null);
          onVolver();
        }}
      />
    </KeyboardAvoidingView>
  );
}

function Campo({
  etiqueta,
  error,
  flex = false,
  children,
}: {
  etiqueta: string;
  error?: string;
  flex?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={[styles.campo, flex && styles.flex]}>
      <Text style={styles.etiqueta}>{etiqueta}</Text>
      {children}
      {error && (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
    </View>
  );
}

function CampoNumero({
  etiqueta,
  unidad,
  valor,
  error,
  largo = 6,
  teclado = 'decimal-pad',
  accesorio,
  onCambiar,
}: {
  etiqueta: string;
  unidad?: string;
  valor: string;
  error?: string;
  largo?: number;
  teclado?: KeyboardTypeOptions;
  accesorio?: ReactNode; // en lugar de la unidad (la porción: g | ml)
  onCambiar: (valor: string) => void;
}) {
  return (
    <Campo etiqueta={etiqueta} error={error} flex>
      <View style={[styles.entradaNumero, error && styles.entradaError]}>
        <TextInput
          value={valor}
          onChangeText={onCambiar}
          keyboardType={teclado}
          maxLength={largo}
          style={styles.numero}
          accessibilityLabel={unidad ? `${etiqueta} en ${unidad}` : etiqueta}
        />
        {accesorio ?? (unidad && <Text style={styles.unidad}>{unidad}</Text>)}
      </View>
    </Campo>
  );
}

const styles = StyleSheet.create({
  pantalla: { flex: 1, backgroundColor: colores.fondo },
  flex: { flex: 1 },
  presionado: { opacity: 0.85 },
  encabezado: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, marginBottom: 8 },
  botonRedondo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colores.tarjeta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chico: { color: colores.textoSecundario, fontSize: 13 },
  titulo: { color: colores.texto, fontSize: 22, fontWeight: '800' },
  contenido: { padding: 16, gap: 16 },
  fila: { flexDirection: 'row', gap: 10 },
  campo: { gap: 8 },
  etiqueta: { color: colores.textoSecundario, fontSize: 13, fontWeight: '700' },
  subtitulo: { color: colores.texto, fontSize: 17, fontWeight: '800', marginTop: 4 },
  ayuda: { color: colores.textoSecundario, fontSize: 13, lineHeight: 19 },
  error: { color: colores.acentoSuave, fontSize: 13, fontWeight: '600' },
  entrada: {
    height: 52,
    borderRadius: radios.medio,
    borderWidth: 1.5,
    borderColor: colores.tarjeta,
    backgroundColor: colores.tarjeta,
    paddingHorizontal: 16,
    color: colores.texto,
    fontSize: 17,
    fontWeight: '700',
  },
  entradaError: { borderColor: colores.acento },
  entradaNumero: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radios.medio,
    borderWidth: 1.5,
    borderColor: colores.tarjeta,
    backgroundColor: colores.tarjeta,
    paddingHorizontal: 12,
    gap: 4,
  },
  numero: { flex: 1, color: colores.texto, fontSize: 18, fontWeight: '800', padding: 0 },
  unidad: { color: colores.textoSecundario, fontSize: 14 },
  selector: { flexDirection: 'row', backgroundColor: colores.tarjeta, borderRadius: 14, padding: 4 },
  opcion: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  opcionActiva: { backgroundColor: colores.texto },
  textoOpcion: { color: colores.textoSecundario, fontSize: 15, fontWeight: '700' },
  textoOpcionActiva: { color: colores.textoSobreAcento },
  codigo: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aviso: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    borderRadius: radios.medio,
    borderWidth: 1,
    borderColor: colores.acentoSuave,
  },
  boton: {
    height: 56,
    borderRadius: radios.pill,
    backgroundColor: colores.acento,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  textoBoton: { color: colores.texto, fontSize: 17, fontWeight: '800' },
});

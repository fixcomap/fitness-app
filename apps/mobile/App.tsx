import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary } from './src/components/ErrorBoundary';
import { TraerDatos } from './src/components/cuenta/TraerDatos';
import { ProveedorAgua } from './src/estado/Agua';
import { ProveedorComidas } from './src/estado/Comidas';
import { ProveedorCopia } from './src/estado/Copia';
import { ProveedorCuenta } from './src/estado/Cuenta';
import { ProveedorDatosDelDia } from './src/estado/DatosDelDia';
import { ProveedorEntreno } from './src/estado/Entreno';
import { ProveedorMedidas } from './src/estado/Medidas';
import { ProveedorPerfil, usePerfil } from './src/estado/Perfil';
import { ProveedorPeso } from './src/estado/Peso';
import { ProveedorPremium } from './src/estado/Premium';
import { ProveedorReinicio } from './src/estado/Reinicio';
import { prepararConfiguracionNueva } from './src/lib/almacenamiento';
import type { PerfilUsuario } from './src/lib/perfil';
import { Raiz } from './src/navigation/Raiz';
import { PrimeraVezScreen } from './src/screens/PrimeraVezScreen';
import { archivosFuentes } from './src/theme/estilo';
import { colores } from './src/theme/tema';

const tema: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colores.acento,
    background: colores.fondo,
    card: colores.fondo,
    text: colores.texto,
    border: colores.borde,
  },
};

// Sin perfil guardado (primera vez), la portada, el tutorial y el onboarding; con perfil, la app.
function Puerta() {
  const { listo, perfil, guardar } = usePerfil();
  // Si la tipografía de los títulos no carga, se sigue igual con la del sistema.
  const [fuentesCargadas, errorFuentes] = useFonts(archivosFuentes);
  if (!listo || (!fuentesCargadas && !errorFuentes)) return <View style={{ flex: 1, backgroundColor: colores.fondo }} />;
  if (!perfil) {
    // Usuario nuevo: antes de entrar, su configuración inicial ("Registrar el agua" apagado). Si no se pudo
    // guardar, se entra igual.
    const empezar = (nuevo: PerfilUsuario) =>
      prepararConfiguracionNueva()
        .catch(() => {})
        .then(() => guardar(nuevo));
    return <PrimeraVezScreen onListo={empezar} />;
  }
  return (
    <ProveedorDatosDelDia>
      <ProveedorEntreno>
        <ProveedorComidas>
          <ProveedorPeso>
            <ProveedorMedidas>
              <ProveedorAgua>
                <NavigationContainer theme={tema}>
                  <Raiz />
                </NavigationContainer>
              </ProveedorAgua>
            </ProveedorMedidas>
          </ProveedorPeso>
        </ProveedorComidas>
      </ProveedorEntreno>
    </ProveedorDatosDelDia>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      {/* Para EvitarTeclado (components/EvitarTeclado.tsx): el alto real del teclado, también en Android edge-to-edge. */}
      <KeyboardProvider>
        {/* Si algo falla: "Algo salió mal" y volver al inicio, en vez de la pantalla en negro. */}
        <ErrorBoundary>
          <ProveedorReinicio>
            <ProveedorCuenta>
              <ProveedorPremium>
                <ProveedorCopia>
                  <ProveedorPerfil>
                    <Puerta />
                  </ProveedorPerfil>
                  {/* Al entrar con una cuenta que ya tiene copia en la nube. */}
                  <TraerDatos />
                </ProveedorCopia>
              </ProveedorPremium>
            </ProveedorCuenta>
          </ProveedorReinicio>
        </ErrorBoundary>
      </KeyboardProvider>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

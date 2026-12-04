import { DarkTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ErrorBoundary } from './src/components/ErrorBoundary';
import { ProveedorAgua } from './src/estado/Agua';
import { ProveedorComidas } from './src/estado/Comidas';
import { ProveedorDatosDelDia } from './src/estado/DatosDelDia';
import { ProveedorEntreno } from './src/estado/Entreno';
import { ProveedorMedidas } from './src/estado/Medidas';
import { ProveedorPerfil, usePerfil } from './src/estado/Perfil';
import { ProveedorPeso } from './src/estado/Peso';
import { ProveedorReinicio } from './src/estado/Reinicio';
import { Raiz } from './src/navigation/Raiz';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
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

// Sin perfil guardado (primera vez), el onboarding; con perfil, la app.
function Puerta() {
  const { listo, perfil, guardar } = usePerfil();
  if (!listo) return <View style={{ flex: 1, backgroundColor: colores.fondo }} />;
  if (!perfil) return <OnboardingScreen onListo={guardar} />;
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
      {/* Si algo falla: "Algo salió mal" y volver al inicio, en vez de la pantalla en negro. */}
      <ErrorBoundary>
        <ProveedorReinicio>
          <ProveedorPerfil>
            <Puerta />
          </ProveedorPerfil>
        </ProveedorReinicio>
      </ErrorBoundary>
      <StatusBar style="light" />
    </SafeAreaProvider>
  );
}

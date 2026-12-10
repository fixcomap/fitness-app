// Tipos de la navegación de arriba de todo (ver Raiz.tsx). Están aparte para que
// las pantallas anidadas los usen sin importar Raiz (que importa a las pestañas).
import { useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import type { Comida } from '../lib/comida/diario';
import type { DatosIniciales } from '../lib/comida/propios';
import type { DiaSemana } from '../lib/entreno/rutinas';

import type { TabsParamList } from './Tabs';

export type RaizParamList = {
  Tabs: NavigatorScreenParams<TabsParamList> | undefined;
  SesionArmada: undefined;
  SesionEnCurso: undefined;
  ResumenSesion: { id: string };
  // Sin id: rutina nueva (con `dia` ya marcado, si viene).
  EditarRutina: { id?: string; dia?: DiaSemana } | undefined;
  Perfil: undefined;
  // Crear cuenta o iniciar sesión (código por mail).
  Entrar: undefined;
  Cuenta: undefined;
  Peso: undefined;
  Medidas: undefined;
  GrasaFoto: undefined;
  TuSemana: undefined;
  BuscarAlimento: { dia: string; comida: Comida };
  EscanearCodigo: { dia: string; comida: Comida };
  FotoComida: { dia: string; comida: Comida };
  VozComida: { dia: string; comida: Comida };
  // conFoto: se tocó "Sacale foto a la tabla nutricional" (abre la cámara al entrar).
  CrearAlimento: { dia: string; comida: Comida; conFoto?: boolean } & DatosIniciales;
};

export type NavegacionRaiz = NativeStackNavigationProp<RaizParamList>;

// Navegar a las pantallas de la sesión desde cualquier pestaña.
export function useNavegacionRaiz(): NavegacionRaiz {
  return useNavigation<NavegacionRaiz>();
}

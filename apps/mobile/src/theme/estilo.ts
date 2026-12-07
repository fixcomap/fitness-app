import { BarlowCondensed_800ExtraBold_Italic } from '@expo-google-fonts/barlow-condensed/800ExtraBold_Italic';
import { BarlowCondensed_900Black_Italic } from '@expo-google-fonts/barlow-condensed/900Black_Italic';
import { Platform, type TextStyle } from 'react-native';

// Estilo con personalidad: títulos condensados en rojo con textura de cuero gastado
// y cuernos de fondo. En false vuelve todo al estilo limpio de antes, para comparar.
export const ESTILO_TEXTURA = true;

export const ROJO_TITULO = '#E8361F';

export const fuentes = {
  titulo: 'BarlowCondensed_900Black_Italic',
  tituloChico: 'BarlowCondensed_800ExtraBold_Italic',
} as const;

// Lo que se carga con useFonts al abrir la app.
export const archivosFuentes = {
  [fuentes.titulo]: BarlowCondensed_900Black_Italic,
  [fuentes.tituloChico]: BarlowCondensed_800ExtraBold_Italic,
};

// Los números grandes (kcal, pasos, descanso) en la tipografía de los títulos, sin textura.
// La condensada es más angosta, por eso se agranda un poco para que pese lo mismo.
export function numeroGrande(base: TextStyle, escala = 1.2): TextStyle {
  if (!ESTILO_TEXTURA) return base;
  return {
    ...base,
    fontFamily: fuentes.titulo,
    fontWeight: 'normal',
    fontSize: base.fontSize ? Math.round(base.fontSize * escala) : undefined,
    letterSpacing: 0.3,
  };
}

// Para un texto anidado dentro de un número grande ("/ 10.000"): vuelve a la letra del sistema.
export const letraSistema: TextStyle = ESTILO_TEXTURA
  ? { fontFamily: Platform.select({ ios: 'System', default: 'sans-serif' }), fontStyle: 'normal', letterSpacing: 0 }
  : {};

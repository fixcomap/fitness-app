// Sube el contenido cuando se abre el teclado, para que el campo que se está escribiendo quede arriba de él.
//
// Con Expo SDK 58 la app es edge-to-edge (Android 16 ya no deja desactivarlo): adjustResize no achica la ventana
// y el KeyboardAvoidingView de React Native, que en Android no hacía nada (behavior undefined), dejaba el teclado
// tapando los campos de abajo. El de react-native-keyboard-controller lee el alto real del teclado en las dos
// plataformas y, con automaticOffset, mide dónde está la vista en la ventana (encabezados, barra de pestañas o un
// Modal), así no hace falta calcular keyboardVerticalOffset a mano. Hace falta el KeyboardProvider en App.tsx.
//
// Una ScrollView adentro se achica con el padding y deja a la vista el campo enfocado.
// Acepta las props de una View (style, onTouchStart...). El paddingBottom del style lo pisa mientras hay teclado.
import type { ViewProps } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';

export function EvitarTeclado(props: ViewProps) {
  return <KeyboardAvoidingView {...props} behavior="padding" automaticOffset />;
}

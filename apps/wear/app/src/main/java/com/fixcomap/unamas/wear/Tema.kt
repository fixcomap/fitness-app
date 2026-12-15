package com.fixcomap.unamas.wear

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.wear.compose.material.Colors
import androidx.wear.compose.material.MaterialTheme

// Los colores y la tipografía de la app del celu (apps/mobile/src/theme): que el reloj se sienta la misma app.
val Fondo = Color(0xFF0E0E0E)
val Tarjeta = Color(0xFF1C1C1C)
val TarjetaElevada = Color(0xFF262626)
val Pista = Color(0xFF2E2E2E)
val Rojo = Color(0xFFE8341C)
val RojoSuave = Color(0xFFF4A08F)
val Verde = Color(0xFF5DBE7A)
val Blanco = Color.White
val Gris = Color(0xFF9A9A9A)

// Barlow Condensed en itálica, la de los títulos y los números de la app.
val Titulo = FontFamily(Font(R.font.barlow_black_italic, FontWeight.Black, FontStyle.Italic))
val TituloChico = FontFamily(Font(R.font.barlow_extrabold_italic, FontWeight.ExtraBold, FontStyle.Italic))
val Etiqueta = FontFamily(Font(R.font.barlow_semibold, FontWeight.SemiBold))

private val colores = Colors(
    primary = Rojo,
    primaryVariant = Rojo,
    secondary = RojoSuave,
    background = Fondo,
    surface = Tarjeta,
    onPrimary = Blanco,
    onSecondary = Fondo,
    onBackground = Blanco,
    onSurface = Blanco,
    onSurfaceVariant = Gris,
)

@Composable
fun TemaUnaMas(contenido: @Composable () -> Unit) {
    MaterialTheme(colors = colores, content = contenido)
}

package com.fixcomap.unamas.wear

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.ChevronLeft
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.FitnessCenter
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.SkipNext
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material.Button
import androidx.wear.compose.material.ButtonDefaults
import androidx.wear.compose.material.Chip
import androidx.wear.compose.material.ChipDefaults
import androidx.wear.compose.material.CircularProgressIndicator
import androidx.wear.compose.material.Icon
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Cuánto se espera un estado nuevo después de mandar una acción antes de avisar que el celu no responde.
private const val ESPERA_RESPUESTA_MS = 4_000L

@Composable
fun AppReloj(celu: Celu) {
    val conexion by celu.conexion.collectAsStateWithLifecycle()
    val alcance = rememberCoroutineScope()

    // Manda la acción y, si en un rato no llega un estado nuevo, avisa que el celu no responde.
    val mandar: (Accion) -> Unit = { accion ->
        val antes = celu.conexion.value.estado
        alcance.launch {
            if (!celu.mandar(accion)) {
                celu.marcarSinRespuesta()
                return@launch
            }
            delay(ESPERA_RESPUESTA_MS)
            if (celu.conexion.value.estado === antes) celu.marcarSinRespuesta()
        }
    }

    TemaUnaMas {
        val lista = rememberScalingLazyListState()
        val estado = conexion.estado
        val sesion = estado?.sesion
        val ahora = rememberAhora()
        val descanso = sesion?.descanso?.takeIf { it.fin > ahora }
        Scaffold(
            modifier = Modifier.background(Fondo),
            timeText = { if (descanso == null) TimeText() },
            positionIndicator = { if (descanso == null) PositionIndicator(scalingLazyListState = lista) },
        ) {
            when {
                estado == null -> SinCelu()
                sesion != null && descanso != null -> PantallaDescanso(sesion, descanso, ahora, mandar)
                else -> Box(Modifier.fillMaxSize()) {
                    if (sesion != null) AnilloSesion(sesion)
                    ScalingLazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        state = lista,
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        if (conexion.sinRespuesta) item { AvisoSinRespuesta() }
                        if (sesion == null) contenidoInicio(estado, mandar) else contenidoSesion(sesion, mandar)
                    }
                }
            }
        }
    }
}

// La hora, actualizada cada cuarto de segundo (para el descanso).
@Composable
private fun rememberAhora(): Long {
    val ahora by produceState(System.currentTimeMillis()) {
        while (true) {
            delay(250)
            value = System.currentTimeMillis()
        }
    }
    return ahora
}

// ── Piezas ──

@Composable
private fun Marca(tamano: Int = 26) {
    Text(
        buildAnnotatedString {
            append("UNA")
            withStyle(SpanStyle(color = Rojo)) { append("MÁS") }
        },
        fontFamily = Titulo,
        fontSize = tamano.sp,
        color = Blanco,
    )
}

@Composable
private fun Sobretitulo(texto: String, color: Color = Gris) {
    Text(texto.uppercase(), fontFamily = Etiqueta, fontSize = 11.sp, letterSpacing = 1.sp, color = color, textAlign = TextAlign.Center)
}

@Composable
private fun Circulo(icono: ImageVector, fondo: Color, tamano: Int = 52, color: Color = Blanco) {
    Box(Modifier.size(tamano.dp).clip(CircleShape).background(fondo), contentAlignment = Alignment.Center) {
        Icon(icono, contentDescription = null, tint = color, modifier = Modifier.size((tamano * 0.5).dp))
    }
}

@Composable
private fun BotonRedondo(icono: ImageVector, descripcion: String, onClick: () -> Unit, fondo: Color = TarjetaElevada, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        enabled = enabled,
        colors = ButtonDefaults.buttonColors(backgroundColor = fondo, contentColor = Blanco),
        modifier = Modifier.size(ButtonDefaults.SmallButtonSize),
    ) {
        Icon(icono, contentDescription = descripcion, modifier = Modifier.size(24.dp))
    }
}

@Composable
private fun AvisoSinRespuesta() {
    Row(
        Modifier.clip(CircleShape).background(Tarjeta).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Rounded.PhoneAndroid, contentDescription = null, tint = Rojo, modifier = Modifier.size(14.dp))
        Spacer(Modifier.width(4.dp))
        Text("Abrí UnaMás en el celu", fontSize = 11.sp, color = RojoSuave)
    }
}

// ── Sin celu ──

@Composable
private fun SinCelu() {
    Column(
        Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Circulo(Icons.Rounded.FitnessCenter, Rojo)
        Spacer(Modifier.height(10.dp))
        Marca()
        Spacer(Modifier.height(4.dp))
        Text("Abrí la app en el celu\npara empezar", fontSize = 13.sp, color = Gris, textAlign = TextAlign.Center)
    }
}

// ── Inicio: qué entrenar ──

private fun ScalingLazyListScope.contenidoInicio(estado: Estado, mandar: (Accion) -> Unit) {
    item { Marca() }
    item { Sobretitulo("¿Qué entrenamos hoy?") }
    if (estado.armada > 0) {
        item {
            TarjetaEntreno(
                titulo = "Sesión de hoy",
                detalle = "HOY · ${ejercicios(estado.armada)}".uppercase(),
                destacada = true,
                onClick = { mandar(Accion.EmpezarArmada) },
            )
        }
    }
    items(estado.rutinas) { rutina ->
        TarjetaEntreno(
            titulo = rutina.nombre,
            detalle = (if (rutina.deHoy) "Hoy · ${ejercicios(rutina.ejercicios)}" else ejercicios(rutina.ejercicios)).uppercase(),
            destacada = rutina.deHoy && estado.armada == 0,
            onClick = { mandar(Accion.EmpezarRutina(rutina.id)) },
        )
    }
    if (estado.armada == 0 && estado.rutinas.isEmpty()) {
        item { Circulo(Icons.Rounded.FitnessCenter, Tarjeta, tamano = 44, color = Gris) }
        item { Text("Armá una rutina en el celu y aparece acá", fontSize = 13.sp, color = Gris, textAlign = TextAlign.Center) }
    }
}

@Composable
private fun TarjetaEntreno(titulo: String, detalle: String, destacada: Boolean, onClick: () -> Unit) {
    Chip(
        modifier = Modifier.fillMaxWidth(),
        onClick = onClick,
        label = { Text(titulo, fontFamily = TituloChico, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        secondaryLabel = { Text(detalle, fontFamily = Etiqueta, fontSize = 11.sp, letterSpacing = 0.5.sp, maxLines = 1) },
        icon = {
            Box(
                Modifier.size(28.dp).clip(CircleShape).background(if (destacada) Blanco else Rojo),
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.Rounded.PlayArrow, contentDescription = null, tint = if (destacada) Rojo else Blanco, modifier = Modifier.size(18.dp))
            }
        },
        colors = ChipDefaults.chipColors(
            backgroundColor = if (destacada) Rojo else Tarjeta,
            contentColor = Blanco,
            secondaryContentColor = if (destacada) Blanco.copy(alpha = 0.85f) else Gris,
        ),
    )
}

private fun ejercicios(n: Int) = if (n == 1) "1 ejercicio" else "$n ejercicios"

// ── Sesión en curso ──

// Lo mismo que leerKg y leerReps del celu: si no, la serie no se puede tildar.
private fun kgValido(texto: String) = texto.trim().replace(',', '.').toDoubleOrNull()?.let { it in 0.0..500.0 } == true
private fun repsValidas(texto: String) = texto.trim().toIntOrNull()?.let { it in 1..100 } == true

// El progreso de toda la sesión, en el borde de la pantalla.
@Composable
private fun AnilloSesion(sesion: Sesion) {
    val total = sesion.ejercicios.sumOf { it.series.size }.coerceAtLeast(1)
    CircularProgressIndicator(
        progress = sesion.seriesHechas.toFloat() / total,
        modifier = Modifier.fillMaxSize().padding(2.dp),
        startAngle = 300f,
        endAngle = 240f,
        indicatorColor = Rojo,
        trackColor = Pista,
        strokeWidth = 4.dp,
    )
}

private fun ScalingLazyListScope.contenidoSesion(sesion: Sesion, mandar: (Accion) -> Unit) {
    val indice = sesion.actual.coerceIn(0, (sesion.ejercicios.size - 1).coerceAtLeast(0))
    val ejercicio = sesion.ejercicios.getOrNull(indice)
    if (ejercicio == null) {
        item { Text(sesion.nombre, fontFamily = Titulo, fontSize = 22.sp) }
        item { Terminar(sesion, mandar) }
        return
    }
    val ultimo = indice == sesion.ejercicios.size - 1
    item { Sobretitulo("Ejercicio ${indice + 1} de ${sesion.ejercicios.size}") }
    item {
        Text(
            ejercicio.nombre,
            fontFamily = Titulo,
            fontSize = 22.sp,
            lineHeight = 22.sp,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 12.dp),
        )
    }
    item { PuntosSeries(ejercicio) }
    val s = ejercicio.proximaSerie
    if (s >= 0) {
        val serie = ejercicio.series[s]
        item { Sobretitulo("Serie ${s + 1} · ${ejercicio.rango} reps", RojoSuave) }
        if (ejercicio.conPeso) {
            item {
                Paso(
                    valor = serie.kg.ifBlank { "—" },
                    unidad = "kg",
                    onMenos = { mandar(Accion.Ajustar(sesion.id, indice, s, "kg", -ejercicio.pasoKg)) },
                    onMas = { mandar(Accion.Ajustar(sesion.id, indice, s, "kg", ejercicio.pasoKg)) },
                )
            }
        }
        item {
            Paso(
                valor = serie.reps.ifBlank { "—" },
                unidad = "reps",
                onMenos = { mandar(Accion.Ajustar(sesion.id, indice, s, "reps", -1.0)) },
                onMas = { mandar(Accion.Ajustar(sesion.id, indice, s, "reps", 1.0)) },
            )
        }
        val valida = repsValidas(serie.reps) && (!ejercicio.conPeso || kgValido(serie.kg))
        item {
            Chip(
                modifier = Modifier.fillMaxWidth().height(56.dp),
                enabled = valida,
                onClick = { mandar(Accion.Tildar(sesion.id, indice, s)) },
                label = {
                    Text(
                        "HECHA",
                        fontFamily = Titulo,
                        fontSize = 22.sp,
                        modifier = Modifier.fillMaxWidth(),
                        textAlign = TextAlign.Center,
                    )
                },
                icon = { Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(26.dp)) },
                colors = ChipDefaults.chipColors(backgroundColor = Rojo, contentColor = Blanco, iconColor = Blanco),
            )
        }
        if (!valida) item { Text("Poné el peso con + para tildarla", fontSize = 11.sp, color = Gris, textAlign = TextAlign.Center) }
    } else {
        item { Circulo(Icons.Rounded.CheckCircle, Verde.copy(alpha = 0.18f), tamano = 48, color = Verde) }
        item { Text(if (ultimo) "¡SESIÓN COMPLETA!" else "¡EJERCICIO COMPLETO!", fontFamily = TituloChico, fontSize = 16.sp, color = Verde) }
        if (!ultimo) {
            val siguiente = sesion.ejercicios[indice + 1]
            item {
                Chip(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { mandar(Accion.Ir(sesion.id, indice + 1)) },
                    label = { Text("Siguiente", fontFamily = TituloChico, fontSize = 18.sp) },
                    secondaryLabel = { Text(siguiente.nombre, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                    icon = { Icon(Icons.Rounded.ChevronRight, contentDescription = null) },
                    colors = ChipDefaults.chipColors(backgroundColor = Rojo, contentColor = Blanco, secondaryContentColor = Blanco.copy(alpha = 0.85f), iconColor = Blanco),
                )
            }
        }
    }
    if (sesion.ejercicios.size > 1) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                BotonRedondo(Icons.Rounded.ChevronLeft, "Ejercicio anterior", { mandar(Accion.Ir(sesion.id, indice - 1)) }, enabled = indice > 0)
                Text("${indice + 1}/${sesion.ejercicios.size}", fontFamily = TituloChico, fontSize = 16.sp, color = Gris)
                BotonRedondo(Icons.Rounded.ChevronRight, "Ejercicio siguiente", { mandar(Accion.Ir(sesion.id, indice + 1)) }, enabled = !ultimo)
            }
        }
    }
    item { Terminar(sesion, mandar) }
}

// Una bolita por serie: verde las hechas, roja la que sigue, gris las demás.
@Composable
private fun PuntosSeries(ejercicio: Ejercicio) {
    val proxima = ejercicio.proximaSerie
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        ejercicio.series.forEachIndexed { i, serie ->
            val color = when {
                serie.hecha -> Verde
                i == proxima -> Rojo
                else -> Pista
            }
            Box(Modifier.size(if (i == proxima) 10.dp else 8.dp).clip(CircleShape).background(color))
        }
    }
}

@Composable
private fun Paso(valor: String, unidad: String, onMenos: () -> Unit, onMas: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        BotonRedondo(Icons.Rounded.Remove, "Menos $unidad", onMenos)
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(valor, fontFamily = Titulo, fontSize = 34.sp, lineHeight = 34.sp)
            Text(unidad.uppercase(), fontFamily = Etiqueta, fontSize = 10.sp, letterSpacing = 1.sp, color = Gris)
        }
        BotonRedondo(Icons.Rounded.Add, "Más $unidad", onMas)
    }
}

// Terminar pide confirmación con un segundo toque. Sin series tildadas, como en el celu, la sesión no se guarda.
@Composable
private fun Terminar(sesion: Sesion, mandar: (Accion) -> Unit) {
    var confirmar by remember(sesion.id) { mutableStateOf(false) }
    val vacia = sesion.seriesHechas == 0
    if (!confirmar) {
        Chip(
            modifier = Modifier.fillMaxWidth(),
            onClick = { confirmar = true },
            label = { Text("Terminar", fontFamily = TituloChico, fontSize = 16.sp) },
            icon = { Icon(Icons.Rounded.Flag, contentDescription = null) },
            colors = ChipDefaults.chipColors(backgroundColor = Tarjeta, contentColor = Blanco, iconColor = Rojo),
        )
        return
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            if (vacia) "No tildaste ninguna serie: no se guarda" else "¿Terminar y guardar la sesión?",
            fontSize = 13.sp,
            textAlign = TextAlign.Center,
            color = if (vacia) RojoSuave else Blanco,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            BotonRedondo(Icons.Rounded.ChevronLeft, "Seguir entrenando", { confirmar = false })
            BotonRedondo(if (vacia) Icons.Rounded.Remove else Icons.Rounded.EmojiEvents, "Terminar", { mandar(Accion.Terminar(sesion.id)) }, fondo = Rojo)
        }
    }
}

// ── Descanso ──

@Composable
private fun PantallaDescanso(sesion: Sesion, descanso: Descanso, ahora: Long, mandar: (Accion) -> Unit) {
    val contexto = LocalContext.current
    // Vibra al terminar, si la pantalla sigue abierta (si no, avisa la notificación del celu).
    LaunchedEffect(descanso.fin) {
        val falta = descanso.fin - System.currentTimeMillis()
        if (falta > 0) {
            delay(falta)
            vibrar(contexto)
        }
    }
    val total = (descanso.fin - descanso.inicio).coerceAtLeast(1)
    val restante = (descanso.fin - ahora).coerceAtLeast(0)
    val segundos = ((restante + 999) / 1000).toInt()
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator(
            progress = restante.toFloat() / total,
            modifier = Modifier.fillMaxSize().padding(3.dp),
            indicatorColor = Rojo,
            trackColor = Pista,
            strokeWidth = 8.dp,
        )
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Sobretitulo("Descanso")
            Text("%d:%02d".format(segundos / 60, segundos % 60), fontFamily = Titulo, fontSize = 56.sp, lineHeight = 56.sp)
            Text(
                siguiente(sesion),
                fontSize = 12.sp,
                color = Gris,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 28.dp),
            )
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                BotonTexto("−15") { mandar(Accion.AjustarDescanso(sesion.id, -15)) }
                Button(
                    onClick = { mandar(Accion.SaltarDescanso(sesion.id)) },
                    colors = ButtonDefaults.buttonColors(backgroundColor = Rojo, contentColor = Blanco),
                    modifier = Modifier.size(ButtonDefaults.DefaultButtonSize),
                ) {
                    Icon(Icons.Rounded.SkipNext, contentDescription = "Saltar el descanso", modifier = Modifier.size(28.dp))
                }
                BotonTexto("+15") { mandar(Accion.AjustarDescanso(sesion.id, 15)) }
            }
        }
    }
}

@Composable
private fun BotonTexto(texto: String, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        colors = ButtonDefaults.buttonColors(backgroundColor = TarjetaElevada, contentColor = Blanco),
        modifier = Modifier.size(ButtonDefaults.SmallButtonSize),
    ) {
        Text(texto, fontFamily = TituloChico, fontSize = 15.sp)
    }
}

// Qué viene después del descanso: la próxima serie del ejercicio actual o el ejercicio siguiente.
private fun siguiente(sesion: Sesion): String {
    val ejercicio = sesion.ejercicios.getOrNull(sesion.actual) ?: return ""
    val s = ejercicio.proximaSerie
    if (s < 0) {
        return sesion.ejercicios.getOrNull(sesion.actual + 1)?.let { "Sigue: ${it.nombre}" } ?: "¡Última serie hecha!"
    }
    val serie = ejercicio.series[s]
    val carga = if (ejercicio.conPeso && serie.kg.isNotBlank()) "${serie.kg} kg × ${serie.reps}" else "${serie.reps} reps"
    return "Sigue: serie ${s + 1} · $carga"
}

private fun vibrar(contexto: Context) {
    val vibrador = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        (contexto.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
    } else {
        @Suppress("DEPRECATION")
        contexto.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    vibrador.vibrate(VibrationEffect.createWaveform(longArrayOf(0, 300, 150, 300), -1))
}

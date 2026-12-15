package com.fixcomap.unamas.wear

import android.content.Context
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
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
import androidx.wear.compose.material.ListHeader
import androidx.wear.compose.material.MaterialTheme
import androidx.wear.compose.material.PositionIndicator
import androidx.wear.compose.material.Scaffold
import androidx.wear.compose.material.Text
import androidx.wear.compose.material.TimeText
import androidx.wear.compose.material.Colors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// Rojo de la marca (el de la app del celu).
private val Rojo = Color(0xFFE8361F)
private val colores = Colors(primary = Rojo, primaryVariant = Rojo, onPrimary = Color.White)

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
            val enviada = celu.mandar(accion)
            if (!enviada) {
                celu.marcarSinRespuesta()
                return@launch
            }
            delay(ESPERA_RESPUESTA_MS)
            if (celu.conexion.value.estado === antes) celu.marcarSinRespuesta()
        }
    }

    MaterialTheme(colors = colores) {
        val lista = rememberScalingLazyListState()
        Scaffold(
            timeText = { TimeText() },
            positionIndicator = { PositionIndicator(scalingLazyListState = lista) },
        ) {
            val estado = conexion.estado
            val sesion = estado?.sesion
            val ahora = rememberAhora()
            when {
                estado == null -> Mensaje("Abrí UnaMás en el celu para empezar")
                sesion != null && sesion.descanso != null && sesion.descanso.fin > ahora ->
                    PantallaDescanso(sesion, sesion.descanso, ahora, mandar)
                else -> ScalingLazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    state = lista,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    if (conexion.sinRespuesta) {
                        item { Aviso("El celu no responde: abrí UnaMás ahí") }
                    }
                    if (sesion == null) contenidoInicio(estado, mandar) else contenidoSesion(sesion, mandar)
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

@Composable
private fun Mensaje(texto: String) {
    Box(Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        Text(texto, textAlign = TextAlign.Center)
    }
}

@Composable
private fun Aviso(texto: String) {
    Text(texto, color = Rojo, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.padding(bottom = 4.dp))
}

// ── Sin sesión: qué entrenar ──

private fun ScalingLazyListScope.contenidoInicio(estado: Estado, mandar: (Accion) -> Unit) {
    item { ListHeader { Text("Entrenar") } }
    if (estado.armada > 0) {
        item {
            Chip(
                modifier = Modifier.fillMaxWidth(),
                onClick = { mandar(Accion.EmpezarArmada) },
                label = { Text("Sesión de hoy") },
                secondaryLabel = { Text(ejercicios(estado.armada)) },
                colors = ChipDefaults.primaryChipColors(),
            )
        }
    }
    items(estado.rutinas) { rutina ->
        Chip(
            modifier = Modifier.fillMaxWidth(),
            onClick = { mandar(Accion.EmpezarRutina(rutina.id)) },
            label = { Text(rutina.nombre, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            secondaryLabel = { Text(if (rutina.deHoy) "Hoy · ${ejercicios(rutina.ejercicios)}" else ejercicios(rutina.ejercicios)) },
            colors = if (rutina.deHoy && estado.armada == 0) ChipDefaults.primaryChipColors() else ChipDefaults.secondaryChipColors(),
        )
    }
    if (estado.armada == 0 && estado.rutinas.isEmpty()) {
        item { Text("Armá una rutina en el celu", textAlign = TextAlign.Center) }
    }
}

private fun ejercicios(n: Int) = if (n == 1) "1 ejercicio" else "$n ejercicios"

// ── Sesión en curso ──

// Lo mismo que leerKg y leerReps del celu: si no, la serie no se puede tildar.
private fun kgValido(texto: String) = texto.trim().replace(',', '.').toDoubleOrNull()?.let { it in 0.0..500.0 } == true
private fun repsValidas(texto: String) = texto.trim().toIntOrNull()?.let { it in 1..100 } == true

private fun ScalingLazyListScope.contenidoSesion(sesion: Sesion, mandar: (Accion) -> Unit) {
    val indice = sesion.actual.coerceIn(0, (sesion.ejercicios.size - 1).coerceAtLeast(0))
    val ejercicio = sesion.ejercicios.getOrNull(indice)
    if (ejercicio == null) {
        item { Text(sesion.nombre) }
    } else {
        item {
            Text(
                ejercicio.nombre,
                fontWeight = FontWeight.Bold,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        item {
            Text(
                "${indice + 1} de ${sesion.ejercicios.size} · ${ejercicio.rango} reps",
                fontSize = 12.sp,
                color = MaterialTheme.colors.onSurfaceVariant,
            )
        }
        val s = ejercicio.proximaSerie
        if (s >= 0) {
            val serie = ejercicio.series[s]
            item { Text("Serie ${s + 1} de ${ejercicio.series.size}", fontSize = 14.sp) }
            if (ejercicio.conPeso) {
                item {
                    Ajuste(
                        valor = serie.kg.ifBlank { "—" },
                        unidad = "kg",
                        onMenos = { mandar(Accion.Ajustar(sesion.id, indice, s, "kg", -ejercicio.pasoKg)) },
                        onMas = { mandar(Accion.Ajustar(sesion.id, indice, s, "kg", ejercicio.pasoKg)) },
                    )
                }
            }
            item {
                Ajuste(
                    valor = serie.reps.ifBlank { "—" },
                    unidad = "reps",
                    onMenos = { mandar(Accion.Ajustar(sesion.id, indice, s, "reps", -1.0)) },
                    onMas = { mandar(Accion.Ajustar(sesion.id, indice, s, "reps", 1.0)) },
                )
            }
            val valida = repsValidas(serie.reps) && (!ejercicio.conPeso || kgValido(serie.kg))
            item {
                Chip(
                    modifier = Modifier.fillMaxWidth(),
                    enabled = valida,
                    onClick = { mandar(Accion.Tildar(sesion.id, indice, s)) },
                    label = { Text("✓  Hecha") },
                    colors = ChipDefaults.primaryChipColors(),
                )
            }
            if (!valida) item { Text("Poné el peso para tildarla", fontSize = 12.sp, color = MaterialTheme.colors.onSurfaceVariant) }
        } else {
            item { Text("Ejercicio completo ✓", color = Rojo) }
            if (indice < sesion.ejercicios.size - 1) {
                item {
                    Chip(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { mandar(Accion.Ir(sesion.id, indice + 1)) },
                        label = { Text("Siguiente ejercicio") },
                        secondaryLabel = { Text(sesion.ejercicios[indice + 1].nombre, maxLines = 1, overflow = TextOverflow.Ellipsis) },
                        colors = ChipDefaults.primaryChipColors(),
                    )
                }
            }
        }
        if (sesion.ejercicios.size > 1) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Button(
                        onClick = { mandar(Accion.Ir(sesion.id, indice - 1)) },
                        enabled = indice > 0,
                        colors = ButtonDefaults.secondaryButtonColors(),
                        modifier = Modifier.width(ButtonDefaults.SmallButtonSize),
                    ) { Text("‹") }
                    Button(
                        onClick = { mandar(Accion.Ir(sesion.id, indice + 1)) },
                        enabled = indice < sesion.ejercicios.size - 1,
                        colors = ButtonDefaults.secondaryButtonColors(),
                        modifier = Modifier.width(ButtonDefaults.SmallButtonSize),
                    ) { Text("›") }
                }
            }
        }
    }
    item { Terminar(sesion, mandar) }
}

@Composable
private fun Ajuste(valor: String, unidad: String, onMenos: () -> Unit, onMas: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Button(onClick = onMenos, colors = ButtonDefaults.secondaryButtonColors(), modifier = Modifier.width(ButtonDefaults.SmallButtonSize)) {
            Text("−", fontSize = 20.sp)
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(valor, fontSize = 24.sp, fontWeight = FontWeight.Bold)
            Text(unidad, fontSize = 11.sp, color = MaterialTheme.colors.onSurfaceVariant)
        }
        Button(onClick = onMas, colors = ButtonDefaults.secondaryButtonColors(), modifier = Modifier.width(ButtonDefaults.SmallButtonSize)) {
            Text("+", fontSize = 20.sp)
        }
    }
}

// Terminar pide confirmación con un segundo toque. Sin series tildadas, como en el celu, la sesión no se guarda.
@Composable
private fun Terminar(sesion: Sesion, mandar: (Accion) -> Unit) {
    var confirmar by remember(sesion.id) { mutableStateOf(false) }
    if (!confirmar) {
        Chip(
            modifier = Modifier.fillMaxWidth(),
            onClick = { confirmar = true },
            label = { Text("Terminar") },
            colors = ChipDefaults.secondaryChipColors(),
        )
        return
    }
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            if (sesion.seriesHechas == 0) "No tildaste ninguna serie: no se guarda" else "¿Terminar la sesión?",
            fontSize = 13.sp,
            textAlign = TextAlign.Center,
        )
        Chip(
            modifier = Modifier.fillMaxWidth(),
            onClick = { mandar(Accion.Terminar(sesion.id)) },
            label = { Text(if (sesion.seriesHechas == 0) "Descartar" else "Terminar") },
            colors = ChipDefaults.primaryChipColors(),
        )
        Chip(
            modifier = Modifier.fillMaxWidth(),
            onClick = { confirmar = false },
            label = { Text("Seguir entrenando") },
            colors = ChipDefaults.secondaryChipColors(),
        )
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
            modifier = Modifier.fillMaxSize().padding(4.dp),
            indicatorColor = Rojo,
            strokeWidth = 6.dp,
        )
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text("Descanso", fontSize = 12.sp, color = MaterialTheme.colors.onSurfaceVariant)
            Text("%d:%02d".format(segundos / 60, segundos % 60), fontSize = 40.sp, fontWeight = FontWeight.Bold)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { mandar(Accion.AjustarDescanso(sesion.id, -15)) },
                    colors = ButtonDefaults.secondaryButtonColors(),
                    modifier = Modifier.width(ButtonDefaults.SmallButtonSize),
                ) { Text("−15") }
                Button(
                    onClick = { mandar(Accion.AjustarDescanso(sesion.id, 15)) },
                    colors = ButtonDefaults.secondaryButtonColors(),
                    modifier = Modifier.width(ButtonDefaults.SmallButtonSize),
                ) { Text("+15") }
            }
            Chip(
                onClick = { mandar(Accion.SaltarDescanso(sesion.id)) },
                label = { Text("Saltar") },
                colors = ChipDefaults.primaryChipColors(),
                modifier = Modifier.padding(top = 4.dp),
            )
        }
    }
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

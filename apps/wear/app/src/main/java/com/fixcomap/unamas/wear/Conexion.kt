package com.fixcomap.unamas.wear

import android.content.Context
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.tasks.await

// Lo que se sabe del celu: el último estado que mandó y si la última acción quedó sin respuesta.
data class Conexion(val estado: Estado?, val sinRespuesta: Boolean = false)

// El lado del reloj de la Wearable Data Layer: lee el estado que publica el celu (al abrir y en cada cambio) y le
// manda las acciones.
class Celu(context: Context) {
    private val datos = Wearable.getDataClient(context)
    private val mensajes = Wearable.getMessageClient(context)
    private val nodos = Wearable.getNodeClient(context)

    private val _conexion = MutableStateFlow(Conexion(null))
    val conexion: StateFlow<Conexion> = _conexion

    private val alCambiar = DataClient.OnDataChangedListener { eventos ->
        eventos.forEach { evento ->
            if (evento.type == DataEvent.TYPE_CHANGED && evento.dataItem.uri.path == RUTA_ESTADO) {
                recibir(DataMapItem.fromDataItem(evento.dataItem).dataMap.getString("json"))
            }
        }
        eventos.release()
    }

    private fun recibir(json: String?) {
        val estado = json?.let(::leerEstado) ?: return
        _conexion.value = Conexion(estado)
    }

    // Empieza a escuchar y lee el estado que ya estaba publicado (el celu lo deja guardado en la Data Layer).
    suspend fun conectar() {
        datos.addListener(alCambiar)
        try {
            val items = datos.dataItems.await()
            items.filter { it.uri.path == RUTA_ESTADO }
                .forEach { recibir(DataMapItem.fromDataItem(it).dataMap.getString("json")) }
            items.release()
        } catch (e: Exception) {
            // Sin Data Layer: se queda esperando un cambio.
        }
    }

    fun desconectar() {
        datos.removeListener(alCambiar)
    }

    // Manda la acción a los celus conectados. false si no hay ninguno o no se pudo mandar.
    suspend fun mandar(accion: Accion): Boolean = try {
        val conectados = nodos.connectedNodes.await()
        val bytes = accion.json().toByteArray(Charsets.UTF_8)
        conectados.forEach { mensajes.sendMessage(it.id, RUTA_ACCION, bytes).await() }
        conectados.isNotEmpty()
    } catch (e: Exception) {
        false
    }

    // Sin un estado nuevo después de una acción: el celu no la recibió (app cerrada o lejos).
    fun marcarSinRespuesta() {
        _conexion.value = _conexion.value.copy(sinRespuesta = true)
    }
}

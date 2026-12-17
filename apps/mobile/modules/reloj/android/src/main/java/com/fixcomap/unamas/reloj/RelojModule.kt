package com.fixcomap.unamas.reloj

import androidx.core.os.bundleOf
import com.google.android.gms.wearable.MessageClient
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Puente con la app del reloj (apps/wear) por la Wearable Data Layer. El celu publica el estado completo como
// DataItem (el reloj lo lee al abrir y en cada cambio, aunque no estuviera conectado en ese momento) y recibe
// las acciones del reloj como mensajes. Las rutas y el formato están en src/lib/reloj/protocolo.ts y en
// apps/wear (Protocolo.kt): tienen que coincidir.
class RelojModule : Module() {
  companion object {
    const val RUTA_ESTADO = "/unamas/estado"
    const val RUTA_ACCION = "/unamas/accion"
  }

  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val alRecibir = MessageClient.OnMessageReceivedListener { evento ->
    if (evento.path == RUTA_ACCION) {
      sendEvent("accion", bundleOf("json" to String(evento.data, Charsets.UTF_8)))
    }
  }

  override fun definition() = ModuleDefinition {
    Name("Reloj")

    Events("accion")

    OnStartObserving("accion") {
      Wearable.getMessageClient(context).addListener(alRecibir)
    }

    OnStopObserving("accion") {
      Wearable.getMessageClient(context).removeListener(alRecibir)
    }

    // Publica el estado. Sin reloj o sin la API de Wearable en el celu, resuelve false: no es un error.
    AsyncFunction("publicar") { json: String, promise: Promise ->
      val pedido = PutDataMapRequest.create(RUTA_ESTADO).apply {
        dataMap.putString("json", json)
      }.asPutDataRequest().setUrgent()
      try {
        Wearable.getDataClient(context).putDataItem(pedido)
          .addOnSuccessListener { promise.resolve(true) }
          .addOnFailureListener { promise.resolve(false) }
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }
}

package com.fixcomap.unamas.wear

import org.json.JSONArray
import org.json.JSONObject

// Protocolo con la app del celu: tiene que coincidir con apps/mobile/src/lib/reloj/protocolo.ts y con las rutas
// de apps/mobile/modules/reloj. El celu es la única fuente de verdad: manda el estado completo y el reloj solo
// manda acciones.
const val VERSION_PROTOCOLO = 1
const val RUTA_ESTADO = "/unamas/estado"
const val RUTA_ACCION = "/unamas/accion"

data class Serie(val kg: String, val reps: String, val repsObjetivo: Int, val hecha: Boolean)

data class Ejercicio(
    val nombre: String,
    val conPeso: Boolean,
    val pasoKg: Double,
    val rango: String,
    val series: List<Serie>,
) {
    // La próxima serie a hacer: la primera sin tildar, o -1 si están todas.
    val proximaSerie: Int get() = series.indexOfFirst { !it.hecha }
}

data class Descanso(val inicio: Long, val fin: Long)

data class Sesion(
    val id: String,
    val nombre: String,
    val inicio: Long,
    val actual: Int,
    val ejercicios: List<Ejercicio>,
    val descanso: Descanso?,
) {
    val seriesHechas: Int get() = ejercicios.sumOf { e -> e.series.count { it.hecha } }
}

data class Rutina(val id: String, val nombre: String, val ejercicios: Int, val deHoy: Boolean)

data class Estado(val sesion: Sesion?, val rutinas: List<Rutina>, val armada: Int)

private fun <T> JSONArray.lista(leer: (JSONObject) -> T): List<T> = (0 until length()).map { leer(getJSONObject(it)) }

// El estado que manda el celu, o null si es de otra versión del protocolo o está roto.
fun leerEstado(json: String): Estado? = try {
    val o = JSONObject(json)
    if (o.getInt("version") != VERSION_PROTOCOLO) {
        null
    } else {
        Estado(
            sesion = o.optJSONObject("sesion")?.let { s ->
                Sesion(
                    id = s.getString("id"),
                    nombre = s.getString("nombre"),
                    inicio = s.getLong("inicio"),
                    actual = s.getInt("actual"),
                    ejercicios = s.getJSONArray("ejercicios").lista { e ->
                        Ejercicio(
                            nombre = e.getString("nombre"),
                            conPeso = e.getBoolean("conPeso"),
                            pasoKg = e.getDouble("pasoKg"),
                            rango = e.getString("rango"),
                            series = e.getJSONArray("series").lista { x ->
                                Serie(x.getString("kg"), x.getString("reps"), x.getInt("repsObjetivo"), x.getBoolean("hecha"))
                            },
                        )
                    },
                    descanso = s.optJSONObject("descanso")?.let { d -> Descanso(d.getLong("inicio"), d.getLong("fin")) },
                )
            },
            rutinas = o.getJSONArray("rutinas").lista { r ->
                Rutina(r.getString("id"), r.getString("nombre"), r.getInt("ejercicios"), r.getBoolean("deHoy"))
            },
            armada = o.getInt("armada"),
        )
    }
} catch (e: Exception) {
    null
}

// Las acciones que el reloj le pide al celu.
sealed class Accion {
    data class Tildar(val sesion: String, val ejercicio: Int, val serie: Int) : Accion()
    data class Ajustar(val sesion: String, val ejercicio: Int, val serie: Int, val campo: String, val delta: Double) : Accion()
    data class Ir(val sesion: String, val ejercicio: Int) : Accion()
    data class AjustarDescanso(val sesion: String, val deltaS: Int) : Accion()
    data class SaltarDescanso(val sesion: String) : Accion()
    data class Terminar(val sesion: String) : Accion()
    data class EmpezarRutina(val rutina: String) : Accion()
    data object EmpezarArmada : Accion()

    fun json(): String = when (this) {
        is Tildar -> JSONObject().put("tipo", "tildar").put("sesion", sesion).put("ejercicio", ejercicio).put("serie", serie)
        is Ajustar -> JSONObject().put("tipo", "ajustar").put("sesion", sesion).put("ejercicio", ejercicio).put("serie", serie)
            .put("campo", campo).put("delta", delta)
        is Ir -> JSONObject().put("tipo", "ir").put("sesion", sesion).put("ejercicio", ejercicio)
        is AjustarDescanso -> JSONObject().put("tipo", "descanso").put("sesion", sesion).put("deltaS", deltaS)
        is SaltarDescanso -> JSONObject().put("tipo", "saltarDescanso").put("sesion", sesion)
        is Terminar -> JSONObject().put("tipo", "terminar").put("sesion", sesion)
        is EmpezarRutina -> JSONObject().put("tipo", "empezarRutina").put("rutina", rutina)
        EmpezarArmada -> JSONObject().put("tipo", "empezarArmada")
    }.toString()
}

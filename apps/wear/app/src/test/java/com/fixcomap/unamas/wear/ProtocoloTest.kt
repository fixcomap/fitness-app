package com.fixcomap.unamas.wear

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ProtocoloTest {
    // La forma que arma estadoParaReloj en apps/mobile/src/lib/reloj/protocolo.ts.
    private val conSesion = """
        {"version":1,"enviado":1765828800000,
         "sesion":{"id":"s1","nombre":"Pecho","inicio":1765827000000,"actual":0,
           "ejercicios":[
             {"nombre":"Press de banca","conPeso":true,"pasoKg":2.5,"rango":"8–10",
              "series":[{"kg":"40","reps":"8","repsObjetivo":8,"hecha":true},{"kg":"","reps":"8","repsObjetivo":8,"hecha":false}]},
             {"nombre":"Flexiones","conPeso":false,"pasoKg":0,"rango":"10",
              "series":[{"kg":"","reps":"10","repsObjetivo":10,"hecha":false}]}],
           "descanso":{"inicio":1765828800000,"fin":1765828890000}},
         "rutinas":[{"id":"r1","nombre":"Pecho","ejercicios":3,"deHoy":true}],
         "armada":0}
    """.trimIndent()

    @Test
    fun leeElEstadoConSesion() {
        val estado = leerEstado(conSesion)!!
        val sesion = estado.sesion!!
        assertEquals("s1", sesion.id)
        assertEquals(2, sesion.ejercicios.size)
        assertEquals(1, sesion.ejercicios[0].proximaSerie)
        assertEquals(2.5, sesion.ejercicios[0].pasoKg, 0.0)
        assertEquals(1, sesion.seriesHechas)
        assertEquals(Descanso(1765828800000, 1765828890000), sesion.descanso)
        assertEquals(listOf(Rutina("r1", "Pecho", 3, true)), estado.rutinas)
    }

    @Test
    fun leeElEstadoSinSesion() {
        val estado = leerEstado("""{"version":1,"enviado":1,"sesion":null,"rutinas":[],"armada":2}""")!!
        assertNull(estado.sesion)
        assertEquals(2, estado.armada)
    }

    @Test
    fun rechazaOtraVersionYDatosRotos() {
        assertNull(leerEstado("""{"version":2,"enviado":1,"sesion":null,"rutinas":[],"armada":0}"""))
        assertNull(leerEstado("no es json"))
        assertNull(leerEstado("""{"version":1}"""))
    }

    @Test
    fun lasAccionesTienenLaFormaQueLeeElCelu() {
        val ajustar = JSONObject(Accion.Ajustar("s1", 0, 1, "kg", -2.5).json())
        assertEquals("ajustar", ajustar.getString("tipo"))
        assertEquals("kg", ajustar.getString("campo"))
        assertEquals(-2.5, ajustar.getDouble("delta"), 0.0)
        assertEquals("""{"tipo":"empezarArmada"}""", Accion.EmpezarArmada.json())
        assertEquals("descanso", JSONObject(Accion.AjustarDescanso("s1", 15).json()).getString("tipo"))
        assertEquals("saltarDescanso", JSONObject(Accion.SaltarDescanso("s1").json()).getString("tipo"))
    }
}

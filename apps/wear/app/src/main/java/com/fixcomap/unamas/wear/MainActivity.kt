package com.fixcomap.unamas.wear

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var celu: Celu

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        celu = Celu(applicationContext)
        setContent { AppReloj(celu) }
    }

    override fun onStart() {
        super.onStart()
        lifecycleScope.launch { celu.conectar() }
    }

    override fun onStop() {
        celu.desconectar()
        super.onStop()
    }
}

package com.velhainfinita.app

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.velhainfinita.app.ui.VelhaNavHost
import com.velhainfinita.app.ui.VelhaTheme
import com.velhainfinita.app.update.InAppUpdates
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var updates: InAppUpdates

    override fun onCreate(savedInstanceState: Bundle?) {
        // Tema escuro fixo: ícones claros nas barras do sistema, independente do tema do aparelho.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        super.onCreate(savedInstanceState)
        val container = (application as VelhaApp).container
        updates = InAppUpdates(this)
        if (savedInstanceState == null) updates.check()

        lifecycleScope.launch {
            repeatOnLifecycle(Lifecycle.State.STARTED) {
                // Ao abrir e ao voltar ao app: o Play é a fonte da verdade (restaura, reembolso, revogação).
                launch { container.entitlement.refresh() }
                // Anúncios só depois do aceite do aviso e com o direito conhecido; com OWNED, nunca.
                combine(container.entitlement.state, container.playerStore.profile) { e, p -> e to p.consented }
                    .distinctUntilChanged()
                    .collect { (_, consented) -> container.adsCoordinator.onAppReady(this@MainActivity, consented) }
            }
        }

        setContent { VelhaTheme { VelhaNavHost(container, updates) } }
    }

    override fun onDestroy() {
        updates.dispose()
        super.onDestroy()
    }
}

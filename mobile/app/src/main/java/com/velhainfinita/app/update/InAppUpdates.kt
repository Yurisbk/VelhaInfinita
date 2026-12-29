package com.velhainfinita.app.update

import android.app.Activity
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import com.velhainfinita.app.AppLog
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * M12: atualização flexível do Play na abertura. Fora do Play (adb, emulador sem a loja) a consulta falha
 * e nada acontece: sem crash nem mensagem. O fluxo flexível não precisa do resultado, então usa
 * startUpdateFlow (Task) em vez da Activity Result API.
 */
class InAppUpdates(private val activity: Activity) {
    private val manager = AppUpdateManagerFactory.create(activity)

    private val _downloaded = MutableStateFlow(false)

    /** Baixada em segundo plano: o Menu oferece "Reiniciar" (completeUpdate reinicia o app). */
    val downloaded: StateFlow<Boolean> = _downloaded.asStateFlow()

    private val listener = InstallStateUpdatedListener { state ->
        if (state.installStatus() == InstallStatus.DOWNLOADED) _downloaded.value = true
    }

    fun check() {
        try {
            manager.registerListener(listener)
            manager.appUpdateInfo
                .addOnSuccessListener { info ->
                    when {
                        info.installStatus() == InstallStatus.DOWNLOADED -> _downloaded.value = true
                        info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                            info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE) ->
                            manager.startUpdateFlow(info, activity, AppUpdateOptions.defaultOptions(AppUpdateType.FLEXIBLE))
                    }
                }
                .addOnFailureListener { AppLog.d("in-app update indisponível: ${it.javaClass.simpleName}") }
        } catch (e: Exception) {
            AppLog.d("in-app update indisponível: ${e.javaClass.simpleName}")
        }
    }

    fun complete() {
        manager.completeUpdate()
    }

    fun dispose() {
        manager.unregisterListener(listener)
    }
}

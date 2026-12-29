package com.velhainfinita.app.data

import com.velhainfinita.app.AppLog
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.io.IOException

enum class DeleteState { IDLE, DELETING, FAILED }

/**
 * M11, "Excluir meus dados", no escopo do app (bug 2 do QA): se a tela fechar durante o "Excluindo…", a exclusão
 * continua. Só o 204 apaga o que está no aparelho ([clearLocal]); qualquer outra resposta ou falha de rede: erro,
 * nada é apagado. [afterClear] (consulta ao Play) roda depois e à parte: a limpeza local nunca espera o Billing.
 */
class DataDeletion(
    private val deleteRemote: suspend (playerId: String) -> Boolean,
    private val playerId: suspend () -> String,
    private val clearLocal: suspend () -> Unit,
    private val scope: CoroutineScope,
    private val afterClear: suspend () -> Unit = {},
) {
    private val _state = MutableStateFlow(DeleteState.IDLE)
    val state: StateFlow<DeleteState> = _state.asStateFlow()

    /** N2 do QA: ao abrir ou sair do Perfil, um erro antigo some. Não mexe numa exclusão em andamento. */
    fun dismissError() {
        _state.compareAndSet(DeleteState.FAILED, DeleteState.IDLE)
    }

    fun start() {
        if (_state.value == DeleteState.DELETING) return
        _state.value = DeleteState.DELETING
        scope.launch {
            _state.value = try {
                if (deleteRemote(playerId())) {
                    clearLocal()
                    scope.launch {
                        try {
                            afterClear()
                        } catch (e: IOException) {
                            AppLog.w("afterClear: ${e.javaClass.simpleName}") // cache do direito: o próximo refresh corrige
                        }
                    }
                    DeleteState.IDLE
                } else {
                    DeleteState.FAILED
                }
            } catch (e: IOException) {
                // DataStore sem disco: erro em vez de crash no appScope; repetir é seguro (o DELETE é idempotente).
                DeleteState.FAILED
            }
        }
    }
}

package com.velhainfinita.app

import android.util.Log

/**
 * Único ponto de log do app (M7.4). Nunca passe playerId, nomes, payloads ou mensagens de exceção:
 * só nomes de evento e classes de erro. d() some do release pelo R8 (proguard-rules.pro).
 */
object AppLog {
    private const val TAG = "VelhaInfinita"

    fun d(message: String) {
        Log.d(TAG, message)
    }

    fun w(message: String) {
        Log.w(TAG, message)
    }
}

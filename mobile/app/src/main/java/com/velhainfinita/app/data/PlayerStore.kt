package com.velhainfinita.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import java.io.IOException
import java.util.UUID

// Arquivo: files/datastore/player.preferences_pb — o único incluído no backup (res/xml/*backup*).
private val Context.playerDataStore: DataStore<Preferences> by preferencesDataStore(name = "player")

private val KEY_PLAYER_ID = stringPreferencesKey("player_id")
private val KEY_NAME = stringPreferencesKey("name")
private val KEY_CONSENT = booleanPreferencesKey("consent")

data class Profile(val name: String, val consented: Boolean)

/**
 * Identidade local. O playerId é a credencial do jogador na ranqueada: só sai daqui para o
 * join_ranked_queue e para GET /player/{id}. Nunca vai para tela, log ou mensagem de erro.
 */
class PlayerStore(context: Context) {
    private val store = context.applicationContext.playerDataStore

    val profile: Flow<Profile> = store.data
        .catch { if (it is IOException) emit(emptyPreferences()) else throw it }
        .map { Profile(name = it[KEY_NAME].orEmpty(), consented = it[KEY_CONSENT] == true) }

    /** UUID v4 criado uma única vez por instalação. */
    suspend fun playerId(): String {
        var id = ""
        store.edit { prefs -> id = prefs[KEY_PLAYER_ID] ?: UUID.randomUUID().toString().also { prefs[KEY_PLAYER_ID] = it } }
        return id
    }

    /** Onboarding: grava apelido já validado e consentimento, e garante o playerId. */
    suspend fun acceptConsent(name: String) {
        store.edit { prefs ->
            prefs[KEY_NAME] = name
            prefs[KEY_CONSENT] = true
            if (prefs[KEY_PLAYER_ID] == null) prefs[KEY_PLAYER_ID] = UUID.randomUUID().toString()
        }
    }

    suspend fun setName(name: String) {
        store.edit { it[KEY_NAME] = name }
    }

    /** "Excluir meus dados" (só depois do 204 do servidor): apelido, consentimento e playerId somem; o próximo aceite cria um id novo. */
    suspend fun clearPlayer() {
        store.edit { it.clear() }
    }
}

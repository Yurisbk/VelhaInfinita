package com.velhainfinita.app.monetization

import android.app.Activity
import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClient.ProductType
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.android.billingclient.api.acknowledgePurchase
import com.android.billingclient.api.queryProductDetails
import com.android.billingclient.api.queryPurchasesAsync
import com.velhainfinita.app.AppLog
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.io.IOException
import kotlin.coroutines.resume

// Arquivo próprio, fora das regras de backup: o Play é a fonte da verdade num aparelho novo.
private val Context.entitlementDataStore: DataStore<Preferences> by preferencesDataStore(name = "entitlement")
private val KEY_ENTITLEMENT = stringPreferencesKey("remove_ads")

class EntitlementStore(context: Context) : EntitlementCache {
    private val store = context.applicationContext.entitlementDataStore

    override suspend fun read(): Entitlement? = try {
        store.data.first()[KEY_ENTITLEMENT]?.let { runCatching { Entitlement.valueOf(it) }.getOrNull() }
    } catch (e: IOException) {
        null
    }

    override suspend fun write(value: Entitlement?) {
        store.edit { if (value == null) it.remove(KEY_ENTITLEMENT) else it[KEY_ENTITLEMENT] = value.name }
    }
}

private const val CONNECT_TIMEOUT_MS = 10_000L

/** Google Play Billing (PBL 9). Nada aqui conhece o playerId; a compra é da conta Google. */
class PlayBillingPort(context: Context) : BillingPort {
    private var listener: (() -> Unit)? = null
    private val client = BillingClient.newBuilder(context.applicationContext)
        .setListener { _, _ -> listener?.invoke() }
        // Pix/boleto: compras pendentes de produto único.
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
        .enableAutoServiceReconnection()
        .build()
    private val connectMutex = Mutex()

    @Volatile private var details: ProductDetails? = null

    override fun setPurchasesListener(listener: () -> Unit) {
        this.listener = listener
    }

    override suspend fun queryPurchases(): List<PurchaseSnapshot>? = guarded(null) {
        if (!ensureReady()) return@guarded null
        val result = client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(ProductType.INAPP).build())
        if (result.billingResult.responseCode != BillingResponseCode.OK) return@guarded null
        result.purchasesList.map { it.toSnapshot() }
    }

    override suspend fun acknowledge(token: String): Boolean = guarded(false) {
        val params = AcknowledgePurchaseParams.newBuilder().setPurchaseToken(token).build()
        client.acknowledgePurchase(params).responseCode == BillingResponseCode.OK
    }

    override suspend fun queryPrice(productId: String): String? = guarded(null) {
        if (!ensureReady()) return@guarded null
        val product = QueryProductDetailsParams.Product.newBuilder().setProductId(productId).setProductType(ProductType.INAPP).build()
        val result = client.queryProductDetails(QueryProductDetailsParams.newBuilder().setProductList(listOf(product)).build())
        if (result.billingResult.responseCode != BillingResponseCode.OK) return@guarded null
        details = result.productDetailsList.orEmpty().firstOrNull { it.productId == productId }
        details?.oneTimePurchaseOfferDetails?.formattedPrice
    }

    override suspend fun launchPurchase(activity: Activity, productId: String): PurchaseOutcome = guarded(PurchaseOutcome.ERROR) {
        val productDetails = details?.takeIf { it.productId == productId } ?: return@guarded PurchaseOutcome.UNAVAILABLE
        val params = BillingFlowParams.newBuilder().setProductDetailsParamsList(
            listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(productDetails).build()),
        ).build()
        // O resultado chega pelo listener de compras, que dispara um refresh.
        when (withContext(Dispatchers.Main) { client.launchBillingFlow(activity, params) }.responseCode) {
            BillingResponseCode.OK -> PurchaseOutcome.STARTED
            BillingResponseCode.ITEM_ALREADY_OWNED -> PurchaseOutcome.STARTED.also { listener?.invoke() }
            BillingResponseCode.BILLING_UNAVAILABLE, BillingResponseCode.ITEM_UNAVAILABLE,
            BillingResponseCode.SERVICE_UNAVAILABLE -> PurchaseOutcome.UNAVAILABLE
            else -> PurchaseOutcome.ERROR
        }
    }

    /** Conecta uma vez; quedas depois são tratadas por enableAutoServiceReconnection(). */
    private suspend fun ensureReady(): Boolean {
        if (client.isReady) return true
        return connectMutex.withLock {
            client.isReady || withTimeoutOrNull(CONNECT_TIMEOUT_MS) {
                suspendCancellableCoroutine { cont ->
                    client.startConnection(object : BillingClientStateListener {
                        override fun onBillingSetupFinished(result: BillingResult) {
                            if (cont.isActive) cont.resume(result.responseCode == BillingResponseCode.OK)
                        }

                        override fun onBillingServiceDisconnected() {
                            if (cont.isActive) cont.resume(false)
                        }
                    })
                }
            } ?: false
        }
    }

    // Chamado de launches "dispara e esquece": Billing nunca derruba o app.
    private suspend fun <T> guarded(fallback: T, block: suspend () -> T): T = try {
        block()
    } catch (e: CancellationException) {
        throw e
    } catch (e: Exception) {
        AppLog.w("Billing falhou: ${e.javaClass.simpleName}")
        fallback
    }
}

private fun Purchase.toSnapshot() = PurchaseSnapshot(
    token = purchaseToken,
    productIds = products,
    status = when (purchaseState) {
        Purchase.PurchaseState.PURCHASED -> PurchaseStatus.PURCHASED
        Purchase.PurchaseState.PENDING -> PurchaseStatus.PENDING
        else -> PurchaseStatus.OTHER
    },
    acknowledged = isAcknowledged,
)

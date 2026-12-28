package football.blindside.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

class SessionFailure(val status: Int) : Exception(when (status) {
    401 -> "Sign in again to continue. Your pending session is saved here."
    409 -> "Another device changed this session. Refresh to review the latest version."
    413 -> "Choose a file up to 32 MiB."
    else -> "The request could not finish. Check the connection and try again."
})

class SessionService {
    private val client = OkHttpClient.Builder().followRedirects(false).build()
    fun address(path: String): String {
        require(BuildConfig.SERVICE_URL.isNotEmpty()) { "This build needs a service address." }
        return BuildConfig.SERVICE_URL.trimEnd('/') + "/v1/" + path
    }
    suspend fun request(path: String, method: String = "GET", token: String? = null,
                        body: RequestBody? = null, headers: Map<String,String> = emptyMap()): String =
        withContext(Dispatchers.IO) {
            val builder = Request.Builder().url(address(path)).method(method, body)
            token?.let { builder.header("Authorization","Bearer " + it) }
            headers.forEach { (name,value) -> builder.header(name,value) }
            client.newCall(builder.build()).execute().use {
                if (!it.isSuccessful) throw SessionFailure(it.code)
                it.body?.string().orEmpty()
            }
        }
}

fun jsonBody(data: String) = data.toRequestBody("application/json".toMediaType())

class DeviceVault(context: Context) {
    private val prefs = context.getSharedPreferences("device-session", Context.MODE_PRIVATE)
    private val alias = "blindside-device-session"
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias,null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
        return generator.generateKey()
    }
    fun save(grant: JSONObject) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key())
        val bytes = cipher.doFinal(grant.toString().toByteArray(Charsets.UTF_8))
        check(prefs.edit().putString("iv",Base64.encodeToString(cipher.iv,Base64.NO_WRAP))
            .putString("grant",Base64.encodeToString(bytes,Base64.NO_WRAP)).commit())
    }
    fun load(): JSONObject? {
        val saved = prefs.getString("grant",null) ?: return null
        return runCatching {
            val iv = Base64.decode(prefs.getString("iv",null),Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,iv))
            JSONObject(String(cipher.doFinal(Base64.decode(saved,Base64.NO_WRAP)),Charsets.UTF_8))
        }.getOrNull()
    }
    fun clear() { check(prefs.edit().clear().commit()) }
}

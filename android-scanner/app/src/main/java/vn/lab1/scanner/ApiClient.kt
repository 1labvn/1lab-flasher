package vn.lab1.scanner

import com.google.gson.Gson
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

data class PushResponse(
    val success: Boolean,
    val data: PushData? = null,
    val error: ErrorData? = null
)

data class PushData(
    val transaction_id: String? = null,
    val matched: Boolean = false,
    val order_code: String? = null
)

data class ErrorData(
    val code: String? = null,
    val message: String? = null
)

class ApiClient(private val config: Config) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .build()

    private val gson = Gson()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    suspend fun pushTransaction(tx: BankTransaction): Result<PushResponse> = withContext(Dispatchers.IO) {
        try {
            val body = mapOf(
                "bank_code" to tx.bankCode,
                "bank_name" to tx.bankName,
                "amount" to tx.amount,
                "phone" to tx.phone,
                "content" to tx.content,
                "raw_notification" to tx.rawNotification,
                "device_id" to config.deviceId
            )

            val request = Request.Builder()
                .url("${config.serverUrl}/api/scanner/push")
                .header("X-Scanner-Token", config.scannerToken)
                .header("Content-Type", "application/json")
                .post(gson.toJson(body).toRequestBody(jsonType))
                .build()

            val response = client.newCall(request).execute()
            val responseBody = response.body?.string() ?: "{}"

            if (response.isSuccessful) {
                val parsed = gson.fromJson(responseBody, PushResponse::class.java)
                Result.success(parsed)
            } else {
                val parsed = try {
                    gson.fromJson(responseBody, PushResponse::class.java)
                } catch (e: Exception) {
                    PushResponse(false, error = ErrorData("HTTP_${response.code}", responseBody.take(200)))
                }
                Result.failure(Exception(parsed.error?.message ?: "HTTP ${response.code}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun ping(): Result<Boolean> = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder()
                .url("${config.serverUrl}/api/scanner/ping")
                .header("X-Scanner-Token", config.scannerToken)
                .get()
                .build()

            val response = client.newCall(request).execute()
            if (response.isSuccessful) Result.success(true)
            else Result.failure(Exception("HTTP ${response.code}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}

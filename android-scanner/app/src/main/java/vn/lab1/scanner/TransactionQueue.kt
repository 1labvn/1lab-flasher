package vn.lab1.scanner

import android.content.Context
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.*
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.ConcurrentLinkedQueue

class TransactionQueue(context: Context) {
    private val config = Config(context)
    private val apiClient = ApiClient(config)
    private val gson = Gson()
    private val prefs = context.getSharedPreferences("tx_queue", Context.MODE_PRIVATE)
    private val pendingQueue = ConcurrentLinkedQueue<BankTransaction>()
    private val scope = CoroutineScope(Dispatchers.IO + SupervisorJob())
    private val dateFormat = SimpleDateFormat("HH:mm:ss dd/MM", Locale.getDefault())

    var onStatusUpdate: ((String) -> Unit)? = null

    init {
        loadPending()
    }

    fun enqueue(tx: BankTransaction) {
        pendingQueue.add(tx)
        savePending()
        scope.launch { processQueue() }
    }

    private suspend fun processQueue() {
        while (pendingQueue.isNotEmpty()) {
            val tx = pendingQueue.peek() ?: break

            if (!config.isConfigured) {
                onStatusUpdate?.invoke("Chưa cấu hình server")
                break
            }

            val result = apiClient.pushTransaction(tx)

            result.onSuccess { response ->
                pendingQueue.poll()
                savePending()
                config.totalPushed += 1
                config.lastPushTime = dateFormat.format(Date())

                if (response.data?.matched == true) {
                    config.totalMatched += 1
                    onStatusUpdate?.invoke("Khớp đơn ${response.data.order_code ?: ""}: ${tx.amount}đ")
                } else {
                    onStatusUpdate?.invoke("Đã gửi: ${tx.bankName} +${tx.amount}đ")
                }
            }

            result.onFailure { error ->
                onStatusUpdate?.invoke("Lỗi: ${error.message}")
                delay(5000)
                val retryResult = apiClient.pushTransaction(tx)
                retryResult.onSuccess {
                    pendingQueue.poll()
                    savePending()
                    config.totalPushed += 1
                    config.lastPushTime = dateFormat.format(Date())
                    onStatusUpdate?.invoke("Retry OK: ${tx.bankName} +${tx.amount}đ")
                }
                retryResult.onFailure {
                    onStatusUpdate?.invoke("Retry thất bại, giữ trong hàng đợi")
                }
            }
        }
    }

    fun retryAll() {
        scope.launch { processQueue() }
    }

    val pendingCount: Int get() = pendingQueue.size

    private fun savePending() {
        val json = gson.toJson(pendingQueue.toList())
        prefs.edit().putString("pending", json).apply()
    }

    private fun loadPending() {
        val json = prefs.getString("pending", null) ?: return
        try {
            val type = object : TypeToken<List<BankTransaction>>() {}.type
            val list: List<BankTransaction> = gson.fromJson(json, type)
            pendingQueue.addAll(list)
        } catch (_: Exception) {}
    }

    fun destroy() {
        scope.cancel()
    }
}

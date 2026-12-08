package vn.lab1.scanner

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

class NotificationListener : NotificationListenerService() {
    private lateinit var config: Config
    private lateinit var queue: TransactionQueue

    override fun onCreate() {
        super.onCreate()
        config = Config(this)
        queue = TransactionQueue(this)
        Log.i(TAG, "NotificationListener created")
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (!config.isEnabled || !config.isConfigured) return

        val packageName = sbn.packageName ?: return
        if (!BankParser.isBankApp(packageName)) return

        val extras = sbn.notification.extras ?: return
        val title = extras.getCharSequence("android.title")?.toString() ?: ""
        val text = extras.getCharSequence("android.text")?.toString() ?: ""
        val bigText = extras.getCharSequence("android.bigText")?.toString()

        val fullText = bigText ?: text
        if (fullText.isBlank()) return

        Log.d(TAG, "Bank notification from $packageName: $title | ${fullText.take(100)}")

        val tx = BankParser.parse(packageName, title, fullText)
        if (tx != null) {
            Log.i(TAG, "Parsed: ${tx.bankName} +${tx.amount}đ phone=${tx.phone}")
            queue.enqueue(tx)

            sendBroadcast(android.content.Intent("vn.lab1.scanner.TRANSACTION").apply {
                setPackage(packageName)
                putExtra("bank", tx.bankName)
                putExtra("amount", tx.amount)
                putExtra("matched", false)
            })
        }
    }

    override fun onDestroy() {
        queue.destroy()
        super.onDestroy()
        Log.i(TAG, "NotificationListener destroyed")
    }

    companion object {
        private const val TAG = "1LABScanner"
    }
}

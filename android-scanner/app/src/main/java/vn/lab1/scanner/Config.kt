package vn.lab1.scanner

import android.content.Context
import android.content.SharedPreferences

class Config(context: Context) {
    private val prefs: SharedPreferences =
        context.getSharedPreferences("scanner_config", Context.MODE_PRIVATE)

    var serverUrl: String
        get() = prefs.getString("server_url", "") ?: ""
        set(value) = prefs.edit().putString("server_url", value.trimEnd('/')).apply()

    var scannerToken: String
        get() = prefs.getString("scanner_token", "") ?: ""
        set(value) = prefs.edit().putString("scanner_token", value.trim()).apply()

    var isEnabled: Boolean
        get() = prefs.getBoolean("enabled", false)
        set(value) = prefs.edit().putBoolean("enabled", value).apply()

    var deviceId: String
        get() {
            var id = prefs.getString("device_id", null)
            if (id == null) {
                id = "scanner_${System.currentTimeMillis()}"
                prefs.edit().putString("device_id", id).apply()
            }
            return id
        }
        private set(value) = prefs.edit().putString("device_id", value).apply()

    var totalPushed: Int
        get() = prefs.getInt("total_pushed", 0)
        set(value) = prefs.edit().putInt("total_pushed", value).apply()

    var totalMatched: Int
        get() = prefs.getInt("total_matched", 0)
        set(value) = prefs.edit().putInt("total_matched", value).apply()

    var lastPushTime: String
        get() = prefs.getString("last_push_time", "Chưa có") ?: "Chưa có"
        set(value) = prefs.edit().putString("last_push_time", value).apply()

    val isConfigured: Boolean
        get() = serverUrl.isNotBlank() && scannerToken.isNotBlank()
}

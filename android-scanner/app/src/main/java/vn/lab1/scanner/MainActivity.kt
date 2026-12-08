package vn.lab1.scanner

import android.content.ComponentName
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import vn.lab1.scanner.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {
    private lateinit var binding: ActivityMainBinding
    private lateinit var config: Config

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        config = Config(this)
        loadConfig()
        updateStats()
        checkPermissions()

        binding.btnSave.setOnClickListener { saveConfig() }
        binding.btnTest.setOnClickListener { testConnection() }
        binding.btnPermission.setOnClickListener { openNotificationSettings() }

        binding.switchEnable.setOnCheckedChangeListener { _, isChecked ->
            config.isEnabled = isChecked
            updateServiceState()
            updateStatus()
        }
    }

    override fun onResume() {
        super.onResume()
        updateStats()
        updateStatus()
    }

    private fun loadConfig() {
        binding.etServerUrl.setText(config.serverUrl)
        binding.etScannerToken.setText(config.scannerToken)
        binding.switchEnable.isChecked = config.isEnabled
    }

    private fun saveConfig() {
        val url = binding.etServerUrl.text.toString().trim()
        val token = binding.etScannerToken.text.toString().trim()

        if (url.isBlank()) {
            binding.etServerUrl.error = "Nhập URL server"
            return
        }
        if (token.isBlank()) {
            binding.etScannerToken.error = "Nhập scanner token"
            return
        }

        config.serverUrl = url
        config.scannerToken = token

        Toast.makeText(this, "Đã lưu cấu hình", Toast.LENGTH_SHORT).show()
        updateStatus()
    }

    private fun testConnection() {
        if (!config.isConfigured) {
            Toast.makeText(this, "Lưu cấu hình trước", Toast.LENGTH_SHORT).show()
            return
        }

        binding.btnTest.isEnabled = false
        binding.btnTest.text = "Đang kiểm tra..."

        lifecycleScope.launch {
            val client = ApiClient(config)
            val result = client.ping()

            binding.btnTest.isEnabled = true
            binding.btnTest.text = "Kiểm tra kết nối"

            result.onSuccess {
                binding.tvConnectionStatus.text = "✓ Kết nối thành công"
                binding.tvConnectionStatus.setTextColor(getColor(android.R.color.holo_green_dark))
            }
            result.onFailure { e ->
                binding.tvConnectionStatus.text = "✗ Lỗi: ${e.message}"
                binding.tvConnectionStatus.setTextColor(getColor(android.R.color.holo_red_dark))
            }
        }
    }

    private fun updateStats() {
        binding.tvTotalPushed.text = config.totalPushed.toString()
        binding.tvTotalMatched.text = config.totalMatched.toString()
        binding.tvLastPush.text = config.lastPushTime
    }

    private fun updateStatus() {
        val hasPermission = isNotificationListenerEnabled()
        val configured = config.isConfigured
        val enabled = config.isEnabled

        binding.tvPermissionStatus.text = if (hasPermission) "✓ Đã cấp quyền" else "✗ Chưa cấp quyền"
        binding.tvPermissionStatus.setTextColor(
            getColor(if (hasPermission) android.R.color.holo_green_dark else android.R.color.holo_red_dark)
        )

        val status = when {
            !hasPermission -> "Cần cấp quyền đọc thông báo"
            !configured -> "Cần cấu hình server và token"
            !enabled -> "Đã tắt quét"
            else -> "Đang quét thông báo ngân hàng"
        }
        binding.tvStatus.text = status
    }

    private fun updateServiceState() {
        val serviceIntent = Intent(this, ScannerForegroundService::class.java)
        if (config.isEnabled && config.isConfigured) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent)
            } else {
                startService(serviceIntent)
            }
        } else {
            stopService(serviceIntent)
        }
    }

    private fun checkPermissions() {
        if (!isNotificationListenerEnabled()) {
            AlertDialog.Builder(this)
                .setTitle("Cần quyền đọc thông báo")
                .setMessage("App cần quyền đọc thông báo để nhận biến động số dư từ ứng dụng ngân hàng. Bật quyền cho \"1LAB Scanner\" trong cài đặt.")
                .setPositiveButton("Mở cài đặt") { _, _ -> openNotificationSettings() }
                .setNegativeButton("Để sau", null)
                .show()
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 100)
        }
    }

    private fun isNotificationListenerEnabled(): Boolean {
        val cn = ComponentName(this, NotificationListener::class.java)
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: ""
        return flat.contains(cn.flattenToString())
    }

    private fun openNotificationSettings() {
        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
    }
}

package vn.lab1.scanner

data class BankTransaction(
    val bankCode: String,
    val bankName: String,
    val amount: Long,
    val phone: String,
    val content: String,
    val rawNotification: String
)

object BankParser {

    private val BANK_PACKAGES = mapOf(
        "com.mbmobile" to "MB",
        "com.VCB" to "VCB",
        "vn.com.techcombank.bb.app" to "TCB",
        "com.acb" to "ACB",
        "com.vnpay.bidv" to "BIDV",
        "com.VPBank.VPBankSmartOTP" to "VPB",
        "vn.com.tpb.mb" to "TPB",
        "com.vnpay.vietinbank" to "CTG",
        "vn.com.agribank.rib" to "AGR",
        "com.sacombank.ewallet" to "STB",
        "vn.shb.mbanking" to "SHB",
        "com.hdbank.mbanking" to "HDB",
        "vn.com.msb.smartbanking" to "MSB",
        "com.vnpay.hdbank" to "HDB",
        "com.vnpt.money" to "VNPT",
    )

    private val BANK_NAMES = mapOf(
        "MB" to "MB Bank",
        "VCB" to "Vietcombank",
        "TCB" to "Techcombank",
        "ACB" to "ACB",
        "BIDV" to "BIDV",
        "VPB" to "VPBank",
        "TPB" to "TPBank",
        "CTG" to "VietinBank",
        "AGR" to "Agribank",
        "STB" to "Sacombank",
        "SHB" to "SHB",
        "HDB" to "HDBank",
        "MSB" to "MSB",
        "VNPT" to "VNPT Money",
    )

    fun isBankApp(packageName: String): Boolean {
        return BANK_PACKAGES.containsKey(packageName)
    }

    fun parse(packageName: String, title: String, text: String): BankTransaction? {
        val bankCode = BANK_PACKAGES[packageName] ?: return null
        val bankName = BANK_NAMES[bankCode] ?: bankCode
        val raw = "$title | $text"

        val amount = extractAmount(text) ?: return null
        if (amount <= 0) return null

        if (!isIncoming(text)) return null

        val phone = extractPhone(text)
        val content = extractContent(text)

        return BankTransaction(
            bankCode = bankCode,
            bankName = bankName,
            amount = amount,
            phone = phone,
            content = content,
            rawNotification = raw
        )
    }

    private fun isIncoming(text: String): Boolean {
        val lower = text.lowercase()
        val incomingPatterns = listOf(
            "\\+.*?vnđ", "\\+.*?vnd", "\\+.*?đ",
            "nhận", "tiền vào", "có tiền", "nhan tien",
            "credit", "cr\\b",
            "số dư tăng", "tang", "cộng"
        )
        val outgoingPatterns = listOf(
            "-.*?vnđ", "-.*?vnd",
            "trừ", "chuyển đi", "thanh toán", "rút",
            "debit", "db\\b",
            "số dư giảm", "giam"
        )

        val hasIncoming = incomingPatterns.any { Regex(it, RegexOption.IGNORE_CASE).containsMatchIn(text) }
        val hasOutgoing = outgoingPatterns.any { Regex(it, RegexOption.IGNORE_CASE).containsMatchIn(text) }

        return hasIncoming && !hasOutgoing
    }

    private fun extractAmount(text: String): Long? {
        val patterns = listOf(
            Regex("\\+\\s*([\\d,.]+)\\s*(?:VNĐ|VND|đ)", RegexOption.IGNORE_CASE),
            Regex("(?:nhận|tiền vào|credit|CR)\\s*:?\\s*([\\d,.]+)", RegexOption.IGNORE_CASE),
            Regex("(?:số tiền|amount)\\s*:?\\s*([\\d,.]+)", RegexOption.IGNORE_CASE),
            Regex("([\\d,.]+)\\s*(?:VNĐ|VND|đ)", RegexOption.IGNORE_CASE),
        )

        for (pattern in patterns) {
            val match = pattern.find(text) ?: continue
            val raw = match.groupValues[1].replace(",", "").replace(".", "")
            val amount = raw.toLongOrNull() ?: continue
            if (amount > 0) return amount
        }
        return null
    }

    private fun extractPhone(text: String): String {
        val phonePattern = Regex("(?:0[1-9]\\d{8}|(?:\\+84|84)[1-9]\\d{8})")
        val match = phonePattern.find(text)
        if (match != null) {
            var phone = match.value
            if (phone.startsWith("+84")) phone = "0${phone.substring(3)}"
            if (phone.startsWith("84") && phone.length == 11) phone = "0${phone.substring(2)}"
            return phone
        }
        return ""
    }

    private fun extractContent(text: String): String {
        val patterns = listOf(
            Regex("(?:nội dung|ND|content|memo)\\s*:?\\s*(.+)", RegexOption.IGNORE_CASE),
            Regex("(?:ghi chú|note)\\s*:?\\s*(.+)", RegexOption.IGNORE_CASE),
        )
        for (pattern in patterns) {
            val match = pattern.find(text) ?: continue
            return match.groupValues[1].trim().take(200)
        }
        return ""
    }
}

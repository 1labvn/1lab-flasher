const { getDb, log } = require('../database');
const { sendWebhook } = require('./webhook');

function matchTransaction(transaction) {
    const db = getDb();

    const pendingOrders = db.prepare(`
        SELECT o.*, w.url as webhook_url, w.secret as webhook_secret, w.timeout_ms, w.max_retries, w.is_active as webhook_active
        FROM orders o
        LEFT JOIN webhooks w ON o.customer_id = w.customer_id AND w.is_active = 1
        WHERE o.status = 'pending'
          AND o.phone = ?
          AND o.amount = ?
          AND datetime(o.expires_at) > datetime('now')
        ORDER BY o.created_at ASC
        LIMIT 1
    `).get(transaction.phone, transaction.amount);

    if (pendingOrders) {
        db.prepare(`UPDATE orders SET status = 'confirmed', confirmed_at = datetime('now'), transaction_id = ?, updated_at = datetime('now') WHERE id = ?`).run(transaction.id, pendingOrders.id);
        db.prepare(`UPDATE transactions SET status = 'matched', order_id = ? WHERE id = ?`).run(pendingOrders.id, transaction.id);

        log('success', `Giao dịch ${transaction.id} khớp với đơn hàng ${pendingOrders.order_code} - Tự động xác nhận`, 'matcher', {
            transaction_id: transaction.id,
            order_id: pendingOrders.id,
            amount: transaction.amount,
            phone: transaction.phone,
        });

        if (pendingOrders.webhook_active && pendingOrders.webhook_url) {
            const payload = {
                event: 'payment.confirmed',
                data: {
                    order_id: pendingOrders.order_code,
                    amount: transaction.amount,
                    phone: transaction.phone,
                    bank: transaction.bank_name,
                    transaction_content: transaction.content,
                    confirmed_at: new Date().toISOString(),
                }
            };
            sendWebhook(pendingOrders.id, pendingOrders.webhook_url, pendingOrders.webhook_secret, payload, pendingOrders.timeout_ms, pendingOrders.max_retries);
        }

        if (pendingOrders.callback_url) {
            const callbackPayload = {
                event: 'payment.confirmed',
                data: {
                    order_id: pendingOrders.order_code,
                    amount: transaction.amount,
                    phone: transaction.phone,
                    bank: transaction.bank_name,
                    confirmed_at: new Date().toISOString(),
                }
            };
            sendWebhook(pendingOrders.id, pendingOrders.callback_url, pendingOrders.webhook_secret || '', callbackPayload, pendingOrders.timeout_ms || 30000, 3);
        }

        return { matched: true, order: pendingOrders };
    }

    db.prepare(`UPDATE transactions SET status = 'unmatched' WHERE id = ?`).run(transaction.id);
    log('warning', `Giao dịch +${formatAmount(transaction.amount)} đ từ SĐT ${transaction.phone} - Không tìm thấy đơn hàng khớp`, 'matcher');

    return { matched: false };
}

function processIncomingTransaction(bankId, amount, content, phone, bankName, rawData) {
    const db = getDb();
    const crypto = require('crypto');
    const id = crypto.randomUUID();

    db.prepare(`INSERT INTO transactions (id, bank_id, amount, content, phone, bank_name, raw_data) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        id, bankId, amount, content, phone, bankName, rawData ? JSON.stringify(rawData) : null
    );

    log('info', `Phát hiện biến động mới: +${formatAmount(amount)} đ từ ${bankName} - SĐT ${phone}`, 'scanner');

    const settings = db.prepare("SELECT value FROM settings WHERE key = 'auto_confirm'").get();
    if (settings && settings.value === 'true') {
        return matchTransaction({ id, bank_id: bankId, amount, content, phone, bank_name: bankName });
    }

    return { matched: false, pending: true, transaction_id: id };
}

function expireOrders() {
    const db = getDb();
    const expired = db.prepare(`
        UPDATE orders SET status = 'expired', updated_at = datetime('now')
        WHERE status = 'pending' AND datetime(expires_at) < datetime('now')
    `).run();

    if (expired.changes > 0) {
        log('info', `Cron job: Dọn dẹp đơn hàng hết hạn - Đã cập nhật ${expired.changes} đơn`, 'cron');
    }
    return expired.changes;
}

function formatAmount(amount) {
    return new Intl.NumberFormat('vi-VN').format(amount);
}

module.exports = { matchTransaction, processIncomingTransaction, expireOrders };

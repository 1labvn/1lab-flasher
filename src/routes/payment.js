const express = require('express');
const crypto = require('crypto');
const { getDb, log } = require('../database');
const { authenticateApiKey, apiRateLimit, validateBody } = require('../middleware');
const { processIncomingTransaction } = require('../services/matcher');

const router = express.Router();

const planLimits = {
    starter: { rate: 60, transactions: 100 },
    basic: { rate: 120, transactions: 500 },
    pro: { rate: 600, transactions: 2000 },
    enterprise: { rate: 6000, transactions: -1 },
};

router.use(authenticateApiKey);
router.use((req, res, next) => {
    const limits = planLimits[req.customer.plan] || planLimits.starter;
    apiRateLimit(60000, limits.rate)(req, res, next);
});

router.post('/orders', validateBody({
    order_id: { required: true, type: 'string', maxLength: 100 },
    amount: { required: true, type: 'number', min: 1000, max: 500000000 },
    phone: { required: true, type: 'string', pattern: /^0\d{9,10}$/ },
}), (req, res) => {
    const db = getDb();
    const { order_id, amount, phone, description, callback_url, expires_in, metadata } = req.body;

    const existing = db.prepare('SELECT id FROM orders WHERE order_code = ? AND customer_id = ?').get(order_id, req.customer.id);
    if (existing) {
        return res.status(409).json({ success: false, error: { code: 'DUPLICATE_ORDER', message: 'Mã đơn hàng đã tồn tại' } });
    }

    const expiryMinutes = expires_in ? Math.min(expires_in / 60, 1440) : 30;
    const expiresAt = new Date(Date.now() + expiryMinutes * 60 * 1000).toISOString();
    const id = crypto.randomUUID();

    db.prepare(`
        INSERT INTO orders (id, customer_id, order_code, amount, phone, description, callback_url, expires_at, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, req.customer.id, order_id, amount, phone, description || null, callback_url || null, expiresAt, metadata ? JSON.stringify(metadata) : null);

    log('info', `Đơn hàng ${order_id} được tạo bởi ${req.customer.name} - ${new Intl.NumberFormat('vi-VN').format(amount)} đ`, 'api');

    res.status(201).json({
        success: true,
        data: {
            id,
            order_id,
            amount,
            phone,
            status: 'pending',
            payment_url: `https://pay.1lab.vn/p/${id}`,
            qr_code: `https://api.1lab.vn/qr/${id}`,
            expires_at: expiresAt,
        }
    });
});

router.get('/orders/:order_id', (req, res) => {
    const db = getDb();
    const order = db.prepare(`
        SELECT o.*, t.content as transaction_content, t.bank_name as transaction_bank, t.phone as transaction_phone
        FROM orders o
        LEFT JOIN transactions t ON o.transaction_id = t.id
        WHERE o.order_code = ? AND o.customer_id = ?
    `).get(req.params.order_id, req.customer.id);

    if (!order) {
        return res.status(404).json({ success: false, error: { code: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng' } });
    }

    const response = {
        order_id: order.order_code,
        amount: order.amount,
        phone: order.phone,
        status: order.status,
        created_at: order.created_at,
        expires_at: order.expires_at,
    };

    if (order.status === 'confirmed') {
        response.confirmed_at = order.confirmed_at;
        response.transaction = {
            bank: order.transaction_bank,
            content: order.transaction_content,
            phone: order.transaction_phone,
        };
    }

    res.json({ success: true, data: response });
});

router.delete('/orders/:order_id', (req, res) => {
    const db = getDb();
    const order = db.prepare('SELECT id, status FROM orders WHERE order_code = ? AND customer_id = ?').get(req.params.order_id, req.customer.id);

    if (!order) {
        return res.status(404).json({ success: false, error: { code: 'ORDER_NOT_FOUND', message: 'Không tìm thấy đơn hàng' } });
    }
    if (order.status !== 'pending') {
        return res.status(400).json({ success: false, error: { code: 'CANNOT_CANCEL', message: 'Chỉ có thể hủy đơn hàng đang chờ' } });
    }

    db.prepare(`UPDATE orders SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(order.id);
    res.json({ success: true, message: 'Đơn hàng đã được hủy' });
});

router.get('/transactions', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 20, status } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [req.customer.id];
    let where = 'o.customer_id = ?';

    if (status) { where += ' AND o.status = ?'; params.push(status); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM orders o WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`
        SELECT o.order_code, o.amount, o.phone, o.status, o.created_at, o.confirmed_at, o.expires_at
        FROM orders o WHERE ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ success: true, data: rows, pagination: { page: parseInt(page), limit: parseInt(limit), total } });
});

router.post('/webhook/test', (req, res) => {
    const db = getDb();
    const webhook = db.prepare('SELECT * FROM webhooks WHERE customer_id = ? AND is_active = 1 LIMIT 1').get(req.customer.id);

    if (!webhook || !webhook.url) {
        return res.status(400).json({ success: false, error: { code: 'NO_WEBHOOK', message: 'Chưa cấu hình Webhook URL' } });
    }

    const { sendWebhook } = require('../services/webhook');
    const payload = {
        event: 'test.webhook',
        data: {
            message: 'This is a test webhook from 1LAB PAY',
            timestamp: new Date().toISOString(),
        }
    };

    sendWebhook(null, webhook.url, webhook.secret, payload, webhook.timeout_ms, 1)
        .then(result => res.json({ success: result.success, message: result.success ? 'Webhook test gửi thành công' : 'Webhook test thất bại' }))
        .catch(() => res.status(500).json({ success: false, error: { code: 'WEBHOOK_ERROR', message: 'Lỗi khi gửi test webhook' } }));
});

// Internal endpoint for bank scanner to report new transactions
router.post('/incoming-transaction', (req, res) => {
    const { bank_id, amount, content, phone, bank_name, raw_data } = req.body;

    if (!amount || !phone || !bank_name) {
        return res.status(400).json({ success: false, error: { code: 'INVALID_DATA', message: 'Thiếu thông tin giao dịch' } });
    }

    const result = processIncomingTransaction(bank_id, amount, content || '', phone, bank_name, raw_data);
    res.json({ success: true, data: result });
});

module.exports = router;

const express = require('express');
const crypto = require('crypto');
const { getDb, hashApiKey, log } = require('../database');
const { authenticateToken, requireRole, validateBody } = require('../middleware');

const router = express.Router();
router.use(authenticateToken);

// ===== TRANSACTIONS =====
router.get('/transactions', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 20, status, bank, phone, search, date } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [];
    let where = '1=1';

    if (status) { where += ' AND t.status = ?'; params.push(status); }
    if (bank) { where += ' AND t.bank_name = ?'; params.push(bank); }
    if (phone) { where += ' AND t.phone = ?'; params.push(phone); }
    if (date) { where += ' AND date(t.created_at) = ?'; params.push(date); }
    if (search) { where += ' AND (t.content LIKE ? OR t.phone LIKE ? OR o.order_code LIKE ?)'; const s = `%${search}%`; params.push(s, s, s); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM transactions t LEFT JOIN orders o ON t.order_id = o.id WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`
        SELECT t.*, o.order_code FROM transactions t LEFT JOIN orders o ON t.order_id = o.id
        WHERE ${where} ORDER BY t.created_at DESC LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ success: true, data: rows, pagination: { page: parseInt(page), limit: parseInt(limit), total, total_pages: Math.ceil(total / parseInt(limit)) } });
});

// ===== ORDERS =====
router.get('/orders', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 20, status, search } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [];
    let where = '1=1';

    if (status) { where += ' AND o.status = ?'; params.push(status); }
    if (search) { where += ' AND (o.order_code LIKE ? OR o.phone LIKE ? OR c.name LIKE ?)'; const s = `%${search}%`; params.push(s, s, s); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM orders o LEFT JOIN customers c ON o.customer_id = c.id WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`
        SELECT o.*, c.name as customer_name FROM orders o LEFT JOIN customers c ON o.customer_id = c.id
        WHERE ${where} ORDER BY o.created_at DESC LIMIT ? OFFSET ?
    `).all(...params, parseInt(limit), offset);

    res.json({ success: true, data: rows, pagination: { page: parseInt(page), limit: parseInt(limit), total, total_pages: Math.ceil(total / parseInt(limit)) } });
});

// ===== BANKS =====
router.get('/banks', (req, res) => {
    const db = getDb();
    const banks = db.prepare('SELECT * FROM banks ORDER BY created_at DESC').all();
    res.json({ success: true, data: banks });
});

router.post('/banks', requireRole('admin'), validateBody({
    bank_code: { required: true, type: 'string', maxLength: 10 },
    bank_name: { required: true, type: 'string', maxLength: 100 },
    account_number: { required: true, type: 'string', maxLength: 30 },
    account_name: { required: true, type: 'string', maxLength: 100 },
    phone: { required: true, type: 'string', pattern: /^0\d{9,10}$/ },
}), (req, res) => {
    const db = getDb();
    const id = crypto.randomUUID();
    const { bank_code, bank_name, account_number, account_name, phone } = req.body;

    db.prepare(`INSERT INTO banks (id, user_id, bank_code, bank_name, account_number, account_name, phone) VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        id, req.user.id, bank_code, bank_name, account_number, account_name, phone
    );
    log('info', `Bank ${bank_name} added`, 'banks');
    const bank = db.prepare('SELECT * FROM banks WHERE id = ?').get(id);
    res.status(201).json({ success: true, data: bank });
});

router.put('/banks/:id', requireRole('admin'), (req, res) => {
    const db = getDb();
    const { status } = req.body;
    if (status && ['active', 'paused'].includes(status)) {
        db.prepare(`UPDATE banks SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, req.params.id);
        log('info', `Bank ${req.params.id} status changed to ${status}`, 'banks');
    }
    const bank = db.prepare('SELECT * FROM banks WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: bank });
});

router.delete('/banks/:id', requireRole('admin'), (req, res) => {
    const db = getDb();
    db.prepare('DELETE FROM banks WHERE id = ?').run(req.params.id);
    log('warning', `Bank ${req.params.id} deleted`, 'banks');
    res.json({ success: true, message: 'Đã xóa ngân hàng' });
});

// ===== CUSTOMERS =====
router.get('/customers', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 20, status, plan, search } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [];
    let where = '1=1';

    if (status) { where += ' AND status = ?'; params.push(status); }
    if (plan) { where += ' AND plan = ?'; params.push(plan); }
    if (search) { where += ' AND (name LIKE ? OR email LIKE ?)'; const s = `%${search}%`; params.push(s, s); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM customers WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`SELECT * FROM customers WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, parseInt(limit), offset);

    const enriched = rows.map(c => {
        const txCount = db.prepare('SELECT COUNT(*) as count FROM orders WHERE customer_id = ?').get(c.id).count;
        const revenue = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM orders WHERE customer_id = ? AND status = 'confirmed'`).get(c.id).total;
        return { ...c, transaction_count: txCount, total_revenue: revenue };
    });

    res.json({ success: true, data: enriched, pagination: { page: parseInt(page), limit: parseInt(limit), total, total_pages: Math.ceil(total / parseInt(limit)) } });
});

router.post('/customers', requireRole('admin'), validateBody({
    name: { required: true, type: 'string', maxLength: 200 },
    email: { required: true, type: 'string', maxLength: 255 },
    plan: { required: true, type: 'string', enum: ['starter', 'basic', 'pro', 'enterprise'] },
}), (req, res) => {
    const db = getDb();
    const id = crypto.randomUUID();
    const { name, email, phone, company, plan } = req.body;

    const existing = db.prepare('SELECT id FROM customers WHERE email = ?').get(email);
    if (existing) {
        return res.status(409).json({ success: false, error: { code: 'DUPLICATE_EMAIL', message: 'Email đã tồn tại' } });
    }

    db.prepare(`INSERT INTO customers (id, name, email, phone, company, plan) VALUES (?, ?, ?, ?, ?, ?)`).run(
        id, name, email, phone || null, company || null, plan
    );

    const liveKey = `sk_live_1lab_${crypto.randomBytes(24).toString('hex')}`;
    const testKey = `sk_test_1lab_${crypto.randomBytes(24).toString('hex')}`;
    db.prepare(`INSERT INTO api_keys (id, customer_id, key_hash, key_prefix, name, type) VALUES (?, ?, ?, ?, ?, ?)`).run(
        crypto.randomUUID(), id, hashApiKey(liveKey), liveKey.substring(0, 20), 'Production Key', 'live'
    );
    db.prepare(`INSERT INTO api_keys (id, customer_id, key_hash, key_prefix, name, type) VALUES (?, ?, ?, ?, ?, ?)`).run(
        crypto.randomUUID(), id, hashApiKey(testKey), testKey.substring(0, 20), 'Test Key', 'test'
    );

    const webhookSecret = crypto.randomBytes(32).toString('hex');
    db.prepare(`INSERT INTO webhooks (id, customer_id, url, secret) VALUES (?, ?, ?, ?)`).run(
        crypto.randomUUID(), id, '', webhookSecret
    );

    log('info', `Customer ${name} created with plan ${plan}`, 'customers');
    res.status(201).json({ success: true, data: { id, live_key: liveKey, test_key: testKey, webhook_secret: webhookSecret }, message: 'Lưu API keys ngay - chúng sẽ không hiển thị lại!' });
});

// ===== API KEYS =====
router.get('/api-keys', (req, res) => {
    const db = getDb();
    const { customer_id } = req.query;
    let keys;
    if (customer_id) {
        keys = db.prepare('SELECT id, customer_id, key_prefix, name, type, is_active, last_used_at, last_used_ip, created_at FROM api_keys WHERE customer_id = ?').all(customer_id);
    } else {
        keys = db.prepare(`SELECT ak.id, ak.customer_id, ak.key_prefix, ak.name, ak.type, ak.is_active, ak.last_used_at, ak.created_at, c.name as customer_name FROM api_keys ak JOIN customers c ON ak.customer_id = c.id ORDER BY ak.created_at DESC`).all();
    }
    res.json({ success: true, data: keys });
});

router.post('/api-keys/:id/regenerate', requireRole('admin'), (req, res) => {
    const db = getDb();
    const keyRecord = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(req.params.id);
    if (!keyRecord) return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'API Key không tìm thấy' } });

    const prefix = keyRecord.type === 'live' ? 'sk_live_1lab_' : 'sk_test_1lab_';
    const newKey = prefix + crypto.randomBytes(24).toString('hex');
    db.prepare('UPDATE api_keys SET key_hash = ?, key_prefix = ? WHERE id = ?').run(hashApiKey(newKey), newKey.substring(0, 20), req.params.id);
    log('warning', `API Key ${req.params.id} regenerated`, 'api-keys');

    res.json({ success: true, data: { key: newKey }, message: 'Lưu key mới ngay - nó sẽ không hiển thị lại!' });
});

router.put('/api-keys/:id/toggle', requireRole('admin'), (req, res) => {
    const db = getDb();
    db.prepare('UPDATE api_keys SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(req.params.id);
    const key = db.prepare('SELECT id, is_active FROM api_keys WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: key });
});

// ===== WEBHOOKS =====
router.get('/webhooks', (req, res) => {
    const db = getDb();
    const webhooks = db.prepare(`SELECT w.*, c.name as customer_name FROM webhooks w JOIN customers c ON w.customer_id = c.id ORDER BY w.created_at DESC`).all();
    res.json({ success: true, data: webhooks });
});

router.put('/webhooks/:id', requireRole('admin'), (req, res) => {
    const db = getDb();
    const { url, max_retries, timeout_ms, is_active } = req.body;
    const updates = [];
    const params = [];

    if (url !== undefined) { updates.push('url = ?'); params.push(url); }
    if (max_retries !== undefined) { updates.push('max_retries = ?'); params.push(max_retries); }
    if (timeout_ms !== undefined) { updates.push('timeout_ms = ?'); params.push(timeout_ms); }
    if (is_active !== undefined) { updates.push('is_active = ?'); params.push(is_active ? 1 : 0); }

    if (updates.length > 0) {
        updates.push(`updated_at = datetime('now')`);
        db.prepare(`UPDATE webhooks SET ${updates.join(', ')} WHERE id = ?`).run(...params, req.params.id);
    }

    const webhook = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: webhook });
});

// ===== SETTINGS =====
router.get('/settings', (req, res) => {
    const db = getDb();
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const settings = {};
    for (const row of rows) settings[row.key] = row.value;
    res.json({ success: true, data: settings });
});

router.put('/settings', requireRole('admin'), (req, res) => {
    const db = getDb();
    const upsert = db.prepare(`INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`);

    db.exec('BEGIN');
    try {
        for (const [key, value] of Object.entries(req.body)) {
            upsert.run(key, String(value));
        }
        db.exec('COMMIT');
    } catch (e) {
        db.exec('ROLLBACK');
        throw e;
    }
    log('info', 'Settings updated', 'settings');
    res.json({ success: true, message: 'Cập nhật cấu hình thành công' });
});

// ===== SYSTEM LOGS =====
router.get('/logs', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 50, level, source, search } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [];
    let where = '1=1';

    if (level) { where += ' AND level = ?'; params.push(level); }
    if (source) { where += ' AND source = ?'; params.push(source); }
    if (search) { where += ' AND message LIKE ?'; params.push(`%${search}%`); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM system_logs WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`SELECT * FROM system_logs WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, parseInt(limit), offset);

    res.json({ success: true, data: rows, pagination: { page: parseInt(page), limit: parseInt(limit), total, total_pages: Math.ceil(total / parseInt(limit)) } });
});

// ===== API LOGS =====
router.get('/api-logs', (req, res) => {
    const db = getDb();
    const { page = 1, limit = 50, customer_id } = req.query;
    const offset = (Math.max(1, parseInt(page)) - 1) * parseInt(limit);
    const params = [];
    let where = '1=1';

    if (customer_id) { where += ' AND customer_id = ?'; params.push(customer_id); }

    const total = db.prepare(`SELECT COUNT(*) as count FROM api_logs WHERE ${where}`).get(...params).count;
    const rows = db.prepare(`SELECT * FROM api_logs WHERE ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, parseInt(limit), offset);

    res.json({ success: true, data: rows, pagination: { page: parseInt(page), limit: parseInt(limit), total, total_pages: Math.ceil(total / parseInt(limit)) } });
});

module.exports = router;

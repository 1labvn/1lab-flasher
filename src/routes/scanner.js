const express = require('express');
const crypto = require('crypto');
const { getDb, log } = require('../database');
const { processIncomingTransaction } = require('../services/matcher');

const router = express.Router();

function authenticateScanner(req, res, next) {
    const token = req.headers['x-scanner-token'];
    const expected = process.env.SCANNER_TOKEN;

    if (!expected || expected.length < 16) {
        return res.status(503).json({ success: false, error: { code: 'NOT_CONFIGURED', message: 'Scanner token chưa được cấu hình' } });
    }

    if (!token || token.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected))) {
        log('warning', `Invalid scanner token from ${req.ip}`, 'scanner');
        return res.status(401).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Scanner token không hợp lệ' } });
    }

    next();
}

router.use(authenticateScanner);

router.post('/push', (req, res) => {
    const { bank_code, bank_name, amount, phone, content, raw_notification, device_id } = req.body;

    if (!amount || !phone) {
        return res.status(400).json({ success: false, error: { code: 'MISSING_FIELDS', message: 'Thiếu amount hoặc phone' } });
    }

    const parsedAmount = parseInt(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, error: { code: 'INVALID_AMOUNT', message: 'Số tiền không hợp lệ' } });
    }

    const db = getDb();
    let bankId = null;
    if (phone) {
        const bank = db.prepare(`SELECT id FROM banks WHERE phone = ? AND status = 'active' LIMIT 1`).get(phone);
        if (bank) bankId = bank.id;
    }

    const result = processIncomingTransaction(
        bankId,
        parsedAmount,
        content || '',
        phone,
        bank_name || bank_code || 'Unknown',
        raw_notification ? JSON.stringify({ raw: raw_notification, device_id, received_at: new Date().toISOString() }) : null
    );

    log('info', `Scanner push: ${parsedAmount}đ from ${phone} (${bank_name || bank_code})`, 'scanner', { device_id, matched: result.matched });

    res.json({
        success: true,
        data: {
            transaction_id: result.transaction_id,
            matched: result.matched,
            order_code: result.order_code || null,
        }
    });
});

router.get('/ping', (req, res) => {
    res.json({ success: true, message: 'Scanner connected', timestamp: new Date().toISOString() });
});

router.get('/banks', (req, res) => {
    const db = getDb();
    const banks = db.prepare(`SELECT phone, bank_code, bank_name, status FROM banks WHERE status = 'active'`).all();
    res.json({ success: true, data: banks });
});

module.exports = router;

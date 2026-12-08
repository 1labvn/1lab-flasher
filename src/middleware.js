const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { getDb, hashApiKey, logApiCall } = require('./database');

const JWT_SECRET = () => process.env.JWT_SECRET || 'dev-secret-change-in-production';

function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
        return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Token xác thực không được cung cấp' } });
    }

    try {
        const payload = jwt.verify(token, JWT_SECRET());
        const db = getDb();
        const user = db.prepare('SELECT id, email, name, role, is_active FROM users WHERE id = ?').get(payload.userId);

        if (!user || !user.is_active) {
            return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Tài khoản không tồn tại hoặc đã bị vô hiệu hóa' } });
        }

        req.user = user;
        next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ success: false, error: { code: 'TOKEN_EXPIRED', message: 'Token đã hết hạn' } });
        }
        return res.status(401).json({ success: false, error: { code: 'INVALID_TOKEN', message: 'Token không hợp lệ' } });
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập' } });
        }
        next();
    };
}

function authenticateApiKey(req, res, next) {
    const startTime = Date.now();
    const authHeader = req.headers['authorization'];
    const apiKey = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({ success: false, error: { code: 'INVALID_API_KEY', message: 'API Key không được cung cấp' } });
    }

    if (!apiKey.startsWith('sk_live_1lab_') && !apiKey.startsWith('sk_test_1lab_')) {
        return res.status(401).json({ success: false, error: { code: 'INVALID_API_KEY', message: 'Định dạng API Key không hợp lệ' } });
    }

    const db = getDb();
    const keyHash = hashApiKey(apiKey);
    const keyRecord = db.prepare(`
        SELECT ak.*, c.id as cust_id, c.name as cust_name, c.plan, c.status as cust_status
        FROM api_keys ak
        JOIN customers c ON ak.customer_id = c.id
        WHERE ak.key_hash = ? AND ak.is_active = 1
    `).get(keyHash);

    if (!keyRecord) {
        return res.status(401).json({ success: false, error: { code: 'INVALID_API_KEY', message: 'API Key không hợp lệ hoặc đã bị vô hiệu hóa' } });
    }

    if (keyRecord.cust_status !== 'active' && keyRecord.cust_status !== 'trial') {
        return res.status(403).json({ success: false, error: { code: 'ACCOUNT_SUSPENDED', message: 'Tài khoản đã bị tạm ngưng' } });
    }

    const ip = req.ip || req.connection.remoteAddress;
    db.prepare(`UPDATE api_keys SET last_used_at = datetime('now'), last_used_ip = ? WHERE id = ?`).run(ip, keyRecord.id);
    db.prepare('UPDATE customers SET api_calls_today = api_calls_today + 1, api_calls_total = api_calls_total + 1 WHERE id = ?').run(keyRecord.cust_id);

    req.customer = {
        id: keyRecord.cust_id,
        name: keyRecord.cust_name,
        plan: keyRecord.plan,
        apiKeyId: keyRecord.id,
        keyType: keyRecord.type,
    };

    res.on('finish', () => {
        const responseTime = Date.now() - startTime;
        logApiCall(keyRecord.cust_id, keyRecord.id, req.method, req.originalUrl, res.statusCode, responseTime, ip, req.headers['user-agent']);
    });

    next();
}

function apiRateLimit(windowMs, maxRequests) {
    const hits = new Map();

    setInterval(() => {
        const now = Date.now();
        for (const [key, data] of hits) {
            if (now - data.start > windowMs) hits.delete(key);
        }
    }, windowMs);

    return (req, res, next) => {
        const key = req.customer ? req.customer.id : (req.ip || 'unknown');
        const now = Date.now();
        let record = hits.get(key);

        if (!record || now - record.start > windowMs) {
            record = { count: 0, start: now };
            hits.set(key, record);
        }

        record.count++;

        const remaining = Math.max(0, maxRequests - record.count);
        const resetAt = new Date(record.start + windowMs).toISOString();
        res.set('X-RateLimit-Limit', String(maxRequests));
        res.set('X-RateLimit-Remaining', String(remaining));
        res.set('X-RateLimit-Reset', resetAt);

        if (record.count > maxRequests) {
            return res.status(429).json({
                success: false,
                error: { code: 'RATE_LIMIT', message: `Vượt quá giới hạn ${maxRequests} request/${windowMs / 1000}s`, retry_after: resetAt }
            });
        }

        next();
    };
}

function validateBody(schema) {
    return (req, res, next) => {
        const errors = [];
        for (const [field, rules] of Object.entries(schema)) {
            const value = req.body[field];
            if (rules.required && (value === undefined || value === null || value === '')) {
                errors.push(`${field} là bắt buộc`);
                continue;
            }
            if (value !== undefined && value !== null) {
                if (rules.type === 'number' && (typeof value !== 'number' || isNaN(value))) {
                    errors.push(`${field} phải là số`);
                }
                if (rules.type === 'string' && typeof value !== 'string') {
                    errors.push(`${field} phải là chuỗi`);
                }
                if (rules.min !== undefined && value < rules.min) {
                    errors.push(`${field} phải >= ${rules.min}`);
                }
                if (rules.max !== undefined && value > rules.max) {
                    errors.push(`${field} phải <= ${rules.max}`);
                }
                if (rules.maxLength && typeof value === 'string' && value.length > rules.maxLength) {
                    errors.push(`${field} tối đa ${rules.maxLength} ký tự`);
                }
                if (rules.pattern && typeof value === 'string' && !rules.pattern.test(value)) {
                    errors.push(`${field} không đúng định dạng`);
                }
                if (rules.enum && !rules.enum.includes(value)) {
                    errors.push(`${field} phải là một trong: ${rules.enum.join(', ')}`);
                }
            }
        }
        if (errors.length > 0) {
            return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ', details: errors } });
        }
        next();
    };
}

function sanitizeInput(str) {
    if (typeof str !== 'string') return str;
    return str.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#x27;' }[c]));
}

function generateWebhookSignature(payload, secret) {
    return 'sha256=' + crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}

function verifyWebhookSignature(payload, signature, secret) {
    const expected = generateWebhookSignature(payload, secret);
    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

module.exports = {
    authenticateToken,
    requireRole,
    authenticateApiKey,
    apiRateLimit,
    validateBody,
    sanitizeInput,
    generateWebhookSignature,
    verifyWebhookSignature,
};

const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, '..', 'data', '1lab-pay.db');

let db;

function getDb() {
    if (!db) {
        fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
        db = new DatabaseSync(DB_PATH);
        db.exec('PRAGMA journal_mode = WAL');
        db.exec('PRAGMA foreign_keys = ON');
        db.exec('PRAGMA busy_timeout = 5000');
    }
    return db;
}

function initDatabase() {
    const db = getDb();

    db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT '',
            role TEXT NOT NULL DEFAULT 'admin' CHECK(role IN ('admin','operator','viewer')),
            is_active INTEGER NOT NULL DEFAULT 1,
            two_factor_enabled INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now')),
            last_login_at TEXT
        );

        CREATE TABLE IF NOT EXISTS sessions (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL,
            ip_address TEXT,
            user_agent TEXT,
            expires_at TEXT NOT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

        CREATE TABLE IF NOT EXISTS customers (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            phone TEXT,
            company TEXT,
            plan TEXT NOT NULL DEFAULT 'starter' CHECK(plan IN ('starter','basic','pro','enterprise')),
            status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','trial','inactive','suspended')),
            api_calls_today INTEGER NOT NULL DEFAULT 0,
            api_calls_total INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(email);
        CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status);

        CREATE TABLE IF NOT EXISTS api_keys (
            id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            key_hash TEXT NOT NULL,
            key_prefix TEXT NOT NULL,
            name TEXT NOT NULL DEFAULT 'Default',
            type TEXT NOT NULL DEFAULT 'live' CHECK(type IN ('live','test')),
            is_active INTEGER NOT NULL DEFAULT 1,
            last_used_at TEXT,
            last_used_ip TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
        CREATE INDEX IF NOT EXISTS idx_api_keys_customer ON api_keys(customer_id);

        CREATE TABLE IF NOT EXISTS banks (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id),
            bank_code TEXT NOT NULL,
            bank_name TEXT NOT NULL,
            account_number TEXT NOT NULL,
            account_name TEXT NOT NULL,
            phone TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','error')),
            last_checked_at TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_banks_phone ON banks(phone);
        CREATE INDEX IF NOT EXISTS idx_banks_status ON banks(status);

        CREATE TABLE IF NOT EXISTS orders (
            id TEXT PRIMARY KEY,
            customer_id TEXT REFERENCES customers(id),
            order_code TEXT NOT NULL,
            amount INTEGER NOT NULL,
            phone TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','expired','failed','cancelled')),
            callback_url TEXT,
            expires_at TEXT NOT NULL,
            confirmed_at TEXT,
            transaction_id TEXT,
            metadata TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_code_customer ON orders(order_code, customer_id);
        CREATE INDEX IF NOT EXISTS idx_orders_phone_status ON orders(phone, status);
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
        CREATE INDEX IF NOT EXISTS idx_orders_expires ON orders(expires_at);

        CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            bank_id TEXT REFERENCES banks(id),
            amount INTEGER NOT NULL,
            content TEXT NOT NULL,
            phone TEXT NOT NULL,
            bank_name TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','matched','unmatched','ignored')),
            order_id TEXT REFERENCES orders(id),
            raw_data TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_transactions_phone ON transactions(phone);
        CREATE INDEX IF NOT EXISTS idx_transactions_status ON transactions(status);
        CREATE INDEX IF NOT EXISTS idx_transactions_created ON transactions(created_at);

        CREATE TABLE IF NOT EXISTS webhooks (
            id TEXT PRIMARY KEY,
            customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
            url TEXT NOT NULL,
            secret TEXT NOT NULL,
            events TEXT NOT NULL DEFAULT 'payment.confirmed',
            is_active INTEGER NOT NULL DEFAULT 1,
            max_retries INTEGER NOT NULL DEFAULT 3,
            timeout_ms INTEGER NOT NULL DEFAULT 30000,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_webhooks_customer ON webhooks(customer_id);

        CREATE TABLE IF NOT EXISTS webhook_logs (
            id TEXT PRIMARY KEY,
            webhook_id TEXT NOT NULL REFERENCES webhooks(id),
            order_id TEXT,
            event TEXT NOT NULL,
            url TEXT NOT NULL,
            request_body TEXT,
            response_status INTEGER,
            response_body TEXT,
            response_time_ms INTEGER,
            attempt INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','success','failed')),
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_webhook_logs_webhook ON webhook_logs(webhook_id);

        CREATE TABLE IF NOT EXISTS system_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            level TEXT NOT NULL DEFAULT 'info' CHECK(level IN ('info','success','warning','error')),
            message TEXT NOT NULL,
            source TEXT NOT NULL DEFAULT 'system',
            metadata TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_system_logs_level ON system_logs(level);
        CREATE INDEX IF NOT EXISTS idx_system_logs_created ON system_logs(created_at);

        CREATE TABLE IF NOT EXISTS api_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_id TEXT,
            api_key_id TEXT,
            method TEXT NOT NULL,
            endpoint TEXT NOT NULL,
            status_code INTEGER NOT NULL,
            response_time_ms INTEGER NOT NULL,
            ip_address TEXT,
            user_agent TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_api_logs_customer ON api_logs(customer_id);
        CREATE INDEX IF NOT EXISTS idx_api_logs_created ON api_logs(created_at);

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
    `);

    seedDefaults(db);
    return db;
}

function seedDefaults(db) {
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@1lab.vn';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@1lab2026';

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(adminEmail);
    if (!existing) {
        const hash = bcrypt.hashSync(adminPassword, 12);
        const userId = crypto.randomUUID();
        db.prepare(`INSERT INTO users (id, email, password_hash, name, role) VALUES (?, ?, ?, ?, ?)`).run(
            userId, adminEmail, hash, '1LAB Admin', 'admin'
        );
        log('info', `Admin account created: ${adminEmail}`, 'system');
    }

    const defaults = {
        'auto_confirm': 'true',
        'notify_new_transaction': 'true',
        'allow_partial_match': 'false',
        'detailed_logging': 'true',
        'order_expiry_minutes': '30',
        'scan_interval_seconds': '5',
        'ip_whitelist': '',
        'email_notifications': 'true',
        'telegram_enabled': 'false',
        'telegram_bot_token': '',
        'telegram_chat_id': '',
        'slack_enabled': 'false',
        'slack_webhook_url': '',
        'two_factor_required': 'false',
    };

    const upsert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const [key, value] of Object.entries(defaults)) {
        upsert.run(key, value);
    }

    const customerExists = db.prepare('SELECT id FROM customers LIMIT 1').get();
    if (!customerExists) {
        seedSampleData(db);
    }
}

function seedSampleData(db) {
    const uuid = () => crypto.randomUUID();

    const customers = [
        { name: 'Công ty ABC Tech', email: 'api@abctech.vn', plan: 'enterprise', status: 'active' },
        { name: 'Shop Online XYZ', email: 'payment@shopxyz.com', plan: 'pro', status: 'active' },
        { name: 'Dịch vụ MNO', email: 'admin@mno.vn', plan: 'basic', status: 'active' },
        { name: 'Startup PQR', email: 'dev@pqr.io', plan: 'starter', status: 'trial' },
    ];

    const insertCustomer = db.prepare(`INSERT INTO customers (id, name, email, plan, status) VALUES (?, ?, ?, ?, ?)`);
    const insertApiKey = db.prepare(`INSERT INTO api_keys (id, customer_id, key_hash, key_prefix, name, type) VALUES (?, ?, ?, ?, ?, ?)`);
    const insertWebhook = db.prepare(`INSERT INTO webhooks (id, customer_id, url, secret) VALUES (?, ?, ?, ?)`);

    for (const c of customers) {
        const cid = uuid();
        insertCustomer.run(cid, c.name, c.email, c.plan, c.status);

        const liveKey = `sk_live_1lab_${crypto.randomBytes(24).toString('hex')}`;
        const testKey = `sk_test_1lab_${crypto.randomBytes(24).toString('hex')}`;

        insertApiKey.run(uuid(), cid, hashApiKey(liveKey), liveKey.substring(0, 20), 'Production Key', 'live');
        insertApiKey.run(uuid(), cid, hashApiKey(testKey), testKey.substring(0, 20), 'Test Key', 'test');

        insertWebhook.run(uuid(), cid, 'https://yourdomain.com/webhook/payment', crypto.randomBytes(32).toString('hex'));
    }

    const adminUser = db.prepare('SELECT id FROM users LIMIT 1').get();
    if (adminUser) {
        const banks = [
            { code: 'MB', name: 'MB Bank', account: '0936123456789', owner: 'NGUYEN VAN A', phone: '0936123456', status: 'active' },
            { code: 'VCB', name: 'Vietcombank', account: '0012345678901', owner: 'NGUYEN VAN A', phone: '0936123456', status: 'active' },
            { code: 'TCB', name: 'Techcombank', account: '1903456789012', owner: 'NGUYEN VAN A', phone: '0904567890', status: 'paused' },
        ];
        const insertBank = db.prepare(`INSERT INTO banks (id, user_id, bank_code, bank_name, account_number, account_name, phone, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
        for (const b of banks) {
            insertBank.run(uuid(), adminUser.id, b.code, b.name, b.account, b.owner, b.phone, b.status);
        }
    }

    log('info', 'Sample data seeded successfully', 'system');
}

function hashApiKey(key) {
    return crypto.createHash('sha256').update(key).digest('hex');
}

function log(level, message, source = 'system', metadata = null) {
    try {
        const db = getDb();
        db.prepare('INSERT INTO system_logs (level, message, source, metadata) VALUES (?, ?, ?, ?)').run(
            level, message, source, metadata ? JSON.stringify(metadata) : null
        );
    } catch (e) {
        console.error('Failed to write log:', e.message);
    }
}

function logApiCall(customerId, apiKeyId, method, endpoint, statusCode, responseTimeMs, ip, ua) {
    try {
        const db = getDb();
        db.prepare('INSERT INTO api_logs (customer_id, api_key_id, method, endpoint, status_code, response_time_ms, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
            customerId, apiKeyId, method, endpoint, statusCode, responseTimeMs, ip, ua
        );
    } catch (e) {
        console.error('Failed to write API log:', e.message);
    }
}

module.exports = { getDb, initDatabase, hashApiKey, log, logApiCall };

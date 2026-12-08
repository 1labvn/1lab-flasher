require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { initDatabase, log } = require('./src/database');
const { expireOrders } = require('./src/services/matcher');

const app = express();
const PORT = parseInt(process.env.PORT) || 3000;

// ===== SECURITY HEADERS =====
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net", "cdnjs.cloudflare.com"],
            scriptSrcAttr: ["'unsafe-inline'"],
            styleSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net", "fonts.googleapis.com", "cdnjs.cloudflare.com"],
            fontSrc: ["'self'", "fonts.gstatic.com", "cdn.jsdelivr.net", "cdnjs.cloudflare.com"],
            imgSrc: ["'self'", "data:", "blob:"],
            connectSrc: ["'self'"],
        }
    },
    crossOriginEmbedderPolicy: false,
}));

// ===== CORS =====
const corsOrigins = process.env.CORS_ORIGINS || '*';
app.use(cors({
    origin: corsOrigins === '*' ? true : corsOrigins.split(',').map(s => s.trim()),
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key', 'X-Scanner-Token', 'X-Request-ID'],
    exposedHeaders: ['X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset'],
    credentials: true,
    maxAge: 86400,
}));

// ===== RATE LIMITING =====
const globalLimiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60000,
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: { code: 'RATE_LIMIT', message: 'Quá nhiều request, vui lòng thử lại sau' } },
    keyGenerator: (req) => req.ip,
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { success: false, error: { code: 'TOO_MANY_ATTEMPTS', message: 'Quá nhiều lần đăng nhập thất bại, vui lòng thử lại sau 15 phút' } },
    keyGenerator: (req) => req.ip,
});

app.use('/api/', globalLimiter);
app.use('/api/auth/login', authLimiter);

// ===== BODY PARSING =====
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

// ===== REQUEST ID & LOGGING =====
app.use((req, res, next) => {
    const crypto = require('crypto');
    req.requestId = req.headers['x-request-id'] || crypto.randomUUID();
    res.set('X-Request-ID', req.requestId);
    res.set('X-Powered-By', '1LAB PAY');

    if (process.env.NODE_ENV !== 'production') {
        const start = Date.now();
        res.on('finish', () => {
            const duration = Date.now() - start;
            console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
        });
    }

    next();
});

// ===== IP WHITELIST CHECK FOR API =====
app.use('/api/v1/', (req, res, next) => {
    const { getDb } = require('./src/database');
    const db = getDb();
    const whitelist = db.prepare("SELECT value FROM settings WHERE key = 'ip_whitelist'").get();

    if (whitelist && whitelist.value && whitelist.value.trim() !== '') {
        const allowedIps = whitelist.value.split('\n').map(s => s.trim()).filter(Boolean);
        const clientIp = req.ip || req.connection.remoteAddress;
        const normalizedIp = clientIp.replace('::ffff:', '');

        if (allowedIps.length > 0 && !allowedIps.includes(normalizedIp) && !allowedIps.includes(clientIp)) {
            return res.status(403).json({ success: false, error: { code: 'IP_BLOCKED', message: 'IP không được phép truy cập' } });
        }
    }
    next();
});

// ===== ROUTES =====
const authRoutes = require('./src/routes/auth');
const dashboardRoutes = require('./src/routes/dashboard');
const manageRoutes = require('./src/routes/manage');
const paymentRoutes = require('./src/routes/payment');
const scannerRoutes = require('./src/routes/scanner');

app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/manage', manageRoutes);
app.use('/api/v1', paymentRoutes);
app.use('/api/scanner', scannerRoutes);

// ===== STATIC FILES (Frontend) =====
app.use(express.static(path.join(__dirname, 'public'), {
    etag: true,
    maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
}));

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ===== HEALTH CHECK =====
app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: '1.2.0', uptime: process.uptime() });
});

// ===== 404 HANDLER =====
app.use('/api/*', (req, res) => {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Endpoint không tồn tại' } });
});

// ===== GLOBAL ERROR HANDLER =====
app.use((err, req, res, _next) => {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.message);
    log('error', `${req.method} ${req.originalUrl}: ${err.message}`, 'server');

    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ success: false, error: { code: 'INVALID_JSON', message: 'Body request không phải JSON hợp lệ' } });
    }

    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR', message: 'Lỗi hệ thống nội bộ' } });
});

// ===== INITIALIZE =====
function start() {
    try {
        initDatabase();
        console.log('[DB] Database initialized');

        setInterval(() => {
            try { expireOrders(); } catch (e) { console.error('Expire orders error:', e.message); }
        }, 60000);

        setInterval(() => {
            try {
                const { getDb } = require('./src/database');
                const db = getDb();
                db.prepare("DELETE FROM sessions WHERE datetime(expires_at) < datetime('now')").run();
                db.prepare("DELETE FROM api_logs WHERE datetime(created_at) < datetime('now', '-30 days')").run();
                db.prepare("DELETE FROM system_logs WHERE datetime(created_at) < datetime('now', '-90 days')").run();
            } catch (e) { console.error('Cleanup error:', e.message); }
        }, 3600000);

        app.listen(PORT, () => {
            console.log(`[SERVER] 1LAB PAY running on port ${PORT}`);
            console.log(`[SERVER] Environment: ${process.env.NODE_ENV || 'development'}`);
            log('info', `Server started on port ${PORT}`, 'system');
        });
    } catch (err) {
        console.error('[FATAL] Failed to start:', err);
        process.exit(1);
    }
}

process.on('uncaughtException', (err) => {
    console.error('[FATAL] Uncaught exception:', err);
    log('error', `Uncaught exception: ${err.message}`, 'system');
});

process.on('unhandledRejection', (reason) => {
    console.error('[FATAL] Unhandled rejection:', reason);
    log('error', `Unhandled rejection: ${reason}`, 'system');
});

start();

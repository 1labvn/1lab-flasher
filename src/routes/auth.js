const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { getDb, log } = require('../database');
const { authenticateToken, validateBody } = require('../middleware');

const router = express.Router();

router.post('/login', validateBody({
    email: { required: true, type: 'string', maxLength: 255 },
    password: { required: true, type: 'string', maxLength: 128 },
}), (req, res) => {
    const { email, password } = req.body;
    const db = getDb();

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        log('warning', `Failed login attempt for ${email}`, 'auth', { ip: req.ip });
        return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Email hoặc mật khẩu không đúng' } });
    }

    if (!user.is_active) {
        return res.status(403).json({ success: false, error: { code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị vô hiệu hóa' } });
    }

    const token = jwt.sign({ userId: user.id, role: user.role }, process.env.JWT_SECRET || 'dev-secret', {
        expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    });

    const sessionId = crypto.randomUUID();
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    db.prepare('INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(
        sessionId, user.id, tokenHash, req.ip, req.headers['user-agent'] || '', expiresAt
    );

    db.prepare(`UPDATE users SET last_login_at = datetime('now') WHERE id = ?`).run(user.id);
    log('info', `User ${email} logged in`, 'auth', { ip: req.ip });

    res.json({
        success: true,
        data: {
            token,
            user: { id: user.id, email: user.email, name: user.name, role: user.role },
            expires_at: expiresAt,
        }
    });
});

router.post('/logout', authenticateToken, (req, res) => {
    const db = getDb();
    const authHeader = req.headers['authorization'];
    const token = authHeader.slice(7);
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.json({ success: true, message: 'Đăng xuất thành công' });
});

router.get('/me', authenticateToken, (req, res) => {
    res.json({ success: true, data: req.user });
});

router.put('/password', authenticateToken, validateBody({
    current_password: { required: true, type: 'string' },
    new_password: { required: true, type: 'string', maxLength: 128 },
}), (req, res) => {
    const { current_password, new_password } = req.body;
    const db = getDb();

    const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
    if (!bcrypt.compareSync(current_password, user.password_hash)) {
        return res.status(400).json({ success: false, error: { code: 'WRONG_PASSWORD', message: 'Mật khẩu hiện tại không đúng' } });
    }

    if (new_password.length < 8) {
        return res.status(400).json({ success: false, error: { code: 'WEAK_PASSWORD', message: 'Mật khẩu mới phải có ít nhất 8 ký tự' } });
    }

    const hash = bcrypt.hashSync(new_password, 12);
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(hash, req.user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(req.user.id);
    log('info', `User ${req.user.email} changed password`, 'auth');

    res.json({ success: true, message: 'Đổi mật khẩu thành công. Vui lòng đăng nhập lại.' });
});

module.exports = router;

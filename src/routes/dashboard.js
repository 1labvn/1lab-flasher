const express = require('express');
const { getDb } = require('../database');
const { authenticateToken } = require('../middleware');

const router = express.Router();
router.use(authenticateToken);

router.get('/stats', (req, res) => {
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];

    const todayTx = db.prepare(`SELECT COUNT(*) as count FROM transactions WHERE date(created_at) = ?`).get(today);
    const confirmed = db.prepare(`SELECT COUNT(*) as count FROM transactions WHERE date(created_at) = ? AND status = 'matched'`).get(today);
    const pending = db.prepare(`SELECT COUNT(*) as count FROM transactions WHERE status = 'pending'`).get();
    const failed = db.prepare(`SELECT COUNT(*) as count FROM transactions WHERE date(created_at) = ? AND status = 'unmatched'`).get(today);
    const todayRevenue = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE date(created_at) = ? AND status = 'matched'`).get(today);

    const yesterday = new Date(Date.now() - 86400000).toISOString().split('T')[0];
    const yesterdayTx = db.prepare(`SELECT COUNT(*) as count FROM transactions WHERE date(created_at) = ?`).get(yesterday);
    const yesterdayRevenue = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE date(created_at) = ? AND status = 'matched'`).get(yesterday);

    const txChange = yesterdayTx.count > 0 ? Math.round((todayTx.count - yesterdayTx.count) / yesterdayTx.count * 100) : 0;
    const revChange = yesterdayRevenue.total > 0 ? Math.round((todayRevenue.total - yesterdayRevenue.total) / yesterdayRevenue.total * 100) : 0;

    res.json({
        success: true,
        data: {
            transactions_today: todayTx.count,
            confirmed_today: confirmed.count,
            pending: pending.count,
            failed_today: failed.count,
            revenue_today: todayRevenue.total,
            transaction_change: txChange,
            revenue_change: revChange,
        }
    });
});

router.get('/revenue-chart', (req, res) => {
    const db = getDb();
    const days = parseInt(req.query.days) || 7;
    const data = [];

    for (let i = days - 1; i >= 0; i--) {
        const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
        const row = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM transactions WHERE date(created_at) = ? AND status = 'matched'`).get(date);
        data.push({ date, revenue: row.total });
    }

    const totalRevenue = data.reduce((sum, d) => sum + d.revenue, 0);
    res.json({ success: true, data: { chart: data, total_revenue: totalRevenue } });
});

router.get('/recent-transactions', (req, res) => {
    const db = getDb();
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    const transactions = db.prepare(`
        SELECT t.*, o.order_code
        FROM transactions t
        LEFT JOIN orders o ON t.order_id = o.id
        ORDER BY t.created_at DESC
        LIMIT ?
    `).all(limit);

    res.json({ success: true, data: transactions });
});

router.get('/api-stats', (req, res) => {
    const db = getDb();
    const today = new Date().toISOString().split('T')[0];

    const callsToday = db.prepare(`SELECT COUNT(*) as count FROM api_logs WHERE date(created_at) = ?`).get(today);
    const avgResponse = db.prepare(`SELECT COALESCE(AVG(response_time_ms), 0) as avg FROM api_logs WHERE date(created_at) = ?`).get(today);
    const successRate = db.prepare(`SELECT COUNT(*) as total, SUM(CASE WHEN status_code < 400 THEN 1 ELSE 0 END) as success FROM api_logs WHERE date(created_at) = ?`).get(today);

    const rate = successRate.total > 0 ? Math.round(successRate.success / successRate.total * 1000) / 10 : 100;

    res.json({
        success: true,
        data: {
            calls_today: callsToday.count,
            avg_response_ms: Math.round(avgResponse.avg),
            success_rate: rate,
        }
    });
});

module.exports = router;

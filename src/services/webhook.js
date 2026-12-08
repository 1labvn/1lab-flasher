const crypto = require('crypto');
const { getDb, log } = require('../database');

function generateSignature(payload, secret) {
    return 'sha256=' + crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}

async function sendWebhook(orderId, url, secret, payload, timeoutMs = 30000, maxRetries = 3) {
    const db = getDb();

    const webhookRecord = db.prepare('SELECT id FROM webhooks WHERE url = ? LIMIT 1').get(url);
    const webhookId = webhookRecord ? webhookRecord.id : null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const logId = crypto.randomUUID();
        const signature = generateSignature(payload, secret);
        const startTime = Date.now();

        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);

            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Webhook-Signature': signature,
                    'X-Webhook-Event': payload.event,
                    'X-Webhook-Timestamp': new Date().toISOString(),
                    'User-Agent': '1LAB-PAY-Webhook/1.0',
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });

            clearTimeout(timer);
            const responseTime = Date.now() - startTime;
            let responseBody = '';
            try { responseBody = await response.text(); } catch {}

            if (webhookId) {
                db.prepare(`INSERT INTO webhook_logs (id, webhook_id, order_id, event, url, request_body, response_status, response_body, response_time_ms, attempt, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
                    logId, webhookId, orderId, payload.event, url, JSON.stringify(payload),
                    response.status, responseBody.substring(0, 1000), responseTime, attempt,
                    response.ok ? 'success' : 'failed'
                );
            }

            if (response.ok) {
                log('info', `Webhook callback gửi thành công tới ${url}`, 'webhook');
                return { success: true, status: response.status, attempt };
            }

            log('warning', `Webhook callback thất bại (attempt ${attempt}/${maxRetries}): HTTP ${response.status} - ${url}`, 'webhook');

        } catch (err) {
            const responseTime = Date.now() - startTime;
            const errorMsg = err.name === 'AbortError' ? `timeout sau ${timeoutMs}ms` : err.message;

            if (webhookId) {
                db.prepare(`INSERT INTO webhook_logs (id, webhook_id, order_id, event, url, request_body, response_time_ms, attempt, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'failed')`).run(
                    logId, webhookId, orderId, payload.event, url, JSON.stringify(payload), responseTime, attempt
                );
            }

            log('error', `Webhook callback thất bại: ${errorMsg} - ${url}`, 'webhook');
        }

        if (attempt < maxRetries) {
            await new Promise(r => setTimeout(r, Math.pow(2, attempt) * 1000));
        }
    }

    return { success: false, message: `Failed after ${maxRetries} attempts` };
}

module.exports = { sendWebhook, generateSignature };

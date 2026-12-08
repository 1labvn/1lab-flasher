const API = {
    token: localStorage.getItem('1lab_token'),
    baseUrl: '',

    async request(method, endpoint, body = null) {
        const headers = { 'Content-Type': 'application/json' };
        if (this.token) headers['Authorization'] = `Bearer ${this.token}`;

        const opts = { method, headers };
        if (body) opts.body = JSON.stringify(body);

        const res = await fetch(`${this.baseUrl}${endpoint}`, opts);
        const data = await res.json();

        if (res.status === 401 && endpoint !== '/api/auth/login') {
            this.token = null;
            localStorage.removeItem('1lab_token');
            App.showLogin();
            throw new Error('Session expired');
        }

        if (!res.ok) throw new Error(data.error?.message || 'Request failed');
        return data;
    },

    get(url) { return this.request('GET', url); },
    post(url, body) { return this.request('POST', url, body); },
    put(url, body) { return this.request('PUT', url, body); },
    del(url) { return this.request('DELETE', url); },

    setToken(token) {
        this.token = token;
        localStorage.setItem('1lab_token', token);
    },

    clearToken() {
        this.token = null;
        localStorage.removeItem('1lab_token');
        localStorage.removeItem('1lab_user');
    }
};

const App = {
    currentPage: 'dashboard',
    user: null,

    async init() {
        if (API.token) {
            try {
                const res = await API.get('/api/auth/me');
                this.user = res.data;
                localStorage.setItem('1lab_user', JSON.stringify(this.user));
                this.showApp();
            } catch {
                this.showLogin();
            }
        } else {
            this.showLogin();
        }
    },

    showLogin() {
        document.body.innerHTML = `
        <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--bg);padding:20px">
            <div style="width:420px;max-width:100%">
                <div style="text-align:center;margin-bottom:32px">
                    <div style="display:inline-flex;align-items:center;gap:12px;margin-bottom:8px">
                        <div style="width:48px;height:48px;background:linear-gradient(135deg,var(--primary),var(--primary-dark));border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;color:#fff">1L</div>
                        <span style="font-size:28px;font-weight:800;color:var(--text-primary)">1LAB <span style="color:var(--primary)">PAY</span></span>
                    </div>
                    <p style="font-size:14px;color:var(--text-secondary)">Hệ thống xác nhận thanh toán tự động</p>
                </div>
                <div class="card" style="padding:32px">
                    <h2 style="font-size:18px;font-weight:700;margin-bottom:24px;text-align:center">Đăng nhập</h2>
                    <div id="login-error" style="display:none;padding:10px 14px;background:var(--error-bg);color:var(--error);border-radius:8px;font-size:13px;margin-bottom:16px;border:1px solid rgba(239,68,68,0.2)"></div>
                    <form id="login-form">
                        <div class="form-group">
                            <label class="form-label"><i class="ri-mail-line" style="margin-right:4px"></i> Email</label>
                            <input type="email" class="form-input" id="login-email" required placeholder="admin@1lab.vn" autocomplete="email">
                        </div>
                        <div class="form-group">
                            <label class="form-label"><i class="ri-lock-line" style="margin-right:4px"></i> Mật khẩu</label>
                            <input type="password" class="form-input" id="login-password" required placeholder="Nhập mật khẩu" autocomplete="current-password">
                        </div>
                        <button type="submit" class="btn btn-primary" id="login-btn" style="width:100%;padding:12px;font-size:14px;margin-top:8px">
                            <i class="ri-login-box-line"></i> Đăng nhập
                        </button>
                    </form>
                    <p style="text-align:center;margin-top:20px;font-size:12px;color:var(--text-muted)">
                        <i class="ri-shield-check-line"></i> Kết nối được mã hóa SSL/TLS
                    </p>
                </div>
            </div>
        </div>`;

        document.getElementById('login-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('login-btn');
            const errDiv = document.getElementById('login-error');
            btn.disabled = true;
            btn.innerHTML = '<i class="ri-loader-4-line" style="animation:spin 1s linear infinite"></i> Đang xác thực...';
            errDiv.style.display = 'none';

            try {
                const email = document.getElementById('login-email').value;
                const password = document.getElementById('login-password').value;
                const res = await API.post('/api/auth/login', { email, password });
                API.setToken(res.data.token);
                App.user = res.data.user;
                localStorage.setItem('1lab_user', JSON.stringify(App.user));
                App.showApp();
            } catch (err) {
                errDiv.textContent = err.message || 'Đăng nhập thất bại';
                errDiv.style.display = 'block';
                btn.disabled = false;
                btn.innerHTML = '<i class="ri-login-box-line"></i> Đăng nhập';
            }
        });
    },

    showApp() {
        document.body.innerHTML = `
        <div class="app-layout">
            <div class="sidebar-overlay" id="sidebar-overlay"></div>
            <aside class="sidebar" id="sidebar"></aside>
            <main class="main-content">
                <header class="top-bar" id="top-bar"></header>
                <div class="page-content" id="page-content"></div>
            </main>
        </div>`;
        this.renderSidebar();
        this.renderTopBar();
        this.navigateTo('dashboard');
        this.bindEvents();
    },

    toggleSidebar() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        sidebar.classList.toggle('open');
        overlay.classList.toggle('open');
    },

    closeSidebar() {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebar-overlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('open');
    },

    bindEvents() {
        document.addEventListener('click', (e) => {
            if (e.target.closest('.sidebar-overlay')) {
                this.closeSidebar();
                return;
            }
            if (e.target.closest('#menu-toggle-btn')) {
                this.toggleSidebar();
                return;
            }
            const navItem = e.target.closest('.nav-item');
            if (navItem) {
                const page = navItem.dataset.page;
                if (page) {
                    this.closeSidebar();
                    this.navigateTo(page);
                }
            }
            const copyBtn = e.target.closest('[data-copy]');
            if (copyBtn) {
                navigator.clipboard.writeText(copyBtn.dataset.copy).then(() => this.showToast('Đã copy!', 'success'));
            }
            if (e.target.closest('#logout-btn')) {
                API.post('/api/auth/logout').catch(() => {});
                API.clearToken();
                this.showLogin();
            }
        });
    },

    async navigateTo(page) {
        this.currentPage = page;
        document.querySelectorAll('.nav-item').forEach(item => item.classList.toggle('active', item.dataset.page === page));
        const pageContent = document.getElementById('page-content');

        const titles = {
            dashboard: ['Tổng quan hệ thống', 'Nhận diện chuyển khoản tự động qua biến động số dư bằng số điện thoại'],
            transactions: ['Giao dịch', 'Quản lý tất cả giao dịch chuyển khoản được nhận diện'],
            orders: ['Đơn hàng', 'Quản lý đơn hàng và trạng thái xác nhận thanh toán'],
            banks: ['Ngân hàng & SĐT', 'Quản lý tài khoản ngân hàng và số điện thoại theo dõi'],
            webhook: ['Webhook / API', 'Tài liệu API và cấu hình Webhook callback'],
            customers: ['Khách hàng', 'Quản lý khách hàng sử dụng dịch vụ API thanh toán'],
            packages: ['Gói & Sản phẩm', 'Quản lý gói dịch vụ và sản phẩm cung cấp'],
            settings: ['Cấu hình', 'Cài đặt hệ thống và tùy chỉnh'],
            logs: ['Nhật ký hệ thống', 'Theo dõi hoạt động và sự kiện hệ thống']
        };
        const [title, desc] = titles[page] || ['', ''];
        document.getElementById('page-title').textContent = title;
        document.getElementById('page-desc').textContent = desc;

        pageContent.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;padding:60px;color:var(--text-muted)"><i class="ri-loader-4-line" style="font-size:24px;animation:spin 1s linear infinite;margin-right:10px"></i> Đang tải...</div>';

        try {
            const pages = {
                dashboard: () => this.renderDashboard(),
                transactions: () => this.renderTransactions(),
                orders: () => this.renderOrders(),
                banks: () => this.renderBanks(),
                webhook: () => this.renderWebhook(),
                customers: () => this.renderCustomers(),
                packages: () => this.renderPackages(),
                settings: () => this.renderSettings(),
                logs: () => this.renderLogs(),
            };
            if (pages[page]) await pages[page]();
        } catch (err) {
            pageContent.innerHTML = `<div class="empty-state"><i class="ri-error-warning-line"></i><h4>Lỗi tải trang</h4><p>${err.message}</p><button class="btn btn-primary" onclick="App.navigateTo('${page}')"><i class="ri-refresh-line"></i> Thử lại</button></div>`;
        }
    },

    renderSidebar() {
        document.getElementById('sidebar').innerHTML = `
            <div class="sidebar-logo">
                <div class="logo-icon">1L</div>
                <div class="logo-text">
                    <div class="brand">1LAB <span>PAY</span></div>
                    <div class="tagline">Xác nhận thanh toán tự động</div>
                </div>
            </div>
            <nav class="sidebar-nav">
                <div class="nav-item active" data-page="dashboard"><i class="ri-dashboard-3-line"></i> Tổng quan</div>
                <div class="nav-item" data-page="transactions"><i class="ri-exchange-dollar-line"></i> Giao dịch</div>
                <div class="nav-item" data-page="orders"><i class="ri-file-list-3-line"></i> Đơn hàng</div>
                <div class="nav-item" data-page="banks"><i class="ri-bank-line"></i> Ngân hàng & SĐT</div>
                <div class="nav-item" data-page="webhook"><i class="ri-code-s-slash-line"></i> Webhook / API</div>
                <div class="nav-item" data-page="customers"><i class="ri-group-line"></i> Khách hàng</div>
                <div class="nav-item" data-page="packages"><i class="ri-gift-line"></i> Gói & Sản phẩm</div>
                <div class="nav-item" data-page="settings"><i class="ri-settings-3-line"></i> Cấu hình</div>
                <div class="nav-item" data-page="logs"><i class="ri-terminal-box-line"></i> Nhật ký hệ thống</div>
            </nav>
            <div class="sidebar-footer">
                <div class="status-dot"></div>
                <span class="status-text">API Online</span>
                <span class="version">v1.2.0</span>
            </div>`;
    },

    renderTopBar() {
        const name = this.user?.name || 'Admin';
        document.getElementById('top-bar').innerHTML = `
            <div class="top-bar-left">
                <button class="menu-toggle" id="menu-toggle-btn"><i class="ri-menu-line"></i></button>
                <div>
                    <h1 id="page-title">Tổng quan hệ thống</h1>
                    <p id="page-desc">Nhận diện chuyển khoản tự động qua biến động số dư bằng số điện thoại</p>
                </div>
            </div>
            <div class="top-bar-right">
                <div class="system-status"><div class="dot"></div><span class="status-label"> Hệ thống đang hoạt động</span></div>
                <button class="notification-btn"><i class="ri-notification-3-line"></i><span class="notif-badge"></span></button>
                <div class="user-menu">
                    <div class="user-avatar">${name.charAt(0).toUpperCase()}</div>
                    <div class="user-info"><div class="user-name">${name}</div></div>
                    <i class="ri-arrow-down-s-line"></i>
                </div>
                <button class="btn btn-ghost" id="logout-btn" title="Đăng xuất"><i class="ri-logout-box-r-line"></i></button>
            </div>`;
    },

    fmt(n) { return new Intl.NumberFormat('vi-VN').format(n); },

    async renderDashboard() {
        const [stats, chart, recent, apiStats] = await Promise.all([
            API.get('/api/dashboard/stats').catch(() => ({ data: { transactions_today: 0, confirmed_today: 0, pending: 0, failed_today: 0, revenue_today: 0, transaction_change: 0, revenue_change: 0 } })),
            API.get('/api/dashboard/revenue-chart').catch(() => ({ data: { chart: [], total_revenue: 0 } })),
            API.get('/api/dashboard/recent-transactions?limit=5').catch(() => ({ data: [] })),
            API.get('/api/dashboard/api-stats').catch(() => ({ data: { calls_today: 0, avg_response_ms: 0, success_rate: 100 } })),
        ]);
        const s = stats.data, c = chart.data, a = apiStats.data;
        const banks = await API.get('/api/manage/banks').catch(() => ({ data: [] }));

        const changeBadge = (v) => v >= 0 ? `<div class="stat-change up"><i class="ri-arrow-up-line"></i> +${v}%</div>` : `<div class="stat-change down"><i class="ri-arrow-down-line"></i> ${v}%</div>`;

        const statusIcon = (st) => {
            if (st === 'matched') return '<i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>';
            if (st === 'pending') return '<i class="ri-time-fill" style="color:var(--warning);margin-right:6px"></i>';
            return '<i class="ri-close-circle-fill" style="color:var(--error);margin-right:6px"></i>';
        };
        const statusLabel = (st) => {
            if (st === 'matched') return '<span class="status-dot green"></span> Đã xác nhận';
            if (st === 'pending') return '<span class="status-dot orange"></span> Chờ xử lý';
            return '<span class="status-dot red"></span> Thất bại';
        };
        const bankBadge = (st) => st === 'active' ? '<span class="badge badge-success">Đang theo dõi</span>' : '<span class="badge badge-outline">Tạm dừng</span>';
        const bankClass = (code) => ({ MB: 'mb', VCB: 'vcb', TCB: 'tcb', ACB: 'acb', BIDV: 'bidv', VP: 'vp', TP: 'tp' }[code] || 'mb');

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="stats-row">
                <div class="stat-card"><div class="stat-icon blue"><i class="ri-exchange-dollar-line"></i></div><div class="stat-info"><div class="stat-label">Giao dịch hôm nay</div><div class="stat-value">${s.transactions_today}</div>${changeBadge(s.transaction_change)}</div></div>
                <div class="stat-card"><div class="stat-icon green"><i class="ri-checkbox-circle-line"></i></div><div class="stat-info"><div class="stat-label">Đã xác nhận</div><div class="stat-value">${s.confirmed_today}</div></div></div>
                <div class="stat-card"><div class="stat-icon orange"><i class="ri-time-line"></i></div><div class="stat-info"><div class="stat-label">Chờ xử lý</div><div class="stat-value">${s.pending}</div></div></div>
                <div class="stat-card"><div class="stat-icon red"><i class="ri-close-circle-line"></i></div><div class="stat-info"><div class="stat-label">Thất bại / Không khớp</div><div class="stat-value">${s.failed_today}</div></div></div>
                <div class="stat-card highlight"><div class="stat-icon"><i class="ri-money-dollar-circle-line"></i></div><div class="stat-info"><div class="stat-label">Tổng tiền hôm nay</div><div class="stat-value">${this.fmt(s.revenue_today)} đ</div>${changeBadge(s.revenue_change)}</div></div>
            </div>
            <div class="grid-7-5">
                <div class="card">
                    <div class="card-header"><h3><i class="ri-bar-chart-box-line"></i> Doanh thu 7 ngày gần nhất</h3><div class="header-right"><div class="revenue-header"><span class="revenue-amount">Doanh thu: <strong>${this.fmt(c.total_revenue)} đ</strong></span></div></div></div>
                    <div class="card-body"><div class="chart-container"><canvas id="revenueChart"></canvas></div></div>
                </div>
                <div class="card">
                    <div class="card-header"><h3><i class="ri-bank-line"></i> Kết nối ngân hàng</h3><button class="btn btn-primary btn-sm"><i class="ri-add-line"></i> Thêm</button></div>
                    <div class="card-body"><div class="bank-list">
                        ${(banks.data || []).map(b => `<div class="bank-item"><div class="bank-logo ${bankClass(b.bank_code)}">${b.bank_code}</div><div class="bank-info"><div class="bank-name">${b.bank_name}</div><div class="bank-phone">SĐT: ${b.phone}</div></div><div class="bank-actions">${bankBadge(b.status)}<button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button></div></div>`).join('') || '<div class="empty-state" style="padding:20px"><p>Chưa có ngân hàng</p></div>'}
                    </div></div>
                </div>
            </div>
            <div class="grid-7-5">
                <div class="card">
                    <div class="card-header"><h3><i class="ri-list-unordered"></i> Giao dịch gần nhất</h3><button class="btn btn-link" onclick="App.navigateTo('transactions')">Xem tất cả <i class="ri-arrow-right-line"></i></button></div>
                    <div class="table-wrapper"><table><thead><tr><th>Thời gian</th><th>Số tiền</th><th>Nội dung</th><th>SĐT</th><th>Trạng thái</th><th>Đơn hàng</th></tr></thead><tbody>
                        ${(recent.data || []).map(t => `<tr><td>${statusIcon(t.status)}${new Date(t.created_at).toLocaleString('vi-VN', {month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})}</td><td class="amount">${this.fmt(t.amount)} đ</td><td>${t.content}</td><td>${t.phone}</td><td>${statusLabel(t.status)}</td><td>${t.order_code ? `<span class="order-link">#${t.order_code}</span>` : '—'}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:30px">Chưa có giao dịch</td></tr>'}
                    </tbody></table></div>
                </div>
                <div class="card">
                    <div class="card-header"><h3><i class="ri-code-s-slash-line"></i> Thông tin API</h3><span class="badge badge-success"><i class="ri-checkbox-circle-fill"></i> Đang hoạt động</span></div>
                    <div class="card-body">
                        <div class="api-info-list">
                            <div class="api-info-item"><span class="api-label"><i class="ri-link"></i> Base URL</span><span class="api-value">https://api.1lab.vn/pay</span><div class="api-actions"><button class="btn-icon" data-copy="https://api.1lab.vn/pay"><i class="ri-file-copy-line"></i></button></div></div>
                            <div class="api-info-item"><span class="api-label"><i class="ri-key-2-line"></i> API Key</span><span class="api-value">••••••••••••••••••••</span><div class="api-actions"><button class="btn-icon"><i class="ri-eye-line"></i></button></div></div>
                            <div class="api-info-item"><span class="api-label"><i class="ri-webhook-line"></i> Webhook</span><span class="api-value">https://yourdomain.com/webhook</span></div>
                        </div>
                        <div class="api-stats">
                            <div class="api-stat"><div class="api-stat-icon"><i class="ri-flashlight-line"></i></div><div class="api-stat-value">${this.fmt(a.calls_today)}</div><div class="api-stat-label">Lượt gọi hôm nay</div></div>
                            <div class="api-stat"><div class="api-stat-icon"><i class="ri-speed-line"></i></div><div class="api-stat-value">${a.avg_response_ms} ms</div><div class="api-stat-label">Thời gian phản hồi</div></div>
                            <div class="api-stat"><div class="api-stat-icon"><i class="ri-shield-check-line"></i></div><div class="api-stat-value">${a.success_rate}%</div><div class="api-stat-label">Tỷ lệ thành công</div></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;

        if (c.chart && c.chart.length > 0) {
            const ctx = document.getElementById('revenueChart');
            if (ctx) new Chart(ctx, {
                type: 'bar',
                data: { labels: c.chart.map(d => d.date.substring(5)), datasets: [{ data: c.chart.map(d => d.revenue), backgroundColor: '#f97316', borderRadius: 6, borderSkipped: false, barPercentage: 0.6 }] },
                options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1e293b', cornerRadius: 8, callbacks: { label: (ctx) => App.fmt(ctx.raw) + ' đ' } } }, scales: { x: { grid: { display: false }, ticks: { font: { size: 12 }, color: '#94a3b8' } }, y: { beginAtZero: true, suggestedMax: 1000000, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 11 }, color: '#94a3b8', callback: v => v >= 1e6 ? (v / 1e6) + 'M' : v >= 1e3 ? (v / 1e3) + 'K' : v } } } }
            });
        }
    },

    async renderTransactions() {
        const data = await API.get('/api/manage/transactions?limit=20');
        const rows = data.data || [];
        const pg = data.pagination || {};
        const statusIcon = (st) => st === 'matched' ? '<i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>' : st === 'pending' ? '<i class="ri-time-fill" style="color:var(--warning);margin-right:6px"></i>' : '<i class="ri-close-circle-fill" style="color:var(--error);margin-right:6px"></i>';
        const statusLabel = (st) => st === 'matched' ? '<span class="status-dot green"></span> Đã xác nhận' : st === 'pending' ? '<span class="status-dot orange"></span> Chờ xử lý' : '<span class="status-dot red"></span> Không khớp';

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input"><i class="ri-search-line"></i><input type="text" placeholder="Tìm theo nội dung, SĐT, mã đơn hàng..." id="tx-search"></div>
                <select id="tx-status"><option value="">Tất cả trạng thái</option><option value="matched">Đã xác nhận</option><option value="pending">Chờ xử lý</option><option value="unmatched">Không khớp</option></select>
                <input type="date" class="date-input" id="tx-date">
                <button class="btn btn-outline" onclick="App.renderTransactions()"><i class="ri-refresh-line"></i> Lọc</button>
            </div>
            <div class="card"><div class="table-wrapper"><table><thead><tr><th>Thời gian</th><th>Số tiền</th><th>Nội dung biến động</th><th>Số điện thoại</th><th>Ngân hàng</th><th>Trạng thái</th><th>Đơn hàng</th></tr></thead><tbody>
                ${rows.map(t => `<tr><td>${statusIcon(t.status)}${new Date(t.created_at).toLocaleString('vi-VN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})}</td><td class="amount">${this.fmt(t.amount)} đ</td><td>${t.content}</td><td>${t.phone}</td><td>${t.bank_name}</td><td>${statusLabel(t.status)}</td><td>${t.order_code ? `<span class="order-link">#${t.order_code}</span>` : '—'}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--text-muted)">Chưa có giao dịch</td></tr>'}
            </tbody></table></div>
            <div class="pagination"><div class="page-info">Hiển thị ${rows.length} / ${pg.total || 0} giao dịch</div></div>
            </div>
        </div>`;
    },

    async renderOrders() {
        const data = await API.get('/api/manage/orders?limit=20');
        const rows = data.data || [];
        const pg = data.pagination || {};
        const statusBadge = (st) => ({ confirmed: '<span class="badge badge-success">Đã thanh toán</span>', pending: '<span class="badge badge-warning">Chờ thanh toán</span>', expired: '<span class="badge badge-outline">Hết hạn</span>', cancelled: '<span class="badge badge-outline">Đã hủy</span>', failed: '<span class="badge badge-error">Thất bại</span>' }[st] || st);

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input"><i class="ri-search-line"></i><input type="text" placeholder="Tìm theo mã đơn, SĐT..."></div>
                <select><option value="">Tất cả trạng thái</option><option>confirmed</option><option>pending</option><option>expired</option></select>
            </div>
            <div class="card"><div class="table-wrapper"><table><thead><tr><th>Mã đơn</th><th>Khách hàng</th><th>SĐT</th><th>Số tiền</th><th>Trạng thái</th><th>Thời gian</th><th>Hết hạn</th></tr></thead><tbody>
                ${rows.map(o => `<tr><td><span class="order-link">#${o.order_code}</span></td><td>${o.customer_name||'—'}</td><td>${o.phone}</td><td class="amount">${this.fmt(o.amount)} đ</td><td>${statusBadge(o.status)}</td><td>${new Date(o.created_at).toLocaleString('vi-VN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</td><td>${new Date(o.expires_at).toLocaleString('vi-VN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}</td></tr>`).join('') || '<tr><td colspan="7" style="text-align:center;padding:40px;color:var(--text-muted)">Chưa có đơn hàng</td></tr>'}
            </tbody></table></div>
            <div class="pagination"><div class="page-info">Hiển thị ${rows.length} / ${pg.total || 0} đơn hàng</div></div>
            </div>
        </div>`;
    },

    async renderBanks() {
        const banks = await API.get('/api/manage/banks');
        const rows = banks.data || [];
        const bankClass = (code) => ({ MB: 'mb', VCB: 'vcb', TCB: 'tcb', ACB: 'acb', BIDV: 'bidv', VP: 'vp', TP: 'tp' }[code] || 'mb');
        const statusBadge = (st) => st === 'active' ? '<span class="badge badge-success">Đang theo dõi</span>' : '<span class="badge badge-outline">Tạm dừng</span>';

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="filter-bar"><button class="btn btn-primary" onclick="App.showAddBankModal()"><i class="ri-add-line"></i> Thêm ngân hàng</button></div>
            <div class="card"><div class="card-header"><h3><i class="ri-bank-line"></i> Tài khoản ngân hàng</h3></div><div class="card-body"><div class="bank-list">
                ${rows.map(b => `<div class="bank-item"><div class="bank-logo ${bankClass(b.bank_code)}">${b.bank_code}</div><div class="bank-info"><div class="bank-name">${b.bank_name}</div><div class="bank-phone">STK: ${b.account_number} | Chủ TK: ${b.account_name}</div><div class="bank-phone">SĐT: ${b.phone}</div></div><div class="bank-actions">${statusBadge(b.status)}<button class="btn btn-sm btn-outline" onclick="App.toggleBank('${b.id}','${b.status === 'active' ? 'paused' : 'active'}')">${b.status === 'active' ? 'Tạm dừng' : 'Kích hoạt'}</button></div></div>`).join('') || '<div class="empty-state" style="padding:40px"><i class="ri-bank-line"></i><h4>Chưa có ngân hàng</h4><p>Thêm tài khoản ngân hàng để bắt đầu theo dõi biến động</p></div>'}
            </div></div></div>
        </div>`;
    },

    async toggleBank(id, status) {
        await API.put(`/api/manage/banks/${id}`, { status });
        this.showToast(status === 'active' ? 'Đã kích hoạt' : 'Đã tạm dừng', 'success');
        this.renderBanks();
    },

    showAddBankModal() {
        const overlay = document.createElement('div');
        overlay.className = 'modal-overlay active';
        overlay.innerHTML = `<div class="modal"><div class="modal-header"><h3>Thêm ngân hàng</h3><button class="btn-icon" onclick="this.closest('.modal-overlay').remove()"><i class="ri-close-line"></i></button></div><div class="modal-body">
            <div class="form-group"><label class="form-label">Mã ngân hàng</label><input class="form-input" id="add-bank-code" placeholder="VD: MB, VCB, TCB"></div>
            <div class="form-group"><label class="form-label">Tên ngân hàng</label><input class="form-input" id="add-bank-name" placeholder="VD: MB Bank"></div>
            <div class="form-group"><label class="form-label">Số tài khoản</label><input class="form-input" id="add-bank-account" placeholder="Nhập số tài khoản"></div>
            <div class="form-group"><label class="form-label">Chủ tài khoản</label><input class="form-input" id="add-bank-owner" placeholder="Nhập tên chủ tài khoản"></div>
            <div class="form-group"><label class="form-label">Số điện thoại</label><input class="form-input" id="add-bank-phone" placeholder="0xxxxxxxxx"></div>
        </div><div class="modal-footer"><button class="btn btn-outline" onclick="this.closest('.modal-overlay').remove()">Hủy</button><button class="btn btn-primary" onclick="App.addBank()">Thêm ngân hàng</button></div></div>`;
        document.body.appendChild(overlay);
    },

    async addBank() {
        try {
            await API.post('/api/manage/banks', {
                bank_code: document.getElementById('add-bank-code').value,
                bank_name: document.getElementById('add-bank-name').value,
                account_number: document.getElementById('add-bank-account').value,
                account_name: document.getElementById('add-bank-owner').value,
                phone: document.getElementById('add-bank-phone').value,
            });
            document.querySelector('.modal-overlay').remove();
            this.showToast('Thêm ngân hàng thành công', 'success');
            this.renderBanks();
        } catch (err) { this.showToast(err.message, 'error'); }
    },

    renderWebhook() {
        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="tabs">
                <button class="tab-btn active" onclick="App.switchTab(this,'tab-api')">Tài liệu API</button>
                <button class="tab-btn" onclick="App.switchTab(this,'tab-webhook')">Webhook</button>
                <button class="tab-btn" onclick="App.switchTab(this,'tab-keys')">API Keys</button>
            </div>
            <div id="tab-api" class="tab-content">
                <div class="grid-2">
                    <div class="card"><div class="card-header"><h3><i class="ri-book-open-line"></i> Tạo đơn hàng</h3><span class="badge badge-info">POST</span></div><div class="card-body">
                        <div class="api-info-item" style="margin-bottom:12px"><span class="api-label">Endpoint</span><span class="api-value">/api/v1/orders</span></div>
                        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Tạo đơn hàng mới. Hệ thống sẽ tự động lắng nghe biến động và khớp giao dịch.</p>
                        <div class="code-block"><pre>{
  "order_id": "ORD-45821",
  "amount": 500000,
  "phone": "0936123456",
  "description": "Thanh toan don hang",
  "callback_url": "https://yourdomain.com/webhook",
  "expires_in": 1800
}</pre></div>
                        <h4 style="font-size:13px;font-weight:600;margin:16px 0 10px">Response</h4>
                        <div class="code-block"><pre>{
  "success": true,
  "data": {
    "id": "pay_uuid",
    "order_id": "ORD-45821",
    "amount": 500000,
    "status": "pending",
    "payment_url": "https://pay.1lab.vn/p/pay_uuid",
    "qr_code": "https://api.1lab.vn/qr/pay_uuid",
    "expires_at": "2026-12-08T14:00:00Z"
  }
}</pre></div>
                    </div></div>
                    <div class="card"><div class="card-header"><h3><i class="ri-search-line"></i> Kiểm tra trạng thái</h3><span class="badge badge-success">GET</span></div><div class="card-body">
                        <div class="api-info-item" style="margin-bottom:12px"><span class="api-label">Endpoint</span><span class="api-value">/api/v1/orders/{order_id}</span></div>
                        <h4 style="font-size:13px;font-weight:600;margin-bottom:10px">Headers</h4>
                        <div class="code-block"><pre>{
  "Authorization": "Bearer sk_live_1lab_xxx",
  "Content-Type": "application/json"
}</pre></div>
                    </div></div>
                </div>
                <div class="card" style="margin-top:24px"><div class="card-header"><h3><i class="ri-error-warning-line"></i> Mã lỗi API</h3></div><div class="table-wrapper"><table><thead><tr><th>Mã lỗi</th><th>HTTP</th><th>Mô tả</th></tr></thead><tbody>
                    <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">INVALID_API_KEY</code></td><td>401</td><td>API Key không hợp lệ</td></tr>
                    <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">ORDER_NOT_FOUND</code></td><td>404</td><td>Không tìm thấy đơn hàng</td></tr>
                    <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">DUPLICATE_ORDER</code></td><td>409</td><td>Mã đơn hàng đã tồn tại</td></tr>
                    <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">RATE_LIMIT</code></td><td>429</td><td>Vượt quá giới hạn gọi API</td></tr>
                    <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">VALIDATION_ERROR</code></td><td>400</td><td>Dữ liệu không hợp lệ</td></tr>
                </tbody></table></div></div>
            </div>
            <div id="tab-webhook" class="tab-content" style="display:none">
                <div class="card"><div class="card-header"><h3><i class="ri-webhook-line"></i> Webhook Payload</h3></div><div class="card-body">
                    <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Khi giao dịch khớp, hệ thống gửi POST request với HMAC-SHA256 signature tới Webhook URL:</p>
                    <div class="code-block"><pre>{
  "event": "payment.confirmed",
  "data": {
    "order_id": "ORD-45821",
    "amount": 500000,
    "phone": "0936123456",
    "bank": "MB Bank",
    "transaction_content": "NGUYEN VAN A chuyen tien",
    "confirmed_at": "2026-12-08T13:27:19Z"
  }
}

Headers:
  X-Webhook-Signature: sha256=hmac_hash
  X-Webhook-Event: payment.confirmed
  X-Webhook-Timestamp: ISO-8601</pre></div>
                </div></div>
            </div>
            <div id="tab-keys" class="tab-content" style="display:none"><div id="api-keys-content">Loading...</div></div>
        </div>`;
    },

    async renderCustomers() {
        const data = await API.get('/api/manage/customers?limit=20');
        const rows = data.data || [];
        const statusBadge = (st) => ({ active: '<span class="badge badge-success">Hoạt động</span>', trial: '<span class="badge badge-warning">Dùng thử</span>', inactive: '<span class="badge badge-outline">Ngừng</span>' }[st] || st);
        const colors = ['#3b82f6','#8b5cf6','#22c55e','#f59e0b','#ef4444','#06b6d4','#ec4899'];

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="filter-bar"><div class="search-input"><i class="ri-search-line"></i><input type="text" placeholder="Tìm khách hàng..."></div><button class="btn btn-primary"><i class="ri-add-line"></i> Thêm khách hàng</button></div>
            <div class="card"><div class="table-wrapper"><table><thead><tr><th>Khách hàng</th><th>Gói</th><th>Trạng thái</th><th>Giao dịch</th><th>Doanh thu</th><th>Ngày tham gia</th></tr></thead><tbody>
                ${rows.map((c, i) => `<tr><td><div style="display:flex;align-items:center;gap:10px"><div style="width:36px;height:36px;border-radius:8px;background:${colors[i % colors.length]};display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;flex-shrink:0">${c.name.charAt(0)}</div><div><div style="font-weight:600">${c.name}</div><div style="font-size:12px;color:var(--text-secondary)">${c.email}</div></div></div></td><td><span class="badge badge-primary">${c.plan}</span></td><td>${statusBadge(c.status)}</td><td>${this.fmt(c.transaction_count)}</td><td class="amount">${this.fmt(c.total_revenue)} đ</td><td>${new Date(c.created_at).toLocaleDateString('vi-VN')}</td></tr>`).join('') || '<tr><td colspan="6" style="text-align:center;padding:40px;color:var(--text-muted)">Chưa có khách hàng</td></tr>'}
            </tbody></table></div></div>
        </div>`;
    },

    renderPackages() {
        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="pricing-grid">
                <div class="pricing-card"><div class="pricing-name">Starter</div><p style="font-size:13px;color:var(--text-secondary)">Cho cá nhân & freelancer</p><div class="pricing-price">99K<span>/tháng</span></div><ul class="pricing-features"><li><i class="ri-check-line"></i> 100 giao dịch / tháng</li><li><i class="ri-check-line"></i> 1 tài khoản ngân hàng</li><li><i class="ri-check-line"></i> API cơ bản (60 req/phút)</li><li><i class="ri-check-line"></i> Webhook callback</li><li><i class="ri-check-line"></i> Hỗ trợ email</li></ul><button class="btn btn-outline" style="width:100%">Chọn gói</button></div>
                <div class="pricing-card popular"><div class="pricing-name">Pro</div><p style="font-size:13px;color:var(--text-secondary)">Cho doanh nghiệp vừa & nhỏ</p><div class="pricing-price">499K<span>/tháng</span></div><ul class="pricing-features"><li><i class="ri-check-line"></i> 2.000 giao dịch / tháng</li><li><i class="ri-check-line"></i> 5 tài khoản ngân hàng</li><li><i class="ri-check-line"></i> API nâng cao (600 req/phút)</li><li><i class="ri-check-line"></i> Webhook + Callback URL</li><li><i class="ri-check-line"></i> Dashboard analytics</li><li><i class="ri-check-line"></i> Hỗ trợ 24/7</li></ul><button class="btn btn-primary" style="width:100%">Chọn gói</button></div>
                <div class="pricing-card"><div class="pricing-name">Enterprise</div><p style="font-size:13px;color:var(--text-secondary)">Cho doanh nghiệp lớn</p><div class="pricing-price">Liên hệ</div><ul class="pricing-features"><li><i class="ri-check-line"></i> Không giới hạn giao dịch</li><li><i class="ri-check-line"></i> Không giới hạn ngân hàng</li><li><i class="ri-check-line"></i> API ưu tiên (unlimited)</li><li><i class="ri-check-line"></i> Account Manager riêng</li><li><i class="ri-check-line"></i> SLA 99.99%</li><li><i class="ri-check-line"></i> On-premise</li></ul><button class="btn btn-outline" style="width:100%">Liên hệ</button></div>
            </div>
        </div>`;
    },

    async renderSettings() {
        const data = await API.get('/api/manage/settings');
        const s = data.data || {};
        const isChecked = (key) => s[key] === 'true' ? 'checked' : '';

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="grid-2">
                <div>
                    <div class="card" style="margin-bottom:24px"><div class="card-header"><h3><i class="ri-settings-3-line"></i> Cài đặt chung</h3></div><div class="card-body">
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Tự động xác nhận giao dịch</div><div class="setting-desc">Tự động xác nhận khi số tiền và SĐT khớp</div></div><label class="toggle"><input type="checkbox" data-setting="auto_confirm" ${isChecked('auto_confirm')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Thông báo giao dịch mới</div><div class="setting-desc">Gửi thông báo khi có giao dịch mới</div></div><label class="toggle"><input type="checkbox" data-setting="notify_new_transaction" ${isChecked('notify_new_transaction')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Cho phép khớp một phần</div><div class="setting-desc">Xác nhận khi số tiền chênh lệch nhỏ</div></div><label class="toggle"><input type="checkbox" data-setting="allow_partial_match" ${isChecked('allow_partial_match')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Ghi log chi tiết</div><div class="setting-desc">Lưu log chi tiết API request & response</div></div><label class="toggle"><input type="checkbox" data-setting="detailed_logging" ${isChecked('detailed_logging')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                    </div></div>
                    <div class="card"><div class="card-header"><h3><i class="ri-notification-3-line"></i> Thông báo</h3></div><div class="card-body">
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Email thông báo</div><div class="setting-desc">Nhận email khi có giao dịch bất thường</div></div><label class="toggle"><input type="checkbox" data-setting="email_notifications" ${isChecked('email_notifications')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                        <div class="setting-item"><div class="setting-info"><div class="setting-name">Telegram Bot</div><div class="setting-desc">Gửi thông báo qua Telegram</div></div><label class="toggle"><input type="checkbox" data-setting="telegram_enabled" ${isChecked('telegram_enabled')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                    </div></div>
                </div>
                <div>
                    <div class="card" style="margin-bottom:24px"><div class="card-header"><h3><i class="ri-shield-check-line"></i> Bảo mật</h3></div><div class="card-body">
                        <div class="form-group"><label class="form-label">IP Whitelist</label><textarea class="form-input" rows="3" id="setting-ip-whitelist" placeholder="Mỗi IP một dòng">${s.ip_whitelist || ''}</textarea><p class="form-help">Chỉ cho phép API từ các IP này. Để trống = không giới hạn.</p></div>
                        <div class="setting-item" style="border-bottom:none"><div class="setting-info"><div class="setting-name">Xác thực 2 lớp (2FA)</div><div class="setting-desc">Bắt buộc 2FA khi đăng nhập</div></div><label class="toggle"><input type="checkbox" data-setting="two_factor_required" ${isChecked('two_factor_required')} onchange="App.saveSetting(this)"><span class="toggle-slider"></span></label></div>
                    </div></div>
                    <div class="card"><div class="card-header"><h3><i class="ri-time-line"></i> Thời gian xử lý</h3></div><div class="card-body">
                        <div class="form-group"><label class="form-label">Thời gian hết hạn đơn hàng (phút)</label><input type="number" class="form-input" id="setting-order-expiry" value="${s.order_expiry_minutes || 30}"></div>
                        <div class="form-group"><label class="form-label">Khoảng thời gian kiểm tra (giây)</label><input type="number" class="form-input" id="setting-scan-interval" value="${s.scan_interval_seconds || 5}"></div>
                        <button class="btn btn-primary" onclick="App.saveAllSettings()"><i class="ri-save-line"></i> Lưu thay đổi</button>
                    </div></div>
                </div>
            </div>
        </div>`;
    },

    async saveSetting(el) {
        const key = el.dataset.setting;
        const value = el.checked ? 'true' : 'false';
        try {
            await API.put('/api/manage/settings', { [key]: value });
            this.showToast('Đã lưu', 'success');
        } catch (err) { this.showToast(err.message, 'error'); }
    },

    async saveAllSettings() {
        try {
            await API.put('/api/manage/settings', {
                ip_whitelist: document.getElementById('setting-ip-whitelist').value,
                order_expiry_minutes: document.getElementById('setting-order-expiry').value,
                scan_interval_seconds: document.getElementById('setting-scan-interval').value,
            });
            this.showToast('Đã lưu cấu hình', 'success');
        } catch (err) { this.showToast(err.message, 'error'); }
    },

    async renderLogs() {
        const data = await API.get('/api/manage/logs?limit=30');
        const rows = data.data || [];
        const pg = data.pagination || {};

        document.getElementById('page-content').innerHTML = `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input"><i class="ri-search-line"></i><input type="text" placeholder="Tìm trong nhật ký..."></div>
                <select id="log-level"><option value="">Tất cả mức độ</option><option>info</option><option>success</option><option>warning</option><option>error</option></select>
                <select id="log-source"><option value="">Tất cả nguồn</option><option>scanner</option><option>matcher</option><option>webhook</option><option>auth</option><option>system</option><option>api</option></select>
                <button class="btn btn-outline" onclick="App.renderLogs()"><i class="ri-refresh-line"></i> Làm mới</button>
            </div>
            <div class="card">
                <div style="max-height:600px;overflow-y:auto">
                    ${rows.map(l => `<div class="log-entry"><span class="log-time">${new Date(l.created_at).toLocaleString('vi-VN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})}</span><span class="log-level ${l.level}">${l.level}</span><span class="log-message">${l.message}</span><span class="log-source">${l.source}</span></div>`).join('') || '<div style="text-align:center;padding:40px;color:var(--text-muted)">Chưa có log</div>'}
                </div>
                <div class="pagination"><div class="page-info">Hiển thị ${rows.length} / ${pg.total || 0} bản ghi</div></div>
            </div>
        </div>`;
    },

    switchTab(btn, tabId) {
        btn.closest('.tabs').querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
        document.getElementById(tabId).style.display = 'block';
    },

    showToast(message, type = 'success') {
        let toast = document.getElementById('app-toast');
        if (!toast) { toast = document.createElement('div'); toast.id = 'app-toast'; document.body.appendChild(toast); }
        toast.className = `toast ${type}`;
        toast.innerHTML = `<i class="ri-${type === 'success' ? 'check' : 'error-warning'}-line"></i> ${message}`;
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => toast.classList.remove('show'), 2500);
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());

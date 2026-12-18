const App = {
    currentPage: 'dashboard',
    init() {
        this.renderSidebar();
        this.renderTopBar();
        this.navigateTo('dashboard');
        this.bindEvents();
    },

    bindEvents() {
        document.addEventListener('click', (e) => {
            const navItem = e.target.closest('.nav-item');
            if (navItem) {
                const page = navItem.dataset.page;
                if (page) this.navigateTo(page);
            }
            const copyBtn = e.target.closest('[data-copy]');
            if (copyBtn) {
                const text = copyBtn.dataset.copy;
                navigator.clipboard.writeText(text).then(() => this.showToast('Copied to clipboard!', 'success'));
            }
        });
    },

    navigateTo(page) {
        this.currentPage = page;
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.toggle('active', item.dataset.page === page);
        });
        const pageContent = document.getElementById('page-content');
        const pages = {
            dashboard: this.renderDashboard,
            transactions: this.renderTransactions,
            orders: this.renderOrders,
            banks: this.renderBanks,
            webhook: this.renderWebhook,
            customers: this.renderCustomers,
            packages: this.renderPackages,
            settings: this.renderSettings,
            logs: this.renderLogs
        };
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
        if (pages[page]) {
            pageContent.innerHTML = '';
            pageContent.innerHTML = pages[page].call(this);
            if (page === 'dashboard') this.initChart();
        }
    },

    renderSidebar() {
        const sidebar = document.getElementById('sidebar');
        sidebar.innerHTML = `
            <div class="sidebar-logo">
                <div class="logo-icon">1L</div>
                <div class="logo-text">
                    <div class="brand">1LAB <span>PAY</span></div>
                    <div class="tagline">Xác nhận thanh toán tự động</div>
                </div>
            </div>
            <nav class="sidebar-nav">
                <div class="nav-item active" data-page="dashboard">
                    <i class="ri-dashboard-3-line"></i> Tổng quan
                </div>
                <div class="nav-item" data-page="transactions">
                    <i class="ri-exchange-dollar-line"></i> Giao dịch
                </div>
                <div class="nav-item" data-page="orders">
                    <i class="ri-file-list-3-line"></i> Đơn hàng
                    <span class="badge">3</span>
                </div>
                <div class="nav-item" data-page="banks">
                    <i class="ri-bank-line"></i> Ngân hàng & SĐT
                </div>
                <div class="nav-item" data-page="webhook">
                    <i class="ri-code-s-slash-line"></i> Webhook / API
                </div>
                <div class="nav-item" data-page="customers">
                    <i class="ri-group-line"></i> Khách hàng
                </div>
                <div class="nav-item" data-page="packages">
                    <i class="ri-gift-line"></i> Gói & Sản phẩm
                </div>
                <div class="nav-item" data-page="settings">
                    <i class="ri-settings-3-line"></i> Cấu hình
                </div>
                <div class="nav-item" data-page="logs">
                    <i class="ri-terminal-box-line"></i> Nhật ký hệ thống
                </div>
            </nav>
            <div class="sidebar-footer">
                <div class="status-dot"></div>
                <span class="status-text">API Online</span>
                <span class="version">v1.2.0</span>
            </div>
        `;
    },

    renderTopBar() {
        const topBar = document.getElementById('top-bar');
        topBar.innerHTML = `
            <div class="top-bar-left">
                <h1 id="page-title">Tổng quan hệ thống</h1>
                <p id="page-desc">Nhận diện chuyển khoản tự động qua biến động số dư bằng số điện thoại</p>
            </div>
            <div class="top-bar-right">
                <div class="system-status">
                    <div class="dot"></div>
                    Hệ thống đang hoạt động
                </div>
                <button class="notification-btn">
                    <i class="ri-notification-3-line"></i>
                    <span class="notif-badge"></span>
                </button>
                <div class="user-menu">
                    <div class="user-avatar">R</div>
                    <div class="user-info">
                        <div class="user-name">Rytaz Support</div>
                    </div>
                    <i class="ri-arrow-down-s-line"></i>
                </div>
            </div>
        `;
    },

    renderDashboard() {
        return `
        <div class="page-section">
            <div class="stats-row">
                <div class="stat-card">
                    <div class="stat-icon blue"><i class="ri-exchange-dollar-line"></i></div>
                    <div class="stat-info">
                        <div class="stat-label">Giao dịch hôm nay</div>
                        <div class="stat-value">128</div>
                        <div class="stat-change up"><i class="ri-arrow-up-line"></i> +32%</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon green"><i class="ri-checkbox-circle-line"></i></div>
                    <div class="stat-info">
                        <div class="stat-label">Đã xác nhận</div>
                        <div class="stat-value">125</div>
                        <div class="stat-change up"><i class="ri-arrow-up-line"></i> +34%</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon orange"><i class="ri-time-line"></i></div>
                    <div class="stat-info">
                        <div class="stat-label">Chờ xử lý</div>
                        <div class="stat-value">3</div>
                    </div>
                </div>
                <div class="stat-card">
                    <div class="stat-icon red"><i class="ri-close-circle-line"></i></div>
                    <div class="stat-info">
                        <div class="stat-label">Thất bại / Không khớp</div>
                        <div class="stat-value">0</div>
                    </div>
                </div>
                <div class="stat-card highlight">
                    <div class="stat-icon"><i class="ri-money-dollar-circle-line"></i></div>
                    <div class="stat-info">
                        <div class="stat-label">Tổng tiền hôm nay</div>
                        <div class="stat-value">28.450.000 đ</div>
                        <div class="stat-change up"><i class="ri-arrow-up-line"></i> +41%</div>
                    </div>
                </div>
            </div>

            <div class="grid-7-5">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-bar-chart-box-line"></i> Doanh thu 7 ngày gần nhất</h3>
                        <div class="header-right">
                            <div class="revenue-header">
                                <span class="revenue-amount">Doanh thu: <strong>142.300.000 đ</strong></span>
                                <span class="revenue-change"><i class="ri-arrow-up-line"></i> +27%</span>
                            </div>
                        </div>
                    </div>
                    <div class="card-body">
                        <div class="chart-container">
                            <canvas id="revenueChart"></canvas>
                        </div>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-bank-line"></i> Kết nối ngân hàng</h3>
                        <button class="btn btn-primary btn-sm"><i class="ri-add-line"></i> Thêm</button>
                    </div>
                    <div class="card-body">
                        <div class="bank-list">
                            <div class="bank-item">
                                <div class="bank-logo mb">MB</div>
                                <div class="bank-info">
                                    <div class="bank-name">MB Bank</div>
                                    <div class="bank-phone">SĐT: 0936 123 456</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Đang theo dõi</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo vcb">VCB</div>
                                <div class="bank-info">
                                    <div class="bank-name">Vietcombank</div>
                                    <div class="bank-phone">SĐT: 0936 123 456</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Đang theo dõi</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo tcb">TCB</div>
                                <div class="bank-info">
                                    <div class="bank-name">Techcombank</div>
                                    <div class="bank-phone">SĐT: 0936 123 456</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-outline">Tạm dừng</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="grid-7-5">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-list-unordered"></i> Giao dịch gần nhất</h3>
                        <button class="btn btn-link" onclick="App.navigateTo('transactions')">Xem tất cả <i class="ri-arrow-right-line"></i></button>
                    </div>
                    <div class="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>Thời gian</th>
                                    <th>Số tiền</th>
                                    <th>Nội dung biến động</th>
                                    <th>Số điện thoại</th>
                                    <th>Trạng thái</th>
                                    <th>Đơn hàng</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td><i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>08/12 13:27:19</td>
                                    <td class="amount">500.000 đ</td>
                                    <td>NGUYEN VAN A chuyen tien</td>
                                    <td>0936 123 456</td>
                                    <td><span class="status-dot green"></span> Đã xác nhận</td>
                                    <td><span class="order-link">#ORD-45821</span></td>
                                </tr>
                                <tr>
                                    <td><i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>08/12 13:24:05</td>
                                    <td class="amount">1.000.000 đ</td>
                                    <td>PHAM THI B thanh toan</td>
                                    <td>0904 567 890</td>
                                    <td><span class="status-dot green"></span> Đã xác nhận</td>
                                    <td><span class="order-link">#ORD-45820</span></td>
                                </tr>
                                <tr>
                                    <td><i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>08/12 13:20:33</td>
                                    <td class="amount">249.000 đ</td>
                                    <td>TRAN MINH C</td>
                                    <td>0978 111 222</td>
                                    <td><span class="status-dot green"></span> Đã xác nhận</td>
                                    <td><span class="order-link">#ORD-45819</span></td>
                                </tr>
                                <tr>
                                    <td><i class="ri-checkbox-circle-fill" style="color:var(--success);margin-right:6px"></i>08/12 13:18:07</td>
                                    <td class="amount">2.000.000 đ</td>
                                    <td>NGUYEN D thanh toan don hang</td>
                                    <td>0936 123 456</td>
                                    <td><span class="status-dot green"></span> Đã xác nhận</td>
                                    <td><span class="order-link">#ORD-45818</span></td>
                                </tr>
                                <tr>
                                    <td><i class="ri-time-fill" style="color:var(--warning);margin-right:6px"></i>08/12 13:15:44</td>
                                    <td class="amount">99.000 đ</td>
                                    <td>Chuyen tien</td>
                                    <td>0987 654 321</td>
                                    <td><span class="status-dot orange"></span> Chờ xử lý</td>
                                    <td>—</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-code-s-slash-line"></i> Thông tin API</h3>
                        <span class="badge badge-success"><i class="ri-checkbox-circle-fill"></i> Đang hoạt động</span>
                    </div>
                    <div class="card-body">
                        <div class="api-info-list">
                            <div class="api-info-item">
                                <span class="api-label"><i class="ri-link"></i> Base URL</span>
                                <span class="api-value">https://api.1lab.vn/pay</span>
                                <div class="api-actions">
                                    <button class="btn-icon" data-copy="https://api.1lab.vn/pay" title="Copy"><i class="ri-file-copy-line"></i></button>
                                </div>
                            </div>
                            <div class="api-info-item">
                                <span class="api-label"><i class="ri-key-2-line"></i> API Key</span>
                                <span class="api-value" id="apiKeyDisplay">••••••••••••••••••••</span>
                                <div class="api-actions">
                                    <button class="btn-icon" onclick="App.toggleApiKey()" title="Show/Hide"><i class="ri-eye-line"></i></button>
                                    <button class="btn-icon" data-copy="sk_live_1lab_xxxxxxxxxxxx" title="Copy"><i class="ri-file-copy-line"></i></button>
                                </div>
                            </div>
                            <div class="api-info-item">
                                <span class="api-label"><i class="ri-webhook-line"></i> Webhook</span>
                                <span class="api-value">https://yourdomain.com/webhook/payment</span>
                                <div class="api-actions">
                                    <button class="btn-icon" data-copy="https://yourdomain.com/webhook/payment" title="Copy"><i class="ri-file-copy-line"></i></button>
                                </div>
                            </div>
                        </div>
                        <div class="api-stats">
                            <div class="api-stat">
                                <div class="api-stat-icon"><i class="ri-flashlight-line"></i></div>
                                <div class="api-stat-value">1.240</div>
                                <div class="api-stat-label">Lượt gọi hôm nay</div>
                            </div>
                            <div class="api-stat">
                                <div class="api-stat-icon"><i class="ri-speed-line"></i></div>
                                <div class="api-stat-value">0 ms</div>
                                <div class="api-stat-label">Thời gian phản hồi</div>
                            </div>
                            <div class="api-stat">
                                <div class="api-stat-icon"><i class="ri-shield-check-line"></i></div>
                                <div class="api-stat-value">99.9%</div>
                                <div class="api-stat-label">Tỷ lệ thành công</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderTransactions() {
        const transactions = [
            { time: '08/12 13:27:19', amount: '500.000', content: 'NGUYEN VAN A chuyen tien', phone: '0936 123 456', status: 'confirmed', order: '#ORD-45821' },
            { time: '08/12 13:24:05', amount: '1.000.000', content: 'PHAM THI B thanh toan', phone: '0904 567 890', status: 'confirmed', order: '#ORD-45820' },
            { time: '08/12 13:20:33', amount: '249.000', content: 'TRAN MINH C', phone: '0978 111 222', status: 'confirmed', order: '#ORD-45819' },
            { time: '08/12 13:18:07', amount: '2.000.000', content: 'NGUYEN D thanh toan don hang', phone: '0936 123 456', status: 'confirmed', order: '#ORD-45818' },
            { time: '08/12 13:15:44', amount: '99.000', content: 'Chuyen tien', phone: '0987 654 321', status: 'pending', order: '—' },
            { time: '08/12 13:10:22', amount: '350.000', content: 'LE VAN E thanh toan', phone: '0912 345 678', status: 'confirmed', order: '#ORD-45817' },
            { time: '08/12 13:05:11', amount: '1.500.000', content: 'HOANG F chuyen khoan', phone: '0923 456 789', status: 'confirmed', order: '#ORD-45816' },
            { time: '08/12 12:58:33', amount: '750.000', content: 'VU THI G thanh toan dv', phone: '0934 567 890', status: 'confirmed', order: '#ORD-45815' },
            { time: '08/12 12:45:17', amount: '200.000', content: 'DANG H', phone: '0945 678 901', status: 'pending', order: '—' },
            { time: '08/12 12:40:05', amount: '5.000.000', content: 'PHAN I thanh toan goi premium', phone: '0956 789 012', status: 'confirmed', order: '#ORD-45814' },
        ];

        const statusMap = {
            confirmed: { dot: 'green', label: 'Đã xác nhận', icon: 'ri-checkbox-circle-fill', color: 'var(--success)' },
            pending: { dot: 'orange', label: 'Chờ xử lý', icon: 'ri-time-fill', color: 'var(--warning)' },
            failed: { dot: 'red', label: 'Thất bại', icon: 'ri-close-circle-fill', color: 'var(--error)' }
        };

        return `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input">
                    <i class="ri-search-line"></i>
                    <input type="text" placeholder="Tìm theo nội dung, SĐT, mã đơn hàng...">
                </div>
                <select>
                    <option>Tất cả trạng thái</option>
                    <option>Đã xác nhận</option>
                    <option>Chờ xử lý</option>
                    <option>Thất bại</option>
                </select>
                <select>
                    <option>Tất cả ngân hàng</option>
                    <option>MB Bank</option>
                    <option>Vietcombank</option>
                    <option>Techcombank</option>
                </select>
                <input type="date" class="date-input" value="2026-12-08">
                <button class="btn btn-primary"><i class="ri-download-line"></i> Xuất CSV</button>
            </div>

            <div class="card">
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Thời gian</th>
                                <th>Số tiền</th>
                                <th>Nội dung biến động</th>
                                <th>Số điện thoại</th>
                                <th>Ngân hàng</th>
                                <th>Trạng thái</th>
                                <th>Đơn hàng</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            ${transactions.map(t => {
                                const s = statusMap[t.status];
                                return `<tr>
                                    <td><i class="${s.icon}" style="color:${s.color};margin-right:6px"></i>${t.time}</td>
                                    <td class="amount">${t.amount} đ</td>
                                    <td>${t.content}</td>
                                    <td>${t.phone}</td>
                                    <td>MB Bank</td>
                                    <td><span class="status-dot ${s.dot}"></span> ${s.label}</td>
                                    <td>${t.order !== '—' ? `<span class="order-link">${t.order}</span>` : '—'}</td>
                                    <td><button class="btn-icon"><i class="ri-more-2-fill"></i></button></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="pagination">
                    <div class="page-info">Hiển thị 1-10 / 128 giao dịch</div>
                    <div class="page-buttons">
                        <button class="page-btn"><i class="ri-arrow-left-s-line"></i></button>
                        <button class="page-btn active">1</button>
                        <button class="page-btn">2</button>
                        <button class="page-btn">3</button>
                        <button class="page-btn">...</button>
                        <button class="page-btn">13</button>
                        <button class="page-btn"><i class="ri-arrow-right-s-line"></i></button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderOrders() {
        const orders = [
            { id: '#ORD-45821', customer: 'Nguyen Van A', phone: '0936 123 456', amount: '500.000', product: 'Gói Basic', status: 'confirmed', date: '08/12 13:27' },
            { id: '#ORD-45820', customer: 'Pham Thi B', phone: '0904 567 890', amount: '1.000.000', product: 'Gói Pro', status: 'confirmed', date: '08/12 13:24' },
            { id: '#ORD-45819', customer: 'Tran Minh C', phone: '0978 111 222', amount: '249.000', product: 'Gói Starter', status: 'confirmed', date: '08/12 13:20' },
            { id: '#ORD-45818', customer: 'Nguyen D', phone: '0936 123 456', amount: '2.000.000', product: 'Gói Enterprise', status: 'confirmed', date: '08/12 13:18' },
            { id: '#ORD-45817', customer: 'Le Van E', phone: '0912 345 678', amount: '350.000', product: 'Gói Basic', status: 'pending', date: '08/12 13:10' },
            { id: '#ORD-45816', customer: 'Hoang F', phone: '0923 456 789', amount: '1.500.000', product: 'Gói Pro', status: 'pending', date: '08/12 13:05' },
            { id: '#ORD-45815', customer: 'Vu Thi G', phone: '0934 567 890', amount: '750.000', product: 'Gói Basic', status: 'confirmed', date: '08/12 12:58' },
            { id: '#ORD-45814', customer: 'Phan I', phone: '0956 789 012', amount: '5.000.000', product: 'Gói Enterprise', status: 'pending', date: '08/12 12:40' },
        ];
        const statusMap = {
            confirmed: { badge: 'badge-success', label: 'Đã thanh toán' },
            pending: { badge: 'badge-warning', label: 'Chờ thanh toán' },
            failed: { badge: 'badge-error', label: 'Thất bại' }
        };
        return `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input">
                    <i class="ri-search-line"></i>
                    <input type="text" placeholder="Tìm theo mã đơn, tên khách hàng, SĐT...">
                </div>
                <select>
                    <option>Tất cả trạng thái</option>
                    <option>Đã thanh toán</option>
                    <option>Chờ thanh toán</option>
                    <option>Thất bại</option>
                </select>
                <button class="btn btn-primary"><i class="ri-add-line"></i> Tạo đơn hàng</button>
            </div>
            <div class="card">
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Mã đơn</th>
                                <th>Khách hàng</th>
                                <th>Số điện thoại</th>
                                <th>Số tiền</th>
                                <th>Sản phẩm</th>
                                <th>Trạng thái</th>
                                <th>Thời gian</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            ${orders.map(o => {
                                const s = statusMap[o.status];
                                return `<tr>
                                    <td><span class="order-link">${o.id}</span></td>
                                    <td><strong>${o.customer}</strong></td>
                                    <td>${o.phone}</td>
                                    <td class="amount">${o.amount} đ</td>
                                    <td>${o.product}</td>
                                    <td><span class="badge ${s.badge}">${s.label}</span></td>
                                    <td>${o.date}</td>
                                    <td><button class="btn-icon"><i class="ri-more-2-fill"></i></button></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="pagination">
                    <div class="page-info">Hiển thị 1-8 / 45 đơn hàng</div>
                    <div class="page-buttons">
                        <button class="page-btn"><i class="ri-arrow-left-s-line"></i></button>
                        <button class="page-btn active">1</button>
                        <button class="page-btn">2</button>
                        <button class="page-btn">3</button>
                        <button class="page-btn">4</button>
                        <button class="page-btn">5</button>
                        <button class="page-btn"><i class="ri-arrow-right-s-line"></i></button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderBanks() {
        return `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input">
                    <i class="ri-search-line"></i>
                    <input type="text" placeholder="Tìm theo tên ngân hàng, số tài khoản...">
                </div>
                <button class="btn btn-primary"><i class="ri-add-line"></i> Thêm ngân hàng</button>
            </div>

            <div class="grid-2">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-bank-line"></i> Tài khoản ngân hàng</h3>
                    </div>
                    <div class="card-body">
                        <div class="bank-list">
                            <div class="bank-item">
                                <div class="bank-logo mb">MB</div>
                                <div class="bank-info">
                                    <div class="bank-name">MB Bank</div>
                                    <div class="bank-phone">STK: 0936 123 456 789</div>
                                    <div class="bank-phone">Chủ TK: NGUYEN VAN A</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Đang theo dõi</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo vcb">VCB</div>
                                <div class="bank-info">
                                    <div class="bank-name">Vietcombank</div>
                                    <div class="bank-phone">STK: 0012 345 678 90</div>
                                    <div class="bank-phone">Chủ TK: NGUYEN VAN A</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Đang theo dõi</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo tcb">TCB</div>
                                <div class="bank-info">
                                    <div class="bank-name">Techcombank</div>
                                    <div class="bank-phone">STK: 1903 456 789 01</div>
                                    <div class="bank-phone">Chủ TK: NGUYEN VAN A</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-outline">Tạm dừng</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo acb">ACB</div>
                                <div class="bank-info">
                                    <div class="bank-name">ACB Bank</div>
                                    <div class="bank-phone">STK: 5567 890 123 45</div>
                                    <div class="bank-phone">Chủ TK: NGUYEN VAN A</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Đang theo dõi</span>
                                    <button class="dot-menu-btn"><i class="ri-more-2-fill"></i></button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-phone-line"></i> Số điện thoại theo dõi</h3>
                        <button class="btn btn-primary btn-sm"><i class="ri-add-line"></i> Thêm SĐT</button>
                    </div>
                    <div class="card-body">
                        <div class="bank-list">
                            <div class="bank-item">
                                <div class="bank-logo" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)"><i class="ri-phone-line" style="font-size:18px"></i></div>
                                <div class="bank-info">
                                    <div class="bank-name">0936 123 456</div>
                                    <div class="bank-phone">MB Bank, Vietcombank</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Hoạt động</span>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)"><i class="ri-phone-line" style="font-size:18px"></i></div>
                                <div class="bank-info">
                                    <div class="bank-name">0904 567 890</div>
                                    <div class="bank-phone">Techcombank</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-success">Hoạt động</span>
                                </div>
                            </div>
                            <div class="bank-item">
                                <div class="bank-logo" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)"><i class="ri-phone-line" style="font-size:18px"></i></div>
                                <div class="bank-info">
                                    <div class="bank-name">0978 111 222</div>
                                    <div class="bank-phone">ACB Bank</div>
                                </div>
                                <div class="bank-actions">
                                    <span class="badge badge-outline">Tạm dừng</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderWebhook() {
        return `
        <div class="page-section">
            <div class="tabs">
                <button class="tab-btn active" onclick="App.switchTab(this,'tab-api')">Tài liệu API</button>
                <button class="tab-btn" onclick="App.switchTab(this,'tab-webhook')">Webhook</button>
                <button class="tab-btn" onclick="App.switchTab(this,'tab-keys')">API Keys</button>
                <button class="tab-btn" onclick="App.switchTab(this,'tab-logs')">Lịch sử gọi API</button>
            </div>

            <div id="tab-api" class="tab-content">
                <div class="grid-2">
                    <div class="card">
                        <div class="card-header">
                            <h3><i class="ri-book-open-line"></i> Tạo đơn hàng (Payment Intent)</h3>
                            <span class="badge badge-info">POST</span>
                        </div>
                        <div class="card-body">
                            <div class="api-info-item" style="margin-bottom:12px">
                                <span class="api-label">Endpoint</span>
                                <span class="api-value">/api/v1/orders</span>
                            </div>
                            <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Tạo một đơn hàng mới. Hệ thống sẽ tự động lắng nghe biến động số dư và khớp giao dịch dựa trên số điện thoại và số tiền.</p>
                            <h4 style="font-size:13px;font-weight:600;margin-bottom:10px">Request Body</h4>
                            <div class="code-block">
                                <button class="copy-btn" data-copy='{"order_id":"ORD-45821","amount":500000,"phone":"0936123456","description":"Thanh toan don hang","callback_url":"https://yourdomain.com/webhook","expires_in":1800}'>Copy</button>
                                <pre>{
  "order_id": "ORD-45821",
  "amount": 500000,
  "phone": "0936123456",
  "description": "Thanh toan don hang",
  "callback_url": "https://yourdomain.com/webhook",
  "expires_in": 1800
}</pre>
                            </div>
                            <h4 style="font-size:13px;font-weight:600;margin:16px 0 10px">Response</h4>
                            <div class="code-block">
                                <pre>{
  "success": true,
  "data": {
    "id": "pay_1234567890",
    "order_id": "ORD-45821",
    "amount": 500000,
    "phone": "0936123456",
    "status": "pending",
    "payment_url": "https://pay.1lab.vn/p/pay_123",
    "qr_code": "https://api.1lab.vn/qr/pay_123",
    "expires_at": "2026-12-08T14:00:00Z"
  }
}</pre>
                            </div>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-header">
                            <h3><i class="ri-search-line"></i> Kiểm tra trạng thái</h3>
                            <span class="badge badge-success">GET</span>
                        </div>
                        <div class="card-body">
                            <div class="api-info-item" style="margin-bottom:12px">
                                <span class="api-label">Endpoint</span>
                                <span class="api-value">/api/v1/orders/{order_id}</span>
                            </div>
                            <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Kiểm tra trạng thái của đơn hàng và thông tin giao dịch khớp.</p>
                            <h4 style="font-size:13px;font-weight:600;margin-bottom:10px">Headers</h4>
                            <div class="code-block">
                                <pre>{
  "Authorization": "Bearer sk_live_1lab_xxx",
  "Content-Type": "application/json"
}</pre>
                            </div>
                            <h4 style="font-size:13px;font-weight:600;margin:16px 0 10px">Response</h4>
                            <div class="code-block">
                                <pre>{
  "success": true,
  "data": {
    "order_id": "ORD-45821",
    "amount": 500000,
    "status": "confirmed",
    "confirmed_at": "2026-12-08T13:27:19Z",
    "transaction": {
      "bank": "MB Bank",
      "content": "NGUYEN VAN A chuyen tien",
      "phone": "0936123456"
    }
  }
}</pre>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="card" style="margin-top:24px">
                    <div class="card-header">
                        <h3><i class="ri-error-warning-line"></i> Mã lỗi API</h3>
                    </div>
                    <div class="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>Mã lỗi</th>
                                    <th>HTTP Code</th>
                                    <th>Mô tả</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">INVALID_API_KEY</code></td><td>401</td><td>API Key không hợp lệ hoặc đã hết hạn</td></tr>
                                <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">ORDER_NOT_FOUND</code></td><td>404</td><td>Không tìm thấy đơn hàng</td></tr>
                                <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">DUPLICATE_ORDER</code></td><td>409</td><td>Mã đơn hàng đã tồn tại</td></tr>
                                <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">RATE_LIMIT</code></td><td>429</td><td>Vượt quá giới hạn gọi API</td></tr>
                                <tr><td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">INTERNAL_ERROR</code></td><td>500</td><td>Lỗi hệ thống nội bộ</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <div id="tab-webhook" class="tab-content" style="display:none">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-webhook-line"></i> Cấu hình Webhook</h3>
                    </div>
                    <div class="card-body">
                        <div class="form-group">
                            <label class="form-label">Webhook URL</label>
                            <input type="text" class="form-input" value="https://yourdomain.com/webhook/payment" placeholder="https://yourdomain.com/webhook/payment">
                            <p class="form-help">URL sẽ nhận callback khi có giao dịch khớp với đơn hàng</p>
                        </div>
                        <div class="form-group">
                            <label class="form-label">Secret Key</label>
                            <input type="text" class="form-input" value="whsec_1lab_xxxxxxxxxxxx" readonly>
                            <p class="form-help">Dùng để xác thực webhook signature</p>
                        </div>
                        <div class="form-row">
                            <div class="form-group">
                                <label class="form-label">Retry khi thất bại</label>
                                <select class="form-select">
                                    <option>3 lần</option>
                                    <option>5 lần</option>
                                    <option>10 lần</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Timeout (giây)</label>
                                <input type="number" class="form-input" value="30">
                            </div>
                        </div>
                        <button class="btn btn-primary" style="margin-top:8px"><i class="ri-save-line"></i> Lưu cấu hình</button>
                    </div>
                </div>

                <div class="card" style="margin-top:24px">
                    <div class="card-header">
                        <h3><i class="ri-code-s-slash-line"></i> Webhook Payload</h3>
                    </div>
                    <div class="card-body">
                        <p style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">Khi một giao dịch khớp với đơn hàng, hệ thống sẽ gửi POST request tới Webhook URL với payload sau:</p>
                        <div class="code-block">
                            <button class="copy-btn">Copy</button>
                            <pre>{
  "event": "payment.confirmed",
  "data": {
    "order_id": "ORD-45821",
    "amount": 500000,
    "phone": "0936123456",
    "bank": "MB Bank",
    "transaction_content": "NGUYEN VAN A chuyen tien",
    "confirmed_at": "2026-12-08T13:27:19Z"
  },
  "signature": "sha256=abc123..."
}</pre>
                        </div>
                    </div>
                </div>
            </div>

            <div id="tab-keys" class="tab-content" style="display:none">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-key-2-line"></i> API Keys</h3>
                        <button class="btn btn-primary btn-sm"><i class="ri-add-line"></i> Tạo key mới</button>
                    </div>
                    <div class="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>Tên</th>
                                    <th>Key</th>
                                    <th>Loại</th>
                                    <th>Tạo lúc</th>
                                    <th>Lần cuối sử dụng</th>
                                    <th></th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td><strong>Production Key</strong></td>
                                    <td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">sk_live_1lab_••••••••</code></td>
                                    <td><span class="badge badge-success">Live</span></td>
                                    <td>01/12/2026</td>
                                    <td>Vừa xong</td>
                                    <td><button class="btn-icon"><i class="ri-more-2-fill"></i></button></td>
                                </tr>
                                <tr>
                                    <td><strong>Test Key</strong></td>
                                    <td><code style="background:var(--bg);padding:2px 8px;border-radius:4px">sk_test_1lab_••••••••</code></td>
                                    <td><span class="badge badge-warning">Test</span></td>
                                    <td>01/12/2026</td>
                                    <td>2 giờ trước</td>
                                    <td><button class="btn-icon"><i class="ri-more-2-fill"></i></button></td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>

            <div id="tab-logs" class="tab-content" style="display:none">
                <div class="card">
                    <div class="card-header">
                        <h3><i class="ri-history-line"></i> Lịch sử gọi API</h3>
                    </div>
                    <div class="table-wrapper">
                        <table>
                            <thead>
                                <tr>
                                    <th>Thời gian</th>
                                    <th>Method</th>
                                    <th>Endpoint</th>
                                    <th>Status</th>
                                    <th>Thời gian phản hồi</th>
                                    <th>IP</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    <td>13:27:19</td>
                                    <td><span class="badge badge-info">POST</span></td>
                                    <td><code>/api/v1/orders</code></td>
                                    <td><span class="badge badge-success">200</span></td>
                                    <td>12ms</td>
                                    <td>103.45.67.89</td>
                                </tr>
                                <tr>
                                    <td>13:27:18</td>
                                    <td><span class="badge badge-success">GET</span></td>
                                    <td><code>/api/v1/orders/ORD-45821</code></td>
                                    <td><span class="badge badge-success">200</span></td>
                                    <td>5ms</td>
                                    <td>103.45.67.89</td>
                                </tr>
                                <tr>
                                    <td>13:25:04</td>
                                    <td><span class="badge badge-info">POST</span></td>
                                    <td><code>/api/v1/orders</code></td>
                                    <td><span class="badge badge-success">200</span></td>
                                    <td>8ms</td>
                                    <td>42.113.22.10</td>
                                </tr>
                                <tr>
                                    <td>13:20:11</td>
                                    <td><span class="badge badge-success">GET</span></td>
                                    <td><code>/api/v1/transactions</code></td>
                                    <td><span class="badge badge-success">200</span></td>
                                    <td>15ms</td>
                                    <td>103.45.67.89</td>
                                </tr>
                                <tr>
                                    <td>13:18:55</td>
                                    <td><span class="badge badge-info">POST</span></td>
                                    <td><code>/api/v1/webhook/test</code></td>
                                    <td><span class="badge badge-error">500</span></td>
                                    <td>2340ms</td>
                                    <td>103.45.67.89</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderCustomers() {
        const customers = [
            { name: 'Công ty ABC Tech', email: 'api@abctech.vn', plan: 'Enterprise', status: 'active', transactions: 1245, revenue: '45.200.000', joined: '15/10/2026', color: '#3b82f6' },
            { name: 'Shop Online XYZ', email: 'payment@shopxyz.com', plan: 'Pro', status: 'active', transactions: 892, revenue: '28.500.000', joined: '22/10/2026', color: '#8b5cf6' },
            { name: 'Dịch vụ MNO', email: 'admin@mno.vn', plan: 'Basic', status: 'active', transactions: 456, revenue: '12.800.000', joined: '01/11/2026', color: '#22c55e' },
            { name: 'Startup PQR', email: 'dev@pqr.io', plan: 'Starter', status: 'trial', transactions: 23, revenue: '1.200.000', joined: '28/11/2026', color: '#f59e0b' },
            { name: 'Agency STU', email: 'billing@stu.vn', plan: 'Pro', status: 'active', transactions: 678, revenue: '22.100.000', joined: '05/11/2026', color: '#ef4444' },
            { name: 'Freelancer VWX', email: 'vwx@gmail.com', plan: 'Starter', status: 'inactive', transactions: 12, revenue: '500.000', joined: '10/11/2026', color: '#64748b' },
        ];
        const statusMap = {
            active: { badge: 'badge-success', label: 'Hoạt động' },
            trial: { badge: 'badge-warning', label: 'Dùng thử' },
            inactive: { badge: 'badge-outline', label: 'Ngừng hoạt động' }
        };
        return `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input">
                    <i class="ri-search-line"></i>
                    <input type="text" placeholder="Tìm theo tên, email khách hàng...">
                </div>
                <select>
                    <option>Tất cả trạng thái</option>
                    <option>Hoạt động</option>
                    <option>Dùng thử</option>
                    <option>Ngừng hoạt động</option>
                </select>
                <select>
                    <option>Tất cả gói</option>
                    <option>Starter</option>
                    <option>Basic</option>
                    <option>Pro</option>
                    <option>Enterprise</option>
                </select>
                <button class="btn btn-primary"><i class="ri-add-line"></i> Thêm khách hàng</button>
            </div>

            <div class="card">
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Khách hàng</th>
                                <th>Gói dịch vụ</th>
                                <th>Trạng thái</th>
                                <th>Giao dịch</th>
                                <th>Doanh thu</th>
                                <th>Ngày tham gia</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            ${customers.map(c => {
                                const s = statusMap[c.status];
                                return `<tr>
                                    <td>
                                        <div style="display:flex;align-items:center;gap:10px">
                                            <div class="customer-avatar" style="background:${c.color};width:36px;height:36px;border-radius:8px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px;flex-shrink:0">${c.name.charAt(0)}</div>
                                            <div>
                                                <div style="font-weight:600">${c.name}</div>
                                                <div style="font-size:12px;color:var(--text-secondary)">${c.email}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td><span class="badge badge-primary">${c.plan}</span></td>
                                    <td><span class="badge ${s.badge}">${s.label}</span></td>
                                    <td>${c.transactions.toLocaleString()}</td>
                                    <td class="amount">${c.revenue} đ</td>
                                    <td>${c.joined}</td>
                                    <td><button class="btn-icon"><i class="ri-more-2-fill"></i></button></td>
                                </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="pagination">
                    <div class="page-info">Hiển thị 1-6 / 6 khách hàng</div>
                    <div class="page-buttons">
                        <button class="page-btn active">1</button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderPackages() {
        return `
        <div class="page-section">
            <div class="pricing-grid">
                <div class="pricing-card">
                    <div class="pricing-name">Starter</div>
                    <p style="font-size:13px;color:var(--text-secondary)">Cho cá nhân & freelancer</p>
                    <div class="pricing-price">99K<span>/tháng</span></div>
                    <ul class="pricing-features">
                        <li><i class="ri-check-line"></i> 100 giao dịch / tháng</li>
                        <li><i class="ri-check-line"></i> 1 tài khoản ngân hàng</li>
                        <li><i class="ri-check-line"></i> Webhook cơ bản</li>
                        <li><i class="ri-check-line"></i> API cơ bản</li>
                        <li><i class="ri-check-line"></i> Hỗ trợ email</li>
                    </ul>
                    <button class="btn btn-outline" style="width:100%">Chọn gói</button>
                </div>
                <div class="pricing-card popular">
                    <div class="pricing-name">Pro</div>
                    <p style="font-size:13px;color:var(--text-secondary)">Cho doanh nghiệp vừa & nhỏ</p>
                    <div class="pricing-price">499K<span>/tháng</span></div>
                    <ul class="pricing-features">
                        <li><i class="ri-check-line"></i> 2.000 giao dịch / tháng</li>
                        <li><i class="ri-check-line"></i> 5 tài khoản ngân hàng</li>
                        <li><i class="ri-check-line"></i> Webhook nâng cao</li>
                        <li><i class="ri-check-line"></i> API đầy đủ</li>
                        <li><i class="ri-check-line"></i> Hỗ trợ 24/7</li>
                        <li><i class="ri-check-line"></i> Dashboard analytics</li>
                    </ul>
                    <button class="btn btn-primary" style="width:100%">Chọn gói</button>
                </div>
                <div class="pricing-card">
                    <div class="pricing-name">Enterprise</div>
                    <p style="font-size:13px;color:var(--text-secondary)">Cho doanh nghiệp lớn</p>
                    <div class="pricing-price">Liên hệ</div>
                    <ul class="pricing-features">
                        <li><i class="ri-check-line"></i> Không giới hạn giao dịch</li>
                        <li><i class="ri-check-line"></i> Không giới hạn ngân hàng</li>
                        <li><i class="ri-check-line"></i> Webhook tùy chỉnh</li>
                        <li><i class="ri-check-line"></i> API ưu tiên</li>
                        <li><i class="ri-check-line"></i> Account Manager riêng</li>
                        <li><i class="ri-check-line"></i> SLA 99.99%</li>
                        <li><i class="ri-check-line"></i> On-premise deployment</li>
                    </ul>
                    <button class="btn btn-outline" style="width:100%">Liên hệ</button>
                </div>
            </div>

            <div class="card" style="margin-top:32px">
                <div class="card-header">
                    <h3><i class="ri-bar-chart-horizontal-line"></i> So sánh tính năng</h3>
                </div>
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Tính năng</th>
                                <th style="text-align:center">Starter</th>
                                <th style="text-align:center">Pro</th>
                                <th style="text-align:center">Enterprise</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr><td>Giao dịch / tháng</td><td style="text-align:center">100</td><td style="text-align:center">2.000</td><td style="text-align:center">Unlimited</td></tr>
                            <tr><td>Tài khoản ngân hàng</td><td style="text-align:center">1</td><td style="text-align:center">5</td><td style="text-align:center">Unlimited</td></tr>
                            <tr><td>Webhook callback</td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td></tr>
                            <tr><td>API Rate Limit</td><td style="text-align:center">60/phút</td><td style="text-align:center">600/phút</td><td style="text-align:center">Unlimited</td></tr>
                            <tr><td>Dashboard Analytics</td><td style="text-align:center"><i class="ri-close-line" style="color:var(--text-muted)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td></tr>
                            <tr><td>Hỗ trợ ưu tiên</td><td style="text-align:center"><i class="ri-close-line" style="color:var(--text-muted)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td><td style="text-align:center"><i class="ri-check-line" style="color:var(--success)"></i></td></tr>
                            <tr><td>SLA</td><td style="text-align:center">99%</td><td style="text-align:center">99.9%</td><td style="text-align:center">99.99%</td></tr>
                        </tbody>
                    </table>
                </div>
            </div>
        </div>`;
    },

    renderSettings() {
        return `
        <div class="page-section">
            <div class="grid-2">
                <div>
                    <div class="card" style="margin-bottom:24px">
                        <div class="card-header">
                            <h3><i class="ri-settings-3-line"></i> Cài đặt chung</h3>
                        </div>
                        <div class="card-body">
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Tự động xác nhận giao dịch</div>
                                    <div class="setting-desc">Tự động xác nhận khi số tiền và SĐT khớp với đơn hàng</div>
                                </div>
                                <label class="toggle"><input type="checkbox" checked><span class="toggle-slider"></span></label>
                            </div>
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Thông báo giao dịch mới</div>
                                    <div class="setting-desc">Gửi thông báo khi có giao dịch mới được nhận diện</div>
                                </div>
                                <label class="toggle"><input type="checkbox" checked><span class="toggle-slider"></span></label>
                            </div>
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Cho phép khớp một phần</div>
                                    <div class="setting-desc">Cho phép xác nhận giao dịch khi số tiền chênh lệch nhỏ</div>
                                </div>
                                <label class="toggle"><input type="checkbox"><span class="toggle-slider"></span></label>
                            </div>
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Ghi log chi tiết</div>
                                    <div class="setting-desc">Lưu log chi tiết tất cả API request & response</div>
                                </div>
                                <label class="toggle"><input type="checkbox" checked><span class="toggle-slider"></span></label>
                            </div>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-header">
                            <h3><i class="ri-notification-3-line"></i> Thông báo</h3>
                        </div>
                        <div class="card-body">
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Email thông báo</div>
                                    <div class="setting-desc">Nhận email khi có giao dịch lớn hoặc bất thường</div>
                                </div>
                                <label class="toggle"><input type="checkbox" checked><span class="toggle-slider"></span></label>
                            </div>
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Telegram Bot</div>
                                    <div class="setting-desc">Gửi thông báo qua Telegram Bot</div>
                                </div>
                                <label class="toggle"><input type="checkbox"><span class="toggle-slider"></span></label>
                            </div>
                            <div class="setting-item">
                                <div class="setting-info">
                                    <div class="setting-name">Slack Webhook</div>
                                    <div class="setting-desc">Gửi thông báo tới channel Slack</div>
                                </div>
                                <label class="toggle"><input type="checkbox"><span class="toggle-slider"></span></label>
                            </div>
                        </div>
                    </div>
                </div>

                <div>
                    <div class="card" style="margin-bottom:24px">
                        <div class="card-header">
                            <h3><i class="ri-shield-check-line"></i> Bảo mật</h3>
                        </div>
                        <div class="card-body">
                            <div class="form-group">
                                <label class="form-label">IP Whitelist</label>
                                <textarea class="form-input" rows="3" placeholder="Nhập danh sách IP, mỗi IP một dòng">103.45.67.89
42.113.22.10</textarea>
                                <p class="form-help">Chỉ cho phép gọi API từ các IP này. Để trống = không giới hạn.</p>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Webhook Signature Secret</label>
                                <input type="text" class="form-input" value="whsec_1lab_xxxxxxxxxxxx" readonly>
                            </div>
                            <div class="setting-item" style="border-bottom:none;padding-bottom:0">
                                <div class="setting-info">
                                    <div class="setting-name">Xác thực 2 lớp (2FA)</div>
                                    <div class="setting-desc">Bắt buộc 2FA khi đăng nhập dashboard</div>
                                </div>
                                <label class="toggle"><input type="checkbox" checked><span class="toggle-slider"></span></label>
                            </div>
                        </div>
                    </div>

                    <div class="card">
                        <div class="card-header">
                            <h3><i class="ri-time-line"></i> Thời gian xử lý</h3>
                        </div>
                        <div class="card-body">
                            <div class="form-group">
                                <label class="form-label">Thời gian hết hạn đơn hàng (phút)</label>
                                <input type="number" class="form-input" value="30">
                                <p class="form-help">Đơn hàng sẽ tự động hết hạn sau thời gian này</p>
                            </div>
                            <div class="form-group">
                                <label class="form-label">Khoảng thời gian kiểm tra biến động (giây)</label>
                                <input type="number" class="form-input" value="5">
                                <p class="form-help">Tần suất hệ thống kiểm tra biến động số dư mới</p>
                            </div>
                            <button class="btn btn-primary"><i class="ri-save-line"></i> Lưu thay đổi</button>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    },

    renderLogs() {
        const logs = [
            { time: '08/12 13:27:19', level: 'success', message: 'Giao dịch #TXN-78901 khớp với đơn hàng #ORD-45821 - Tự động xác nhận', source: 'matcher' },
            { time: '08/12 13:27:19', level: 'info', message: 'Webhook callback gửi thành công tới https://client.com/webhook', source: 'webhook' },
            { time: '08/12 13:27:18', level: 'info', message: 'Phát hiện biến động mới: +500.000 đ từ MB Bank - SĐT 0936 123 456', source: 'scanner' },
            { time: '08/12 13:24:05', level: 'success', message: 'Giao dịch #TXN-78900 khớp với đơn hàng #ORD-45820 - Tự động xác nhận', source: 'matcher' },
            { time: '08/12 13:24:04', level: 'info', message: 'Phát hiện biến động mới: +1.000.000 đ từ Vietcombank - SĐT 0904 567 890', source: 'scanner' },
            { time: '08/12 13:20:33', level: 'success', message: 'Giao dịch #TXN-78899 khớp với đơn hàng #ORD-45819', source: 'matcher' },
            { time: '08/12 13:18:55', level: 'error', message: 'Webhook callback thất bại: timeout sau 30s - https://old-client.com/webhook', source: 'webhook' },
            { time: '08/12 13:18:07', level: 'success', message: 'Giao dịch #TXN-78898 khớp với đơn hàng #ORD-45818', source: 'matcher' },
            { time: '08/12 13:15:44', level: 'warning', message: 'Giao dịch +99.000 đ từ SĐT 0987 654 321 - Không tìm thấy đơn hàng khớp', source: 'matcher' },
            { time: '08/12 13:10:22', level: 'info', message: 'API Key sk_live_1lab_•••• được sử dụng từ IP 103.45.67.89', source: 'auth' },
            { time: '08/12 13:05:00', level: 'info', message: 'Hệ thống health check - Tất cả dịch vụ hoạt động bình thường', source: 'system' },
            { time: '08/12 13:00:00', level: 'info', message: 'Cron job: Dọn dẹp đơn hàng hết hạn - Đã xóa 12 đơn', source: 'cron' },
            { time: '08/12 12:55:33', level: 'warning', message: 'Rate limit warning: IP 42.113.22.10 đã gọi 55/60 request/phút', source: 'ratelimit' },
        ];
        return `
        <div class="page-section">
            <div class="filter-bar">
                <div class="search-input">
                    <i class="ri-search-line"></i>
                    <input type="text" placeholder="Tìm trong nhật ký...">
                </div>
                <select>
                    <option>Tất cả mức độ</option>
                    <option>Info</option>
                    <option>Success</option>
                    <option>Warning</option>
                    <option>Error</option>
                </select>
                <select>
                    <option>Tất cả nguồn</option>
                    <option>Scanner</option>
                    <option>Matcher</option>
                    <option>Webhook</option>
                    <option>Auth</option>
                    <option>System</option>
                </select>
                <button class="btn btn-outline"><i class="ri-refresh-line"></i> Làm mới</button>
                <button class="btn btn-primary"><i class="ri-download-line"></i> Xuất log</button>
            </div>

            <div class="card">
                <div style="max-height:600px;overflow-y:auto">
                    ${logs.map(l => `
                    <div class="log-entry">
                        <span class="log-time">${l.time}</span>
                        <span class="log-level ${l.level}">${l.level}</span>
                        <span class="log-message">${l.message}</span>
                        <span class="log-source">${l.source}</span>
                    </div>`).join('')}
                </div>
                <div class="pagination">
                    <div class="page-info">Hiển thị 1-13 / 1.240 bản ghi</div>
                    <div class="page-buttons">
                        <button class="page-btn"><i class="ri-arrow-left-s-line"></i></button>
                        <button class="page-btn active">1</button>
                        <button class="page-btn">2</button>
                        <button class="page-btn">3</button>
                        <button class="page-btn">...</button>
                        <button class="page-btn">96</button>
                        <button class="page-btn"><i class="ri-arrow-right-s-line"></i></button>
                    </div>
                </div>
            </div>
        </div>`;
    },

    initChart() {
        const ctx = document.getElementById('revenueChart');
        if (!ctx) return;
        new Chart(ctx, {
            type: 'bar',
            data: {
                labels: ['02/12', '03/12', '04/12', '05/12', '06/12', '07/12', '08/12'],
                datasets: [{
                    label: 'Doanh thu',
                    data: [8500000, 12300000, 9800000, 15200000, 18500000, 22100000, 28450000],
                    backgroundColor: '#f97316',
                    borderRadius: 6,
                    borderSkipped: false,
                    barPercentage: 0.6,
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#1e293b',
                        titleFont: { size: 12, weight: '600' },
                        bodyFont: { size: 12 },
                        padding: 10,
                        cornerRadius: 8,
                        callbacks: {
                            label: (ctx) => new Intl.NumberFormat('vi-VN').format(ctx.raw) + ' đ'
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { font: { size: 12, weight: '500' }, color: '#94a3b8' }
                    },
                    y: {
                        grid: { color: 'rgba(0,0,0,0.04)' },
                        ticks: {
                            font: { size: 11 },
                            color: '#94a3b8',
                            callback: (v) => (v / 1000000) + 'M'
                        },
                        max: 30000000
                    }
                }
            }
        });
    },

    switchTab(btn, tabId) {
        btn.closest('.tabs').querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        document.querySelectorAll('.tab-content').forEach(t => t.style.display = 'none');
        document.getElementById(tabId).style.display = 'block';
    },

    apiKeyVisible: false,
    toggleApiKey() {
        this.apiKeyVisible = !this.apiKeyVisible;
        const el = document.getElementById('apiKeyDisplay');
        if (el) el.textContent = this.apiKeyVisible ? 'sk_live_1lab_xxxxxxxxxxxx' : '••••••••••••••••••••';
    },

    showToast(message, type = 'success') {
        let toast = document.getElementById('app-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'app-toast';
            toast.className = 'toast';
            document.body.appendChild(toast);
        }
        toast.className = `toast ${type}`;
        toast.innerHTML = `<i class="ri-${type === 'success' ? 'check' : 'error-warning'}-line"></i> ${message}`;
        setTimeout(() => toast.classList.add('show'), 10);
        setTimeout(() => toast.classList.remove('show'), 2500);
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());
